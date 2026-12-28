import { CONFIG } from '../../../shared/config';
import type { Rect } from '../../../shared/geometry';
import { hash2 } from './noise';
import { mix, rgba, type Paint, type Palette } from './palette';

const B = CONFIG.visual.beams;
type Ctx = CanvasRenderingContext2D;

/** Distância entre refletores, comprimento do cone e raio da poça de luz, em unidades. */
const LAMP = { cell: 118, reach: 62, pool: 34 };
const MOTE_CELL = 24;

/**
 * Luz volumétrica: faixas de sol ou cones de refletor em posições globais, sorteadas pela
 * semente. São assadas na camada estática, então ficam atrás dos personagens e não custam nada
 * por quadro; só a poeira se move.
 */
export class Beams {
  constructor(private readonly rect: Rect, private readonly seed: number) {}

  /** Faixa de sol número k: centro e meia largura no eixo perpendicular à luz. */
  private band(k: number) {
    return {
      center: (k + 0.2 + 0.6 * hash2(k, 3, this.seed)) * B.spacing,
      half: 8 + 11 * hash2(k, 5, this.seed),
      power: 0.45 + 0.55 * hash2(k, 7, this.seed),
    };
  }

  /** Refletores cuja luz pode alcançar a tela. */
  private lamps() {
    const r = this.rect;
    const pad = LAMP.reach + LAMP.pool;
    const out: { x: number; y: number }[] = [];
    for (let j = Math.floor((r.y - pad) / LAMP.cell); j * LAMP.cell < r.y + r.h + pad; j++) {
      for (let i = Math.floor((r.x - pad) / LAMP.cell); i * LAMP.cell < r.x + r.w + pad; i++) {
        out.push({
          x: (i + 0.25 + 0.5 * hash2(i, j, this.seed + 11)) * LAMP.cell,
          y: (j + 0.25 + 0.5 * hash2(i, j, this.seed + 12)) * LAMP.cell,
        });
      }
    }
    return out;
  }

  bake(ctx: Ctx, pal: Palette): void {
    const r = this.rect;
    if (pal.lamps) {
      for (const l of this.lamps()) this.bakeLamp(ctx, l.x, l.y, pal);
      return;
    }
    // Eixos girados: x acompanha a luz, y é a posição da faixa.
    const corners = [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]];
    const along = corners.map(([x, y]) => -x * pal.lx - y * pal.ly);
    const across = corners.map(([x, y]) => x * pal.ly - y * pal.lx);
    const from = Math.min(...along) - 1;
    const length = Math.max(...along) + 1 - from;
    ctx.save();
    ctx.rotate(pal.angle + Math.PI);
    for (let k = Math.floor(Math.min(...across) / B.spacing) - 1; k * B.spacing < Math.max(...across) + B.spacing; k++) {
      const { center, half, power } = this.band(k);
      const g = ctx.createLinearGradient(0, center - half, 0, center + half);
      g.addColorStop(0, pal.highlight(0));
      g.addColorStop(0.35, pal.highlight(B.sun * power));
      g.addColorStop(0.6, pal.highlight(B.sun * power * 0.75));
      g.addColorStop(1, pal.highlight(0));
      ctx.fillStyle = g;
      ctx.fillRect(from, center - half, length, 2 * half);
    }
    ctx.restore();
  }

  private bakeLamp(ctx: Ctx, x: number, y: number, pal: Palette) {
    // Poça de luz no chão
    let g = ctx.createRadialGradient(x, y, 0, x, y, LAMP.pool);
    g.addColorStop(0, pal.highlight(B.lamp));
    g.addColorStop(0.55, pal.highlight(B.lamp * 0.5));
    g.addColorStop(1, pal.highlight(0));
    ctx.fillStyle = g;
    ctx.fillRect(x - LAMP.pool, y - LAMP.pool, 2 * LAMP.pool, 2 * LAMP.pool);
    // Cone vindo do refletor, com as beiradas suavizadas por camadas cada vez mais estreitas
    const ax = x + pal.lx * LAMP.reach;
    const ay = y + pal.ly * LAMP.reach;
    g = ctx.createLinearGradient(ax, ay, x - pal.lx * 12, y - pal.ly * 12);
    // Nasce transparente: o refletor está no alto, não há ponta de luz no chão.
    g.addColorStop(0, pal.highlight(0));
    g.addColorStop(0.45, pal.highlight(B.lamp * 0.1));
    g.addColorStop(0.75, pal.highlight(B.lamp * 0.07));
    g.addColorStop(1, pal.highlight(0));
    ctx.fillStyle = g;
    for (let i = 1; i <= 5; i++) {
      const w = LAMP.pool * 0.17 * i;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(x - pal.lx * 12 - pal.ly * w, y - pal.ly * 12 + pal.lx * w);
      ctx.lineTo(x - pal.lx * 12 + pal.ly * w, y - pal.ly * 12 - pal.lx * w);
      ctx.fill();
    }
  }

  /** Quanto de luz de feixe passa por um ponto global, de 0 a 1. */
  private lightAt(x: number, y: number, pal: Palette, lamps: { x: number; y: number }[]): number {
    if (pal.lamps) {
      let best = 0;
      for (const l of lamps) best = Math.max(best, 1 - Math.hypot(x - l.x, y - l.y) / LAMP.pool);
      return best;
    }
    const u = x * pal.ly - y * pal.lx;
    let best = 0;
    for (let k = Math.floor(u / B.spacing) - 1; k <= Math.floor(u / B.spacing) + 1; k++) {
      const { center, half, power } = this.band(k);
      best = Math.max(best, (1 - Math.abs(u - center) / half) * power);
    }
    return best;
  }

  private motes: { x: number; y: number; light: number; phase: number; size: number }[] = [];
  private motesKey = '';

  /** Poeira flutuando dentro dos feixes. `amount` vem da qualidade. */
  drawMotes(ctx: Ctx, pal: Palette, clock: number, amount: number): void {
    const key = `${pal.key}/${amount}`;
    if (this.motesKey !== key) {
      this.motesKey = key;
      this.motes = [];
      const r = this.rect;
      const lamps = this.lamps();
      for (let j = Math.floor(r.y / MOTE_CELL) - 1; j * MOTE_CELL < r.y + r.h + MOTE_CELL; j++) {
        for (let i = Math.floor(r.x / MOTE_CELL) - 1; i * MOTE_CELL < r.x + r.w + MOTE_CELL; i++) {
          if (hash2(i, j, this.seed + 21) > amount) continue;
          const x = (i + hash2(i, j, this.seed + 22)) * MOTE_CELL;
          const y = (j + hash2(i, j, this.seed + 23)) * MOTE_CELL;
          const light = this.lightAt(x, y, pal, lamps);
          if (light > 0.05) this.motes.push({ x, y, light, phase: hash2(i, j, this.seed + 24) * 6.28, size: 0.25 + 0.3 * hash2(i, j, this.seed + 25) });
        }
      }
    }
    ctx.fillStyle = pal.highlight(1);
    for (const m of this.motes) {
      ctx.globalAlpha = B.motes * Math.min(1, m.light * 1.6) * (0.55 + 0.45 * Math.sin(clock * 0.9 + m.phase * 3));
      ctx.beginPath();
      ctx.arc(
        m.x + 5 * Math.sin(clock * 0.17 + m.phase), m.y + 4 * Math.cos(clock * 0.13 + m.phase * 2),
        m.size, 0, Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

/** Clarão curto na boca da pistola, na cor da tinta iluminada. */
export function drawMuzzleFlash(ctx: Ctx, x: number, y: number, angle: number, paint: Paint, pal: Palette, age: number): void {
  if (age < 0 || age >= B.flashSec) return;
  const k = B.muzzleFlash * (1 - age / B.flashSec);
  const bright = mix(paint.rgb, [255, 255, 255], 0.55);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const g = ctx.createRadialGradient(8, 0, 0, 8, 0, 17);
  g.addColorStop(0, pal.highlight(k));
  g.addColorStop(0.3, rgba(bright, k * 0.7));
  g.addColorStop(1, rgba(bright, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.arc(7, 0, 18, -0.42, 0.42);
  ctx.fill();
  ctx.restore();
}
