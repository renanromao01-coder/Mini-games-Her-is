import { CONFIG } from '../../../shared/config';
import { rgba, type Paint, type Palette } from './palette';

const M = CONFIG.visual.motion;
type Ctx = CanvasRenderingContext2D;

const HEIGHT = 4;

/** Risco do tiro pronto para carimbar, um por cor, com a cabeça na borda direita. */
export function bakeStreaks(pal: Palette, scale: number): HTMLCanvasElement[] {
  const L = M.streakLength;
  const r = CONFIG.shot.radius;
  return pal.paints.map((paint) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(L * scale);
    canvas.height = Math.ceil(HEIGHT * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(canvas.width / L, canvas.height / HEIGHT);
    ctx.translate(0, HEIGHT / 2);
    const taper = (width: number, from: number) => {
      ctx.beginPath();
      ctx.moveTo(from, 0);
      ctx.quadraticCurveTo(L * 0.6, -width, L, -width);
      ctx.lineTo(L, width);
      ctx.quadraticCurveTo(L * 0.6, width, from, 0);
      ctx.fill();
    };
    const fade = (color: (a: number) => string, end: number) => {
      const g = ctx.createLinearGradient(0, 0, L, 0);
      g.addColorStop(0, color(0));
      g.addColorStop(1, color(end));
      return g;
    };
    // Halo claro separa o risco da tinta da mesma cor no chão.
    ctx.fillStyle = fade((a) => `rgba(255,255,255,${a})`, 0.6);
    taper(r * 1.3, 0);
    ctx.fillStyle = fade((a) => rgba(paint.rgb, a), 0.95);
    taper(r * 0.95, 0);
    ctx.fillStyle = fade((a) => `rgba(255,255,255,${a})`, 0.8);
    taper(r * 0.28, L * 0.45);
    return canvas;
  });
}

/** A ponta do risco fica exatamente na posição do tiro. */
export function drawStreak(ctx: Ctx, streak: HTMLCanvasElement, x: number, y: number, angle: number, travelled: number): void {
  const length = Math.min(M.streakLength, travelled);
  if (length < 1) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(streak, -length, -HEIGHT / 2, length, HEIGHT);
  ctx.restore();
}

export interface Ghost {
  x: number;
  y: number;
  angle: number;
  born: number;
}

/** Rastro curto do personagem em corrida: só a silhueta, sem pistola, para não parecer outro. */
export function drawGhosts(ctx: Ctx, ghosts: readonly Ghost[], paint: Paint, clock: number): void {
  if (!ghosts.length) return;
  ctx.fillStyle = paint.base;
  for (const g of ghosts) {
    ctx.globalAlpha = M.ghost * Math.max(0, 1 - (clock - g.born) / M.ghostSec);
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, 3.7, 4.7, g.angle, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Borrão radial breve da eliminação. */
export function drawBlast(ctx: Ctx, x: number, y: number, paint: Paint, pal: Palette, age: number): void {
  const t = age / M.blurSec;
  if (t < 0 || t >= 1) return;
  const out = 1 - (1 - t) ** 3;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const far = 14 + 9 * Math.abs(Math.sin(i * 2.4));
    ctx.rotate((Math.PI * 2) / 26);
    ctx.globalAlpha = 0.6 * (1 - t);
    ctx.strokeStyle = i % 3 ? paint.wet : pal.highlight(1);
    ctx.lineWidth = i % 3 ? 1.5 : 0.7;
    ctx.beginPath();
    ctx.moveTo(4 + far * out * 0.7, 0);
    ctx.lineTo(6 + far * out, 0);
    ctx.stroke();
  }
  ctx.restore();
}
