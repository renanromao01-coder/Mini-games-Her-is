import type { PlayerInput } from '../../../shared/world';

export interface KeyMap {
  up: string;
  down: string;
  left: string;
  right: string;
  fire: string;
}

export const KEYMAPS: KeyMap[] = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', fire: 'Space' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', fire: 'Enter' },
];

const used = new Set(KEYMAPS.flatMap((k) => Object.values(k)));

/** Teclado do modo de teste: segurar a tecla de tiro equivale ao tiro contínuo. */
export class Keyboard {
  private readonly held = new Set<string>();
  /** Teclas apertadas desde a última leitura, para não perder um toque muito rápido. */
  private readonly pressed = new Set<string>();

  private readonly off = new AbortController();

  constructor() {
    const { signal } = this.off;
    addEventListener('keydown', (e) => {
      // Não rouba as teclas de quem está mexendo nos controles do topo.
      if (!used.has(e.code) || (e.target as HTMLElement).closest?.('button, select, input')) return;
      e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.held.add(e.code);
    }, { signal });
    addEventListener('keyup', (e) => this.held.delete(e.code), { signal });
    addEventListener('blur', () => this.held.clear(), { signal });
  }

  dispose() {
    this.off.abort();
  }

  read(map: KeyMap): PlayerInput {
    const on = (code: string) => Number(this.held.has(code));
    const tap = this.pressed.delete(map.fire);
    return {
      mx: on(map.right) - on(map.left),
      my: on(map.down) - on(map.up),
      firing: this.held.has(map.fire),
      tap,
      auto: true,
    };
  }
}
