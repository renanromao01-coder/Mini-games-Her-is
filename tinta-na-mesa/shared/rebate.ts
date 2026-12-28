import { clamp } from './geometry';
import { DiscTableShape, facing, type Seat, type Wall } from './mesa-discos';
import { makeRng } from './rng';

/**
 * "Não Deixa Cair!": cada celular é uma quadra vista de lado, com chão embaixo (do lado de quem joga).
 * A bola atravessa de uma quadra para a outra, tabela em tudo e acelera a cada rebatida.
 * Medidas em unidades da mesa; tempo em segundos.
 */
export const REBATE = {
  width: 100,
  gap: 5,
  /** Altura da quadra: um celular inteiro, tela dividida por 2 ou por 3, duas pessoas no mesmo celular. */
  own: 150, shared: 170, three: 205, face: 90,
  body: { radius: 7, height: 34 },
  move: 150, jump: 205, gravity: 460,
  swing: { live: 0.13, cooldown: 0.2, reach: 26, lead: 0.036, center: 19, perfect: 0.085, late: 0.05 },
  dive: { speed: 250, time: 0.26, down: 0.42, reach: 21 },
  ball: { radius: 7, start: 125, max: 470, step: 0.06, perfectStep: 0.1, bend: 2.4, serveGravity: 120 },
  energy: { hit: 0.2, perfect: 0.34, dive: 0.34 },
  slow: { time: 2.4, ball: 0.35, body: 0.45 },
  magnet: 6, fuse: 4.2, sky: 1.15,
  pause: 1.7,
  /** Bola parada na mesma quadra por mais que isto leva um empurrão para fora. */
  stall: 4.5, empty: 0.7,
  /** Tempo sem ninguém bater até a bola ir direto para a quadra viva mais próxima. */
  lone: 6.5,
  /** Saque em que ninguém bate vai para outra quadra. */
  idle: 6,
} as const;
const R = REBATE;

export type RebateMode = 'chao' | 'queimada';
export type Grade = 'perfeito' | 'bom' | 'fraco' | 'peixinho';
export type Level = 'facil' | 'normal' | 'dificil';
export type PowerId = 'fantasma' | 'parabolica' | 'lento' | 'fogo' | 'gelo' | 'curva' | 'gigante' | 'relampago' | 'clone' | 'ima' | 'portal' | 'escudo' | 'bomba';

export const POWERS: Record<PowerId, { name: string; text: string; now?: true }> = {
  fantasma: { name: 'Fantasma', text: 'a bola some no caminho. Só a sombra entrega.' },
  parabolica: { name: 'Parabólica', text: 'a bola sai por cima e despenca na quadra do outro.' },
  lento: { name: 'Câmera lenta', text: 'tudo desacelera, menos você.', now: true },
  fogo: { name: 'Fogo', text: 'golpe muito rápido. Quem não acertar em cheio devolve fraco.' },
  gelo: { name: 'Gelo', text: 'a bola congela no ar e depois despenca.' },
  curva: { name: 'Curva', text: 'a bola sai para um lado e volta para o outro.' },
  gigante: { name: 'Gigante', text: 'bola enorme e pesada, que empurra quem defende.' },
  relampago: { name: 'Relâmpago', text: 'bolinha minúscula e veloz.' },
  clone: { name: 'Clones', text: 'duas bolas falsas vão junto. Só a verdadeira tem sombra.' },
  ima: { name: 'Ímã', text: 'a bola freia e vem até você por alguns segundos.', now: true },
  portal: { name: 'Portal', text: 'ao entrar na outra quadra, a bola troca de lugar.' },
  escudo: { name: 'Escudo', text: 'salva você uma vez.', now: true },
  bomba: { name: 'Bomba', text: 'a bola ganha um pavio. Perde quem estiver com ela no fim.' },
};
export const POWER_IDS = Object.keys(POWERS) as PowerId[];

/** `to`: onde ir, na própria quadra. `aim`: ângulo (0 direita, π/2 para cima) e força de 0 a 1. */
export interface RebateInput { to: number | null; jump: boolean; swing: boolean; dive: boolean; power: boolean; aim: { angle: number; force: number } | null }
export const REBATE_IDLE: RebateInput = { to: null, jump: false, swing: false, dive: false, power: false, aim: null };

/** Só números, para guardar, mandar e carregar sem traduzir campo a campo. `h` é a altura do pé. */
export interface Fighter {
  x: number; h: number; vx: number; vh: number; face: number;
  swing: number; cool: number; dive: number; down: number; wish: number;
  energy: number; armed: number; shield: number; magnet: number; safe: number; lives: number;
  /** Última ação, para o desenho: 0 nada, 1 golpe, 2 peixinho, 3 levou. */
  act: number; actT: number;
  aiming: number; angle: number; force: number;
}
export interface RBall {
  id: number; x: number; y: number; vx: number; vy: number; r: number; mult: number;
  /** Poder em POWER_IDS, ou -1. */
  kind: number;
  by: number;
  /** Já saiu da quadra de quem bateu. */
  left: number;
  t: number; seat: number; seatT: number; bounces: number;
  fake: number; fuse: number; ice: number; sky: number; skySeat: number; skyX: number; curve: number;
}
interface Game { pace: number; rally: number; pause: number; serveTo: number; lost: number; slow: number; slowBy: number; winner: number; nextId: number; rng: number }
export interface RebateSave { game: Game; fighters: Fighter[]; balls: RBall[] }

export type RebateEvent =
  | { type: 'hit'; by: number; grade: Grade; x: number; y: number; power: PowerId | null; speed: number; air: boolean }
  | { type: 'swing' | 'jump' | 'dive' | 'land'; by: number }
  | { type: 'wall' | 'floor'; x: number; y: number; speed: number }
  | { type: 'point'; on: number; by: number; reason: 'chao' | 'corpo' | 'bomba'; x: number; y: number; last: boolean }
  | { type: 'out'; player: number }
  | { type: 'end'; winner: number }
  | { type: 'serve'; to: number }
  | { type: 'ability'; by: number; power: PowerId }
  | { type: 'ready'; by: number }
  | { type: 'shield'; by: number; x: number; y: number }
  | { type: 'portal' | 'ice' | 'drop'; x: number; y: number };

const kindOf = (p: PowerId) => POWER_IDS.indexOf(p);
const K = Object.fromEntries(POWER_IDS.map((p, i) => [p, i])) as Record<PowerId, number>;

/** Mesa para `count` jogadores num celular só. */
export function solo(count: number, people = false): { seats: Seat[]; height: number } {
  if (people) return { seats: facing(2, R.width, R.face, R.gap), height: R.face };
  if (count === 4) return { seats: facing(4, R.width, R.own, R.gap), height: R.own };
  return { seats: Array.from({ length: count }, (_, i) => ({ x: i * (R.width + R.gap), y: 0, turn: 0 })), height: count === 3 ? R.three : R.shared };
}

export class RebateWorld {
  readonly shape: DiscTableShape;
  fighters: Fighter[];
  balls: RBall[] = [];
  game: Game;
  private events: RebateEvent[] = [];
  private readonly rng = makeRng(0);
  /** Paredes da mesa mais o chão de cada quadra (nos discos essa borda é o gol, aberta). */
  private readonly walls: Wall[];

  constructor(readonly powers: readonly PowerId[], seed: number, readonly mode: RebateMode, seats: readonly Seat[], readonly height: number, readonly startLives = 3, readonly withPowers = true) {
    this.shape = new DiscTableShape(seats, R.width, height, R.gap);
    this.walls = [...this.shape.walls, ...seats.map((_, seat) => {
      const from = this.shape.toGlobal(seat, -R.width / 2, height / 2);
      const along = this.shape.dirToGlobal(seat, 1, 0);
      const up = this.shape.dirToGlobal(seat, 0, -1);
      return { x: from.x, y: from.y, tx: along.x, ty: along.y, nx: up.x, ny: up.y, length: R.width, seat, cap: false };
    })];
    this.rng.state = seed >>> 0;
    this.fighters = powers.map((_, i) => ({
      x: 0, h: 0, vx: 0, vh: 0, face: i % 2 ? -1 : 1, swing: 0, cool: 0, dive: 0, down: 0, wish: 0,
      energy: 0, armed: 0, shield: 0, magnet: 0, safe: 0, lives: startLives, act: 0, actT: 9, aiming: 0, angle: Math.PI / 2, force: 0.6,
    }));
    this.game = { pace: R.ball.start, rally: 0, pause: 1.2, serveTo: Math.floor(this.rng() * powers.length), lost: 0, slow: 0, slowBy: -1, winner: -1, nextId: 1, rng: 0 };
  }

  get real(): RBall | undefined { return this.balls.find((b) => !b.fake); }
  get alive(): number[] { return this.fighters.flatMap((f, i) => (f.lives > 0 ? [i] : [])); }
  /** Bola aquecendo, de 0 (começo) a 1 (velocidade máxima). */
  get heat() { return clamp((this.game.pace - R.ball.start) / (R.ball.max - R.ball.start), 0, 1); }

  save(): RebateSave {
    return { game: { ...this.game, rng: this.rng.state }, fighters: this.fighters.map((f) => ({ ...f })), balls: this.balls.map((b) => ({ ...b })) };
  }
  load(s: RebateSave) {
    this.game = { ...s.game };
    this.rng.state = s.game.rng;
    this.fighters = s.fighters.map((f) => ({ ...f }));
    this.balls = s.balls.map((b) => ({ ...b }));
  }

  /** Ponto na quadra: x a partir do meio, h a partir do chão. */
  spot(seat: number, x: number, h: number) { return this.shape.toGlobal(seat, x, this.height / 2 - h); }
  local(seat: number, p: { x: number; y: number }) {
    const l = this.shape.toLocal(seat, p);
    return { x: l.x, h: this.height / 2 - l.y };
  }

  step(inputs: readonly RebateInput[], dt = 1 / 60): RebateEvent[] {
    this.events = [];
    const g = this.game;
    if (g.winner >= 0) { this.fighters.forEach((f) => this.settle(f, dt)); return this.events; }
    g.slow = Math.max(0, g.slow - dt);
    this.fighters.forEach((f, p) => {
      const pace = g.slow > 0 && g.slowBy !== p ? R.slow.body : 1;
      if (f.lives > 0) this.act(p, f, inputs[p] ?? REBATE_IDLE, dt * pace);
    });
    if (g.pause > 0) {
      g.pause -= dt;
      if (g.pause <= 0) this.serve();
      return this.events;
    }
    const time = dt * (g.slow > 0 ? R.slow.ball : 1);
    const n = 3;
    for (let i = 0; i < n && g.pause <= 0; i++) {
      for (const b of [...this.balls]) {
        if (!this.balls.includes(b)) continue;
        this.fly(b, time / n);
        if (g.pause > 0) break;
        this.touch(b);
        if (g.pause > 0) break;
      }
    }
    return this.events;
  }

  private settle(f: Fighter, dt: number) {
    f.actT += dt;
    f.vh -= R.gravity * dt;
    f.h = Math.max(0, f.h + f.vh * dt);
    if (f.h === 0) f.vh = 0;
  }

  private act(p: number, f: Fighter, i: RebateInput, dt: number) {
    const edge = R.width / 2 - R.body.radius;
    for (const k of ['swing', 'cool', 'down', 'wish', 'magnet', 'safe'] as const) f[k] = Math.max(0, f[k] - dt);
    f.actT += dt;
    f.aiming = i.aim ? 1 : 0;
    if (i.aim) { f.angle = i.aim.angle; f.force = i.aim.force; }
    if (i.jump) f.wish = 0.12;
    if (f.dive > 0) {
      f.dive -= dt;
      f.x = clamp(f.x + f.face * R.dive.speed * dt, -edge, edge);
      f.vx = f.face * R.dive.speed;
      if (f.dive <= 0) { f.dive = 0; f.down = R.dive.down; }
    } else if (f.down > 0) f.vx = 0;
    else {
      const want = i.to === null ? 0 : clamp((i.to - f.x) / dt, -R.move, R.move);
      f.vx += (want - f.vx) * Math.min(1, dt * 28);
      if (i.to !== null && Math.abs(i.to - f.x) < Math.abs(f.vx * dt)) { f.x = i.to; f.vx = 0; } else f.x += f.vx * dt;
      f.x = clamp(f.x, -edge, edge);
      if (i.aim && Math.abs(Math.cos(i.aim.angle)) > 0.25) f.face = Math.sign(Math.cos(i.aim.angle));
      else if (Math.abs(f.vx) > 25) f.face = Math.sign(f.vx);
      if (f.wish > 0 && f.h === 0) { f.vh = R.jump; f.h = 0.01; f.wish = 0; this.events.push({ type: 'jump', by: p }); }
      if (i.dive && f.h < 12) {
        const b = this.real;
        const at = b && this.shape.at(b) === p ? this.local(p, b).x : null;
        // Vai para onde está a bola; sem bola na quadra, para onde estava indo.
        if (at !== null && Math.abs(at - f.x) > 6) f.face = Math.sign(at - f.x);
        Object.assign(f, { dive: R.dive.time, swing: 0, act: 2, actT: 0 });
        this.events.push({ type: 'dive', by: p });
      } else if (i.swing && f.cool === 0) {
        f.swing = R.swing.live;
        f.cool = R.swing.live + R.swing.cooldown;
        f.act = 1;
        f.actT = 0;
        this.events.push({ type: 'swing', by: p });
      }
    }
    if (f.h > 0) {
      f.vh -= R.gravity * dt;
      f.h += f.vh * dt;
      if (f.h <= 0) { f.h = f.vh = 0; this.events.push({ type: 'land', by: p }); }
    }
    if (i.power && this.withPowers && f.energy >= 1) {
      const id = this.powers[p];
      if (!POWERS[id].now) f.armed = f.armed ? 0 : 1;
      else {
        f.energy = 0;
        if (id === 'lento') { this.game.slow = R.slow.time; this.game.slowBy = p; }
        if (id === 'ima') f.magnet = R.magnet;
        if (id === 'escudo') f.shield = 1;
        this.events.push({ type: 'ability', by: p, power: id });
      }
    }
  }

  private serve() {
    const g = this.game;
    const seat = g.serveTo;
    const at = this.spot(seat, (this.rng() - 0.5) * 44, this.height - 12);
    this.balls = [this.make(at.x, at.y, seat)];
    this.events.push({ type: 'serve', to: seat });
  }

  private make(x: number, y: number, seat: number): RBall {
    return { id: this.game.nextId++, x, y, vx: 0, vy: 0, r: R.ball.radius, mult: 1, kind: -1, by: -1, left: 0, t: 0, seat, seatT: 0, bounces: 0, fake: 0, fuse: -1, ice: 0, sky: 0, skySeat: -1, skyX: 0, curve: 0 };
  }

  // ---------- bola ----------
  /** Velocidade que a bola quer ter agora. */
  private want(b: RBall) {
    const f = this.fighters[b.seat];
    return this.game.pace * b.mult * (f?.magnet > 0 && b.by !== b.seat ? 0.5 : 1);
  }

  /** Um pedacinho de voo. Sem `quiet`, chão, poderes e tabelas valem. */
  private fly(b: RBall, dt: number, quiet = false) {
    b.t += dt;
    if (b.fuse > 0 && !quiet && (b.fuse -= dt) <= 0) {
      const on = b.sky > 0 ? b.skySeat : b.seat;
      if (this.fighters[on].lives > 0) return this.lose(on, b, 'bomba');
      this.game.serveTo = this.alive[0];
      this.game.pause = 1;
      this.balls = [];
      return;
    }
    if (b.sky > 0) {
      if ((b.sky -= dt) > 0) return;
      const at = this.spot(b.skySeat, b.skyX, this.height - b.r - 2);
      const down = this.shape.dirToGlobal(b.skySeat, 0, 1);
      const v = this.game.pace * 1.15;
      Object.assign(b, { sky: 0, x: at.x, y: at.y, vx: down.x * v, vy: down.y * v, seat: b.skySeat, seatT: 0, left: 1 });
      if (!quiet) this.events.push({ type: 'drop', x: at.x, y: at.y });
      return;
    }
    if (b.ice > 0) {
      if ((b.ice -= dt) > 0) return;
      const down = this.shape.dirToGlobal(b.seat, 0, 1);
      const v = this.want(b) * 1.2;
      Object.assign(b, { ice: 0, kind: -1, vx: down.x * v, vy: down.y * v });
    }
    const down = this.shape.dirToGlobal(b.seat, 0, 1);
    if (b.by < 0) {
      // Saque: cai devagar e quica até alguém bater.
      b.vx += down.x * R.ball.serveGravity * dt;
      b.vy += down.y * R.ball.serveGravity * dt;
    } else {
      const want = this.want(b);
      // A curva do voo tem sempre o mesmo desenho; só fica mais rápida.
      const pull = (want * want) / (R.ball.bend * this.height);
      b.vx += down.x * pull * dt;
      b.vy += down.y * pull * dt;
      if (b.curve) {
        const a = b.curve * dt * (want / R.ball.start) * 1.5;
        [b.vx, b.vy] = [b.vx * Math.cos(a) - b.vy * Math.sin(a), b.vx * Math.sin(a) + b.vy * Math.cos(a)];
        if (b.t > 1.3 * (R.ball.start / want)) b.curve = 0;
      }
      const f = this.fighters[b.seat];
      if (f.magnet > 0 && b.by !== b.seat) {
        const to = this.spot(b.seat, f.x, f.h + 26);
        const d = Math.hypot(to.x - b.x, to.y - b.y) || 1;
        const k = 7 * dt;
        b.vx += ((to.x - b.x) / d * want - b.vx) * k;
        b.vy += ((to.y - b.y) / d * want - b.vy) * k;
      }
      const v = Math.hypot(b.vx, b.vy) || 1;
      b.vx *= want / v;
      b.vy *= want / v;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const seat = this.shape.at(b);
    b.seatT += dt;
    if (seat >= 0 && seat !== b.seat) {
      b.seat = seat;
      b.seatT = 0;
      if (seat !== b.by) b.left = 1;
      if (b.kind === K.portal && !quiet) this.portal(b);
    }
    if (b.kind === K.gelo && b.left && b.seatT > 0.1 && b.seat !== b.by && !quiet && this.fighters[b.seat].lives > 0) {
      b.ice = 0.65;
      this.events.push({ type: 'ice', x: b.x, y: b.y });
      return;
    }
    for (const w of this.walls) if (this.bounce(b, w, quiet)) return;
    if (!quiet && b.by >= 0 && b.t > R.lone) this.rescue(b);
    if (!quiet && b.by >= 0 && b.seatT > (this.fighters[b.seat].lives > 0 ? R.stall : R.empty)) this.nudge(b);
    if (!quiet && b.by < 0 && b.t > R.idle) {
      const { alive } = this;
      this.game.serveTo = alive[(alive.indexOf(b.seat) + 1) % alive.length];
      this.game.pause = 0.6;
      this.balls = [];
      return;
    }
    if (b.fake && b.t > 3.5) this.balls = this.balls.filter((o) => o !== b);
  }

  private portal(b: RBall) {
    this.events.push({ type: 'portal', x: b.x, y: b.y });
    const l = this.local(b.seat, b);
    const at = this.spot(b.seat, clamp(-l.x || 25, -36, 36), clamp(this.height * 0.45 + (this.rng() - 0.5) * 50, 45, this.height - 20));
    b.x = at.x;
    b.y = at.y;
    const v = this.shape.dirToLocal(b.seat, b.vx, b.vy);
    const back = this.shape.dirToGlobal(b.seat, -v.x, v.y);
    b.vx = back.x;
    b.vy = back.y;
    b.kind = -1;
    this.events.push({ type: 'portal', x: b.x, y: b.y });
  }

  /** Bola presa: segue para a passagem que leva mais rápido a alguém vivo. */
  private nudge(b: RBall) {
    const { seams } = this.shape;
    const next = (seat: number) => seams.flatMap((s) => (s.a === seat ? [{ s, to: s.b }] : s.b === seat ? [{ s, to: s.a }] : []));
    const seen = new Set([b.seat]);
    let paths = next(b.seat).map((n) => ({ first: n.s, to: n.to }));
    let door = paths[0].first;
    while (paths.length) {
      const good = paths.find((n) => this.fighters[n.to].lives > 0);
      if (good) { door = good.first; break; }
      paths.forEach((n) => seen.add(n.to));
      paths = paths.flatMap((n) => next(n.to).filter((m) => !seen.has(m.to)).map((m) => ({ first: n.first, to: m.to })));
    }
    const to = { x: door.x + door.tx * door.length / 2, y: door.y + door.ty * door.length / 2 };
    const d = Math.hypot(to.x - b.x, to.y - b.y) || 1;
    const v = this.want(b);
    b.vx = ((to.x - b.x) / d) * v;
    b.vy = ((to.y - b.y) / d) * v;
    b.seatT = 0;
  }

  /** Ninguém alcança (quicando bem na linha, por exemplo): vai para o meio de uma quadra viva. */
  private rescue(b: RBall) {
    const to = this.alive.map((i) => this.shape.seats[i]).sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
    const d = Math.hypot(to.x - b.x, to.y - b.y) || 1;
    const v = this.want(b);
    b.vx = ((to.x - b.x) / d) * v;
    b.vy = ((to.y - b.y) / d) * v;
    b.t = R.lone - 2;
  }

  /** Devolve true se a bola acabou aqui. */
  private bounce(b: RBall, w: Wall, quiet: boolean): boolean {
    const [dx, dy] = [b.x - w.x, b.y - w.y];
    const along = dx * w.tx + dy * w.ty;
    const depth = dx * w.nx + dy * w.ny;
    if (depth >= b.r || depth < -b.r * 2 || along < -b.r || along > w.length + b.r) return false;
    let [nx, ny, push] = [w.nx, w.ny, b.r - depth];
    if (along < 0 || along > w.length) {
      const end = along < 0 ? 0 : w.length;
      const [ex, ey] = [dx - w.tx * end, dy - w.ty * end];
      const d = Math.hypot(ex, ey);
      if (d >= b.r || d === 0) return false;
      [nx, ny, push] = [ex / d, ey / d, b.r - d];
    }
    b.x += nx * push;
    b.y += ny * push;
    const into = b.vx * nx + b.vy * ny;
    if (into >= 0) return false;
    const up = w.seat >= 0 ? this.shape.dirToGlobal(w.seat, 0, -1) : { x: 0, y: 0 };
    const floor = w.seat >= 0 && w.nx === up.x && w.ny === up.y;
    const speed = Math.hypot(b.vx, b.vy);
    if (floor && !quiet) {
      if (b.fake) { this.balls = this.balls.filter((o) => o !== b); this.events.push({ type: 'portal', x: b.x, y: b.y }); return true; }
      b.bounces++;
      const f = this.fighters[w.seat];
      if (this.mode === 'chao' && f.lives > 0 && (b.by >= 0 || b.bounces > 3)) {
        if (!f.shield) { this.lose(w.seat, b, 'chao'); return true; }
        f.shield = 0;
        this.events.push({ type: 'shield', by: w.seat, x: b.x, y: b.y });
        b.vx = up.x * speed;
        b.vy = up.y * speed;
        return false;
      }
    }
    if (b.by < 0) {
      b.vx -= 1.86 * into * nx;
      b.vy -= 1.86 * into * ny;
    } else {
      b.vx -= 2 * into * nx;
      b.vy -= 2 * into * ny;
      // Nada de bola raspando na parede ou rolando no chão.
      const least = speed * (floor ? 0.5 : 0.22);
      const out = b.vx * nx + b.vy * ny;
      if (out < least) {
        const slide = b.vx * -ny + b.vy * nx;
        const s = Math.sign(slide || 1) * Math.sqrt(Math.max(0, speed * speed - least * least));
        b.vx = nx * least - ny * s;
        b.vy = ny * least + nx * s;
      }
    }
    b.curve = 0;
    if (!quiet && -into > 30) this.events.push({ type: floor ? 'floor' : 'wall', x: b.x - nx * b.r, y: b.y - ny * b.r, speed });
    return false;
  }

  // ---------- rebatida ----------
  /** Distância da bola até o corpo (pé à cabeça). */
  private gapTo(p: number, b: RBall) {
    const f = this.fighters[p];
    const l = this.local(p, b);
    const low = f.down > 0 || f.dive > 0;
    return Math.hypot(l.x - f.x, l.h - clamp(l.h, f.h + 6, f.h + (low ? 9 : R.body.height - 6))) - b.r - R.body.radius + 2;
  }
  /** Tempo até a bola encostar no corpo: é nessa hora que se bate. Negativo se já passou. */
  arrival(p: number, b: RBall) {
    const f = this.fighters[p];
    const c = this.spot(p, f.x, f.h + R.swing.center);
    const v2 = b.vx * b.vx + b.vy * b.vy;
    if (v2 < 1) return 0;
    const closest = -((b.x - c.x) * b.vx + (b.y - c.y) * b.vy) / v2;
    return closest < 0 ? closest : Math.max(0, this.gapTo(p, b)) / Math.sqrt(v2);
  }
  distance(p: number, b: RBall) {
    const f = this.fighters[p];
    const c = this.spot(p, f.x, f.h + R.swing.center);
    return Math.hypot(b.x - c.x, b.y - c.y);
  }
  reach(b: RBall) { return R.swing.reach + b.r * 0.5 + Math.min(18, Math.hypot(b.vx, b.vy) * R.swing.lead); }

  /** Acabou de bater e a bola ainda não saiu da quadra: não vale contra quem bateu. */
  private own(p: number, b: RBall) { return b.by === p && !b.left && b.t < 1.6; }

  private touch(b: RBall) {
    if (b.sky > 0) return;
    const p = b.seat;
    const f = this.fighters[p];
    if (f.lives <= 0 || this.shape.at(b) !== p) return;
    const fresh = b.by === p && b.t < 0.18;
    if (f.swing > 0 && !fresh && this.distance(p, b) <= this.reach(b)) return this.hit(p, b, 'golpe');
    if (f.dive > 0 && !fresh) {
      const l = this.local(p, b);
      if (Math.hypot(l.x - f.x - f.face * 8, l.h - f.h - 9) <= R.dive.reach + b.r) return this.hit(p, b, 'peixinho');
    }
    if (this.mode !== 'queimada' || b.by < 0 || b.fake || this.own(p, b) || f.safe > 0 || b.ice > 0) return;
    if (this.gapTo(p, b) > 0) return;
    if (f.shield) {
      f.shield = 0;
      f.safe = 0.4;
      this.events.push({ type: 'shield', by: p, x: b.x, y: b.y });
      b.vx *= -1;
      b.vy *= -1;
      return;
    }
    this.lose(p, b, 'corpo');
  }

  /** Mira automática: a quadra viva mais próxima, em arco. */
  autoAim(p: number, to?: number): number {
    const { shape } = this;
    const here = shape.seats[p];
    const other = to ?? this.alive.filter((i) => i !== p).sort((a, b) => Math.hypot(shape.seats[a].x - here.x, shape.seats[a].y - here.y) - Math.hypot(shape.seats[b].x - here.x, shape.seats[b].y - here.y) || a - b)[0];
    if (other === undefined) return Math.PI / 2;
    const l = shape.toLocal(p, shape.seats[other]);
    const angle = Math.atan2(-l.y, l.x);
    // Vizinho de lado: precisa subir um pouco para passar por cima do chão.
    return Math.abs(Math.sin(angle)) < 0.5 ? (Math.cos(angle) > 0 ? 0.6 : Math.PI - 0.6) : angle;
  }

  /** Do chão não dá para bater para baixo; no ar, sim (cortada). */
  aimed(p: number, angle: number) {
    const f = this.fighters[p];
    const low = f.h > 14 ? -0.65 : 0.12;
    const side = Math.cos(angle) >= 0 ? 1 : -1;
    const up = clamp(Math.asin(clamp(Math.sin(angle), -1, 1)), low, Math.PI / 2);
    return side > 0 ? up : Math.PI - up;
  }

  private hit(p: number, b: RBall, how: 'golpe' | 'peixinho') {
    const g = this.game;
    const f = this.fighters[p];
    if (b.fake) {
      this.balls = this.balls.filter((o) => o !== b);
      this.events.push({ type: 'portal', x: b.x, y: b.y });
      return;
    }
    const when = b.by < 0 ? 0 : this.arrival(p, b);
    let grade: Grade = how === 'peixinho' ? 'peixinho' : when < -R.swing.late ? 'fraco' : when <= R.swing.perfect ? 'perfeito' : 'bom';
    const burn = b.kind === K.fogo && b.by !== p;
    const heavy = b.kind === K.gigante && b.by !== p;
    if (burn && grade === 'bom') grade = 'fraco';
    const weak = grade === 'fraco' || grade === 'peixinho';
    let angle = f.aiming || f.act === 1 ? f.angle : this.autoAim(p);
    if (how === 'peixinho' || f.force <= 0) angle = this.autoAim(p);
    // Golpe fraco sobe, fácil de devolver.
    if (weak && Math.sin(angle) < 0.75) angle = Math.cos(angle) >= 0 ? 0.85 : Math.PI - 0.85;
    angle = this.aimed(p, angle);
    const air = f.h > 14;
    g.pace = Math.min(R.ball.max, g.pace * (1 + (grade === 'perfeito' ? R.ball.perfectStep : weak ? R.ball.step * 0.4 : R.ball.step)));
    g.rally++;
    const wasFull = f.energy >= 1;
    f.energy = Math.min(1, f.energy + (grade === 'perfeito' ? R.energy.perfect : grade === 'peixinho' ? R.energy.dive : R.energy.hit));
    let kind = -1;
    if (f.armed && f.energy >= 1) { kind = kindOf(this.powers[p]); f.armed = 0; f.energy = 0; }
    else if (!wasFull && f.energy >= 1 && this.withPowers) this.events.push({ type: 'ready', by: p });
    b.mult = (weak ? 0.8 : 0.86 + 0.24 * clamp(f.force || 0.6, 0, 1)) * (grade === 'perfeito' ? 1.06 : 1) * (air && !weak ? 1.08 : 1);
    Object.assign(b, { r: R.ball.radius, kind, by: p, left: 0, t: 0, seatT: 0, bounces: 0, ice: 0, curve: 0 });
    f.swing = 0;
    f.cool = Math.min(f.cool, 0.1);
    f.safe = 0.2;
    f.act = how === 'peixinho' ? 2 : 1;
    f.actT = 0;
    if (heavy) { f.x = clamp(f.x - f.face * 14, -43, 43); f.down = Math.max(f.down, 0.3); }
    if (Math.abs(Math.cos(angle)) > 0.2 && how === 'golpe') f.face = Math.sign(Math.cos(angle));
    if (kind === K.fogo) b.mult *= 1.6;
    if (kind === K.gigante) { b.r = 14; b.mult *= 0.78; }
    if (kind === K.relampago) { b.r = 4; b.mult *= 1.45; }
    if (kind === K.bomba) b.fuse = R.fuse;
    if (kind === K.curva) {
      const side = Math.cos(angle) >= 0 ? 1 : -1;
      b.curve = side * 1.1;
      angle += side * 0.75;
    }
    const speed = this.want(b);
    const send = (o: RBall, a: number) => {
      const d = this.shape.dirToGlobal(p, Math.cos(a), -Math.sin(a));
      o.vx = d.x * speed;
      o.vy = d.y * speed;
    };
    // Bola grande encostada no chão ou na parede não pode nascer dentro dela.
    if (b.r > R.ball.radius) {
      const l = this.local(p, b);
      const at = this.spot(p, clamp(l.x, b.r - 50, 50 - b.r), Math.max(l.h, b.r + 1));
      b.x = at.x;
      b.y = at.y;
    }
    send(b, angle);
    if (kind === K.clone) for (const off of [-0.42, 0.42]) {
      const c = { ...b, id: g.nextId++, fake: 1, kind: -1, fuse: -1 };
      send(c, angle + off);
      this.balls.push(c);
    }
    if (kind === K.parabolica) {
      const rivals = this.alive.filter((i) => i !== p);
      const look = (i: number) => {
        const a = this.autoAim(p, i);
        return Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle)));
      };
      const to = rivals.sort((x, y) => look(x) - look(y) || x - y)[0];
      b.sky = R.sky;
      b.skySeat = to;
      // Longe de quem vai receber.
      const away = this.fighters[to].x > 0 ? -1 : 1;
      b.skyX = away * (18 + this.rng() * 22);
    }
    this.events.push({ type: 'hit', by: p, grade, x: b.x, y: b.y, power: kind < 0 ? null : POWER_IDS[kind], speed, air });
  }

  private lose(on: number, b: RBall, reason: 'chao' | 'corpo' | 'bomba') {
    const g = this.game;
    const f = this.fighters[on];
    f.lives--;
    f.act = 3;
    f.actT = 0;
    Object.assign(f, { swing: 0, armed: 0 });
    g.lost++;
    this.balls = [];
    g.slow = 0;
    g.rally = 0;
    // Cada ponto começa um pouco mais rápido que o anterior.
    g.pace = Math.min(R.ball.start * 1.7, R.ball.start * (1 + g.lost * 0.045));
    g.pause = R.pause;
    this.fighters.forEach((o) => { o.magnet = 0; });
    const left = this.alive;
    this.events.push({ type: 'point', on, by: b.by, reason, x: b.x, y: b.y, last: f.lives <= 0 });
    if (f.lives <= 0) this.events.push({ type: 'out', player: on });
    if (left.length === 1) { g.winner = left[0]; this.events.push({ type: 'end', winner: left[0] }); }
    g.serveTo = f.lives > 0 ? on : left[Math.floor(this.rng() * left.length)];
  }

  /** Por onde a bola vai passar, sem mexer na partida. */
  forecast(b: RBall, time: number, each: (b: RBall, t: number) => boolean | void) {
    const c = { ...b, kind: -1 };
    const dt = 1 / 60;
    for (let t = dt; t <= time; t += dt) {
      this.fly(c, dt / 2, true);
      this.fly(c, dt / 2, true);
      if (each(c, t)) return;
    }
  }
}

const SKILL: Record<Level, { error: number; think: number; early: number; dive: number; wild: number; blind: number }> = {
  facil: { error: 13, think: 0.3, early: 0.13, dive: 0, wild: 0.5, blind: 0.2 },
  normal: { error: 8, think: 0.19, early: 0.08, dive: 0.5, wild: 0.35, blind: 0.08 },
  dificil: { error: 3, think: 0.1, early: 0.045, dive: 1, wild: 0.25, blind: 0.02 },
};

/** Computador: segue a previsão da bola, com atraso para reagir e erro de tempo. */
export class RebateBot {
  private readonly rng;
  private wait = 0;
  private to = 0;
  private jumpAt = Infinity;
  private clock = 0;
  private seen = '';
  private offset = 0;
  private early = 0;
  private skip = false;
  private aim = { angle: 1, force: 0.7 };

  constructor(readonly p: number, level: Level, seed: number, private readonly skill = SKILL[level]) { this.rng = makeRng(seed * 7919 + p); }

  think(w: RebateWorld): RebateInput {
    this.clock += 1 / 60;
    const f = w.fighters[this.p];
    const b = w.real;
    const { skill } = this;
    if (f.lives <= 0) return REBATE_IDLE;
    const out: RebateInput = { ...REBATE_IDLE, to: this.to, aim: this.aim };
    if (!b) { this.to = 0; return out; }
    const id = `${b.id}:${b.by}:${w.game.rally}`;
    if (id !== this.seen) {
      // Golpe novo: demora para entender e sorteia o erro desta vez.
      this.seen = id;
      this.wait = skill.think * (0.7 + this.rng() * 0.6);
      this.offset = (this.rng() - 0.5) * 2 * skill.error;
      this.early = this.rng() * skill.early;
      this.skip = b.by >= 0 && this.rng() < skill.blind + w.heat * skill.blind * 2;
      this.jumpAt = Infinity;
      const rivals = w.alive.filter((i) => i !== this.p);
      const base = w.autoAim(this.p, rivals[Math.floor(this.rng() * rivals.length)]);
      this.aim = { angle: base + (this.rng() - 0.5) * 2 * skill.wild, force: 0.4 + this.rng() * 0.6 };
    }
    if ((this.wait -= 1 / 60) <= 0) {
      this.wait = 0.08;
      let found = false;
      const at = b.sky > 0 ? { x: b.skyX, h: 30, t: b.sky + 0.3 } : { x: 0, h: 0, t: 9 };
      if (b.sky > 0) found = true;
      else if (b.by !== this.p || b.left || b.t > 0.3) {
        let best = Infinity;
        w.forecast(b, 1.1, (c, t) => {
          if (c.seat !== this.p) return;
          const l = w.local(this.p, c);
          // Lugar bom: perto, baixo o bastante e com tempo de chegar.
          const far = Math.max(0, Math.abs(l.x - f.x) - t * R.move) * 4;
          const cost = Math.abs(l.h - 24) + far + t * 30 + (l.h > 75 ? 100 : 0);
          if (cost < best) { best = cost; Object.assign(at, { x: l.x, h: l.h, t }); found = true; }
        });
      }
      if (found) {
        this.to = clamp(at.x + this.offset - Math.sign(at.x - f.x || 1) * 7, -43, 43);
        const need = at.h - 34;
        this.jumpAt = need > 6 && need < 60 ? this.clock + at.t - Math.min(0.4, need / 130) : Infinity;
        if (at.t < 0.3 && Math.abs(at.x - f.x) > 32 && at.h < 26 && f.h === 0 && this.rng() < skill.dive * 0.5) out.dive = true;
      } else this.to = 0;
    }
    out.to = this.to;
    // Só mostra a mira quando a bola está chegando.
    if (b.seat !== this.p || b.by === this.p) out.aim = null;
    if (this.clock >= this.jumpAt) { out.jump = true; this.jumpAt = Infinity; }
    if (b.seat === this.p && f.cool === 0 && !this.skip && b.sky <= 0 && !(b.by === this.p && b.t < 0.35)) {
      const when = w.arrival(this.p, b);
      if (w.distance(this.p, b) <= w.reach(b) + 2 && (when < 0.03 + this.early || b.by < 0)) { out.swing = true; out.aim = this.aim; }
    }
    if (f.energy >= 1 && !f.armed) {
      const id2 = w.powers[this.p];
      out.power = id2 === 'lento' || id2 === 'ima' ? b.by !== this.p && b.by >= 0 && b.seat === this.p : true;
    }
    return out;
  }
}
