/**
 * Partida entre aparelhos. Cada um roda a partida inteira na hora, com o próprio comando já aplicado, e
 * supõe que os outros continuam como estavam. Quando o comando de outro chega, a partida volta ao
 * instante em que ele foi dado e refaz o caminho: o dedo nunca espera a internet. Quem criou a mesa é a
 * referência, e manda de tempos em tempos o estado certo para ninguém se afastar.
 */

export interface Spot { x: number; y: number; z: number }

/** Letras por comando. */
export const CODE = 3;

/** O que cada jogo ensina à ligação. S = estado guardado, I = comando, E = evento. */
export interface NetRules<S, I, E> {
  idle: I;
  pack(i: I): string;
  unpack(code: string): I;
  /** Palpite enquanto o comando não chega: o dedo fica onde estava, sem apertar nem soltar. */
  hold(code: string): string;
  save(): S;
  load(s: S): void;
  /** Um passo de 1/60 s. */
  step(inputs: I[]): E[];
  /** Estado em listas curtas, para caber numa mensagem, e de volta. */
  wire(s: S): unknown;
  unwire(w: unknown, base: S): S;
  valid(w: unknown): boolean;
  /** Nome do evento, para não repetir depois de uma correção; null só vale depois de confirmado (gol, ponto). */
  key(e: E): string | null;
  /** Lugar de tudo o que se move, para o desenho corrigir deslizando. */
  spots(): Record<string, Spot>;
  /** Diferença grande demais para deslizar. */
  jump: number;
}

/** O que cada aparelho deixa à vista dos outros: sempre o estado atual, então perder uma mensagem não faz falta. */
export interface NetMessage {
  /** Passo em que está. */
  k: number;
  /** Comandos recentes de cada lugar que ele controla: [último passo, texto]. */
  i: Record<string, [number, string]>;
  /** Quanto cada lugar estava adiantado quando a mensagem dele chegou aqui. */
  l: Record<string, number>;
  /** Só de quem criou a mesa: estado certo no começo de um passo. */
  s?: [number, unknown];
}

const KEEP = 90;
const SEND = 40;
/** Sem notícias por mais que isto, espera em vez de adivinhar. */
const AHEAD = 45;
interface Slot { codes: Map<number, string>; known: number; last: string }

export class NetGame<S, I, E> {
  tick = 0;
  /** Todos os passos antes deste já são definitivos. */
  confirmed = 0;
  /** Lugar de quem está atrasado demais; a partida espera por ele. */
  waiting: number | null = null;
  /** Quanto o desenho ainda está fora do lugar depois de uma correção; some em instantes. */
  readonly drift = new Map<string, Spot>();
  corrections = 0;
  /** Este aparelho ficou calado demais e o lugar dele passou para quem criou a mesa. */
  lost = false;
  private readonly slots: Slot[];
  private readonly idle: string;
  private readonly saves = new Map<number, S>();
  private readonly events = new Map<number, E[]>();
  private readonly shown: { key: string; tick: number }[] = [];
  private outbox: E[] = [];
  private dirty = Infinity;
  private delivered = 0;
  private readonly leads: Record<string, number> = {};
  private offsets: number[] = [];
  private latencies: number[] = [];
  private snapshot: [number, unknown] | undefined;

  /** `owner[lugar]` diz quem controla cada lugar; `me` e `host` são nomes nesse mesmo espaço. */
  constructor(readonly rules: NetRules<S, I, E>, readonly owner: string[], readonly me: string, readonly host: string) {
    this.idle = rules.pack(rules.idle);
    this.slots = owner.map(() => ({ codes: new Map(), known: -1, last: this.idle }));
  }

  get isHost() {
    return this.me === this.host;
  }
  get mine() {
    return this.owner.flatMap((o, i) => (o === this.me ? [i] : []));
  }
  /** Atraso de ida, em segundos. */
  get latency() {
    return median(this.latencies) / 60;
  }

  /** Ritmo do relógio: quem está adiantado em relação à referência anda um pouco mais devagar. */
  get rate() {
    if (this.isHost || this.offsets.length < 3) return 1;
    return 1 - Math.max(-0.12, Math.min(0.12, median(this.offsets) * 0.03));
  }

  /** Quem saiu passa a ser controlado por quem criou a mesa. */
  takeOver(slot: number) {
    this.owner[slot] = this.host;
  }

  /** Um passo adiante. `inputs` traz só os lugares deste aparelho. Devolve o que mostrar. */
  advance(inputs: Record<number, I>): E[] {
    this.settle();
    this.waiting = this.owner.findIndex((o, i) => o !== this.me && this.tick - this.slots[i].known > AHEAD);
    if (this.waiting < 0) this.waiting = null;
    if (this.waiting === null) {
      for (const i of this.mine) this.put(i, this.tick, this.rules.pack(inputs[i] ?? this.rules.idle));
      this.run(this.tick);
      this.tick++;
    }
    this.confirm();
    const out = this.outbox;
    this.outbox = [];
    return out;
  }

  private put(slot: number, tick: number, code: string) {
    const s = this.slots[slot];
    if (s.codes.has(tick)) return;
    const guess = this.guess(s, tick);
    s.codes.set(tick, code);
    if (tick > s.known) {
      s.known = tick;
      s.last = code;
    }
    if (tick < this.tick && guess !== code) this.dirty = Math.min(this.dirty, tick);
  }

  /** Sem comando ainda: o dedo continua onde estava, sem apertar nem soltar. */
  private guess(s: Slot, tick: number): string {
    const known = s.codes.get(tick);
    if (known) return known;
    return s.known < 0 || tick < s.known ? this.idle : this.rules.hold(s.last);
  }

  private run(t: number) {
    this.saves.set(t, this.rules.save());
    const list = this.rules.step(this.slots.map((s) => this.rules.unpack(this.guess(s, t))));
    this.events.set(t, list);
    for (const e of list) {
      const key = this.rules.key(e);
      if (key === null || t < this.confirmed) continue;
      if (this.shown.some((s) => s.key === key && Math.abs(s.tick - t) < 25)) continue;
      this.shown.push({ key, tick: t });
      if (this.shown.length > 40) this.shown.shift();
      this.outbox.push(e);
    }
  }

  /** Refaz a partida a partir do primeiro passo que mudou. */
  private settle() {
    if (this.dirty >= this.tick) return;
    const from = this.saves.get(this.dirty);
    const start = this.dirty;
    this.dirty = Infinity;
    if (!from) return;
    const before = this.rules.spots();
    this.rules.load(from);
    for (let t = start; t < this.tick; t++) this.run(t);
    this.corrections++;
    this.slide(before);
  }

  /** Guarda a diferença entre onde as coisas estavam e onde deviam estar, para o desenho deslizar até lá. */
  private slide(before: Record<string, Spot>) {
    const after = this.rules.spots();
    for (const [id, p] of Object.entries(after)) {
      const b = before[id];
      if (!b) continue;
      const d = this.drift.get(id) ?? { x: 0, y: 0, z: 0 };
      d.x += b.x - p.x;
      d.y += b.y - p.y;
      d.z += b.z - p.z;
      // Longe demais para deslizar: aparece logo no lugar certo.
      if (Math.hypot(d.x, d.y, d.z) > this.rules.jump) this.drift.delete(id);
      else this.drift.set(id, d);
    }
  }

  private confirm() {
    if (this.isHost) {
      const all = this.owner.map((o, i) => (o === this.me ? this.tick : this.slots[i].known + 1));
      // Atrasado além disto perde o comando: o jogo dos outros não pode ficar preso.
      const next = Math.max(this.confirmed, Math.min(...all, this.tick), this.tick - 36);
      this.confirmed = next;
      if (next % 6 === 0 || !this.snapshot || next - this.snapshot[0] > 6) {
        const s = next === this.tick ? this.rules.save() : this.saves.get(next);
        if (s) this.snapshot = [next, this.rules.wire(s)];
      }
    }
    for (; this.delivered < Math.min(this.confirmed, this.tick); this.delivered++) {
      for (const e of this.events.get(this.delivered) ?? []) if (this.rules.key(e) === null) this.outbox.push(e);
    }
    for (const old of this.saves.keys()) {
      if (old >= this.tick - KEEP) break;
      this.saves.delete(old);
      this.events.delete(old);
    }
    for (const s of this.slots) for (const old of s.codes.keys()) {
      if (old >= this.tick - KEEP) break;
      s.codes.delete(old);
    }
  }

  message(): NetMessage {
    const i: NetMessage['i'] = {};
    for (const slot of this.mine) {
      const s = this.slots[slot];
      let text = '';
      for (let t = Math.max(0, s.known - SEND + 1); t <= s.known; t++) text += s.codes.get(t) ?? this.idle;
      i[slot] = [s.known, text];
    }
    return { k: this.tick, i, l: { ...this.leads }, ...(this.isHost && this.snapshot ? { s: this.snapshot } : {}) };
  }

  /** Mensagem de outro aparelho. O conteúdo vem de fora: o que não fizer sentido é ignorado. */
  receive(from: string, m: NetMessage) {
    if (from === this.me || !m || !Number.isFinite(m.k)) return;
    const firstSeat = this.owner.indexOf(from);
    if (firstSeat < 0) return;
    this.leads[firstSeat] = m.k - this.tick;
    if (from === this.host) this.follow(m);
    for (const [key, entry] of Object.entries(m.i ?? {})) {
      const slot = Number(key);
      if (this.owner[slot] !== from && from !== this.host) continue;
      if (!Array.isArray(entry) || !this.slots[slot]) continue;
      if (this.owner[slot] === this.me) {
        this.lost = true;
        continue;
      }
      const [end, text] = entry;
      if (!Number.isInteger(end) || typeof text !== 'string') continue;
      if (this.owner[slot] !== from) this.owner[slot] = from;
      const n = Math.min(SEND, Math.floor(text.length / CODE));
      for (let j = 0; j < n; j++) {
        const t = end - n + 1 + j;
        // O passado já confirmado não muda mais.
        if (t >= Math.max(this.isHost ? this.confirmed : 0, this.tick - KEEP + 2)) this.put(slot, t, text.slice(j * CODE, (j + 1) * CODE));
      }
    }
  }

  private follow(m: NetMessage) {
    const mineSeat = this.mine[0];
    const theirs = m.l?.[mineSeat];
    if (Number.isFinite(theirs)) {
      // Cada lado mede a diferença somada ao atraso; juntando as duas medidas, o atraso se cancela.
      const ours = m.k - this.tick;
      const ahead = (theirs - ours) / 2;
      push(this.offsets, ahead, 15);
      push(this.latencies, Math.max(0, -(theirs + ours) / 2), 15);
    }
    if (!Array.isArray(m.s) || !Number.isInteger(m.s[0]) || !this.rules.valid(m.s[1])) return;
    const [at, wire] = m.s;
    if (at <= this.confirmed && at !== 0) return;
    if (at > this.tick || at < this.tick - KEEP + 2) {
      // Voltou de uma pausa longa: recomeça do estado recebido.
      const s = this.rules.unwire(wire, this.rules.save());
      this.rules.load(s);
      this.saves.clear();
      this.events.clear();
      this.tick = this.delivered = this.confirmed = at;
      this.dirty = Infinity;
      this.offsets = [];
      for (const slot of this.slots) for (const t of slot.codes.keys()) if (t < at) slot.codes.delete(t);
      for (const i of this.mine) this.slots[i].known = Math.min(this.slots[i].known, at - 1);
      return;
    }
    this.confirmed = Math.max(this.confirmed, at);
    if (at === this.tick) {
      this.rules.load(this.rules.unwire(wire, this.rules.save()));
      return;
    }
    const kept = this.saves.get(at);
    if (!kept) return;
    // Igual ao que já estava aqui: não há o que refazer.
    if (JSON.stringify(this.rules.wire(kept)) === JSON.stringify(wire)) return;
    this.saves.set(at, this.rules.unwire(wire, kept));
    this.dirty = Math.min(this.dirty, at);
  }

  /** Faz a correção sumir aos poucos; chamar uma vez por quadro. */
  ease(dt: number) {
    const k = Math.exp(-dt * 14);
    for (const [id, d] of this.drift) {
      d.x *= k; d.y *= k; d.z *= k;
      if (Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z) < 0.002) this.drift.delete(id);
    }
  }
}

function push(list: number[], v: number, max: number) {
  list.push(v);
  if (list.length > max) list.shift();
}

function median(list: number[]) {
  if (!list.length) return 0;
  return [...list].sort((a, b) => a - b)[list.length >> 1];
}
