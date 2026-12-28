import { COLORS, CONFIG } from '../../../shared/config';
import { clamp, type Rect } from '../../../shared/geometry';
import type { Splat, World, WorldEvent } from '../../../shared/world';
import { BallGesture } from '../input/gesture';
import { drawCharacter, makeStain, type Stain } from './character';
import { ConcreteFloor } from './floor';
import type { VisualSettings } from './quality';
import { drawFloor, drawObstacle, obstaclePath } from './scenery';
import { drawSplat, SPLAT_REACH } from './splat';

/**
 * Um celular: canvas que mostra só o próprio recorte do mundo, mais a bolinha de controle.
 * Tudo é desenhado em coordenadas globais; é o recorte que faz o tiro "trocar de tela".
 */
export class ScreenView {
  readonly canvas = document.createElement('canvas');
  readonly gesture = new BallGesture();
  private readonly ctx = this.canvas.getContext('2d')!;
  /** Camadas persistentes: chão com manchas e obstáculos tingidos. */
  private readonly floor = document.createElement('canvas').getContext('2d')!;
  private readonly top = document.createElement('canvas').getContext('2d')!;
  private readonly rect: Rect;
  private readonly concrete: ConcreteFloor;
  private splats: Splat[] = [];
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
    for (const c of [this.canvas, this.floor.canvas, this.top.canvas]) {
      c.width = Math.round(this.rect.w * this.scale);
      c.height = Math.round(this.rect.h * this.scale);
    }
    this.camera(this.floor);
    this.camera(this.top);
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
      this.splats.push(e.splat);
      this.paint(e.splat);
    }
  }

  /** `alpha` é a fração do próximo passo da simulação, para o movimento sair liso. */
  render(alpha: number, dt: number) {
    const { ctx, world } = this;
    const mix = (a: number, b: number) => a + (b - a) * alpha;
    const me = world.players[this.id];

    const moved = Math.hypot(me.x - me.prevX, me.y - me.prevY) * CONFIG.tickRate;
    this.walk = moved > 1 ? this.walk + moved * dt * 0.42 : 0;
    this.recoil = Math.max(0, this.recoil - dt * 9);
    this.flash = Math.max(0, this.flash - dt * 5);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.floor.canvas, 0, 0);
    this.camera(ctx);

    ctx.lineCap = 'round';
    for (const s of world.shots) {
      const x = mix(s.prevX, s.x);
      const y = mix(s.prevY, s.y);
      if (!this.sees(x, y, 12)) continue;
      const tail = Math.min(9, s.travelled);
      const color = COLORS[s.owner].hex;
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
    });

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.top.canvas, 0, 0);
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
    const r = this.rect;
    if (this.visual.floor) this.concrete.draw(this.floor, CONFIG.visual.quality[this.visual.quality].floorTexels);
    else drawFloor(this.floor, r, this.seed + this.id);
    this.top.clearRect(r.x, r.y, r.w, r.h);
    for (const o of this.world.obstacles) if (o.screen === this.id) drawObstacle(this.top, o, this.scale);
    this.splats.forEach((s) => this.paint(s));
  }

  private paint(s: Splat) {
    drawSplat(this.floor, s);
    const o = this.world.obstacles.find((ob) => ob.id === s.obstacle);
    if (o?.screen !== this.id) return;
    this.top.save();
    obstaclePath(this.top, o);
    this.top.clip();
    this.top.globalAlpha = 0.85;
    drawSplat(this.top, s);
    this.top.restore();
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
    const color = COLORS[this.id].hex;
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
