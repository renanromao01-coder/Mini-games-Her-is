import { describe, expect, it } from 'vitest';
import { floorCracks, floorPixels } from '../client/src/render/floor';
import { QualityGovernor } from '../client/src/render/quality';

describe('piso de concreto', () => {
  it('é função das coordenadas globais: recortes diferentes dão os mesmos pontos', () => {
    const texels = 3;
    const all = floorPixels({ x: -20, y: -10, w: 120, h: 80 }, 2026, texels);
    const part = floorPixels({ x: 37, y: 22, w: 40, h: 30 }, 2026, texels);
    const dx = (part.x - all.x) * texels;
    const dy = (part.y - all.y) * texels;
    for (let y = 0; y < part.height; y++) {
      const a = (y * part.width) * 4;
      const b = ((y + dy) * all.width + dx) * 4;
      expect(part.data.slice(a, a + part.width * 4)).toEqual(all.data.slice(b, b + part.width * 4));
    }
  });

  it('muda com a semente', () => {
    const r = { x: 0, y: 0, w: 20, h: 20 };
    expect(floorPixels(r, 1, 3).data).not.toEqual(floorPixels(r, 2, 3).data);
  });

  it('rachadura cortada pela moldura é a mesma nas duas telas', () => {
    let shared = 0;
    for (let seed = 0; seed < 40; seed++) {
      const key = (x: number) => floorCracks({ x, y: 0, w: 160, h: 90 }, seed).map((c) => JSON.stringify(c));
      const right = new Set(key(164));
      const crosses = (c: string) => {
        const xs = (JSON.parse(c) as { x: number }[]).map((p) => p.x);
        return Math.min(...xs) < 160 && Math.max(...xs) > 164;
      };
      for (const c of key(0).filter(crosses)) {
        shared++;
        expect(right.has(c)).toBe(true);
      }
    }
    expect(shared).toBeGreaterThan(0);
  });
});

describe('qualidade automática', () => {
  const run = (fps: number) => {
    const g = new QualityGovernor();
    g.reset();
    for (let i = 0; i < 1000; i++) {
      const avg = g.sample(1 / fps);
      if (avg !== null) return g.lower('alto', avg);
    }
  };
  it('desce um nível só quando o fps cai', () => {
    expect(run(60)).toBe('alto');
    expect(run(35)).toBe('medio');
    expect(new QualityGovernor().lower('baixo', 20)).toBe('baixo');
  });
});
