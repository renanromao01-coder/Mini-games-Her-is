import './base.css';
import logo from './ui/logo.svg?raw';
import { connect } from './net/link';
import { openTables } from './net/party';
import { unlockAudio, SOUND } from './ui/audio';
import { el, soundButton, type Mount } from './ui/kit';

const app = document.getElementById('app')!;
addEventListener('pointerdown', unlockAudio, true);
addEventListener('keydown', unlockAudio, true);
// O menu do toque longo atrapalha quem segura para mirar.
addEventListener('contextmenu', (e) => { if (!(e.target as Element).closest?.('input')) e.preventDefault(); });

const GAMES: { id: string; name: string; text: string; art: string; load: () => Promise<{ mount: Mount }> }[] = [
  {
    id: 'volei', name: 'Vôlei', text: 'Recepção, levantamento e ataque no tempo certo.',
    art: '<circle cx="78" cy="46" r="25"/><path d="M78 21c-9 14-7 32 6 49M54 40c15-7 32-5 47 7M61 64c3-16 14-29 32-39"/><path class="net" d="M0 96h130M0 108h130M0 120h130M14 90v40M36 90v40M58 90v40M80 90v40M102 90v40M124 90v40"/>',
    load: async () => {
      const [game, { loadBodies }] = await Promise.all([import('./volei/game'), import('./volei/athlete')]);
      await loadBodies();
      return game;
    },
  },
  {
    id: 'rebate', name: 'Não Deixa Cair!', text: 'Pule, mire e rebata. A bola só acelera.',
    art: '<circle cx="86" cy="42" r="20"/><path d="M70 30c10 4 18 14 20 31M102 54c-9-5-15-15-16-31"/><path d="M62 58L34 84M56 44L36 58M74 70L56 92"/><path class="net" d="M0 112h130M22 112v18M66 112v18M108 112v18"/>',
    load: () => import('./rebate/game'),
  },
  {
    id: 'discos', name: 'Discos', text: 'Efeito, mira e duas habilidades à sua escolha.',
    art: '<path class="net" d="M0 20L72 62 128 30"/><circle cx="72" cy="66" r="24"/><circle cx="72" cy="66" r="13"/><path d="M116 98a20 20 0 11-40 0 20 20 0 0140 0zM104 98a8 8 0 11-16 0 8 8 0 0116 0z"/>',
    load: () => import('./discos/game'),
  },
  {
    id: 'paintball', name: 'Paintball', text: 'Esconda-se e atire de uma tela para a outra.',
    art: '<path d="M70 26c10-14 20-3 17 9 14-8 25 3 11 13 16 3 14 18-1 16 7 14-6 22-14 9-4 18-19 14-17-1-13 9-24-1-12-12-17-1-17-17 0-16-9-14 5-23 16-18z"/><path class="net" d="M0 116L52 72M12 122L58 82"/>',
    load: () => import('./simulador'),
  },
];

let leave: (() => void) | null = null;
let watching = 0;

function menu() {
  leave?.();
  leave = null;
  document.body.className = 'on-menu';
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  const items = GAMES.map((g) => {
    const b = el('button', { type: 'button', class: `game ${g.id}`, onclick: () => { SOUND.click(); void open(g.id); } });
    b.innerHTML = `<svg viewBox="0 0 130 130" aria-hidden="true">${g.art}</svg><span><strong>${g.name}</strong><small>${g.text}</small></span>`;
    return b;
  });
  // Outro celular já criou uma mesa: um toque entra nela.
  const invite = el('button', { type: 'button', class: 'open-table', hidden: true });
  const mark = el('div', { class: 'mark', ariaHidden: 'true' });
  mark.innerHTML = logo;
  app.replaceChildren(el('div', { class: 'menu' }, el('div', { class: 'menu-top' }, mark, el('h1', {}, 'Jogos', el('br'), el('span', {}, 'Conectados')), soundButton()), invite, ...items));
  void connect().then((link) => {
    if (!link || !invite.isConnected) return;
    const look = () => {
      const t = openTables(link)[0];
      invite.hidden = !t;
      if (!t) return;
      invite.textContent = `Entrar na mesa de ${GAMES.find((g) => g.id === t.game)!.name}`;
      invite.onclick = () => { SOUND.click(); void open(t.game, t.id); };
    };
    look();
    clearInterval(watching);
    watching = window.setInterval(look, 500);
  });
}

async function open(id: string, table: string | null = null) {
  clearInterval(watching);
  const game = GAMES.find((g) => g.id === id);
  if (!game) return menu();
  app.replaceChildren(el('p', { class: 'loading' }, 'Carregando…'));
  document.body.className = '';
  try {
    const { mount } = await game.load();
    app.replaceChildren();
    leave = mount(app, menu, table);
  } catch (e) {
    console.error(e);
    app.replaceChildren(el('div', { class: 'loading' }, el('p', {}, 'O jogo não abriu. Verifique a internet e tente de novo.'),
      el('button', { type: 'button', class: 'main-btn', onclick: menu }, 'Voltar')));
  }
}

// /?jogo=volei abre direto num jogo.
void open(new URLSearchParams(location.search).get('jogo') ?? '');
