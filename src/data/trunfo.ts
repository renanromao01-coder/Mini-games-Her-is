// Super Trunfo: cada carta tem 4 atributos de 0 a 100.
// Quem tem a vez escolhe um atributo; o maior valor leva as duas cartas.
// O Super Trunfo (Superman) vence qualquer carta, menos as cartas do grupo A.

export type TrunfoAttr = 'forca' | 'velocidade' | 'inteligencia' | 'poder';

export const TRUNFO_ATTRS: TrunfoAttr[] = ['forca', 'velocidade', 'inteligencia', 'poder'];

export const ATTR_LABEL: Record<TrunfoAttr, string> = {
  forca: 'FORÇA',
  velocidade: 'VELOCIDADE',
  inteligencia: 'INTELIGÊNCIA',
  poder: 'PODER',
};

export const ATTR_COLOR: Record<TrunfoAttr, string> = {
  forca: '#ef4444',
  velocidade: '#38bdf8',
  inteligencia: '#a855f7',
  poder: '#f59e0b',
};

export interface TrunfoCard {
  id: string; // id da carta do Duelo (para a arte)
  code: string; // código da carta (ex.: A1, B3)
  stats: Record<TrunfoAttr, number>;
  superTrunfo?: boolean;
}

/** O Super Trunfo perde só para as cartas do grupo A. */
export const SUPER_TRUNFO_ID = 'superman';

const T = (id: string, forca: number, velocidade: number, inteligencia: number, poder: number) => ({
  id,
  stats: { forca, velocidade, inteligencia, poder },
});

// Grupo A: as únicas cartas que vencem o Super Trunfo.
const GROUP_A = ['lexluthor', 'darkseid', 'blackadam'];

const RAW = [
  T('superman', 100, 97, 85, 98),
  T('lexluthor', 40, 40, 99, 70),
  T('darkseid', 98, 50, 92, 99),
  T('blackadam', 96, 92, 65, 95),
  T('ironman', 75, 80, 98, 85),
  T('capamerica', 70, 65, 85, 55),
  T('thor', 92, 75, 60, 97),
  T('hulk', 100, 55, 35, 90),
  T('spiderman', 70, 85, 90, 60),
  T('wolverine', 75, 70, 60, 65),
  T('cyclops', 45, 60, 80, 80),
  T('thanos', 98, 55, 90, 100),
  T('venom', 85, 75, 40, 70),
  T('magneto', 60, 65, 88, 95),
  T('drdoom', 70, 55, 99, 92),
  T('loki', 55, 65, 92, 88),
  T('greengoblin', 65, 78, 85, 60),
  T('batman', 55, 60, 100, 50),
  T('wonderwoman', 92, 85, 80, 88),
  T('flash', 50, 100, 80, 75),
  T('greenlantern', 70, 75, 70, 95),
  T('aquaman', 85, 72, 65, 80),
  T('robin', 40, 70, 75, 35),
  T('joker', 30, 50, 95, 40),
  T('harleyquinn', 45, 70, 70, 35),
  T('deathstroke', 70, 72, 88, 55),
  T('h_chitauri', 45, 50, 30, 40),
  T('h_simbionte', 40, 55, 15, 35),
  T('h_acolito', 35, 45, 45, 55),
  T('h_doombot', 55, 40, 50, 50),
  T('h_gigantegelo', 75, 25, 20, 45),
  T('h_duendinho', 25, 50, 30, 30),
  T('h_palhaco', 20, 35, 20, 15),
  T('h_parademonio', 50, 60, 20, 40),
  T('h_lexbot', 60, 35, 40, 45),
  T('h_hiena', 30, 75, 10, 20),
  T('h_kahndaq', 40, 40, 35, 25),
  T('h_mercenario', 45, 50, 45, 35),
];

// Códigos: grupo A primeiro, depois B, C e D de 9 em 9 (como no jogo de cartas).
export const TRUNFO_CARDS: TrunfoCard[] = (() => {
  const a = RAW.filter((c) => GROUP_A.includes(c.id));
  const rest = RAW.filter((c) => !GROUP_A.includes(c.id) && c.id !== SUPER_TRUNFO_ID);
  const st = RAW.find((c) => c.id === SUPER_TRUNFO_ID)!;
  const out: TrunfoCard[] = [{ ...st, code: 'ST', superTrunfo: true }];
  a.forEach((c, i) => out.push({ ...c, code: `A${i + 1}` }));
  rest.forEach((c, i) => out.push({ ...c, code: `${'BCDE'[Math.floor(i / 9)]}${(i % 9) + 1}` }));
  return out;
})();

export const TRUNFO_MAP: Record<string, TrunfoCard> = Object.fromEntries(TRUNFO_CARDS.map((c) => [c.id, c]));

export const isGroupA = (c: TrunfoCard) => c.code.startsWith('A');

/** Resultado de uma rodada: 0 = primeira carta vence, 1 = segunda, null = empate. */
export function trunfoRound(a: TrunfoCard, b: TrunfoCard, attr: TrunfoAttr): { winner: 0 | 1 | null; bySuper: boolean } {
  if (a.superTrunfo || b.superTrunfo) {
    const other = a.superTrunfo ? b : a;
    const stWins = !isGroupA(other);
    const stIdx: 0 | 1 = a.superTrunfo ? 0 : 1;
    return { winner: stWins ? stIdx : ((1 - stIdx) as 0 | 1), bySuper: true };
  }
  const va = a.stats[attr];
  const vb = b.stats[attr];
  if (va === vb) return { winner: null, bySuper: false };
  return { winner: va > vb ? 0 : 1, bySuper: false };
}

/** Atributo mais forte da carta (para o computador). */
export function bestAttr(c: TrunfoCard): TrunfoAttr {
  return TRUNFO_ATTRS.reduce((best, k) => (c.stats[k] > c.stats[best] ? k : best), TRUNFO_ATTRS[0]);
}

/** Quantas cartas entram no baralho em cada dificuldade. */
export const TRUNFO_DECK: Record<string, number> = { easy: 16, normal: 24, hard: 32, multiverse: 38, insane: 38 };
/** Limite de rodadas (depois disso, vence quem tem mais cartas). */
export const TRUNFO_ROUNDS: Record<string, number> = { easy: 24, normal: 32, hard: 40, multiverse: 50, insane: 50 };
