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

  // Corpo: miolo ondulado com braços de tinta, mais compridos para a frente do impacto.
  const arms = Array.from({ length: 8 + Math.floor(rng() * 4) }, (_, i) => {
    const front = i < 6;
    return {
      angle: front ? s.angle + (rng() + rng() - 1) * 1.7 : rng() * Math.PI * 2,
      length: (0.16 + rng() * rng() * 0.75) * (front ? 1 : 0.6),
      width: 0.08 + rng() * 0.1,
    };
  });
  const [p1, p2] = [rng() * 6.28, rng() * 6.28];
  const n = 72;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    let arm = 0;
    for (const { angle, length, width } of arms) {
      const d = Math.atan2(Math.sin(a - angle), Math.cos(a - angle)) / width;
      arm = Math.max(arm, length * Math.exp(-(Math.abs(d) ** 3)));
    }
    const k = r * (0.66 + 0.06 * Math.sin(3 * a + p1) + 0.04 * Math.sin(5 * a + p2) + arm);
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
    const size = r * (0.05 + rng() * rng() * 0.26) * (1.5 - d / (r * SPLAT_REACH));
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

  ctx.clip(s.body);
  if (film) {
    ctx.fillStyle = paint.wet;
    ctx.fillRect(x - r * 1.7, y - r * 1.7, r * 3.4, r * 3.4);
  }
  // Céu refletido: claro do lado da luz, some antes do meio
  const g = ctx.createLinearGradient(x + pal.lx * r, y + pal.ly * r, x - pal.lx * r * 0.25, y - pal.ly * r * 0.25);
  g.addColorStop(0, pal.highlight(0.36));
  g.addColorStop(1, pal.highlight(0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r * 1.7, y - r * 1.7, r * 3.4, r * 3.4);
  // Quina brilhante
  ctx.save();
  ctx.translate(-pal.lx * 0.75, -pal.ly * 0.75);
  ctx.strokeStyle = pal.highlight(0.5);
  ctx.lineWidth = 0.4;
  ctx.stroke(s.body);
  ctx.restore();
  // Reflexo alongado na direção da luz, quebrado em lascas como em líquido sobre piso áspero
  const rng = makeRng(s.splat.seed ^ 0x77);
  ctx.translate(x + pal.lx * r * 0.2, y + pal.ly * r * 0.2);
  ctx.rotate(pal.angle);
  for (let i = 0; i < 9; i++) {
    const across = (rng() + rng() - 1) * 0.34;
    const along = (rng() + rng() - 1) * 0.55;
    ctx.fillStyle = pal.highlight(0.35 + rng() * 0.55);
    ctx.beginPath();
    ctx.ellipse(along * r, across * r, (0.05 + rng() * 0.17) * r, (0.012 + rng() * 0.03) * r, (rng() - 0.5) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
