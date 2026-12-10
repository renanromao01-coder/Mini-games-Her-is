// Cut-scene do especial: os modos chamam playUltCinematic(); o <UltCutInHost /> (em App) desenha a cena.
// Enquanto a cena roda, os loops dos modos ficam pausados (isCinematicPaused).
import { CharacterDef } from '../data/characters';

export interface CinematicRequest {
  char: CharacterDef;
  short: boolean;
  id: number;
  onDone: () => void;
}

type Listener = (req: CinematicRequest | null) => void;

let current: CinematicRequest | null = null;
const listeners = new Set<Listener>();
const lastFull = new Map<string, number>();
let nextId = 1;

export const CINEMATIC_FULL_MS = 1400;
export const CINEMATIC_SHORT_MS = 750;

export function subscribeCinematic(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function isCinematicPaused(): boolean {
  return current !== null;
}

/** Mostra a cut-scene e chama onDone ao terminar (ou ao tocar para pular). */
export function playUltCinematic(char: CharacterDef, onDone: () => void) {
  if (current) return; // já tem uma cena rodando
  if (listeners.size === 0) {
    onDone();
    return;
  }
  // Versão completa na primeira vez (ou depois de 2 minutos); depois, a curta.
  const now = Date.now();
  const short = now - (lastFull.get(char.id) ?? 0) < 120000;
  if (!short) lastFull.set(char.id, now);
  current = { char, short, id: nextId++, onDone };
  listeners.forEach((l) => l(current));
}

export function finishCinematic(id: number) {
  if (!current || current.id !== id) return;
  const done = current.onDone;
  current = null;
  listeners.forEach((l) => l(null));
  done();
}
