import { describe, expect, it } from 'vitest';
import { VOLEI, VOLLEY_IDLE, VolleyBot, VolleyWorld, type VolleyEvent, type VolleyInput } from '../shared/volei';

/** Atacante do lado 1 bate em (0, -1); quem defende está na rede, do lado 0. */
function duel(o: { hold: number; release: number; x?: number; power?: boolean }) {
  const w = new VolleyWorld(1, [true, false], 'normal', 5);
  const [me, foe] = w.players;
  Object.assign(w, { phase: 'jogo', side: 1, touches: 2, chain: o.power ? 2 : 0 });
  Object.assign(me, { x: o.x ?? 0, y: 0.7 });
  Object.assign(foe, { x: 0, y: -1.2 });
  Object.assign(w.ball, { inHand: false, x: 0, y: -0.95, z: 3.2, vx: 0, vy: 0, vz: 3.6, g: VOLEI.gravity });
  (w as unknown as { makePlan(): void }).makePlan();
  const events: VolleyEvent[] = [];
  let [down, up, foeDown, foeUp] = [false, false, false, false];
  for (let i = 0; i < 200 && !events.some((e) => e.type === 'block' || e.type === 'ground'); i++) {
    const left = w.timeLeft;
    const mine: VolleyInput = { ...VOLLEY_IDLE, held: down && !up };
    if (!down && left <= o.release + o.hold) { mine.down = mine.held = down = true; }
    else if (down && !up && left <= o.release) { mine.up = up = true; mine.held = false; }
    const his: VolleyInput = { ...VOLLEY_IDLE, held: foeDown && !foeUp };
    if (!foeDown && left <= VOLEI.jumpLead) { his.down = his.held = foeDown = true; }
    else if (foeDown && !foeUp && left <= 0.01) { his.up = foeUp = true; his.held = false; }
    if (me.z === 0) [me.x, me.y, me.vx, me.vy] = [o.x ?? 0, 0.7, 0, 0];
    events.push(...w.step([mine, his]));
  }
  return events.find((e) => e.type === 'block');
}

describe('carregar e bloquear', () => {
  it('na frente, na hora e carregado vira paredão, que para até o ataque roxo', () => {
    expect(duel({ hold: 0.7, release: 0.25 })).toMatchObject({ super: true, clean: true });
    expect(duel({ hold: 0.7, release: 0.25, power: true })).toMatchObject({ super: true });
  });
  it('sem carga ainda bloqueia limpo, mas o roxo passa', () => {
    expect(duel({ hold: 0.22, release: 0.25 })).toMatchObject({ super: false, clean: true });
    expect(duel({ hold: 0.22, release: 0.25, power: true })).toBeUndefined();
  });
  it('quem aposta no lado errado deixa passar', () => {
    expect(duel({ hold: 0.7, release: 0.25, x: 0.62 })).toBeUndefined();
  });
  it('fora de hora e sem carga só resvala; cedo demais nem isso', () => {
    expect(duel({ hold: 0.22, release: 0.03 })).toMatchObject({ clean: false });
    expect(duel({ hold: 0.3, release: 0.72 })).toBeUndefined();
  });

  it('segurar antes deixa o ataque mais rápido', () => {
    const speed = (early: number) => {
      const w = new VolleyWorld(1, [true, false], 'normal', 5);
      Object.assign(w, { phase: 'jogo', side: 0, touches: 2 });
      Object.assign(w.players[0], { x: 0, y: 1.2 });
      Object.assign(w.ball, { inHand: false, x: 0, y: 0.95, z: 3.2, vz: 5, g: VOLEI.gravity });
      (w as unknown as { makePlan(): void }).makePlan();
      for (let i = 0, down = false; i < 300; i++) {
        const go: boolean = !down && w.timeLeft <= early;
        const up = down && w.timeLeft <= 0.01;
        down ||= go;
        if (w.step([{ ...VOLLEY_IDLE, held: down, down: go, up }, VOLLEY_IDLE]).some((e) => e.type === 'spike')) return w.ball.hot;
      }
      return 0;
    };
    expect(speed(1.1)).toBeGreaterThan(speed(0.36) * 1.07);
    expect(speed(0.36)).toBeGreaterThan(14);
  });

  it('entre computadores o bloqueio existe e não domina', () => {
    let [points, blocks, clean, supers, spikes] = [0, 0, 0, 0, 0];
    for (let seed = 1; seed <= 12; seed++) {
      const w = new VolleyWorld(2, [], 'dificil', seed, [0, 1, 2, 3]);
      const bots = w.players.map((p) => new VolleyBot(p.id, 'dificil', seed * 9 + p.id, w));
      for (let i = 0; i < 60 * 600 && w.winner === null; i++) for (const e of w.step(bots.map((b) => b.think(w)))) {
        if (e.type === 'point') points++;
        if (e.type === 'spike') spikes++;
        if (e.type === 'block') { blocks++; clean += Number(e.clean); supers += Number(e.super); }
      }
    }
    if (process.env.VER) console.log({ points, spikes, blocks, clean, supers });
    expect(blocks / spikes).toBeGreaterThan(0.08);
    expect(clean / spikes).toBeLessThan(0.35);
    expect(supers).toBeGreaterThan(0);
  });
});
