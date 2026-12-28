import { CONFIG } from './config';
import { rayCircle, rayRect, type Rect } from './geometry';
import type { Arena } from './layout';
import { makeRng, mixSeed } from './rng';

export type ObstacleKind = 'caixote' | 'barreira' | 'barril';

/** Obstáculo pelo retângulo que ocupa; o barril é o círculo inscrito nele. */
export interface Obstacle extends Rect {
  id: number;
  screen: number;
  kind: ObstacleKind;
}

/** Parte coberta por um conjunto de intervalos, sem contar sobreposição duas vezes. */
function covered(spans: [number, number][]): number {
  let total = 0;
  let end = -Infinity;
  for (const [a, b] of [...spans].sort((p, q) => p[0] - q[0])) {
    total += Math.max(0, b - Math.max(a, end));
    end = Math.max(end, b);
  }
  return total;
}

/**
 * Obstáculos de todas as telas a partir da semente da rodada. A folga (clearance) é maior que
 * o personagem, então sempre dá para contornar cada obstáculo pelos dois lados.
 */
export function generateObstacles(arena: Arena, seed: number): Obstacle[] {
  const c = CONFIG.obstacles;
  const out: Obstacle[] = [];

  arena.screens.forEach((screen, index) => {
    const rng = makeRng(mixSeed(seed, index));
    const placed: Obstacle[] = [];
    // Garante um de cada tipo antes de sortear o resto.
    const kinds: ObstacleKind[] = ['barreira', 'caixote', 'barril'];
    while (kinds.length < c.perScreen) kinds.push(kinds[Math.floor(rng() * 3)]);

    for (const kind of kinds) {
      for (let attempt = 0; attempt < 60; attempt++) {
        let w: number = kind === 'caixote' ? c.crate : c.barrelRadius * 2;
        let h = w;
        if (kind === 'barreira') {
          [w, h] = rng() < 0.5 ? [c.barrierLong, c.barrierThick] : [c.barrierThick, c.barrierLong];
        }
        const x = screen.x + c.clearance + rng() * (screen.w - w - 2 * c.clearance);
        const y = screen.y + c.clearance + rng() * (screen.h - h - 2 * c.clearance);
        const spawn = spawnPoint(screen);
        const near = (r: Rect) =>
          x < r.x + r.w + c.clearance && r.x < x + w + c.clearance &&
          y < r.y + r.h + c.clearance && r.y < y + h + c.clearance;
        if (near({ ...spawn, w: 0, h: 0 }) || placed.some(near)) continue;

        const all: Rect[] = [...placed, { x, y, w, h }];
        if (covered(all.map((r) => [r.x, r.x + r.w])) > screen.w * c.maxCoverage) continue;
        if (covered(all.map((r) => [r.y, r.y + r.h])) > screen.h * c.maxCoverage) continue;

        placed.push({ id: out.length + placed.length, screen: index, kind, x, y, w, h });
        break;
      }
    }
    out.push(...placed);
  });
  return out;
}

export const spawnPoint = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** Distância até um tiro de raio `pad` encostar no obstáculo. */
export function rayObstacle(o: Obstacle, x: number, y: number, dx: number, dy: number, pad: number): number {
  return o.kind === 'barril'
    ? rayCircle(x, y, dx, dy, o.x + o.w / 2, o.y + o.h / 2, o.w / 2 + pad)
    : rayRect(x, y, dx, dy, { x: o.x - pad, y: o.y - pad, w: o.w + 2 * pad, h: o.h + 2 * pad });
}

/** Empurra um círculo para fora do obstáculo, alterando `p`. */
export function pushOut(o: Obstacle, p: { x: number; y: number }, radius: number): void {
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  const round = o.kind === 'barril';
  const nx = round ? cx : Math.min(o.x + o.w, Math.max(o.x, p.x));
  const ny = round ? cy : Math.min(o.y + o.h, Math.max(o.y, p.y));
  const min = round ? o.w / 2 + radius : radius;
  const dx = p.x - nx;
  const dy = p.y - ny;
  const d = Math.hypot(dx, dy);
  if (d >= min || d === 0) return;
  p.x = nx + (dx / d) * min;
  p.y = ny + (dy / d) * min;
}
