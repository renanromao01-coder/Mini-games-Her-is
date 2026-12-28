import type { Palette } from './palette';

type Baker = typeof import('./character3d');

interface Entry {
  /** null enquanto não há nenhuma pose pronta, ou para sempre se não houver WebGL. */
  canvas: HTMLCanvasElement | null;
  /** Os passos também estão prontos? Antes disso só existem as poses paradas. */
  walks: boolean;
  onReady: () => void;
}
/** O que a tela usa para desenhar; `walks` muda sozinho quando a folha fica completa. */
export type CharacterSheet = Readonly<Entry> & { canvas: HTMLCanvasElement };

/** Folhas da luz e da qualidade atuais, divididas entre as telas do simulador; no celular só existe a do dono. */
const sheets = new Map<string, Entry>();
let baker: Baker | undefined;
/** Fila: um jogador de cada vez, para não disputar tempo com o jogo. */
let queue: Promise<void> = Promise.resolve();

/**
 * Folha 3D do jogador, ou null enquanto não há pose pronta ou se não houver WebGL (vale o desenho 2D).
 * O three.js vem num arquivo separado, para o jogo abrir antes dele.
 */
export function characterSheet(pal: Palette, player: number, cell: number, onReady: () => void): CharacterSheet | null {
  const key = `${pal.key}/${player}/${cell}`;
  for (const k of sheets.keys()) if (!k.startsWith(`${pal.key}/`) || !k.endsWith(`/${cell}`)) sheets.delete(k);
  let entry = sheets.get(key);
  if (!entry) {
    const created: Entry = { canvas: null, walks: false, onReady };
    entry = created;
    sheets.set(key, created);
    const wanted = () => sheets.get(key) === created;
    queue = queue.then(async () => {
      baker ??= await import('./character3d');
      if (!wanted()) return;
      created.walks = await baker.bakeCharacter(pal, player, cell, wanted, (canvas) => {
        created.canvas = canvas;
        created.onReady();
      });
    }).catch(() => { /* sem o arquivo ou sem WebGL, fica o desenho 2D */ });
  }
  entry.onReady = onReady;
  return entry.canvas && (entry as CharacterSheet);
}

export const sheetCell = (angle: number, walk: number, moving: boolean) => baker!.cellOf(angle, walk, moving);
export const sheetCellSize = () => baker!.CELL;
