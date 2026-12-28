import { isMuted, load, save, SOUND, toggleMute } from './audio';

/** Um jogo monta na raiz e devolve como desmontar. `exit` volta ao menu; `join` é a mesa em que já entrar. */
export type Mount = (root: HTMLElement, exit: () => void, join?: string | null) => () => void;

type Child = Node | string | null | false;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Partial<HTMLElementTagNameMap[K]> & { class?: string } = {}, ...children: Child[]
): HTMLElementTagNameMap[K] {
  const { class: className, ...rest } = props;
  const e = Object.assign(document.createElement(tag), rest);
  if (className) e.className = className;
  e.append(...children.filter((c): c is Node | string => !!c));
  return e;
}

/** Desenho de ícone em traço, 24x24. */
export function icon(path: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(svg.namespaceURI, 'path') as SVGPathElement;
  p.setAttribute('d', path);
  svg.append(p);
  return svg;
}

/** Grupo de opções lembrado entre visitas; `count` > 1 exige exatamente essa quantidade. */
export function choices<T extends string>(o: {
  label: string; store: string; options: { id: T; name: string; text?: string; icon?: string }[]; initial: T[]; count?: number;
  /** Só ícone e nome nos botões; a explicação das escolhidas aparece embaixo. */
  compact?: boolean;
}): { node: HTMLElement; value: () => T[] } {
  const count = o.count ?? 1;
  const ids = o.options.map((x) => x.id);
  const kept = (load(o.store) ?? '').split(',').filter((x): x is T => ids.includes(x as T));
  let chosen: T[] = kept.length === count ? kept : o.initial;
  const buttons = o.options.map((x) => el('button', {
    type: 'button', class: 'opt',
    onclick: () => {
      SOUND.click();
      if (chosen.includes(x.id)) return;
      // A escolha mais antiga sai, para nunca ficar incompleto.
      chosen = [...chosen, x.id].slice(-count);
      save(o.store, chosen.join(','));
      sync();
    },
  }, x.icon ? icon(x.icon) : null, el('b', {}, x.name), x.text && !o.compact ? el('small', {}, x.text) : null));
  const about = el('div', { class: 'about' });
  const sync = () => {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(chosen.includes(ids[i]))));
    if (o.compact) about.replaceChildren(...o.options.filter((x) => chosen.includes(x.id)).map((x) => el('p', {}, el('b', {}, `${x.name}: `), x.text ?? '')));
  };
  sync();
  const node = el('div', { class: `choices${o.compact ? ' compact' : o.options[0].text ? ' cards' : ''}` }, el('h3', {}, o.label), el('div', { class: 'opts' }, ...buttons), o.compact ? about : null);
  return { node, value: () => chosen };
}

export const ICONS = {
  back: 'M15 5l-7 7 7 7',
  sound: 'M4 10v4h4l5 4V6l-5 4H4zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11',
  mute: 'M4 10v4h4l5 4V6l-5 4H4zM17 9.5l5 5M22 9.5l-5 5',
};

export function backButton(exit: () => void) {
  return el('button', { type: 'button', class: 'round', ariaLabel: 'Voltar', onclick: () => { SOUND.click(); exit(); } }, icon(ICONS.back));
}

export function soundButton() {
  const b = el('button', { type: 'button', class: 'round' });
  const sync = () => {
    b.replaceChildren(icon(isMuted() ? ICONS.mute : ICONS.sound));
    b.setAttribute('aria-label', isMuted() ? 'Ligar som' : 'Desligar som');
  };
  b.onclick = () => { toggleMute(); sync(); SOUND.click(); };
  sync();
  return b;
}

/** Laço de quadros; devolve como parar. `dt` já vem limitado depois de uma pausa. */
export function loop(frame: (dt: number, raw: number) => void): () => void {
  let id = 0;
  let last = performance.now();
  const tick = (now: number) => {
    const raw = Math.max(0, (now - last) / 1000);
    last = now;
    id = requestAnimationFrame(tick);
    frame(Math.min(0.05, raw), raw);
  };
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}
