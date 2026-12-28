import { describe, expect, it } from 'vitest';
import { Bot } from '../shared/bot';
import { CONFIG } from '../shared/config';
import { buildArena, type Slot } from '../shared/layout';
import type { Obstacle } from '../shared/obstacles';
import { IDLE, World, type WorldEvent } from '../shared/world';

const row: Slot[] = [{ x: 0, y: 0, orientation: 'paisagem' }, { x: 160, y: 0, orientation: 'paisagem' }];
const half: Slot[] = [{ x: 0, y: 0, orientation: 'paisagem' }, { x: 160, y: 45, orientation: 'paisagem' }];
const grid: Slot[] = [0, 1, 2, 3].map((i) => ({ x: (i % 2) * 160, y: Math.floor(i / 2) * 90, orientation: 'paisagem' }));

/** Mundo sem obstáculos, com os personagens onde o teste quiser. */
function empty(slots: Slot[], gap: number, at: { x: number; y: number; angle?: number }[] = []) {
  const w = new World(buildArena(slots, gap), 1);
  w.obstacles.length = 0;
  at.forEach((p, i) => Object.assign(w.players[i], p));
  return w;
}

const tap = { ...IDLE, tap: true };
const barrier = (x: number, y: number, screen: number): Obstacle => ({ id: 0, screen, kind: 'barreira', x, y, w: 7, h: 30 });

/** Um tiro do jogador 0 até ele acabar; devolve eventos e trajetória. */
function fire(w: World) {
  const path: { x: number; y: number; screen: number; gap: boolean }[] = [];
  const events: WorldEvent[] = [];
  let input = [tap];
  do {
    events.push(...w.step(input));
    input = [];
    if (w.shots[0]) path.push({ x: w.shots[0].x, y: w.shots[0].y, screen: w.shots[0].screen, gap: w.shots[0].gapLeft > 0 });
  } while (w.shots.length);
  const splat = events.flatMap((e) => (e.type === 'splat' ? [e.splat] : []))[0];
  return { path, events, splat };
}

describe('travessia', () => {
  it('atravessa mantendo direção e velocidade, inclusive na moldura', () => {
    const w = empty(row, 10, [{ x: 80, y: 30, angle: 0.2 }, { x: 320, y: 10 }]);
    const { path } = fire(w);
    expect(new Set(path.map((p) => p.screen))).toEqual(new Set([0, 1]));
    expect(path.some((p) => p.gap)).toBe(true);
    const len = CONFIG.shot.speed / CONFIG.tickRate;
    for (let i = 1; i < path.length; i++) {
      expect(path[i].x - path[i - 1].x).toBeCloseTo(Math.cos(0.2) * len, 6);
      expect(path[i].y - path[i - 1].y).toBeCloseTo(Math.sin(0.2) * len, 6);
    }
  });

  it('acerta o personagem da outra tela', () => {
    const w = empty(row, 4, [{ x: 100, y: 45, angle: 0 }, { x: 200, y: 45 }]);
    expect(fire(w).events).toContainEqual(expect.objectContaining({ type: 'hit', target: 1, by: 0 }));
    expect([w.players[0].hitsGiven, w.players[1].hitsTaken]).toEqual([1, 1]);
  });

  it('com borda parcial, metade é parede e metade atravessa', () => {
    const wall = fire(empty(half, 4, [{ x: 100, y: 20, angle: 0 }, { x: 300, y: 130 }])).splat;
    expect(wall.x).toBeCloseTo(160);
    const open = fire(empty(half, 4, [{ x: 100, y: 70, angle: 0 }, { x: 300, y: 130 }])).splat;
    expect(open.x).toBeGreaterThan(164);
  });

  it('toque apenas diagonal não vale como vizinho', () => {
    expect(() => buildArena([row[0], { x: 160, y: 90, orientation: 'paisagem' }], 0)).toThrow(/soltas/);
    expect(buildArena(grid, 0).neighbors[0]).toEqual({ left: [], top: [], right: [1], bottom: [2] });
  });

  it('a moldura afasta as telas do 2x2 sem distorcer', () => {
    expect(buildArena(grid, 6).screens.map((r) => [r.x, r.y])).toEqual([[0, 0], [166, 0], [0, 96], [166, 96]]);
  });

  it('para no alcance máximo, sem contar a moldura', () => {
    const three: Slot[] = [...row, { x: 320, y: 0, orientation: 'paisagem' }];
    const w = empty(three, 10, [{ x: 20, y: 45, angle: 0 }, { x: 190, y: 85 }, { x: 420, y: 80 }]);
    expect(fire(w).splat.x).toBeCloseTo(20 + CONFIG.shot.range + 10);
  });
});

describe('obstáculos e mira', () => {
  it('obstáculo para o tiro e registra que foi tingido', () => {
    const w = empty(row, 4, [{ x: 80, y: 45, angle: 0 }, { x: 260, y: 45 }]);
    w.obstacles.push(barrier(200, 30, 1));
    const { splat, events } = fire(w);
    expect(splat.obstacle).toBe(0);
    expect(splat.x).toBeCloseTo(200 - CONFIG.shot.radius);
    expect(events.some((e) => e.type === 'hit')).toBe(false);
  });

  it('mira assistida corrige um pouco, e a cobertura cancela', () => {
    const w = empty(row, 4, [{ x: 80, y: 45, angle: 0.12 }, { x: 200, y: 45 }]);
    expect(w.assistedAngle(w.players[0])).toBeCloseTo(0);
    w.players[0].angle = 0.21;
    expect(w.assistedAngle(w.players[0])).toBeCloseTo(0.21 - (10 * Math.PI) / 180);
    w.players[0].angle = 0.3;
    expect(w.assistedAngle(w.players[0])).toBe(0.3);
    w.players[0].angle = 0.12;
    w.obstacles.push(barrier(180, 30, 1));
    expect(w.assistedAngle(w.players[0])).toBe(0.12);
  });

  it('gera mapas iguais para a mesma semente, com folga para esgueirar', () => {
    for (let seed = 0; seed < 300; seed++) {
      const w = new World(buildArena(grid, 4), seed);
      const { clearance: c } = CONFIG.obstacles;
      w.arena.screens.forEach((s, i) => {
        const own = w.obstacles.filter((o) => o.screen === i);
        expect(own.length).toBeGreaterThanOrEqual(3);
        own.forEach((o, k) => {
          expect(o.x).toBeGreaterThanOrEqual(s.x + c - 1e-9);
          expect(o.y + o.h).toBeLessThanOrEqual(s.y + s.h - c + 1e-9);
          for (const q of own.slice(k + 1)) {
            const dx = Math.max(o.x - q.x - q.w, q.x - o.x - o.w);
            const dy = Math.max(o.y - q.y - q.h, q.y - o.y - o.h);
            expect(Math.max(dx, dy)).toBeGreaterThanOrEqual(c - 1e-9);
          }
        });
      });
      if (seed < 5) expect(new World(buildArena(grid, 4), seed).obstacles).toEqual(w.obstacles);
    }
  });
});

describe('partida', () => {
  it('ninguém sai da própria tela nem entra em obstáculo, e a simulação é determinística', () => {
    const run = () => {
      const w = new World(buildArena(grid, 4), 77);
      const bots = w.players.map((p) => new Bot(p.id, p.id));
      const r = CONFIG.player.radius;
      for (let t = 0; t < 60 * 60; t++) {
        w.step(bots.map((b) => b.think(w)));
        for (const p of w.players) {
          const s = w.arena.screens[p.id];
          expect(p.x >= s.x + r && p.x <= s.x + s.w - r && p.y >= s.y + r && p.y <= s.y + s.h - r).toBe(true);
          for (const o of w.obstacles) {
            const nx = Math.min(o.x + o.w, Math.max(o.x, p.x));
            const ny = Math.min(o.y + o.h, Math.max(o.y, p.y));
            if (o.kind !== 'barril') expect(Math.hypot(p.x - nx, p.y - ny)).toBeGreaterThan(r - 0.01);
          }
        }
      }
      return w.players;
    };
    const a = run();
    expect(a).toEqual(run());
    expect(a.reduce((n, p) => n + p.hitsGiven, 0)).toBeGreaterThan(5);
  });

  it('tiro contínuo respeita a cadência', () => {
    const w = empty(row, 4, [{ x: 80, y: 45, angle: Math.PI }]);
    let shots = 0;
    for (let t = 0; t < 60; t++) shots += w.step([{ ...IDLE, firing: true }]).filter((e) => e.type === 'shot').length;
    expect(shots).toBe(5);
  });
});
