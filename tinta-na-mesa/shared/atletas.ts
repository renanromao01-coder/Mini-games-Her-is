/**
 * O que cada atleta do vôlei tem de próprio. Tudo é multiplicador do valor comum em `VOLEI` (1 = igual),
 * menos `blockHigh`, em metros. O equilíbrio é conferido em `tests/atletas.test.ts`.
 */
export interface Traits {
  /** Tamanho do corpo; só aparência. */
  height: number;
  speed: number;
  /** Velocidade do ataque e do saque. */
  power: number;
  /** Alcance para os lados no bloqueio, e quanto mais alto as mãos chegam. */
  block: number;
  blockHigh: number;
  dive: { speed: number; reach: number; recover: number };
  /** Tamanho da janela de tempo de todos os toques. */
  timing: number;
  /** Quanto recepção e levantamento saem do lugar; menor é mais preciso. */
  stray: number;
}

export const NEUTRAL: Traits = { height: 1, speed: 1, power: 1, block: 1, blockHigh: 0, dive: { speed: 1, reach: 1, recover: 1 }, timing: 1, stray: 1 };

/** Na ordem de LOOKS: Magenta, Ciano, Amarelo, Verde. */
export const TRAITS: readonly Traits[] = [
  { height: 1.05, speed: 1, power: 1.14, block: 1, blockHigh: 0, dive: { speed: 1, reach: 0.95, recover: 1.15 }, timing: 1, stray: 1.15 },
  { height: 0.92, speed: 1.12, power: 0.92, block: 0.78, blockHigh: -0.1, dive: { speed: 1.12, reach: 1.22, recover: 0.55 }, timing: 1, stray: 0.9 },
  { height: 0.99, speed: 1.02, power: 0.96, block: 0.95, blockHigh: 0, dive: { speed: 1, reach: 1, recover: 0.95 }, timing: 1.14, stray: 0.55 },
  { height: 1.11, speed: 0.95, power: 1.03, block: 1.36, blockHigh: 0.16, dive: { speed: 0.95, reach: 1, recover: 1.3 }, timing: 1, stray: 1.05 },
];

/** Notas de 1 a 5 para a tela de escolha. */
export const RATINGS: readonly { text: string; bars: readonly [string, number][] }[] = [
  { text: 'Ataca e saca mais forte. Demora um pouco para levantar do mergulho.', bars: [['Ataque', 5], ['Bloqueio', 3], ['Corrida', 3], ['Mergulho', 2], ['Precisão', 2]] },
  { text: 'O menor e mais rápido: corre mais, mergulha longe e levanta logo. Bloqueia pouco.', bars: [['Ataque', 2], ['Bloqueio', 1], ['Corrida', 5], ['Mergulho', 5], ['Precisão', 3]] },
  { text: 'Tem mais tempo para acertar o toque perfeito e passa a bola no lugar certo.', bars: [['Ataque', 2], ['Bloqueio', 3], ['Corrida', 3], ['Mergulho', 3], ['Precisão', 5]] },
  { text: 'O mais alto: bloqueia mais largo e mais alto. Corre menos e demora a levantar.', bars: [['Ataque', 3], ['Bloqueio', 5], ['Corrida', 2], ['Mergulho', 1], ['Precisão', 3]] },
];
