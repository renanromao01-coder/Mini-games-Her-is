// Artes de desenho animado, usadas SÓ nas cartas do Duelo e na cut-scene do especial
// (o resto do jogo continua pixelado). public/art/<id>.webp, 320x400. Fontes em CLAUDE.md.
// Ficam no próprio app, então funcionam offline.
export const CARD_ART_IDS: ReadonlySet<string> = new Set([
  'aquaman',
  'batman',
  'blackadam',
  'capamerica',
  'cyclops',
  'darkseid',
  'deathstroke',
  'drdoom',
  'flash',
  'greengoblin',
  'greenlantern',
  'h_chitauri',
  'h_doombot',
  'h_gigantegelo',
  'h_hiena',
  'h_lexbot',
  'h_palhaco',
  'h_parademonio',
  'harleyquinn',
  'hulk',
  'ironman',
  'joker',
  'lexluthor',
  'loki',
  'magneto',
  'robin',
  'spiderman',
  'superman',
  'thanos',
  'thor',
  'venom',
  'wolverine',
  'wonderwoman',
]);

export function hasCardArt(id: string): boolean {
  return CARD_ART_IDS.has(id);
}

/** Caminho relativo da arte local (mesmo padrão dos outros assets em public/). */
export function cardArtUrl(id: string): string {
  return `./art/${id}.webp`;
}

// Recortes só do rosto (public/art/face/<id>.webp, 256x256) para a cut-scene do especial.
export const FACE_ART_IDS: ReadonlySet<string> = new Set([
  'aquaman',
  'batman',
  'blackadam',
  'capamerica',
  'cyclops',
  'darkseid',
  'deathstroke',
  'drdoom',
  'flash',
  'greengoblin',
  'greenlantern',
  'harleyquinn',
  'hulk',
  'ironman',
  'joker',
  'lexluthor',
  'loki',
  'magneto',
  'robin',
  'spiderman',
  'superman',
  'thanos',
  'thor',
  'venom',
  'wolverine',
  'wonderwoman',
]);

export function faceArtUrl(id: string): string | null {
  return FACE_ART_IDS.has(id) ? `./art/face/${id}.webp` : null;
}
