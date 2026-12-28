import type { NetRules } from './rede';
import { VOLLEY_IDLE, type Athlete, type Ball, type Plan, type Pose, type TouchKind, type VolleyEvent, type VolleyInput, type VolleySave, type VolleyWorld } from './volei';

// ---------- comandos em texto: 3 letras por passo ----------
const Q = 20;
const axis = (v: number) => Math.max(-23, Math.min(23, Math.round(v * Q)));

export function packInput(i: VolleyInput): string {
  const bits = Number(i.held) | (Number(i.down) << 1) | (Number(i.up) << 2) | (Number(i.tap) << 3);
  return String.fromCharCode(48 + bits, 63 + axis(i.dx), 63 + axis(i.dy));
}
export function unpackInput(s: string, at = 0): VolleyInput {
  const bits = s.charCodeAt(at) - 48;
  return {
    held: !!(bits & 1), down: !!(bits & 2), up: !!(bits & 4), tap: !!(bits & 8),
    dx: (s.charCodeAt(at + 1) - 63) / Q, dy: (s.charCodeAt(at + 2) - 63) / Q,
  };
}

// ---------- estado em lista, para caber numa mensagem ----------
const POSES: Pose[] = ['livre', 'manchete', 'levantamento', 'salto', 'ataque', 'bloqueio', 'mergulho', 'saque', 'lancando', 'festa', 'triste'];
const KINDS: TouchKind[] = ['manchete', 'levantamento', 'ataque', 'saque'];
const PHASES = ['saque', 'jogo', 'ponto', 'fim'] as const;
const MODES = ['campo', 'ataque', 'saque'] as const;
const HOPS = ['segura', 'auto'] as const;
const BODY = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'poseT', 'aimX', 'aimY', 'assist', 'react', 'diveX', 'diveY', 'charge'] as const;
const STATS = ['points', 'perfects', 'digs', 'blocks'] as const;
const BALL = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'g', 'hot'] as const;
const PLAN = ['player', 'clock', 'x', 'y', 'z', 'landX', 'landY', 'made'] as const;
const GAME = ['side', 'touches', 'chain', 'server', 'clock', 'rally', 'lastSide', 'lastPlayer', 'lastOff', 'phaseT', 'rng'] as const;
type Wire = (number | null)[];
const round = (n: number) => Math.round(n * 1e4) / 1e4;

export function packState(s: VolleySave): Wire[] {
  return [
    [...GAME.map((k) => round(s[k])), PHASES.indexOf(s.phase), s.winner, Number(s.fromServe), ...s.score, ...s.turn],
    [...BALL.map((k) => round(s.ball[k])), Number(s.ball.power), Number(s.ball.inHand), s.ball.aura],
    s.plan ? [...PLAN.map((k) => round(s.plan![k])), KINDS.indexOf(s.plan.kind), Number(s.plan.out)] : [],
    ...s.players.map((p) => [
      ...BODY.map((k) => round(p[k])), ...STATS.map((k) => p.stats[k]),
      POSES.indexOf(p.pose), Number(p.manual), p.hop ? HOPS.indexOf(p.hop) : null,
      ...(p.press ? [MODES.indexOf(p.press.mode), round(p.press.clock), round(p.press.real)] : [null, null, null]),
      ...(p.request ? [round(p.request.clock), Number(p.request.auto), p.request.swipe && round(p.request.swipe.x), p.request.swipe && round(p.request.swipe.y)] : [null, null, null, null]),
    ]),
  ];
}

/** O que não viaja (id, lado, faixa) vem de `base`, que é da mesma partida. */
export function unpackState(w: Wire[], base: VolleySave): VolleySave {
  const read = (list: Wire, keys: readonly string[]) => Object.fromEntries(keys.map((k, i) => [k, list[i] as number]));
  const [game, ball, plan, ...players] = w;
  const g = GAME.length;
  const at = read(ball, BALL) as unknown as Ball;
  return {
    ...(read(game, GAME) as unknown as VolleySave),
    phase: PHASES[game[g]!], winner: game[g + 1] as 0 | 1 | null, fromServe: !!game[g + 2],
    score: [game[g + 3]!, game[g + 4]!], turn: [game[g + 5]!, game[g + 6]!],
    ball: { ...at, prevX: at.x, prevY: at.y, prevZ: at.z, power: !!ball[BALL.length], inHand: !!ball[BALL.length + 1], aura: ball[BALL.length + 2] ?? 0 },
    plan: plan.length ? { ...(read(plan, PLAN) as unknown as Plan), kind: KINDS[plan[PLAN.length]!], out: !!plan[PLAN.length + 1] } : null,
    players: players.map((l, i) => {
      const b = read(l, BODY) as unknown as Athlete;
      const [points, perfects, digs, blocks, pose, manual, hop, mode, pressAt, real, asked, auto, sx, sy] = l.slice(BODY.length) as number[];
      return {
        ...base.players[i], ...b, prevX: b.x, prevY: b.y, prevZ: b.z,
        stats: { points, perfects, digs, blocks }, pose: POSES[pose], manual: !!manual, hop: hop === null ? null : HOPS[hop],
        press: mode === null ? null : { mode: MODES[mode], clock: pressAt, real },
        request: asked === null ? null : { clock: asked, auto: !!auto, swipe: sx === null ? null : { x: sx, y: sy } },
      };
    }),
  };
}

/** Anunciar um ponto e voltar atrás seria pior que o atraso. */
const SURE = new Set<VolleyEvent['type']>(['ground', 'point', 'serve', 'end', 'net', 'block']);

export const volleyRules = (world: VolleyWorld): NetRules<VolleySave, VolleyInput, VolleyEvent> => ({
  idle: VOLLEY_IDLE,
  pack: packInput,
  unpack: unpackInput,
  hold: (c) => String.fromCharCode(48 + ((c.charCodeAt(0) - 48) & 1)) + c.slice(1),
  save: () => world.save(),
  load: (s) => world.load(s),
  step: (inputs) => world.step(inputs),
  wire: packState,
  unwire: (w, base) => unpackState(w as Wire[], base),
  valid: (w) => Array.isArray(w) && w.length === world.players.length + 3 && w.every(Array.isArray),
  key: (e) => (SURE.has(e.type) ? null : `${e.type}${'player' in e ? e.player : ''}${e.type === 'touch' ? e.kind : ''}`),
  spots: () => Object.fromEntries([['bola', world.ball] as const, ...world.players.map((p) => [`p${p.id}`, p] as const)].map(([id, { x, y, z }]) => [id, { x, y, z }])),
  jump: 3,
});
