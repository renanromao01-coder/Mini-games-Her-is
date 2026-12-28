import './discos.css';
import { DiscTableShape, presets, type Seat } from '../../../shared/mesa-discos';
import { SOUND } from '../ui/audio';
import { el } from '../ui/kit';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag: string, attrs: Record<string, string | number>) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

/** Mapa da mesa: mostra como os celulares estão e deixa arrastar e girar cada um. */
export class SeatEditor {
  readonly node: HTMLElement;
  seats: Seat[] = [];
  private readonly map = svg('svg', { class: 'seat-map', role: 'img', 'aria-label': 'Posição dos celulares na mesa' }) as SVGSVGElement;
  private readonly ready = el('div', { class: 'opts presets' });
  private colors: string[] = [];
  private box = [0, 0, 1, 1];
  private drag: { i: number; id: number; x: number; y: number; sx: number; sy: number; moved: boolean } | null = null;

  constructor(private readonly width: number, private readonly height: number, private readonly gap: number, private readonly changed: () => void, edge = 'o gol') {
    this.node = el('div', { class: 'seat-editor' }, el('h3', {}, 'Como os celulares estão na mesa'), this.ready, this.map as unknown as HTMLElement,
      el('p', {}, `Arraste para mudar de lugar. Toque para girar. A faixa colorida é ${edge}, do lado de quem joga.`));
    this.map.addEventListener('pointerdown', (e) => {
      const i = Number((e.target as Element).closest('g')?.getAttribute('data-i') ?? -1);
      if (i < 0) return;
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
        this.seats = this.seats.map((s, i) => (i === d.i ? next : s));
        break;
      }
      SOUND.click();
      this.update();
    });
  }

  get count() {
    return this.seats.length;
  }

  setCount(n: number) {
    if (n === this.count) return;
    const list = presets(n, this.width, this.height, this.gap);
    this.seats = list[0].seats;
    this.ready.replaceChildren(...list.map((p) => el('button', { type: 'button', class: 'opt', onclick: () => { SOUND.click(); this.seats = p.seats; this.update(); } }, el('b', {}, p.name))));
    this.update();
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
    if (!this.seats.length) return;
    const b = new DiscTableShape(this.seats, this.width, this.height, this.gap).bounds;
    const pad = 46;
    this.box = [b.x0 - pad, b.y0 - pad, b.x1 - b.x0 + pad * 2, b.y1 - b.y0 + pad * 2];
    this.map.setAttribute('viewBox', this.box.join(' '));
    this.map.replaceChildren(...this.seats.map((s, i) => {
      const [w, h] = [this.width, this.height];
      const g = svg('g', { 'data-i': i, transform: this.place(s) });
      const n = svg('text', { x: 0, y: 14, 'text-anchor': 'middle', transform: `rotate(${-s.turn * 90})` });
      n.textContent = String(i + 1);
      g.append(svg('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: 9, class: 'phone' }), svg('rect', { x: -22, y: h / 2 - 9, width: 44, height: 9, fill: this.colors[i] ?? '#fff' }), n);
      return g;
    }));
  }
}
