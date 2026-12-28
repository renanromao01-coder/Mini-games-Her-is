import { COLORS, CONFIG } from '../../../shared/config';
import { makeRng } from '../../../shared/rng';
import type { Palette } from './palette';
import type { SplatShape } from './splat';

const P = CONFIG.visual.particles;
const DROP = 0;
const FLIGHT = 1;
const DUST = 2;
const SPARK = 3;

/** Tamanho do conjunto: o maior teto entre os níveis de qualidade. */
const CAPACITY = Math.max(...Object.values(CONFIG.visual.quality).map((q) => q.maxParticles));

/**
 * Partículas em coordenadas globais, num conjunto fixo que nunca aloca durante a partida.
 * A posição é função fechada da idade e tudo sai de sementes: duas telas que recebem o mesmo
 * acontecimento desenham a mesma gota no mesmo lugar, e ela cruza a moldura como um tiro.
 */
export class Particles {
  private readonly x = new Float32Array(CAPACITY);
  private readonly y = new Float32Array(CAPACITY);
  /** Deslocamento total até o fim da vida. */
  private readonly dx = new Float32Array(CAPACITY);
  private readonly dy = new Float32Array(CAPACITY);
  private readonly born = new Float32Array(CAPACITY).fill(-1e6);
  private readonly life = new Float32Array(CAPACITY).fill(1);
  private readonly size = new Float32Array(CAPACITY);
  private readonly color = new Uint8Array(CAPACITY);
  private readonly kind = new Uint8Array(CAPACITY);
  private next = 0;
  private limit = CAPACITY;
  private amount = 1;
  private pal!: Palette;
  private dustSprite!: HTMLCanvasElement;

  setup(pal: Palette, quality: { particles: number; maxParticles: number }) {
    this.pal = pal;
    this.amount = quality.particles;
    this.limit = quality.maxParticles;
    this.next %= this.limit;
    this.dustSprite = document.createElement('canvas');
    this.dustSprite.width = this.dustSprite.height = 48;
    const ctx = this.dustSprite.getContext('2d')!;
    const g = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
    g.addColorStop(0, pal.css('#b9ae9c', 0.85));
    g.addColorStop(1, pal.css('#b9ae9c', 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 48, 48);
  }

  /** Cheio, reaproveita a mais antiga. */
  private emit(kind: number, x: number, y: number, dx: number, dy: number, size: number, life: number, color: number, now: number) {
    const i = this.next;
    this.next = (i + 1) % this.limit;
    this.x[i] = x;
    this.y[i] = y;
    this.dx[i] = dx;
    this.dy[i] = dy;
    this.size[i] = size;
    this.life[i] = life;
    this.born[i] = now;
    this.color[i] = color;
    this.kind[i] = kind;
  }

  private count(n: number) {
    return Math.max(1, Math.round(n * this.amount));
  }

  /** Respingos que voam até onde vão manchar (sempre), mais gotículas soltas (conforme a qualidade). */
  impact(s: SplatShape, now: number) {
    const { x, y, radius, seed, color } = s.splat;
    for (const d of s.drops) this.emit(FLIGHT, x, y, d.x - x, d.y - y, d.size, P.impact.flight, color, now);
    const rng = makeRng(seed ^ 0x51ab);
    for (let i = this.count(P.impact.count); i > 0; i--) {
      const a = rng() * Math.PI * 2;
      const d = radius * (0.9 + rng() * 1.9);
      this.emit(DROP, x, y, Math.cos(a) * d, Math.sin(a) * d, 0.35 + rng() * 0.5, P.impact.life * (0.5 + rng() * 0.5), color, now);
    }
  }

  muzzle(x: number, y: number, angle: number, color: number, seed: number, now: number) {
    const rng = makeRng(seed);
    const mx = x + Math.cos(angle) * 8.5;
    const my = y + Math.sin(angle) * 8.5;
    for (let i = this.count(P.muzzle.count); i > 0; i--) {
      const a = angle + (rng() - 0.5) * 1.3;
      const d = 3 + rng() * 7;
      this.emit(DROP, mx, my, Math.cos(a) * d, Math.sin(a) * d, 0.3 + rng() * 0.45, P.muzzle.life * (0.6 + rng() * 0.4), color, now);
    }
  }

  drip(x: number, y: number, color: number, seed: number, now: number) {
    const rng = makeRng(seed);
    if (rng() > this.amount) return;
    const a = rng() * Math.PI * 2;
    const d = rng() * 1.8;
    this.emit(DROP, x + (rng() - 0.5), y + (rng() - 0.5), Math.cos(a) * d, Math.sin(a) * d, 0.35 + rng() * 0.35, P.trail.life * (0.6 + rng() * 0.4), color, now);
  }

  dust(x: number, y: number, angle: number, n: number, seed: number, now: number) {
    const rng = makeRng(seed);
    for (let i = this.count(n); i > 0; i--) {
      const a = angle + (rng() - 0.5) * 1.6;
      const d = 2 + rng() * 4;
      this.emit(DUST, x + (rng() - 0.5) * 4, y + (rng() - 0.5) * 4, Math.cos(a) * d, Math.sin(a) * d, 1.6 + rng() * 1.6, P.dust.life * (0.7 + rng() * 0.3), 0, now);
    }
  }

  burst(type: 'eliminacao' | 'renascimento' | 'gota', x: number, y: number, color: number, seed: number, now: number) {
    const rng = makeRng(seed);
    const cfg = { eliminacao: P.elimination, renascimento: P.respawn, gota: P.bonus }[type];
    for (let i = this.count(cfg.count); i > 0; i--) {
      const a = rng() * Math.PI * 2;
      const life = cfg.life * (0.55 + rng() * 0.45);
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      if (type === 'eliminacao') {
        const d = 6 + rng() * rng() * 38;
        this.emit(DROP, x, y, cos * d, sin * d, 0.6 + rng() * 1.5, life, color, now);
      } else if (type === 'renascimento') {
        // A tinta volta de fora para dentro.
        const d = 11 + rng() * 6;
        this.emit(DROP, x + cos * d, y + sin * d, -cos * d, -sin * d, 0.6 + rng() * 0.8, life, color, now);
      } else {
        const d = 7 + rng() * 9;
        this.emit(SPARK, x, y, cos * d, sin * d, 0.35 + rng() * 0.3, life, color, now);
      }
    }
  }

  /** Poeira: fica no chão, atrás dos personagens. */
  drawDust(ctx: CanvasRenderingContext2D, now: number) {
    for (let i = 0; i < this.limit; i++) {
      const t = (now - this.born[i]) / this.life[i];
      if (t >= 1 || this.kind[i] !== DUST) continue;
      const e = 1 - (1 - t) * (1 - t);
      const r = this.size[i] * (0.6 + e);
      ctx.globalAlpha = 0.5 * (1 - t);
      ctx.drawImage(this.dustSprite, this.x[i] + this.dx[i] * e - r, this.y[i] + this.dy[i] * e - r, 2 * r, 2 * r);
    }
    ctx.globalAlpha = 1;
  }

  /** Gotas e faíscas: um caminho por cor, para custar poucas chamadas. */
  drawDrops(ctx: CanvasRenderingContext2D, now: number) {
    for (let color = 0; color < COLORS.length; color++) {
      let any = false;
      ctx.beginPath();
      for (let i = 0; i < this.limit; i++) {
        const kind = this.kind[i];
        if (this.color[i] !== color || kind === DUST) continue;
        const t = (now - this.born[i]) / this.life[i];
        if (t >= 1) continue;
        any = true;
        const e = 1 - (1 - t) * (1 - t);
        const x = this.x[i] + this.dx[i] * e;
        const y = this.y[i] + this.dy[i] * e;
        // O respingo cresce no meio do voo, como se saltasse; as outras gotas encolhem até sumir.
        const r = this.size[i] * (kind === FLIGHT ? 1 + 0.7 * Math.sin(Math.PI * t) : 1 - t * t);
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      if (!any) continue;
      ctx.fillStyle = this.pal.paints[color].wet;
      ctx.fill();
    }
    ctx.strokeStyle = this.pal.highlight(0.95);
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    for (let i = 0; i < this.limit; i++) {
      const t = (now - this.born[i]) / this.life[i];
      if (t >= 1 || this.kind[i] !== SPARK) continue;
      const e = 1 - (1 - t) * (1 - t);
      const tail = Math.max(0, e - 0.16 * (1 - t));
      ctx.moveTo(this.x[i] + this.dx[i] * tail, this.y[i] + this.dy[i] * tail);
      ctx.lineTo(this.x[i] + this.dx[i] * e, this.y[i] + this.dy[i] * e);
    }
    ctx.stroke();
  }
}
