import { CONFIG } from '../../../shared/config';
import type { Rect } from '../../../shared/geometry';
import type { Arena } from '../../../shared/layout';
import type { Obstacle } from '../../../shared/obstacles';
import type { Palette } from './palette';

const OCC = CONFIG.visual.occlusion;
/** Altura aparente de cada obstáculo, em unidades. */
export const HEIGHT = { caixote: 7, barreira: 5.5, barril: 7 } as const;

/**
 * Preenche uma forma já borrada. Desenha fora da área visível e aproveita só a sombra do canvas,
 * porque ctx.filter não existe no Safari.
 */
export function softFill(
  ctx: CanvasRenderingContext2D, scale: number, blur: number, color: string,
  path: () => void, rule: CanvasFillRule = 'nonzero',
): void {
  const away = 20000;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur * scale;
  ctx.shadowOffsetX = away;
  ctx.fillStyle = '#000';
  ctx.translate(-away / scale, 0);
  ctx.beginPath();
  path();
  ctx.fill(rule);
  ctx.restore();
}

function addShape(ctx: CanvasRenderingContext2D, o: Obstacle, dx: number, dy: number, grow: number) {
  if (o.kind === 'barril') {
    const r = o.w / 2 + grow;
    ctx.moveTo(o.x + o.w / 2 + dx + r, o.y + o.h / 2 + dy);
    ctx.arc(o.x + o.w / 2 + dx, o.y + o.h / 2 + dy, r, 0, Math.PI * 2);
  } else {
    ctx.roundRect(o.x + dx - grow, o.y + dy - grow, o.w + 2 * grow, o.h + 2 * grow, 1.2);
  }
}

/** Sombra projetada: a base do obstáculo arrastada na direção oposta à da luz. */
export function castShadow(ctx: CanvasRenderingContext2D, o: Obstacle, pal: Palette, scale: number): void {
  const length = HEIGHT[o.kind] * pal.shadowLength;
  softFill(ctx, scale, 1.6, pal.shadow(pal.shadowAlpha), () => {
    for (let i = 0; i <= 8; i++) addShape(ctx, o, (-pal.lx * length * i) / 8, (-pal.ly * length * i) / 8, 0);
  });
}

/** Contato colado no pé, mais um halo largo que se soma entre obstáculos próximos. */
export function contactShadow(ctx: CanvasRenderingContext2D, o: Obstacle, pal: Palette, scale: number): void {
  softFill(ctx, scale, 9, pal.shadow(OCC.around), () => addShape(ctx, o, 0, 0, 2));
  // A barreira tem o pé recuado: escurece mais embaixo dela.
  const strength = Math.min(1, OCC.contact * (o.kind === 'barreira' ? 1.3 : 1));
  softFill(ctx, scale, 1.8, pal.shadow(strength), () => addShape(ctx, o, 0, 0, 0.7));
}

/**
 * Área aberta da arena: as telas mais as passagens da moldura onde há vizinha. O que sobra é
 * parede. Os retângulos não se sobrepõem, só se encostam.
 */
export function openAreas(arena: Arena): Rect[] {
  const { screens, neighbors } = arena;
  const out: Rect[] = screens.map((r) => ({ ...r }));
  screens.forEach((a, i) => {
    for (const j of neighbors[i].right) {
      const b = screens[j];
      const y = Math.max(a.y, b.y);
      out.push({ x: a.x + a.w, y, w: b.x - a.x - a.w, h: Math.min(a.y + a.h, b.y + b.h) - y });
    }
    for (const j of neighbors[i].bottom) {
      const b = screens[j];
      const x = Math.max(a.x, b.x);
      out.push({ x, y: a.y + a.h, w: Math.min(a.x + a.w, b.x + b.w) - x, h: b.y - a.y - a.h });
    }
    // Encontro de quatro telas (2x2): o quadradinho do meio também é passagem.
    const right = neighbors[i].right.find((j) => screens[j].y + screens[j].h >= a.y + a.h - 1e-6);
    const bottom = neighbors[i].bottom.find((j) => screens[j].x + screens[j].w >= a.x + a.w - 1e-6);
    if (right !== undefined && bottom !== undefined) {
      out.push({
        x: a.x + a.w, y: a.y + a.h,
        w: screens[right].x - a.x - a.w, h: screens[bottom].y - a.y - a.h,
      });
    }
  });
  return out.filter((r) => r.w > 0 && r.h > 0);
}

/** Escurece junto às paredes da arena inteira. Bordas com vizinha não escurecem. */
export function wallShade(
  ctx: CanvasRenderingContext2D, areas: Rect[], color: string, reach: number, scale: number,
): void {
  softFill(ctx, scale, reach * 2, color, () => {
    // Justa à arena: se a máscara fosse maior que o deslocamento de softFill, apareceria na tela.
    const x = Math.min(...areas.map((r) => r.x)) - 40;
    const y = Math.min(...areas.map((r) => r.y)) - 40;
    const right = Math.max(...areas.map((r) => r.x + r.w)) + 40;
    const bottom = Math.max(...areas.map((r) => r.y + r.h)) + 40;
    ctx.rect(x, y, right - x, bottom - y);
    for (const r of areas) ctx.rect(r.x, r.y, r.w, r.h);
  }, 'evenodd');
}

/** Sombra do personagem (contato e projetada) num carimbo, para não criar gradiente a cada quadro. */
export function characterShade(pal: Palette, scale: number, occlusion: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.ceil(CHARACTER_SHADE * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.translate(CHARACTER_SHADE / 2, CHARACTER_SHADE / 2);
  const length = 4.5 * pal.shadowLength;
  softFill(ctx, scale, 1.2, pal.shadow(pal.shadowAlpha * 0.9), () => {
    for (let i = 0; i <= 5; i++) {
      const x = (-pal.lx * length * i) / 5;
      const y = (-pal.ly * length * i) / 5;
      ctx.moveTo(x + 4.2, y);
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
    }
  });
  if (occlusion) {
    const g = ctx.createRadialGradient(0, 0, 2.5, 0, 0, 7.5);
    g.addColorStop(0, pal.shadow(OCC.character));
    g.addColorStop(0.45, pal.shadow(OCC.character * 0.7));
    g.addColorStop(1, pal.shadow(0));
    ctx.fillStyle = g;
    ctx.fillRect(-8, -8, 16, 16);
  }
  return canvas;
}
/** Lado do carimbo de sombra do personagem, em unidades. */
export const CHARACTER_SHADE = 28;
