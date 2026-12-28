import { describe, expect, it } from 'vitest';
import { TRAITS } from '../shared/atletas';
import { VolleyBot, VolleyWorld } from '../shared/volei';
import { packState, unpackState } from '../shared/volei-rede';

function match(cast: number[], seed: number) {
  const w = new VolleyWorld(cast.length === 2 ? 1 : 2, [], 'dificil', seed, cast);
  const bots = cast.map((_, i) => new VolleyBot(i, 'dificil', seed * 31 + i, w));
  const seen = new Set<number>();
  for (let t = 0; t < 60 * 900 && w.winner === null; t++) {
    w.step(bots.map((b) => b.think(w)));
    seen.add(w.ball.aura);
    if (w.ball.power) expect(w.ball.aura).toBe(3);
  }
  return { w, seen };
}

describe('atletas com habilidades próprias', () => {
  it('no 1 contra 1 nenhum atleta domina os outros', () => {
    const wins = [0, 0, 0, 0];
    const played = [0, 0, 0, 0];
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) if (a !== b) for (let seed = 1; seed <= 24; seed++) {
      const { w } = match([a, b], seed);
      if (w.winner === null) continue;
      wins[w.winner === 0 ? a : b]++;
      played[a]++;
      played[b]++;
    }
    const share = wins.map((n, i) => +(n / played[i]).toFixed(2));
    console.log('vitórias', share, played);
    for (const s of share) { expect(s).toBeGreaterThan(0.36); expect(s).toBeLessThan(0.64); }
  }, 60000);

  it('cada um é o melhor no que promete', () => {
    const top = (f: (t: (typeof TRAITS)[number]) => number) => TRAITS.map(f).reduce((best, v, i, l) => (v > l[best] ? i : best), 0);
    expect([top((t) => t.power), top((t) => t.speed), top((t) => t.timing), top((t) => t.block)]).toEqual([0, 1, 2, 3]);
    expect(top((t) => -t.dive.recover)).toBe(1);
  });

  it('a cor do golpe aparece na partida e viaja entre aparelhos', () => {
    const { w, seen } = match([0, 1, 2, 3], 3);
    expect([...seen].sort()).toEqual(expect.arrayContaining([0, 1, 2]));
    w.ball.aura = 3;
    expect(unpackState(packState(w.save()), w.save()).ball.aura).toBe(3);
  });
});
