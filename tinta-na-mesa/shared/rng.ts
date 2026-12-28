export interface Rng {
  (): number;
  /** Estado interno, para guardar e retomar uma partida no mesmo ponto. */
  state: number;
}

/** Gerador determinístico (mulberry32): a mesma semente dá a mesma sequência em todo aparelho. */
export function makeRng(seed: number): Rng {
  const next = () => {
    next.state = (next.state + 0x6d2b79f5) >>> 0;
    let t = next.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.state = seed >>> 0;
  return next;
}

/** Combina uma semente com um índice, para cada tela ter a própria sequência. */
export function mixSeed(seed: number, index: number): number {
  return (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(index + 1, 0xc2b2ae35)) >>> 0;
}
