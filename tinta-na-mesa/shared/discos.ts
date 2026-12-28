import { clamp } from './geometry';
import { makeRng, type Rng } from './rng';

/** Números do modo de discos. Distâncias em unidades de mundo, tempos em segundos. */
export const DISCOS = {
  tickRate: 120,
  width: 90,
  /** Comprimento da metade de cada celular e vão da moldura entre elas. */
  half: 86,
  gap: 5,
  goal: 40,
  goalsToWin: 7,
  disc: { radius: 4.4, restitution: 0.93, drag: 0.1, baseMax: 200, maxPerHit: 12, topMax: 330 },
  mallet: { radius: 7.6, speed: 460 },
  /** Curva: quanto a batida de raspão vira efeito, e em quanto tempo ele passa. */
  spin: { gain: 0.012, max: 2.1, decay: 1.1 },
  /** Batida perfeita: raquete indo de encontro a um disco que já vinha rápido. */
  perfect: { incoming: 85, mallet: 120, boost: 1.22 },
  grip: { hold: 1, cooldown: 3, speed: 215, aimDeg: 58 },
  energy: { max: 100, perSecond: 2.5, hit: 7, perfect: 20, target: 34, conceded: 20 },
  target: { every: 11, life: 7, radius: 6 },
  pause: { goal: 1.5, start: 1.2 },
} as const;

export const ABILITIES = {
  canhao: { name: 'Canhão', cost: 60, text: 'A próxima batida sai muito mais rápida.' },
  fantasma: { name: 'Fantasma', cost: 55, text: 'O disco some ao cruzar a moldura.' },
  muralha: { name: 'Muralha', cost: 60, text: 'Uma barreira salva seu gol uma vez.' },
  duplo: { name: 'Disco duplo', cost: 85, text: 'O disco vira dois por 6 segundos.' },
  ima: { name: 'Ímã', cost: 45, text: 'Puxa o disco para a sua raquete.' },
  gelo: { name: 'Gelo', cost: 60, text: 'Deixa a raquete rival lenta por 2 segundos.' },
} as const;
export type Ability = keyof typeof ABILITIES;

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
  cannon: boolean; ghost: boolean;
  /** Tempo que resta de cada efeito. */
  wall: number; magnet: number; frozen: number;
  gripCooldown: number;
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
  /** Cópia do disco duplo: some quando acaba. */
  life: number;
  held: { by: number; time: number; x0: number } | null;
  cannon: boolean;
  /** Evita contar a mesma batida em passos seguidos. */
  touch: number;
}

export type DiscEvent =
  | { type: 'hit'; by: number; x: number; y: number; power: number; perfect: boolean; cannon: boolean }
  | { type: 'wall'; x: number; y: number; power: number }
  | { type: 'goal'; by: number; x: number }
  | { type: 'save'; by: number; x: number; y: number }
  | { type: 'ability'; by: number; ability: Ability }
  | { type: 'grab'; by: number }
  | { type: 'target'; by: number; x: number; y: number }
  | { type: 'end'; winner: number };

const D = DISCOS;
export const DISC_LENGTH = 2 * D.half + D.gap;
const MID = DISC_LENGTH / 2;
const CX = D.width / 2;

/** Direção do gol adversário: o jogador 0 fica embaixo e ataca para cima. */
export const forward = (player: number) => (player === 0 ? -1 : 1);
export const goalY = (player: number) => (player === 0 ? DISC_LENGTH : 0);

export class DiscWorld {
  readonly mallets: Mallet[];
  discs: Disc[] = [];
  score = [0, 0];
  winner: number | null = null;
  target: { x: number; life: number } | null = null;
  /** Batidas desde a última saída: o jogo acelera com elas. */
  rally = 0;
  /** Contagem antes de o disco poder ser jogado. */
  pause: number = D.pause.start;
  private serveTo = 0;
  private targetTimer: number = D.target.every;
  private nextId = 1;
  private readonly rng: Rng;
  private events: DiscEvent[] = [];

  constructor(abilities: [Ability, Ability][], seed: number) {
    this.rng = makeRng(seed);
    this.mallets = [0, 1].map((p) => ({
      x: CX, y: goalY(p) + forward(p) * 22, vx: 0, vy: 0, energy: 0, abilities: abilities[p],
      cannon: false, ghost: false, wall: 0, magnet: 0, frozen: 0, gripCooldown: 0,
    }));
    this.serveTo = this.rng() < 0.5 ? 0 : 1;
    this.placeDisc();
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
    for (const d of [...this.discs]) this.stepDisc(d, inputs, dt);
    return this.events;
  }

  private placeDisc() {
    const y = MID - forward(this.serveTo) * (D.gap / 2 + 24);
    this.discs = [this.newDisc(CX, y)];
    this.rally = 0;
  }

  private newDisc(x: number, y: number): Disc {
    return {
      id: this.nextId++, x, y, vx: 0, vy: 0, prevX: x, prevY: y, spin: 0, last: -1, ghostBy: -1,
      hidden: 0, life: Infinity, held: null, cannon: false, touch: 0,
    };
  }

  private stepMallet(m: Mallet, id: number, input: DiscInput, dt: number) {
    const [x0, y0] = [m.x, m.y];
    if (input.target) {
      const dx = input.target.x - m.x;
      const dy = input.target.y - m.y;
      const dist = Math.hypot(dx, dy);
      const reach = D.mallet.speed * (m.frozen > 0 ? 0.3 : 1) * dt;
      const k = dist > reach ? reach / dist : 1;
      m.x += dx * k;
      m.y += dy * k;
    }
    const r = D.mallet.radius;
    m.x = clamp(m.x, r, D.width - r);
    // Cada raquete fica no próprio celular.
    m.y = id === 0 ? clamp(m.y, D.half + D.gap + r, DISC_LENGTH - r) : clamp(m.y, r, D.half - r);
    // Velocidade suavizada: o dedo chega aos saltos e a batida não pode depender disso.
    const blend = Math.min(1, dt * 40);
    m.vx += ((m.x - x0) / dt - m.vx) * blend;
    m.vy += ((m.y - y0) / dt - m.vy) * blend;

    for (const k of ['wall', 'magnet', 'frozen', 'gripCooldown'] as const) m[k] = Math.max(0, m[k] - dt);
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
    if (m.energy < cost || this.pause > 0) return;
    if ((ability === 'canhao' && m.cannon) || (ability === 'fantasma' && m.ghost) || (ability === 'muralha' && m.wall > 0)) return;
    if (ability === 'duplo') {
      if (this.discs.length > 1) return;
      const d = this.discs[0];
      const speed = Math.max(90, Math.hypot(d.vx, d.vy));
      const a = d.vx || d.vy ? Math.atan2(d.vy, d.vx) : Math.PI / 2 * forward(id);
      const twin = this.newDisc(d.x, d.y);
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
    if (ability === 'gelo') this.mallets[1 - id].frozen = 2;
    m.energy -= cost;
    this.events.push({ type: 'ability', by: id, ability });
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
    this.target = { x: 14 + this.rng() * (D.width - 28), life: D.target.life };
  }

  private stepDisc(d: Disc, inputs: readonly DiscInput[], dt: number) {
    d.prevX = d.x;
    d.prevY = d.y;
    d.touch = Math.max(0, d.touch - dt);
    if (d.life !== Infinity && (d.life -= dt) <= 0 && this.discs.length > 1) {
      this.discs = this.discs.filter((o) => o !== d);
      return;
    }
    if (d.held) return this.stepHeld(d, inputs, dt);

    const wasY = d.y;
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
      if (m.magnet <= 0 || (d.y > MID) !== (i === 0)) return;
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
      this.mallets.forEach((m, id) => this.collide(d, m, id, inputs[id] ?? DISC_IDLE));
      if (d.held) return;
    }

    if ((wasY - MID) * (d.y - MID) <= 0 && wasY !== d.y) this.crossed(d);
    if (d.hidden > 0) d.hidden -= dt;
    this.unstick(d, dt);
  }

  /** O disco passou pela moldura. */
  private crossed(d: Disc) {
    if (d.ghostBy >= 0) {
      d.hidden = 0.5;
      d.ghostBy = -1;
    }
    if (this.target && d.last >= 0 && Math.abs(d.x - this.target.x) < D.target.radius + D.disc.radius) {
      this.charge(d.last, D.energy.target);
      this.events.push({ type: 'target', by: d.last, x: this.target.x, y: MID });
      this.target = null;
    }
  }

  /** Paredes e gols; devolve true se saiu gol. */
  private walls(d: Disc): boolean {
    const r = D.disc.radius;
    const e = D.disc.restitution;
    const bounce = (power: number) => {
      if (power > 25) this.events.push({ type: 'wall', x: d.x, y: d.y, power });
    };
    if (d.x < r || d.x > D.width - r) {
      d.x = clamp(d.x, r, D.width - r);
      bounce(Math.abs(d.vx));
      d.vx = Math.abs(d.vx) * e * (d.x < CX ? 1 : -1);
      d.spin *= 0.4;
    }
    for (const owner of [0, 1]) {
      const line = goalY(owner);
      const inward = forward(owner);
      // Distância do disco até a linha de fundo, positiva dentro da mesa.
      const depth = (d.y - line) * inward;
      const mouth = Math.abs(d.x - CX) < D.goal / 2 - r * 0.35;
      if (depth >= r) continue;
      if (mouth && this.mallets[owner].wall > 0) {
        this.mallets[owner].wall = 0;
        this.events.push({ type: 'save', by: owner, x: d.x, y: line });
        d.y = line + inward * r;
        d.vy = inward * Math.max(120, Math.abs(d.vy) * e);
        return false;
      }
      if (!mouth && depth > -r * 0.5) {
        bounce(Math.abs(d.vy));
        d.y = line + inward * r;
        d.vy = inward * Math.abs(d.vy) * e;
        d.spin *= 0.4;
        continue;
      }
      // Dentro da boca, as traves seguram dos lados.
      d.x = clamp(d.x, CX - D.goal / 2 + r * 0.35, CX + D.goal / 2 - r * 0.35);
      if (depth < -r) {
        this.goal(1 - owner, d.x);
        return true;
      }
    }
    return false;
  }

  private collide(d: Disc, m: Mallet, id: number, input: DiscInput) {
    const R = D.disc.radius + D.mallet.radius;
    let nx = d.x - m.x;
    let ny = d.y - m.y;
    const dist = Math.hypot(nx, ny);
    if (input.grip && m.gripCooldown === 0 && dist < R + 2.5) {
      d.held = { by: id, time: 0, x0: m.x };
      d.vx = d.vy = d.spin = 0;
      d.last = id;
      d.hidden = 0;
      this.events.push({ type: 'grab', by: id });
      return;
    }
    if (dist >= R) return;
    if (dist < 1e-6) [nx, ny] = [0, forward(id)];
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
    let speed = Math.min(this.maxSpeed, Math.hypot(d.vx, d.vy)) * boost;
    if (cannon && speed > 40) speed = Math.max(300, speed * 1.6);
    this.limit(d, 0, Math.min(430, speed));
    if (cannon && speed > 40) m.cannon = false;
    d.cannon = cannon;
    if (m.ghost) {
      m.ghost = false;
      d.ghostBy = id;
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
    const side = clamp((this.mallets[by].x - x0) / 20, -1, 1) * D.grip.aimDeg * (Math.PI / 180);
    return by === 0 ? -Math.PI / 2 + side : Math.PI / 2 - side;
  }

  private stepHeld(d: Disc, inputs: readonly DiscInput[], dt: number) {
    const h = d.held!;
    const m = this.mallets[h.by];
    const a = this.aimOf(d);
    const R = D.disc.radius + D.mallet.radius + 0.5;
    d.x = clamp(m.x + Math.cos(a) * R, D.disc.radius, D.width - D.disc.radius);
    d.y = m.y + Math.sin(a) * R;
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

  /** Disco quase parado fora do alcance de todos volta ao jogo sozinho. */
  private unstick(d: Disc, dt: number) {
    const speed = Math.hypot(d.vx, d.vy);
    const inGap = Math.abs(d.y - MID) < D.gap / 2 + D.disc.radius + 1;
    if (inGap && speed < 40) {
      d.vy += (d.y > MID || (d.y === MID && this.rng() < 0.5) ? 1 : -1) * 120 * dt;
    }
  }

  private goal(by: number, x: number) {
    this.score[by]++;
    this.charge(1 - by, D.energy.conceded);
    this.events.push({ type: 'goal', by, x });
    this.target = null;
    if (this.score[by] >= D.goalsToWin) {
      this.winner = by;
      this.discs = [];
      this.events.push({ type: 'end', winner: by });
      return;
    }
    this.serveTo = 1 - by;
    this.pause = D.pause.goal;
    this.placeDisc();
  }
}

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
  private seen = { x: CX, y: MID, vx: 0, vy: 0 };
  private wobble = 0;
  private striking = 0;
  private side = 0;
  private gripFor = 0;
  private at: { x: number; y: number };

  constructor(private readonly id: number, level: DiscLevel, seed: number) {
    this.rng = makeRng(seed);
    this.p = BOT[level];
    this.at = { x: CX, y: goalY(id) + forward(id) * 22 };
  }

  think(w: DiscWorld, dt = 1 / D.tickRate): DiscInput {
    const me = w.mallets[this.id];
    const f = forward(this.id);
    const home = goalY(this.id);
    const danger = (d: Disc) => (d.y - home) * f - (d.vy * f < 0 ? 40 : 0);
    const disc = [...w.discs].sort((a, b) => danger(a) - danger(b))[0];
    this.timer -= dt;
    if (disc && disc.hidden <= 0 && this.timer <= 0) {
      this.timer = this.p.react * (0.6 + this.rng() * 0.8);
      this.seen = { x: disc.x, y: disc.y, vx: disc.vx, vy: disc.vy };
      // Quanto mais rápido o disco, mais ele erra a posição.
      this.wobble = (this.rng() - 0.5) * 2 * this.p.error * (0.5 + Math.hypot(disc.vx, disc.vy) / 160);
      if (!disc.held) this.side = (this.rng() - 0.5) * 2;
    } else {
      this.seen.x += this.seen.vx * dt;
      this.seen.y += this.seen.vy * dt;
      if (this.seen.x < 4 || this.seen.x > D.width - 4) this.seen.vx *= -1;
    }
    const s = this.seen;
    const mineSide = (s.y - MID) * f < -D.gap / 2;
    const coming = s.vy * f < -20;
    // Bateu: volta para casa em vez de perseguir o disco que já saiu.
    if (s.vy * f > 60) this.striking = 0;
    let goal = { x: CX + clamp(s.x - CX, -26, 26) * 0.5 + this.wobble * 0.4, y: home + f * 15 };
    let speed = this.p.speed;

    const heldByMe = disc?.held?.by === this.id;
    if (heldByMe) {
      this.gripFor -= dt;
      goal = { x: disc.held!.x0 + this.side * 24, y: me.y };
    } else if (mineSide && w.pause <= 0) {
      const behind = (s.y - me.y) * f > 5;
      const slow = Math.hypot(s.vx, s.vy) < 130;
      if (behind && coming && !slow) {
        // Intercepta onde o disco vai cruzar a linha de defesa, contando os quiques.
        const t = Math.max(0, (me.y - s.y) / s.vy);
        const span = D.width - 2 * D.disc.radius;
        let x = (s.x - D.disc.radius + s.vx * t) % (2 * span);
        if (x < 0) x += 2 * span;
        const cross = (x > span ? 2 * span - x : x) + D.disc.radius;
        // Fora da boca do gol a parede defende: basta fechar o ângulo.
        goal = { x: clamp(cross, CX - 23, CX + 23) + this.wobble, y: home + f * 13 };
        if (t < 0.1 && Math.abs(cross - me.x) < 6 && this.rng() < this.p.skill * 0.15) this.striking = 0.1;
        speed *= 1.5;
      } else if (behind && !(s.vy * f > 60) && (s.y - home) * f < 78) {
        // Entra por trás do disco, um pouco de lado, para mirar no canto.
        const near = Math.hypot(s.x - me.x, s.y - me.y) < 26 && Math.abs(s.x - me.x) < 6;
        if (near) this.striking = 0.2;
        goal = { x: s.x + this.wobble * 0.3 - this.side * 4.5, y: Math.max(8, (s.y - home) * f - 17) * f + home };
      } else if (!behind) {
        // Disco nas costas: contorna por dentro, sem empurrá-lo para o próprio gol.
        const beside = Math.abs(s.x - me.x) > 13;
        const inside = s.x < CX ? s.x + 17 : s.x - 17;
        goal = { x: beside ? me.x : inside, y: beside ? home + f * 8 : me.y };
        speed *= 1.5;
      }
    }
    if (this.striking > 0 && !heldByMe) {
      this.striking -= dt;
      goal = { x: s.x - this.side * 4.5, y: s.y + f * 6 };
      speed = this.p.swing;
    }

    const reach = D.mallet.speed * speed * dt;
    const dist = Math.hypot(goal.x - this.at.x, goal.y - this.at.y);
    const k = dist > reach ? reach / dist : 1;
    this.at = { x: this.at.x + (goal.x - this.at.x) * k, y: this.at.y + (goal.y - this.at.y) * k };
    this.at.x = clamp(this.at.x, D.mallet.radius, D.width - D.mallet.radius);

    if (!heldByMe && this.gripFor <= 0 && mineSide && this.rng() < this.p.skill * dt * 0.5) this.gripFor = 0.6;
    return { target: { ...this.at }, grip: this.gripFor > 0, use: this.pickAbility(w, disc, mineSide, coming, dt) };
  }

  private pickAbility(w: DiscWorld, disc: Disc | undefined, mineSide: boolean, coming: boolean, dt: number): 0 | 1 | null {
    this.abilityTimer -= dt;
    if (this.abilityTimer > 0 || !disc) return null;
    this.abilityTimer = 0.4 + (1 - this.p.skill) * 2;
    const me = w.mallets[this.id];
    const fits: Record<Ability, boolean> = {
      canhao: mineSide && !coming, fantasma: mineSide && !coming, muralha: coming,
      duplo: !mineSide, ima: mineSide && !coming, gelo: !mineSide || !coming,
    };
    const i = me.abilities.findIndex((a) => me.energy >= ABILITIES[a].cost && fits[a]);
    return i < 0 ? null : (i as 0 | 1);
  }
}
