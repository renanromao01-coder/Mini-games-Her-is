import { CONFIG } from './config';
import type { Rect } from './geometry';

export type Orientation = 'paisagem' | 'retrato';

/** Posição de um celular no desenho da mesa, com as telas encostadas (sem moldura). */
export interface Slot {
  x: number;
  y: number;
  orientation: Orientation;
}

export type Side = 'left' | 'right' | 'top' | 'bottom';

export interface Arena {
  /** Retângulo de cada tela no mundo, já afastadas pela moldura. */
  screens: Rect[];
  /** Vizinhas de cada tela, por lado. */
  neighbors: Record<Side, number[]>[];
}

const EPS = 1e-6;

const slotRect = (s: Slot): Rect => {
  const { long, short } = CONFIG.screen;
  return s.orientation === 'paisagem'
    ? { x: s.x, y: s.y, w: long, h: short }
    : { x: s.x, y: s.y, w: short, h: long };
};

/**
 * Monta a arena: um único espaço de coordenadas. A moldura ("distância entre telas") vira
 * um vão real entre os retângulos, então o tiro só precisa continuar voando em linha reta.
 */
export function buildArena(slots: Slot[], gap: number): Arena {
  const flat = slots.map(slotRect);
  const neighbors: Arena['neighbors'] = flat.map(() => ({ left: [], right: [], top: [], bottom: [] }));

  for (let i = 0; i < flat.length; i++) {
    for (let j = 0; j < flat.length; j++) {
      if (i === j) continue;
      const a = flat[i];
      const b = flat[j];
      const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (overlapX > EPS && overlapY > EPS) throw new Error('Há telas sobrepostas no layout.');
      // Exigir sobreposição no outro eixo descarta o toque apenas diagonal.
      if (overlapY > EPS && Math.abs(a.x + a.w - b.x) < EPS) {
        neighbors[i].right.push(j);
        neighbors[j].left.push(i);
      }
      if (overlapX > EPS && Math.abs(a.y + a.h - b.y) < EPS) {
        neighbors[i].bottom.push(j);
        neighbors[j].top.push(i);
      }
    }
  }

  // Parte da primeira tela e afasta cada vizinha pela moldura.
  const screens: Rect[] = [{ ...flat[0] }];
  const queue = [0];
  while (queue.length) {
    const i = queue.shift()!;
    const place = (j: number, ox: number, oy: number) => {
      if (screens[j]) return;
      screens[j] = {
        ...flat[j],
        x: screens[i].x + flat[j].x - flat[i].x + ox,
        y: screens[i].y + flat[j].y - flat[i].y + oy,
      };
      queue.push(j);
    };
    neighbors[i].right.forEach((j) => place(j, gap, 0));
    neighbors[i].left.forEach((j) => place(j, -gap, 0));
    neighbors[i].bottom.forEach((j) => place(j, 0, gap));
    neighbors[i].top.forEach((j) => place(j, 0, -gap));
  }
  for (let i = 0; i < flat.length; i++) {
    if (!screens[i]) throw new Error('Há telas soltas: todas precisam encostar em outra pela borda.');
  }
  return { screens, neighbors };
}

/** Distância até a borda da tela na direção dada, e por qual lado sai. */
export function exitOf(r: Rect, x: number, y: number, dx: number, dy: number): { dist: number; side: Side } {
  const tx = dx > 0 ? (r.x + r.w - x) / dx : dx < 0 ? (r.x - x) / dx : Infinity;
  const ty = dy > 0 ? (r.y + r.h - y) / dy : dy < 0 ? (r.y - y) / dy : Infinity;
  return tx < ty
    ? { dist: Math.max(0, tx), side: dx > 0 ? 'right' : 'left' }
    : { dist: Math.max(0, ty), side: dy > 0 ? 'bottom' : 'top' };
}

/**
 * A partir de um ponto na borda, diz em qual tela a linha entra e quanto voa na moldura.
 * null = ali a borda é parede.
 */
export function crossingFrom(
  arena: Arena, screen: number, side: Side,
  x: number, y: number, dx: number, dy: number,
): { screen: number; dist: number } | null {
  for (const j of arena.neighbors[screen][side]) {
    const r = arena.screens[j];
    if (side === 'left' || side === 'right') {
      const t = ((side === 'right' ? r.x : r.x + r.w) - x) / dx;
      const at = y + dy * t;
      if (at > r.y && at < r.y + r.h) return { screen: j, dist: Math.max(0, t) };
    } else {
      const t = ((side === 'bottom' ? r.y : r.y + r.h) - y) / dy;
      const at = x + dx * t;
      if (at > r.x && at < r.x + r.w) return { screen: j, dist: Math.max(0, t) };
    }
  }
  return null;
}
