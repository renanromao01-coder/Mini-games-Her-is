import { DISCOS, type Disc, type DiscEvent, type DiscWorld, type ItemKind, type Target } from '../../../shared/discos';
import { DiscTableShape, facing } from '../../../shared/mesa-discos';

type Ctx = CanvasRenderingContext2D;
/** Cores por lugar: em equipes, os dois do mesmo lado têm tons parecidos. */
export const COLORS = {
  equipes: ['#ff2f92', '#19c3f0', '#ff7a45', '#4a6dff'],
  todos: ['#ff2f92', '#19c3f0', '#ffc62e', '#5fd83a'],
};
export let PLAYER: string[] = COLORS.equipes;
const TAU = Math.PI * 2;
const ITEM: Record<ItemKind, string> = { energia: '#ffd84a', turbo: '#ff6a2b', disco: '#ffffff' };
const LINE = 'rgba(214,226,255,.2)';

interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string }
interface Ring { x: number; y: number; life: number; max: number; size: number; color: string }

/** Mesa de discos em Canvas 2D. Tudo em coordenadas da mesa inteira; a moldura é um vão nela. */
export class DiscTable {
  readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d')!;
  private readonly table = document.createElement('canvas');
  private glow = PLAYER.map((c) => glowSprite(c));
  private readonly white = glowSprite('#ffffff');
  scale = 1;
  private dpr = 1;
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private readonly trails = new Map<number, { x: number; y: number; hidden: boolean }[]>();
  private shake = 0;
  private flash = [0, 0, 0, 0];
  /** Sensação de velocidade: aro mais claro, linhas de vento e zoom. */
  private heat = 0;
  private zoom = 0;
  private readonly lines: { x: number; y: number; dx: number; dy: number; life: number; color: string }[] = [];
  private clock = 0;
  private shape = new DiscTableShape(facing(2, DISCOS.width, DISCOS.half, DISCOS.gap), DISCOS.width, DISCOS.half, DISCOS.gap);
  /** Lugar que este aparelho mostra sozinho; null mostra a mesa inteira. */
  private view: number | null = null;
  /** Meio da tela, em px. */
  private cx = 0;
  private cy = 0;

  setup(shape: DiscTableShape, mode: 'equipes' | 'todos', view: number | null = null) {
    this.shape = shape;
    this.view = view;
    PLAYER = COLORS[mode];
    this.glow = PLAYER.map((c) => glowSprite(c));
    this.trails.clear();
    this.sparks = [];
    this.rings = [];
  }

  /** Encaixa a mesa na área, deixando `top` e `bottom` px livres para os botões. */
  resize(width: number, height: number, top: number, bottom: number) {
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    const { shape, view } = this;
    if (view === null) {
      const rim = 4;
      const b = shape.bounds;
      this.scale = Math.max(0.5, Math.min(width / (b.x1 - b.x0 + 2 * rim), (height - top - bottom) / (b.y1 - b.y0 + 2 * rim)));
      this.cx = width / 2;
      this.cy = top + (height - top - bottom) / 2;
    } else {
      // Só o pedaço deste celular: as bordas que continuam no vizinho ficam rentes à borda da tela.
      const open = shape.open(view);
      const from = open.top ? 0 : top;
      this.scale = Math.max(0.5, Math.min(width / shape.width, (height - from - bottom) / shape.height));
      const [w, h] = [shape.width * this.scale, shape.height * this.scale];
      this.cx = open.left === open.right ? width / 2 : open.left ? w / 2 : width - w / 2;
      this.cy = open.top ? h / 2 : from + (height - from - bottom) / 2;
    }
    this.bake();
  }

  /** Centro e giro do que aparece na tela. */
  private get eye() {
    const { shape, view } = this;
    if (view !== null) return shape.seats[view];
    const b = shape.bounds;
    return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, turn: 0 };
  }

  toTable(px: number, py: number) {
    const { x, y, turn } = this.eye;
    const [u, v] = [(px - this.cx) / this.scale, (py - this.cy) / this.scale];
    const [c, s] = [Math.round(Math.cos(turn * TAU / 4)), Math.round(Math.sin(turn * TAU / 4))];
    return { x: x + u * c - v * s, y: y + u * s + v * c };
  }

  private camera(ctx: Ctx, dx = 0, dy = 0) {
    const { x, y, turn } = this.eye;
    const k = this.scale * this.dpr * (1 + (ctx === this.ctx ? this.zoom * 0.025 : 0));
    ctx.setTransform(k, 0, 0, k, (this.cx + dx) * this.dpr, (this.cy + dy) * this.dpr);
    ctx.rotate((-turn * TAU) / 4);
    ctx.translate(-x, -y);
  }

  /** Desenha nas coordenadas de um celular: origem no canto, gol embaixo. */
  private seat(ctx: Ctx, p: number, draw: (w: number, h: number) => void) {
    const { x, y, turn } = this.shape.seats[p];
    const { width, height } = this.shape;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((turn * TAU) / 4);
    ctx.translate(-width / 2, -height / 2);
    draw(width, height);
    ctx.restore();
  }

  /** Tampo, linhas e luzes: só muda com o tamanho da tela. */
  private bake() {
    this.table.width = this.canvas.width;
    this.table.height = this.canvas.height;
    const c = this.table.getContext('2d')!;
    const back = c.createRadialGradient(this.table.width / 2, this.table.height / 2, 0, this.table.width / 2, this.table.height / 2, this.table.height * 0.7);
    back.addColorStop(0, '#1b2030');
    back.addColorStop(1, '#07080c');
    c.fillStyle = back;
    c.fillRect(0, 0, this.table.width, this.table.height);
    this.camera(c);

    // Luz e reflexo são da mesa inteira: continuam de um celular para o outro.
    const b = this.shape.bounds;
    const top = c.createLinearGradient(b.x0, b.y0, b.x1, b.y1);
    top.addColorStop(0, '#252c3e');
    top.addColorStop(0.5, '#1a2030');
    top.addColorStop(1, '#11141e');
    const shine = c.createLinearGradient(b.x0, b.y0, b.x1, b.y0 + (b.y1 - b.y0) * 0.8);
    for (const at of [0.22, 0.62]) {
      shine.addColorStop(at, 'rgba(255,255,255,0)');
      shine.addColorStop(at + 0.1, 'rgba(255,255,255,.055)');
      shine.addColorStop(at + 0.2, 'rgba(255,255,255,0)');
    }
    this.shape.rects.forEach((q, p) => {
      const [x0, y0, rw, rh] = [q.x0, q.y0, q.x1 - q.x0, q.y1 - q.y0];
      // Aro de luz na cor do dono
      c.save();
      c.shadowColor = PLAYER[p];
      c.shadowBlur = 16 * this.dpr;
      c.fillStyle = PLAYER[p];
      c.beginPath();
      c.roundRect(x0 - 1.3, y0 - 1.3, rw + 2.6, rh + 2.6, 5);
      c.fill();
      c.restore();
      c.save();
      c.beginPath();
      c.roundRect(x0, y0, rw, rh, 3);
      c.clip();
      c.fillStyle = top;
      c.fillRect(x0, y0, rw, rh);
      // Furinhos de ar, na mesma malha para todos
      c.fillStyle = 'rgba(255,255,255,.055)';
      for (let y = Math.ceil(y0 / 6) * 6; y < y0 + rh; y += 6) for (let x = Math.ceil(x0 / 6) * 6; x < x0 + rw; x += 6) c.fillRect(x - 0.3, y - 0.3, 0.6, 0.6);
      c.fillStyle = shine;
      c.fillRect(x0, y0, rw, rh);
      this.seat(c, p, (w, h) => {
        const area = c.createRadialGradient(w / 2, h, 0, w / 2, h, 40);
        area.addColorStop(0, `${PLAYER[p]}66`);
        area.addColorStop(1, `${PLAYER[p]}00`);
        c.fillStyle = area;
        c.fillRect(0, 0, w, h);
        c.strokeStyle = LINE;
        c.lineWidth = 0.7;
        c.beginPath();
        c.arc(w / 2, h, 27, 0, TAU);
        c.stroke();
        c.lineWidth = 0.5;
        c.strokeRect(4, 4, w - 8, h - 8);
      });
      c.restore();
    });
    // Passagens: círculo e linha que se completam na tela do vizinho
    for (const m of this.shape.seams) {
      const [mx, my] = [m.x + (m.tx * m.length) / 2, m.y + (m.ty * m.length) / 2];
      c.save();
      c.beginPath();
      for (const q of [this.shape.rects[m.a], this.shape.rects[m.b]]) c.rect(q.x0, q.y0, q.x1 - q.x0, q.y1 - q.y0);
      c.clip();
      c.strokeStyle = LINE;
      c.lineWidth = 0.7;
      c.beginPath();
      c.arc(mx, my, Math.min(19, m.length * 0.3), 0, TAU);
      c.stroke();
      // O aro colorido abre na passagem.
      c.restore();
      c.fillStyle = '#2a3145';
      const g = DISCOS.gap / 2 + 0.2;
      c.save();
      c.transform(m.tx, m.ty, m.nx, m.ny, m.x, m.y);
      c.fillRect(2, -g, m.length - 4, g * 2);
      c.restore();
    }
    this.shape.seats.forEach((_, p) => this.seat(c, p, (w, h) => {
      // Boca do gol
      c.fillStyle = '#05060a';
      c.fillRect((w - DISCOS.goal) / 2, h - 0.6, DISCOS.goal, 2.6);
      c.fillStyle = PLAYER[p];
      for (const x of [-1, 1]) {
        c.beginPath();
        c.arc(w / 2 + (x * DISCOS.goal) / 2, h, 1.5, 0, TAU);
        c.fill();
      }
    }));
  }

  onEvent(e: DiscEvent) {
    if (e.type === 'hit') {
      const k = Math.min(1, e.power / 300);
      this.burst(e.x, e.y, PLAYER[e.by], 5 + k * 12, 40 + k * 120);
      if (e.perfect || e.cannon) this.ring(e.x, e.y, e.cannon ? 30 : 20, e.cannon ? PLAYER[e.by] : '#ffffff');
      this.shake = Math.max(this.shake, e.cannon ? 9 : e.perfect ? 5 : k * 3);
      this.zoom = Math.max(this.zoom, e.cannon ? 1 : e.perfect ? 0.6 : k * k * 0.4);
    } else if (e.type === 'wall') this.burst(e.x, e.y, '#cfe0ff', 3, 45);
    else if (e.type === 'goal') {
      const color = PLAYER[e.by < 0 ? e.on : e.by];
      this.burst(e.x, e.y, color, 70, 190);
      this.ring(e.x, e.y, 70, color);
      this.shake = 13;
      this.zoom = 1;
      this.flash[e.by < 0 ? e.on : e.by] = 1;
    } else if (e.type === 'out') {
      this.burst(this.shape.seats[e.player].x, this.shape.seats[e.player].y, PLAYER[e.player], 90, 220);
      this.shake = 16;
    } else if (e.type === 'poof') {
      this.burst(e.x, e.y, '#d9c8ff', 14, 70);
      this.ring(e.x, e.y, 11, '#d9c8ff');
    } else if (e.type === 'extra') {
      this.burst(e.x, e.y, '#ffffff', 26, 120);
      this.ring(e.x, e.y, 34, '#ffffff');
      this.shake = Math.max(this.shake, 4);
    } else if (e.type === 'launch') {
      this.burst(e.x, e.y, PLAYER[e.by], 40, 200);
      this.ring(e.x, e.y, 34, PLAYER[e.by]);
      this.shake = 9;
      this.zoom = 1;
    } else if (e.type === 'save') {
      this.burst(e.x, e.y, PLAYER[e.by], 26, 120);
      this.ring(e.x, e.y, 26, '#ffffff');
      this.shake = 6;
    } else if (e.type === 'target') {
      this.burst(e.x, e.y, ITEM[e.kind], 26, 110);
      this.ring(e.x, e.y, 24, ITEM[e.kind]);
      if (e.kind === 'turbo') this.zoom = 0.8;
    }
  }

  private burst(x: number, y: number, color: string, count: number, speed: number) {
    for (let i = 0; i < count && this.sparks.length < 260; i++) {
      const a = Math.random() * TAU;
      const v = speed * (0.25 + Math.random() * 0.75);
      const max = 0.25 + Math.random() * 0.4;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, size: 0.5 + Math.random() * 0.9, color });
    }
  }

  private ring(x: number, y: number, size: number, color: string) {
    this.rings.push({ x, y, life: 0.4, max: 0.4, size, color });
  }

  /** `me` é quem vê os próprios discos fantasma como sombra; null mostra para os dois lados. */
  render(w: DiscWorld, mix: number, dt: number, humans: readonly boolean[]) {
    const { ctx } = this;
    this.clock += dt;
    this.shake *= Math.exp(-dt * 9);
    const s = this.shake;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.table, 0, 0);
    this.camera(ctx, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    const top = w.discs.reduce((m, d) => Math.max(m, Math.hypot(d.vx, d.vy)), 0);
    this.heat += (Math.max(0, Math.min(1, (top - 120) / 260)) - this.heat) * Math.min(1, dt * 4);
    this.zoom *= Math.exp(-dt * 8);
    ctx.save();
    if (this.view !== null) this.seatClip(ctx, this.view);
    this.drawHeat(ctx);

    this.flash.forEach((f, p) => {
      if (f <= 0) return;
      ctx.globalAlpha = f * 0.4;
      ctx.fillStyle = PLAYER[p];
      for (const q of this.shape.rects) ctx.fillRect(q.x0, q.y0, q.x1 - q.x0, q.y1 - q.y0);
      ctx.globalAlpha = 1;
      this.flash[p] = f - dt * 1.6;
    });

    if (w.target) this.drawTarget(ctx, w.target);
    w.mallets.forEach((m, p) => {
      if (m.out) this.drawOut(ctx, p);
      else if (m.wall > 0) this.drawWall(ctx, p, m.wall);
    });
    this.drawLines(ctx, w, dt);
    for (const d of w.discs) this.drawTrail(ctx, d);
    w.mallets.forEach((m, p) => {
      if (m.magnet > 0) this.drawMagnet(ctx, m.x, m.y, p);
    });
    for (const d of w.discs) {
      const x = d.prevX + (d.x - d.prevX) * mix;
      const y = d.prevY + (d.y - d.prevY) * mix;
      if (d.held) this.drawAim(ctx, w, d);
      // Quem lançou o fantasma ainda enxerga um vulto; quem defende, não.
      if (d.stopped) this.drawStopped(ctx, w, d);
      if (d.hidden <= 0) this.drawDisc(ctx, d, x, y, d.fake && humans[d.last] && humans.filter(Boolean).length === 1 ? 0.45 : 1);
      else if (humans[d.last]) this.drawDisc(ctx, d, x, y, 0.16);
    }
    w.mallets.forEach((m, p) => { if (!m.out) this.drawMallet(ctx, m.x, m.y, p, m); });
    this.drawEffects(ctx, dt);
    if (this.view === null) this.drawBezel(ctx);
    if (w.target) this.drawSymbol(ctx, w.target);
    ctx.restore();
  }

  /** Só o próprio pedaço, com folga para o disco entrar no gol. */
  private seatClip(ctx: Ctx, p: number) {
    const { x, y, turn } = this.shape.seats[p];
    const { width, height } = this.shape;
    const m = ctx.getTransform();
    ctx.translate(x, y);
    ctx.rotate((turn * TAU) / 4);
    ctx.beginPath();
    ctx.rect(-width / 2 - 1.5, -height / 2 - 1.5, width + 3, height + 12);
    ctx.setTransform(m);
    ctx.clip();
  }

  private drawTrail(ctx: Ctx, d: Disc) {
    let t = this.trails.get(d.id);
    if (!t) {
      if (this.trails.size > 24) this.trails.clear();
      this.trails.set(d.id, (t = []));
    }
    t.push({ x: d.x, y: d.y, hidden: d.hidden > 0 });
    // Rastro cresce com a velocidade.
    const speed = Math.hypot(d.vx, d.vy);
    const size = 8 + Math.round(Math.min(1, speed / 360) * 14);
    while (t.length > size) t.shift();
    if (d.last < 0) return;
    ctx.strokeStyle = PLAYER[d.last];
    ctx.lineCap = 'round';
    for (let i = 1; i < t.length; i++) {
      if (t[i].hidden || t[i - 1].hidden) continue;
      const k = i / t.length;
      ctx.globalAlpha = k * k * (d.cannon ? 0.8 : 0.3 + Math.min(1, speed / 360) * 0.4);
      ctx.lineWidth = DISCOS.disc.radius * 1.8 * k;
      ctx.beginPath();
      ctx.moveTo(t[i - 1].x, t[i - 1].y);
      ctx.lineTo(t[i].x, t[i].y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawDisc(ctx: Ctx, d: Disc, x: number, y: number, alpha: number) {
    const r = DISCOS.disc.radius;
    // Rápido, o disco estica na direção em que vai.
    const speed = Math.hypot(d.vx, d.vy);
    const pull = d.held || d.stopped ? 0 : Math.min(0.42, Math.max(0, speed - 90) / 700);
    ctx.save();
    ctx.translate(x, y);
    const dir = Math.atan2(d.vy, d.vx);
    ctx.rotate(dir);
    ctx.scale(1 + pull, 1 - pull * 0.45);
    ctx.rotate(-dir);
    ctx.translate(-x, -y);
    ctx.globalAlpha = alpha * 0.45;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(x + 1, y + 1.6, r * 1.05, r * 1.02, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = alpha * (d.last < 0 ? 0.35 : 0.7);
    const g = d.last < 0 ? this.white : this.glow[d.last];
    ctx.drawImage(g, x - r * 3, y - r * 3, r * 6, r * 6);
    ctx.globalAlpha = alpha;
    const body = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(1, '#aeb7c9');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = d.last < 0 ? '#5d6578' : PLAYER[d.last];
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, 0, TAU);
    ctx.stroke();
    // O giro mostra para que lado vai o efeito
    if (Math.abs(d.spin) > 0.15) {
      const a = this.clock * d.spin * 9;
      ctx.lineWidth = 0.8;
      for (const o of [0, Math.PI]) {
        ctx.beginPath();
        ctx.arc(x, y, r * 1.35, a + o, a + o + 1);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private drawMallet(ctx: Ctx, x: number, y: number, p: number, m: { frozen: number; turbo: number; vx: number; vy: number; cannon: boolean; ghost: boolean; trick: boolean }) {
    const r = DISCOS.mallet.radius;
    ctx.fillStyle = 'rgba(0,0,0,.5)';
    ctx.beginPath();
    ctx.ellipse(x + 1.8, y + 2.6, r * 1.06, r * 1.04, 0, 0, TAU);
    ctx.fill();
    if (m.turbo > 0) {
      for (let i = 3; i > 0; i--) {
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = PLAYER[p];
        ctx.beginPath();
        ctx.arc(x - m.vx * i * 0.018, y - m.vy * i * 0.018, r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 0.9;
      const a = this.clock * 12;
      for (const o of [0, 2.1, 4.2]) { ctx.beginPath(); ctx.arc(x, y, r + 2, a + o, a + o + 1.1); ctx.stroke(); }
    }
    if (m.cannon || m.ghost || m.trick) {
      const pulse = 1 + Math.sin(this.clock * 14) * 0.08;
      ctx.drawImage(m.cannon ? this.glow[p] : this.white, x - r * 2.7 * pulse, y - r * 2.7 * pulse, r * 5.4 * pulse, r * 5.4 * pulse);
    }
    const disc = (radius: number, dark: number, light: number, lift: number) => {
      const g = ctx.createRadialGradient(x - radius * 0.4, y - radius * 0.5 - lift, radius * 0.1, x, y - lift, radius);
      g.addColorStop(0, shade(PLAYER[p], light));
      g.addColorStop(1, shade(PLAYER[p], dark));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y - lift, radius, 0, TAU);
      ctx.fill();
    };
    disc(r, 0.45, 1, 0);
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = 0.5;
    ctx.stroke();
    disc(r * 0.72, 0.32, 0.62, 0);
    disc(r * 0.44, 0.7, 1.5, 1);
    if (m.frozen > 0) {
      ctx.fillStyle = 'rgba(190,235,255,.6)';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (let i = 0; i < 9; i++) ctx.lineTo(x + Math.cos((i / 9) * TAU) * r * (i % 2 ? 1.02 : 1.25), y + Math.sin((i / 9) * TAU) * r * (i % 2 ? 1.02 : 1.25));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawAim(ctx: Ctx, w: DiscWorld, d: Disc) {
    const a = w.aimOf(d);
    ctx.fillStyle = '#fff';
    for (let i = 1; i < 11; i++) {
      ctx.globalAlpha = 1 - i / 11;
      ctx.beginPath();
      ctx.arc(d.x + Math.cos(a) * i * 6, d.y + Math.sin(a) * i * 6, 0.85, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(d.x, d.y, DISCOS.disc.radius + 1.6, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - d.held!.time / DISCOS.grip.hold));
    ctx.stroke();
  }

  /** Tampo esquenta com a velocidade: aro pulsa nas bordas. */
  private drawHeat(ctx: Ctx) {
    if (this.heat < 0.05) return;
    ctx.globalAlpha = this.heat * (0.55 + Math.sin(this.clock * 18) * 0.2);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 0.6 + this.heat * 1.2;
    for (const q of this.shape.rects) {
      ctx.beginPath();
      ctx.roundRect(q.x0, q.y0, q.x1 - q.x0, q.y1 - q.y0, 4);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** Riscos de vento ao lado do disco rápido. */
  private drawLines(ctx: Ctx, w: DiscWorld, dt: number) {
    for (const d of w.discs) {
      const v = Math.hypot(d.vx, d.vy);
      if (v < 210 || d.hidden > 0 || d.held || d.stopped || this.lines.length > 60 || Math.random() > dt * v * 0.22) continue;
      const side = (Math.random() - 0.5) * 20;
      const [dx, dy] = [d.vx / v, d.vy / v];
      this.lines.push({ x: d.x - dy * side, y: d.y + dx * side, dx: dx * v * 0.05, dy: dy * v * 0.05, life: 0.22, color: d.last < 0 ? '#ffffff' : PLAYER[d.last] });
    }
    ctx.lineWidth = 0.55;
    for (let i = this.lines.length - 1; i >= 0; i--) {
      const l = this.lines[i];
      if ((l.life -= dt) <= 0) { this.lines.splice(i, 1); continue; }
      ctx.globalAlpha = (l.life / 0.22) * 0.75;
      ctx.strokeStyle = l.color;
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(l.x - l.dx, l.y - l.dy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawStopped(ctx: Ctx, w: DiscWorld, d: Disc) {
    const { by, time } = d.stopped!;
    const k = time / DISCOS.stop.time;
    const a = w.stopAim(d);
    ctx.strokeStyle = PLAYER[by];
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 3; i++) {
      const q = (1 - k + i / 3) % 1;
      ctx.globalAlpha = 1 - q;
      ctx.beginPath();
      ctx.arc(d.x, d.y, DISCOS.disc.radius + 1 + q * 13, 0, TAU);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    for (let i = 1; i < 16; i++) {
      ctx.globalAlpha = (1 - i / 16) * (0.4 + k * 0.6);
      ctx.beginPath();
      ctx.arc(d.x + Math.cos(a) * i * 7, d.y + Math.sin(a) * i * 7, 0.8, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** Quem saiu: celular apagado e gol fechado. */
  private drawOut(ctx: Ctx, p: number) {
    this.seat(ctx, p, (w, h) => {
      ctx.fillStyle = 'rgba(5,6,10,.62)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#7d8494';
      ctx.fillRect((w - DISCOS.goal) / 2, h - 1.6, DISCOS.goal, 1.6);
    });
  }

  private drawTarget(ctx: Ctx, t: Target) {
    const r = DISCOS.target.radius * (1 + Math.sin(this.clock * 6) * 0.06);
    ctx.globalAlpha = Math.min(1, t.life * 1.5);
    ctx.strokeStyle = ITEM[t.kind];
    ctx.fillStyle = `${ITEM[t.kind]}38`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(t.x, t.y, r, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawSymbol(ctx: Ctx, t: Target) {
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate((this.eye.turn * TAU) / 4);
    if (this.view !== null) {
      // Metade do item está na tela do vizinho: o desenho vem um pouco para dentro da sua.
      const at = this.shape.toLocal(this.view, t);
      const [w, h] = [this.shape.width / 2 - 5.5, this.shape.height / 2 - 5.5];
      ctx.translate(Math.max(-w, Math.min(w, at.x)) - at.x, Math.max(-h, Math.min(h, at.y)) - at.y);
    }
    ctx.fillStyle = ctx.strokeStyle = ITEM[t.kind];
    ctx.lineWidth = 1;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    if (t.kind === 'energia') {
      for (const [x, y] of [[0.9, -3.6], [-2.4, 0.7], [-0.2, 0.7], [-0.9, 3.6], [2.4, -0.7], [0.2, -0.7]]) ctx.lineTo(x, y);
      ctx.fill();
    } else if (t.kind === 'turbo') {
      for (const o of [-1.8, 1.4]) { ctx.moveTo(o - 1, -2.4); ctx.lineTo(o + 1.2, 0); ctx.lineTo(o - 1, 2.4); }
      ctx.stroke();
    } else {
      ctx.moveTo(-2.4, 0);
      ctx.lineTo(2.4, 0);
      ctx.moveTo(0, -2.4);
      ctx.lineTo(0, 2.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawWall(ctx: Ctx, p: number, left: number) {
    this.seat(ctx, p, (w, h) => {
      ctx.globalAlpha = left < 2 ? 0.45 + 0.4 * Math.sin(this.clock * 16) : 0.95;
      ctx.lineCap = 'round';
      for (const [width, color] of [[4.4, `${PLAYER[p]}88`], [1.5, '#fff']] as const) {
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo((w - DISCOS.goal) / 2, h - 2.2);
        ctx.lineTo((w + DISCOS.goal) / 2, h - 2.2);
        ctx.stroke();
      }
    });
  }

  private drawMagnet(ctx: Ctx, x: number, y: number, p: number) {
    ctx.strokeStyle = PLAYER[p];
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 3; i++) {
      const k = 1 - ((this.clock * 1.3 + i / 3) % 1);
      ctx.globalAlpha = (1 - k) * 0.8;
      ctx.beginPath();
      ctx.arc(x, y, 9 + k * 30, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawEffects(ctx: Ctx, dt: number) {
    this.sparks = this.sparks.filter((s) => (s.life -= dt) > 0);
    for (const s of this.sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - 3 * dt;
      s.vy *= 1 - 3 * dt;
      ctx.globalAlpha = s.life / s.max;
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
    }
    this.rings = this.rings.filter((r) => (r.life -= dt) > 0);
    for (const r of this.rings) {
      const k = 1 - r.life / r.max;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.4 * (1 - k) + 0.3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.size * Math.sqrt(k), 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** Moldura entre os celulares: passa por cima do disco. */
  private drawBezel(ctx: Ctx) {
    for (const m of this.shape.seams) {
      const g = DISCOS.gap / 2 - 0.4;
      ctx.save();
      ctx.transform(m.tx, m.ty, m.nx, m.ny, m.x, m.y);
      ctx.fillStyle = '#07080c';
      ctx.fillRect(-3, -g, m.length + 6, g * 2);
      ctx.fillStyle = 'rgba(255,255,255,.1)';
      ctx.fillRect(-3, -0.15, m.length + 6, 0.3);
      ctx.restore();
    }
  }
}

function glowSprite(color: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, color);
  g.addColorStop(0.35, `${color}88`);
  g.addColorStop(1, `${color}00`);
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return c;
}

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.round(k <= 1 ? v * k : v + (255 - v) * (k - 1));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
