import { CONFIG } from '../../../shared/config';
import { makeRng } from '../../../shared/rng';
import type { Palette } from './palette';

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

/** Personagem visto de cima, olhando para `angle`. `walk` é a fase do passo (0 = parado). */
export function drawCharacter(
  ctx: CanvasRenderingContext2D,
  o: { x: number; y: number; angle: number; color: number; walk: number; recoil: number; flash: number; stains: Stain[] },
  pal: Palette,
  gloss: boolean,
): void {
  const color = pal.paints[o.color].wet;
  const swing = Math.sin(o.walk) * 1.6;

  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.rotate(o.angle);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.75;
  ctx.lineJoin = 'round';

  const shape = (fill: string, path: () => void) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    path();
    ctx.fill();
    ctx.stroke();
  };

  // Pés
  shape(pal.css('#3b3548'), () => ctx.ellipse(swing, -2.7, 1.9, 1.2, 0, 0, Math.PI * 2));
  shape(pal.css('#3b3548'), () => ctx.ellipse(-swing, 2.7, 1.9, 1.2, 0, 0, Math.PI * 2));

  // Pistola de tinta, com o reservatório da cor do jogador
  const back = -o.recoil * 1.4;
  shape(pal.css('#4a4458'), () => ctx.roundRect(2.4 + back, 1.1, 6.6, 1.9, 0.5));
  shape(pal.css('#f4f2ee'), () => ctx.roundRect(8.2 + back, 0.8, 1.3, 2.5, 0.4));
  shape(color, () => ctx.arc(5.2 + back, 3.4, 1.35, 0, Math.PI * 2));

  // Ombros e mãos
  shape(color, () => ctx.ellipse(-0.6, 0, 3.1, 4.9, 0, 0, Math.PI * 2));
  shape(pal.css('#f7d3b5'), () => ctx.arc(3.7 + back, 3.4, 1.15, 0, Math.PI * 2));
  shape(pal.css('#f7d3b5'), () => ctx.arc(4.5 + back, 0.2, 1.15, 0, Math.PI * 2));

  // Capacete: cor, faixa branca e visor
  shape(color, () => ctx.arc(0, 0, 3.7, 0, Math.PI * 2));
  ctx.fillStyle = 'rgba(255,255,255,.88)';
  ctx.fillRect(-3.3, -0.65, 4.6, 1.3);
  shape(pal.css('#2f3a5c'), () => {
    ctx.arc(0, 0, 3.7, -0.85, 0.85);
    ctx.quadraticCurveTo(1.5, 0, Math.cos(0.85) * 3.7, -Math.sin(0.85) * 3.7);
  });

  if (o.stains.length) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(-0.6, 0, 3.1, 4.9, 0, 0, Math.PI * 2);
    ctx.arc(0, 0, 3.7, 0, Math.PI * 2);
    ctx.clip();
    for (const s of o.stains) {
      ctx.fillStyle = pal.paints[s.color].wet;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.arc(s.x + s.r, s.y + s.r * 0.7, s.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.rotate(-o.angle);
  // Reflexo na direção da luz global, qualquer que seja o lado para onde ele olha
  if (gloss) {
    const k = CONFIG.visual.gloss.helmet;
    for (const [d, r, alpha] of [[1.7, 1.35, 0.4], [1.95, 0.75, 1]]) {
      ctx.fillStyle = pal.highlight(alpha * k);
      ctx.beginPath();
      ctx.arc(pal.lx * d, pal.ly * d, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath();
    ctx.ellipse(-1.3, -1.9, 1, 0.6, -0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  if (o.flash > 0) {
    ctx.globalAlpha = o.flash * 0.8;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
