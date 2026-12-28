import { clamp } from './geometry';
import { DiscTableShape, facing, type Seam, type Seat, type Wall } from './mesa-discos';
import { makeRng, type Rng } from './rng';

/** Números do modo de discos. Distâncias em unidades de mundo, tempos em segundos. */
export const DISCOS = {
  tickRate: 120,
  /** Largura da mesa de cada celular; com quatro, são duas colunas. */
  width: 90,
  /** Comprimento da metade de cada celular e vão da moldura entre elas. */
  half: 86,
  gap: 5,
  /** Altura do pedaço de mesa quando cada um joga no próprio celular: enche a tela em pé. */
  own: 128,
  goal: 40,
  goalsToWin: 7,
  /** Vidas de cada um no todos contra todos. */
  lives: 4,
  disc: { radius: 4.4, restitution: 0.93, drag: 0.1, baseMax: 210, maxPerHit: 13, topMax: 380 },
  mallet: { radius: 7.6, speed: 460 },
  /** Curva: quanto a batida de raspão vira efeito, e em quanto tempo ele passa. */
  spin: { gain: 0.012, max: 2.1, decay: 1.1 },
  /** Batida perfeita: raquete indo de encontro a um disco que já vinha rápido. */
  perfect: { incoming: 85, mallet: 120, boost: 1.22 },
  grip: { hold: 1, cooldown: 3, speed: 215, aimDeg: 58 },
  energy: { max: 100, perSecond: 2.5, hit: 7, perfect: 20, target: 34, conceded: 20 },
  /** Itens na moldura: quem mandar o disco por cima leva. */
  target: { every: 7, life: 7, radius: 6.5 },
  /** Sem gol por tanto tempo, entra mais um disco. */
  extra: { every: 13, max: 3 },
  stop: { time: 0.85, speed: 300 },
  pause: { goal: 1.5, start: 1.2 },
} as const;

export const ABILITIES = {
  canhao: { name: 'Canhão', cost: 60, text: 'A próxima batida sai muito mais rápida.' },
  fantasma: { name: 'Fantasma', cost: 55, text: 'O disco some ao cruzar a moldura.' },
  muralha: { name: 'Muralha', cost: 60, text: 'Uma barreira salva seu gol uma vez.' },
  duplo: { name: 'Disco duplo', cost: 85, text: 'O disco vira dois por 6 segundos.' },
  ima: { name: 'Ímã', cost: 45, text: 'Puxa o disco para a sua raquete.' },
  gelo: { name: 'Gelo', cost: 60, text: 'Deixa os rivais lentos por 2 segundos.' },
  ilusao: { name: 'Ilusão', cost: 50, text: 'Sua batida solta três discos falsos junto.' },
  parar: { name: 'Parar', cost: 65, text: 'Congela o disco no ar e dispara no gol.' },
  turbo: { name: 'Turbo', cost: 55, text: 'Raquete e batidas mais rápidas por 5 segundos.' },
} as const;
export type Ability = keyof typeof ABILITIES;
export type DiscMode = 'equipes' | 'todos';
export type ItemKind = 'energia' | 'turbo' | 'disco';

export interface DiscInput {
  /** Onde o dedo quer a raquete; null deixa parada. */
  target: { x: number; y: number } | null;
  grip: boolean;
  /** Habilidade pedida desde o último passo (0 ou 1). */
  use: 0 | 1 | null;
}
export const DISC_IDLE: DiscInput = { target: null, grip: false, use: null };

export interface Mallet {
  x: number; y: number; vx: number; vy: number;
  energy: number;
  abilities: [Ability, Ability];
  /** Próxima batida carregada. */
  cannon: boolean; ghost: boolean; trick: boolean;
  /** Tempo que resta de cada efeito. */
  wall: number; magnet: number; frozen: number; turbo: number;
  gripCooldown: number;
  /** Fora do todos contra todos. */
  out: boolean;
}

export interface Disc {
  id: number;
  x: number; y: number; vx: number; vy: number;
  prevX: number; prevY: number;
  spin: number;
  /** Quem bateu por último. */
  last: number;
  /** Fantasma armado por esse jogador, e tempo que resta invisível. */
  ghostBy: number; hidden: number;
  /** Disco da ilusão: não vale gol e some ao ser tocado. */
  fake: boolean;
  /** Parado no ar por uma habilidade. */
  stopped: { by: number; time: number } | null;
  /** Cópia do disco duplo: some quando acaba. */
  life: number;
  held: { by: number; time: number; x0: number } | null;
  cannon: boolean;
  /** Evita contar a mesma batida em passos seguidos. */
  touch: number;
  /** Celular em que está (ou de onde está saindo). */
  seat: number;
}

export type DiscEvent =
  | { type: 'hit'; by: number; x: number; y: number; power: number; perfect: boolean; cannon: boolean }
  | { type: 'wall'; x: number; y: number; power: number }
  /** `on` é quem levou; `last` é falso quando ainda há disco em jogo. */
  | { type: 'goal'; by: number; on: number; x: number; y: number; last: boolean }
  | { type: 'out'; player: number }
  | { type: 'extra'; x: number; y: number }
  | { type: 'poof'; x: number; y: number }
  | { type: 'launch'; by: number; x: number; y: number }
  | { type: 'save'; by: number; x: number; y: number }
  | { type: 'ability'; by: number; ability: Ability }
  | { type: 'grab'; by: number }
  | { type: 'target'; kind: ItemKind; by: number; x: number; y: number }
  | { type: 'end'; winner: number };

const D = DISCOS;
/** Comprimento da mesa de duas pontas num aparelho só. */
export const DISC_LENGTH = 2 * D.half + D.gap;

/** Tudo o que muda durante a partida. */
export interface DiscSave {
  mallets: Mallet[]; discs: Disc[]; score: number[]; winner: number | null; target: Target | null;
  rally: number; pause: number; serveTo: number; targetTimer: number; extraTimer: number; nextId: number; rng: number;
}
export interface Target { kind: ItemKind; x: number; y: number; life: number }

export class DiscWorld {
  readonly mallets: Mallet[];
  readonly shape: DiscTableShape;
  discs: Disc[] = [];
  /** Gols de cada lado, ou vidas de cada um no todos contra todos. */
  score: number[];
  winner: number | null = null;
  target: Target | null = null;
  /** Batidas desde a última saída: o jogo acelera com elas. */
  rally = 0;
  /** Contagem antes de o disco poder ser jogado. */
  pause: number = D.pause.start;
  private serveTo = 0;
  private targetTimer: number = D.target.every;
  private extraTimer: number = D.extra.every;
  private nextId = 1;
  private readonly rng: Rng;
  private events: DiscEvent[] = [];

  constructor(abilities: [Ability, Ability][], seed: number, readonly mode: DiscMode = 'equipes', seats: readonly Seat[] = facing(abilities.length, D.width, D.half, D.gap), height: number = D.half) {
    this.rng = makeRng(seed);
    this.shape = new DiscTableShape(seats, D.width, height, D.gap);
    this.score = mode === 'todos' ? abilities.map(() => D.lives) : [0, 0];
    this.mallets = abilities.map((_, p) => ({
      ...this.shape.toGlobal(p, 0, height / 2 - 22), vx: 0, vy: 0, energy: 0, abilities: abilities[p],
      cannon: false, ghost: false, trick: false, wall: 0, magnet: 0, frozen: 0, turbo: 0, gripCooldown: 0, out: false,
    }));
    this.serveTo = Math.floor(this.rng() * abilities.length);
    this.placeDisc();
  }

  /** Mesmo time: no todos contra todos ninguém tem parceiro. */
  allies(a: number, b: number) {
    return this.mode === 'todos' ? a === b : a % 2 === b % 2;
  }

  save(): DiscSave {
    const { score, winner, target, rally, pause, serveTo, targetTimer, extraTimer, nextId } = this;
    return {
      mallets: this.mallets.map((m) => ({ ...m })),
      discs: this.discs.map((d) => ({ ...d, held: d.held && { ...d.held }, stopped: d.stopped && { ...d.stopped } })),
      score: [...score], winner, target: target && { ...target }, rally, pause, serveTo, targetTimer, extraTimer, nextId, rng: this.rng.state,
    };
  }

  load(s: DiscSave) {
    s.mallets.forEach((m, i) => Object.assign(this.mallets[i], m));
    this.discs = s.discs.map((d) => ({ ...d, held: d.held && { ...d.held }, stopped: d.stopped && { ...d.stopped } }));
    this.rng.state = s.rng;
    const { winner, rally, pause, serveTo, targetTimer, extraTimer, nextId } = s;
    Object.assign(this, { winner, rally, pause, serveTo, targetTimer, extraTimer, nextId, score: [...s.score], target: s.target && { ...s.target } });
  }

  get maxSpeed() {
    return Math.min(D.disc.topMax, D.disc.baseMax + this.rally * D.disc.maxPerHit);
  }

  step(inputs: readonly DiscInput[], dt = 1 / D.tickRate): DiscEvent[] {
    this.events = [];
    this.mallets.forEach((m, i) => this.stepMallet(m, i, inputs[i] ?? DISC_IDLE, dt));
    if (this.winner !== null) return this.events;
    if (this.pause > 0) {
      this.pause -= dt;
      for (const d of this.discs) [d.prevX, d.prevY] = [d.x, d.y];
      return this.events;
    }
    this.stepTarget(dt);
    this.stepExtra(dt);
    for (const d of [...this.discs]) this.stepDisc(d, inputs, dt);
    return this.events;
  }

  private placeDisc() {
    const p = this.shape.toGlobal(this.serveTo, 0, -this.shape.height / 2 + 24);
    this.discs = [this.newDisc(p.x, p.y, this.serveTo)];
    this.rally = 0;
    this.extraTimer = D.extra.every;
  }

  private newDisc(x: number, y: number, seat: number): Disc {
    return {
      id: this.nextId++, x, y, vx: 0, vy: 0, prevX: x, prevY: y, spin: 0, last: -1, ghostBy: -1,
      hidden: 0, life: Infinity, held: null, cannon: false, touch: 0,
      fake: false, stopped: null, seat,
    };
  }

  private stepMallet(m: Mallet, id: number, input: DiscInput, dt: number) {
    if (m.out) return;
    const [x0, y0] = [m.x, m.y];
    if (input.target) {
      const dx = input.target.x - m.x;
      const dy = input.target.y - m.y;
      const dist = Math.hypot(dx, dy);
      const reach = D.mallet.speed * (m.frozen > 0 ? 0.3 : 1) * (m.turbo > 0 ? 1.4 : 1) * dt;
      const k = dist > reach ? reach / dist : 1;
      m.x += dx * k;
      m.y += dy * k;
    }
    const r = D.mallet.radius;
    // Cada raquete fica no próprio celular.
    const at = this.shape.toLocal(id, m);
    const [hw, hh] = [this.shape.width / 2 - r, this.shape.height / 2 - r];
    Object.assign(m, this.shape.toGlobal(id, clamp(at.x, -hw, hw), clamp(at.y, -hh, hh)));
    // Velocidade suavizada: o dedo chega aos saltos e a batida não pode depender disso.
    const blend = Math.min(1, dt * 40);
    m.vx += ((m.x - x0) / dt - m.vx) * blend;
    m.vy += ((m.y - y0) / dt - m.vy) * blend;

    for (const k of ['wall', 'magnet', 'frozen', 'turbo', 'gripCooldown'] as const) m[k] = Math.max(0, m[k] - dt);
    if (this.pause <= 0) this.charge(id, D.energy.perSecond * dt);
    if (input.use !== null && this.winner === null) this.useAbility(id, m.abilities[input.use]);
  }

  private charge(id: number, amount: number) {
    const m = this.mallets[id];
    m.energy = Math.min(D.energy.max, m.energy + amount);
  }

  private useAbility(id: number, ability: Ability) {
    const m = this.mallets[id];
    const cost = ABILITIES[ability].cost;
    if (m.energy < cost || this.pause > 0 || m.out) return;
    if ((ability === 'canhao' && m.cannon) || (ability === 'fantasma' && m.ghost) || (ability === 'muralha' && m.wall > 0) || (ability === 'ilusao' && m.trick)) return;
    if (ability === 'duplo') {
      const d = this.nearest(id, (o) => !o.fake && !o.stopped);
      if (!d || this.real().length > D.extra.max) return;
      const speed = Math.max(90, Math.hypot(d.vx, d.vy));
      const a = d.vx || d.vy ? Math.atan2(d.vy, d.vx) : this.angle(id, -Math.PI / 2);
      const twin = this.newDisc(d.x, d.y, d.seat);
      Object.assign(twin, { life: 6, last: id });
      [d, twin].forEach((disc, i) => {
        disc.held = null;
        disc.vx = Math.cos(a + (i ? 0.32 : -0.32)) * speed;
        disc.vy = Math.sin(a + (i ? 0.32 : -0.32)) * speed;
      });
      this.discs.push(twin);
    }
    if (ability === 'canhao') m.cannon = true;
    if (ability === 'fantasma') m.ghost = true;
    if (ability === 'muralha') m.wall = 9;
    if (ability === 'ima') m.magnet = 2.2;
    if (ability === 'gelo') this.mallets.forEach((o, i) => { if (!this.allies(i, id)) o.frozen = 2; });
    if (ability === 'ilusao') m.trick = true;
    if (ability === 'turbo') m.turbo = 5;
    if (ability === 'parar') {
      const d = this.nearest(id, (o) => !o.fake && !o.held && !o.stopped);
      if (!d) return;
      Object.assign(d, { stopped: { by: id, time: 0 }, last: id, hidden: 0, ghostBy: -1, spin: 0, cannon: false });
    }
    m.energy -= cost;
    this.events.push({ type: 'ability', by: id, ability });
  }

  private real() {
    return this.discs.filter((d) => !d.fake);
  }

  /** O disco que mais ameaça esse jogador. */
  private nearest(id: number, ok: (d: Disc) => boolean): Disc | undefined {
    const goal = this.shape.goal(id);
    const dist = (d: Disc) => Math.hypot(d.x - goal.x, d.y - goal.y);
    return this.discs.filter(ok).sort((a, b) => dist(a) - dist(b))[0];
  }

  /** Jogada longa: entra mais um disco pela moldura. */
  private stepExtra(dt: number) {
    if ((this.extraTimer -= dt) > 0) return;
    // Na final do todos contra todos, chegam mais discos e mais rápido.
    const final = this.mode === 'todos' && this.mallets.filter((m) => !m.out).length === 2;
    this.extraTimer = D.extra.every * (final ? 0.45 : 0.8);
    if (this.real().length < D.extra.max + (this.mallets.length > 2 ? 1 : 0) + (final ? 1 : 0)) this.addDisc();
  }

  private addDisc() {
    const { seams } = this.shape;
    const s = seams[Math.floor(this.rng() * seams.length)];
    const p = along(s, 0.2 + this.rng() * 0.6);
    const back = this.rng() < 0.5;
    const d = this.newDisc(p.x, p.y, back ? s.b : s.a);
    const a = Math.atan2(s.ny, s.nx) + (back ? Math.PI : 0) + (this.rng() - 0.5) * 1.1;
    Object.assign(d, { vx: Math.cos(a) * 95, vy: Math.sin(a) * 95 });
    this.discs.push(d);
    this.events.push({ type: 'extra', x: d.x, y: d.y });
  }

  private stepTarget(dt: number) {
    if (this.target) {
      this.target.life -= dt;
      if (this.target.life <= 0) this.target = null;
      return;
    }
    this.targetTimer -= dt;
    if (this.targetTimer > 0) return;
    this.targetTimer = D.target.every;
    const { seams } = this.shape;
    const roll = this.rng();
    this.target = { kind: roll < 0.4 ? 'energia' : roll < 0.75 ? 'turbo' : 'disco', ...along(seams[Math.floor(this.rng() * seams.length)], 0.16 + this.rng() * 0.68), life: D.target.life };
  }

  private stepDisc(d: Disc, inputs: readonly DiscInput[], dt: number) {
    d.prevX = d.x;
    d.prevY = d.y;
    d.touch = Math.max(0, d.touch - dt);
    if (d.life !== Infinity && (d.life -= dt) <= 0 && (d.fake || this.real().length > 1)) return this.vanish(d);
    if (d.stopped) return this.stepStopped(d, dt);
    if (d.held) return this.stepHeld(d, inputs, dt);

    // Efeito: força de lado, que diminui com o tempo.
    d.spin *= Math.exp(-D.spin.decay * dt);
    const turn = d.spin * dt;
    [d.vx, d.vy] = [d.vx * Math.cos(turn) - d.vy * Math.sin(turn), d.vx * Math.sin(turn) + d.vy * Math.cos(turn)];
    const drag = Math.exp(-D.disc.drag * dt);
    d.vx *= drag;
    d.vy *= drag;
    // Acima do limite (canhão), volta aos poucos.
    const speed = Math.hypot(d.vx, d.vy);
    if (speed > this.maxSpeed) {
      const k = Math.max(this.maxSpeed, speed - 260 * dt) / speed;
      d.vx *= k;
      d.vy *= k;
    }
    this.mallets.forEach((m, i) => {
      if (m.magnet <= 0 || d.fake || d.seat !== i) return;
      const dist = Math.hypot(m.x - d.x, m.y - d.y) || 1;
      d.vx += ((m.x - d.x) / dist) * 620 * dt - d.vx * 2.4 * dt;
      d.vy += ((m.y - d.y) / dist) * 620 * dt - d.vy * 2.4 * dt;
    });

    // Passos curtos: rápido, o disco andaria mais que o próprio raio.
    const n = Math.max(1, Math.ceil((Math.hypot(d.vx, d.vy) * dt) / 1.5));
    for (let i = 0; i < n; i++) {
      d.x += (d.vx * dt) / n;
      d.y += (d.vy * dt) / n;
      if (this.walls(d)) return;
      this.mallets.forEach((m, id) => { if (!m.out && !d.held) this.collide(d, m, id, inputs[id] ?? DISC_IDLE); });
      if (d.held || (d.fake && !this.discs.includes(d))) return;
    }

    const seat = this.shape.at(d);
    if (seat >= 0 && seat !== d.seat) {
      d.seat = seat;
      // O fantasma some ao passar para outra tela.
      if (d.ghostBy >= 0) {
        d.hidden = 0.5;
        d.ghostBy = -1;
      }
    }
    if (this.target && !d.fake && d.last >= 0 && Math.hypot(d.x - this.target.x, d.y - this.target.y) < D.target.radius + D.disc.radius * 0.6) this.collect(d, this.target);
    if (d.hidden > 0) d.hidden -= dt;
    this.unstick(d, dt);
  }

  private collect(d: Disc, { kind, x, y }: Target) {
    this.target = null;
    this.events.push({ type: 'target', kind, by: d.last, x, y });
    if (kind === 'energia') this.charge(d.last, D.energy.target);
    if (kind === 'disco') this.addDisc();
    if (kind === 'turbo') this.limit(d, 0, Math.min(470, Math.max(260, Math.hypot(d.vx, d.vy) * 1.7)));
  }

  private bounce(d: Disc, nx: number, ny: number) {
    const into = d.vx * nx + d.vy * ny;
    if (into >= 0) return;
    if (-into > 25) this.events.push({ type: 'wall', x: d.x, y: d.y, power: -into });
    d.vx -= (1 + D.disc.restitution) * into * nx;
    d.vy -= (1 + D.disc.restitution) * into * ny;
    d.spin *= 0.4;
  }

  /** Paredes e gols; devolve true se o disco saiu de jogo. */
  private walls(d: Disc): boolean {
    const { shape } = this;
    const r = D.disc.radius;
    for (const w of shape.walls) {
      if (!w.cap && w.seat !== d.seat) continue;
      const [dx, dy] = [d.x - w.x, d.y - w.y];
      const t = dx * w.tx + dy * w.ty;
      const depth = dx * w.nx + dy * w.ny;
      if (t >= 0 && t <= w.length) {
        if (depth >= r || depth < (w.cap ? -r : -12)) continue;
        d.x += w.nx * (r - depth);
        d.y += w.ny * (r - depth);
        this.bounce(d, w.nx, w.ny);
        continue;
      }
      // Quina: só existe onde a parede acaba numa passagem.
      const end = t < 0 ? 0 : w.length;
      const [ex, ey] = [dx - w.tx * end, dy - w.ty * end];
      const dist = Math.hypot(ex, ey);
      if (dist >= r || dist < 1e-6 || Math.abs(t - end) > r) continue;
      if (w.cap || !this.corner(w, end)) continue;
      d.x = w.x + w.tx * end + (ex / dist) * r;
      d.y = w.y + w.ty * end + (ey / dist) * r;
      this.bounce(d, ex / dist, ey / dist);
    }
    return this.goalLine(d);
  }

  /** A ponta da parede é uma quina solta (e não o canto da tela)? */
  private corner(w: Wall, end: number) {
    const p = this.shape.toLocal(w.seat, { x: w.x + w.tx * end, y: w.y + w.ty * end });
    return Math.abs(p.x) < this.shape.width / 2 - 0.5 || Math.abs(p.y) < this.shape.height / 2 - 0.5;
  }

  private goalLine(d: Disc): boolean {
    const { shape } = this;
    const r = D.disc.radius;
    const owner = d.seat;
    const at = shape.toLocal(owner, d);
    // Distância até a linha de fundo, positiva dentro da mesa.
    const depth = shape.height / 2 - at.y;
    if (depth >= r || Math.abs(at.x) > shape.width / 2) return false;
    const m = this.mallets[owner];
    const mouth = !m.out && Math.abs(at.x) < D.goal / 2 - r * 0.35;
    const up = shape.dirToGlobal(owner, 0, -1);
    const back = () => {
      Object.assign(d, shape.toGlobal(owner, at.x, shape.height / 2 - r));
      this.bounce(d, up.x, up.y);
    };
    if (mouth && d.fake) {
      this.vanish(d);
      return true;
    }
    if (mouth && m.wall > 0) {
      m.wall = 0;
      this.events.push({ type: 'save', by: owner, ...shape.toGlobal(owner, at.x, shape.height / 2) });
      back();
      const out = d.vx * up.x + d.vy * up.y;
      if (out < 120) {
        d.vx += up.x * (120 - out);
        d.vy += up.y * (120 - out);
      }
      return false;
    }
    if (!mouth && depth > -r * 0.5) {
      back();
      return false;
    }
    // Dentro da boca, as traves seguram dos lados.
    const post = D.goal / 2 - r * 0.35;
    Object.assign(d, shape.toGlobal(owner, clamp(at.x, -post, post), at.y));
    if (depth < -r) {
      this.goal(owner, d);
      return true;
    }
    return false;
  }

  private collide(d: Disc, m: Mallet, id: number, input: DiscInput) {
    const R = D.disc.radius + D.mallet.radius;
    let nx = d.x - m.x;
    let ny = d.y - m.y;
    const dist = Math.hypot(nx, ny);
    if (d.fake) {
      // A raquete de quem criou a ilusão não a desfaz.
      if (dist < R && !this.allies(id, d.last)) this.vanish(d);
      return;
    }
    if (input.grip && m.gripCooldown === 0 && dist < R + 2.5) {
      d.held = { by: id, time: 0, x0: this.shape.toLocal(id, m).x };
      d.vx = d.vy = d.spin = 0;
      d.last = id;
      d.hidden = 0;
      this.events.push({ type: 'grab', by: id });
      return;
    }
    if (dist >= R) return;
    if (dist < 1e-6) ({ x: nx, y: ny } = this.shape.dirToGlobal(id, 0, -1));
    else [nx, ny] = [nx / dist, ny / dist];
    d.x = m.x + nx * R;
    d.y = m.y + ny * R;

    const rvx = d.vx - m.vx;
    const rvy = d.vy - m.vy;
    const along = rvx * nx + rvy * ny;
    if (along >= 0) return;
    const incoming = Math.hypot(d.vx, d.vy);
    const swing = m.vx * nx + m.vy * ny;
    d.vx -= 1.86 * along * nx;
    d.vy -= 1.86 * along * ny;
    // Raspão: a raquete arrasta o disco de lado e ele sai com efeito.
    const across = rvx * -ny + rvy * nx;
    d.spin = clamp(d.spin * 0.3 - across * D.spin.gain, -D.spin.max, D.spin.max);

    // Repetições no mesmo toque (disco prensado) não contam como batida nova.
    if (d.touch > 0) return this.limit(d, this.maxSpeed);
    d.touch = 0.12;
    this.rally++;
    const perfect = d.last !== id && incoming > D.perfect.incoming && swing > D.perfect.mallet;
    this.shoot(d, id, perfect ? D.perfect.boost : 1, perfect);
  }

  /** O que toda batida tem em comum: limites, efeitos armados e energia. */
  private shoot(d: Disc, id: number, boost: number, perfect: boolean) {
    const m = this.mallets[id];
    const { cannon } = m;
    let speed = Math.min(this.maxSpeed, Math.hypot(d.vx, d.vy)) * boost * (m.turbo > 0 ? 1.35 : 1);
    if (cannon && speed > 40) speed = Math.max(300, speed * 1.6);
    this.limit(d, 0, Math.min(470, speed));
    if (cannon && speed > 40) m.cannon = false;
    d.cannon = cannon;
    if (m.ghost) {
      m.ghost = false;
      d.ghostBy = id;
    }
    if (m.trick && speed > 40) {
      m.trick = false;
      const a = Math.atan2(d.vy, d.vx);
      for (const off of [-0.5, -0.25, 0.27]) {
        const f = this.newDisc(d.x, d.y, d.seat);
        Object.assign(f, { fake: true, last: id, life: 2.4, touch: 1, vx: Math.cos(a + off) * speed, vy: Math.sin(a + off) * speed });
        this.discs.push(f);
      }
    }
    d.last = id;
    this.charge(id, perfect ? D.energy.perfect : D.energy.hit);
    this.events.push({ type: 'hit', by: id, x: d.x, y: d.y, power: speed, perfect, cannon });
  }

  private limit(d: Disc, max: number, exact?: number) {
    const speed = Math.hypot(d.vx, d.vy);
    if (speed < 1e-6) return;
    const k = (exact ?? Math.min(max, speed)) / speed;
    d.vx *= k;
    d.vy *= k;
  }

  /** Ângulo da mira enquanto segura: mexer para o lado gira a mira. */
  aimOf(d: Disc): number {
    const { by, x0 } = d.held!;
    const side = clamp((this.shape.toLocal(by, this.mallets[by]).x - x0) / 20, -1, 1) * D.grip.aimDeg * (Math.PI / 180);
    return this.angle(by, -Math.PI / 2 + side);
  }

  /** Ângulo visto por um jogador, na mesa. */
  private angle(id: number, local: number) {
    return local + (this.shape.seats[id].turn * Math.PI) / 2;
  }

  private stepHeld(d: Disc, inputs: readonly DiscInput[], dt: number) {
    const h = d.held!;
    const m = this.mallets[h.by];
    const a = this.aimOf(d);
    const R = D.disc.radius + D.mallet.radius + 0.5;
    const at = this.shape.toLocal(h.by, { x: m.x + Math.cos(a) * R, y: m.y + Math.sin(a) * R });
    // Não sai por uma borda fechada.
    const open = this.shape.open(h.by);
    const [ew, eh] = [this.shape.width / 2 - D.disc.radius, this.shape.height / 2 - D.disc.radius];
    Object.assign(d, this.shape.toGlobal(h.by, clamp(at.x, open.left ? -Infinity : -ew, open.right ? Infinity : ew), Math.max(at.y, open.top ? -Infinity : -eh)));
    d.seat = h.by;
    h.time += dt;
    if (inputs[h.by]?.grip && h.time < D.grip.hold) return;
    d.held = null;
    m.gripCooldown = D.grip.cooldown;
    d.vx = Math.cos(a) * D.grip.speed;
    d.vy = Math.sin(a) * D.grip.speed;
    d.touch = 0.2;
    this.rally++;
    this.shoot(d, h.by, 1, false);
  }

  /** Para onde vai o disco parado: o gol rival, no canto oposto ao lado em que está a raquete. */
  stopAim(d: Disc): number {
    const { by } = d.stopped!;
    const rivals = this.mallets.flatMap((m, i) => (m.out || this.allies(i, by) ? [] : [i]));
    // Prefere quem está de frente; entre iguais, o gol mais perto da linha do disco.
    const { shape } = this;
    const front = rivals.filter((i) => (shape.seats[i].turn - shape.seats[by].turn + 4) % 4 === 2);
    const off = (i: number) => (front.length ? Math.abs(shape.toLocal(i, d).x) : Math.hypot(shape.goal(i).x - d.x, shape.goal(i).y - d.y));
    const goal = (front.length ? front : rivals).sort((a, b) => off(a) - off(b))[0] ?? 0;
    const lean = clamp(shape.toLocal(by, this.mallets[by]).x / 30, -1, 1) * (D.goal / 2 - D.disc.radius - 1);
    // Mexer a raquete para a direita mira à direita de quem joga.
    const same = shape.dirToGlobal(by, 1, 0);
    const across = shape.dirToLocal(goal, same.x, same.y).x || 1;
    const to = shape.toGlobal(goal, lean * Math.sign(across), shape.height / 2);
    return Math.atan2(to.y - d.y, to.x - d.x);
  }

  private stepStopped(d: Disc, dt: number) {
    const s = d.stopped!;
    if ((s.time += dt) < D.stop.time) return;
    const a = this.stopAim(d);
    d.stopped = null;
    d.vx = Math.cos(a) * D.stop.speed;
    d.vy = Math.sin(a) * D.stop.speed;
    d.touch = 0.15;
    this.events.push({ type: 'launch', by: s.by, x: d.x, y: d.y });
  }

  private vanish(d: Disc) {
    this.discs = this.discs.filter((o) => o !== d);
    this.events.push({ type: 'poof', x: d.x, y: d.y });
  }

  /** Disco quase parado fora do alcance de todos volta ao jogo sozinho. */
  private unstick(d: Disc, dt: number) {
    const speed = Math.hypot(d.vx, d.vy);
    // No celular de quem já saiu ninguém devolve: a mesa inclina para um vivo.
    if (speed < 130 && this.mallets.some((m, i) => m.out && d.seat === i)) {
      const to = this.mallets.map((m, i) => ({ m, i })).filter(({ m }) => !m.out).sort((a, b) => Math.hypot(a.m.x - d.x, a.m.y - d.y) - Math.hypot(b.m.x - d.x, b.m.y - d.y))[0];
      const dist = Math.hypot(to.m.x - d.x, to.m.y - d.y) || 1;
      d.vx += ((to.m.x - d.x) / dist) * 150 * dt;
      d.vy += ((to.m.y - d.y) / dist) * 150 * dt;
    }
    // Parado em cima da moldura: escorrega para dentro de uma tela.
    if (speed < 40) {
      const { width, height } = this.shape;
      const at = this.shape.toLocal(d.seat, d);
      const edge = D.disc.radius + 1;
      const px = Math.abs(at.x) > width / 2 - edge ? -Math.sign(at.x) : 0;
      const py = at.y < -height / 2 + edge ? 1 : 0;
      const push = this.shape.dirToGlobal(d.seat, px, py);
      d.vx += push.x * 120 * dt;
      d.vy += push.y * 120 * dt;
    }
  }

  private goal(on: number, d: Disc) {
    const team = this.mode === 'equipes';
    // No todos contra todos, o crédito é de quem bateu por último.
    const by = team ? 1 - (on % 2) : d.last >= 0 && d.last !== on ? d.last : -1;
    this.discs = this.discs.filter((o) => o !== d);
    this.charge(on, D.energy.conceded);
    if (team) this.score[by]++;
    else {
      this.score[on]--;
      if (by >= 0) this.charge(by, D.energy.conceded);
    }
    const last = this.real().length === 0;
    this.events.push({ type: 'goal', by, on, x: d.x, y: d.y, last });
    if (!team && this.score[on] === 0) {
      this.mallets[on].out = true;
      this.events.push({ type: 'out', player: on });
    }
    const alive = this.mallets.flatMap((m, i) => (m.out ? [] : [i]));
    if (team ? this.score[by] >= D.goalsToWin : alive.length === 1) {
      this.winner = team ? by : alive[0];
      this.discs = [];
      this.target = null;
      this.events.push({ type: 'end', winner: this.winner });
      return;
    }
    // Com outro disco em jogo, a partida nem para.
    if (!last) return;
    this.target = null;
    this.serveTo = this.mallets[on].out ? alive[Math.floor(this.rng() * alive.length)] : on;
    this.pause = D.pause.goal;
    this.placeDisc();
  }
}

const along = (s: Seam, t: number) => ({ x: s.x + s.tx * s.length * t, y: s.y + s.ty * s.length * t });

export type DiscLevel = 'facil' | 'normal' | 'dificil';
const BOT: Record<DiscLevel, { speed: number; react: number; error: number; swing: number; skill: number }> = {
  facil: { speed: 0.2, react: 0.36, error: 12, swing: 0.45, skill: 0.25 },
  normal: { speed: 0.33, react: 0.22, error: 8.5, swing: 0.65, skill: 0.6 },
  dificil: { speed: 0.5, react: 0.14, error: 5.5, swing: 0.9, skill: 1 },
};

/** Computador: defende na linha do disco, ataca quando ele está ao alcance e usa as habilidades. */
export class DiscBot {
  private readonly rng: Rng;
  private readonly p: (typeof BOT)[DiscLevel];
  private timer = 0;
  private abilityTimer = 2;
  private seen = { x: 0, y: 0, vx: 0, vy: 0 };
  /** Discos falsos que ele já percebeu ou engoliu. */
  private readonly judged = new Map<number, boolean>();
  private wobble = 0;
  private striking = 0;
  private side = 0;
  private gripFor = 0;
  private at: { x: number; y: number };

  constructor(private readonly id: number, level: DiscLevel, seed: number) {
    this.rng = makeRng(seed);
    this.p = BOT[level];
    this.at = { x: 0, y: 21 };
  }

  think(w: DiscWorld, dt = 1 / D.tickRate): DiscInput {
    const { shape } = w;
    const { width, height } = shape;
    const me = shape.toLocal(this.id, w.mallets[this.id]);
    // Tudo visto por ele: o próprio gol fica embaixo, em `home`.
    const home = height / 2;
    const open = shape.open(this.id);
    const lo = open.left ? -width * 1.5 : -width / 2;
    const hi = open.right ? width * 1.5 : width / 2;
    const local = (d: Disc) => ({ ...shape.toLocal(this.id, d), ...(({ x, y }) => ({ vx: x, vy: y }))(shape.dirToLocal(this.id, d.vx, d.vy)) });
    const inColumn = (x: number) => Math.abs(x) < width / 2 + D.gap;
    const danger = (d: Disc) => { const p = local(d); return home - p.y - (p.vy > 0 ? 40 : 0) + (inColumn(p.x) ? 0 : 70); };
    const fooled = (d: Disc) => {
      if (!this.judged.has(d.id)) this.judged.set(d.id, this.rng() > this.p.skill * 0.6);
      return this.judged.get(d.id)!;
    };
    const disc = w.discs.filter((d) => !d.fake || (!w.allies(d.last, this.id) && fooled(d))).sort((a, b) => danger(a) - danger(b))[0];
    this.timer -= dt;
    if (disc && disc.hidden <= 0 && this.timer <= 0) {
      this.timer = this.p.react * (0.6 + this.rng() * 0.8);
      this.seen = local(disc);
      // Quanto mais rápido o disco, mais ele erra a posição.
      this.wobble = (this.rng() - 0.5) * 2 * this.p.error * (0.5 + Math.hypot(disc.vx, disc.vy) / 160);
      if (!disc.held) this.side = (this.rng() - 0.5) * 2;
    } else {
      this.seen.x += this.seen.vx * dt;
      this.seen.y += this.seen.vy * dt;
      if (this.seen.x < lo + 4 || this.seen.x > hi - 4) this.seen.vx *= -1;
    }
    const s = this.seen;
    const mineSide = s.y > -height / 2 && inColumn(s.x);
    const coming = s.vy > 20;
    // Bateu: volta para casa em vez de perseguir o disco que já saiu.
    if (s.vy < -60) this.striking = 0;
    let goal = { x: clamp(s.x, -26, 26) * 0.5 + this.wobble * 0.4, y: home - 15 };
    let speed = this.p.speed;

    const heldByMe = disc?.held?.by === this.id;
    if (heldByMe) {
      this.gripFor -= dt;
      goal = { x: disc.held!.x0 + this.side * 24, y: me.y };
    } else if (mineSide && w.pause <= 0) {
      const behind = me.y - s.y > 5;
      const slow = Math.hypot(s.vx, s.vy) < 130;
      if (behind && coming && !slow) {
        // Intercepta onde o disco vai cruzar a linha de defesa, contando os quiques.
        const t = Math.max(0, (me.y - s.y) / s.vy);
        const from = lo + D.disc.radius;
        const span = hi - lo - 2 * D.disc.radius;
        let x = (s.x - from + s.vx * t) % (2 * span);
        if (x < 0) x += 2 * span;
        const cross = (x > span ? 2 * span - x : x) + from;
        // Fora da boca do gol a parede defende: basta fechar o ângulo.
        goal = { x: clamp(cross, -23, 23) + this.wobble, y: home - 13 };
        if (t < 0.1 && Math.abs(cross - me.x) < 6 && this.rng() < this.p.skill * 0.15) this.striking = 0.1;
        speed *= 1.5;
      } else if (behind && !(s.vy < -60) && home - s.y < height - 8) {
        // Entra por trás do disco, um pouco de lado, para mirar no canto.
        const near = Math.hypot(s.x - me.x, s.y - me.y) < 26 && Math.abs(s.x - me.x) < 6;
        if (near) this.striking = 0.2;
        goal = { x: s.x + this.wobble * 0.3 - this.side * 4.5, y: home - Math.max(8, home - s.y - 17) };
      } else if (!behind) {
        // Disco nas costas: contorna por dentro, sem empurrá-lo para o próprio gol.
        const beside = Math.abs(s.x - me.x) > 13;
        const inside = s.x < 0 ? s.x + 17 : s.x - 17;
        goal = { x: beside ? me.x : inside, y: beside ? home - 8 : me.y };
        speed *= 1.5;
      }
    }
    if (this.striking > 0 && !heldByMe) {
      this.striking -= dt;
      goal = { x: s.x - this.side * 4.5, y: s.y - 6 };
      speed = this.p.swing;
    }

    const reach = D.mallet.speed * speed * dt;
    const dist = Math.hypot(goal.x - this.at.x, goal.y - this.at.y);
    const k = dist > reach ? reach / dist : 1;
    this.at = { x: this.at.x + (goal.x - this.at.x) * k, y: this.at.y + (goal.y - this.at.y) * k };
    this.at.x = clamp(this.at.x, -width / 2 + D.mallet.radius, width / 2 - D.mallet.radius);

    if (!heldByMe && this.gripFor <= 0 && mineSide && this.rng() < this.p.skill * dt * 0.5) this.gripFor = 0.6;
    return { target: shape.toGlobal(this.id, this.at.x, this.at.y), grip: this.gripFor > 0, use: this.pickAbility(w, disc, mineSide, coming, dt) };
  }

  private pickAbility(w: DiscWorld, disc: Disc | undefined, mineSide: boolean, coming: boolean, dt: number): 0 | 1 | null {
    this.abilityTimer -= dt;
    if (this.abilityTimer > 0 || !disc) return null;
    this.abilityTimer = 0.4 + (1 - this.p.skill) * 2;
    const me = w.mallets[this.id];
    const fits: Record<Ability, boolean> = {
      canhao: mineSide && !coming, fantasma: mineSide && !coming, muralha: coming,
      duplo: !mineSide, ima: mineSide && !coming, gelo: !mineSide || !coming,
      ilusao: mineSide && !coming, parar: coming, turbo: mineSide,
    };
    const i = me.abilities.findIndex((a) => me.energy >= ABILITIES[a].cost && fits[a]);
    return i < 0 ? null : (i as 0 | 1);
  }
}
