import { Bot } from '../../shared/bot';
import { COLORS, CONFIG } from '../../shared/config';
import { buildArena, type Slot } from '../../shared/layout';
import { World, type PlayerInput } from '../../shared/world';
import { Keyboard, KEYMAPS } from './input/keyboard';
import { ScreenView } from './render/ScreenView';

const { long, short } = CONFIG.screen;

const LAYOUTS: { name: string; slots: Slot[] }[] = [
  { name: 'Lado a lado, deitados', slots: [{ x: 0, y: 0, orientation: 'paisagem' }, { x: long, y: 0, orientation: 'paisagem' }] },
  { name: 'Lado a lado, em pé', slots: [{ x: 0, y: 0, orientation: 'retrato' }, { x: short, y: 0, orientation: 'retrato' }] },
  { name: 'Um acima do outro', slots: [{ x: 0, y: 0, orientation: 'paisagem' }, { x: 0, y: short, orientation: 'paisagem' }] },
  { name: 'Desencontrados (meia borda)', slots: [{ x: 0, y: 0, orientation: 'retrato' }, { x: short, y: long / 2, orientation: 'retrato' }] },
  { name: 'Um em pé, um deitado', slots: [{ x: 0, y: 0, orientation: 'retrato' }, { x: short, y: 35, orientation: 'paisagem' }] },
];

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const table = $('table');
const layoutSelect = $<HTMLSelectElement>('layout');
const gapInput = $<HTMLInputElement>('gap');
const botBoxes = [$<HTMLInputElement>('bot-0'), $<HTMLInputElement>('bot-1')];

LAYOUTS.forEach((l, i) => layoutSelect.add(new Option(l.name, String(i))));
// Em celular em pé, o desenho empilhado é o que aproveita melhor a largura.
layoutSelect.value = innerHeight > innerWidth ? '2' : '0';
gapInput.max = String(CONFIG.gap.max);
gapInput.value = String(CONFIG.gap.default);

const keyboard = new Keyboard();
let seed = Math.floor(Math.random() * 1e9);
let world: World;
let views: ScreenView[] = [];
let phones: HTMLElement[] = [];
let bots: Bot[] = [];

function start() {
  $('gap-value').textContent = gapInput.value;
  world = new World(buildArena(LAYOUTS[Number(layoutSelect.value)].slots, Number(gapInput.value)), seed);
  views = world.players.map((p) => new ScreenView(world, p.id, seed));
  bots = world.players.map((p) => new Bot(p.id, seed + p.id));
  phones = views.map(() => Object.assign(document.createElement('div'), { className: 'phone' }));
  table.replaceChildren(...phones, ...views.map((v) => v.canvas));
  fit();
  showScore();
}

/** Encaixa a mesa inteira na área livre, mantendo a proporção real entre os aparelhos. */
function fit() {
  const s = world.arena.screens;
  const bezel = 5;
  const x0 = Math.min(...s.map((r) => r.x)) - bezel;
  const y0 = Math.min(...s.map((r) => r.y)) - bezel;
  const w = Math.max(...s.map((r) => r.x + r.w)) + bezel - x0;
  const h = Math.max(...s.map((r) => r.y + r.h)) + bezel - y0;
  const scale = Math.max(0.5, Math.min((table.clientWidth - 12) / w, (table.clientHeight - 12) / h));
  const ox = (table.clientWidth - w * scale) / 2 - x0 * scale;
  const oy = (table.clientHeight - h * scale) / 2 - y0 * scale;
  s.forEach((r, i) => {
    views[i].resize(scale);
    views[i].canvas.style.left = `${ox + r.x * scale}px`;
    views[i].canvas.style.top = `${oy + r.y * scale}px`;
    Object.assign(phones[i].style, {
      left: `${ox + (r.x - bezel) * scale}px`,
      top: `${oy + (r.y - bezel) * scale}px`,
      width: `${(r.w + 2 * bezel) * scale}px`,
      height: `${(r.h + 2 * bezel) * scale}px`,
      borderRadius: `${8 * scale}px`,
    });
  });
}

function showScore() {
  $('score').innerHTML = world.players
    .map((p) => `<span><i style="background:${COLORS[p.id].hex}"></i>${p.hitsGiven} ${p.hitsGiven === 1 ? 'acerto' : 'acertos'}</span>`)
    .join('');
}

function readInput(i: number, now: number): PlayerInput {
  const ball = views[i].gesture.read(now);
  const keys = keyboard.read(KEYMAPS[i]);
  if (botBoxes[i].checked) return bots[i].think(world);
  const moving = keys.mx || keys.my;
  return {
    mx: moving ? keys.mx : ball.mx,
    my: moving ? keys.my : ball.my,
    firing: keys.firing || ball.firing,
    tap: keys.tap || ball.tap,
  };
}

const step = 1 / CONFIG.tickRate;
let last = performance.now();
let pending = 0;

function frame(now: number) {
  // Depois de uma pausa (aba escondida), não tenta recuperar o tempo perdido.
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  pending += dt;
  while (pending >= step) {
    pending -= step;
    const events = world.step(world.players.map((_, i) => readInput(i, performance.now())));
    for (const e of events) views.forEach((v) => v.onEvent(e));
    if (events.some((e) => e.type === 'hit')) showScore();
  }
  views.forEach((v) => v.render(pending / step, dt));
  requestAnimationFrame(frame);
}

layoutSelect.addEventListener('change', start);
gapInput.addEventListener('input', start);
$('map').addEventListener('click', () => {
  seed = Math.floor(Math.random() * 1e9);
  start();
});
$('clear').addEventListener('click', () => views.forEach((v) => v.clearPaint()));
// Depois de usar um controle do topo, o teclado volta para o jogo.
document.querySelector('header')!.addEventListener('pointerup', () => setTimeout(() => {
  if (!(document.activeElement instanceof HTMLSelectElement)) (document.activeElement as HTMLElement | null)?.blur();
}));
layoutSelect.addEventListener('change', () => layoutSelect.blur());
new ResizeObserver(() => fit()).observe(table);

start();
requestAnimationFrame(frame);
