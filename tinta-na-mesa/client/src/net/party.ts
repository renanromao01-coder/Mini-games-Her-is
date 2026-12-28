import type { NetMessage } from '../../../shared/rede';
import type { Seat } from '../../../shared/mesa-discos';
import type { Link } from './link';

export type GameId = 'volei' | 'discos' | 'rebate';
const GAMES: readonly string[] = ['volei', 'discos', 'rebate'] satisfies GameId[];
/** O que o dono da mesa anuncia quando a partida começa; igual para todos. */
export interface Start<O, P> { n: number; seed: number; seats: string[]; picks: P[]; options: O }

interface Shared<O, P> {
  mesa?: { id: string; jogo: GameId; dono: boolean };
  vagas?: string[];
  opcoes?: O;
  escolha?: P;
  /** Onde este aparelho quer ficar na mesa; `n` muda a cada pedido. */
  lugar?: { n: number; seat: Seat } | null;
  inicio?: Start<O, P> | null;
  rede?: { n: number; m: NetMessage };
}

const isList = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** Mesas abertas agora, por jogo. */
export function openTables(link: Link): { id: string; game: GameId; size: number }[] {
  const peers = link.peers();
  return peers.flatMap((p) => {
    const m = (p.data as Shared<unknown, unknown>).mesa;
    if (!m?.dono || typeof m.id !== 'string' || !GAMES.includes(m.jogo) || p.id === link.me) return [];
    return [{ id: m.id, game: m.jogo, size: peers.filter((q) => (q.data as Shared<unknown, unknown>).mesa?.id === m.id).length }];
  });
}

/** Um grupo de aparelhos na mesma mesa. O dono (quem criou) decide as opções e quando começa. */
export class Party<O, P> {
  /** Última partida anunciada que este aparelho já abriu. */
  private opened = 0;
  private seats: string[] = [];
  private started = 0;
  private readonly heard = new Map<string, unknown>();
  private readonly progress = new Map<string, { k: number; at: number }>();
  private hostSeen = performance.now();
  private awake = performance.now();
  /** Tempo em que este próprio aparelho ficou parado; não conta como silêncio dos outros. */
  private slept = 0;

  constructor(private readonly link: Link, readonly game: GameId, readonly id: string, readonly isHost: boolean, private readonly max: number) {
    link.share({ mesa: { id, jogo: game, dono: isHost }, inicio: null, rede: null, lugar: null });
    if (isHost) this.seats = [link.me];
  }

  static newId() {
    return Math.random().toString(36).slice(2, 8);
  }

  get me() {
    return this.link.me;
  }

  /** Relógio que só anda enquanto este aparelho está rodando. */
  private now(): number {
    const now = performance.now();
    if (now - this.awake > 800) this.slept += now - this.awake;
    this.awake = now;
    return now - this.slept;
  }

  private at(id: string) {
    return this.link.peers().find((p) => p.id === id)?.data as Shared<O, P> | undefined;
  }
  private inside() {
    return this.link.peers().filter((p) => (p.data as Shared<O, P>).mesa?.id === this.id);
  }
  private get host() {
    return this.inside().find((p) => (p.data as Shared<O, P>).mesa?.dono);
  }
  get hostId() {
    return this.isHost ? this.me : this.host?.id ?? '';
  }

  /** Lugares na ordem em que cada um chegou; o dono é o primeiro. */
  members(): string[] {
    if (!this.isHost) {
      const list = (this.host?.data as Shared<O, P> | undefined)?.vagas;
      return isList(list) ? list.slice(0, 4) : [];
    }
    const here = this.inside().map((p) => p.id);
    const next = [...this.seats.filter((s) => s === this.me || here.includes(s)), ...here.filter((h) => !this.seats.includes(h))].slice(0, this.max);
    if (next.join() !== this.seats.join()) {
      this.seats = next;
      this.link.share({ vagas: next });
    }
    return this.seats;
  }

  pickOf(id: string): P | undefined {
    return this.at(id)?.escolha;
  }
  choose(pick: P) {
    this.link.share({ escolha: pick });
  }
  /** Convidado: pede ao dono para mudar este aparelho de lugar. */
  ask(seat: Seat) {
    this.link.share({ lugar: { n: Date.now(), seat } });
  }
  wish(id: string) {
    return this.at(id)?.lugar ?? null;
  }
  offer(options: O) {
    this.link.share({ opcoes: options, vagas: this.seats });
  }
  get options(): O | undefined {
    return (this.isHost ? this.at(this.me) : this.host?.data as Shared<O, P> | undefined)?.opcoes;
  }

  /** Só o dono: começa para todos. */
  begin(options: O, picks: P[]): Start<O, P> {
    const start = { n: this.opened + 1, seed: Math.floor(Math.random() * 1e9), seats: [...this.seats], picks, options };
    this.opened = start.n;
    this.reset();
    this.link.share({ inicio: start, opcoes: options, rede: null });
    return start;
  }

  /** Partida nova anunciada pelo dono e ainda não aberta aqui. */
  announced(): Start<O, P> | null {
    if (this.isHost) return null;
    const s = (this.host?.data as Shared<O, P> | undefined)?.inicio;
    if (!s || !Number.isInteger(s.n) || s.n <= this.opened || !isList(s.seats) || !Array.isArray(s.picks) || !s.seats.includes(this.me)) return null;
    this.opened = s.n;
    this.reset();
    return s;
  }

  private reset() {
    this.heard.clear();
    this.progress.clear();
    this.started = this.now();
  }

  send(m: NetMessage) {
    this.link.share({ rede: { n: this.opened, m } });
  }

  /** Mensagens que chegaram desde a última vez. */
  receive(each: (from: string, m: NetMessage) => void) {
    for (const p of this.inside()) {
      const r = (p.data as Shared<O, P>).rede;
      if (p.id === this.me || !r || r.n !== this.opened || this.heard.get(p.id) === r) continue;
      this.heard.set(p.id, r);
      const old = this.progress.get(p.id);
      if (!old || r.m?.k !== old.k) this.progress.set(p.id, { k: r.m?.k, at: this.now() });
      each(p.id, r.m);
    }
  }

  /** Segundos sem sinal de vida na partida (saiu, travou ou bloqueou a tela). */
  silence(id: string): number {
    // Antes do primeiro sinal há folga: um celular modesto demora a montar a cena.
    return (this.now() - (this.progress.get(id)?.at ?? this.started + 10000)) / 1000;
  }

  /** O dono fechou a mesa ou sumiu há alguns segundos. */
  get closed(): boolean {
    if (this.isHost) return false;
    const now = this.now();
    if (this.host) this.hostSeen = now;
    return now - this.hostSeen > 5000;
  }

  leave() {
    this.link.share({ mesa: null, vagas: null, opcoes: null, escolha: null, inicio: null, rede: null, lugar: null });
  }
}

/** Mantém a tela acesa durante a partida, onde o navegador deixa. */
export function keepAwake(): () => void {
  let lock: { release(): Promise<void> } | null = null;
  let on = true;
  const ask = () => {
    if (document.visibilityState !== 'visible') return;
    navigator.wakeLock?.request('screen').then((l) => { if (on) lock = l; else void l.release(); }).catch(() => {});
  };
  ask();
  document.addEventListener('visibilitychange', ask);
  return () => {
    on = false;
    document.removeEventListener('visibilitychange', ask);
    void lock?.release().catch(() => {});
  };
}
