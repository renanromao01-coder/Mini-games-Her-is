import './discos.css';
import { DiscTableShape, presets, type Seat } from '../../../shared/mesa-discos';
import { SOUND } from '../ui/audio';
import { el } from '../ui/kit';
import type { Party } from '../net/party';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag: string, attrs: Record<string, string | number>) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

const same = (a: Seat, b: Seat) => a.turn === b.turn && Math.hypot(a.x - b.x, a.y - b.y) < 1;
/** Veio da rede: só passa se for mesmo um lugar. */
const isSeat = (s: unknown): s is Seat => {
  const o = s as Seat | null;
  return !!o && Number.isFinite(o.x) && Number.isFinite(o.y) && Math.abs(o.x) < 5000 && Math.abs(o.y) < 5000 && [0, 1, 2, 3].includes(o.turn);
};

/**
 * Mapa da mesa, igual em todos os celulares. Cada um encaixa o próprio (toque num +, arraste ou gire);
 * quem criou a mesa pode mexer em todos e é quem guarda a montagem.
 */
export class SeatEditor {
  readonly node: HTMLElement;
  seats: Seat[] = [];
  private readonly map = svg('svg', { class: 'seat-map', role: 'img', 'aria-label': 'Posição dos celulares na mesa' }) as SVGSVGElement;
  private readonly ready = el('div', { class: 'opts presets' });
  private colors: string[] = [];
  private box = [0, 0, 1, 1];
  private readonly help = el('p', {});
  /** Dono de cada lugar, na ordem dos lugares. */
  private ids: string[] = [];
  private me = 0;
  private host = true;
  /** Alguém já escolheu lugar: quem entra depois não desfaz. */
  private touched = false;
  private readonly answered = new Map<string, number>();
  private ask: ((seat: Seat) => void) | null = null;
  /** Pedido do convidado que o dono ainda não confirmou. */
  private wanted: { seat: Seat; at: number } | null = null;
  private drag: { i: number; id: number; x: number; y: number; sx: number; sy: number; moved: boolean } | null = null;

  constructor(private readonly width: number, private readonly height: number, private readonly gap: number, private readonly changed: () => void, private readonly edge = 'o gol') {
    this.node = el('div', { class: 'seat-editor' }, el('h3', {}, 'Como os celulares estão na mesa'), this.ready, this.map as unknown as HTMLElement, this.help);
    this.map.addEventListener('pointerdown', (e) => {
      const spot = (e.target as Element).closest('[data-spot]');
      if (spot) {
        e.preventDefault();
        SOUND.click();
        this.move(this.me, this.free(this.me)[Number(spot.getAttribute('data-spot'))]);
        return;
      }
      const i = Number((e.target as Element).closest('g')?.getAttribute('data-i') ?? -1);
      if (i < 0 || (!this.host && i !== this.me)) return;
      e.preventDefault();
      this.map.setPointerCapture(e.pointerId);
      const p = this.point(e);
      this.drag = { i, id: e.pointerId, x: p.x, y: p.y, sx: this.seats[i].x, sy: this.seats[i].y, moved: false };
    });
    this.map.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      const p = this.point(e);
      const [dx, dy] = [p.x - d.x, p.y - d.y];
      if (!d.moved && Math.hypot(dx, dy) < 14) return;
      d.moved = true;
      this.map.querySelector(`[data-i="${d.i}"]`)?.setAttribute('transform', this.place({ ...this.seats[d.i], x: d.sx + dx, y: d.sy + dy }));
    });
    for (const t of ['pointerup', 'pointercancel'] as const) this.map.addEventListener(t, (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      this.drag = null;
      const p = this.point(e);
      const now = this.seats[d.i];
      const turns = d.moved ? [now.turn] : [1, 2, 3].map((k) => (now.turn + k) % 4);
      const at = d.moved ? { x: d.sx + p.x - d.x, y: d.sy + p.y - d.y } : now;
      // Gira para a próxima posição que ainda encaixa.
      for (const turn of t === 'pointerup' ? turns : []) {
        const next = this.snap(d.i, { ...at, turn });
        if (!next) continue;
        SOUND.click();
        this.move(d.i, next);
        return;
      }
      this.draw();
    });
  }

  get count() {
    return this.seats.length;
  }

  /** Acompanha a sala: quem entrou, quem saiu e quem pediu para mudar de lugar. */
  sync(party: Party<{ seats: Seat[] }, unknown>, ids: string[]) {
    const joined = ids.join() !== this.ids.join();
    this.host = party.isHost;
    this.me = ids.indexOf(party.me);
    this.ask = (seat) => party.ask(seat);
    if (joined) this.drag = null;
    if (this.host) {
      let news = joined;
      if (joined) this.reseat(ids);
      ids.forEach((id, i) => {
        const w = party.wish(id);
        if (id === party.me || !w || !isSeat(w.seat) || this.answered.get(id) === w.n) return;
        this.answered.set(id, w.n);
        const seat = this.fits(i, w.seat) ? w.seat : this.snap(i, w.seat);
        if (!seat) return;
        this.seats = this.seats.map((s, j) => (j === i ? { x: seat.x, y: seat.y, turn: seat.turn } : s));
        this.touched = news = true;
      });
      if (news) this.update();
    } else {
      this.ids = [...ids];
      const now = party.options?.seats;
      if (!Array.isArray(now) || now.length !== ids.length || !now.every(isSeat) || this.me < 0) { this.node.hidden = true; return; }
      if (this.wanted && (same(now[this.me], this.wanted.seat) || performance.now() - this.wanted.at > 1500)) this.wanted = null;
      const next = now.map((s, i) => (i === this.me && this.wanted ? this.wanted.seat : s));
      if (joined || this.node.hidden || next.length !== this.count || next.some((s, i) => !same(s, this.seats[i]))) { this.seats = next; this.draw(); }
    }
    this.node.hidden = ids.length < 2;
    const text = `${this.host ? 'Cada um encaixa o próprio celular. Você pode mexer em todos.' : 'Toque num + para encaixar o seu celular onde ele está na mesa.'} Também dá para arrastar, ou tocar no celular para girar. A faixa colorida é ${this.edge}, do lado de quem joga.`;
    if (this.help.textContent !== text) this.help.textContent = text;
  }

  /** Quem já estava fica onde escolheu; quem chega vai para o primeiro lugar livre. */
  private reseat(ids: string[]) {
    const old = new Map(this.ids.map((id, i) => [id, this.seats[i]]));
    const list = ids.length > 1 ? presets(ids.length, this.width, this.height, this.gap) : [];
    let seats: Seat[] | null = null;
    if (this.touched && ids.length > 1) {
      seats = ids.flatMap((id) => old.get(id) ?? []);
      if (!seats.length || !this.valid(seats)) seats = null;
      else for (let i = 0; i < ids.length; i++) if (!old.has(ids[i])) {
        this.seats = [...seats, { x: 0, y: 0, turn: 0 }];
        const spot: Seat | undefined = this.free(seats.length)[0];
        if (!spot) { seats = null; break; }
        seats = [...seats, spot];
      }
    }
    if (!seats) this.touched = false;
    this.seats = seats ?? list[0]?.seats ?? [{ x: 0, y: 0, turn: 0 }];
    this.ids = [...ids];
    for (const id of this.answered.keys()) if (!ids.includes(id)) this.answered.delete(id);
    this.ready.hidden = !list.length;
    this.ready.replaceChildren(...list.map((p) => el('button', { type: 'button', class: 'opt', onclick: () => { SOUND.click(); this.seats = p.seats; this.touched = true; this.update(); } }, el('b', {}, p.name))));
  }

  private move(i: number, seat: Seat | undefined) {
    if (!seat) return;
    this.seats = this.seats.map((s, j) => (j === i ? seat : s));
    this.touched = true;
    if (this.host) return this.update();
    this.wanted = { seat, at: performance.now() };
    this.ask?.(seat);
    this.draw();
  }

  private fits(i: number, s: Seat) {
    return this.valid(this.seats.map((o, j) => (j === i ? s : o)));
  }

  /** Lugares livres para um celular: na frente de cada outro (virado para ele) e dos dois lados. */
  private free(i: number): Seat[] {
    const spots: Seat[] = [];
    this.seats.forEach((o, j) => {
      if (j === i) return;
      const up = [[0, -1], [1, 0], [0, 1], [-1, 0]][o.turn];
      const [front, side] = [this.height + this.gap, this.width + this.gap];
      for (const s of [
        { x: o.x + up[0] * front, y: o.y + up[1] * front, turn: (o.turn + 2) % 4 },
        { x: o.x - up[1] * side, y: o.y + up[0] * side, turn: o.turn },
        { x: o.x + up[1] * side, y: o.y - up[0] * side, turn: o.turn },
      ]) {
        const now = this.seats[i];
        const taken = [...spots, now].some((p) => Math.hypot(p.x - s.x, p.y - s.y) < 45);
        if (!taken && this.fits(i, s)) spots.push(s);
      }
    });
    return spots;
  }

  paint(colors: string[]) {
    this.colors = colors;
    this.draw();
  }

  private point(e: PointerEvent) {
    const r = this.map.getBoundingClientRect();
    const [x, y, w, h] = this.box;
    const k = Math.max(w / r.width, h / r.height);
    return { x: x + w / 2 + (e.clientX - r.left - r.width / 2) * k, y: y + h / 2 + (e.clientY - r.top - r.height / 2) * k };
  }

  private valid(seats: Seat[]) {
    return new DiscTableShape(seats, this.width, this.height, this.gap).valid;
  }

  /** O encaixe válido mais perto de onde o celular foi solto. */
  private snap(i: number, s: Seat): Seat | null {
    const half = (t: number) => (t % 2 ? [this.height / 2, this.width / 2] : [this.width / 2, this.height / 2]);
    const [w, h] = half(s.turn);
    const spots: Seat[] = [];
    this.seats.forEach((o, j) => {
      if (j === i) return;
      const [ow, oh] = half(o.turn);
      for (const side of [-1, 1]) {
        const reach = ow + w;
        const reachY = oh + h;
        // Encostado de lado ou em cima, alinhado pelas pontas, pelo meio ou onde foi solto.
        for (const y of [o.y - oh + h, o.y, o.y + oh - h, Math.max(o.y - reachY + 30, Math.min(o.y + reachY - 30, s.y))]) spots.push({ ...s, x: o.x + side * (reach + this.gap), y });
        for (const x of [o.x - ow + w, o.x, o.x + ow - w, Math.max(o.x - reach + 30, Math.min(o.x + reach - 30, s.x))]) spots.push({ ...s, x, y: o.y + side * (reachY + this.gap) });
      }
    });
    // Alinhado vale mais que solto: desconta um pouco da distância.
    const cost = (p: Seat, k: number) => Math.hypot(p.x - s.x, p.y - s.y) + (k % 4 === 3 ? 14 : 0);
    return spots.map((p, k) => ({ p, c: cost(p, k) })).sort((a, b) => a.c - b.c).find(({ p }) => this.valid(this.seats.map((o, j) => (j === i ? p : o))))?.p ?? null;
  }

  private place(s: Seat) {
    return `translate(${s.x} ${s.y}) rotate(${s.turn * 90})`;
  }

  private update() {
    this.draw();
    this.changed();
  }

  private draw() {
    if (!this.seats.length || this.drag) return;
    const spots = this.me >= 0 && this.count > 1 ? this.free(this.me) : [];
    const b = new DiscTableShape([...this.seats, ...spots], this.width, this.height, this.gap).bounds;
    const pad = 16;
    this.box = [b.x0 - pad, b.y0 - pad, b.x1 - b.x0 + pad * 2, b.y1 - b.y0 + pad * 2];
    this.map.setAttribute('viewBox', this.box.join(' '));
    this.map.replaceChildren(...spots.map((s, i) => {
      const g = svg('g', { 'data-spot': i, class: 'spot', transform: this.place(s) });
      const [w, h] = [this.width - 8, this.height - 8];
      g.append(svg('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: 9 }), svg('path', { d: 'M-16 0H16M0 -16V16' }));
      return g;
    }), ...this.seats.map((s, i) => {
      const [w, h] = [this.width, this.height];
      const g = svg('g', { 'data-i': i, transform: this.place(s) });
      const n = svg('text', { x: 0, y: 14, 'text-anchor': 'middle', transform: `rotate(${-s.turn * 90})` });
      n.textContent = String(i + 1);
      if (i === this.me) {
        g.setAttribute('class', 'me');
        const t = svg('text', { x: 0, y: 42, 'text-anchor': 'middle', class: 'you', transform: `rotate(${-s.turn * 90})` });
        t.textContent = 'Você';
        g.append(t);
      }
      g.prepend(svg('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: 9, class: 'phone' }), svg('rect', { x: -22, y: h / 2 - 9, width: 44, height: 9, fill: this.colors[i] ?? '#fff' }), n);
      return g;
    }));
  }
}
