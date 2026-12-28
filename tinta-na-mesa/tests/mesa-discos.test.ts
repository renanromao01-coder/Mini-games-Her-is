import { describe, expect, it } from 'vitest';
import { DISCOS, DISC_IDLE, DiscBot, DiscWorld, type Ability, type DiscEvent } from '../shared/discos';
import { discRules } from '../shared/discos-rede';
import { DiscTableShape, presets, type Seat } from '../shared/mesa-discos';
import { NetGame, type NetMessage } from '../shared/rede';
import { makeRng } from '../shared/rng';

const { width: W, own: H, gap: G } = DISCOS;
const pick: [Ability, Ability][] = [['ilusao', 'parar'], ['muralha', 'turbo'], ['canhao', 'fantasma'], ['duplo', 'gelo']];
const all = [2, 3, 4].flatMap((n) => presets(n, W, H, G).map((p) => ({ n, ...p })));
const cross: Seat[] = [
  { x: 0, y: 0, turn: 0 }, { x: (W + H) / 2 + G, y: -19, turn: 3 }, { x: -10, y: -(H + G), turn: 2 },
];
const table = (seats: Seat[], seed = 1) => new DiscWorld(pick.slice(0, seats.length), seed, seats.length === 3 ? 'todos' : 'equipes', seats, H);

describe('celulares em qualquer posição', () => {
  it('toda montagem pronta é válida e lados soltos não são', () => {
    for (const p of all) expect(new DiscTableShape(p.seats, W, H, G).valid, p.id).toBe(true);
    expect(new DiscTableShape([{ x: 0, y: 0, turn: 0 }, { x: 300, y: 0, turn: 0 }], W, H, G).valid).toBe(false);
    expect(new DiscTableShape([{ x: 0, y: 0, turn: 0 }, { x: 40, y: 0, turn: 0 }], W, H, G).valid).toBe(false);
  });

  it('lado a lado, o disco passa pela lateral em linha reta', () => {
    const w = table(presets(2, W, H, G)[1].seats);
    w.pause = 0;
    w.mallets.forEach((m, i) => Object.assign(m, w.shape.toGlobal(i, 0, 50)));
    Object.assign(w.discs[0], { x: 0, y: 0, vx: 150, vy: 0, seat: 0 });
    for (let i = 0; i < 60; i++) w.step([DISC_IDLE, DISC_IDLE]);
    expect(w.discs[0].seat).toBe(1);
    expect(w.discs[0].y).toBeCloseTo(0, 5);
  });

  it('onde não há vizinho, bate na parede', () => {
    const w = table(presets(2, W, H, G)[1].seats);
    w.pause = 0;
    Object.assign(w.discs[0], { x: 0, y: -20, vx: 0, vy: -150, seat: 0 });
    w.mallets.forEach((m, i) => Object.assign(m, w.shape.toGlobal(i, 0, 50)));
    for (let i = 0; i < 60; i++) w.step([DISC_IDLE, DISC_IDLE]);
    expect(w.discs[0].vy).toBeGreaterThan(0);
    expect(w.discs[0].y).toBeGreaterThan(-H / 2);
  });

  it.each([...all, { n: 3, id: 'encaixe parcial', seats: cross }])('$n celulares, $id: a partida termina e nenhum disco escapa', ({ seats }) => {
    const times: number[] = [];
    for (const seed of [1, 2, 3]) {
      const w = table(seats, seed);
      const bots = seats.map((_, i) => new DiscBot(i, 'normal', seed * 9 + i));
      let t = 0;
      let still = 0;
      for (; w.winner === null && t < 600; t += 1 / DISCOS.tickRate) {
        w.step(bots.map((b) => b.think(w)));
        for (const d of w.discs) {
          const out = Math.min(...w.shape.rects.map((r) => Math.hypot(Math.max(r.x0 - d.x, 0, d.x - r.x1), Math.max(r.y0 - d.y, 0, d.y - r.y1))));
          if (out > 7) throw new Error(`fora ${out.toFixed(1)} ${JSON.stringify(d)}`);
        }
        const slow = w.pause <= 0 && w.discs.every((d) => !d.held && !d.stopped && Math.hypot(d.vx, d.vy) < 3);
        still = slow ? still + 1 / DISCOS.tickRate : 0;
        expect(still).toBeLessThan(6);
      }
      times.push(Math.round(t));
      expect(w.winner).not.toBeNull();
    }
    if (process.env.VER) console.log(seats.map((s) => `${s.x},${s.y},${s.turn}`).join(' '), times);
  });

  it.each([[2, 80, 0.05], [4, 180, 0.2]])('%i aparelhos ligados, %i ms: mesmo placar em todos', (n, ms, loss) => {
    const rng = makeRng(ms);
    const ids = ['a', 'b', 'c', 'd'].slice(0, n);
    const nodes = ids.map((id, i) => {
      const world = table(presets(n, W, H, G)[0].seats, 4);
      return { id, i, world, net: new NetGame(discRules(world), [...ids], id, 'a'), bot: new DiscBot(i, 'normal', i + 3), goals: [] as string[], due: -i * 0.2 };
    });
    const mail: { at: number; to: number; from: string; m: NetMessage }[] = [];
    let biggest = 0;
    const dt = 1 / 120;
    for (let t = 0; t < 110; t += dt) {
      for (let k = mail.length - 1; k >= 0; k--) if (mail[k].at <= t) {
        const [x] = mail.splice(k, 1);
        nodes[x.to].net.receive(x.from, x.m);
      }
      for (const a of nodes) {
        a.due += dt * a.net.rate;
        while (a.due >= 1 / 60) {
          a.due -= 1 / 60;
          const input = a.bot.think(a.world, 1 / 60);
          const local = { ...input, target: input.target && a.world.shape.toLocal(a.i, input.target) };
          const events: DiscEvent[] = a.net.advance({ [a.i]: local });
          for (const e of events) if (e.type === 'goal') a.goals.push(`${e.by}>${e.on}`);
        }
      }
      if (Math.round(t / dt) % 4 === 0) for (const a of nodes) {
        const text = JSON.stringify(a.net.message());
        biggest = Math.max(biggest, new TextEncoder().encode(text).length);
        for (const o of nodes) if (o !== a && rng() >= loss) mail.push({ at: t + (ms * (0.8 + rng() * 0.6)) / 1000, to: o.i, from: a.id, m: JSON.parse(text) });
      }
    }
    if (process.env.VER) console.log(n, ms, nodes.map((a) => [a.net.tick, a.world.score.join('x'), a.goals.length, a.net.corrections]), biggest);
    expect(biggest).toBeLessThan(3600);
    const [host, ...others] = nodes;
    expect(host.goals.length).toBeGreaterThan(2);
    for (const o of others) {
      const k = Math.min(o.goals.length, host.goals.length);
      expect(host.goals.length - k).toBeLessThanOrEqual(1);
      expect(o.goals.slice(0, k)).toEqual(host.goals.slice(0, k));
    }
  });
});
