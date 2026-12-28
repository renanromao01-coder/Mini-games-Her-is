import { COLORS, CONFIG } from '../../../shared/config';
import type { VisualSettings } from './quality';

export type RGB = [number, number, number];

const V = CONFIG.visual;
const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

export const parseHex = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
export const mix = (a: RGB, b: RGB, t: number): RGB => a.map((v, i) => v + (b[i] - v) * t) as RGB;
export const rgba = (c: RGB, a = 1) => `rgba(${clamp255(c[0])},${clamp255(c[1])},${clamp255(c[2])},${a})`;

/** Luz de quando a técnica está desligada: neutra, vinda do alto à esquerda como no desenho original. */
const NEUTRAL = {
  azimuthDeg: -121, shadowLength: 0.45, shadowAlpha: 0.34,
  key: [1, 1, 1], shadow: [30, 26, 40], highlight: [255, 255, 255], lamps: false,
} as const;

/** Cores de tinta de um jogador, já com a luz da partida. */
export interface Paint {
  base: string;
  /** Borda da tinta grossa. */
  dark: string;
  /** Tinta molhada, mais viva que a seca. */
  wet: string;
  rgb: RGB;
}

/**
 * O "ambiente de luz" da partida aplicado às cores. Toda tela cria a paleta a partir do mesmo
 * config, então direção, temperatura e intensidade são iguais em todos os aparelhos.
 * As cores saem prontas daqui: a luz não custa nada por quadro.
 */
export class Palette {
  readonly key: string;
  /** Vetor unitário que aponta para a luz, em coordenadas globais. */
  readonly lx: number;
  readonly ly: number;
  readonly angle: number;
  readonly shadowLength: number;
  readonly shadowAlpha: number;
  /** Noite com refletores em vez de sol. */
  readonly lamps: boolean;
  readonly vignette: number;
  /** Cor da luz principal (maior canal = 1) e força dela, para o modelo 3D. */
  readonly keyColor: number[];
  readonly keyPower: number;
  readonly paints: Paint[];
  /** Cores do HUD: levemente aquecidas ou esfriadas, sempre claras. */
  readonly hud: string[];
  private readonly env: { key: readonly number[]; shadow: readonly number[]; highlight: readonly number[] };
  private readonly grade: { contrast: number; saturation: number; temperature: number } | null;
  private readonly cache = new Map<string, string>();

  constructor(settings: VisualSettings) {
    const env = settings.on.luz ? V.light.presets[settings.preset] : NEUTRAL;
    this.env = env;
    const grade = V.grade.presets[settings.on.luz ? settings.preset : 'meioDia'];
    this.grade = settings.on.cor ? grade : null;
    this.vignette = settings.on.cor ? grade.vignette : 0;
    this.lamps = env.lamps;
    this.keyPower = Math.min(1, Math.max(...env.key));
    this.keyColor = env.key.map((v) => v / Math.max(...env.key));
    this.key = `${settings.on.luz ? settings.preset : 'neutra'}/${settings.on.cor}`;
    this.angle = (env.azimuthDeg * Math.PI) / 180;
    this.lx = Math.cos(this.angle);
    this.ly = Math.sin(this.angle);
    this.shadowLength = env.shadowLength;
    this.shadowAlpha = env.shadowAlpha;

    const bases = COLORS.map((c, i) => parseHex(settings.on.cor ? V.grade.playerColors[i] : c.hex));
    this.paints = bases.map((c) => {
      const wet = this.finish(this.tint(c, V.light.paintTint));
      // Com a secagem ligada, a tinta seca perde um pouco de vida em relação à molhada.
      const base = settings.on.brilho ? mix(wet, this.material([150, 146, 140]), 0.13) : wet;
      return { rgb: base, base: rgba(base), dark: rgba(mix(base, env.shadow as RGB, 0.42)), wet: rgba(wet) };
    });
    this.hud = bases.map((c) => rgba(this.tint(c, Math.min(0.2, V.light.paintTint))));
  }

  private lit(c: RGB, strength: number): RGB {
    return c.map((v, i) => v * (1 + (this.env.key[i] - 1) * strength)) as RGB;
  }

  /** Só a temperatura da luz, sem a intensidade: à noite a tinta esfria, mas não apaga. */
  private tint(c: RGB, strength: number): RGB {
    const mean = this.env.key.reduce((a, b) => a + b) / 3;
    return c.map((v, i) => v * (1 + (this.env.key[i] / mean - 1) * strength)) as RGB;
  }

  /** Última etapa de toda cor da cena: contraste, saturação e temperatura. */
  private finish(c: RGB): RGB {
    if (!this.grade) return c.map(clamp255) as RGB;
    const { contrast, saturation, temperature } = this.grade;
    const warm = [1 + 0.1 * temperature, 1, 1 - 0.1 * temperature];
    const gray = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    return c.map((v, i) => clamp255(((gray + (v - gray) * saturation) * warm[i] - 128) * contrast + 128)) as RGB;
  }

  /** Cor de um material do cenário sob a luz da partida. */
  material(c: RGB): RGB {
    return this.finish(this.lit(c, 1));
  }

  /** Igual a material(), a partir de hexadecimal e pronta para o canvas. */
  css(hex: string, alpha = 1): string {
    const id = `${hex}/${alpha}`;
    let out = this.cache.get(id);
    if (!out) this.cache.set(id, (out = rgba(this.material(parseHex(hex)), alpha)));
    return out;
  }

  shadow(alpha: number): string {
    return rgba(this.finish(this.env.shadow as unknown as RGB), alpha);
  }

  highlight(alpha: number): string {
    return rgba(this.finish(this.env.highlight as unknown as RGB), alpha);
  }
}
