import { CONFIG } from '../../../shared/config';
import type { Rect } from '../../../shared/geometry';
import { makeRng } from '../../../shared/rng';
import type { Palette, RGB } from './palette';
import { hash2, layeredNoise } from './noise';

/**
 * Piso de concreto contínuo. Tudo aqui é função das coordenadas GLOBAIS da arena e da semente
 * da rodada: cada tela calcula só o recorte dela e as emendas casam sozinhas.
 */

const F = CONFIG.visual.floor;
/** Tom médio do concreto. */
export const CONCRETE: [number, number, number] = [198, 197, 192];
/** Cor final para cada nível de tom: a luz entra por uma tabela, sem custo por ponto. */
type ToneMap = (color: RGB) => RGB;
const TONE_RANGE = 160;
/** Amostras por unidade do ruído de baixa frequência; o resto é interpolado. */
const COARSE = 2;
/** Sobra em volta da tela, para a suavização da imagem não criar borda. */
const MARGIN = 2;

export interface FloorPixels {
  /** Canto global da imagem, em unidades de mundo. */
  x: number;
  y: number;
  width: number;
  height: number;
  data: Uint8ClampedArray<ArrayBuffer>;
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Deslocamento da grade de placas, sorteado pela semente. */
const slabOrigin = (seed: number) => [
  hash2(1, 0, seed) * F.slabSize,
  hash2(0, 1, seed) * F.slabSize,
];

/** Variação de tom em um ponto, em níveis de cor (0 = tom médio do concreto). */
function toneAt(x: number, y: number, seed: number): number {
  const wide = layeredNoise(x, y, seed, 58, 4) - 0.5;
  const stain = smooth(0.56, 0.78, layeredNoise(x, y, seed + 7001, 34, 3));
  const [ox, oy] = slabOrigin(seed);
  const sx = (x - ox) / F.slabSize;
  const sy = (y - oy) / F.slabSize;
  const slab = hash2(Math.floor(sx), Math.floor(sy), seed + 31) - 0.5;
  // Sujeira acumulada perto das juntas
  const edge = F.slabSize * Math.min(
    Math.abs(sx - Math.round(sx)), Math.abs(sy - Math.round(sy)),
  );
  const dirt = (1 - smooth(0, 5, edge)) * F.joints;
  return (wide * 62 - stain * 26 + slab * 13) * F.noise * F.tone - dirt * 13;
}

/** Imagem do ruído (manchas de tom e granulado) para um recorte da arena. */
export function floorPixels(rect: Rect, seed: number, texels: number, map: ToneMap = (c) => c): FloorPixels {
  const lut = Array.from({ length: TONE_RANGE * 2 + 1 }, (_, i) => {
    const tone = i - TONE_RANGE;
    // Sombra um pouco mais fria, luz um pouco mais quente
    return map([CONCRETE[0] + tone, CONCRETE[1] + tone, CONCRETE[2] + tone * 0.9]);
  });
  const x0 = Math.floor(rect.x) - MARGIN;
  const y0 = Math.floor(rect.y) - MARGIN;
  const w = Math.ceil(rect.x + rect.w) + MARGIN - x0;
  const h = Math.ceil(rect.y + rect.h) + MARGIN - y0;

  const cols = w * COARSE + 2;
  const rows = h * COARSE + 2;
  const coarse = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) coarse[j * cols + i] = toneAt(x0 + i / COARSE, y0 + j / COARSE, seed);
  }

  const width = w * texels;
  const height = h * texels;
  const data = new Uint8ClampedArray(width * height * 4);
  const grainSeed = seed + 9176;
  const grainAmount = 24 * F.noise * F.grain;
  const k = COARSE / texels;
  for (let py = 0, o = 0; py < height; py++) {
    const cy = py * k;
    const j = Math.floor(cy);
    const v = cy - j;
    const gy = y0 * texels + py;
    for (let px = 0; px < width; px++, o += 4) {
      const cx = px * k;
      const i = Math.floor(cx);
      const u = cx - i;
      const n = j * cols + i;
      const top = coarse[n] + (coarse[n + 1] - coarse[n]) * u;
      const bottom = coarse[n + cols] + (coarse[n + cols + 1] - coarse[n + cols]) * u;
      const g = hash2(x0 * texels + px, gy, grainSeed);
      // Granulado fino, com poros escuros e pedrinhas claras de vez em quando
      const speck = g > 0.994 ? 1.6 : g < 0.008 ? -2.6 : g - 0.5;
      const tone = Math.round(top + (bottom - top) * v + speck * grainAmount);
      const color = lut[Math.max(0, Math.min(2 * TONE_RANGE, tone + TONE_RANGE))];
      data[o] = color[0];
      data[o + 1] = color[1];
      data[o + 2] = color[2];
      data[o + 3] = 255;
    }
  }
  return { x: x0, y: y0, width, height, data };
}

export type Crack = { x: number; y: number; width: number }[];

/** Rachaduras das placas que tocam o recorte. Cada uma nasce numa junta e não sai da sua placa. */
export function floorCracks(rect: Rect, seed: number): Crack[] {
  const size = F.slabSize;
  const [ox, oy] = slabOrigin(seed);
  const out: Crack[] = [];
  for (let j = Math.floor((rect.y - oy) / size); j * size + oy < rect.y + rect.h; j++) {
    for (let i = Math.floor((rect.x - ox) / size); i * size + ox < rect.x + rect.w; i++) {
      if (hash2(i, j, seed + 57) >= F.crackChance) continue;
      const rng = makeRng(Math.floor(hash2(i, j, seed + 58) * 4294967296));
      const x = ox + i * size;
      const y = oy + j * size;
      // Começa num dos quatro lados, apontando para dentro.
      const side = Math.floor(rng() * 4);
      const at = (0.15 + rng() * 0.7) * size;
      const start = [[x, y + at], [x + at, y], [x + size, y + at], [x + at, y + size]][side];
      const angle = side * (Math.PI / 2) + (rng() - 0.5) * 1.2;

      const grow = (px: number, py: number, dir: number, length: number, width: number, canFork: boolean) => {
        const line: Crack = [{ x: px, y: py, width }];
        let a = dir;
        for (let done = 0; done < length;) {
          const step = 1.2 + rng() * 2.6;
          done += step;
          a += (rng() - 0.5) * 0.7 + (dir - a) * 0.25;
          const jag = a + (rng() - 0.5) * 1.1;
          px += Math.cos(jag) * step;
          py += Math.sin(jag) * step;
          if (px < x || px > x + size || py < y || py > y + size) break;
          line.push({ x: px, y: py, width: width * Math.max(0.15, 1 - done / length) });
          if (canFork && rng() < 0.09) {
            grow(px, py, a + (rng() < 0.5 ? -1 : 1) * (0.5 + rng() * 0.5), length * 0.3, width * 0.6, false);
          }
        }
        if (line.length > 1) out.push(line);
      };
      grow(start[0], start[1], angle, size * (0.35 + rng() * 0.6), 0.45, true);
    }
  }
  return out;
}

/** Piso de uma tela. A textura é calculada uma vez e reaproveitada até mudar a tela ou a qualidade. */
export class ConcreteFloor {
  private texture: HTMLCanvasElement | null = null;
  private pixels!: Omit<FloorPixels, 'data'>;
  private texels = 0;
  private palette = '';
  private readonly cracks: Crack[];

  constructor(private readonly rect: Rect, private readonly seed: number) {
    this.cracks = F.cracks > 0 ? floorCracks(rect, seed) : [];
  }

  /** Desenha em `ctx`, que já deve estar em coordenadas globais. */
  draw(ctx: CanvasRenderingContext2D, texels: number, pal: Palette): void {
    if (!this.texture || this.texels !== texels || this.palette !== pal.key) this.build(texels, pal);
    const { x, y, width, height } = this.pixels;
    ctx.save();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.texture!, x, y, width / texels, height / texels);
    this.drawCracks(ctx, pal);
    this.drawJoints(ctx, pal);
    ctx.restore();
  }

  private build(texels: number, pal: Palette) {
    const { data, ...info } = floorPixels(this.rect, this.seed, texels, (c) => pal.material(c));
    this.palette = pal.key;
    this.texture = document.createElement('canvas');
    this.texture.width = info.width;
    this.texture.height = info.height;
    this.texture.getContext('2d')!.putImageData(new ImageData(data, info.width, info.height), 0, 0);
    this.pixels = info;
    this.texels = texels;
  }

  private drawCracks(ctx: CanvasRenderingContext2D, pal: Palette) {
    ctx.lineCap = 'round';
    // Primeiro a borda iluminada, do lado oposto à luz, depois o sulco escuro.
    for (const [shift, color] of [
      [0.28, pal.css('#ffffff', 0.5 * F.cracks)],
      [0, pal.css('#4e4842', 0.5 * F.cracks)],
    ] as const) {
      ctx.strokeStyle = color;
      for (const line of this.cracks) {
        for (let i = 1; i < line.length; i++) {
          ctx.lineWidth = line[i].width;
          ctx.beginPath();
          ctx.moveTo(line[i - 1].x - shift * pal.lx, line[i - 1].y - shift * pal.ly);
          ctx.lineTo(line[i].x - shift * pal.lx, line[i].y - shift * pal.ly);
          ctx.stroke();
        }
      }
    }
  }

  private drawJoints(ctx: CanvasRenderingContext2D, pal: Palette) {
    if (F.joints <= 0) return;
    const r = this.rect;
    const size = F.slabSize;
    const [ox, oy] = slabOrigin(this.seed);
    for (const [shift, width, color] of [
      [0.6, 0.45, pal.css('#ffffff', 0.55 * F.joints)],
      [0, 0.8, pal.css('#5c5750', 0.5 * F.joints)],
    ] as const) {
      ctx.fillStyle = color;
      // Começa uma placa antes: uma junta fora da tela ainda pode ter a beirada dentro.
      for (let x = ox + Math.floor((r.x - ox) / size) * size; x < r.x + r.w + 1; x += size) {
        ctx.fillRect(x - shift * Math.sign(pal.lx) - width / 2, r.y - 1, width, r.h + 2);
      }
      for (let y = oy + Math.floor((r.y - oy) / size) * size; y < r.y + r.h + 1; y += size) {
        ctx.fillRect(r.x - 1, y - shift * Math.sign(pal.ly) - width / 2, r.w + 2, width);
      }
    }
  }
}
