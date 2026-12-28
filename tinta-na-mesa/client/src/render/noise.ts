/** Valor pseudoaleatório de 0 a 1 para um ponto inteiro: função pura de (x, y, semente). */
export function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Value noise suave, de 0 a 1. */
export function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const u = fade(x - ix);
  const v = fade(y - iy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
}

/**
 * Camadas de value noise, de 0 a 1. Cada camada é girada em relação à anterior e tem escala
 * não múltipla, para a grade do ruído não aparecer nem se repetir.
 */
export function layeredNoise(x: number, y: number, seed: number, size: number, octaves: number): number {
  let sum = 0;
  let total = 0;
  let weight = 1;
  let px = x / size;
  let py = y / size;
  for (let i = 0; i < octaves; i++) {
    sum += weight * valueNoise(px, py, seed + i * 1013);
    total += weight;
    weight *= 0.58;
    const rx = (px * 0.8 - py * 0.6) * 2.13;
    py = (px * 0.6 + py * 0.8) * 2.13;
    px = rx;
  }
  return sum / total;
}
