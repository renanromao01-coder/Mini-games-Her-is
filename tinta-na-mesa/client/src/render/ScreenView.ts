import { COLORS, CONFIG } from '../../../shared/config';
import { clamp, type Rect } from '../../../shared/geometry';
import type { Obstacle } from '../../../shared/obstacles';
import type { World, WorldEvent } from '../../../shared/world';
import { BallGesture } from '../input/gesture';
import { drawCharacter, makeStain, type Stain } from './character';
import { ConcreteFloor } from './floor';
import { drawObstacleRelief, obstacleEdges } from './obstacle';
import { Palette } from './palette';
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
  private readonly ctx = this.canvas.getContext('2d')!;
  /** Camadas persistentes, redesenhadas só quando algo muda nelas. */
  private readonly floor = layer(); // piso com as manchas
  private readonly shade = layer(); // sombras e oclusão, por cima da tinta
  private readonly base = layer(); // floor + shade, o que vai para a tela a cada quadro
  private readonly top = layer(); // obstáculos tingidos
  private readonly wetFloor = layer(); // brilho da tinta molhada no piso
  private readonly wetTop = layer(); // o mesmo, em cima dos obstáculos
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
  private flash = 0;

  constructor(
    private readonly world: World,
    private readonly id: number,
    private readonly seed: number,
    /** Compartilhado entre as telas; depois de mudar, chamar resize(). */
    private readonly visual: VisualSettings,
  ) {
    this.rect = world.arena.screens[id];
    this.concrete = new ConcreteFloor(this.rect, seed);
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
    this.characterShade = characterShade(this.pal, this.scale, this.visual.on.oclusao);
    this.repaint();
  }

  clearPaint() {
    this.splats = [];
    this.stains = [];
    this.repaint();
  }

  onEvent(e: WorldEvent) {
    if (e.type === 'shot' && e.owner === this.id) this.recoil = 1;
    if (e.type === 'hit' && e.target === this.id) {
      this.flash = 1;
      this.stains.push(makeStain(e.by, e.seed));
      if (this.stains.length > 16) this.stains.shift();
    }
    if (e.type === 'splat' && this.sees(e.splat.x, e.splat.y, e.splat.radius * SPLAT_REACH)) {
      const shape = shapeSplat(e.splat, this.clock);
      this.splats.push(shape);
      this.paintFloor(shape);
      const hit = this.ownObstacle(shape);
      if (hit) this.paintObstacle(hit);
      this.compose(shape.splat.x, shape.splat.y, shape.splat.radius * SPLAT_REACH + 1);
      this.addWet(shape, 1);
    }
  }

  /** `alpha` é a fração do próximo passo da simulação, para o movimento sair liso. */
  render(alpha: number, dt: number) {
    const { ctx, world, pal } = this;
    this.clock += dt;
    if (this.clock >= this.nextWet) this.refreshWet();
    const mix = (a: number, b: number) => a + (b - a) * alpha;
    const me = world.players[this.id];

    const moved = Math.hypot(me.x - me.prevX, me.y - me.prevY) * CONFIG.tickRate;
    this.walk = moved > 1 ? this.walk + moved * dt * 0.42 : 0;
    this.recoil = Math.max(0, this.recoil - dt * 9);
    this.flash = Math.max(0, this.flash - dt * 5);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.base.canvas, 0, 0);
    if (this.wetShown[0]) ctx.drawImage(this.wetFloor.canvas, 0, 0);
    this.camera(ctx);
    // Sombra de todos: a de quem está na borda pode alcançar a tela vizinha.
    for (const p of world.players) {
      const x = mix(p.prevX, p.x);
      const y = mix(p.prevY, p.y);
      const half = CHARACTER_SHADE / 2;
      if (this.sees(x, y, half)) {
        ctx.drawImage(this.characterShade, x - half, y - half, CHARACTER_SHADE, CHARACTER_SHADE);
      }
    }

    ctx.lineCap = 'round';
    for (const s of world.shots) {
      const x = mix(s.prevX, s.x);
      const y = mix(s.prevY, s.y);
      if (!this.sees(x, y, 12)) continue;
      const tail = Math.min(9, s.travelled);
      const color = pal.paints[s.owner].wet;
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = CONFIG.shot.radius * 1.3;
      ctx.beginPath();
      ctx.moveTo(x - s.dx * tail, y - s.dy * tail);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.strokeStyle = 'rgba(36,31,48,.7)';
      ctx.lineWidth = 0.4;
      ctx.beginPath();
      ctx.arc(x, y, CONFIG.shot.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath();
      ctx.arc(x - 0.45, y - 0.5, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    drawCharacter(ctx, {
      x: mix(me.prevX, me.x), y: mix(me.prevY, me.y), angle: me.angle, color: this.id,
      walk: this.walk, recoil: this.recoil, flash: this.flash, stains: this.stains,
    }, pal, this.visual.on.brilho);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.top.canvas, 0, 0);
    if (this.wetShown[1]) ctx.drawImage(this.wetTop.canvas, 0, 0);
    this.drawBall();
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
    for (const o of world.obstacles) {
      // Sombras de todos os obstáculos próximos, mesmo os da tela vizinha.
      if (!this.sees(o.x + o.w / 2, o.y + o.h / 2, 40)) continue;
      castShadow(this.shade, o, pal, scale);
      if (on.oclusao) contactShadow(this.shade, o, pal, scale);
      if (o.screen !== this.id) continue;
      this.paintObstacle(o);
    }
    this.splats.forEach((s) => this.paintFloor(s));
    this.compose(r.x + r.w / 2, r.y + r.h / 2, Math.max(r.w, r.h));
    this.refreshWet();
  }

  private paintFloor(s: SplatShape) {
    this.paint(this.floor, s);
  }

  private paint(ctx: CanvasRenderingContext2D, s: SplatShape) {
    const paint = this.pal.paints[s.splat.color];
    if (this.visual.on.relevo) {
      paintThick(ctx, s.dropsPath, paint, this.pal, 0.6);
      paintThick(ctx, s.body, paint, this.pal, 1);
    } else {
      paintFlat(ctx, s.dropsPath, paint);
      paintFlat(ctx, s.body, paint);
    }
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
    this.nextWet = this.clock + 1 / wetHz;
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
    const r = clamp(10 * css, 24, 40);
    const pad = r * 1.35;
    return { x: this.rect.w * css - pad, y: this.rect.h * css - pad, r };
  }

  private bindBall() {
    const g = this.gesture;
    const c = this.canvas;
    let pointer: number | null = null;
    c.addEventListener('pointerdown', (e) => {
      const b = this.ball();
      const box = c.getBoundingClientRect();
      const d = Math.hypot(e.clientX - box.left - b.x, e.clientY - box.top - b.y);
      if (pointer !== null || d > b.r * 1.35) return;
      pointer = e.pointerId;
      c.setPointerCapture(pointer);
      g.down(e.clientX, e.clientY, performance.now());
    });
    c.addEventListener('pointermove', (e) => {
      if (e.pointerId === pointer) g.move(e.clientX, e.clientY);
    });
    c.addEventListener('pointerup', (e) => {
      if (e.pointerId !== pointer) return;
      pointer = null;
      g.up(performance.now());
    });
    c.addEventListener('pointercancel', (e) => {
      if (e.pointerId !== pointer) return;
      pointer = null;
      g.cancel();
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private drawBall() {
    const { ctx, gesture: g } = this;
    const b = this.ball();
    const color = this.pal.hud[this.id];
    const d = Math.hypot(g.dx, g.dy);
    const k = d ? Math.min(d, b.r * 0.55) / d : 0;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    ctx.fillStyle = 'rgba(36,31,48,.16)';
    ctx.strokeStyle = 'rgba(36,31,48,.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const x = b.x + g.dx * k;
    const y = b.y + g.dy * k;
    ctx.globalAlpha = g.active ? 0.95 : 0.7;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, b.r * (g.active ? 0.72 : 0.78), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    ctx.beginPath();
    ctx.ellipse(x - b.r * 0.25, y - b.r * 0.32, b.r * 0.2, b.r * 0.12, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function layer(): CanvasRenderingContext2D {
  return document.createElement('canvas').getContext('2d')!;
}
