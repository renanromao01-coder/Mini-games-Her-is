import { describe, expect, it } from 'vitest';
import { Bot } from '../shared/bot';
import { CONFIG } from '../shared/config';
import { buildArena } from '../shared/layout';
import { IDLE, World, type PlayerInput, type WorldEvent } from '../shared/world';

const arena = () => buildArena([{ x: 0, y: 0, orientation: 'paisagem' }, { x: 160, y: 0, orientation: 'paisagem' }], 4);
const make = (goal = 5) => {
  const w = new World(arena(), 1, { goal });
  w.obstacles.length = 0;
  return w;
};
const run = (w: World, sec: number, input: Partial<PlayerInput>) => {
  const all: WorldEvent[] = [];
  for (let i = 0; i < sec * CONFIG.tickRate; i++) all.push(...w.step([{ ...IDLE, ...input }, IDLE]));
  return all;
};

describe('eliminação', () => {
  it('três acertos eliminam, e quem caiu volta protegido em 2 segundos', () => {
    const w = make();
    const e = run(w, 2.2, { firing: true, auto: true });
    expect(e.find((x) => x.type === 'out')).toMatchObject({ target: 1, by: 0 });
    expect(w.players[0].kills).toBe(1);
    expect(w.players[1].dead).toBeGreaterThan(0);
    const back = run(w, 2.1, {});
    expect(back.some((x) => x.type === 'back')).toBe(true);
    expect(w.players[1]).toMatchObject({ dead: 0, hp: CONFIG.match.hp });
    expect(w.players[1].safe).toBeGreaterThan(0);
  });

  it('o tiro automático mira no rival mesmo andando para o outro lado', () => {
    const w = make();
    w.players[0].x = 80;
    run(w, 0.1, { mx: -1, my: 0, tap: true, auto: true });
    expect(w.shots[0].dx).toBeGreaterThan(0.9);
    expect(w.players[0].x).toBeLessThan(80);
  });

  it('a mira do segundo dedo manda no tiro', () => {
    const w = make();
    run(w, 0.05, { mx: 1, my: 0, firing: true, ax: 0, ay: -1 });
    expect(w.shots[0].dy).toBeLessThan(-0.9);
  });

  it('o automático não atira através de obstáculo', () => {
    const w = new World(arena(), 1, { goal: 5 });
    w.obstacles.splice(1);
    const [me, other] = w.players;
    Object.assign(w.obstacles[0], { screen: 1, x: other.x - 25, y: other.y - 15, w: 7, h: 30, kind: 'barrier' });
    expect(w.autoTarget(me)).toBeNull();
  });

  it('a partida termina na meta, e o nível mais alto ganha', () => {
    let wins = 0;
    for (let seed = 0; seed < 8; seed++) {
      const w = new World(arena(), seed, { goal: 5 });
      const bots = [new Bot(0, seed, 'dificil'), new Bot(1, seed + 9, 'facil')];
      let t = 0;
      for (; w.winner === null && t < 900; t += 1 / 60) w.step(bots.map((b) => b.think(w)));
      expect(w.winner).not.toBeNull();
      if (process.env.VER) console.log(seed, w.players.map((p) => p.kills), t.toFixed(0));
      wins += w.winner === 0 ? 1 : 0;
    }
    expect(wins).toBeGreaterThanOrEqual(6);
  });
});
