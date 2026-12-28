import { clamp } from './geometry';
import type { NetRules } from './rede';
import { REBATE, REBATE_IDLE, type RBall, type RebateEvent, type RebateInput, type RebateSave, type RebateWorld } from './rebate';

const BASE = 256;
const TURN = 128;
const FORCE = 8;
const round = (n: number) => Math.round(n * 1e3) / 1e3;
const pack = (o: object) => Object.values(o).map(round);
const unpack = <T extends object>(keys: string[], list: number[]) => Object.fromEntries(keys.map((k, i) => [k, list[i]])) as T;
const BALL: (keyof RBall)[] = ['id', 'x', 'y', 'vx', 'vy', 'r', 'mult', 'kind', 'by', 'left', 't', 'seat', 'seatT', 'bounces', 'fake', 'fuse', 'ice', 'sky', 'skySeat', 'skyX', 'curve'];
const SURE = new Set<RebateEvent['type']>(['point', 'out', 'end', 'shield', 'ready']);

export const rebateRules = (world: RebateWorld): NetRules<RebateSave, RebateInput, RebateEvent> => ({
  idle: REBATE_IDLE,
  // Letra 1: botões e se há dedo. Letra 2: onde ir. Letra 3: mira.
  pack: (i) => {
    const bits = [i.jump, i.swing, i.dive, i.power, i.to !== null, !!i.aim].reduce((n, b, k) => n | (Number(b) << k), 0);
    const turn = Math.round((((i.aim?.angle ?? 0) / (Math.PI * 2)) % 1 + 1) * TURN) % TURN;
    return String.fromCharCode(48 + bits, BASE + Math.round((clamp(i.to ?? 0, -50, 50) + 50) * 8), BASE + turn * FORCE + Math.round(clamp(i.aim?.force ?? 0, 0, 1) * (FORCE - 1)));
  },
  unpack: (c) => {
    const bits = c.charCodeAt(0) - 48;
    const aim = c.charCodeAt(2) - BASE;
    return {
      jump: !!(bits & 1), swing: !!(bits & 2), dive: !!(bits & 4), power: !!(bits & 8),
      to: bits & 16 ? (c.charCodeAt(1) - BASE) / 8 - 50 : null,
      aim: bits & 32 ? { angle: (Math.floor(aim / FORCE) / TURN) * Math.PI * 2, force: (aim % FORCE) / (FORCE - 1) } : null,
    };
  },
  hold: (c) => String.fromCharCode(48 + ((c.charCodeAt(0) - 48) & 48)) + c.slice(1),
  save: () => world.save(),
  load: (s) => world.load(s),
  step: (inputs) => world.step(inputs),
  wire: (s) => [pack(s.game), ...s.fighters.map(pack), ...s.balls.map((b) => BALL.map((k) => round(b[k])))],
  unwire: (w, base) => {
    const [game, ...rest] = w as number[][];
    const n = base.fighters.length;
    return {
      game: unpack(Object.keys(base.game), game),
      fighters: rest.slice(0, n).map((l) => unpack(Object.keys(base.fighters[0]), l)),
      balls: rest.slice(n).map((l) => unpack(BALL, l)),
    };
  },
  valid: (w) => Array.isArray(w) && w.length > world.fighters.length && w.every((l) => Array.isArray(l) && l.every(Number.isFinite)),
  key: (e) => (SURE.has(e.type) ? null : `${e.type}${'by' in e ? e.by : 'x' in e ? Math.round(e.x / 25) : ''}`),
  spots: () => Object.fromEntries([
    ...world.fighters.map((f, i) => [`f${i}`, { x: f.x, y: f.h, z: 0 }]),
    ...world.balls.filter((b) => b.sky <= 0).map((b) => [`b${b.id}`, { x: b.x, y: b.y, z: 0 }]),
  ]),
  jump: REBATE.width * 0.8,
});
