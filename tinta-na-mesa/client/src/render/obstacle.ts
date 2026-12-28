import { CONFIG } from '../../../shared/config';
import type { Obstacle } from '../../../shared/obstacles';
import { makeRng, type Rng } from '../../../shared/rng';
import { mix, rgba, type Palette, type RGB } from './palette';
import { obstaclePath } from './scenery';

/**
 * Obstáculos com volume. A silhueta continua sendo exatamente a área de colisão: o volume vem
 * de laterais inclinadas dentro dela, claras ou escuras conforme a direção da luz.
 */

const V = CONFIG.visual;
const BEVEL = { caixote: 1.7, barreira: 2.1, barril: 1.5 } as const;
const WOOD: RGB = [196, 141, 86];
const CONCRETE: RGB = [158, 160, 165];
const METAL: RGB = [88, 104, 136];

type Ctx = CanvasRenderingContext2D;

const line = (ctx: Ctx, x1: number, y1: number, x2: number, y2: number) => {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
};

/** Clareia ou escurece uma cor conforme o quanto a face olha para a luz (-1 a 1). */
function faceColor(pal: Palette, base: RGB, facing: number): string {
  const k = V.relief.obstacles;
  const lit = pal.material(base);
  const shade = facing > 0 ? mix(lit, [255, 250, 238], 0.16 * facing * k) : lit;
  // Laterais sempre abaixo do topo; as de costas para a luz, bem mais escuras.
  return rgba(mix(shade, pal.material([24, 20, 40]), (0.26 - 0.24 * facing) * k));
}

export function drawObstacleRelief(ctx: Ctx, o: Obstacle, pal: Palette, gloss: boolean, seed: number): void {
  const rng = makeRng(seed ^ Math.imul(o.id + 1, 0x9e3779b1));
  ctx.save();
  obstaclePath(ctx, o);
  ctx.clip();
  if (o.kind === 'barril') barrel(ctx, o, pal, gloss, rng);
  else {
    const base = o.kind === 'caixote' ? WOOD : CONCRETE;
    const b = BEVEL[o.kind];
    const [x, y, r, d] = [o.x, o.y, o.x + o.w, o.y + o.h];
    const sides: [number, number, number[][]][] = [
      [0, -1, [[x, y], [r, y], [r - b, y + b], [x + b, y + b]]],
      [1, 0, [[r, y], [r, d], [r - b, d - b], [r - b, y + b]]],
      [0, 1, [[r, d], [x, d], [x + b, d - b], [r - b, d - b]]],
      [-1, 0, [[x, d], [x, y], [x + b, y + b], [x + b, d - b]]],
    ];
    for (const [nx, ny, pts] of sides) {
      ctx.fillStyle = faceColor(pal, base, nx * pal.lx + ny * pal.ly);
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.fill();
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + b, y + b, o.w - 2 * b, o.h - 2 * b);
    ctx.clip();
    if (o.kind === 'caixote') crateTop(ctx, o, b, pal, gloss, rng);
    else barrierTop(ctx, o, b, pal, rng);
    ctx.restore();
  }
  ctx.restore();
  obstacleEdges(ctx, o, pal);
}

/** Chanfro: linha de luz nas quinas voltadas para a luz, de sombra nas outras, e o contorno. */
export function obstacleEdges(ctx: Ctx, o: Obstacle, pal: Palette, painted = false): void {
  const k = V.relief.obstacles;
  ctx.save();
  if (painted) {
    // A tinta cobriu as laterais: um anel de sombra devolve a altura.
    ctx.save();
    obstaclePath(ctx, o);
    ctx.clip();
    ctx.lineWidth = 2 * BEVEL[o.kind];
    ctx.strokeStyle = pal.shadow(0.3 * k);
    obstaclePath(ctx, o);
    ctx.stroke();
    ctx.restore();
  }
  if (o.kind === 'barril') {
    const cx = o.x + o.w / 2;
    const cy = o.y + o.h / 2;
    const r = o.w / 2 - BEVEL.barril;
    ctx.lineWidth = 0.55;
    ctx.strokeStyle = pal.highlight(0.75 * k);
    ctx.beginPath();
    ctx.arc(cx, cy, r, pal.angle - 1.2, pal.angle + 1.2);
    ctx.stroke();
    ctx.strokeStyle = pal.shadow(0.55 * k);
    ctx.beginPath();
    ctx.arc(cx, cy, r, pal.angle + Math.PI - 1.3, pal.angle + Math.PI + 1.3);
    ctx.stroke();
  } else {
    const b = BEVEL[o.kind];
    const [x, y, r, d] = [o.x + b, o.y + b, o.x + o.w - b, o.y + o.h - b];
    ctx.lineWidth = 0.5;
    ctx.lineCap = 'round';
    for (const [nx, ny, x1, y1, x2, y2] of [
      [0, -1, x, y, r, y], [1, 0, r, y, r, d], [0, 1, r, d, x, d], [-1, 0, x, d, x, y],
    ]) {
      const facing = nx * pal.lx + ny * pal.ly;
      ctx.strokeStyle = facing > 0 ? pal.highlight((0.3 + 0.55 * facing) * k) : pal.shadow((0.15 + 0.4 * -facing) * k);
      line(ctx, x1, y1, x2, y2);
    }
  }
  ctx.strokeStyle = 'rgba(28,24,38,.8)';
  ctx.lineWidth = 0.75;
  obstaclePath(ctx, o);
  ctx.stroke();
  ctx.restore();
}

function crateTop(ctx: Ctx, o: Obstacle, b: number, pal: Palette, gloss: boolean, rng: Rng) {
  const x = o.x + b;
  const y = o.y + b;
  const w = o.w - 2 * b;
  const h = o.h - 2 * b;
  const planks = 4;
  for (let i = 0; i < planks; i++) {
    const top = y + (h * i) / planks;
    const tall = h / planks;
    ctx.fillStyle = rgba(pal.material(mix(WOOD, [225, 178, 122], 0.35 + rng() * 0.5)));
    ctx.fillRect(x, top, w, tall);
    // Veios
    ctx.lineWidth = 0.2;
    for (let v = 0; v < 4; v++) {
      const vy = top + tall * (0.15 + rng() * 0.7);
      ctx.strokeStyle = pal.css('#8a5a30', 0.3 + rng() * 0.3);
      ctx.beginPath();
      ctx.moveTo(x, vy);
      ctx.bezierCurveTo(x + w * 0.3, vy + (rng() - 0.5) * 1.6, x + w * 0.6, vy + (rng() - 0.5) * 1.6, x + w, vy + (rng() - 0.5));
      ctx.stroke();
    }
    ctx.lineWidth = 0.35;
    ctx.strokeStyle = pal.css('#5f3a1c', 0.75);
    if (i) line(ctx, x, top, x + w, top);
  }

  // Travessa e moldura por cima, cada uma com sombra e quina iluminada
  const board = (x1: number, y1: number, x2: number, y2: number, width: number) => {
    ctx.lineCap = 'butt';
    ctx.lineWidth = width;
    ctx.strokeStyle = pal.shadow(0.45);
    line(ctx, x1 - pal.lx * 0.6, y1 - pal.ly * 0.6, x2 - pal.lx * 0.6, y2 - pal.ly * 0.6);
    ctx.strokeStyle = pal.css('#dcab74');
    line(ctx, x1, y1, x2, y2);
    const len = Math.hypot(x2 - x1, y2 - y1);
    let nx = -(y2 - y1) / len;
    let ny = (x2 - x1) / len;
    if (nx * pal.lx + ny * pal.ly < 0) [nx, ny] = [-nx, -ny];
    const off = width / 2 - 0.15;
    ctx.lineWidth = 0.3;
    ctx.strokeStyle = pal.highlight(0.6);
    line(ctx, x1 + nx * off, y1 + ny * off, x2 + nx * off, y2 + ny * off);
  };
  const m = 0.9;
  if (rng() < 0.5) board(x, y, x + w, y + h, 1.9);
  else board(x + w, y, x, y + h, 1.9);
  board(x, y + m, x + w, y + m, 1.8);
  board(x, y + h - m, x + w, y + h - m, 1.8);
  board(x + m, y, x + m, y + h, 1.8);
  board(x + w - m, y, x + w - m, y + h, 1.8);
  ctx.fillStyle = pal.css('#4d3a2c');
  for (const nx of [x + m, x + w - m]) {
    for (const ny of [y + m, y + h - m]) {
      ctx.beginPath();
      ctx.arc(nx, ny, 0.32, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (gloss && V.gloss.wood > 0) sheen(ctx, o, pal, V.gloss.wood * 0.55);
}

/** Brilho largo e difuso de superfície semifosca, mais forte do lado da luz. */
function sheen(ctx: Ctx, o: Obstacle, pal: Palette, alpha: number) {
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  const r = Math.max(o.w, o.h) / 2;
  const g = ctx.createLinearGradient(cx + pal.lx * r, cy + pal.ly * r, cx - pal.lx * r * 0.6, cy - pal.ly * r * 0.6);
  g.addColorStop(0, pal.highlight(alpha));
  g.addColorStop(1, pal.highlight(0));
  ctx.fillStyle = g;
  ctx.fillRect(o.x, o.y, o.w, o.h);
}

function barrierTop(ctx: Ctx, o: Obstacle, b: number, pal: Palette, rng: Rng) {
  const horizontal = o.w > o.h;
  const long = Math.max(o.w, o.h);
  ctx.fillStyle = pal.css('#c3c4c4');
  ctx.fillRect(o.x, o.y, o.w, o.h);
  // Faixas pintadas, já gastas
  ctx.fillStyle = pal.css('#59606e', 0.75);
  for (let d = 1; d < long; d += 7.5) {
    ctx.beginPath();
    if (horizontal) {
      ctx.moveTo(o.x + d, o.y + o.h);
      ctx.lineTo(o.x + d + 3.6, o.y + o.h);
      ctx.lineTo(o.x + d + 6, o.y);
      ctx.lineTo(o.x + d + 2.4, o.y);
    } else {
      ctx.moveTo(o.x, o.y + d + 2.4);
      ctx.lineTo(o.x, o.y + d + 6);
      ctx.lineTo(o.x + o.w, o.y + d + 3.6);
      ctx.lineTo(o.x + o.w, o.y + d);
    }
    ctx.fill();
  }
  // Desgaste: poros, arranhões e lascas na quina
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = rng() < 0.6 ? pal.css('#c9c9c6', 0.6) : pal.css('#5c5c60', 0.5);
    const s = 0.15 + rng() * 0.5;
    ctx.fillRect(o.x + rng() * o.w, o.y + rng() * o.h, s, s);
  }
  for (let i = 0; i < 5; i++) {
    const along = rng() * long;
    const first = rng() < 0.5;
    const cx = horizontal ? o.x + along : first ? o.x + b : o.x + o.w - b;
    const cy = horizontal ? (first ? o.y + b : o.y + o.h - b) : o.y + along;
    const s = 0.5 + rng() * 0.7;
    ctx.fillStyle = pal.css('#77777b', 0.9);
    ctx.beginPath();
    ctx.ellipse(cx, cy, s * 1.3, s * 0.7, horizontal ? 0 : Math.PI / 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function barrel(ctx: Ctx, o: Obstacle, pal: Palette, gloss: boolean, rng: Rng) {
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  const R = o.w / 2;
  const r = R - BEVEL.barril;
  const across = (radius: number, from: string, to: string) => {
    const g = ctx.createLinearGradient(cx + pal.lx * radius, cy + pal.ly * radius, cx - pal.lx * radius, cy - pal.ly * radius);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    return g;
  };
  const disc = (radius: number, fill: string | CanvasGradient) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  // Lateral arredondada e tampa um pouco funda: o degradê se inverte dentro dela
  disc(R, across(R, faceColor(pal, METAL, 1), faceColor(pal, METAL, -1)));
  disc(r, rgba(mix(pal.material(METAL), [255, 255, 255], 0.16)));

  // Faixas pintadas na tampa
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 0.7, 0, Math.PI * 2);
  ctx.clip();
  const turn = rng() * Math.PI;
  ctx.translate(cx, cy);
  ctx.rotate(turn);
  ctx.fillStyle = pal.css('#e9e6dc', 0.85);
  ctx.fillRect(-R, -1.9, 2 * R, 1.3);
  ctx.fillRect(-R, 0.6, 2 * R, 1.3);
  ctx.restore();

  // Ferrugem subindo pela borda
  for (let i = 0; i < 9; i++) {
    const a = turn + (rng() - 0.5) * 2.6 + (i % 2 ? Math.PI : 0);
    const d = r * (0.72 + rng() * 0.4);
    ctx.fillStyle = pal.css(rng() < 0.5 ? '#8a4a25' : '#6d3a22', 0.35 + rng() * 0.35);
    ctx.beginPath();
    ctx.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.5 + rng() * 0.9, 0.35 + rng() * 0.5, a + 1.57, 0, Math.PI * 2);
    ctx.fill();
  }
  disc(r - 0.4, across(r, pal.shadow(0.4 * V.relief.obstacles), pal.highlight(0.2 * V.relief.obstacles)));
  ctx.fillStyle = pal.css('#2b3347');
  ctx.beginPath();
  ctx.arc(cx + Math.cos(turn + 1.57) * 2.9, cy + Math.sin(turn + 1.57) * 2.9, 0.65, 0, Math.PI * 2);
  ctx.fill();

  if (gloss && V.gloss.metal > 0) {
    // Reflexo pontual do metal
    const hx = cx + pal.lx * R * 0.5;
    const hy = cy + pal.ly * R * 0.5;
    const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 2.1);
    g.addColorStop(0, pal.highlight(V.gloss.metal));
    g.addColorStop(0.3, pal.highlight(V.gloss.metal * 0.55));
    g.addColorStop(1, pal.highlight(0));
    ctx.fillStyle = g;
    ctx.fillRect(hx - 2.2, hy - 2.2, 4.4, 4.4);
  }
}
