import { COLORS, CONFIG } from '../../../shared/config';
import { angleDiff, clamp, type Rect } from '../../../shared/geometry';
import type { Obstacle } from '../../../shared/obstacles';
import type { Shot, World, WorldEvent } from '../../../shared/world';
import { BallGesture } from '../input/gesture';
import { drawAimLine, drawIncoming } from './aim';
import { Beams, drawMuzzleFlash } from './beams';
import { drawCharacter, makeStain, type Stain } from './character';
import { characterSheet, sheetCell, sheetCellSize, type CharacterSheet } from './characterSheets';
import { ConcreteFloor } from './floor';
import { bakeStreaks, drawBlast, drawGhosts, drawStreak, type Ghost } from './motion';
import { drawObstacleRelief, obstacleEdges } from './obstacle';
import { Palette } from './palette';
import { Particles } from './particles';
import type { VisualSettings } from './quality';
import { drawFloor, drawObstacleFlat, obstaclePath } from './scenery';
import { castShadow, characterShade, CHARACTER_SHADE, contactShadow, openAreas, wallShade } from './shade';
import { drawWet, paintFlat, paintThick, shapeSplat, SPLAT_REACH, wetness, type SplatShape } from './splat';

/**
 * Um celular: canvas que mostra só o próprio recorte do mundo, mais a bolinha de controle.
 * Tudo é desenhado em coordenadas globais; é o recorte que faz o tiro "trocar de tela".
 */
export class ScreenView {
  readonly canvas = document.createElement('canvas');
  readonly gesture = new BallGesture();
  /** Quem joga nesta tela é uma pessoa: mostra a linha de mira. */
  human = true;
  /** Na miniatura da vizinha não há controle. */
  interactive = true;
  private readonly ctx = this.canvas.getContext('2d')!;
  /** Camadas persistentes, redesenhadas só quando algo muda nelas. */
  private readonly floor = layer(); // piso com as manchas
  private readonly shade = layer(); // sombras e oclusão, por cima da tinta
  private readonly base = layer(); // floor + shade, o que vai para a tela a cada quadro
  private readonly top = layer(); // obstáculos tingidos
  private readonly wetFloor = layer(); // brilho da tinta molhada no piso
  private readonly wetTop = layer(); // o mesmo, em cima dos obstáculos
  private readonly particles = new Particles();
  private readonly beams: Beams;
  private sheet: CharacterSheet | null = null;
  /** Rascunho onde o quadro 3D recebe as manchas antes de ir para a tela. */
  private readonly sprite = layer();
  private streaks: HTMLCanvasElement[] = [];
  /** Manchas cujos respingos ainda estão voando. */
  private flying: SplatShape[] = [];
  private blasts: { x: number; y: number; color: number; born: number }[] = [];
  /** Estado de desenho de cada personagem, deduzido das posições. */
  private readonly actors: Actor[];
  /** Quantos pingos cada tiro em voo já soltou. */
  private readonly dripped = new Map<number, number>();
  private characterShade!: HTMLCanvasElement;
  private pal!: Palette;
  private readonly rect: Rect;
  private readonly concrete: ConcreteFloor;
  private splats: SplatShape[] = [];
  private clock = 0;
  private nextWet = 0;
  /** Há brilho para mostrar nas camadas molhadas? */
  private wetShown = [false, false];
  private stains: Stain[] = [];
  private scale = 1;
  private dpr = 1;
  private walk = 0;
  private recoil = 0;
  /** Ângulo desenhado, que alcança o real em poucos quadros. */
  private facing: number;
  private flash = 0;

  constructor(
    private readonly world: World,
    private readonly id: number,
    private readonly seed: number,
    /** Compartilhado entre as telas; depois de mudar, chamar resize(). */
    private readonly visual: VisualSettings,
  ) {
    this.rect = world.arena.screens[id];
    this.facing = world.players[id].angle;
    this.concrete = new ConcreteFloor(this.rect, seed);
    this.beams = new Beams(this.rect, seed);
    this.actors = world.players.map((p) => ({ x: p.x, y: p.y, angle: p.angle, dust: 0, turned: -1, ghosts: [], flashAt: -1, flashAngle: 0 }));
    this.canvas.setAttribute('aria-label', `Tela do jogador ${COLORS[id].name}`);
    this.bindBall();
  }

  /** Tamanho do canvas em px de CSS por unidade de mundo. */
  resize(cssScale: number) {
    this.dpr = Math.min(CONFIG.visual.quality[this.visual.quality].maxDpr, devicePixelRatio || 1);
    this.scale = cssScale * this.dpr;
    this.canvas.style.width = `${this.rect.w * cssScale}px`;
    this.canvas.style.height = `${this.rect.h * cssScale}px`;
    this.pal = new Palette(this.visual);
    const layers = [this.floor, this.shade, this.base, this.top, this.wetFloor, this.wetTop];
    for (const c of [this.canvas, ...layers.map((l) => l.canvas)]) {
      c.width = Math.round(this.rect.w * this.scale);
      c.height = Math.round(this.rect.h * this.scale);
    }
    layers.forEach((l) => this.camera(l));
    this.streaks = bakeStreaks(this.pal, this.scale);
    this.particles.setup(this.pal, CONFIG.visual.quality[this.visual.quality]);
    this.characterShade = characterShade(this.pal, this.scale, this.visual.on.oclusao);
    this.loadSheet();
    this.repaint();
  }

  private loadSheet() {
    const cell = CONFIG.visual.quality[this.visual.quality].characterPx;
    this.sheet = this.visual.on.modelo ? characterSheet(this.pal, this.id, cell, () => this.loadSheet()) : null;
    this.sprite.canvas.width = this.sprite.canvas.height = cell;
  }

  clearPaint() {
    this.splats = [];
    this.flying = [];
    this.stains = [];
    this.repaint();
  }

  onEvent(e: WorldEvent) {
    if (e.type === 'shot') this.onShot(e.owner);
    if (e.type === 'hit' && e.target === this.id) {
      this.flash = 1;
      this.stains.push(makeStain(e.by, e.seed));
      if (this.stains.length > 16) this.stains.shift();
    }
    if (e.type === 'out') {
      this.onEffect('eliminacao', e.x, e.y, e.by, e.seed);
      if (e.target === this.id) this.stains = [];
    }
    if (e.type === 'back') this.onEffect('renascimento', e.x, e.y, e.player, e.seed);
    if (e.type === 'splat' && this.sees(e.splat.x, e.splat.y, e.splat.radius * SPLAT_REACH)) {
      const shape = shapeSplat(e.splat, this.clock);
      if (this.visual.on.particulas) {
        shape.landed = false;
        this.flying.push(shape);
        this.particles.impact(shape, this.clock);
      }
      this.splats.push(shape);
      this.paintFloor(shape);
      const hit = this.ownObstacle(shape);
      if (hit) this.paintObstacle(hit);
      this.compose(shape.splat.x, shape.splat.y, shape.splat.radius * SPLAT_REACH + 1);
      this.addWet(shape, 1);
    }
  }

  /** Explosão de tinta, volta ao jogo e gota bônus. */
  onEffect(type: 'eliminacao' | 'renascimento' | 'gota', x: number, y: number, color: number, seed: number) {
    if (!this.sees(x, y, 60)) return;
    if (this.visual.on.particulas) this.particles.burst(type, x, y, color, seed, this.clock);
    if (type === 'eliminacao' && this.visual.on.movimento) this.blasts.push({ x, y, color, born: this.clock });
  }

  private onShot(owner: number) {
    if (owner === this.id) this.recoil = 1;
    const p = this.world.players[owner];
    // O tiro que acabou de sair tem a mira corrigida; se já bateu, vale a do personagem.
    const shot = this.world.shots.findLast((s) => s.owner === owner);
    const angle = shot ? Math.atan2(shot.dy, shot.dx) : p.angle;
    const actor = this.actors[owner];
    actor.flashAt = this.clock;
    actor.flashAngle = angle;
    if (this.visual.on.particulas && this.sees(p.x, p.y, 25)) {
      this.particles.muzzle(p.x, p.y, angle, owner, (shot?.id ?? 0) * 7 + owner, this.clock);
    }
  }

  /** Pousa os respingos, solta pingos dos tiros e acompanha o movimento dos personagens. */
  private animate(dt: number) {
    const { clock, world, particles } = this;
    const { on } = this.visual;
    const { impact, trail, dust } = CONFIG.visual.particles;
    while (this.flying.length && clock - this.flying[0].born >= impact.flight) {
      const s = this.flying.shift()!;
      s.landed = true;
      this.paintDrops(this.floor, s);
      this.compose(s.splat.x, s.splat.y, s.splat.radius * SPLAT_REACH + 1);
      if (clock - s.born < CONFIG.visual.gloss.drySec) this.addWet(s, 1);
      const hit = this.ownObstacle(s);
      if (hit) this.paintObstacle(hit);
    }

    if (on.particulas) {
      for (const id of this.dripped.keys()) if (!world.shots.some((s) => s.id === id)) this.dripped.delete(id);
      for (const s of world.shots) {
        const n = Math.floor(s.travelled / trail.everyUnits);
        // Os dois primeiros sairiam de dentro do personagem.
        for (let i = Math.max(2, (this.dripped.get(s.id) ?? 0) + 1); i <= n; i++) {
          if (!s.gapLeft && this.sees(s.x, s.y, 20)) {
            const back = s.travelled - i * trail.everyUnits;
            particles.drip(s.x - s.dx * back, s.y - s.dy * back, s.owner, s.id * 131 + i, clock);
          }
        }
        this.dripped.set(s.id, n);
      }
    }

    world.players.forEach((p, i) => {
      const a = this.actors[i];
      const step = Math.hypot(p.x - a.x, p.y - a.y);
      const speed = dt > 0 ? step / dt : 0;
      const turn = Math.abs(Math.atan2(Math.sin(p.angle - a.angle), Math.cos(p.angle - a.angle)));
      const skid = turn > 1.1 && speed > CONFIG.player.speed * 0.4;
      if (skid) a.turned = clock;
      a.dust += step;
      if (on.particulas && this.sees(p.x, p.y, 15)) {
        const seed = Math.round(p.x * 8) * 7919 + Math.round(p.y * 8);
        if (skid) particles.dust(p.x, p.y, a.angle, dust.skid, seed, clock);
        else if (a.dust > dust.everyUnits) particles.dust(p.x, p.y, p.angle + Math.PI, 1, seed, clock);
      }
      if (a.dust > dust.everyUnits) a.dust = 0;
      const { ghostSec } = CONFIG.visual.motion;
      a.ghosts = a.ghosts.filter((g) => clock - g.born < ghostSec);
      const fast = speed > CONFIG.player.speed * 0.75 || (speed > 8 && clock - a.turned < 0.25);
      if (on.movimento && fast && clock - (a.ghosts.at(-1)?.born ?? -1) > ghostSec / 5) {
        a.ghosts.push({ x: p.x, y: p.y, angle: p.angle, born: clock });
      }
      a.x = p.x;
      a.y = p.y;
      a.angle = p.angle;
    });
    this.blasts = this.blasts.filter((b) => clock - b.born < CONFIG.visual.motion.blurSec);
  }

  /** `alpha` é a fração do próximo passo da simulação, para o movimento sair liso. */
  render(alpha: number, dt: number) {
    const { ctx, world, pal } = this;
    this.clock += dt;
    this.animate(dt);
    if (this.clock >= this.nextWet) this.refreshWet();
    const { on } = this.visual;
    const mix = (a: number, b: number) => a + (b - a) * alpha;
    const me = world.players[this.id];

    const moved = Math.hypot(me.x - me.prevX, me.y - me.prevY) * CONFIG.tickRate;
    // Andando de costas para onde mira, o passo corre ao contrário.
    const along = Math.cos(Math.atan2(me.y - me.prevY, me.x - me.prevX) - me.angle);
    this.walk = moved > 1 ? this.walk + moved * dt * 0.42 * (along < -0.3 ? -1 : 1) : 0;
    this.facing += angleDiff(this.facing, me.angle) * (1 - Math.exp(-dt * 28));
    this.recoil = Math.max(0, this.recoil - dt * 9);
    this.flash = Math.max(0, this.flash - dt * 5);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.base.canvas, 0, 0);
    if (this.wetShown[0]) ctx.drawImage(this.wetFloor.canvas, 0, 0);
    this.camera(ctx);
    if (on.feixes) this.beams.drawMotes(ctx, pal, this.clock, CONFIG.visual.quality[this.visual.quality].particles);
    // Sombra de todos: a de quem está na borda pode alcançar a tela vizinha.
    for (const p of world.players) {
      if (p.dead) continue;
      const x = mix(p.prevX, p.x);
      const y = mix(p.prevY, p.y);
      const half = CHARACTER_SHADE / 2;
      if (this.sees(x, y, half)) {
        ctx.drawImage(this.characterShade, x - half, y - half, CHARACTER_SHADE, CHARACTER_SHADE);
      }
    }

    this.particles.drawDust(ctx, this.clock);
    for (const [i, a] of this.actors.entries()) {
      if (world.players[i].dead || !this.sees(a.x, a.y, 25)) continue;
      drawGhosts(ctx, a.ghosts, pal.paints[i], this.clock);
      if (on.feixes) drawMuzzleFlash(ctx, a.x, a.y, a.flashAngle, pal.paints[i], pal, this.clock - a.flashAt);
    }
    for (const b of this.blasts) drawBlast(ctx, b.x, b.y, pal.paints[b.color], pal, this.clock - b.born);

    // Ainda dentro do personagem, o tiro passa por baixo dele; depois fica acima de tudo.
    for (const s of world.shots) if (s.travelled < 9) this.drawShot(s, mix(s.prevX, s.x), mix(s.prevY, s.y));
    if (this.human && !me.dead) drawAimLine(ctx, world, me, mix(me.prevX, me.x), mix(me.prevY, me.y), pal, this.gesture.aiming || !!(this.gesture.dx || this.gesture.dy));
    const mx = mix(me.prevX, me.x);
    const my = mix(me.prevY, me.y);
    // Protegido ao voltar: pisca.
    ctx.globalAlpha = me.safe > CONFIG.match.mercy && Math.sin(this.clock * 26) > 0 ? 0.45 : 1;
    if (me.dead) this.drawReturn(ctx, me.x, me.y, me.dead);
    else if (this.sheet) this.drawModel(mx, my);
    else drawCharacter(ctx, {
      x: mx, y: my, angle: this.facing, color: this.id,
      walk: this.walk, recoil: this.recoil, flash: this.flash, stains: this.stains,
    }, pal, this.visual.on.brilho);
    ctx.globalAlpha = 1;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.top.canvas, 0, 0);
    if (this.wetShown[1]) ctx.drawImage(this.wetTop.canvas, 0, 0);
    this.camera(ctx);
    this.particles.drawDrops(ctx, this.clock);
    for (const s of world.shots) if (s.travelled >= 9) this.drawShot(s, mix(s.prevX, s.x), mix(s.prevY, s.y));
    drawIncoming(ctx, world, this.id, pal);
    if (world.rules && !me.dead) this.drawHealth(mx, my, me.hp);
    if (this.interactive) this.drawBall();
  }

  /** Vida em cima do personagem: três barras curtas. */
  private drawHealth(x: number, y: number, hp: number) {
    const { ctx, pal } = this;
    const { hp: full } = CONFIG.match;
    const w = 3.1;
    const left = x - (full * (w + 0.6)) / 2;
    for (let i = 0; i < full; i++) {
      ctx.fillStyle = 'rgba(12,12,16,.75)';
      ctx.fillRect(left + i * (w + 0.6) - 0.35, y - 13.4, w + 0.7, 2.1);
      ctx.fillStyle = i < hp ? pal.hud[this.id] : 'rgba(255,255,255,.22)';
      ctx.fillRect(left + i * (w + 0.6), y - 13, w, 1.3);
    }
  }

  /** Contagem de volta, no lugar em que caiu. */
  private drawReturn(ctx: CanvasRenderingContext2D, x: number, y: number, left: number) {
    ctx.strokeStyle = this.pal.hud[this.id];
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - left / CONFIG.match.respawnSec));
    ctx.stroke();
  }

  /** Quadro 3D da direção e do passo atuais, com a tinta levada por cima. */
  private drawModel(x: number, y: number) {
    const { ctx, sprite, pal, facing } = this;
    const px = sprite.canvas.width;
    const size = sheetCellSize();
    const [column, row] = sheetCell(facing, this.walk, this.walk !== 0 && this.sheet!.walks);
    sprite.setTransform(1, 0, 0, 1, 0, 0);
    sprite.globalCompositeOperation = 'source-over';
    sprite.clearRect(0, 0, px, px);
    sprite.drawImage(this.sheet!.canvas, column * px, row * px, px, px, 0, 0, px, px);
    // Só pinta onde há personagem.
    sprite.globalCompositeOperation = 'source-atop';
    sprite.setTransform(px / size, 0, 0, px / size, px / 2, px / 2);
    sprite.rotate(facing);
    for (const s of this.stains) {
      sprite.fillStyle = pal.paints[s.color].wet;
      sprite.globalAlpha = 0.9;
      sprite.beginPath();
      sprite.arc(s.x * 0.85, s.y * 0.85, s.r * 0.75, 0, Math.PI * 2);
      sprite.arc(s.x * 0.85 + s.r, s.y * 0.85 + s.r * 0.6, s.r * 0.35, 0, Math.PI * 2);
      sprite.fill();
    }
    sprite.globalAlpha = this.flash * 0.7;
    sprite.fillStyle = '#fff';
    sprite.fillRect(-size, -size, 2 * size, 2 * size);
    sprite.globalAlpha = 1;

    // Anel no chão com a cor do jogador: acha o personagem no meio da tinta sem contorno de desenho.
    const feet = y + 2.6;
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = 'rgba(12,12,16,.5)';
    ctx.beginPath();
    ctx.ellipse(x, feet, 5.6, 4.6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 0.4;
    ctx.strokeStyle = pal.hud[this.id];
    ctx.stroke();
    const back = this.recoil * 0.9;
    ctx.drawImage(sprite.canvas, x - size / 2 - Math.cos(facing) * back, y - size / 2 - Math.sin(facing) * back, size, size);
  }

  /** O tiro: o risco mostra de onde vem, a cabeça mostra exatamente onde está. */
  private drawShot(s: Shot, x: number, y: number) {
    const { ctx, pal } = this;
    if (!this.sees(x, y, CONFIG.visual.motion.streakLength + 2)) return;
    const paint = pal.paints[s.owner];
    const r = CONFIG.shot.radius;
    if (this.visual.on.movimento) {
      drawStreak(ctx, this.streaks[s.owner], x, y, Math.atan2(s.dy, s.dx), s.travelled);
    } else {
      const tail = Math.min(9, s.travelled);
      ctx.lineCap = 'round';
      ctx.strokeStyle = paint.wet;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = r * 1.3;
      ctx.beginPath();
      ctx.moveTo(x - s.dx * tail, y - s.dy * tail);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = paint.wet;
    ctx.strokeStyle = 'rgba(12,12,16,.5)';
    ctx.lineWidth = 0.25;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    ctx.beginPath();
    ctx.arc(x + pal.lx * 0.6, y + pal.ly * 0.6, 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  private camera(ctx: CanvasRenderingContext2D) {
    ctx.setTransform(this.scale, 0, 0, this.scale, -this.rect.x * this.scale, -this.rect.y * this.scale);
  }

  private sees(x: number, y: number, margin: number) {
    const r = this.rect;
    return x > r.x - margin && x < r.x + r.w + margin && y > r.y - margin && y < r.y + r.h + margin;
  }

  private repaint() {
    const { rect: r, pal, scale, world } = this;
    const { on, quality } = this.visual;
    if (on.piso) this.concrete.draw(this.floor, CONFIG.visual.quality[quality].floorTexels, pal);
    else drawFloor(this.floor, r, this.seed + this.id);

    for (const l of [this.shade, this.top]) l.clearRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
    if (on.oclusao) {
      const { walls, wallReach } = CONFIG.visual.occlusion;
      wallShade(this.shade, openAreas(world.arena), pal.shadow(walls), wallReach, scale);
    }
    if (pal.vignette > 0) {
      wallShade(this.shade, openAreas(world.arena), pal.shadow(pal.vignette), CONFIG.visual.grade.vignetteReach, scale);
    }
    for (const o of world.obstacles) {
      // Sombras de todos os obstáculos próximos, mesmo os da tela vizinha.
      if (!this.sees(o.x + o.w / 2, o.y + o.h / 2, 40)) continue;
      castShadow(this.shade, o, pal, scale);
      if (on.oclusao) contactShadow(this.shade, o, pal, scale);
      if (o.screen !== this.id) continue;
      this.paintObstacle(o);
    }
    if (on.feixes) this.beams.bake(this.shade, pal);
    this.splats.forEach((s) => this.paintFloor(s));
    this.compose(r.x + r.w / 2, r.y + r.h / 2, Math.max(r.w, r.h));
    this.refreshWet();
  }

  private paintFloor(s: SplatShape) {
    this.paint(this.floor, s);
  }

  private paint(ctx: CanvasRenderingContext2D, s: SplatShape) {
    const paint = this.pal.paints[s.splat.color];
    if (s.landed) this.paintDrops(ctx, s);
    if (this.visual.on.relevo) paintThick(ctx, s.body, paint, this.pal, 1);
    else paintFlat(ctx, s.body, paint);
  }

  private paintDrops(ctx: CanvasRenderingContext2D, s: SplatShape) {
    const paint = this.pal.paints[s.splat.color];
    if (this.visual.on.relevo) paintThick(ctx, s.dropsPath, paint, this.pal, 0.6);
    else paintFlat(ctx, s.dropsPath, paint);
  }

  /** Remonta um obstáculo com as últimas manchas dele; as quinas vêm por cima, uma vez só. */
  private paintObstacle(o: Obstacle) {
    const { top, pal } = this;
    const { on } = this.visual;
    top.clearRect(o.x - 1, o.y - 1, o.w + 2, o.h + 2);
    if (on.relevo) drawObstacleRelief(top, o, pal, on.brilho, this.seed);
    else drawObstacleFlat(top, o, pal);
    const hits = this.splats.filter((s) => s.splat.obstacle === o.id).slice(-30);
    if (!hits.length) return;
    top.save();
    obstaclePath(top, o);
    top.clip();
    top.globalAlpha = on.relevo ? 0.7 : 0.85;
    hits.forEach((s) => this.paint(top, s));
    top.restore();
    if (on.relevo) obstacleEdges(top, o, pal, true);
  }

  private ownObstacle(s: SplatShape) {
    const o = this.world.obstacles.find((ob) => ob.id === s.splat.obstacle);
    return o?.screen === this.id ? o : undefined;
  }

  /** Junta piso e sombras em volta de um ponto; só a região mudada é refeita. */
  private compose(x: number, y: number, radius: number) {
    const k = this.scale;
    const { width, height } = this.canvas;
    const x0 = clamp(Math.floor((x - radius - this.rect.x) * k), 0, width);
    const y0 = clamp(Math.floor((y - radius - this.rect.y) * k), 0, height);
    const w = clamp(Math.ceil((x + radius - this.rect.x) * k), 0, width) - x0;
    const h = clamp(Math.ceil((y + radius - this.rect.y) * k), 0, height) - y0;
    if (w <= 0 || h <= 0) return;
    const ctx = this.base;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.floor.canvas, x0, y0, w, h, x0, y0, w, h);
    ctx.drawImage(this.shade.canvas, x0, y0, w, h, x0, y0, w, h);
    ctx.restore();
  }

  /** Refaz o brilho das manchas que ainda não secaram, poucas vezes por segundo. */
  private refreshWet() {
    const { wetHz, maxWet } = CONFIG.visual.quality[this.visual.quality];
    // Defasado por tela, para o simulador não refazer todas no mesmo quadro.
    this.nextWet = (Math.floor(this.clock * wetHz + 1 - this.id / 4) + this.id / 4) / wetHz;
    const r = this.rect;
    if (this.wetShown[0]) this.wetFloor.clearRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
    if (this.wetShown[1]) this.wetTop.clearRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
    this.wetShown = [false, false];
    if (!this.visual.on.brilho) return;
    for (const s of this.splats.slice(-maxWet)) {
      const age = this.clock - s.born;
      if (age < CONFIG.visual.gloss.drySec) this.addWet(s, wetness(age));
    }
  }

  private addWet(s: SplatShape, wet: number) {
    if (!this.visual.on.brilho) return;
    const paint = this.pal.paints[s.splat.color];
    drawWet(this.wetFloor, s, paint, this.pal, wet);
    this.wetShown[0] = true;
    const o = this.ownObstacle(s);
    if (!o) return;
    this.wetTop.save();
    obstaclePath(this.wetTop, o);
    this.wetTop.clip();
    drawWet(this.wetTop, s, paint, this.pal, wet * 0.7, false);
    this.wetTop.restore();
    this.wetShown[1] = true;
  }

  /** Centro e raio da bolinha, em px de CSS dentro do canvas. */
  private ball() {
    const css = this.scale / this.dpr;
    const r = clamp(9 * css, 26, 38);
    const pad = r * 1.35;
    // Em uso, fica onde o dedo tocou; solta, descansa no canto.
    if (this.gesture.active) return { x: this.gesture.originX, y: this.gesture.originY, r };
    return { x: this.rect.w * css - pad, y: this.rect.h * css - pad, r };
  }

  /** A tela inteira aceita o dedo: o primeiro vira a bolinha, o segundo é o gatilho. */
  private bindBall() {
    const g = this.gesture;
    const c = this.canvas;
    let ball: number | null = null;
    let trigger: number | null = null;
    let box = c.getBoundingClientRect();
    c.addEventListener('pointerdown', (e) => {
      if (!this.interactive || e.button !== 0) return;
      e.preventDefault();
      const now = performance.now();
      if (ball === null) {
        box = c.getBoundingClientRect();
        ball = e.pointerId;
        g.down(e.clientX - box.left, e.clientY - box.top, now);
      } else if (trigger === null) {
        trigger = e.pointerId;
        g.triggerDown(now, e.clientX - box.left, e.clientY - box.top);
      } else return;
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      if (e.pointerId === ball) g.move(e.clientX - box.left, e.clientY - box.top);
      else if (e.pointerId === trigger) g.triggerMove(e.clientX - box.left, e.clientY - box.top);
    });
    const release = (e: PointerEvent, cancelled: boolean) => {
      if (e.pointerId === ball) {
        ball = null;
        if (cancelled) g.cancel();
        else g.up(performance.now());
      } else if (e.pointerId === trigger) {
        trigger = null;
        g.triggerUp();
      }
    };
    c.addEventListener('pointerup', (e) => release(e, false));
    c.addEventListener('pointercancel', (e) => release(e, true));
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private drawBall() {
    const { ctx, gesture: g } = this;
    const b = this.ball();
    const color = this.pal.hud[this.id];
    const d = Math.hypot(g.dx, g.dy);
    const k = d ? Math.min(d, b.r * 0.55) / d : 0;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    ctx.fillStyle = 'rgba(14,15,18,.34)';
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (g.aiming) {
      // Alavanca de mira do segundo dedo
      ctx.beginPath();
      ctx.arc(g.aimX, g.aimY, b.r * 1.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(g.aimX + g.adx * 0.55, g.aimY + g.ady * 0.55, b.r * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
    }

    const x = b.x + g.dx * k;
    const y = b.y + g.dy * k;
    ctx.fillStyle = color;
    ctx.globalAlpha = g.active ? 0.95 : 0.8;
    ctx.beginPath();
    ctx.arc(x, y, b.r * 0.66, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(14,15,18,.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

interface Actor {
  x: number;
  y: number;
  angle: number;
  /** Distância andada desde a última poeira. */
  dust: number;
  /** Quando mudou de direção bruscamente. */
  turned: number;
  ghosts: Ghost[];
  flashAt: number;
  flashAngle: number;
}

function layer(): CanvasRenderingContext2D {
  return document.createElement('canvas').getContext('2d')!;
}
