import './discos.css';
import { ABILITIES, DISCOS, DISC_LENGTH, DiscBot, DiscWorld, forward, goalX, type Ability, type DiscEvent, type DiscInput, type DiscLevel, type DiscMode } from '../../../shared/discos';
import { beat, discHum, SOUND, vibrate } from '../ui/audio';
import { backButton, choices, el, icon, loop, soundButton, type Mount } from '../ui/kit';
import { DiscTable, PLAYER } from './draw';

const ART: Record<Ability, string> = {
  canhao: 'M13 2L5 13h6l-1 9 9-12h-7l1-8z',
  fantasma: 'M5 21V11a7 7 0 0114 0v10l-3.5-2.5L12 21l-3.5-2.5L5 21zM9.5 11h.01M14.5 11h.01',
  muralha: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z',
  duplo: 'M15 9.5a5.5 5.5 0 11-11 0 5.5 5.5 0 0111 0zM13 8.3a5.5 5.5 0 11-3.5 6.5',
  ima: 'M5 4v8a7 7 0 0014 0V4h-4v8a3 3 0 01-6 0V4H5zM5 8h4M15 8h4',
  gelo: 'M12 2v20M3.5 7l17 10M20.5 7l-17 10M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5',
  ilusao: 'M12 8a4 4 0 100 8 4 4 0 000-8zM5.5 6.5a7.5 7.5 0 000 11M18.5 6.5a7.5 7.5 0 010 11M2.5 4a11 11 0 000 16M21.5 4a11 11 0 010 16',
  parar: 'M8 3h8l5 5v8l-5 5H8l-5-5V8l5-5zM9.5 9v6M14.5 9v6',
  turbo: 'M4 6l6 6-6 6M12 6l6 6-6 6',
};
const GRIP = 'M7 12V6.5a1.5 1.5 0 013 0V11m0-6a1.5 1.5 0 013 0v6m0-5a1.5 1.5 0 013 0v5m0-3a1.5 1.5 0 013 0v6a7 7 0 01-7 7h-1c-3 0-4.5-1.5-6-4l-2-4a1.6 1.6 0 012.7-1.7L7 14';
const NAMES = { equipes: ['Magenta', 'Ciano'], todos: ['Magenta', 'Ciano', 'Amarelo', 'Verde'] };
const ITEMS = { energia: ['Energia!', '#ffd84a'], turbo: ['Acelerou!', '#ff8a4a'], disco: ['Disco extra!', '#fff'] } as const;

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
  const targets: ({ x: number; y: number } | null)[] = [null, null, null, null];
  /** Sozinho na mesa de quatro, o dedo desliza em qualquer lugar da tela, como num touchpad. */
  let glide = false;
  let from: { x: number; y: number; mx: number; my: number } | null = null;
  let mode: DiscMode = 'equipes';
  let freeze = 0;
  let slow = 0;
  let pending = 0;
  let endTimer = 0;
  /** Conta para encerrar quando o jogador saiu do todos contra todos. */
  let over = 0;
  const crossings = new Map<number, boolean>();

  // ---------- escolha ----------
  const list = (Object.keys(ABILITIES) as Ability[]).map((id) => ({ id, name: ABILITIES[id].name, text: ABILITIES[id].text, icon: ART[id] }));
  const seats = choices({ label: 'Celulares na mesa', store: 'discos.mesa', initial: ['2'], options: [{ id: '2', name: '2' }, { id: 'duplas', name: '4 em duplas' }, { id: 'todos', name: '4, cada um por si' }] });
  const rival = choices({
    label: 'Contra quem', store: 'discos.rival', initial: ['normal'],
    options: [{ id: 'facil', name: 'Fácil' }, { id: 'normal', name: 'Normal' }, { id: 'dificil', name: 'Difícil' }, { id: 'dois', name: 'Só pessoas' }],
  });
  const picks = [['ilusao', 'parar'], ['muralha', 'turbo'], ['canhao', 'fantasma'], ['duplo', 'gelo']].map((initial, p) => choices({
    label: p === 0 ? 'Suas duas habilidades' : `Habilidades: ${['', 'em cima à esquerda', 'embaixo à direita', 'em cima à direita'][p]}`,
    store: `discos.poderes${p}`, count: 2, initial: initial as Ability[], options: list, compact: true,
  }));
  const syncRival = () => picks.forEach((c, p) => { c.node.hidden = p > 0 && (rival.value()[0] !== 'dois' || p >= (seats.value()[0] === '2' ? 2 : 4)); });
  for (const c of [rival, seats]) c.node.addEventListener('click', syncRival);
  syncRival();
  const help = el('ul', { class: 'howto' },
    el('li', {}, el('b', {}, 'Força: '), 'quanto mais rápido o dedo, mais forte a batida.'),
    el('li', {}, el('b', {}, 'Efeito: '), 'bata de raspão e o disco faz curva.'),
    el('li', {}, el('b', {}, 'Segurar: '), 'aperte o botão da mão encostado no disco, mexa para mirar e solte.'),
    el('li', {}, el('b', {}, 'Perfeita: '), 'vá de encontro a um disco rápido e devolva mais forte.'),
    el('li', {}, el('b', {}, 'Itens na moldura: '), 'passe o disco por cima para ganhar energia, velocidade ou outro disco.'));
  const setup = el('div', { class: 'panel' }, el('div', {},
    el('div', { class: 'panel-head' }, backButton(exit), el('h2', {}, 'Discos'), soundButton()),
    seats.node, rival.node, ...picks.map((c) => c.node), help,
    el('button', { type: 'button', class: 'main-btn', onclick: () => start() }, 'Jogar')));
  stage.append(setup);

  // ---------- partida ----------
  const score = el('div', { class: 'disc-score', ariaLabel: 'Placar' });
  const pauseButton = backButton(() => finish());
  const hud = el('div', { class: 'hud', hidden: true }, pauseButton, score, soundButton());
  const pad = el('div', { class: 'glide', hidden: true }, 'Deslize o dedo aqui para mover a raquete');
  stage.append(hud, pad);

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
      this.node = el('div', { class: `deck p${p}${w.mallets.length > 2 && humans[1] ? ' four' : ''}` }, this.hand, ...this.slots);
      this.node.style.setProperty('--c', PLAYER[p]);
    }

    sync() {
      const m = world!.mallets[this.p];
      this.slots.forEach((b, i) => {
        const a = m.abilities[i];
        const on = (a === 'canhao' && m.cannon) || (a === 'fantasma' && m.ghost) || (a === 'muralha' && m.wall > 0) || (a === 'ima' && m.magnet > 0)
          || (a === 'ilusao' && m.trick) || (a === 'turbo' && m.turbo > 0) || (a === 'parar' && world!.discs.some((d) => d.stopped?.by === this.p));
        b.style.setProperty('--k', String(Math.min(1, m.energy / ABILITIES[a].cost)));
        b.classList.toggle('ready', m.energy >= ABILITIES[a].cost);
        b.classList.toggle('on', on);
      });
      this.hand.style.setProperty('--k', String(1 - m.gripCooldown / DISCOS.grip.cooldown));
      this.hand.classList.toggle('ready', m.gripCooldown === 0);
      this.hand.classList.toggle('on', world!.discs.some((d) => d.held?.by === this.p));
    }
  }

  const fit = () => {
    const tall = stage.clientHeight > stage.clientWidth;
    table.resize(stage.clientWidth, stage.clientHeight, humans[1] && world ? 124 : 60, world ? (glide && tall ? Math.min(260, stage.clientHeight * 0.3) : 72) : 20);
  };

  function start() {
    SOUND.click();
    const seed = Math.floor(Math.random() * 1e9);
    const level = rival.value()[0];
    const seat = seats.value()[0];
    const count = seat === '2' ? 2 : 4;
    mode = seat === 'todos' ? 'todos' : 'equipes';
    const people = level === 'dois';
    humans = Array.from({ length: count }, (_, p) => p === 0 || people);
    glide = count === 4 && !people;
    pad.hidden = !glide || stage.clientWidth > stage.clientHeight;
    const all = Object.keys(ABILITIES) as Ability[];
    const abilities = humans.map((h, p) => {
      if (h) return picks[p].value() as [Ability, Ability];
      const first = Math.floor(Math.random() * all.length);
      return [all[first], all[(first + 1 + Math.floor(Math.random() * (all.length - 1))) % all.length]] as [Ability, Ability];
    });
    table.setup(count, mode);
    world = new DiscWorld(abilities, seed, mode);
    bots = humans.map((h, p) => (h ? null : new DiscBot(p, level as DiscLevel, seed + p)));
    deck.forEach((d) => d.node.remove());
    deck = humans.flatMap((h, p) => (h ? [new Deck(p)] : []));
    stage.append(...deck.map((d) => d.node));
    stage.querySelector('.panel.end')?.remove();
    setup.hidden = true;
    hud.hidden = false;
    targets.fill(null);
    from = null;
    fingers.clear();
    freeze = slow = pending = endTimer = over = 0;
    fit();
    showScore();
    pop('Valendo!');
    SOUND.whistle();
  }

  function finish() {
    world = null;
    table.setup(2, 'equipes');
    deck.forEach((d) => d.node.remove());
    deck = [];
    hud.hidden = pad.hidden = true;
    setup.hidden = false;
    stage.querySelector('.panel.end')?.remove();
    fit();
  }

  function showScore() {
    score.classList.toggle('lives', mode === 'todos');
    score.replaceChildren(...world!.score.flatMap((n, p) => {
      if (mode === 'equipes') return [el('b', { style: `color:${PLAYER[p]}` } as never, String(n)), p === 0 ? el('i', {}, 'x') : ''];
      return [el('span', { style: `color:${PLAYER[p]}`, ariaLabel: `${NAMES.todos[p]}: ${n}` } as never, ...Array.from({ length: DISCOS.lives }, (_, i) => el('i', { class: i < n ? 'on' : '' })))];
    }));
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
    const won = humans[1] ? `${NAMES[mode][winner]} venceu` : winner === 0 ? 'Vitória!' : 'Derrota';
    if (winner === 0 || humans[1]) SOUND.win(); else SOUND.lose();
    stage.append(el('div', { class: 'panel end' }, el('div', {},
      el('h2', {}, won),
      el('p', {}, mode === 'todos' ? (winner < 0 ? 'Suas vidas acabaram.' : `${NAMES.todos[winner]} foi quem sobrou na mesa.`) : `Placar final: ${world!.score[0]} a ${world!.score[1]}.`),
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
      if (e.last) slow = 0.5;
      const own = e.by < 0;
      pop(own ? 'Contra!' : 'Gol!', PLAYER[own ? e.on : e.by]);
      showScore();
      if (mode === 'equipes' && e.last && world!.score[e.by] === DISCOS.goalsToWin - 1) SOUND.tension();
    } else if (e.type === 'out') {
      SOUND.out();
      pop(e.player === 0 && !humans[1] ? 'Você saiu' : `${NAMES.todos[e.player]} saiu`, PLAYER[e.player]);
      // Sem gente na mesa, não faz sentido esperar os computadores.
      if (!humans[1] && e.player === 0) over = 1.3;
    } else if (e.type === 'poof') SOUND.poof();
    else if (e.type === 'extra') { SOUND.extra(); pop('Mais um disco!'); }
    else if (e.type === 'launch') { SOUND.cannon(); freeze = 0.06; vibrate(40); }
    else if (e.type === 'save') { SOUND.shield(); vibrate(35); pop('Defendeu!', PLAYER[e.by]); }
    else if (e.type === 'ability') {
      if (e.ability === 'parar') SOUND.stop(); else if (e.ability === 'turbo') SOUND.boost(); else if (e.ability === 'ilusao') SOUND.illusion(); else SOUND.ability();
      if (!humans[e.by]) pop(ABILITIES[e.ability].name, PLAYER[e.by]); }
    else if (e.type === 'target') {
      if (e.kind === 'turbo') SOUND.boost(); else SOUND.perfect(1);
      pop(ITEMS[e.kind][0], ITEMS[e.kind][1]);
    }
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
    if (glide) {
      const m = world!.mallets[p];
      from ??= { x: at.x, y: at.y, mx: m.x, my: m.y };
      const r = DISCOS.mallet.radius;
      const x = from.mx + (at.x - from.x) * 1.35;
      const y = from.my + (at.y - from.y) * 1.35;
      const edge = goalX(p) - DISCOS.width / 2;
      const cx = Math.max(edge + r, Math.min(edge + DISCOS.width - r, x));
      const cy = Math.max(DISC_LENGTH / 2 + DISCOS.gap / 2 + r, Math.min(DISC_LENGTH - r, y));
      // Passou da borda: o ponto de partida acompanha, para a volta responder na hora.
      from.mx += cx - x;
      from.my += cy - y;
      targets[p] = { x: cx, y: cy };
      return;
    }
    targets[p] = { x: at.x, y: at.y + forward(p) * lead };
  };
  /** Qual jogador está no pedaço de mesa tocado. */
  const seatAt = (e: PointerEvent) => {
    if (!humans[1]) return 0;
    const at = point(e);
    return (at.y < DISC_LENGTH / 2 ? 1 : 0) + (humans.length > 2 && at.x > world!.width / 2 ? 2 : 0);
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (!world) return;
    e.preventDefault();
    const p = seatAt(e);
    if ([...fingers.values()].includes(p)) return;
    fingers.set(e.pointerId, p);
    pad.hidden = true;
    from = null;
    canvas.setPointerCapture(e.pointerId);
    aim(p, e);
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = fingers.get(e.pointerId);
    if (p !== undefined) aim(p, e);
    else if (e.pointerType === 'mouse' && world && !glide) aim(seatAt(e), e);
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
      const inputs: DiscInput[] = w.mallets.map((_, p) => {
        if (!world) return demoBots[p].think(demo);
        const bot = bots[p];
        if (bot) return bot.think(world);
        const d = deck[p];
        const input = { target: targets[p], grip: d.grip, use: d.use };
        d.use = null;
        return input;
      });
      const events = w.step(inputs);
      if (world) events.forEach(onEvent);
      else if (demo.winner !== null) { demo.winner = null; demo.score = [0, 0]; }
    }
    if (world) {
      deck.forEach((d) => d.sync());
      let top = 0;
      for (const d of world.discs) {
        const speed = d.held || d.stopped ? 0 : Math.hypot(d.vx, d.vy);
        top = Math.max(top, speed);
        const above = d.y < DISC_LENGTH / 2;
        if (crossings.has(d.id) && crossings.get(d.id) !== above && speed > 170) SOUND.whoosh(Math.min(1, speed / 400));
        crossings.set(d.id, above);
      }
      const live = world.winner === null && world.pause <= 0 && over <= 0;
      discHum(live && freeze <= 0 ? top : 0);
      beat(world.winner === null ? Math.min(1, world.rally / 16 + (world.discs.length - 1) * 0.15) : null);
      if (over > 0 && world.winner === null && (over -= dt) <= 0) {
        world.winner = [1, 2, 3].filter((p) => !world!.mallets[p].out).sort((a, b) => world!.score[b] - world!.score[a])[0];
        showEnd(-1);
      }
    } else { beat(null); discHum(null); }
    table.render(w, pending / step, dt, world ? humans : [true, true, true, true]);
    if (world && endTimer > 0 && (endTimer -= dt) <= 0) showEnd(world.winner!);
  });
  const resizing = new ResizeObserver(fit);
  resizing.observe(stage);
  // Só no desenvolvimento: deixa os testes de tela lerem a partida.
  if (import.meta.env.DEV) Object.assign(window, { discos: () => world });

  return () => {
    stopLoop();
    beat(null);
    discHum(null);
    resizing.disconnect();
    keys.abort();
    stage.remove();
  };
};
