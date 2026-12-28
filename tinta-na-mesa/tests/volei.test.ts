import { describe, expect, it } from 'vitest';
import { VOLEI, VOLLEY_IDLE, VolleyBot, VolleyWorld, type Format, type VolleyEvent, type VolleyInput, type VolleyLevel } from '../shared/volei';

const DT = 1 / VOLEI.tickRate;
type Act = (w: VolleyWorld) => Partial<VolleyInput>;

/** Avança com o jogador 0 no controle de `act`; os outros ficam parados. */
function play(w: VolleyWorld, act: Act, until: (w: VolleyWorld, e: VolleyEvent[]) => boolean, max = 12): VolleyEvent[] {
  const all: VolleyEvent[] = [];
  for (let t = 0; t < max; t += DT) {
    const e = w.step([{ ...VOLLEY_IDLE, ...act(w) }]);
    all.push(...e);
    if (until(w, all)) return all;
  }
  throw new Error('não chegou ao fim esperado');
}
const make = (level: VolleyLevel = 'normal', format: Format = 1) => {
  for (let seed = 1; ; seed++) {
    const w = new VolleyWorld(format, [true], level, seed);
    if (w.side === 0) return w;
  }
};
/** Aperta no instante `down` e solta em `up` (tempo que falta para o toque ideal), mirando. */
function press(down: number, up: number, dx = 0, dy = 0): Act {
  let on = false;
  let done = false;
  return (w) => {
    if (!on && !done && w.timeLeft <= down) { on = true; return { down: true, held: true }; }
    if (on && w.timeLeft <= up) { on = false; done = true; return { up: true, dx, dy }; }
    return on ? { held: true, dx, dy } : {};
  };
}
const serveThen = (w: VolleyWorld) => {
  let started = false;
  return play(w, (v) => {
    if (!started && v.clock > 0.5) { started = true; return { down: true, held: true }; }
    return started && v.timeLeft <= 0 && v.phase === 'saque' ? { up: true, dx: 0.4, dy: 0 } : { held: started };
  }, (_, e) => e.some((x) => x.type === 'touch'));
};
/** Bola solta para o lado 0 receber, como se o rival tivesse mandado. */
const feed = (w: VolleyWorld, x = 0, y = 4.7) => {
  serveThen(w);
  Object.assign(w.ball, { x: 0, y: -3, z: 1.5 });
  const v = w as unknown as { side: number; touches: number; chain: number; lob(x: number, y: number, z: number, a: number): void; makePlan(): void };
  v.side = 0;
  v.touches = v.chain = 0;
  v.lob(x, y, 0, 4.5);
  v.makePlan();
};
const touches = (e: VolleyEvent[]) => e.flatMap((x) => (x.type === 'touch' ? [`${x.kind} ${x.grade}`] : []));

describe('vôlei', () => {
  it('soltar o saque no ponto certo é perfeito e a bola passa a rede dentro da quadra', () => {
    const w = make();
    expect(touches(serveThen(w))).toEqual(['saque perfeito']);
    expect(w.side).toBe(1);
    expect(w.plan!.out).toBe(false);
    const e = play(w, () => ({}), (_, all) => all.some((x) => x.type === 'point'));
    expect(e.some((x) => x.type === 'net')).toBe(false);
    expect(w.score).toEqual([1, 0]);
  });

  it('três toques perfeitos seguidos viram ataque forte', () => {
    const w = make();
    feed(w);
    const act: Act = (() => {
      const steps = [press(0, -0.001), press(0, -0.001), press(VOLEI.jumpLead, 0, 0.7, -0.6)];
      let made = -1;
      let i = -1;
      return (v) => {
        if (v.plan && v.plan.made !== made && v.side === 0) { made = v.plan.made; i++; }
        return steps[i]?.(v) ?? {};
      };
    })();
    const e = play(w, act, (_, all) => all.some((x) => x.type === 'spike'));
    expect(touches(e)).toEqual(['manchete perfeito', 'levantamento perfeito', 'ataque perfeito']);
    expect(e).toContainEqual(expect.objectContaining({ type: 'spike', power: true }));
    // Mirou à direita e fundo.
    expect(w.plan!.landX).toBeGreaterThan(1);
    expect(w.plan!.landY).toBeLessThan(-6);
  });

  it('toque rápido no ataque funciona sozinho, mas não chega a perfeito', () => {
    const w = make();
    feed(w);
    let made = -1;
    const e = play(w, (v) => {
      const lead = v.plan?.kind === 'ataque' ? VOLEI.jumpLead : 0;
      if (v.side === 0 && v.plan && v.plan.made !== made && v.timeLeft <= lead) { made = v.plan.made; return { tap: true }; }
      return {};
    }, (_, all) => all.some((x) => x.type === 'spike'));
    expect(touches(e).at(-1)).toBe('ataque bom');
  });

  it('toque cedo demais é ignorado; um pouco cedo sai fraco', () => {
    const w = make();
    feed(w);
    let n = 0;
    const e = play(w, (v) => {
      if (n === 0 && v.timeLeft < 0.9) { n++; return { tap: true }; }
      if (n === 1 && v.timeLeft < 0.4) { n++; return { tap: true }; }
      return {};
    }, (_, all) => all.some((x) => x.type === 'touch'));
    expect(touches(e)).toEqual(['manchete fraco']);
  });

  it('soltar o dedo na hora certa também recebe', () => {
    const w = make();
    feed(w, 1.5, 4.5);
    let on = false;
    const e = play(w, (v) => {
      if (!on) { on = true; return { down: true, held: true, dx: 0.8, dy: 0 }; }
      return v.timeLeft <= 0 ? { up: true, dx: 0.8 } : { held: true, dx: Math.abs(v.plan!.x - v.players[0].x) > 0.2 ? 0.8 : 0 };
    }, (_, all) => all.some((x) => x.type === 'touch'));
    expect(touches(e)).toEqual(['manchete perfeito']);
  });

  it('o mergulho alcança uma bola fora do alcance', () => {
    const run = (dive: boolean) => {
      const w = make('dificil');
      feed(w);
      Object.assign(w.players[0], { x: -1.2, y: 4.7, assist: 0 });
      let done = false;
      try {
        return touches(play(w, (v) => {
          if (done || v.timeLeft > 0.25) return {};
          done = true;
          return dive ? { down: true, up: true, dx: 1, dy: 0 } : { tap: true };
        }, (_, all) => all.some((x) => x.type === 'touch' || x.type === 'point')));
      } catch { return []; }
    };
    expect(run(true)).toEqual(['manchete bom']);
    expect(run(false)).toEqual([]);
  });

  it('no fácil, quem está no lugar recebe mesmo sem tocar', () => {
    const w = make('facil');
    feed(w);
    expect(touches(play(w, () => ({}), (_, all) => all.some((x) => x.type === 'touch')))).toEqual(['manchete fraco']);
  });

  it('o bloqueio devolve um ataque comum e não segura o forte', () => {
    const run = (power: boolean) => {
      const w = make();
      serveThen(w);
      const v = w as unknown as { side: number; drive(x: number, y: number, s: number, c: number): void; makePlan(): void };
      v.side = 0;
      Object.assign(w.players[0], { x: 0, y: 0.6, pose: 'bloqueio', z: 0.7, vz: 0.5 });
      Object.assign(w.ball, { x: 0, y: -0.9, z: 2.9, power });
      v.drive(0, 5, 15, 0.16);
      v.makePlan();
      return play(w, () => ({}), (_, all) => all.some((x) => x.type === 'block' || x.type === 'point')).some((x) => x.type === 'block');
    };
    expect(run(false)).toBe(true);
    expect(run(true)).toBe(false);
  });

  it('em dupla, a bola vai de um celular para o outro e ninguém toca duas vezes seguidas', () => {
    let n = 0;
    for (const seed of [5, 6, 7]) {
      const w = new VolleyWorld(2, [], 'normal', seed);
      const bots = w.players.map((p) => new VolleyBot(p.id, 'normal', p.id, w));
      let last = -1;
      for (let i = 0; i < 60 * 120; i++) {
        for (const e of w.step(bots.map((b) => b.think(w)))) {
          if (e.type === 'touch' && e.kind !== 'saque') { expect(e.player).not.toBe(last); last = e.player; n++; }
          if (e.type === 'point' || e.type === 'block') last = -1;
        }
        for (const p of w.players) expect(Math.abs(p.x - w.laneCenter(p))).toBeLessThan(VOLEI.width[2] / 4 + 0.71);
      }
    }
    expect(n).toBeGreaterThan(40);
  });

  it('partidas entre computadores terminam e o nível mais alto ganha', () => {
    for (const format of [1, 2] as const) {
      let wins = 0;
      for (let seed = 0; seed < 8; seed++) {
        const w = new VolleyWorld(format, [], 'normal', seed);
        const bots = w.players.map((p) => new VolleyBot(p.id, p.side ? 'facil' : 'dificil', seed * 9 + p.id, w));
        let t = 0;
        for (; w.phase !== 'fim' && t < 900; t += DT) w.step(bots.map((b) => b.think(w)));
        expect(w.winner).not.toBeNull();
        wins += w.winner === 0 ? 1 : 0;
      }
      expect(wins).toBeGreaterThanOrEqual(7);
    }
  });
});
