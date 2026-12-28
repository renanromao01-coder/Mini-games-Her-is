import { describe, expect, it } from 'vitest';
import { presets, type Seat } from '../shared/mesa-discos';
import { NetGame, type NetMessage } from '../shared/rede';
import { POWER_IDS, REBATE as R, REBATE_IDLE, RebateBot, RebateWorld, solo, type Level, type PowerId, type RebateEvent, type RebateInput, type RebateMode } from '../shared/rebate';
import { rebateRules } from '../shared/rebate-rede';

const table = (n: number) => solo(n);
function play(mode: RebateMode, powers: PowerId[], level: Level | Level[], seed: number, t: { seats: Seat[]; height: number } = table(powers.length), limit = 400) {
  const w = new RebateWorld(powers, seed, mode, t.seats, t.height);
  const bots = powers.map((_, i) => new RebateBot(i, Array.isArray(level) ? level[i] : level, seed));
  const events: RebateEvent[] = [];
  let n = 0;
  for (; n < limit * 60 && w.game.winner < 0; n++) events.push(...w.step(bots.map((b) => b.think(w))));
  return { w, events, time: n / 60 };
}
/** Sozinho contra ninguém: posiciona a bola e age. */
function scene(mode: RebateMode, ball: Partial<{ x: number; h: number; vx: number; vh: number; by: number }>) {
  const t = table(2);
  const w = new RebateWorld(['fogo', 'fogo'], 1, mode, t.seats, t.height);
  while (!w.balls.length) w.step([]);
  const at = w.spot(0, ball.x ?? 0, ball.h ?? 60);
  Object.assign(w.balls[0], { ...at, vx: ball.vx ?? 0, vy: -(ball.vh ?? 0), by: ball.by ?? 1, left: 1, seat: 0, t: 1 });
  return w;
}
const run = (w: RebateWorld, ticks: number, input: (i: number) => Partial<RebateInput>) => {
  const out: RebateEvent[] = [];
  for (let i = 0; i < ticks; i++) out.push(...w.step([{ ...REBATE_IDLE, ...input(i) }, REBATE_IDLE]));
  return out;
};

describe('não deixa cair', () => {
  it('modo chão: perde a vida quem deixa a bola cair', () => {
    const w = scene('chao', { x: 30, h: 60, vh: -100 });
    const e = run(w, 60, () => ({}));
    expect(e.find((x) => x.type === 'point')).toMatchObject({ on: 0, reason: 'chao' });
    expect(w.fighters[0].lives).toBe(2);
  });

  it('queimada: a bola quica no chão sem punir e tira vida quando acerta o corpo', () => {
    const floor = run(scene('queimada', { x: 35, h: 60, vh: -100 }), 40, () => ({}));
    expect(floor.some((x) => x.type === 'floor')).toBe(true);
    expect(floor.some((x) => x.type === 'point')).toBe(false);
    const body = run(scene('queimada', { x: 40, h: 25, vx: -125 }), 40, () => ({}));
    expect(body.find((x) => x.type === 'point')).toMatchObject({ on: 0, reason: 'corpo' });
  });

  it('bater na hora salva nos dois modos, manda para onde mirou e acelera', () => {
    for (const mode of ['chao', 'queimada'] as const) {
      const w = scene(mode, { x: 40, h: 22, vx: -125 });
      const before = w.game.pace;
      const e = run(w, 40, () => ({ aim: { angle: 0.7, force: 1 }, swing: !!w.balls[0] && w.balls[0].by === 1 && w.arrival(0, w.balls[0]) < 0.15 && w.distance(0, w.balls[0]) < w.reach(w.balls[0]) }));
      expect(e.find((x) => x.type === 'hit')).toMatchObject({ by: 0 });
      expect(e.some((x) => x.type === 'point')).toBe(false);
      expect(w.game.pace).toBeGreaterThan(before);
      expect(w.balls[0].vx).toBeGreaterThan(0);
    }
  });

  it('do chão não dá para bater para baixo; no alto do pulo, dá', () => {
    const w = scene('chao', {});
    expect(Math.sin(w.aimed(0, -0.6))).toBeGreaterThan(0);
    w.fighters[0].h = 30;
    expect(Math.sin(w.aimed(0, -0.6))).toBeLessThan(0);
  });

  it('peixinho alcança bola longe e deixa caído', () => {
    const w = scene('chao', { x: 42, h: 24, vh: -90 });
    const e = run(w, 14, (i) => ({ dive: i === 0 }));
    expect(e.find((x) => x.type === 'hit')).toMatchObject({ grade: 'peixinho' });
    run(w, 10, () => ({}));
    expect(w.fighters[0].down).toBeGreaterThan(0);
  });

  it.each([2, 3, 4])('com %i jogadores as partidas terminam nos dois modos, com troca de bola', (n) => {
    for (const mode of ['chao', 'queimada'] as const) {
      const all = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => play(mode, POWER_IDS.slice(s, s + n), 'normal', s));
      const hits = all.reduce((k, g) => k + g.events.filter((e) => e.type === 'hit').length, 0);
      const points = all.reduce((k, g) => k + g.events.filter((e) => e.type === 'point').length, 0);
      if (process.env.VER) console.log(n, mode, 'rebatidas/ponto', (hits / points).toFixed(1), 'tempo', all.map((g) => g.time.toFixed(0)).join());
      for (const g of all) expect(g.w.game.winner).toBeGreaterThanOrEqual(0);
      expect(hits / points).toBeGreaterThan(3);
    }
  });

  it('todo poder é usado, não trava a partida e não ganha sozinho', () => {
    for (const mode of ['chao', 'queimada'] as const) for (const p of POWER_IDS) {
      let used = 0;
      let won = 0;
      const games = 12;
      for (let s = 1; s <= games; s++) {
        // `gelo` do outro lado serve só de referência igual para todos.
        const g = play(mode, s % 2 ? [p, 'gelo'] : ['gelo', p], 'normal', s);
        expect(g.w.game.winner).toBeGreaterThanOrEqual(0);
        const me = s % 2 ? 0 : 1;
        used += g.events.filter((e) => (e.type === 'ability' || (e.type === 'hit' && e.power)) && e.by === me).length;
        won += Number(g.w.game.winner === me);
      }
      if (process.env.VER) console.log(mode, p, 'usos', used, 'vitórias', won, '/', games);
      expect(used).toBeGreaterThan(0);
      expect(won).toBeLessThan(games);
    }
  }, 30000);

  it('dificuldade faz diferença', () => {
    let hard = 0;
    for (let s = 1; s <= 12; s++) hard += Number(play(s % 2 ? 'chao' : 'queimada', ['fogo', 'fogo'], ['facil', 'dificil'], s).w.game.winner === 1);
    expect(hard).toBeGreaterThan(8);
  });

  it('muitas partidas, em todas as mesas, nunca ficam sem ninguém bater', () => {
    let worst = 0;
    for (let s = 20; s < 50; s++) for (const mode of ['chao', 'queimada'] as const) {
      const n = 2 + (s % 3);
      const t = table(n);
      const w = new RebateWorld(Array.from({ length: n }, (_, i) => POWER_IDS[(s + i * 5) % POWER_IDS.length]), s, mode, t.seats, t.height);
      const bots = w.powers.map((_, i) => new RebateBot(i, 'normal', s));
      let idle = 0;
      for (let i = 0; i < 60 * 400 && w.game.winner < 0; i++) {
        idle += 1 / 60;
        if (w.step(bots.map((b) => b.think(w))).some((e) => e.type === 'hit' || e.type === 'point')) idle = 0;
        worst = Math.max(worst, idle);
      }
      expect(w.game.winner, `${n} ${mode} ${s}`).toBeGreaterThanOrEqual(0);
    }
    if (process.env.VER) console.log('maior espera sem batida', worst.toFixed(1));
    expect(worst).toBeLessThan(20);
  }, 30000);

  it('joga em qualquer montagem de celulares', () => {
    for (const n of [2, 3, 4]) for (const t of presets(n, R.width, R.own, R.gap)) {
      const g = play('chao', POWER_IDS.slice(0, n), 'normal', 3, { seats: t.seats, height: R.own });
      expect(g.w.game.winner, t.name).toBeGreaterThanOrEqual(0);
    }
  });

  it('guardar, mandar e carregar dá a mesma continuação', () => {
    const t = table(3);
    const make = () => new RebateWorld(['clone', 'bomba', 'lento'], 4, 'queimada', t.seats, t.height);
    const [a, b] = [make(), make()];
    const bots = [0, 1, 2].map((i) => new RebateBot(i, 'normal', i));
    for (let i = 0; i < 700; i++) a.step(bots.map((x) => x.think(a)));
    const rules = rebateRules(b);
    b.load(rules.unwire(JSON.parse(JSON.stringify(rules.wire(a.save()))), b.save()));
    for (let i = 0; i < 40; i++) { a.step([]); b.step([]); }
    expect(b.fighters.map((f) => f.lives)).toEqual(a.fighters.map((f) => f.lives));
    expect(b.real?.x ?? 0).toBeCloseTo(a.real?.x ?? 0, 0);
  });

  it.each([[60, 0], [140, 0.15]])('4 aparelhos, %i ms de ida e %f de perda: mesmos pontos em todos', (ms, loss) => {
    const seats = ['a', 'b', 'c', 'd'];
    const t = table(4);
    let r = 7;
    const rng = () => (r = (r * 16807) % 2147483647) / 2147483647;
    const nodes = seats.map((id, i) => {
      const world = new RebateWorld(['fantasma', 'portal', 'curva', 'parabolica'], 9, 'chao', t.seats, t.height, 5);
      return { i, id, world, net: new NetGame(rebateRules(world), [...seats], id, 'a'), bot: new RebateBot(i, 'normal', i), points: [] as string[], due: -i * 0.1 };
    });
    let mail: { at: number; to: number; from: string; m: NetMessage }[] = [];
    let biggest = 0;
    for (let k = 0; k < 120 * 80; k++) {
      const now = k / 120;
      for (const x of mail) if (x.at <= now) nodes[x.to].net.receive(x.from, x.m);
      mail = mail.filter((x) => x.at > now);
      for (const n of nodes) {
        n.due += n.net.rate / 120;
        while (n.due >= 1 / 60) {
          n.due -= 1 / 60;
          for (const e of n.net.advance({ [n.i]: n.bot.think(n.world) })) if (e.type === 'point') n.points.push(`${e.on}${e.reason}`);
        }
      }
      if (k % 4 === 0) for (const n of nodes) {
        const text = JSON.stringify(n.net.message());
        biggest = Math.max(biggest, text.length);
        for (const o of nodes) if (o !== n && rng() >= loss) mail.push({ at: now + (ms * (0.8 + rng() * 0.5)) / 1000, to: o.i, from: n.id, m: JSON.parse(text) });
      }
    }
    if (process.env.VER) console.log(ms, nodes.map((n) => [n.points.join(), n.net.corrections]), biggest);
    expect(biggest).toBeLessThan(3500);
    expect(nodes[0].points.length).toBeGreaterThan(2);
    for (const n of nodes.slice(1)) {
      const same = Math.min(n.points.length, nodes[0].points.length);
      expect(nodes[0].points.length - same).toBeLessThanOrEqual(1);
      expect(n.points.slice(0, same)).toEqual(nodes[0].points.slice(0, same));
    }
  }, 30000);
});
