import type { Palette } from './palette';

type Baker = typeof import('./character3d');

/** Folhas prontas (null: sem WebGL), divididas entre as telas do simulador; no celular só existe a do dono. */
const sheets = new Map<string, HTMLCanvasElement | null>();
/** Quem espera cada folha que ainda está sendo gerada. */
const waiting = new Map<string, () => void>();
let baker: Baker | undefined;
/** Fila: um jogador de cada vez, para não disputar tempo com o jogo. */
let queue: Promise<void> = Promise.resolve();

/**
 * Folha 3D do jogador, ou null enquanto é gerada ou se não houver WebGL (vale o desenho 2D).
 * O three.js vem num arquivo separado, para o jogo abrir antes dele.
 */
export function characterSheet(pal: Palette, player: number, cell: number, onReady: () => void): HTMLCanvasElement | null {
  const key = `${pal.key}/${player}/${cell}`;
  const ready = sheets.get(key);
  if (ready !== undefined) return ready;
  // Só ficam as folhas da luz e da qualidade atuais.
  const current = (k: string) => k.startsWith(`${pal.key}/`) && k.endsWith(`/${cell}`);
  for (const k of sheets.keys()) if (!current(k)) sheets.delete(k);
  for (const k of waiting.keys()) if (!current(k)) waiting.delete(k);

  const queued = waiting.has(key);
  waiting.set(key, onReady);
  if (!queued) queue = queue.then(() => bake(key, pal, player, cell)).catch(() => finish(key, null));
  return null;
}

async function bake(key: string, pal: Palette, player: number, cell: number) {
  baker ??= await import('./character3d');
  const wanted = () => waiting.has(key) && !sheets.has(key);
  if (!wanted()) return;
  const sheet = await baker.bakeCharacter(pal, player, cell, wanted);
  if (wanted()) finish(key, sheet);
}

function finish(key: string, sheet: HTMLCanvasElement | null) {
  sheets.set(key, sheet);
  const onReady = waiting.get(key);
  waiting.delete(key);
  onReady?.();
}

export const sheetCell = (angle: number, walk: number, moving: boolean) => baker!.cellOf(angle, walk, moving);
export const sheetCellSize = () => baker!.CELL;
