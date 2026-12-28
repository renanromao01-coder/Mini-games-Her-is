import { DISCOS, DISC_LENGTH, forward, goalY, type Disc, type DiscEvent, type DiscWorld } from '../../../shared/discos';

type Ctx = CanvasRenderingContext2D;
export const PLAYER = ['#ff2f92', '#19c3f0'];
const TAU = Math.PI * 2;
const L = DISC_LENGTH;
const W = DISCOS.width;
const MID = L / 2;
const LINE = 'rgba(214,226,255,.2)';

interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string }
interface Ring { x: number; y: number; life: number; max: number; size: number; color: string }

/** Mesa de discos em Canvas 2D. Tudo em coordenadas da mesa inteira; a moldura é um vão nela. */
export class DiscTable {
  readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d')!;
  private readonly table = document.createElement('canvas');
  private readonly glow = PLAYER.map((c) => glowSprite(c));
  private readonly white = glowSprite('#ffffff');
  scale = 1;
  ox = 0;
  oy = 0;
  private dpr = 1;
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private readonly trails = new Map<number, { x: number; y: number; hidden: boolean }[]>();
  private shake = 0;
  private flash = [0, 0];
  private clock = 0;

  /** Encaixa a mesa na área, deixando `top` e `bottom` px livres para os botões. */
  resize(width: number, height: number, top: number, bottom: number) {
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    const rim = 4;
    this.scale = Math.max(0.5, Math.min(width / (W + 2 * rim), (height - top - bottom) / (L + 2 * rim)));
    this.ox = (width - W * this.scale) / 2;
    this.oy = top + (height - top - bottom - L * this.scale) / 2;
    this.bake();
  }

  toTable(px: number, py: number) {
    return { x: (px - this.ox) / this.scale, y: (py - this.oy) / this.scale };
  }

  private camera(ctx: Ctx, dx = 0, dy = 0) {
    const k = this.scale * this.dpr;
    ctx.setTransform(k, 0, 0, k, (this.ox + dx) * this.dpr, (this.oy + dy) * this.dpr);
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

    for (const p of [0, 1]) {
      const y0 = p === 0 ? MID + DISCOS.gap / 2 : 0;
      const h = DISCOS.half;
      // Aro de luz na cor do dono
      c.save();
      c.shadowColor = PLAYER[p];
      c.shadowBlur = 16 * this.dpr;
      c.fillStyle = PLAYER[p];
      c.beginPath();
      c.roundRect(-1.3, y0 - 1.3, W + 2.6, h + 2.6, 5);
      c.fill();
      c.restore();
      c.save();
      c.beginPath();
      c.roundRect(0, y0, W, h, 4);
      c.clip();
      const top = c.createLinearGradient(0, y0, W, y0 + h);
      top.addColorStop(0, '#222838');
      top.addColorStop(0.5, '#191e2b');
      top.addColorStop(1, '#12151f');
      c.fillStyle = top;
      c.fillRect(0, y0, W, h);
      // Furinhos de ar
      c.fillStyle = 'rgba(255,255,255,.055)';
      for (let y = y0 + 3; y < y0 + h; y += 6) for (let x = 3; x < W; x += 6) c.fillRect(x - 0.3, y - 0.3, 0.6, 0.6);
      // Reflexo largo de lâmpada
      const shine = c.createLinearGradient(0, y0, W, y0 + h * 0.7);
      shine.addColorStop(0.3, 'rgba(255,255,255,0)');
      shine.addColorStop(0.45, 'rgba(255,255,255,.06)');
      shine.addColorStop(0.6, 'rgba(255,255,255,0)');
      c.fillStyle = shine;
      c.fillRect(0, y0, W, h);
      // Área do gol e meio-círculo do centro
      const line = goalY(p);
      const f = forward(p);
      const area = c.createRadialGradient(W / 2, line, 0, W / 2, line, 34);
      area.addColorStop(0, `${PLAYER[p]}66`);
      area.addColorStop(1, `${PLAYER[p]}00`);
      c.fillStyle = area;
      c.fillRect(0, y0, W, h);
      c.strokeStyle = LINE;
      c.lineWidth = 0.7;
      c.beginPath();
      c.arc(W / 2, line, 27, 0, TAU);
      c.stroke();
      c.beginPath();
      c.arc(W / 2, MID, 19, 0, TAU);
      c.stroke();
      c.beginPath();
      c.moveTo(0, MID - f * -(DISCOS.gap / 2 + 0.6));
      c.lineTo(W, MID - f * -(DISCOS.gap / 2 + 0.6));
      c.stroke();
      c.restore();
      // Boca do gol
      c.fillStyle = '#05060a';
      c.fillRect(W / 2 - DISCOS.goal / 2, line - (p === 0 ? 0.6 : 2), DISCOS.goal, 2.6);
      c.fillStyle = PLAYER[p];
      for (const x of [-1, 1]) {
        c.beginPath();
        c.arc(W / 2 + (x * DISCOS.goal) / 2, line, 1.5, 0, TAU);
        c.fill();
      }
    }
  }

  onEvent(e: DiscEvent) {
    if (e.type === 'hit') {
      const k = Math.min(1, e.power / 300);
      this.burst(e.x, e.y, PLAYER[e.by], 5 + k * 12, 40 + k * 120);
      if (e.perfect || e.cannon) this.ring(e.x, e.y, e.cannon ? 30 : 20, e.cannon ? PLAYER[e.by] : '#ffffff');
      this.shake = Math.max(this.shake, e.cannon ? 9 : e.perfect ? 5 : k * 2);
    } else if (e.type === 'wall') this.burst(e.x, e.y, '#cfe0ff', 3, 45);
    else if (e.type === 'goal') {
      const line = goalY(1 - e.by);
      this.burst(e.x, line, PLAYER[e.by], 70, 190);
      this.ring(e.x, line, 70, PLAYER[e.by]);
      this.shake = 13;
      this.flash[e.by] = 1;
    } else if (e.type === 'save') {
      this.burst(e.x, e.y, PLAYER[e.by], 26, 120);
      this.ring(e.x, e.y, 26, '#ffffff');
      this.shake = 6;
    } else if (e.type === 'target') {
      this.burst(e.x, e.y, '#ffd84a', 26, 110);
      this.ring(e.x, e.y, 24, '#ffd84a');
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

    this.flash.forEach((f, p) => {
      if (f <= 0) return;
      ctx.globalAlpha = f * 0.4;
      ctx.fillStyle = PLAYER[p];
      ctx.fillRect(0, 0, W, L);
      ctx.globalAlpha = 1;
      this.flash[p] = f - dt * 1.6;
    });

    if (w.target) this.drawTarget(ctx, w.target);
    w.mallets.forEach((m, p) => {
      if (m.wall > 0) this.drawWall(ctx, p, m.wall);
    });
    for (const d of w.discs) this.drawTrail(ctx, d);
    w.mallets.forEach((m, p) => {
      if (m.magnet > 0) this.drawMagnet(ctx, m.x, m.y, p);
    });
    for (const d of w.discs) {
      const x = d.prevX + (d.x - d.prevX) * mix;
      const y = d.prevY + (d.y - d.prevY) * mix;
      if (d.held) this.drawAim(ctx, w, d);
      // Quem lançou o fantasma ainda enxerga um vulto; quem defende, não.
      if (d.hidden <= 0) this.drawDisc(ctx, d, x, y, 1);
      else if (humans[d.last]) this.drawDisc(ctx, d, x, y, 0.16);
    }
    w.mallets.forEach((m, p) => this.drawMallet(ctx, m.x, m.y, p, m));
    this.drawEffects(ctx, dt);
    this.drawBezel(ctx);
  }

  private drawTrail(ctx: Ctx, d: Disc) {
    let t = this.trails.get(d.id);
    if (!t) {
      if (this.trails.size > 6) this.trails.clear();
      this.trails.set(d.id, (t = []));
    }
    t.push({ x: d.x, y: d.y, hidden: d.hidden > 0 });
    if (t.length > (d.cannon ? 18 : 12)) t.shift();
    if (d.last < 0) return;
    ctx.strokeStyle = PLAYER[d.last];
    ctx.lineCap = 'round';
    for (let i = 1; i < t.length; i++) {
      if (t[i].hidden || t[i - 1].hidden) continue;
      const k = i / t.length;
      ctx.globalAlpha = k * k * (d.cannon ? 0.75 : 0.42);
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
    ctx.globalAlpha = 1;
  }

  private drawMallet(ctx: Ctx, x: number, y: number, p: number, m: { frozen: number; cannon: boolean; ghost: boolean }) {
    const r = DISCOS.mallet.radius;
    ctx.fillStyle = 'rgba(0,0,0,.5)';
    ctx.beginPath();
    ctx.ellipse(x + 1.8, y + 2.6, r * 1.06, r * 1.04, 0, 0, TAU);
    ctx.fill();
    if (m.cannon || m.ghost) {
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

  private drawTarget(ctx: Ctx, t: { x: number; life: number }) {
    const r = DISCOS.target.radius * (1 + Math.sin(this.clock * 6) * 0.06);
    ctx.globalAlpha = Math.min(1, t.life * 1.5);
    ctx.strokeStyle = '#ffd84a';
    ctx.fillStyle = 'rgba(255,216,74,.2)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(t.x, MID, r, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawWall(ctx: Ctx, p: number, left: number) {
    const y = goalY(p) + forward(p) * 2.2;
    ctx.globalAlpha = left < 2 ? 0.45 + 0.4 * Math.sin(this.clock * 16) : 0.95;
    ctx.lineCap = 'round';
    for (const [width, color] of [[4.4, `${PLAYER[p]}88`], [1.5, '#fff']] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(W / 2 - DISCOS.goal / 2, y);
      ctx.lineTo(W / 2 + DISCOS.goal / 2, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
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

  /** Moldura entre os dois celulares: passa por cima do disco. */
  private drawBezel(ctx: Ctx) {
    ctx.fillStyle = '#07080c';
    ctx.fillRect(-3, MID - DISCOS.gap / 2 + 0.4, W + 6, DISCOS.gap - 0.8);
    ctx.fillStyle = 'rgba(255,255,255,.1)';
    ctx.fillRect(-3, MID - 0.15, W + 6, 0.3);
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
