import { COLORS } from '../../../shared/config';
import { makeRng } from '../../../shared/rng';
import type { Splat } from '../../../shared/world';

/** Alcance máximo dos respingos, em múltiplos do raio da mancha. */
export const SPLAT_REACH = 2.6;

/** Desenha a mancha a partir da semente: sai igual em toda tela que a enxerga. */
export function drawSplat(ctx: CanvasRenderingContext2D, s: Splat): void {
  const rng = makeRng(s.seed);
  const r = s.radius;
  ctx.fillStyle = COLORS[s.color].hex;

  // Corpo: contorno irregular suavizado passando pelo meio de cada par de pontos.
  const n = 14;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const k = r * (0.6 + rng() * 0.45);
    return [s.x + Math.cos(a) * k, s.y + Math.sin(a) * k];
  });
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const [x, y] = pts[i % n];
    const [nx, ny] = pts[(i + 1) % n];
    if (i === 0) ctx.moveTo((x + nx) / 2, (y + ny) / 2);
    else ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  ctx.fill();

  // Respingos, a maioria para a frente do impacto.
  for (let i = 0; i < 11; i++) {
    const a = s.angle + (rng() + rng() - 1) * (i < 7 ? 1.1 : Math.PI);
    const d = r * (0.9 + rng() * (SPLAT_REACH - 1.2));
    const size = r * (0.07 + rng() * 0.17) * (1.5 - d / (r * SPLAT_REACH));
    ctx.beginPath();
    ctx.ellipse(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, size * (1 + rng() * 1.2), size, a, 0, Math.PI * 2);
    ctx.fill();
  }

  // Brilho de tinta molhada.
  ctx.fillStyle = 'rgba(255,255,255,.32)';
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.ellipse(
      s.x - r * (0.15 + rng() * 0.25), s.y - r * (0.2 + rng() * 0.25),
      r * (0.08 + rng() * 0.1), r * 0.05, -0.6, 0, Math.PI * 2,
    );
    ctx.fill();
  }
}
