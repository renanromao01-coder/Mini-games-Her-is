import { describe, expect, it } from 'vitest';
import { BallGesture } from '../client/src/input/gesture';

describe('bolinha de controle', () => {
  it('toque rápido dá um tiro só', () => {
    const g = new BallGesture();
    g.down(0, 0, 0);
    g.move(6, 0);
    g.up(150);
    expect(g.read(151)).toMatchObject({ mx: 0, my: 0, firing: false, tap: true });
    expect(g.read(152).tap).toBe(false);
  });

  it('segurar parada atira sem parar, e soltar não dá tiro extra', () => {
    const g = new BallGesture();
    g.down(0, 0, 0);
    expect(g.read(150).firing).toBe(false);
    expect(g.read(260).firing).toBe(true);
    g.up(500);
    expect(g.read(501)).toMatchObject({ firing: false, tap: false });
  });

  it('arrastar anda, interrompe o tiro e acelera com a distância', () => {
    const g = new BallGesture();
    g.down(0, 0, 0);
    expect(g.read(300).firing).toBe(true);
    g.move(26, 0);
    const slow = g.read(310);
    expect(slow.firing).toBe(false);
    g.move(200, 0);
    const fast = g.read(320);
    expect(slow.mx).toBeGreaterThan(0);
    expect(slow.mx).toBeLessThan(fast.mx);
    expect(fast.mx).toBe(1);
    g.up(330);
    expect(g.read(331)).toMatchObject({ mx: 0, my: 0, firing: false, tap: false });
  });

  it('arrastar pouco só mira, e soltar atira nessa direção', () => {
    const g = new BallGesture();
    g.down(0, 0, 0);
    g.move(0, 15);
    expect(g.read(20).my).toBeLessThan(0.02);
    g.up(40);
    const shot = g.read(41);
    expect(shot.tap).toBe(true);
    expect(shot.my).toBeGreaterThan(0);
  });

  it('segundo dedo atira sem parar de andar', () => {
    const g = new BallGesture();
    g.down(0, 0, 0);
    g.move(60, 0);
    g.triggerDown(100);
    expect(g.read(101)).toMatchObject({ mx: 1, tap: true, firing: false });
    expect(g.read(400)).toMatchObject({ mx: 1, tap: false, firing: true });
    g.triggerUp();
    expect(g.read(401).firing).toBe(false);
  });

  it('a bolinha acompanha o dedo, e inverter responde na hora', () => {
    const g = new BallGesture();
    g.down(0, 0, 0);
    g.move(300, 0);
    g.move(200, 0);
    expect(g.read(50).mx).toBeLessThan(0);
  });

  it('segundo dedo arrastado mira para um lado enquanto o primeiro anda para o outro', () => {
    const g = new BallGesture();
    g.down(100, 100, 0);
    g.move(150, 100);
    g.triggerDown(50, 300, 300);
    expect(g.read(60)).toMatchObject({ auto: true, tap: true });
    g.triggerMove(300, 260);
    const input = g.read(80);
    expect(input).toMatchObject({ ax: 0, ay: -1, firing: true });
    expect(input.mx).toBeGreaterThan(0.9);
    g.triggerUp();
    expect(g.read(100)).toMatchObject({ firing: false });
  });
});
