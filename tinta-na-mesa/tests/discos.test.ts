import { describe, expect, it } from 'vitest';
import { ABILITIES, DISCOS, DISC_LENGTH, DiscBot, DiscWorld, DISC_IDLE, type Ability, type DiscEvent, type DiscLevel } from '../shared/discos';

const MID = DISC_LENGTH / 2;
const make = (a: [Ability, Ability] = ['canhao', 'fantasma']) => {
  const w = new DiscWorld([a, a], 1);
  w.pause = 0;
  return w;
};
const run = (w: DiscWorld, seconds: number, inputs = [DISC_IDLE, DISC_IDLE]) => {
  const all: DiscEvent[] = [];
  for (let i = 0; i < seconds * DISCOS.tickRate; i++) all.push(...w.step(inputs));
  return all;
};
const launch = (w: DiscWorld, x: number, y: number, vx: number, vy: number) => Object.assign(w.discs[0], { x, y, vx, vy, spin: 0, seat: y > MID ? 0 : 1 });
const away = (w: DiscWorld) => w.mallets.forEach((m) => { m.x = 10; });

describe('discos', () => {
  it('atravessa a moldura em linha reta e entra no gol', () => {
    const w = make();
    away(w);
    launch(w, 45, MID + 40, 0, -170);
    const events = run(w, 1);
    expect(events).toContainEqual(expect.objectContaining({ type: 'goal', by: 0 }));
    expect(w.score).toEqual([1, 0]);
  });

  it('quica fora da boca do gol', () => {
    const w = make();
    launch(w, 80, 30, 0, -150);
    run(w, 0.4);
    expect(w.score).toEqual([0, 0]);
    expect(w.discs[0].vy).toBeGreaterThan(0);
  });

  it('bater de raspão dá efeito, bater reto não', () => {
    const shot = (offset: number) => {
      const w = make();
      Object.assign(w.mallets[0], { x: 45, y: 150, vx: 0, vy: -200 });
      launch(w, 45 + offset, 139, 0, 0);
      w.step([{ ...DISC_IDLE, target: { x: 45, y: 120 } }, DISC_IDLE]);
      return w.discs[0];
    };
    expect(Math.abs(shot(0).spin)).toBeLessThan(0.01);
    expect(Math.abs(shot(6).spin)).toBeGreaterThan(0.2);
  });

  it('a raquete não sai do próprio celular', () => {
    const w = make();
    run(w, 1, [{ ...DISC_IDLE, target: { x: 45, y: 0 } }, { ...DISC_IDLE, target: { x: 45, y: 999 } }]);
    expect(w.mallets[0].y).toBeGreaterThan(MID);
    expect(w.mallets[1].y).toBeLessThan(MID);
  });

  it('a muralha salva uma vez', () => {
    const w = make(['muralha', 'gelo']);
    away(w);
    w.mallets[1].energy = 100;
    w.step([DISC_IDLE, { ...DISC_IDLE, use: 0 }]);
    launch(w, 45, 30, 0, -170);
    const events = run(w, 0.5);
    expect(events.some((e) => e.type === 'save')).toBe(true);
    expect(w.score).toEqual([0, 0]);
    launch(w, 45, 30, 0, -170);
    run(w, 0.5);
    expect(w.score).toEqual([1, 0]);
  });

  it('o fantasma só some depois da moldura', () => {
    const w = make();
    away(w);
    launch(w, 45, MID + 20, 0, -100);
    w.discs[0].ghostBy = 0;
    run(w, 0.1);
    expect(w.discs[0].hidden).toBe(0);
    run(w, 0.15);
    expect(w.discs[0].hidden).toBeGreaterThan(0);
  });

  it('segurar prende o disco e solta sozinho em 1 segundo', () => {
    const w = make();
    const m = w.mallets[0];
    launch(w, m.x, m.y - 13, 0, 0);
    const grip = [{ ...DISC_IDLE, grip: true }, DISC_IDLE];
    run(w, 0.5, grip);
    expect(w.discs[0].held).not.toBeNull();
    run(w, 0.6, grip);
    expect(w.discs[0].held).toBeNull();
    expect(w.discs[0].vy).toBeLessThan(0);
  });

  it('sem energia a habilidade não sai', () => {
    const w = make();
    expect(run(w, 0.1, [{ ...DISC_IDLE, use: 0 }, DISC_IDLE])).toEqual([]);
  });

  it('a ilusão solta três falsos que não valem gol e somem ao serem tocados', () => {
    const w = make(['ilusao', 'gelo']);
    w.mallets[1].x = 10;
    w.mallets[0].energy = 100;
    w.step([{ ...DISC_IDLE, use: 0 }, DISC_IDLE]);
    Object.assign(w.mallets[0], { x: 45, y: 150, vy: -200 });
    launch(w, 45, 139, 0, 0);
    w.step([{ ...DISC_IDLE, target: { x: 45, y: 120 } }, DISC_IDLE]);
    expect(w.discs.filter((d) => d.fake)).toHaveLength(3);
    w.discs = w.discs.filter((d) => d.fake);
    w.discs.forEach((d) => Object.assign(d, { x: 45, y: 20, vx: 0, vy: -200, seat: 1 }));
    const events = run(w, 0.4);
    expect(events.filter((e) => e.type === 'poof')).toHaveLength(3);
    expect(w.score).toEqual([0, 0]);
  });

  it('parar congela o disco que vinha e o dispara no gol rival', () => {
    const w = make(['parar', 'gelo']);
    w.mallets[1].x = 10;
    w.mallets[0].energy = 100;
    launch(w, 45, MID + 40, 0, 150);
    w.step([{ ...DISC_IDLE, use: 0 }, DISC_IDLE]);
    const y = w.discs[0].y;
    run(w, 0.5);
    expect(w.discs[0].y).toBe(y);
    run(w, 1.2);
    expect(w.score).toEqual([1, 0]);
  });

  it('jogada longa ganha disco extra e um gol não para os outros', () => {
    const w = make();
    away(w);
    for (let i = 0; i < DISCOS.extra.every * DISCOS.tickRate + 5; i++) {
      Object.assign(w.discs[0], { x: 45, y: 60, vx: 0, vy: 0, seat: 1 });
      w.step([DISC_IDLE, DISC_IDLE]);
    }
    expect(w.discs.length).toBeGreaterThan(1);
    launch(w, 45, 10, 0, -170);
    const events = run(w, 0.3);
    expect(events).toContainEqual(expect.objectContaining({ type: 'goal', last: false }));
    expect(w.pause).toBeLessThanOrEqual(0);
  });

  it('quatro celulares: cada raquete fica no seu, e o último com vidas vence', () => {
    const pick: [Ability, Ability] = ['ilusao', 'parar'];
    const w = new DiscWorld([pick, pick, pick, pick], 3, 'todos');
    const bots = [0, 1, 2, 3].map((i) => new DiscBot(i, 'normal', i + 5));
    let t = 0;
    for (; w.winner === null && t < 600; t += 1 / DISCOS.tickRate) {
      w.step(bots.map((b) => b.think(w)));
      w.mallets.forEach((m, i) => expect(m.x > 92).toBe(i >= 2));
    }
    expect(w.winner).not.toBeNull();
    expect(w.score.filter((n) => n > 0)).toHaveLength(1);
    expect(w.score[w.winner!]).toBeGreaterThan(0);
  });

  it('partidas entre computadores terminam, sem o disco travar, e o nível mais alto ganha', () => {
    const ids = Object.keys(ABILITIES) as Ability[];
    let hard = 0;
    for (let seed = 0; seed < 6; seed++) {
      const pick = [ids[seed % 9], ids[(seed + 4) % 9]] as [Ability, Ability];
      const w = new DiscWorld([pick, pick], seed);
      const levels: DiscLevel[] = ['dificil', 'facil'];
      const bots = levels.map((l, i) => new DiscBot(i, l, seed * 10 + i));
      let still = 0;
      let worst = 0;
      let t = 0;
      while (w.winner === null && t < 600) {
        w.step(bots.map((b) => b.think(w)));
        t += 1 / DISCOS.tickRate;
        const slow = w.pause <= 0 && w.discs.length > 0 && w.discs.every((d) => !d.held && Math.hypot(d.vx, d.vy) < 3);
        still = slow ? still + 1 / DISCOS.tickRate : 0;
        worst = Math.max(worst, still);
        for (const d of w.discs) expect(Number.isFinite(d.x + d.y)).toBe(true);
      }
      if (process.env.VER) console.log(seed, pick, w.score, `${t.toFixed(0)}s`, `parado ${worst.toFixed(1)}s`);
      expect(w.winner).not.toBeNull();
      expect(worst).toBeLessThan(5);
      hard += w.winner === 0 ? 1 : 0;
    }
    expect(hard).toBeGreaterThanOrEqual(5);
  });
});
