import { describe, expect, it } from 'vitest';
import { makeRng } from '../shared/rng';
import { NetGame, type NetMessage } from '../shared/rede';
import { VolleyBot, VolleyWorld } from '../shared/volei';
import { packState, unpackState, volleyRules } from '../shared/volei-rede';

const quick = (seed: number, format: 1 | 2 = 2) => {
  const w = new VolleyWorld(format, [true, true, true, true].slice(0, format * 2), 'normal', seed);
  w.relief = true;
  return w;
};

describe('partida entre aparelhos', () => {
  it('guardar, mandar e carregar dá a mesma continuação', () => {
    const a = quick(5);
    const bots = a.players.map((p) => new VolleyBot(p.id, 'normal', p.id, a));
    for (let i = 0; i < 700; i++) a.step(bots.map((b) => b.think(a)));
    const b = quick(5);
    b.load(unpackState(JSON.parse(JSON.stringify(packState(a.save()))), b.save()));
    const idle = a.players.map(() => ({ held: false, down: false, up: false, tap: false, dx: 0, dy: 0 }));
    for (let i = 0; i < 120; i++) { a.step(idle); b.step(idle); }
    expect(b.score).toEqual(a.score);
    expect(b.ball.x).toBeCloseTo(a.ball.x, 1);
    expect(b.ball.y).toBeCloseTo(a.ball.y, 1);
  });

  // Quatro aparelhos com atraso variável, mensagens perdidas e relógios que não começam juntos.
  it.each([[60, 0], [140, 0.15], [250, 0.3]])('4 aparelhos, %i ms de ida e %f de perda: todos veem o mesmo placar', (ms, loss) => {
    const rng = makeRng(ms);
    const seats = ['a', 'b', 'c', 'd'];
    const nodes = seats.map((id, i) => {
      const world = quick(9);
      return { id, world, net: new NetGame(volleyRules(world), [...seats], id, 'a'), bot: new VolleyBot(i, 'normal', i + 3, world), points: [] as string[], due: -i * 0.15, i };
    });
    const mail: { at: number; to: number; from: string; m: NetMessage }[] = [];
    let biggest = 0;
    const dt = 1 / 120;
    for (let t = 0; t < 150; t += dt) {
      for (let k = mail.length - 1; k >= 0; k--) if (mail[k].at <= t) {
        const [x] = mail.splice(k, 1);
        nodes[x.to].net.receive(x.from, x.m);
      }
      for (const n of nodes) {
        n.due += dt * n.net.rate;
        while (n.due >= 1 / 60) {
          n.due -= 1 / 60;
          for (const e of n.net.advance({ [n.i]: n.bot.think(n.world) })) if (e.type === 'point') n.points.push(`${e.side}${e.reason}`);
        }
      }
      // 30 mensagens por segundo, como a página permite.
      if (Math.round(t / dt) % 4 === 0) for (const n of nodes) {
        const text = JSON.stringify(n.net.message());
        biggest = Math.max(biggest, text.length);
        for (const o of nodes) if (o !== n && rng() >= loss) mail.push({ at: t + (ms * (0.8 + rng() * 0.6)) / 1000, to: o.i, from: n.id, m: JSON.parse(text) });
      }
    }
    if (process.env.VER) console.log(ms, loss, nodes.map((n) => [n.net.tick, n.world.score.join('x'), n.net.corrections, n.points.length, (n.net.latency * 1000).toFixed(0)]), biggest);
    expect(biggest).toBeLessThan(3500);
    const [host, ...others] = nodes;
    expect(host.points.length).toBeGreaterThan(3);
    for (const n of others) {
      expect(Math.abs(n.net.tick - host.net.tick)).toBeLessThan(12);
      const shared = Math.min(n.points.length, host.points.length);
      expect(host.points.length - shared).toBeLessThanOrEqual(1);
      expect(n.points.slice(0, shared)).toEqual(host.points.slice(0, shared));
    }
  });

  it('com 100 ms de atraso ainda dá tempo de defender um ataque', () => {
    const seen: number[] = [];
    for (let seed = 1; seed <= 5; seed++) {
      const nodes = ['a', 'b'].map((id, i) => {
        const world = quick(seed, 1);
        return { id, i, world, net: new NetGame(volleyRules(world), ['a', 'b'], id, 'a'), bot: new VolleyBot(i, 'normal', i + 3, world), due: 0, first: new Map<string, number>() };
      });
      const mail: { at: number; to: number; from: string; m: NetMessage }[] = [];
      for (let k = 0; k < 60 * 120; k++) {
        const t = k / 120;
        while (mail.length && mail[0].at <= t) { const x = mail.shift()!; nodes[x.to].net.receive(x.from, x.m); }
        for (const n of nodes) {
          n.due += n.net.rate / 120;
          while (n.due >= 1 / 60) {
            n.due -= 1 / 60;
            n.net.advance({ [n.i]: n.bot.think(n.world) });
            const w = n.world;
            const p = w.plan;
            if (p?.kind !== 'manchete' || p.player !== n.i || w.phase !== 'jogo' || w.ball.hot < 8.4) continue;
            // Tempo real que sobra quando este aparelho vê pela primeira vez a jogada que valeu.
            const key = `${Math.round(p.made * 20)}:${Math.round(p.x)}`;
            if (!n.first.has(key)) n.first.set(key, w.timeLeft / w.timeScale);
            if (Math.abs(w.timeLeft) < 0.012 && w.timeScale < 1) seen.push(n.first.get(key)!);
          }
        }
        if (k % 4 === 0) for (const n of nodes) mail.push({ at: t + 0.1, to: 1 - n.i, from: n.id, m: JSON.parse(JSON.stringify(n.net.message())) });
      }
    }
    seen.sort((a, b) => a - b);
    expect(seen.length).toBeGreaterThan(8);
    expect(seen[seen.length >> 1]).toBeGreaterThan(0.42);
  }, 20000);
});
