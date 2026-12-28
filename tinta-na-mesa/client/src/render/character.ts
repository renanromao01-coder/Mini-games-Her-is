import { CONFIG } from '../../../shared/config';
import { makeRng } from '../../../shared/rng';
import { mix, rgba, type Palette } from './palette';

const INK = '#241f30';

/** Mancha no corpo do personagem, em coordenadas dele. */
export interface Stain {
  x: number;
  y: number;
  r: number;
  color: number;
}

export function makeStain(color: number, seed: number): Stain {
  const rng = makeRng(seed);
  const a = rng() * Math.PI * 2;
  const d = 1.2 + rng() * 3;
  return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: 0.9 + rng() * 1.1, color };
}

const TAU = Math.PI * 2;

const path = (draw: (p: Path2D) => void) => {
  const p = new Path2D();
  draw(p);
  return p;
};

/** Peças do personagem olhando para a direita. A pistola fica no eixo do tiro. */
function buildParts() {
  return {
    foot: path((p) => p.ellipse(0, 0, 2.1, 1.35, 0, 0, TAU)),
    tank: path((p) => p.roundRect(-6.4, -2.3, 3.6, 4.6, 1.3)),
    gun: path((p) => {
      p.roundRect(3, -1.05, 5.2, 2.1, 0.6);
      p.roundRect(7.6, -1.45, 2.1, 2.9, 0.7);
    }),
    body: path((p) => p.ellipse(-1, 0, 3.3, 5, 0, 0, TAU)),
    arms: path((p) => {
      p.ellipse(2.1, -2.75, 2.9, 1.25, 0.5, 0, TAU);
      p.closePath();
      p.moveTo(2.1, 2.75);
      p.ellipse(2.1, 2.75, 2.9, 1.25, -0.5, 0, TAU);
    }),
    hands: path((p) => {
      p.arc(4.5, -1.35, 1.2, 0, TAU);
      p.moveTo(6.9, 1.3);
      p.arc(5.7, 1.3, 1.2, 0, TAU);
    }),
    helmet: path((p) => p.arc(-0.5, 0, 4, 0, TAU)),
    visor: path((p) => {
      p.arc(-0.5, 0, 3.65, -0.95, 0.95);
      p.quadraticCurveTo(0.9, 0, -0.5 + Math.cos(0.95) * 3.65, -Math.sin(0.95) * 3.65);
    }),
  };
}
let parts: ReturnType<typeof buildParts> | undefined;

/** Personagem visto de cima, olhando para `angle`. `walk` é a fase do passo (0 = parado). */
export function drawCharacter(
  ctx: CanvasRenderingContext2D,
  o: { x: number; y: number; angle: number; color: number; walk: number; recoil: number; flash: number; stains: Stain[] },
  pal: Palette,
  gloss: boolean,
): void {
  const P = (parts ??= buildParts());
  const paint = pal.paints[o.color];
  const swing = Math.sin(o.walk) * 2;
  const back = -o.recoil * 1.6;
  // Luz global vista pelo personagem girado
  const lx = pal.lx * Math.cos(o.angle) + pal.ly * Math.sin(o.angle);
  const ly = -pal.lx * Math.sin(o.angle) + pal.ly * Math.cos(o.angle);
  const ball = (r: number, light: number) => {
    const g = ctx.createRadialGradient(lx * r * 0.5, ly * r * 0.5, r * 0.1, 0, 0, r * 1.15);
    g.addColorStop(0, rgba(mix(paint.rgb, [255, 255, 255], light)));
    g.addColorStop(0.45, paint.wet);
    g.addColorStop(1, paint.dark);
    return g;
  };
  const dark = pal.css('#3a3448');
  const layers: [Path2D, string | CanvasGradient, number, number][] = [
    [P.foot, dark, swing - 0.4, -2.6],
    [P.foot, dark, -swing - 0.4, 2.6],
    [P.tank, pal.css('#e9edf2'), 0, 0],
    [P.gun, pal.css('#4b4660'), back, 0],
    [P.body, ball(5, 0.25), 0, 0],
    [P.arms, ball(5, 0.3), back * 0.6, 0],
    [P.hands, dark, back, 0],
    [P.helmet, ball(4, 0.5), 0, 0],
  ];

  ctx.save();
  ctx.translate(o.x, o.y);
  // Balanço leve do corpo ao andar
  ctx.rotate(o.angle + Math.sin(o.walk) * 0.05);
  ctx.lineJoin = 'round';
  // Contorno claro e depois escuro em volta do conjunto: destaca o personagem até na tinta da cor dele.
  for (const [width, color] of [[2.3, 'rgba(255,255,255,.92)'], [1.25, INK]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (const [shape, , dx, dy] of layers) {
      ctx.translate(dx, dy);
      ctx.stroke(shape);
      ctx.translate(-dx, -dy);
    }
  }
  ctx.lineWidth = 0.35;
  ctx.strokeStyle = 'rgba(36,31,48,.6)';
  for (const [shape, fill, dx, dy] of layers) {
    ctx.translate(dx, dy);
    ctx.fillStyle = fill;
    ctx.fill(shape);
    ctx.stroke(shape);
    ctx.translate(-dx, -dy);
  }

  // Reservatório de tinta nas costas, bico da pistola e faixa do capacete
  ctx.fillStyle = paint.wet;
  ctx.beginPath();
  ctx.roundRect(-5.9, -1.75, 1.7, 3.5, 0.7);
  ctx.roundRect(8.3 + back, -1.1, 0.95, 2.2, 0.35);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.92)';
  ctx.beginPath();
  ctx.roundRect(-4.3, -0.7, 4.6, 1.4, 0.5);
  ctx.fill();
  ctx.fillStyle = pal.css('#232b47');
  ctx.fill(P.visor);
  ctx.stroke(P.visor);
  ctx.strokeStyle = 'rgba(160,215,255,.85)';
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.arc(-0.5, 0, 3, -0.7, -0.15);
  ctx.stroke();

  if (o.stains.length) {
    ctx.save();
    const area = new Path2D(P.body);
    area.addPath(P.helmet);
    ctx.clip(area);
    for (const s of o.stains) {
      ctx.fillStyle = pal.paints[s.color].wet;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.arc(s.x + s.r, s.y + s.r * 0.7, s.r * 0.45, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // Reflexo na direção da luz global, qualquer que seja o lado para onde ele olha
  const k = gloss ? CONFIG.visual.gloss.helmet : 0.7;
  for (const [d, r, alpha] of [[1.8, 1.3, 0.35], [2.1, 0.7, 1]]) {
    ctx.fillStyle = pal.highlight(alpha * k);
    ctx.beginPath();
    ctx.arc(-0.5 + lx * d, ly * d, r, 0, TAU);
    ctx.fill();
  }

  if (o.flash > 0) {
    ctx.globalAlpha = o.flash * 0.8;
    ctx.fillStyle = '#fff';
    ctx.fill(P.body);
    ctx.fill(P.helmet);
  }
  ctx.restore();
}
