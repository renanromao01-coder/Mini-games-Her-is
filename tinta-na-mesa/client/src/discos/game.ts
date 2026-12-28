import './discos.css';
import { ABILITIES, DISCOS, DISC_LENGTH, DiscBot, DiscWorld, type Ability, type DiscEvent, type DiscInput, type DiscLevel } from '../../../shared/discos';
import { SOUND, vibrate } from '../ui/audio';
import { backButton, choices, el, icon, loop, soundButton, type Mount } from '../ui/kit';
import { DiscTable, PLAYER } from './draw';

const ART: Record<Ability, string> = {
  canhao: 'M13 2L5 13h6l-1 9 9-12h-7l1-8z',
  fantasma: 'M5 21V11a7 7 0 0114 0v10l-3.5-2.5L12 21l-3.5-2.5L5 21zM9.5 11h.01M14.5 11h.01',
  muralha: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z',
  duplo: 'M15 9.5a5.5 5.5 0 11-11 0 5.5 5.5 0 0111 0zM13 8.3a5.5 5.5 0 11-3.5 6.5',
  ima: 'M5 4v8a7 7 0 0014 0V4h-4v8a3 3 0 01-6 0V4H5zM5 8h4M15 8h4',
  gelo: 'M12 2v20M3.5 7l17 10M20.5 7l-17 10M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5',
};
const GRIP = 'M7 12V6.5a1.5 1.5 0 013 0V11m0-6a1.5 1.5 0 013 0v6m0-5a1.5 1.5 0 013 0v5m0-3a1.5 1.5 0 013 0v6a7 7 0 01-7 7h-1c-3 0-4.5-1.5-6-4l-2-4a1.6 1.6 0 012.7-1.700L7 14';
const NAMES = ['Magenta', 'Ciano'];

export const mount: Mount = (root, exit) => {
  const stage = el('div', { class: 'stage discos-stage' });
  root.append(stage);
  const table = new DiscTable();
  stage.append(table.canvas);

  let world: DiscWorld | null = null;
  let bots: (DiscBot | null)[] = [];
  let humans = [true, false];
  let deck: Deck[] = [];
  /** Dedo de cada jogador na mesa e alvo da raquete. */
  const fingers = new Map<number, number>();
  const targets: ({ x: number; y: number } | null)[] = [null, null];
  let freeze = 0;
  let slow = 0;
  let pending = 0;
  let endTimer = 0;

  // ---------- escolha ----------
  const list = (Object.keys(ABILITIES) as Ability[]).map((id) => ({ id, name: ABILITIES[id].name, text: ABILITIES[id].text, icon: ART[id] }));
  const rival = choices({
    label: 'Contra quem', store: 'discos.rival', initial: ['normal'],
    options: [{ id: 'facil', name: 'Fácil' }, { id: 'normal', name: 'Normal' }, { id: 'dificil', name: 'Difícil' }, { id: 'dois', name: '2 pessoas' }],
  });
  const mine = choices({ label: 'Suas duas habilidades', store: 'discos.hab0', count: 2, initial: ['canhao', 'fantasma'], options: list });
  const other = choices({ label: 'Habilidades do ciano (lado de cima)', store: 'discos.hab1', count: 2, initial: ['muralha', 'duplo'], options: list });
  const syncRival = () => { other.node.hidden = rival.value()[0] !== 'dois'; };
  rival.node.addEventListener('click', syncRival);
  syncRival();
  const help = el('ul', { class: 'howto' },
    el('li', {}, el('b', {}, 'Força: '), 'quanto mais rápido o dedo, mais forte a batida.'),
    el('li', {}, el('b', {}, 'Efeito: '), 'bata de raspão e o disco faz curva.'),
    el('li', {}, el('b', {}, 'Segurar: '), 'aperte o botão da mão encostado no disco, mexa para mirar e solte.'),
    el('li', {}, el('b', {}, 'Perfeita: '), 'vá de encontro a um disco rápido e devolva mais forte.'));
  const setup = el('div', { class: 'panel' }, el('div', {},
    el('div', { class: 'panel-head' }, backButton(exit), el('h2', {}, 'Discos'), soundButton()),
    rival.node, mine.node, other.node, help,
    el('button', { type: 'button', class: 'main-btn', onclick: () => start() }, 'Jogar')));
  stage.append(setup);

  // ---------- partida ----------
  const score = el('div', { class: 'disc-score', ariaLabel: 'Placar' });
  const pauseButton = backButton(() => finish());
  const hud = el('div', { class: 'hud', hidden: true }, pauseButton, score, soundButton());
  stage.append(hud);

  class Deck {
    readonly node: HTMLElement;
    use: 0 | 1 | null = null;
    grip = false;
    private readonly slots: HTMLButtonElement[];
    private readonly hand: HTMLButtonElement;

    constructor(private readonly p: number) {
      const w = world!;
      this.slots = w.mallets[p].abilities.map((a, i) => {
        const b = el('button', { type: 'button', class: 'power', ariaLabel: ABILITIES[a].name }, icon(ART[a]), el('small', {}, ABILITIES[a].name));
        b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.use = i as 0 | 1; });
        return b;
      });
      this.hand = el('button', { type: 'button', class: 'power hand', ariaLabel: 'Segurar o disco' }, icon(GRIP), el('small', {}, 'Segurar'));
      this.hand.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.hand.setPointerCapture(e.pointerId);
        this.grip = true;
      });
      for (const t of ['pointerup', 'pointercancel'] as const) this.hand.addEventListener(t, () => { this.grip = false; });
      this.node = el('div', { class: `deck p${p}` }, this.hand, ...this.slots);
      this.node.style.setProperty('--c', PLAYER[p]);
    }

    sync() {
      const m = world!.mallets[this.p];
      this.slots.forEach((b, i) => {
        const a = m.abilities[i];
        const on = (a === 'canhao' && m.cannon) || (a === 'fantasma' && m.ghost) || (a === 'muralha' && m.wall > 0) || (a === 'ima' && m.magnet > 0);
        b.style.setProperty('--k', String(Math.min(1, m.energy / ABILITIES[a].cost)));
        b.classList.toggle('ready', m.energy >= ABILITIES[a].cost);
        b.classList.toggle('on', on);
      });
      this.hand.style.setProperty('--k', String(1 - m.gripCooldown / DISCOS.grip.cooldown));
      this.hand.classList.toggle('ready', m.gripCooldown === 0);
      this.hand.classList.toggle('on', world!.discs.some((d) => d.held?.by === this.p));
    }
  }

  const fit = () => table.resize(stage.clientWidth, stage.clientHeight, humans[1] && world ? 124 : 60, world ? 72 : 20);

  function start() {
    SOUND.click();
    const seed = Math.floor(Math.random() * 1e9);
    const level = rival.value()[0];
    humans = [true, level === 'dois'];
    const all = Object.keys(ABILITIES) as Ability[];
    const first = Math.floor(Math.random() * 6);
    const theirs = (level === 'dois' ? other.value() : [all[first], all[(first + 1 + Math.floor(Math.random() * 5)) % 6]]) as [Ability, Ability];
    world = new DiscWorld([mine.value() as [Ability, Ability], theirs], seed);
    bots = [null, level === 'dois' ? null : new DiscBot(1, level as DiscLevel, seed)];
    deck.forEach((d) => d.node.remove());
    deck = humans.flatMap((h, p) => (h ? [new Deck(p)] : []));
    stage.append(...deck.map((d) => d.node));
    stage.querySelector('.panel.end')?.remove();
    setup.hidden = true;
    hud.hidden = false;
    targets[0] = targets[1] = null;
    freeze = slow = pending = endTimer = 0;
    fit();
    showScore();
    pop('Valendo!');
    SOUND.whistle();
  }

  function finish() {
    world = null;
    deck.forEach((d) => d.node.remove());
    deck = [];
    hud.hidden = true;
    setup.hidden = false;
    stage.querySelector('.panel.end')?.remove();
    fit();
  }

  function showScore() {
    score.replaceChildren(...world!.score.flatMap((n, p) => [el('b', { style: `color:${PLAYER[p]}` } as never, String(n)), p === 0 ? el('i', {}, 'x') : '']));
  }

  function pop(text: string, color = '#fff') {
    stage.querySelectorAll('.pop').forEach((p) => p.remove());
    const p = el('div', { class: 'pop' }, text);
    p.style.color = color;
    p.addEventListener('animationend', () => p.remove());
    setTimeout(() => p.remove(), 1200);
    stage.append(p);
  }

  function showEnd(winner: number) {
    const won = humans[1] ? `${NAMES[winner]} venceu` : winner === 0 ? 'Vitória!' : 'Derrota';
    if (winner === 0 || humans[1]) SOUND.win(); else SOUND.lose();
    stage.append(el('div', { class: 'panel end' }, el('div', {},
      el('h2', {}, won),
      el('p', {}, `Placar final: ${world!.score[0]} a ${world!.score[1]}.`),
      el('div', { class: 'row' },
        el('button', { type: 'button', class: 'main-btn', onclick: () => start() }, 'Jogar de novo'),
        el('button', { type: 'button', class: 'main-btn second', onclick: () => finish() }, 'Trocar habilidades')))));
  }

  function onEvent(e: DiscEvent) {
    table.onEvent(e);
    if (e.type === 'hit') {
      if (e.cannon) { SOUND.cannon(); freeze = 0.07; } else SOUND.puck(Math.min(1, e.power / 300));
      if (e.perfect) { SOUND.perfect(); freeze = Math.max(freeze, 0.05); pop('Perfeita!', PLAYER[e.by]); }
      if (humans[e.by]) vibrate(e.cannon ? 45 : e.perfect ? 28 : 10);
    } else if (e.type === 'wall') SOUND.rail(Math.min(1, e.power / 250));
    else if (e.type === 'goal') {
      SOUND.goal();
      vibrate([60, 40, 90]);
      slow = 0.5;
      pop('Gol!', PLAYER[e.by]);
      showScore();
    } else if (e.type === 'save') { SOUND.shield(); vibrate(35); pop('Defendeu!', PLAYER[e.by]); }
    else if (e.type === 'ability') { SOUND.ability(); if (!humans[e.by]) pop(ABILITIES[e.ability].name, PLAYER[e.by]); }
    else if (e.type === 'target') { SOUND.perfect(1); pop('Energia!', '#ffd84a'); }
    else if (e.type === 'grab') { SOUND.click(); if (humans[e.by]) vibrate(15); }
    else if (e.type === 'end') endTimer = 1.3;
  }

  // ---------- toque, mouse e teclado ----------
  const { canvas } = table;
  const point = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    const p = table.toTable(e.clientX - box.left, e.clientY - box.top);
    return p;
  };
  const aim = (p: number, e: PointerEvent) => {
    const at = point(e);
    // A raquete anda à frente do dedo, para ele não tapar a jogada.
    const lead = e.pointerType === 'mouse' ? 0 : 11;
    targets[p] = { x: at.x, y: at.y + (p === 0 ? -lead : lead) };
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (!world) return;
    e.preventDefault();
    const p = humans[1] && point(e).y < DISC_LENGTH / 2 ? 1 : 0;
    if ([...fingers.values()].includes(p)) return;
    fingers.set(e.pointerId, p);
    canvas.setPointerCapture(e.pointerId);
    aim(p, e);
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = fingers.get(e.pointerId);
    if (p !== undefined) aim(p, e);
    else if (e.pointerType === 'mouse' && world) aim(humans[1] && point(e).y < DISC_LENGTH / 2 ? 1 : 0, e);
  });
  for (const t of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(t, (e) => fingers.delete(e.pointerId));
  const keys = new AbortController();
  addEventListener('keydown', (e) => {
    if (!deck[0] || e.repeat) return;
    if (e.code === 'Digit1') deck[0].use = 0;
    if (e.code === 'Digit2') deck[0].use = 1;
    if (e.code === 'Space') { e.preventDefault(); deck[0].grip = true; }
  }, { signal: keys.signal });
  addEventListener('keyup', (e) => { if (e.code === 'Space' && deck[0]) deck[0].grip = false; }, { signal: keys.signal });

  const step = 1 / DISCOS.tickRate;
  // Antes de escolher, a mesa ao fundo mostra uma partida do computador.
  const demo = new DiscWorld([['canhao', 'duplo'], ['ima', 'fantasma']], 7);
  const demoBots = [new DiscBot(0, 'normal', 1), new DiscBot(1, 'normal', 2)];

  const stopLoop = loop((dt) => {
    const w = world ?? demo;
    if (freeze > 0) freeze -= dt;
    else {
      slow = Math.max(0, slow - dt);
      pending += dt * (slow > 0 ? 0.35 : 1);
    }
    while (pending >= step) {
      pending -= step;
      const inputs: DiscInput[] = [0, 1].map((p) => {
        if (!world) return demoBots[p].think(demo);
        const bot = bots[p];
        if (bot) return bot.think(world);
        const d = deck[p === 0 ? 0 : deck.length - 1];
        const input = { target: targets[p], grip: d.grip, use: d.use };
        d.use = null;
        return input;
      });
      const events = w.step(inputs);
      if (world) events.forEach(onEvent);
      else if (demo.winner !== null) { demo.winner = null; demo.score = [0, 0]; }
    }
    if (world) deck.forEach((d) => d.sync());
    table.render(w, pending / step, dt, world ? humans : [true, true]);
    if (world && endTimer > 0 && (endTimer -= dt) <= 0) showEnd(world.winner!);
  });
  const resizing = new ResizeObserver(fit);
  resizing.observe(stage);
  // Só no desenvolvimento: deixa os testes de tela lerem a partida.
  if (import.meta.env.DEV) Object.assign(window, { discos: () => world });

  return () => {
    stopLoop();
    resizing.disconnect();
    keys.abort();
    stage.remove();
  };
};
