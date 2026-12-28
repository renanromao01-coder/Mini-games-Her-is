import { SOUND } from '../ui/audio';
import { el } from '../ui/kit';
import { connect, type Link } from './link';
import { openTables, Party, type GameId, type Start } from './party';

export interface LobbyOptions<O, P> {
  game: GameId;
  max: number;
  /** Opções da partida; só quem criou a mesa vê. Recebe quantos aparelhos há. */
  hostNode: HTMLElement;
  /** Mapa da mesa, visível para todos. */
  tableNode?: HTMLElement;
  /** A cada olhada na sala, fora de partida. */
  onSync?(party: Party<O, P>, members: string[]): void;
  /** Escolha de cada um (habilidades, atleta). */
  pickNode: HTMLElement;
  pick(): P;
  /** null enquanto ainda não dá para começar, com o motivo em `why`. */
  options(members: number): O | null;
  why(members: number): string;
  color(seat: number, members: number): string;
  onMembers(members: number, me: number): void;
  onStart(party: Party<O, P>, start: Start<O, P>): void;
  /** A mesa fechou no meio de uma partida. */
  onClosed(): void;
}

/** Parte "Vários celulares" da tela de opções: criar mesa, entrar numa aberta e esperar todo mundo. */
export class Lobby<O, P> {
  readonly node = el('div', { class: 'lobby' });
  party: Party<O, P> | null = null;
  private link: Link | null | undefined;
  private readonly list = el('div', { class: 'tables' });
  private readonly people = el('ol', { class: 'people' });
  private readonly status = el('p', { class: 'lobby-status' });
  private readonly startButton: HTMLButtonElement;
  private readonly outside: HTMLElement;
  private readonly insideNode: HTMLElement;
  private readonly timer: number;
  private shown = '';
  private note = '';
  private playing = false;

  constructor(private readonly o: LobbyOptions<O, P>, private readonly wanted: string | null) {
    this.startButton = el('button', { type: 'button', class: 'main-btn', onclick: () => this.begin() }, 'Começar para todos');
    this.outside = el('div', { class: 'lobby-out' },
      el('p', {}, 'Abra este mesmo link em cada celular. Um cria a mesa e os outros entram.'),
      this.list,
      el('button', { type: 'button', class: 'main-btn', onclick: () => { SOUND.click(); this.enter(Party.newId(), true); } }, 'Criar mesa'));
    this.insideNode = el('div', { class: 'lobby-in', hidden: true }, this.people, o.tableNode ?? '', o.hostNode, o.pickNode, this.status, this.startButton,
      el('button', { type: 'button', class: 'main-btn second', onclick: () => { SOUND.click(); this.leave(); } }, 'Sair da mesa'));
    this.node.append(this.outside, this.insideNode);
    void connect().then((l) => { this.link = l; this.sync(); });
    this.timer = window.setInterval(() => this.sync(), 200);
    this.sync();
  }

  private enter(id: string, host: boolean) {
    if (!this.link?.me) return;
    this.note = '';
    // Sem a barra do navegador, a tela encosta na do vizinho.
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
    this.party = new Party<O, P>(this.link, this.o.game, id, host, this.o.max);
    this.refresh();
    this.sync();
  }

  leave(note = '') {
    this.party?.leave();
    this.party = null;
    this.playing = false;
    this.note = note;
    this.sync();
  }

  /** Uma opção mudou: avisa os outros. */
  refresh() {
    const { party } = this;
    if (!party) return;
    party.choose(this.o.pick());
    const options = party.isHost ? this.o.options(party.members().length) : null;
    if (options) party.offer(options);
  }

  begin() {
    const { party } = this;
    if (!party?.isHost) return;
    const members = party.members();
    const options = this.o.options(members.length);
    if (!options) return;
    this.refresh();
    const picks = members.map((m) => party.pickOf(m) ?? this.o.pick());
    this.playing = true;
    this.o.onStart(party, party.begin(options, picks));
  }

  /** Voltou da partida para a sala. */
  rest() {
    this.playing = false;
    this.sync();
  }

  private sync() {
    const { party, link } = this;
    if (!party) {
      this.outside.hidden = false;
      this.insideNode.hidden = true;
      const ready = !!link?.me;
      const tables = ready ? openTables(link!).filter((t) => t.game === this.o.game) : [];
      const auto = this.wanted && !this.note ? tables.find((t) => t.id === this.wanted) : undefined;
      if (auto && ready) return this.enter(auto.id, false);
      const text = link === undefined ? 'Procurando os outros celulares…'
        : link === null ? 'Aqui não dá para ligar celulares. Abra o jogo pela página do Claude, com a conta conectada.'
          : !ready ? 'Ligando…' : tables.length ? 'Mesas abertas agora:' : 'Nenhuma mesa aberta ainda.';
      const key = `${text}${tables.map((t) => `${t.id}${t.size}`).join()}${this.note}`;
      (this.outside.lastElementChild as HTMLButtonElement).disabled = !ready;
      if (key === this.shown) return;
      this.shown = key;
      this.list.replaceChildren(this.note ? el('p', { class: 'warn' }, this.note) : '', el('p', {}, text),
        ...tables.map((t) => el('button', { type: 'button', class: 'main-btn join', disabled: t.size >= this.o.max, onclick: () => { SOUND.click(); this.enter(t.id, false); } },
          t.size >= this.o.max ? 'Mesa cheia' : `Entrar na mesa (${t.size} ${t.size === 1 ? 'celular' : 'celulares'})`)));
      return;
    }
    if (party.closed) {
      const was = this.playing;
      this.leave('A mesa foi fechada por quem criou.');
      if (was) this.o.onClosed();
      return;
    }
    const start = party.announced();
    if (start) {
      this.playing = true;
      this.o.onStart(party, start);
      return;
    }
    if (this.playing) return;
    this.outside.hidden = true;
    this.insideNode.hidden = false;
    this.o.hostNode.hidden = !party.isHost;
    const members = party.members();
    const me = members.indexOf(party.me);
    this.o.onSync?.(party, members);
    const key = `${party.id}${members.join()}${me}`;
    const can = party.isHost && !!this.o.options(members.length);
    this.startButton.hidden = !party.isHost;
    this.startButton.disabled = !can;
    const text = party.isHost ? (can ? '' : this.o.why(members.length)) : me < 0 ? 'A mesa está cheia ou ainda está respondendo…' : 'Pronto. Espere quem criou a mesa começar.';
    if (this.status.textContent !== text) this.status.textContent = text;
    this.status.hidden = !text;
    if (key === this.shown) return;
    this.shown = key;
    this.o.onMembers(members.length, me);
    this.refresh();
    this.people.replaceChildren(...members.map((m, i) => {
      const li = el('li', {}, el('b', {}, String(i + 1)), m === party.me ? 'Este celular' : `Celular ${i + 1}`);
      li.style.setProperty('--c', this.o.color(i, members.length));
      return li;
    }));
  }

  dispose() {
    clearInterval(this.timer);
    this.party?.leave();
  }
}
