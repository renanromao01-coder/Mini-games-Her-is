// Desenha os golpes do modo Duelo num canvas por cima da arena.
// Linha do tempo (ms desde o início do golpe):
//   0 → CHARGE_END   a carta vencedora junta energia
//   CHARGE_END → IMPACT   o golpe viaja até a outra carta
//   IMPACT → STRIKE_END   impacto, faíscas e onda de choque
import { Strike, StrikeShape } from '../data/duel';

export const CHARGE_END = 320;
export const IMPACT = 780;
export const STRIKE_END = 1500;

const INK = '#0b1020';

interface Pt {
  x: number;
  y: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  gravity: number;
  square?: boolean;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const easeIn = (t: number) => t * t;
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

export class StrikeAnimator {
  private particles: Particle[] = [];
  private lastT = 0;
  private boltSeed: Pt[] = [];
  private boltTime = -1;
  private impacted = false;

  constructor(
    private strike: Strike,
    private from: Pt,
    private to: Pt,
    private cardW: number,
    private cardH: number,
  ) {}

  /** Desenha o quadro do tempo t (ms). */
  draw(ctx: CanvasRenderingContext2D, t: number, w: number, h: number) {
    const dt = Math.max(0, Math.min(50, t - this.lastT)) / 1000;
    this.lastT = t;
    ctx.clearRect(0, 0, w, h);

    if (t < CHARGE_END) this.drawCharge(ctx, t / CHARGE_END);
    this.drawStrike(ctx, t);

    if (t >= IMPACT && !this.impacted) {
      this.impacted = true;
      this.burst();
    }
    if (t >= IMPACT) this.drawShockwave(ctx, (t - IMPACT) / 420);

    this.updateParticles(ctx, dt);
  }

  // ---------------------------------------------------------------- carga
  private drawCharge(ctx: CanvasRenderingContext2D, p: number) {
    const { x, y } = this.from;
    const c = this.strike.color;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const r = lerp(this.cardW * 0.9, this.cardW * 0.35, easeOut(p));
    ctx.strokeStyle = c;
    ctx.globalAlpha = 0.25 + p * 0.6;
    ctx.lineWidth = 4 + p * 6;
    ctx.shadowColor = c;
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    // faíscas indo para o centro da carta
    if (Math.random() < 0.8) {
      const a = Math.random() * Math.PI * 2;
      const d = this.cardW * (0.7 + Math.random() * 0.4);
      this.particles.push({
        x: x + Math.cos(a) * d,
        y: y + Math.sin(a) * d,
        vx: -Math.cos(a) * d * 3,
        vy: -Math.sin(a) * d * 3,
        life: 0.28,
        max: 0.28,
        size: 3 + Math.random() * 3,
        color: Math.random() < 0.5 ? '#ffffff' : c,
        gravity: 0,
      });
    }
  }

  // ---------------------------------------------------------------- golpes
  private drawStrike(ctx: CanvasRenderingContext2D, t: number) {
    const s = this.strike;
    const p = clamp01((t - CHARGE_END) / (IMPACT - CHARGE_END));
    const after = t - IMPACT; // > 0 depois do impacto
    if (t < CHARGE_END - 40) return;

    switch (s.kind) {
      case 'punch': {
        if (after > 120) return;
        const n = s.count ?? 1;
        for (let i = 0; i < n; i++) {
          const pi = n === 1 ? p : clamp01(p * 1.25 - i * (0.25 / n) * 2);
          if (pi <= 0) continue;
          const jitter = n === 1 ? 0 : (i % 2 ? 1 : -1) * this.cardH * 0.15 * ((i % 3) / 2);
          const pos = this.along(easeIn(pi), jitter);
          const size = lerp(this.cardW * 0.3, this.cardW * (n === 1 ? 0.95 : 0.55), easeIn(pi));
          this.speedLines(ctx, pos, size, s.color);
          this.shape(ctx, s.shape ?? 'fist', pos.x, pos.y, size, this.angle(), s.color);
        }
        return;
      }
      case 'projectile': {
        if (after > 60 && s.shape !== 'tentacle' && s.shape !== 'lasso') return;
        const n = s.count ?? 1;
        for (let i = 0; i < n; i++) {
          const pi = clamp01(p * (1 + (n - 1) * 0.18) - i * 0.18);
          if (pi <= 0 || (pi >= 1 && after > 60 && s.shape !== 'tentacle' && s.shape !== 'lasso')) continue;
          const spread = n === 1 ? 0 : (i / (n - 1) - 0.5) * this.cardH * 0.5;
          const pos = this.along(pi, spread * Math.sin(pi * Math.PI), -Math.sin(pi * Math.PI) * this.cardH * 0.35);
          const spin = s.shape === 'missile' || s.shape === 'shark' || s.shape === 'dagger' || s.shape === 'trident'
            ? this.angle()
            : t * 0.025;
          if (s.shape === 'tentacle' || s.shape === 'lasso') {
            const tip = after > 0 ? this.to : pos;
            this.rope(ctx, tip, s.color, s.shape === 'lasso', after);
            continue;
          }
          if (s.shape === 'missile') this.trail(pos, '#fdba74');
          this.shape(ctx, s.shape ?? 'orb', pos.x, pos.y, this.cardW * (n > 2 ? 0.28 : 0.42), spin, s.color);
        }
        return;
      }
      case 'beam': {
        if (after > 300) return;
        const reach = clamp01(p * 1.7);
        const end = { x: lerp(this.from.x, this.to.x, reach), y: lerp(this.from.y, this.to.y, reach) };
        const fade = after > 0 ? 1 - after / 300 : 1;
        const width = (s.wide ? this.cardW * 0.42 : this.cardW * 0.16) * (0.8 + Math.random() * 0.4);
        const offs = s.double ? [-this.cardW * 0.12, this.cardW * 0.12] : [0];
        for (const o of offs) {
          const n = this.normal();
          const a = { x: this.from.x + n.x * o, y: this.from.y + n.y * o };
          const b = { x: end.x + n.x * o * 0.6, y: end.y + n.y * o * 0.6 };
          this.beam(ctx, a, b, width * (s.double ? 0.7 : 1), s.color, fade);
        }
        return;
      }
      case 'bolt': {
        if (p < 0.35 || after > 260) return;
        const fade = after > 0 ? 1 - after / 260 : 1;
        this.lightning(ctx, this.from, this.to, s.color, fade, t);
        return;
      }
      case 'breath': {
        if (after > 200) return;
        for (let i = 0; i < 6; i++) {
          const a = this.angle() + (Math.random() - 0.5) * 0.55;
          const sp = this.dist() * (1.6 + Math.random() * 0.8);
          this.particles.push({
            x: this.from.x,
            y: this.from.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            life: 0.5,
            max: 0.5,
            size: this.cardW * (0.08 + Math.random() * 0.12),
            color: Math.random() < 0.3 ? '#ffffff' : s.color,
            gravity: 0,
          });
        }
        return;
      }
      case 'slash': {
        if (p < 0.55 || after > 260) return;
        const k = clamp01((p - 0.55) / 0.45);
        const fade = after > 0 ? 1 - after / 260 : 1;
        const n = s.count ?? 1;
        for (let j = 0; j < n; j++) {
          const dir = j === 0 ? 1 : -1;
          for (let i = 0; i < 3; i++) {
            const off = (i - 1) * this.cardW * 0.22;
            const x1 = this.to.x - this.cardW * 0.55 * dir + off;
            const y1 = this.to.y - this.cardH * 0.45;
            const x2 = this.to.x + this.cardW * 0.55 * dir + off;
            const y2 = this.to.y + this.cardH * 0.45;
            this.streak(ctx, x1, y1, lerp(x1, x2, k), lerp(y1, y2, k), s.color, fade);
          }
        }
        return;
      }
      case 'sky': {
        if (after > 220) return;
        const top = { x: this.to.x, y: -40 };
        if (s.shape === 'bolt') {
          if (p < 0.6) return;
          const fade = after > 0 ? 1 - after / 220 : 1;
          this.lightning(ctx, top, this.to, s.color, fade, t, 1.6);
          return;
        }
        if (after > 40) return;
        const n = s.count ?? 1;
        for (let i = 0; i < n; i++) {
          const pi = clamp01(p * 1.3 - i * 0.15);
          if (pi <= 0) continue;
          const x = this.to.x + (i - (n - 1) / 2) * this.cardW * 0.35;
          const y = lerp(-40, this.to.y, easeIn(pi));
          this.trail({ x, y }, s.color);
          this.shape(ctx, s.shape ?? 'orb', x, y, this.cardW * (n > 1 ? 0.4 : 0.75), Math.PI / 2, s.color);
        }
        return;
      }
      case 'quake': {
        if (after > 400) return;
        const groundY = Math.max(this.from.y, this.to.y) + this.cardH * 0.55;
        const k = clamp01(p * 1.2);
        const fade = after > 0 ? 1 - after / 400 : 1;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 7;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        const steps = 14;
        for (let i = 0; i <= steps * k; i++) {
          const x = lerp(this.from.x, this.to.x, i / steps);
          const y = groundY + (i % 2 ? -8 : 8) * (i === 0 ? 0 : 1);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.strokeStyle = this.strike.color;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
        if (Math.random() < 0.6) {
          const x = lerp(this.from.x, this.to.x, k);
          this.particles.push({ x, y: groundY, vx: (Math.random() - 0.5) * 80, vy: -120 - Math.random() * 120, life: 0.5, max: 0.5, size: 6, color: '#a16207', gravity: 500, square: true });
        }
        return;
      }
      case 'snap': {
        // um brilho na carta vencedora; o flash branco vem no impacto (componente)
        if (after > 0) return;
        const glow = clamp01(p * 1.4);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = this.strike.color;
        ctx.globalAlpha = glow * 0.6;
        ctx.shadowColor = '#fde047';
        ctx.shadowBlur = 40;
        ctx.beginPath();
        ctx.arc(this.from.x, this.from.y - this.cardH * 0.1, this.cardW * 0.25 * (1 + glow), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }
    }
  }

  // ---------------------------------------------------------------- impacto
  private burst() {
    const { x, y } = this.to;
    const c = this.strike.color;
    const n = this.strike.fx === 'dust' ? 90 : 40;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 120 + Math.random() * 380;
      if (this.strike.fx === 'dust') {
        this.particles.push({
          x: x + (Math.random() - 0.5) * this.cardW,
          y: y + (Math.random() - 0.5) * this.cardH,
          vx: 40 + Math.random() * 120,
          vy: -30 - Math.random() * 90,
          life: 1.1,
          max: 1.1,
          size: 3 + Math.random() * 4,
          color: Math.random() < 0.5 ? '#a855f7' : '#78716c',
          gravity: -20,
          square: true,
        });
        continue;
      }
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.55,
        max: 0.55,
        size: 3 + Math.random() * 5,
        color: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? c : '#fde047',
        gravity: 380,
        square: i % 2 === 0,
      });
    }
  }

  private drawShockwave(ctx: CanvasRenderingContext2D, k: number) {
    if (k >= 1) return;
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 1 - k;
    ctx.lineWidth = 10 * (1 - k) + 1;
    ctx.beginPath();
    ctx.arc(this.to.x, this.to.y, this.cardW * (0.2 + k * 1.2), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = this.strike.color;
    ctx.lineWidth = 5 * (1 - k) + 1;
    ctx.beginPath();
    ctx.arc(this.to.x, this.to.y, this.cardW * (0.1 + k * 0.9), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private updateParticles(ctx: CanvasRenderingContext2D, dt: number) {
    const keep: Particle[] = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const a = p.life / p.max;
      ctx.globalAlpha = Math.min(1, a * 1.4);
      ctx.fillStyle = p.color;
      if (p.square) ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      keep.push(p);
    }
    ctx.globalAlpha = 1;
    this.particles = keep;
  }

  // ---------------------------------------------------------------- ajudantes
  private angle() {
    return Math.atan2(this.to.y - this.from.y, this.to.x - this.from.x);
  }

  private dist() {
    return Math.hypot(this.to.x - this.from.x, this.to.y - this.from.y);
  }

  private normal(): Pt {
    const a = this.angle();
    return { x: -Math.sin(a), y: Math.cos(a) };
  }

  private along(k: number, side = 0, up = 0): Pt {
    const n = this.normal();
    return {
      x: lerp(this.from.x, this.to.x, k) + n.x * side,
      y: lerp(this.from.y, this.to.y, k) + n.y * side + up,
    };
  }

  private trail(pos: Pt, color: string) {
    this.particles.push({ x: pos.x, y: pos.y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, life: 0.3, max: 0.3, size: 5 + Math.random() * 4, color, gravity: 0 });
  }

  private speedLines(ctx: CanvasRenderingContext2D, pos: Pt, size: number, color: string) {
    const a = this.angle() + Math.PI;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      const n = this.normal();
      const ox = pos.x + n.x * i * size * 0.18;
      const oy = pos.y + n.y * i * size * 0.18;
      const len = size * (0.8 + Math.random() * 0.6);
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ox + Math.cos(a) * size * 0.4, oy + Math.sin(a) * size * 0.4);
      ctx.lineTo(ox + Math.cos(a) * (size * 0.4 + len), oy + Math.sin(a) * (size * 0.4 + len));
      ctx.stroke();
    }
    ctx.restore();
  }

  private beam(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, width: number, color: string, alpha: number) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = 30;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = width * 0.4;
    ctx.stroke();
    // bolinha brilhante na ponta
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, width * 0.75, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private lightning(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, color: string, alpha: number, t: number, thick = 1) {
    if (t - this.boltTime > 55 || this.boltSeed.length === 0) {
      this.boltTime = t;
      const seg = 9;
      const n = { x: -(b.y - a.y), y: b.x - a.x };
      const len = Math.hypot(n.x, n.y) || 1;
      this.boltSeed = [];
      for (let i = 0; i <= seg; i++) {
        const k = i / seg;
        const off = i === 0 || i === seg ? 0 : (Math.random() - 0.5) * this.cardW * 0.5;
        this.boltSeed.push({ x: lerp(a.x, b.x, k) + (n.x / len) * off, y: lerp(a.y, b.y, k) + (n.y / len) * off });
      }
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineJoin = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = 26;
    for (const [w, c] of [[10 * thick, color], [4 * thick, '#ffffff']] as const) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      this.boltSeed.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    }
    ctx.restore();
  }

  private streak(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, alpha: number) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = color;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  private rope(ctx: CanvasRenderingContext2D, tip: Pt, color: string, lasso: boolean, after: number) {
    if (after > 300) return;
    ctx.save();
    ctx.globalAlpha = after > 0 ? 1 - after / 300 : 1;
    ctx.lineCap = 'round';
    const n = this.normal();
    for (const [w, c] of [[lasso ? 9 : 16, INK], [lasso ? 5 : 11, color]] as const) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const k = i / steps;
        const wave = Math.sin(k * Math.PI * 3 + performance.now() / 60) * this.cardW * (lasso ? 0.05 : 0.12) * (1 - k);
        const x = lerp(this.from.x, tip.x, k) + n.x * wave;
        const y = lerp(this.from.y, tip.y, k) + n.y * wave;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    if (lasso) {
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 16;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(tip.x, tip.y, this.cardW * 0.42, this.cardW * 0.18, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Desenha um objeto vetorial centrado em (x, y), do tamanho s, girado em rot. */
  private shape(ctx: CanvasRenderingContext2D, shape: StrikeShape, x: number, y: number, s: number, rot: number, color: string) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.lineWidth = Math.max(2.5, s * 0.06);
    ctx.strokeStyle = INK;
    ctx.lineJoin = 'round';
    ctx.fillStyle = color;
    const fs = () => {
      ctx.fill();
      ctx.stroke();
    };
    switch (shape) {
      case 'fist': {
        // punho fechado apontando para a frente (+x)
        ctx.beginPath();
        ctx.roundRect(-s * 0.5, -s * 0.38, s * 0.75, s * 0.76, s * 0.18);
        fs();
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.roundRect(s * 0.12, -s * 0.38 + i * s * 0.19, s * 0.32, s * 0.19, s * 0.09);
          fs();
        }
        ctx.beginPath();
        ctx.roundRect(-s * 0.2, s * 0.12, s * 0.42, s * 0.2, s * 0.1);
        fs();
        ctx.fillStyle = '#ffffff55';
        ctx.fillRect(-s * 0.42, -s * 0.3, s * 0.12, s * 0.5);
        break;
      }
      case 'jaws': {
        for (const dir of [-1, 1]) {
          ctx.fillStyle = '#111827';
          ctx.beginPath();
          ctx.ellipse(0, dir * s * 0.18, s * 0.5, s * 0.22, 0, dir < 0 ? Math.PI : 0, dir < 0 ? Math.PI * 2 : Math.PI);
          fs();
          ctx.fillStyle = '#f8fafc';
          for (let i = 0; i < 5; i++) {
            const tx = -s * 0.4 + i * s * 0.2;
            ctx.beginPath();
            ctx.moveTo(tx, dir * s * 0.18);
            ctx.lineTo(tx + s * 0.1, dir * s * 0.02);
            ctx.lineTo(tx + s * 0.2, dir * s * 0.18);
            ctx.closePath();
            fs();
          }
        }
        break;
      }
      case 'mallet': {
        ctx.fillStyle = '#a16207';
        ctx.beginPath();
        ctx.rect(-s * 0.6, -s * 0.06, s * 0.7, s * 0.12);
        fs();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(s * 0.05, -s * 0.38, s * 0.42, s * 0.76, s * 0.08);
        fs();
        ctx.fillStyle = '#111827';
        ctx.fillRect(s * 0.05, -s * 0.06, s * 0.42, s * 0.12);
        break;
      }
      case 'boxglove': {
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) ctx.lineTo(-s * 0.9 + i * s * 0.08, i % 2 ? -s * 0.12 : s * 0.12);
        ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(2.5, s * 0.06);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(s * 0.1, 0, s * 0.36, 0, Math.PI * 2);
        fs();
        ctx.beginPath();
        ctx.arc(-s * 0.05, -s * 0.28, s * 0.14, 0, Math.PI * 2);
        fs();
        break;
      }
      case 'missile': {
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(s * 0.5, 0);
        ctx.lineTo(s * 0.2, -s * 0.13);
        ctx.lineTo(-s * 0.4, -s * 0.13);
        ctx.lineTo(-s * 0.4, s * 0.13);
        ctx.lineTo(s * 0.2, s * 0.13);
        ctx.closePath();
        fs();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-s * 0.25, -s * 0.13);
        ctx.lineTo(-s * 0.45, -s * 0.3);
        ctx.lineTo(-s * 0.45, s * 0.3);
        ctx.lineTo(-s * 0.25, s * 0.13);
        ctx.closePath();
        fs();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(-s * 0.42, -s * 0.09);
        ctx.lineTo(-s * 0.75 - Math.random() * s * 0.2, 0);
        ctx.lineTo(-s * 0.42, s * 0.09);
        ctx.fill();
        break;
      }
      case 'shield': {
        const rings = ['#dc2626', '#f8fafc', '#dc2626', '#1d4ed8'];
        rings.forEach((c, i) => {
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.arc(0, 0, s * 0.5 * (1 - i * 0.22), 0, Math.PI * 2);
          fs();
        });
        ctx.fillStyle = '#f8fafc';
        this.starPath(ctx, 0, 0, s * 0.15, s * 0.06, 5);
        fs();
        break;
      }
      case 'hammer': {
        ctx.fillStyle = '#92400e';
        ctx.beginPath();
        ctx.rect(-s * 0.55, -s * 0.06, s * 0.6, s * 0.12);
        fs();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(0, -s * 0.3, s * 0.5, s * 0.6, s * 0.06);
        fs();
        ctx.strokeStyle = '#ffffff88';
        ctx.lineWidth = 2;
        ctx.strokeRect(s * 0.08, -s * 0.2, s * 0.34, s * 0.4);
        break;
      }
      case 'web': {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5);
          ctx.stroke();
        }
        for (const r of [0.18, 0.34, 0.5]) {
          ctx.beginPath();
          for (let i = 0; i <= 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            ctx.lineTo(Math.cos(a) * s * r, Math.sin(a) * s * r);
          }
          ctx.stroke();
        }
        break;
      }
      case 'batarang':
      case 'bat': {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.08);
        ctx.lineTo(s * 0.12, -s * 0.2);
        ctx.lineTo(s * 0.14, -s * 0.06);
        ctx.lineTo(s * 0.5, -s * 0.16);
        ctx.quadraticCurveTo(s * 0.36, s * 0.02, s * 0.4, s * 0.16);
        ctx.quadraticCurveTo(s * 0.2, s * 0.04, 0, s * 0.18);
        ctx.quadraticCurveTo(-s * 0.2, s * 0.04, -s * 0.4, s * 0.16);
        ctx.quadraticCurveTo(-s * 0.36, s * 0.02, -s * 0.5, -s * 0.16);
        ctx.lineTo(-s * 0.14, -s * 0.06);
        ctx.lineTo(-s * 0.12, -s * 0.2);
        ctx.closePath();
        fs();
        break;
      }
      case 'bomb': {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 0.42, s * 0.36, 0, 0, Math.PI * 2);
        fs();
        ctx.strokeStyle = '#c2410c';
        ctx.lineWidth = 2;
        for (const k of [-0.18, 0, 0.18]) {
          ctx.beginPath();
          ctx.ellipse(s * k, 0, s * 0.1, s * 0.34, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#fde047';
        for (const dx of [-0.15, 0.15]) {
          ctx.beginPath();
          ctx.moveTo(s * dx - s * 0.07, -s * 0.02);
          ctx.lineTo(s * dx, -s * 0.14);
          ctx.lineTo(s * dx + s * 0.07, -s * 0.02);
          ctx.fill();
        }
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(-s * 0.05, -s * 0.48, s * 0.1, s * 0.14);
        break;
      }
      case 'dagger': {
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(s * 0.5, 0);
        ctx.lineTo(0, -s * 0.09);
        ctx.lineTo(0, s * 0.09);
        ctx.closePath();
        fs();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.rect(-s * 0.06, -s * 0.18, s * 0.08, s * 0.36);
        fs();
        ctx.beginPath();
        ctx.rect(-s * 0.3, -s * 0.05, s * 0.26, s * 0.1);
        fs();
        break;
      }
      case 'metal': {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-s * 0.4, -s * 0.2);
        ctx.lineTo(s * 0.1, -s * 0.38);
        ctx.lineTo(s * 0.45, -s * 0.05);
        ctx.lineTo(s * 0.2, s * 0.34);
        ctx.lineTo(-s * 0.3, s * 0.28);
        ctx.closePath();
        fs();
        ctx.strokeStyle = '#ffffff99';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-s * 0.2, -s * 0.12);
        ctx.lineTo(s * 0.15, -s * 0.22);
        ctx.stroke();
        break;
      }
      case 'trident': {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.rect(-s * 0.55, -s * 0.04, s * 0.75, s * 0.08);
        fs();
        for (const dy of [-0.18, 0, 0.18]) {
          ctx.beginPath();
          ctx.moveTo(s * 0.5, s * dy);
          ctx.lineTo(s * 0.25, s * dy - s * 0.06);
          ctx.lineTo(s * 0.25, s * dy + s * 0.06);
          ctx.closePath();
          fs();
        }
        ctx.beginPath();
        ctx.rect(s * 0.18, -s * 0.2, s * 0.08, s * 0.4);
        fs();
        break;
      }
      case 'shark': {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 0.45, s * 0.18, 0, 0, Math.PI * 2);
        fs();
        ctx.beginPath();
        ctx.moveTo(-s * 0.05, -s * 0.16);
        ctx.lineTo(-s * 0.18, -s * 0.42);
        ctx.lineTo(s * 0.15, -s * 0.16);
        ctx.closePath();
        fs();
        ctx.beginPath();
        ctx.moveTo(-s * 0.4, 0);
        ctx.lineTo(-s * 0.62, -s * 0.22);
        ctx.lineTo(-s * 0.62, s * 0.22);
        ctx.closePath();
        fs();
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.ellipse(s * 0.1, s * 0.08, s * 0.28, s * 0.08, 0, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(s * 0.28, -s * 0.05, s * 0.04, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'staff': {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(-s * 0.6, -s * 0.06, s * 1.2, s * 0.12, s * 0.06);
        fs();
        break;
      }
      case 'card': {
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.roundRect(-s * 0.22, -s * 0.32, s * 0.44, s * 0.64, s * 0.05);
        fs();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.16);
        ctx.lineTo(s * 0.12, 0);
        ctx.lineTo(0, s * 0.16);
        ctx.lineTo(-s * 0.12, 0);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'star': {
        ctx.fillStyle = color;
        this.starPath(ctx, 0, 0, s * 0.45, s * 0.2, 5);
        fs();
        break;
      }
      case 'snowball': {
        ctx.fillStyle = '#f0f9ff';
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.38, 0, Math.PI * 2);
        fs();
        ctx.fillStyle = '#bae6fd';
        ctx.beginPath();
        ctx.arc(s * 0.08, s * 0.1, s * 0.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'bolt': {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(s * 0.5, -s * 0.1);
        ctx.lineTo(0, -s * 0.05);
        ctx.lineTo(s * 0.1, -s * 0.3);
        ctx.lineTo(-s * 0.5, s * 0.1);
        ctx.lineTo(0, s * 0.05);
        ctx.lineTo(-s * 0.1, s * 0.3);
        ctx.closePath();
        fs();
        break;
      }
      case 'orb':
      default: {
        ctx.shadowColor = color;
        ctx.shadowBlur = 20;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.32, 0, Math.PI * 2);
        fs();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffffffcc';
        ctx.beginPath();
        ctx.arc(-s * 0.08, -s * 0.08, s * 0.1, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }
    ctx.restore();
  }

  private starPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, ro: number, ri: number, n: number) {
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 ? ri : ro;
      const a = -Math.PI / 2 + (i * Math.PI) / n;
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
  }
}
