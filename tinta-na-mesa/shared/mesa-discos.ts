/**
 * Mesa de discos montada com celulares em qualquer posição: um na frente do outro, lado a lado, em L, em cruz.
 * Cada celular é um retângulo com o gol na borda de baixo (de quem joga nele). Onde duas bordas se encostam,
 * abre uma passagem; o resto é parede.
 */

/** Centro do celular na mesa e quantos quartos de volta ele está girado (0: gol para baixo). */
export interface Seat { x: number; y: number; turn: number }
export interface Wall { x: number; y: number; /** Direção ao longo da parede. */ tx: number; ty: number; /** Para dentro. */ nx: number; ny: number; length: number; seat: number; /** Tampa lateral de uma passagem. */ cap: boolean }
export interface Seam { a: number; b: number; x: number; y: number; tx: number; ty: number; nx: number; ny: number; length: number }
interface Rect { x0: number; y0: number; x1: number; y1: number }
interface Point { x: number; y: number }

const COS = [1, 0, -1, 0];
const SIN = [0, 1, 0, -1];
/** Passagem menor que isto não deixa o disco passar com folga: vira parede. */
const NARROW = 22;

export class DiscTableShape {
  readonly rects: Rect[];
  readonly walls: Wall[] = [];
  readonly seams: Seam[] = [];
  readonly bounds: Rect;

  constructor(readonly seats: readonly Seat[], readonly width: number, readonly height: number, readonly gap: number) {
    this.rects = seats.map((_, i) => this.rectOf(i));
    this.bounds = this.rects.reduce((b, r) => ({ x0: Math.min(b.x0, r.x0), y0: Math.min(b.y0, r.y0), x1: Math.max(b.x1, r.x1), y1: Math.max(b.y1, r.y1) }));
    const caps: Wall[] = [];
    this.rects.forEach((r, i) => {
      for (const s of sides(r)) {
        // A borda do gol nunca é passagem.
        if (this.toLocal(i, { x: s.x + s.tx * s.length / 2, y: s.y + s.ty * s.length / 2 }).y > height / 2 - 1) continue;
        const open: [number, number][] = [];
        this.rects.forEach((o, j) => {
          if (i === j) return;
          for (const q of sides(o)) {
            if (q.nx !== -s.nx || q.ny !== -s.ny || this.goalSide(j, q)) continue;
            const apart = -((q.x - s.x) * s.nx + (q.y - s.y) * s.ny);
            if (Math.abs(apart - gap) > 1.5) continue;
            const at = (q.x - s.x) * s.tx + (q.y - s.y) * s.ty;
            const from = Math.max(0, at);
            const to = Math.min(s.length, at + q.length);
            if (to - from < NARROW) continue;
            open.push([from, to]);
            if (i > j) continue;
            const mid = -gap / 2;
            this.seams.push({ a: i, b: j, x: s.x + s.tx * from + s.nx * mid, y: s.y + s.ty * from + s.ny * mid, tx: s.tx, ty: s.ty, nx: s.nx, ny: s.ny, length: to - from });
            for (const [t, dir] of [[from, 1], [to, -1]]) {
              caps.push({ x: s.x + s.tx * t, y: s.y + s.ty * t, tx: -s.nx, ty: -s.ny, nx: s.tx * dir, ny: s.ty * dir, length: gap, seat: -1, cap: true });
            }
          }
        });
        open.sort((a, b) => a[0] - b[0]);
        let t = 0;
        for (const [from, to] of [...open, [s.length, s.length]]) {
          if (from - t > 0.5) this.walls.push({ ...s, x: s.x + s.tx * t, y: s.y + s.ty * t, length: from - t, seat: i, cap: false });
          t = to;
        }
      }
    });
    // No encontro de quatro celulares o centro fica aberto, sem um pino no meio.
    const middle = (c: Wall) => `${Math.round(c.x + c.tx * gap / 2 - c.nx * gap / 2)},${Math.round(c.y + c.ty * gap / 2 - c.ny * gap / 2)}`;
    this.walls.push(...caps.filter((c) => caps.filter((o) => middle(o) === middle(c)).length < 4));
  }

  private rectOf(i: number): Rect {
    const { x, y, turn } = this.seats[i];
    const [w, h] = turn % 2 ? [this.height, this.width] : [this.width, this.height];
    return { x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 };
  }

  private goalSide(i: number, s: { nx: number; ny: number }) {
    const up = this.dirToGlobal(i, 0, -1);
    return s.nx === up.x && s.ny === up.y;
  }

  /** Para as coordenadas de quem joga nesse celular: x para a direita, y para o próprio gol, zero no centro. */
  toLocal(i: number, p: Point): Point {
    const s = this.seats[i];
    const [dx, dy] = [p.x - s.x, p.y - s.y];
    return { x: dx * COS[s.turn] + dy * SIN[s.turn], y: dy * COS[s.turn] - dx * SIN[s.turn] };
  }
  toGlobal(i: number, x: number, y: number): Point {
    const d = this.dirToGlobal(i, x, y);
    return { x: this.seats[i].x + d.x, y: this.seats[i].y + d.y };
  }
  dirToLocal(i: number, vx: number, vy: number): Point {
    const { turn } = this.seats[i];
    return { x: vx * COS[turn] + vy * SIN[turn], y: vy * COS[turn] - vx * SIN[turn] };
  }
  dirToGlobal(i: number, vx: number, vy: number): Point {
    const { turn } = this.seats[i];
    return { x: vx * COS[turn] - vy * SIN[turn] + 0, y: vx * SIN[turn] + vy * COS[turn] + 0 };
  }
  goal(i: number): Point {
    return this.toGlobal(i, 0, this.height / 2);
  }

  /** Celular em que o ponto está; -1 no vão entre eles. */
  at(p: Point): number {
    return this.rects.findIndex((r) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1);
  }

  /** Até onde a mesa está aberta para cada lado desse celular, em coordenadas dele. */
  open(i: number): { left: boolean; right: boolean; top: boolean } {
    const mine = this.seams.filter((s) => s.a === i || s.b === i).map((s) => this.toLocal(i, { x: s.x + s.tx * s.length / 2, y: s.y + s.ty * s.length / 2 }));
    return { left: mine.some((p) => p.x < -this.width / 2), right: mine.some((p) => p.x > this.width / 2), top: mine.some((p) => p.y < -this.height / 2) };
  }

  /** Todos ligados e ninguém por cima de ninguém. */
  get valid(): boolean {
    const clash = this.rects.some((r, i) => this.rects.some((o, j) => j > i && Math.min(r.x1, o.x1) - Math.max(r.x0, o.x0) > 0.5 && Math.min(r.y1, o.y1) - Math.max(r.y0, o.y0) > 0.5));
    if (clash) return false;
    const seen = new Set([0]);
    for (const i of seen) for (const s of this.seams) {
      if (s.a === i) seen.add(s.b);
      if (s.b === i) seen.add(s.a);
    }
    return seen.size === this.seats.length;
  }
}

function sides(r: Rect) {
  const [w, h] = [r.x1 - r.x0, r.y1 - r.y0];
  return [
    { x: r.x0, y: r.y0, tx: 1, ty: 0, nx: 0, ny: 1, length: w },
    { x: r.x0, y: r.y1, tx: 1, ty: 0, nx: 0, ny: -1, length: w },
    { x: r.x0, y: r.y0, tx: 0, ty: 1, nx: 1, ny: 0, length: h },
    { x: r.x1, y: r.y0, tx: 0, ty: 1, nx: -1, ny: 0, length: h },
  ];
}

/** Duas fileiras frente a frente: 0 e 1 na primeira coluna, 2 e 3 na segunda. */
export function facing(count: number, width: number, height: number, gap: number): Seat[] {
  return Array.from({ length: count }, (_, p) => ({ x: width / 2 + (p >> 1) * (width + gap), y: p % 2 ? height / 2 : height * 1.5 + gap, turn: p % 2 ? 2 : 0 }));
}

/** Montagens prontas para `count` celulares; a lista de lugares segue a ordem dos jogadores. */
export function presets(count: number, width: number, height: number, gap: number): { id: string; name: string; seats: Seat[] }[] {
  const [w, h] = [width + gap, height + gap];
  const row = (turns: number[]) => turns.map((turn, i) => ({ x: i * w, y: 0, turn }));
  const list: { id: string; name: string; seats: Seat[] }[] = [];
  if (count === 2) {
    list.push({ id: 'frente', name: 'Frente a frente', seats: facing(2, width, height, gap) });
    list.push({ id: 'lado', name: 'Lado a lado', seats: row([0, 0]) });
    list.push({ id: 'cruzado', name: 'Lado a lado, um de cada lado da mesa', seats: row([0, 2]) });
    list.push({ id: 'canto', name: 'No canto da mesa', seats: [{ x: 0, y: 0, turn: 0 }, { x: (width + height) / 2 + gap, y: -(height - width) / 2, turn: 3 }] });
  }
  if (count === 3) {
    list.push({ id: 'frente', name: 'Dois de um lado, um do outro', seats: [{ x: 0, y: h, turn: 0 }, { x: w / 2, y: 0, turn: 2 }, { x: w, y: h, turn: 0 }] });
    list.push({ id: 'lado', name: 'Lado a lado', seats: row([0, 0, 0]) });
  }
  if (count === 4) {
    list.push({ id: 'frente', name: 'Dois de cada lado', seats: facing(4, width, height, gap) });
    list.push({ id: 'lado', name: 'Lado a lado', seats: row([0, 0, 0, 0]) });
  }
  return list;
}
