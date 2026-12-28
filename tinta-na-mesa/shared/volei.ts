import { NEUTRAL, TRAITS, type Traits } from './atletas';
import { clamp } from './geometry';
import { makeRng, type Rng } from './rng';

/**
 * Vôlei. Medidas em metros e segundos. A rede fica em y = 0: o lado 0 joga em y > 0 e o lado 1 em
 * y < 0, então cada celular é um pedaço da quadra e a junção entre eles é a rede.
 */
export const VOLEI = {
  tickRate: 60,
  /** Largura da quadra por formato: 1 contra 1 e 2 contra 2. */
  width: { 1: 5.4, 2: 9 },
  depth: 8,
  netHeight: 2.2,
  ballRadius: 0.13,
  pointsToWin: 7,
  gravity: 8.5,
  player: { speed: 5.7, accel: 16, reach: 1.05, back: 1.9 },
  /** Altura ideal de cada toque. */
  contact: { manchete: 1, levantamento: 2.15, ataque: 2.95, saque: 2.6 },
  /** Meia janela de tempo: dentro da primeira é perfeito, da segunda é bom, depois é fraco. */
  window: { perfect: 0.075, good: 0.18, early: 0.55 },
  jump: { gravity: 14, height: 0.88, block: 0.75, reach: 2.25 },
  /** Pular tanto tempo antes da bola deixa o ataque no ponto mais alto. */
  jumpLead: 0.35,
  dive: { speed: 8.6, time: 0.34, recover: 0.5, reach: 1.15 },
  spike: { fraco: 8.5, bom: 12, perfeito: 15, forte: 18.5 },
  /** Câmera lenta durante o salto de quem ataca, para dar tempo de mirar. */
  slowmo: 0.5,
  /** Entre aparelhos a bola chega atrasada: quem defende um ataque ganha este ritmo mais lento. */
  relief: 0.6,
  /** Segurar carrega: segundos até encher, e quanto o ataque cheio fica mais rápido. */
  charge: { attack: 0.7, block: 0.6, speed: 0.2 },
  /**
   * Bloqueio: zona perto da rede, instante ideal de soltar (antes do toque do rival), tempo de voo em que as mãos
   * estão no alto, e folga. Três méritos somam força: estar na frente da bola, saltar na hora e estar carregado.
   */
  guard: { half: 0.56, center: 0.34, zone: 1.8, lead: 0.25, top: 0.32, slack: 0.13, slowmo: 0.65 },
  tapSec: 0.2,
  pause: { point: 2.3 },
} as const;

export type Format = 1 | 2;
export type Grade = 'perfeito' | 'bom' | 'fraco';
export type TouchKind = 'manchete' | 'levantamento' | 'ataque' | 'saque';

/** Tudo o que um aparelho envia. O arrasto está nas direções da quadra, não da tela. */
export interface VolleyInput {
  held: boolean;
  /** Bordas desde o último passo. */
  down: boolean;
  up: boolean;
  dx: number;
  dy: number;
  /** Segundo dedo. */
  tap: boolean;
}
export const VOLLEY_IDLE: VolleyInput = { held: false, down: false, up: false, dx: 0, dy: 0, tap: false };

export type Pose = 'livre' | 'manchete' | 'levantamento' | 'salto' | 'ataque' | 'bloqueio' | 'mergulho' | 'saque' | 'lancando' | 'festa' | 'triste';

export interface Athlete {
  id: number;
  side: 0 | 1;
  lane: number;
  human: boolean;
  x: number; y: number; z: number;
  prevX: number; prevY: number; prevZ: number;
  vx: number; vy: number; vz: number;
  pose: Pose;
  /** Tempo na pose atual. */
  poseT: number;
  /** Mira do ataque ou saque, de -1 a 1 (lado) e -1 (curta) a 1 (funda). */
  aimX: number; aimY: number;
  /** Quanto da corrida automática vale na defesa, e atraso para reagir. */
  assist: number; react: number;
  press: { mode: 'campo' | 'ataque' | 'saque'; clock: number; real: number } | null;
  request: { clock: number; swipe: { x: number; y: number } | null; auto: boolean } | null;
  manual: boolean;
  /** Dedo já apertado (ou toque rápido) à espera da hora de saltar. */
  hop: 'segura' | 'auto' | null;
  diveX: number; diveY: number;
  /** Força guardada enquanto segura, de 0 a 1. */
  charge: number;
  stats: { points: number; perfects: number; digs: number; blocks: number };
}

export interface Ball {
  x: number; y: number; z: number;
  prevX: number; prevY: number; prevZ: number;
  vx: number; vy: number; vz: number;
  g: number;
  /** Ataque forte: três toques perfeitos seguidos. */
  power: boolean;
  /** Velocidade do golpe, para o rastro. */
  hot: number;
  /** Cor do último golpe: 0 fraco, 1 bom, 2 perfeito (dourado), 3 ataque forte (roxo). */
  aura: number;
  inHand: boolean;
}

/** O próximo toque previsto: quem, onde e em que instante. */
export interface Plan {
  player: number;
  kind: TouchKind;
  clock: number;
  x: number; y: number; z: number;
  landX: number; landY: number;
  out: boolean;
  made: number;
}

export type VolleyEvent =
  | { type: 'touch'; player: number; kind: TouchKind; grade: Grade; off: number; chain: number; over: boolean; x: number; y: number; z: number }
  | { type: 'spike'; player: number; grade: Grade; power: boolean; tip: boolean }
  | { type: 'jump'; player: number; block: boolean }
  | { type: 'dive'; player: number }
  | { type: 'toss'; player: number }
  | { type: 'block'; player: number; clean: boolean; super: boolean; off: number; x: number; z: number }
  | { type: 'full'; player: number }
  | { type: 'net'; x: number; z: number }
  | { type: 'ground'; x: number; y: number; out: boolean; speed: number }
  | { type: 'point'; side: 0 | 1; reason: 'chao' | 'fora' | 'rede' | 'bloqueio' | 'ponto-de-saque'; by: number }
  | { type: 'serve'; player: number }
  | { type: 'end'; winner: 0 | 1 };

/** Tudo o que muda durante a partida. */
export interface VolleySave {
  players: Athlete[]; ball: Ball; plan: Plan | null;
  score: [number, number]; turn: [number, number]; rng: number;
  phase: VolleyWorld['phase']; side: 0 | 1; touches: number; chain: number; server: number; clock: number;
  rally: number; winner: 0 | 1 | null; lastSide: 0 | 1; lastPlayer: number; lastOff: number; fromServe: boolean; phaseT: number;
}

export type VolleyLevel = 'facil' | 'normal' | 'dificil';
/** Ajuda para quem joga: janela de tempo, corrida automática e toque automático fraco. */
const HELP: Record<VolleyLevel, { window: number; assist: number; react: number; auto: boolean }> = {
  facil: { window: 1.45, assist: 1, react: 0.05, auto: true },
  normal: { window: 1.1, assist: 0.88, react: 0.12, auto: false },
  dificil: { window: 0.9, assist: 0.62, react: 0.2, auto: false },
};

const V = VOLEI;
/** Direção do ataque no eixo y. */
export const attackDir = (side: number) => (side === 0 ? -1 : 1);

export class VolleyWorld {
  readonly players: Athlete[] = [];
  readonly ball: Ball = { x: 0, y: 0, z: 1, prevX: 0, prevY: 0, prevZ: 1, vx: 0, vy: 0, vz: 0, g: V.gravity, power: false, hot: 0, aura: 0, inHand: true };
  readonly width: number;
  /** Habilidades de cada jogador, na ordem de `players`. */
  readonly traits: readonly Traits[];
  /** Partida entre aparelhos: compensa o atraso da rede na defesa. Tem de ser igual em todos. */
  relief = false;
  score: [number, number] = [0, 0];
  phase: 'saque' | 'jogo' | 'ponto' | 'fim' = 'saque';
  /** Lado que tem a bola agora, e toques já dados por ele. */
  side: 0 | 1 = 0;
  touches = 0;
  /** Toques perfeitos seguidos nesta posse. */
  chain = 0;
  plan: Plan | null = null;
  server = 0;
  clock = 0;
  /** Trocas de lado neste ponto. */
  rally = 0;
  winner: 0 | 1 | null = null;
  private lastSide: 0 | 1 = 0;
  private lastPlayer = 0;
  /** Diferença do último comando para o instante ideal; positivo é adiantado. */
  private lastOff = 0;
  private fromServe = false;
  private phaseT = 0;
  private turn: [number, number] = [0, 0];
  private readonly rng: Rng;
  private readonly help: (typeof HELP)[VolleyLevel];
  private events: VolleyEvent[] = [];

  constructor(readonly format: Format, humans: readonly boolean[], level: VolleyLevel, seed: number, cast: readonly number[] = []) {
    this.rng = makeRng(seed);
    this.traits = Array.from({ length: format * 2 }, (_, i) => TRAITS[cast[i]] ?? NEUTRAL);
    this.width = V.width[format];
    this.help = HELP[level];
    for (const side of [0, 1] as const) {
      for (let lane = 0; lane < format; lane++) {
        const id = this.players.length;
        const human = !!humans[id];
        this.players.push({
          id, side, lane, human, x: 0, y: 0, z: 0, prevX: 0, prevY: 0, prevZ: 0, vx: 0, vy: 0, vz: 0,
          pose: 'livre', poseT: 0, aimX: 0, aimY: 0, assist: human ? this.help.assist : 1, react: human ? this.help.react : 0.12,
          press: null, request: null, manual: false, hop: null, diveX: 0, diveY: 0, charge: 0,
          stats: { points: 0, perfects: 0, digs: 0, blocks: 0 },
        });
      }
    }
    this.side = this.rng() < 0.5 ? 0 : 1;
    this.beginServe(this.side);
    for (const p of this.players) {
      const b = this.base(p);
      if (p.id !== this.server) [p.x, p.y] = [b.x, b.y];
      [p.prevX, p.prevY] = [p.x, p.y];
    }
  }

  /** Quem está saltando para atacar (e, entre aparelhos, quem defende) desacelera o jogo inteiro. */
  get timeScale() {
    const p = this.plan && this.players[this.plan.player];
    const aiming = p?.human && p.pose === 'salto' && !p.request?.auto && this.plan!.kind === 'ataque';
    if (aiming) return V.slowmo;
    // Quem está armando o bloqueio também ganha um respiro para ler o ataque.
    if (this.plan?.kind === 'ataque' && this.timeLeft < 0.5 && this.players.some((o) => o.human && o.press && this.guarding(o))) return V.guard.slowmo;
    const digging = this.relief && p?.human && this.plan!.kind === 'manchete' && this.phase === 'jogo' && !this.fromServe && this.ball.hot > 6;
    return digging ? V.relief : 1;
  }

  /** Quanto falta para o instante ideal do próximo toque. */
  get timeLeft() {
    return this.plan ? this.plan.clock - this.clock : Infinity;
  }

  get perfectWindow() {
    return V.window.perfect * this.help.window * (this.plan ? this.traits[this.plan.player].timing : 1);
  }

  laneCenter(p: { side: number; lane: number }) {
    return this.format === 1 ? 0 : (p.lane - 0.5) * (this.width / 2);
  }

  private bounds(p: Athlete) {
    const c = this.laneCenter(p);
    const half = this.width / this.format / 2 + 0.7;
    return { min: c - half, max: c + half };
  }

  /** Posição de espera na defesa. */
  base(p: Athlete) {
    return { x: this.laneCenter(p), y: -attackDir(p.side) * 4.7 };
  }

  step(inputs: readonly VolleyInput[], real = 1 / V.tickRate): VolleyEvent[] {
    this.events = [];
    const dt = real * this.timeScale;
    this.clock += dt;
    this.phaseT += dt;
    const { ball } = this;
    [ball.prevX, ball.prevY, ball.prevZ] = [ball.x, ball.y, ball.z];
    this.players.forEach((p, i) => {
      [p.prevX, p.prevY, p.prevZ] = [p.x, p.y, p.z];
      p.poseT += dt;
      this.readInput(p, inputs[i] ?? VOLLEY_IDLE, real);
      if (p.hop && p.pose === 'livre' && this.modeOf(p) === 'ataque' && this.timeLeft <= V.jumpLead) {
        this.jump(p, false);
        if (p.hop === 'auto') p.request = { clock: this.clock, swipe: null, auto: true };
        p.hop = null;
      }
      this.gather(p, dt);
      this.move(p, inputs[i] ?? VOLLEY_IDLE, dt);
    });
    if (this.phase === 'saque' && ball.inHand) this.holdBall(inputs);
    else if (this.phase !== 'fim' || !ball.inHand) this.stepBall(dt);
    if (this.phase === 'ponto' && this.phaseT > V.pause.point) this.next();
    return this.events;
  }

  // ---------- guardar e voltar no tempo (partida entre aparelhos) ----------

  save(): VolleySave {
    return {
      players: this.players.map((p) => ({ ...p, press: p.press && { ...p.press }, request: p.request && { ...p.request, swipe: p.request.swipe && { ...p.request.swipe } }, stats: { ...p.stats } })),
      ball: { ...this.ball },
      plan: this.plan && { ...this.plan },
      score: [...this.score], turn: [...this.turn], rng: this.rng.state,
      phase: this.phase, side: this.side, touches: this.touches, chain: this.chain, server: this.server, clock: this.clock,
      rally: this.rally, winner: this.winner, lastSide: this.lastSide, lastPlayer: this.lastPlayer, lastOff: this.lastOff,
      fromServe: this.fromServe, phaseT: this.phaseT,
    };
  }

  load(s: VolleySave) {
    s.players.forEach((p, i) => Object.assign(this.players[i], p, {
      press: p.press && { ...p.press }, request: p.request && { ...p.request, swipe: p.request.swipe && { ...p.request.swipe } }, stats: { ...p.stats },
    }));
    Object.assign(this.ball, s.ball);
    this.plan = s.plan && { ...s.plan };
    this.score = [...s.score];
    this.turn = [...s.turn];
    this.rng.state = s.rng;
    const { phase, side, touches, chain, server, clock, rally, winner, lastSide, lastPlayer, lastOff, fromServe, phaseT } = s;
    Object.assign(this, { phase, side, touches, chain, server, clock, rally, winner, lastSide, lastPlayer, lastOff, fromServe, phaseT });
  }

  // ---------- comandos ----------

  private modeOf(p: Athlete): 'campo' | 'ataque' | 'saque' {
    if (this.phase === 'saque' && this.server === p.id) return 'saque';
    return this.phase === 'jogo' && this.plan?.player === p.id && this.plan.kind === 'ataque' ? 'ataque' : 'campo';
  }

  private readInput(p: Athlete, input: VolleyInput, real: number) {
    if (p.press) p.press.real += real;
    if (input.down) this.onDown(p);
    if (input.held && p.press && p.press.mode !== 'campo') this.setAim(p, input);
    if (input.up) this.onUp(p, input);
    if (input.tap) {
      if (this.modeOf(p) === 'campo') this.hitOrBlock(p, this.clock, null);
      else {
        this.onDown(p);
        this.onUp(p, { ...VOLLEY_IDLE });
      }
    }
  }

  /** Na zona da rede, com o rival armando a jogada: segurar carrega o bloqueio. */
  guarding(p: Athlete) {
    return this.phase === 'jogo' && !!this.plan && this.side !== p.side && this.touches > 0 && Math.abs(p.y) < V.guard.zone && p.pose === 'livre';
  }

  /** Onde o bloqueio encaixa: na frente do atacante, um passo para o lado que o dedo aponta. */
  private wallSpot(dx: number) {
    return this.plan!.x + clamp(dx, -1, 1) * 0.45;
  }

  private gather(p: Athlete, dt: number) {
    const attack = p.hop === 'segura' || (p.pose === 'salto' && p.press?.mode === 'ataque' && !p.request);
    const block = p.press?.mode === 'campo' && this.guarding(p);
    if (attack || block) {
      const was = p.charge;
      p.charge = Math.min(1, was + dt / (attack ? V.charge.attack : V.charge.block));
      if (was < 1 && p.charge === 1) this.events.push({ type: 'full', player: p.id });
    } else if (p.pose === 'livre' && !p.hop) p.charge = 0;
  }

  private setAim(p: Athlete, input: VolleyInput) {
    p.aimX = clamp(input.dx, -1, 1);
    p.aimY = clamp(input.dy * attackDir(p.side), -1, 1);
  }

  private onDown(p: Athlete) {
    const mode = this.modeOf(p);
    p.press = { mode, clock: this.clock, real: 0 };
    if (mode === 'campo') return;
    p.aimX = p.aimY = 0;
    if (mode === 'saque') {
      if (this.ball.inHand && this.phaseT > 0.35) this.toss(p);
      return;
    }
    // Bola já baixa: não dá mais para saltar, manda para o outro lado do chão mesmo.
    if (this.ball.vz < 0 && this.ball.z < 2.1) p.request = { clock: this.clock, swipe: null, auto: false };
    else if (p.pose === 'livre') p.hop = 'segura';
  }

  private onUp(p: Athlete, input: VolleyInput) {
    const { press } = p;
    p.press = null;
    if (!press) return;
    const quick = press.real < V.tapSec;
    const drag = Math.hypot(input.dx, input.dy);
    if (press.mode !== 'campo') {
      if (p.request) return;
      if (p.hop) {
        // Soltou antes de saltar: o jogo ataca sozinho, na direção mirada.
        if (drag > 0.05) this.setAim(p, input);
        p.hop = 'auto';
        return;
      }
      if (press.mode === 'ataque' && p.pose !== 'salto') return;
      if (press.mode === 'saque' && this.ball.inHand) return;
      if (drag > 0.05) this.setAim(p, input);
      // Toque rápido: o jogo bate sozinho no ponto certo, mas sem chegar a perfeito.
      p.request = { clock: this.clock, swipe: null, auto: quick && drag < 0.35 };
      return;
    }
    if (quick && drag < 0.35) this.hitOrBlock(p, press.clock, null);
    else if (quick && drag >= 0.55) this.flick(p, press.clock, input.dx, input.dy);
    else {
      // Soltar o dedo na hora certa também toca na bola, sem precisar levantar e tocar de novo.
      if (this.guarding(p) && this.plan!.kind === 'ataque' && this.timeLeft < 0.75) return this.jump(p, true);
      const left = this.myTime(p, this.clock);
      if (Math.abs(left) <= V.window.good * this.help.window) this.hitOrBlock(p, this.clock, null);
    }
  }

  /** Tempo até o toque ideal deste jogador; Infinity se o próximo toque não é dele. */
  private myTime(p: Athlete, clock: number) {
    return this.phase === 'jogo' && this.plan?.player === p.id ? this.plan.clock - clock : Infinity;
  }

  private hitOrBlock(p: Athlete, clock: number, swipe: { x: number; y: number } | null) {
    const left = this.myTime(p, clock);
    if (left <= V.window.early) {
      if (!p.request && p.pose !== 'mergulho') p.request = { clock, swipe, auto: false };
      return;
    }
    if (this.phase === 'jogo' && this.side !== p.side && Math.abs(p.y) < V.guard.zone && p.pose === 'livre') this.jump(p, true);
  }

  private flick(p: Athlete, clock: number, dx: number, dy: number) {
    const left = this.myTime(p, clock);
    if (left === Infinity || !this.plan) return;
    const gapX = this.plan.x - p.x;
    const gapY = this.plan.y - p.y;
    const far = Math.hypot(gapX, gapY);
    if (this.plan.kind === 'manchete' && far > 0.75 && left < 0.75 && p.pose === 'livre') {
      // O mergulho puxa um pouco para a bola quando a direção é parecida.
      const d = Math.hypot(dx, dy);
      const same = (dx * gapX + dy * gapY) / (d * far);
      const [x, y] = same > 0.4 ? [gapX / far, gapY / far] : [dx / d, dy / d];
      this.setPose(p, 'mergulho');
      [p.diveX, p.diveY] = [x, y];
      this.events.push({ type: 'dive', player: p.id });
      return;
    }
    this.hitOrBlock(p, clock, { x: clamp(dx, -1, 1), y: clamp(dy * attackDir(p.side), -1, 1) });
  }

  private setPose(p: Athlete, pose: Pose) {
    p.pose = pose;
    p.poseT = 0;
  }

  private jump(p: Athlete, block: boolean) {
    p.vz = Math.sqrt(2 * V.jump.gravity * (block ? V.jump.block + this.traits[p.id].blockHigh * 0.7 : V.jump.height));
    p.z = 0.001;
    this.setPose(p, block ? 'bloqueio' : 'salto');
    this.events.push({ type: 'jump', player: p.id, block });
  }

  // ---------- movimento ----------

  private move(p: Athlete, input: VolleyInput, dt: number) {
    const t = this.traits[p.id];
    const back = -attackDir(p.side);
    if (p.pose === 'mergulho') {
      const active = p.poseT < V.dive.time;
      const v = active ? V.dive.speed * t.dive.speed * (1 - (p.poseT / V.dive.time) * 0.45) : 0;
      [p.vx, p.vy] = [p.diveX * v, p.diveY * v];
      if (p.poseT > V.dive.time + V.dive.recover * t.dive.recover) this.setPose(p, 'livre');
    } else {
      const want = this.wanted(p, input);
      const len = Math.hypot(want.x, want.y);
      const max = V.player.speed * t.speed * (p.z > 0 ? 0.45 : 1);
      const k = len > max ? max / len : 1;
      const blend = Math.min(1, (dt * V.player.accel * (p.z > 0 ? 0.6 : 1)) / 1.4);
      p.vx += (want.x * k - p.vx) * blend;
      p.vy += (want.y * k - p.vy) * blend;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.z > 0) {
      p.vz -= V.jump.gravity * dt;
      p.z += p.vz * dt;
      if (p.z <= 0) {
        p.z = p.vz = 0;
        p.request = null;
        if (p.pose === 'salto' || p.pose === 'ataque' || p.pose === 'bloqueio') this.setPose(p, 'livre');
      }
    } else if ((p.pose === 'manchete' || p.pose === 'levantamento' || p.pose === 'saque') && p.poseT > 0.34) this.setPose(p, 'livre');
    const b = this.bounds(p);
    p.x = clamp(p.x, b.min, b.max);
    const serving = this.phase === 'saque' && this.server === p.id;
    p.y = back * clamp(p.y * back, 0.42, V.depth + (serving ? 1.2 : V.player.back));
  }

  /** Velocidade que o jogador quer: o dedo manda; sem dedo, a corrida automática ajuda. */
  private wanted(p: Athlete, input: VolleyInput): { x: number; y: number } {
    const to = (x: number, y: number, speed: number) => {
      const dx = x - p.x;
      const dy = y - p.y;
      const d = Math.hypot(dx, dy);
      // Freia ao chegar, para não passar do ponto.
      const v = Math.min(speed * V.player.speed * this.traits[p.id].speed, d * 9);
      return d < 0.02 ? { x: 0, y: 0 } : { x: (dx / d) * v, y: (dy / d) * v };
    };
    const back = -attackDir(p.side);
    if (this.phase === 'saque' && this.server === p.id) return to(this.laneCenter(p), back * (V.depth + 0.45), 1);
    if (this.phase === 'ponto' || this.phase === 'fim') return { x: 0, y: 0 };

    // Saltou para bloquear: sobe reto, sem escorregar de volta para a base.
    if (p.pose === 'bloqueio') return { x: 0, y: 0 };

    const { plan } = this;
    const mine = plan?.player === p.id && this.phase === 'jogo';
    const spot = mine ? { x: plan.x, y: plan.y + back * (plan.kind === 'ataque' ? 0.32 : 0.25) } : null;
    // Preparar e atacar são sempre automáticos: o desafio ali é o tempo e a mira.
    if (spot && plan!.kind !== 'manchete') return to(spot.x, spot.y, 1);

    const drag = Math.hypot(input.dx, input.dy);
    if (input.held && drag > 0.22 && p.press?.mode !== 'ataque') {
      p.manual = true;
      const speed = V.player.speed * this.traits[p.id].speed * Math.min(1, 0.35 + drag * 0.75);
      const v = { x: (input.dx / drag) * speed, y: (input.dy / drag) * speed };
      if (this.guarding(p) && plan!.kind === 'ataque') {
        // Na rede, o dedo escolhe o lado e o corpo encaixa sozinho na frente do atacante.
        v.x *= 0.75;
        if (Math.abs(plan!.x - p.x) < 1.3) v.x = (this.wallSpot(input.dx) - p.x) * 7;
      }
      if (spot && Math.hypot(spot.x - p.x, spot.y - p.y) < 0.9) {
        v.x += (spot.x - p.x) * 5;
        v.y += (spot.y - p.y) * 5;
      }
      return v;
    }
    if (spot) {
      if (plan!.out && p.assist < 1.01 && this.outBy(plan!) > 0.25) return { x: 0, y: 0 };
      return this.clock - plan!.made < p.react ? { x: 0, y: 0 } : to(spot.x, spot.y, p.assist);
    }
    if (this.side === p.side && this.phase === 'jogo') {
      // Companheiro de quem toca: já vai para onde a bola seguinte deve ir.
      return this.touches === 0 ? to(this.laneCenter(p), back * 2, 0.8) : to(this.laneCenter(p), back * 3, 0.8);
    }
    if (p.press && this.guarding(p) && plan!.kind === 'ataque' && Math.abs(plan!.x - p.x) < 1.8) return to(plan!.x, back * 0.6, 0.6);
    if (p.manual) return { x: 0, y: 0 };
    const b = this.base(p);
    return to(b.x, b.y, 0.75);
  }

  private outBy(q: Plan) {
    return Math.max(Math.abs(q.landX) - this.width / 2, Math.abs(q.landY) - V.depth);
  }

  // ---------- saque ----------

  private beginServe(side: 0 | 1) {
    this.side = side;
    const team = this.players.filter((p) => p.side === side);
    this.server = team[this.turn[side]++ % team.length].id;
    this.phase = 'saque';
    this.phaseT = 0;
    this.plan = null;
    this.touches = this.chain = this.rally = 0;
    Object.assign(this.ball, { inHand: true, power: false, hot: 0, aura: 0, vx: 0, vy: 0, vz: 0, g: V.gravity });
    for (const p of this.players) {
      p.request = p.press = p.hop = null;
      p.charge = 0;
      p.manual = false;
      p.z = p.vz = 0;
      this.setPose(p, 'livre');
    }
    const s = this.players[this.server];
    [s.x, s.y] = [this.laneCenter(s), -attackDir(side) * (V.depth + 0.45)];
    [s.vx, s.vy] = [0, 0];
    this.holdBall([]);
    [this.ball.prevX, this.ball.prevY, this.ball.prevZ] = [this.ball.x, this.ball.y, this.ball.z];
    this.events.push({ type: 'serve', player: this.server });
  }

  private holdBall(inputs: readonly VolleyInput[]) {
    const p = this.players[this.server];
    Object.assign(this.ball, { x: p.x + 0.28, y: p.y + attackDir(p.side) * 0.3, z: 1.15 });
    // Ninguém fica esperando para sempre.
    if (this.phaseT > 9 && inputs.length) {
      this.toss(p);
      p.request = { clock: this.clock, swipe: null, auto: true };
    }
  }

  private toss(p: Athlete) {
    const { ball } = this;
    const z0 = 1.5;
    ball.inHand = false;
    [ball.x, ball.y, ball.z] = [p.x + 0.2, p.y + attackDir(p.side) * 0.25, z0];
    const up = Math.sqrt(2 * V.gravity * (3.7 - z0));
    [ball.vx, ball.vy, ball.vz, ball.g] = [0, 0, up, V.gravity];
    p.request = null;
    this.setPose(p, 'lancando');
    const t = up / V.gravity + Math.sqrt((2 * (3.7 - V.contact.saque)) / V.gravity);
    this.plan = { player: p.id, kind: 'saque', clock: this.clock + t, x: ball.x, y: ball.y, z: V.contact.saque, landX: ball.x, landY: ball.y, out: false, made: this.clock };
    this.events.push({ type: 'toss', player: p.id });
  }

  // ---------- bola ----------

  private stepBall(dt: number) {
    const { ball } = this;
    if (ball.inHand) return;
    const wasY = ball.y;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt - (ball.g * dt * dt) / 2;
    ball.vz -= ball.g * dt;
    if (this.phase === 'jogo' || this.phase === 'ponto') this.crossNet(wasY);
    if (this.phase === 'jogo' || this.phase === 'saque') this.tryTouch();
    if (ball.z <= V.ballRadius && ball.vz < 0) this.bounce();
  }

  private crossNet(wasY: number) {
    const { ball } = this;
    if (wasY * ball.y > 0 || wasY === ball.y || ball.vy === 0) return;
    const to: 0 | 1 = ball.y > 0 ? 0 : 1;
    if (this.phase === 'jogo') {
      for (const p of this.players) {
        if (p.side !== to || p.pose !== 'bloqueio' || p.z < 0.12 || Math.abs(p.y) > 1.5) continue;
        const off = ball.x - p.x;
        const t = this.traits[p.id];
        if (Math.abs(off) > V.guard.half * t.block || ball.z > V.jump.reach + 0.14 + t.blockHigh * 0.3 + p.z || ball.z < 1.7) continue;
        const foe = this.players[this.lastPlayer];
        const late = p.poseT - V.guard.top;
        const force = Number(Math.abs(off) < V.guard.center * t.block) + Number(Math.abs(late) < V.guard.slack) + Number(p.charge >= 0.75);
        // O ataque roxo só para num bloqueio completo.
        if (ball.power && (force < 3 || p.charge < 1)) continue;
        const hard = foe.pose === 'ataque' && foe.charge >= 0.8 ? 1 : 0;
        return this.blocked(p, force === 3 && p.charge === 1 ? 'super' : force - hard >= 2 ? 'limpo' : 'raspou', late);
      }
    }
    if (ball.z < V.netHeight - 0.02) {
      ball.y = Math.sign(wasY) * 0.12;
      ball.vy *= -0.12;
      ball.vx *= 0.2;
      ball.vz = Math.min(ball.vz, 0.5);
      ball.g = V.gravity;
      ball.power = false;
      ball.hot = ball.aura = 0;
      this.plan = null;
      this.events.push({ type: 'net', x: ball.x, z: ball.z });
    }
  }

  private blocked(p: Athlete, how: 'super' | 'limpo' | 'raspou', late: number) {
    const { ball } = this;
    const clean = how !== 'raspou';
    p.stats.blocks++;
    this.lastSide = p.side;
    this.lastPlayer = p.id;
    this.events.push({ type: 'block', player: p.id, clean, super: how === 'super', off: late, x: ball.x, z: ball.z });
    ball.power = false;
    this.touches = this.chain = 0;
    ball.y = attackDir(p.side) * 0.1 * (clean ? 1 : -1);
    const spread = (this.rng() - 0.5) * 2;
    if (clean) {
      // Volta para quem atacou, rápida e curta.
      this.side = (1 - p.side) as 0 | 1;
      this.launch(clamp(ball.x + spread * 1.4, -this.width / 2 + 0.3, this.width / 2 - 0.3), attackDir(p.side) * (1.4 + this.rng() * 2.2), 0, how === 'super' ? 0.46 : 0.62);
    } else {
      // Pegou na ponta dos dedos: sobe no próprio campo e o rali continua.
      this.side = p.side;
      this.lob(clamp(ball.x + spread * 1.2, -this.width / 2 + 0.4, this.width / 2 - 0.4), -attackDir(p.side) * (2.5 + this.rng() * 2.5), V.contact.manchete, 4);
    }
    ball.hot = clean ? 9 : 0;
    ball.aura = how === 'super' ? 3 : clean ? 2 : 1;
    this.makePlan();
  }

  /** Solta a bola para chegar em (x, y, z) daqui a `t` segundos. */
  private launch(x: number, y: number, z: number, t: number, g: number = V.gravity) {
    const { ball } = this;
    ball.g = g;
    ball.vx = (x - ball.x) / t;
    ball.vy = (y - ball.y) / t;
    ball.vz = (z - ball.z + (g * t * t) / 2) / t;
  }

  /** Bola alta, que passa pelo ápice pedido antes de chegar. */
  private lob(x: number, y: number, z: number, apex: number) {
    const top = Math.max(apex, this.ball.z + 0.3, z + 0.3);
    const g = V.gravity;
    this.launch(x, y, z, Math.sqrt((2 * (top - this.ball.z)) / g) + Math.sqrt((2 * (top - z)) / g), g);
  }

  /** Manda para o outro lado o mais rápido possível sem tocar na rede. */
  private drive(x: number, y: number, speed: number, clear: number) {
    const { ball } = this;
    const dist = Math.hypot(x - ball.x, y - ball.y);
    let t = dist / speed;
    const share = Math.abs(ball.y) / Math.max(0.01, Math.abs(ball.y) + Math.abs(y));
    for (let i = 0; i < 60; i++) {
      this.launch(x, y, 0, t);
      const tn = t * share;
      if (ball.z + ball.vz * tn - (ball.g * tn * tn) / 2 >= V.netHeight + clear) break;
      t *= 1.05;
    }
  }

  private flightTime(z: number): number {
    const { vz, g, z: z0 } = this.ball;
    const inside = vz * vz + 2 * g * (z0 - z);
    return inside < 0 ? -1 : (vz + Math.sqrt(inside)) / g;
  }

  /** Prevê o próximo toque a partir do voo atual. */
  private makePlan() {
    const { ball } = this;
    const kind: TouchKind = this.touches === 0 ? 'manchete' : this.touches === 1 ? 'levantamento' : 'ataque';
    const fall = Math.max(0, this.flightTime(V.ballRadius));
    const landX = ball.x + ball.vx * fall;
    const landY = ball.y + ball.vy * fall;
    let z: number = V.contact[kind];
    let t = this.flightTime(z);
    if (t <= 0) {
      z = Math.max(0.3, ball.z * 0.6);
      t = Math.max(0, this.flightTime(z));
    }
    const x = ball.x + ball.vx * t;
    const y = ball.y + ball.vy * t;
    const team = this.players.filter((p) => p.side === this.side);
    const byLane = team.length === 1 ? team[0] : team[x < 0 ? 0 : 1];
    // Em dupla ninguém toca duas vezes seguidas: o levantamento e o ataque são do parceiro.
    const player = this.touches > 0 && team.length > 1 ? team.find((p) => p.id !== this.lastPlayer)! : byLane;
    this.plan = {
      player: player.id, kind, clock: this.clock + t, x, y, z, landX, landY, made: this.clock,
      out: Math.abs(landX) > this.width / 2 + V.ballRadius || Math.abs(landY) > V.depth + V.ballRadius,
    };
    for (const p of this.players) p.request = p.hop = null;
  }

  // ---------- toques ----------

  private gradeOf(p: Athlete, off: number): Grade {
    const k = this.help.window * this.traits[p.id].timing;
    const a = Math.abs(off);
    this.lastOff = off;
    return a <= V.window.perfect * k ? 'perfeito' : a <= V.window.good * k ? 'bom' : 'fraco';
  }

  private tryTouch() {
    const { plan, ball } = this;
    if (!plan) return;
    const p = this.players[plan.player];
    const left = plan.clock - this.clock;
    const dist = Math.hypot(ball.x - p.x, ball.y - p.y);

    if (plan.kind === 'saque') {
      const r = p.request;
      const limit = left < -0.16;
      if (!limit && !(r && (r.auto ? left <= 0 : left < 0.3))) return;
      const grade = limit || !r ? 'fraco' : r.auto ? 'bom' : this.gradeOf(p, plan.clock - r.clock);
      return this.serveHit(p, grade);
    }

    if (plan.kind === 'ataque' && p.pose === 'salto') {
      const top = V.jump.reach + p.z + 0.12;
      if (dist > 1.1 || ball.z > top || ball.z < 1.6) return;
      const r = p.request;
      // Segurou demais: bate assim mesmo, atrasado.
      const late = ball.z < 2.3 && ball.vz < 0;
      if (!r && !late) return;
      if (r?.auto && left > 0.01 && p.vz > -1.6) return;
      const grade = late && !r ? 'fraco' : r!.auto ? (p.z > 0.45 ? 'bom' : 'fraco') : this.gradeOf(p, plan.clock - r!.clock);
      return this.spike(p, grade);
    }

    const dive = p.pose === 'mergulho' && p.poseT < V.dive.time + 0.08;
    const reach = dive ? V.dive.reach * this.traits[p.id].dive.reach : V.player.reach;
    if (dist > reach || ball.vz > 1.5) return;
    if (dive) {
      if (ball.z < 1.15) this.pass(p, plan.kind, 'bom', null, true);
      return;
    }
    const auto = this.help.auto && p.human && left < -0.035 && !plan.out && plan.kind !== 'ataque';
    if (!p.request && !auto) return;
    // O pedido adiantado espera a bola entrar na altura do toque.
    const zone = plan.kind === 'manchete' ? 0.5 : 0.35;
    if (ball.z > plan.z + zone && left > 0.05) return;
    let grade = p.request ? this.gradeOf(p, plan.clock - p.request.clock) : 'fraco';
    if (grade === 'perfeito' && (dist > 0.8 || ball.power)) grade = 'bom';
    if (plan.kind === 'ataque') return this.freeBall(p, grade);
    this.pass(p, plan.kind, grade, p.request?.swipe ?? null, false);
  }

  private touched(p: Athlete, kind: TouchKind, grade: Grade, over: boolean) {
    const { ball } = this;
    if (grade === 'perfeito') {
      this.chain++;
      p.stats.perfects++;
    } else this.chain = 0;
    ball.aura = grade === 'perfeito' ? 2 : grade === 'bom' ? 1 : 0;
    if (kind === 'manchete' && ball.hot > 10) {
      p.stats.digs++;
      // Pancada segura: o corpo é empurrado para trás.
      p.vy = -attackDir(p.side) * Math.min(4, ball.hot * 0.2);
    }
    this.lastSide = p.side;
    this.lastPlayer = p.id;
    this.fromServe = kind === 'saque';
    p.request = null;
    this.events.push({ type: 'touch', player: p.id, kind, grade, off: this.lastOff, chain: this.chain, over, x: ball.x, y: ball.y, z: ball.z });
  }

  private scatter(grade: Grade, good: number, bad: number) {
    const r = grade === 'perfeito' ? 0.08 : grade === 'bom' ? good : bad;
    return { x: (this.rng() - 0.5) * 2 * r, y: (this.rng() - 0.5) * 2 * r };
  }

  /** Recepção e levantamento. */
  private pass(p: Athlete, kind: 'manchete' | 'levantamento' | 'ataque' | 'saque', grade: Grade, swipe: { x: number; y: number } | null, dive: boolean) {
    const { ball } = this;
    const back = -attackDir(p.side);
    if (!dive) this.setPose(p, kind === 'manchete' ? 'manchete' : 'levantamento');
    // Deslizar para a rede devolve direto, pegando o rival desprevenido.
    if (swipe && swipe.y > 0.55) {
      this.touched(p, kind, grade, true);
      ball.power = false;
      this.sendOver(p, swipe.x, grade === 'fraco' ? 0.6 : 0.2, grade, 3.4);
      return;
    }
    this.touched(p, kind, grade, false);
    const mate = this.players.find((o) => o.side === p.side && o.id !== p.id);
    const set = kind === 'levantamento';
    const k = this.traits[p.id].stray;
    const s = this.scatter(grade, (set ? 0.4 : 0.65) * k, (set ? 0.95 : 1.6) * k);
    const half = this.width / 2 - 0.35;
    const lane = mate ? this.laneCenter(mate) : clamp(p.x * 0.75, -half + 0.6, half - 0.6);
    const side = set && swipe ? swipe.x * (mate ? 1.3 : 1.8) : 0;
    const x = clamp(lane + side + s.x, mate ? this.bounds(mate).min + 0.7 : -half, mate ? this.bounds(mate).max - 0.7 : half);
    const y = back * clamp((set ? 0.95 : 2.1) + s.y, 0.6, 5);
    ball.power = false;
    ball.hot = 0;
    if (set) this.lob(x, y, V.contact.ataque, grade === 'fraco' ? 4.1 : 4.75);
    else this.lob(x, y, V.contact.levantamento, grade === 'fraco' ? 3.7 : 4.4);
    this.touches++;
    this.makePlan();
  }

  private changeSide(p: Athlete) {
    this.side = (1 - p.side) as 0 | 1;
    this.touches = this.chain = 0;
    this.rally++;
    for (const o of this.players) o.manual = false;
    this.makePlan();
  }

  private sendOver(p: Athlete, aimX: number, depth: number, grade: Grade, apex: number) {
    const s = this.scatter(grade, 0.5, 1.1);
    const f = attackDir(p.side);
    this.lob(clamp(aimX, -1, 1) * (this.width / 2 - 0.5) + s.x, f * (4.2 + depth * 3 + s.y), 0, apex + (Math.abs(this.ball.y) > 3 ? 0.9 : 0));
    this.ball.hot = 4;
    this.changeSide(p);
  }

  /** Terceiro toque dado do chão. */
  private freeBall(p: Athlete, grade: Grade) {
    this.setPose(p, 'manchete');
    this.touched(p, 'ataque', grade === 'perfeito' ? 'bom' : grade, true);
    this.sendOver(p, p.aimX, 0.3, grade, 4);
  }

  /** Alvo da mira atual no campo adversário. */
  aimTarget(p: Athlete): { x: number; y: number } {
    const f = attackDir(p.side);
    const serve = this.phase === 'saque';
    const [near, mid, far] = serve ? [3.4, 5.8, 7.4] : [1.9, 5.6, 7.45];
    const depth = p.aimY < 0 ? mid + (mid - near) * p.aimY : mid + (far - mid) * p.aimY;
    return { x: p.aimX * (this.width / 2 - 0.3), y: f * depth };
  }

  private spike(p: Athlete, grade: Grade) {
    const { ball } = this;
    const power = grade === 'perfeito' && this.chain >= 2;
    const tip = p.aimY < -0.55;
    const to = this.aimTarget(p);
    const s = this.scatter(grade, 0.5, 1.05);
    this.setPose(p, 'ataque');
    this.touched(p, 'ataque', grade, true);
    this.events.push({ type: 'spike', player: p.id, grade, power: power && !tip, tip });
    ball.power = power && !tip;
    if (ball.power) ball.aura = 3;
    if (grade === 'fraco' && !tip && this.rng() < 0.25) {
      // Bateu fora do tempo: na rede.
      this.launch(ball.x, 0, V.netHeight - 0.45, 0.14);
      ball.hot = 7;
      this.plan = null;
      return;
    }
    if (tip) {
      this.lob(to.x + s.x * 0.6, to.y + s.y * 0.6, 0, Math.max(ball.z + 0.35, V.netHeight + 0.7));
      ball.hot = 3;
    } else {
      const speed = (power ? V.spike.forte : V.spike[grade]) * this.traits[p.id].power * (1 + V.charge.speed * p.charge);
      this.drive(to.x + s.x, to.y + s.y, speed, 0.16);
      ball.hot = speed;
    }
    this.changeSide(p);
  }

  private serveHit(p: Athlete, grade: Grade) {
    const { ball } = this;
    const to = this.aimTarget(p);
    const s = this.scatter(grade, 0.45, 1);
    this.setPose(p, 'saque');
    this.touched(p, 'saque', grade, true);
    this.phase = 'jogo';
    this.phaseT = 0;
    const speed = (grade === 'perfeito' ? 13.2 : grade === 'bom' ? 10.5 : 8.5) * this.traits[p.id].power;
    this.drive(to.x + s.x, to.y + s.y, speed, 0.2);
    ball.hot = speed * 0.8;
    this.changeSide(p);
    this.rally = 0;
  }

  // ---------- pontos ----------

  private bounce() {
    const { ball } = this;
    const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
    ball.z = V.ballRadius;
    const out = Math.abs(ball.x) > this.width / 2 + V.ballRadius || Math.abs(ball.y) > V.depth + V.ballRadius;
    if (this.phase === 'jogo' || this.phase === 'saque') {
      this.events.push({ type: 'ground', x: ball.x, y: ball.y, out, speed });
      const landed: 0 | 1 = ball.y > 0 ? 0 : 1;
      const own = landed === this.lastSide && this.touches > 0;
      const winner = (out ? 1 - this.lastSide : 1 - landed) as 0 | 1;
      const last = this.players[this.lastPlayer];
      const scored = !out && landed !== this.lastSide;
      if (scored) last.stats.points++;
      this.point(winner, out ? 'fora' : own || !this.plan ? 'rede' : last.pose === 'bloqueio' ? 'bloqueio' : this.fromServe ? 'ponto-de-saque' : 'chao', scored ? last.id : -1);
    }
    // Areia: quica pouco e para.
    ball.vz = Math.abs(ball.vz) > 1 ? Math.abs(ball.vz) * 0.28 : 0;
    ball.vx *= 0.45;
    ball.vy *= 0.45;
    ball.g = V.gravity;
    ball.power = false;
    ball.hot = ball.aura = 0;
  }

  private point(side: 0 | 1, reason: Extract<VolleyEvent, { type: 'point' }>['reason'], by: number) {
    this.score[side]++;
    this.plan = null;
    this.phaseT = 0;
    this.phase = 'ponto';
    for (const p of this.players) {
      p.request = p.press = p.hop = null;
      p.charge = 0;
      if (p.z === 0) this.setPose(p, p.side === side ? 'festa' : 'triste');
    }
    this.side = side;
    this.events.push({ type: 'point', side, reason, by });
    const [a, b] = this.score;
    if (Math.max(a, b) >= V.pointsToWin && Math.abs(a - b) >= 2) this.winner = side;
  }

  private next() {
    if (this.winner !== null) {
      if (this.phase !== 'fim') this.events.push({ type: 'end', winner: this.winner });
      this.phase = 'fim';
      return;
    }
    this.beginServe(this.side);
  }
}

const BOT: Record<VolleyLevel, { noise: number; speed: number; react: number; smart: number; block: number }> = {
  facil: { noise: 0.25, speed: 0.7, react: 0.3, smart: 0.25, block: 0.1 },
  normal: { noise: 0.185, speed: 0.82, react: 0.2, smart: 0.6, block: 0.3 },
  dificil: { noise: 0.095, speed: 0.98, react: 0.12, smart: 0.95, block: 0.5 },
};

/** Computador: só decide quando apertar e onde mirar, com erro humano no tempo. */
export class VolleyBot {
  private readonly rng: Rng;
  private readonly p: (typeof BOT)[VolleyLevel];
  private seen = -1;
  private at = 0;
  private release = 0;
  private aim = { x: 0, y: 0 };
  private wantsBlock = false;
  private holding = false;
  /** Quanto antes do salto ele começa a segurar, para carregar. */
  private early = 0;
  /** Lado que ele aposta no bloqueio. */
  private guess = 0;
  private diving = false;
  private pressing = false;
  private wait = 1;

  constructor(private readonly id: number, level: VolleyLevel, seed: number, world: VolleyWorld) {
    this.rng = makeRng(seed);
    this.p = BOT[level];
    const me = world.players[id];
    me.assist = this.p.speed;
    me.react = this.p.react;
  }

  /** Erro de tempo em sino, para acertos serem comuns e falhas grandes, raras. */
  private noise() {
    return (this.rng() + this.rng() + this.rng() - 1.5) * 1.35 * this.p.noise;
  }

  think(w: VolleyWorld): VolleyInput {
    const me = w.players[this.id];
    const out = { ...VOLLEY_IDLE };
    const f = attackDir(me.side);
    if (w.phase === 'saque' && w.server === this.id && w.ball.inHand) {
      this.pressing = false;
      this.wait -= 1 / V.tickRate;
      if (this.wait > 0) return out;
      this.wait = 0.9 + this.rng() * 0.6;
      this.pickAim(w, me, true);
      this.release = this.noise();
      this.pressing = true;
      return { ...out, down: true, held: true };
    }
    if (this.pressing) {
      const dy = this.aim.y * f;
      if (w.timeLeft <= this.release || !w.plan || w.plan.player !== this.id) {
        this.pressing = false;
        return { ...out, up: true, dx: this.aim.x, dy };
      }
      return { ...out, held: true, dx: this.aim.x, dy };
    }
    const { plan } = w;
    if (!plan || w.phase !== 'jogo') return out;
    if (plan.made !== this.seen) {
      this.seen = plan.made;
      this.at = this.noise();
      this.release = this.noise() * 0.8;
      this.early = this.rng() * this.p.smart * 0.5;
      this.holding = false;
      this.guess = Math.round((this.rng() - 0.5) * 2.6);
      this.diving = this.rng() < this.p.smart;
      this.wantsBlock = plan.kind === 'ataque' && w.players[plan.player].side !== me.side
        && this.rng() < this.p.block * (w.format === 1 ? 0.45 : 1.1) * w.traits[this.id].block && this.nearest(w, me, plan.x);
    }
    if (plan.player === this.id) {
      const left = w.timeLeft;
      if (plan.kind === 'ataque') {
        if (left > V.jumpLead + this.at * 0.5 + this.early) return out;
        this.pickAim(w, me, false);
        this.pressing = true;
        return { ...out, down: true, held: true };
      }
      if (plan.out && this.diving) return out;
      const gap = Math.hypot(plan.x - me.x, plan.y - me.y);
      if (plan.kind === 'manchete' && this.diving && gap > 1.05 && left < 0.36 && left > 0.05 && me.pose === 'livre') {
        this.diving = false;
        return { ...out, down: true, up: true, dx: (plan.x - me.x) / gap, dy: (plan.y - me.y) / gap };
      }
      if (left <= this.at) {
        this.at = -9;
        return { ...out, tap: true };
      }
      return out;
    }
    if (this.wantsBlock) {
      const dx = plan.x - me.x;
      const dy = -f * 0.62 - me.y;
      if (w.timeLeft < V.guard.lead + this.at * 0.6) {
        this.wantsBlock = false;
        return this.holding ? { ...out, up: true } : { ...out, tap: true };
      }
      const d = Math.max(1, Math.hypot(dx, dy));
      // Já na frente do atacante, aposta num lado.
      const close = Math.abs(dx) < 0.9 && Math.abs(dy) < 0.6;
      const move = { ...out, held: true, down: !this.holding, dx: close ? this.guess : dx / d, dy: dy / d };
      this.holding = true;
      return move;
    }
    return out;
  }

  private nearest(w: VolleyWorld, me: Athlete, x: number) {
    return w.players.every((p) => p.side !== me.side || p === me || Math.abs(p.x - x) >= Math.abs(me.x - x));
  }

  /** Procura o ponto mais longe dos defensores; os fracos escolhem mais ao acaso. */
  private pickAim(w: VolleyWorld, me: Athlete, serve: boolean) {
    let best = -Infinity;
    const keep = { x: me.aimX, y: me.aimY };
    for (let i = 0; i < 14; i++) {
      const a = { x: (this.rng() - 0.5) * 1.9, y: this.rng() * 1.9 - (serve ? 0.7 : 0.95) };
      [me.aimX, me.aimY] = [a.x, clamp(a.y, -1, 1)];
      const t = w.aimTarget(me);
      let room = Infinity;
      for (const p of w.players) if (p.side !== me.side) room = Math.min(room, Math.hypot(p.x - t.x, p.y - t.y));
      // Desvia de quem está na rede.
      const cross = me.x + ((t.x - me.x) * Math.abs(me.y)) / (Math.abs(me.y) + Math.abs(t.y));
      const wall = !serve && a.y > -0.55 && w.players.some((p) => p.side !== me.side && Math.abs(p.y) < 1.2 && Math.abs(p.x - cross) < V.guard.half * w.traits[p.id].block);
      const value = (wall ? room * 0.45 : room) * this.p.smart + this.rng() * 2.6 * (1.2 - this.p.smart);
      if (value > best) {
        best = value;
        this.aim = { x: a.x, y: clamp(a.y, -1, 1) };
      }
    }
    [me.aimX, me.aimY] = [keep.x, keep.y];
  }
}
