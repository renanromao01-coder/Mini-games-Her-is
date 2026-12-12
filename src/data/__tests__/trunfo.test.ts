import { describe, expect, it } from 'vitest';
import { DUEL_MAP } from '../duel';
import { TRUNFO_CARDS, TRUNFO_MAP, bestAttr, trunfoRound } from '../trunfo';

describe('Super Trunfo', () => {
  it('38 cartas, códigos únicos e todas com arte do Duelo', () => {
    expect(TRUNFO_CARDS).toHaveLength(38);
    expect(new Set(TRUNFO_CARDS.map((c) => c.code)).size).toBe(38);
    for (const c of TRUNFO_CARDS) {
      expect(DUEL_MAP[c.id], c.id).toBeTruthy();
      for (const v of Object.values(c.stats)) expect(v).toBeGreaterThanOrEqual(0);
    }
    expect(TRUNFO_CARDS.filter((c) => c.superTrunfo).map((c) => c.id)).toEqual(['superman']);
  });

  it('maior valor vence; igual empata', () => {
    expect(trunfoRound(TRUNFO_MAP.hulk, TRUNFO_MAP.robin, 'forca').winner).toBe(0);
    expect(trunfoRound(TRUNFO_MAP.hulk, TRUNFO_MAP.flash, 'velocidade').winner).toBe(1);
    expect(trunfoRound(TRUNFO_MAP.hulk, TRUNFO_MAP.thanos, 'poder').winner).toBe(1);
    expect(trunfoRound(TRUNFO_MAP.spiderman, TRUNFO_MAP.capamerica, 'forca').winner).toBeNull(); // 70 x 70
  });

  it('Super Trunfo vence todos, menos o grupo A', () => {
    expect(trunfoRound(TRUNFO_MAP.superman, TRUNFO_MAP.thanos, 'inteligencia')).toEqual({ winner: 0, bySuper: true });
    expect(trunfoRound(TRUNFO_MAP.lexluthor, TRUNFO_MAP.superman, 'forca')).toEqual({ winner: 0, bySuper: true });
    expect(TRUNFO_MAP.darkseid.code.startsWith('A')).toBe(true);
  });

  it('computador escolhe o melhor atributo', () => {
    expect(bestAttr(TRUNFO_MAP.flash)).toBe('velocidade');
    expect(bestAttr(TRUNFO_MAP.batman)).toBe('inteligencia');
  });
});
