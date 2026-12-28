import { describe, expect, it } from 'vitest';
import { openAreas } from '../client/src/render/shade';
import { buildArena, type Slot } from '../shared/layout';

const at = (x: number, y: number): Slot => ({ x, y, orientation: 'paisagem' });
const inside = (slots: Slot[], x: number, y: number) =>
  openAreas(buildArena(slots, 6)).filter((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h).length;

describe('sombra das paredes', () => {
  it('no 2x2 toda a moldura interna é passagem, sem áreas repetidas', () => {
    const grid = [at(0, 0), at(160, 0), at(0, 90), at(160, 90)];
    expect(inside(grid, 163, 40)).toBe(1);
    expect(inside(grid, 80, 93)).toBe(1);
    expect(inside(grid, 163, 93)).toBe(1); // encontro das quatro telas
    expect(inside(grid, -1, 40)).toBe(0);
  });

  it('com meia borda, só a parte com vizinha fica sem sombra', () => {
    const half = [at(0, 0), at(160, 45)];
    expect(inside(half, 163, 20)).toBe(0);
    expect(inside(half, 163, 70)).toBe(1);
  });

  it('o canto de dentro do L continua sendo parede', () => {
    expect(inside([at(0, 0), at(0, 90), at(160, 90)], 163, 60)).toBe(0);
  });
});
