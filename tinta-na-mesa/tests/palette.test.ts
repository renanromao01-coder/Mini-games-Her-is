import { describe, expect, it } from 'vitest';
import { COLORS, CONFIG, type LightPreset } from '../shared/config';
import { CONCRETE } from '../client/src/render/floor';
import { Palette, type RGB } from '../client/src/render/palette';
import { TECHNIQUES, type VisualSettings } from '../client/src/render/quality';

/** Simulação de daltonismo total (Machado et al., 2009), em RGB linear. */
const VISION: Record<string, number[][]> = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
};

const linear = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;

function lab(c: RGB, m: number[][]): number[] {
  const [r, g, b] = m.map((row) => Math.min(1, Math.max(0, row.reduce((s, k, i) => s + k * linear(c[i]), 0))));
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

const distance = (a: RGB, b: RGB, m: number[][]) => {
  const p = lab(a, m);
  const q = lab(b, m);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};

const settings = (preset: LightPreset): VisualSettings => ({
  quality: 'alto', preset,
  on: Object.fromEntries(Object.keys(TECHNIQUES).map((t) => [t, true])) as VisualSettings['on'],
});

describe('cores dos jogadores', () => {
  for (const preset of Object.keys(CONFIG.visual.light.presets) as LightPreset[]) {
    for (const [vision, matrix] of Object.entries(VISION)) {
      it(`${preset}, ${vision}: distintas entre si e do piso`, () => {
        const pal = new Palette(settings(preset));
        const colors: [string, RGB][] = pal.paints.map((p, i) => [COLORS[i].id, p.rgb]);
        colors.push(['piso', pal.material(CONCRETE)]);
        const pairs = colors.flatMap(([a, x], i) => colors.slice(i + 1).map(([b, y]) => [`${a}/${b}`, distance(x, y, matrix)] as const));
        const close = pairs.filter(([, d]) => d < 20);
        if (process.env.VER) console.log(preset, vision, pairs.map(([n, d]) => `${n}=${d.toFixed(0)}`).join(' '));
        expect(close).toEqual([]);
      });
    }
  }
});
