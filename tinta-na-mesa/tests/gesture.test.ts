import { describe, expect, it } from 'vitest';
import { BallGesture } from '../client/src/input/gesture';

describe('bolinha de controle', () => {
  it('toque rápido dá um tiro só', () => {
    const g = new BallGesture();
    g.down(0, 0, 0);
    g.move(8, 0);
    g.up(150);
    expect(g.read(151)).toEqual({ mx: 0, my: 0, firing: false, tap: true });
    expect(g.read(152).tap).toBe(false);
  });

  it('segurar parada atira sem parar, e soltar não dá tiro extra', () => {
    const g = new BallGesture();
    g.down(0, 0, 0);
    expect(g.read(200).firing).toBe(false);
    expect(g.read(260).firing).toBe(true);
    g.up(500);
    expect(g.read(501)).toMatchObject({ firing: false, tap: false });
  });

  it('arrastar anda, interrompe o tiro e acelera com a distância', () => {
    const g = new BallGesture();
    g.down(0, 0, 0);
    expect(g.read(300).firing).toBe(true);
    g.move(20, 0);
    const slow = g.read(310);
    expect(slow.firing).toBe(false);
    g.move(200, 0);
    const fast = g.read(320);
    expect(slow.mx).toBeGreaterThan(0);
    expect(slow.mx).toBeLessThan(fast.mx);
    expect(fast.mx).toBe(1);
    g.up(330);
    expect(g.read(331)).toEqual({ mx: 0, my: 0, firing: false, tap: false });
  });
});
