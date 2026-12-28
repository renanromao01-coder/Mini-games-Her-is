import type { NetRules } from './rede';
import { DISCOS, DISC_IDLE, type Disc, type DiscEvent, type DiscInput, type DiscSave, type DiscWorld, type ItemKind, type Mallet } from './discos';
import { clamp } from './geometry';

/** Alvo em oitavos de unidade, a partir do canto do celular de quem joga. */
const Q = 8;
const BASE = 256;

const MALLET = ['x', 'y', 'vx', 'vy', 'energy', 'wall', 'magnet', 'frozen', 'turbo', 'gripCooldown'] as const;
const FLAGS = ['cannon', 'ghost', 'trick', 'out'] as const;
const DISC = ['id', 'x', 'y', 'vx', 'vy', 'spin', 'last', 'ghostBy', 'hidden', 'touch', 'seat'] as const;
const GAME = ['rally', 'pause', 'serveTo', 'targetTimer', 'extraTimer', 'nextId', 'rng'] as const;
const KINDS: ItemKind[] = ['energia', 'turbo', 'disco'];
type Wire = (number | null)[];
const round = (n: number) => Math.round(n * 1e3) / 1e3;
const read = (list: Wire, keys: readonly string[]) => Object.fromEntries(keys.map((k, i) => [k, list[i]]));

function wire(s: DiscSave): Wire[] {
  return [
    [...GAME.map((k) => round(s[k])), s.winner, ...s.score],
    s.target ? [KINDS.indexOf(s.target.kind), round(s.target.x), round(s.target.y), round(s.target.life)] : [],
    ...s.mallets.map((m) => [...MALLET.map((k) => round(m[k])), FLAGS.reduce((n, k, i) => n | (Number(m[k]) << i), 0)]),
    ...s.discs.map((d) => [
      ...DISC.map((k) => round(d[k])), Number(d.fake) | (Number(d.cannon) << 1), d.life === Infinity ? null : round(d.life),
      ...(d.stopped ? [1, d.stopped.by, round(d.stopped.time)] : d.held ? [2, d.held.by, round(d.held.time), round(d.held.x0)] : []),
    ]),
  ];
}

function unwire(w: Wire[], base: DiscSave): DiscSave {
  const [game, target, ...rest] = w;
  const g = GAME.length;
  const count = base.mallets.length;
  return {
    ...(read(game, GAME) as unknown as DiscSave),
    winner: game[g], score: game.slice(g + 1) as number[],
    target: target.length ? { kind: KINDS[target[0]!], x: target[1]!, y: target[2]!, life: target[3]! } : null,
    mallets: rest.slice(0, count).map((l, i) => ({
      ...base.mallets[i], ...(read(l, MALLET) as unknown as Mallet),
      ...Object.fromEntries(FLAGS.map((k, b) => [k, !!(l[MALLET.length]! & (1 << b))])),
    })),
    discs: rest.slice(count).map((l) => {
      const d = read(l, DISC) as unknown as Disc;
      const [bits, life, how, by, time, x0] = l.slice(DISC.length) as number[];
      return {
        ...d, prevX: d.x, prevY: d.y, fake: !!(bits & 1), cannon: !!(bits & 2), life: life ?? Infinity,
        stopped: how === 1 ? { by, time } : null, held: how === 2 ? { by, time, x0 } : null,
      };
    }),
  };
}

const SURE = new Set<DiscEvent['type']>(['goal', 'out', 'end', 'save', 'extra', 'target']);

/** O alvo do comando viaja nas coordenadas de quem joga (`toLocal`); aqui ele volta para a mesa. */
export const discRules = (world: DiscWorld): NetRules<DiscSave, DiscInput, DiscEvent> => {
  const { shape } = world;
  const [w, h] = [shape.width / 2, shape.height / 2];
  return {
    idle: DISC_IDLE,
    // Aqui `target` já é local.
    pack: (i) => {
      const bits = Number(i.grip) | (i.use === null ? 0 : (i.use + 1) << 1) | (i.target ? 8 : 0);
      const t = i.target ?? { x: 0, y: 0 };
      return String.fromCharCode(48 + bits, BASE + Math.round((clamp(t.x, -w, w) + w) * Q), BASE + Math.round((clamp(t.y, -h, h) + h) * Q));
    },
    unpack: (c) => {
      const bits = c.charCodeAt(0) - 48;
      const use = ((bits >> 1) & 3) - 1;
      return {
        grip: !!(bits & 1), use: use === 0 || use === 1 ? use : null,
        target: bits & 8 ? { x: (c.charCodeAt(1) - BASE) / Q - w, y: (c.charCodeAt(2) - BASE) / Q - h } : null,
      };
    },
    hold: (c) => String.fromCharCode(48 + ((c.charCodeAt(0) - 48) & 9)) + c.slice(1),
    save: () => world.save(),
    load: (s) => world.load(s),
    step: (inputs) => {
      const now = inputs.map((i, p) => ({ ...i, target: i.target && shape.toGlobal(p, i.target.x, i.target.y) }));
      const events = [...world.step(now)];
      const n = DISCOS.tickRate / 60;
      for (let k = 1; k < n; k++) events.push(...world.step(now.map((i) => ({ ...i, use: null }))));
      return events;
    },
    wire,
    unwire: (x, base) => unwire(x as Wire[], base),
    valid: (x) => Array.isArray(x) && x.length >= world.mallets.length + 2 && x.every(Array.isArray),
    key: (e) => (SURE.has(e.type) ? null : `${e.type}${'by' in e ? e.by : 'x' in e ? Math.round(e.x / 25) : ''}`),
    spots: () => Object.fromEntries([
      ...world.mallets.map((m, i) => [`m${i}`, { x: m.x, y: m.y, z: 0 }]),
      ...world.discs.map((d) => [`d${d.id}`, { x: d.x, y: d.y, z: 0 }]),
    ]),
    jump: 70,
  };
};
