import { describe, expect, it } from 'vitest';
import { DUEL_CARDS, DUEL_MAP, ENCOUNTERS, RPS_BEATS, resolveDuel } from '../duel';
import { CHARACTERS } from '../characters';

const card = (id: string) => DUEL_MAP[id];

describe('baralho do Duelo', () => {
  it('tem 26 personagens e 12 capangas, todos em 3 versões', () => {
    expect(DUEL_CARDS).toHaveLength((26 + 12) * 3);
    expect(new Set(DUEL_CARDS.map((c) => c.id)).size).toBe(DUEL_CARDS.length);
    for (const c of CHARACTERS) {
      const versions = DUEL_CARDS.filter((d) => d.base === c.id).map((d) => d.rps).sort();
      expect(versions).toEqual(['papel', 'pedra', 'tesoura']);
    }
  });

  it('toda carta tem 3 golpes e estrelas de 1 a 5', () => {
    for (const c of DUEL_CARDS) {
      expect(c.strikes).toHaveLength(3);
      expect(c.stars).toBeGreaterThanOrEqual(1);
      expect(c.stars).toBeLessThanOrEqual(5);
    }
  });

  it('encontros apontam para cartas que existem', () => {
    for (const e of ENCOUNTERS) {
      expect(DUEL_MAP[e.a], e.id).toBeTruthy();
      if (e.b !== '*') expect(DUEL_MAP[e.b], e.id).toBeTruthy();
      if (e.rule.kind === 'winner') expect([e.a, e.b]).toContain(e.rule.id);
    }
  });
});

describe('quem vence', () => {
  it('pedra quebra tesoura, tesoura corta papel, papel embrulha pedra', () => {
    expect(RPS_BEATS).toEqual({ pedra: 'tesoura', tesoura: 'papel', papel: 'pedra' });
    // Hulk (pedra) x Robin (tesoura): pedra vence mesmo com mais estrelas do outro lado
    const r = resolveDuel(card('hulk'), card('robin'));
    expect(r.winner).toBe(0);
    expect(r.reason).toBe('rps');
  });

  it('o tipo vale mais que as estrelas', () => {
    // Coringa (papel, 2 estrelas) x Hulk (pedra, 5 estrelas): papel vence
    const r = resolveDuel(card('joker'), card('hulk'));
    expect(r.winner).toBe(0);
  });

  it('mesmo tipo: mais estrelas vence; depois a velocidade', () => {
    const r = resolveDuel(card('hulk'), card('aquaman')); // pedra 5 x pedra 3
    expect(r.winner).toBe(0);
    expect(r.reason).toBe('stars');
    const s = resolveDuel(card('robin__papel'), card('joker')); // papel 1 x papel 2
    expect(s.winner).toBe(1);
  });

  it('encontros mudam a regra', () => {
    expect(resolveDuel(card('superman'), card('lexluthor')).winner).toBe(1); // kryptonita
    expect(resolveDuel(card('joker'), card('batman')).winner).toBe(1); // arqui-inimigos
    expect(resolveDuel(card('thor'), card('loki')).winner).toBeNull(); // irmãos
    expect(resolveDuel(card('superman'), card('flash')).winner).toBe(1); // corrida
    expect(resolveDuel(card('h_doombot'), card('drdoom')).winner).toBe(1); // o chefe manda
    expect(resolveDuel(card('drdoom__pedra'), card('h_doombot__papel')).winner).toBe(0); // vale para as variações
  });

  it('variações também ativam os encontros', () => {
    expect(resolveDuel(card('batman__pedra'), card('joker__tesoura')).winner).toBe(0);
    expect(resolveDuel(card('hulk'), card('hulk__papel')).encounter?.id).toBe('espelho');
  });

  it('bônus de estrela do simbionte conta', () => {
    const r = resolveDuel(card('aquaman'), card('capamerica'), [1, 0]); // pedra 3+1 x pedra 3
    expect(r.winner).toBe(0);
  });
});

describe('velocidade (raios)', () => {
  it('toda carta tem de 1 a 5 raios e o Flash é o mais rápido', () => {
    for (const c of DUEL_CARDS) {
      expect(c.vel).toBeGreaterThanOrEqual(1);
      expect(c.vel).toBeLessThanOrEqual(5);
    }
    expect(card('flash').vel).toBe(5);
    expect(card('flash').vel).toBeGreaterThan(card('superman').vel);
  });

  it('mesmo tipo e mesmas estrelas: vence quem tem mais raios', () => {
    // Ciclope (papel 3, 1.1 -> 3) x Loki (papel 3, 1.2 -> 4): Loki
    const r = resolveDuel(card('cyclops'), card('loki'));
    expect(r.reason).toBe('speed');
    expect(r.winner).toBe(1);
  });
});

describe('chefes', () => {
  it('ataque ao chefe: vence, bloqueia ou erra', async () => {
    const { bossClash, counterOf, BOSSES } = await import('../duel');
    expect(bossClash('pedra', 'tesoura')).toBe('hit');
    expect(bossClash('pedra', 'pedra')).toBe('block');
    expect(bossClash('pedra', 'papel')).toBe('miss');
    expect(counterOf('pedra')).toBe('papel');
    expect(counterOf('papel')).toBe('tesoura');
    for (const b of BOSSES) expect(DUEL_MAP[b.id]).toBeTruthy();
  });
});

describe('coleção', () => {
  it('o último marco da coleção é o total de cartas', async () => {
    const { COLLECTION_MILESTONES } = await import('../../modes/duel/Collection');
    expect(COLLECTION_MILESTONES[COLLECTION_MILESTONES.length - 1]).toBe(DUEL_CARDS.length);
  });
});
