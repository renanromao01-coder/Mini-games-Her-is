import { CONFIG } from '../../../shared/config';
import { makeRng } from '../../../shared/rng';
import type { Splat } from '../../../shared/world';
import type { Paint, Palette } from './palette';

const V = CONFIG.visual;

/** Alcance máximo dos respingos, em múltiplos do raio da mancha. */
export const SPLAT_REACH = 2.6;

export interface Drop {
  x: number;
  y: number;
  size: number;
  length: number;
  angle: number;
}

/** Mancha pronta para desenhar, em coordenadas globais: sai igual em toda tela que a enxerga. */
export interface SplatShape {
  splat: Splat;
  body: Path2D;
  drops: Drop[];
  dropsPath: Path2D;
  /** Momento em que caiu, no relógio da tela. */
  born: number;
  /** Os respingos já pousaram? Enquanto voam, são partículas. */
  landed: boolean;
}

export function shapeSplat(s: Splat, born: number): SplatShape {
  const rng = makeRng(s.seed);
  const r = s.radius;

  // Corpo: contorno irregular suavizado passando pelo meio de cada par de pontos.
  const n = 14;
  const rough = Array.from({ length: n }, () => 0.58 + rng() * 0.5);
  const pts = rough.map((v, i) => {
    const a = (i / n) * Math.PI * 2;
    // Média com os vizinhos: contorno de líquido, sem facetas.
    const k = r * (v * 0.5 + (rough[(i + 1) % n] + rough[(i + n - 1) % n]) * 0.25);
    return [s.x + Math.cos(a) * k, s.y + Math.sin(a) * k];
  });
  const body = new Path2D();
  for (let i = 0; i <= n; i++) {
    const [x, y] = pts[i % n];
    const [nx, ny] = pts[(i + 1) % n];
    if (i === 0) body.moveTo((x + nx) / 2, (y + ny) / 2);
    else body.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  body.closePath();

  // Respingos, a maioria para a frente do impacto.
  const dropsPath = new Path2D();
  const drops = Array.from({ length: 11 }, (_, i) => {
    const angle = s.angle + (rng() + rng() - 1) * (i < 7 ? 1.1 : Math.PI);
    const d = r * (0.9 + rng() * (SPLAT_REACH - 1.2));
    const size = r * (0.07 + rng() * 0.17) * (1.5 - d / (r * SPLAT_REACH));
    const length = size * (1 + rng() * 1.2);
    const drop = { x: s.x + Math.cos(angle) * d, y: s.y + Math.sin(angle) * d, size, length, angle };
    dropsPath.moveTo(drop.x + Math.cos(angle) * length, drop.y + Math.sin(angle) * length);
    dropsPath.ellipse(drop.x, drop.y, length, size, angle, 0, Math.PI * 2);
    return drop;
  });
  return { splat: s, body, drops, dropsPath, born, landed: true };
}

/** Tinta chapada, como era antes do relevo. */
export function paintFlat(ctx: CanvasRenderingContext2D, path: Path2D, paint: Paint): void {
  ctx.fillStyle = paint.base;
  ctx.fill(path);
}

/** Tinta com espessura: sombra no piso, borda mais escura e quina clara do lado da luz. */
export function paintThick(ctx: CanvasRenderingContext2D, path: Path2D, paint: Paint, pal: Palette, thick: number): void {
  const k = V.relief.paint;
  const off = 0.55 * thick;
  ctx.save();
  ctx.translate(-pal.lx * off, -pal.ly * off);
  ctx.fillStyle = pal.shadow(0.34 * k);
  ctx.fill(path);
  ctx.translate(pal.lx * off, pal.ly * off);

  ctx.fillStyle = paint.base;
  ctx.fill(path);
  ctx.clip(path);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = paint.dark;
  ctx.globalAlpha = 0.55 * k;
  ctx.lineWidth = 1.1 * thick;
  ctx.stroke(path);
  // O contorno deslocado só aparece dentro da mancha de um dos lados: é o relevo da borda.
  ctx.globalAlpha = 0.5 * k;
  ctx.translate(pal.lx * off, pal.ly * off);
  ctx.stroke(path);
  ctx.translate(-2.4 * pal.lx * off, -2.4 * pal.ly * off);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = pal.highlight(0.34 * k);
  ctx.lineWidth = 0.55 * thick;
  ctx.stroke(path);
  ctx.restore();
}

/** Quanto a tinta ainda está molhada: 1 recém-caída, 0 seca. */
export function wetness(age: number): number {
  const { wetSec, drySec } = V.gloss;
  const t = Math.min(1, Math.max(0, (age - wetSec) / (drySec - wetSec)));
  return 1 - t * t * (3 - 2 * t);
}

/**
 * Brilho da tinta molhada, numa camada própria que some enquanto ela seca. Antes de brilhar,
 * apaga o brilho das manchas que ficaram embaixo desta. `film` cobre com a cor viva da tinta.
 */
export function drawWet(ctx: CanvasRenderingContext2D, s: SplatShape, paint: Paint, pal: Palette, wet: number, film = true): void {
  const { x, y, radius: r } = s.splat;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fill(s.body);
  ctx.globalCompositeOperation = 'source-over';
  const k = wet * V.gloss.paint;
  if (k < 0.02) {
    ctx.restore();
    return;
  }
  ctx.globalAlpha = Math.min(1, k);
  ctx.fillStyle = paint.wet;
  if (s.landed) ctx.fill(s.dropsPath);

  // Pontinho de luz nos respingos maiores
  ctx.fillStyle = pal.highlight(0.9);
  for (const d of s.drops) {
    if (!s.landed || d.size < r * 0.1) continue;
    ctx.beginPath();
    ctx.arc(d.x + pal.lx * d.size * 0.4, d.y + pal.ly * d.size * 0.4, d.size * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.clip(s.body);
  if (film) {
    ctx.fillStyle = paint.wet;
    ctx.fillRect(x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4);
  }
  // Céu refletido: claro do lado da luz, some antes do meio
  const g = ctx.createLinearGradient(x + pal.lx * r, y + pal.ly * r, x - pal.lx * r * 0.25, y - pal.ly * r * 0.25);
  g.addColorStop(0, pal.highlight(0.55));
  g.addColorStop(1, pal.highlight(0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4);
  // Quina brilhante
  ctx.save();
  ctx.translate(-pal.lx * 0.75, -pal.ly * 0.75);
  ctx.strokeStyle = pal.highlight(0.7);
  ctx.lineWidth = 0.5;
  ctx.stroke(s.body);
  ctx.restore();
  // Faixa de luz alongada na direção da luz
  ctx.translate(x + pal.lx * r * 0.22, y + pal.ly * r * 0.22);
  ctx.rotate(pal.angle);
  for (const [oy, len, wide, alpha] of [[0, 0.5, 0.17, 0.45], [0, 0.4, 0.085, 0.95], [0.27, 0.2, 0.05, 0.75]]) {
    ctx.fillStyle = pal.highlight(alpha);
    ctx.beginPath();
    ctx.ellipse(0, oy * r, len * r, wide * r, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
