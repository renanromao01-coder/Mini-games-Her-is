import './discos.css';
import { ABILITIES, DISCOS, DISC_LENGTH, DiscBot, DiscWorld, type Ability, type DiscSave, type DiscEvent, type DiscInput, type DiscLevel, type DiscMode } from '../../../shared/discos';
import { discRules } from '../../../shared/discos-rede';
import type { Seat } from '../../../shared/mesa-discos';
import { NetGame } from '../../../shared/rede';
import { Lobby } from '../net/lobby';
import { keepAwake, type Party, type Start } from '../net/party';
import { Signal } from '../net/sinal';
import { beat, discHum, SOUND, vibrate } from '../ui/audio';
import { backButton, choices, el, icon, loop, soundButton, type Mount } from '../ui/kit';
import { COLORS, DiscTable, PLAYER } from './draw';
import { SeatEditor } from './montagem';

interface TableOptions { seats: Seat[]; mode: DiscMode }
type Powers = [Ability, Ability];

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

export const mount: Mount = (root, exit, join = null) => {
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
  /** Lugar de quem joga neste aparelho. */
  let me = 0;
  /** Partida entre aparelhos: cada um mostra só o próprio pedaço da mesa. */
  let net: { game: NetGame<DiscSave, DiscInput, DiscEvent>; party: Party<TableOptions, Powers>; sent: number; sleep: () => void } | null = null;
  /** Lugares sem ninguém, jogados pelo computador de quem criou a mesa. */
  const standIns = new Map<number, DiscBot>();
  const crossings = new Map<number, number>();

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
  const where = choices({ label: 'Onde', store: 'discos.onde', initial: ['aqui'], options: [{ id: 'aqui', name: 'Neste celular' }, { id: 'varios', name: 'Vários celulares' }] });
  const editor = new SeatEditor(DISCOS.width, DISCOS.own, DISCOS.gap, () => lobby.refresh());
  const style = choices({ label: 'Partida', store: 'discos.times', initial: ['equipes'], options: [{ id: 'equipes', name: 'Duplas' }, { id: 'todos', name: 'Cada um por si' }] });
  const modeFor = (n: number): DiscMode => (n === 4 ? (lobby?.party && !lobby.party.isHost ? lobby.party.options?.mode : null) ?? (style.value()[0] as DiscMode) : n === 3 ? 'todos' : 'equipes');
  const recolor = () => editor.paint(COLORS[modeFor(editor.count)]);
  style.node.addEventListener('click', () => { recolor(); lobby.refresh(); });
  const mine = el('div', {});
  const lobby = new Lobby<TableOptions, Powers>({
    game: 'discos', max: 4, tableNode: editor.node, hostNode: el('div', { class: 'host-options' }, style.node), pickNode: mine,
    onSync: (party, ids) => editor.sync(party, ids),
    pick: () => picks[0].value() as Powers,
    options: (n) => (n >= 2 && editor.count === n ? { seats: editor.seats, mode: modeFor(n) } : null),
    why: () => 'Esperando mais um celular entrar…',
    color: (seat, n) => COLORS[modeFor(n)][seat],
    onMembers: (n) => {
      style.node.hidden = n !== 4;
      recolor();
    },
    onStart: (party, s) => startNet(party, s),
    onClosed: () => finish(),
  }, join);
  const play = el('button', { type: 'button', class: 'main-btn', onclick: () => start() }, 'Jogar');
  const setup = el('div', { class: 'panel' }, el('div', {},
    el('div', { class: 'panel-head' }, backButton(exit), el('h2', {}, 'Discos'), soundButton()),
    where.node, seats.node, rival.node, lobby.node, ...picks.map((c) => c.node), help, play));
  const syncWhere = () => {
    const many = where.value()[0] === 'varios';
    lobby.node.hidden = !many;
    seats.node.hidden = rival.node.hidden = play.hidden = many;
    if (many) mine.append(picks[0].node); else help.before(...picks.map((c) => c.node));
    syncRival();
    if (many) picks.slice(1).forEach((c) => { c.node.hidden = true; });
    else if (lobby.party) lobby.leave();
  };
  where.node.addEventListener('click', syncWhere);
  picks[0].node.addEventListener('click', () => lobby.refresh());
  if (join) where.node.querySelectorAll('button')[1].click();
  syncWhere();
  stage.append(setup);

  // ---------- partida ----------
  const score = el('div', { class: 'disc-score', ariaLabel: 'Placar' });
  const pauseButton = backButton(() => finish());
  const signal = new Signal();
  const hud = el('div', { class: 'hud', hidden: true }, pauseButton, score, soundButton(), signal.node);
  const pad = el('div', { class: 'glide', hidden: true }, 'Deslize o dedo aqui para mover a raquete');
  const waiting = el('div', { class: 'hint', hidden: true });
  stage.append(hud, pad, waiting);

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
      this.node = el('div', { class: net ? 'deck own' : `deck p${p}${w.mallets.length > 2 && humans[1] ? ' four' : ''}` }, this.hand, ...this.slots);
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
    // Com vizinho na borda de cima, o placar desce: o disco entra por ali.
    const low = !!net && !!world?.shape.open(me).top;
    hud.classList.toggle('low', low);
    if (net) return table.resize(stage.clientWidth, stage.clientHeight, 62, low ? 122 : 70);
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
    me = 0;
    world = new DiscWorld(abilities, seed, mode);
    table.setup(world.shape, mode);
    bots = humans.map((h, p) => (h ? null : new DiscBot(p, level as DiscLevel, seed + p)));
    enter();
  }

  /** Partida entre aparelhos: `s` é igual em todos. */
  function startNet(party: Party<TableOptions, Powers>, s: Start<TableOptions, Powers>) {
    net?.sleep();
    const all = Object.keys(ABILITIES) as Ability[];
    const abilities = s.seats.map((_, i) => {
      const p = s.picks[i];
      return (Array.isArray(p) && p.length === 2 && p[0] !== p[1] && p.every((a) => all.includes(a)) ? p : ['muralha', 'turbo']) as Powers;
    });
    mode = s.options.mode === 'todos' ? 'todos' : 'equipes';
    me = s.seats.indexOf(party.me);
    world = new DiscWorld(abilities, s.seed, mode, s.options.seats.slice(0, s.seats.length), DISCOS.own);
    net = { game: new NetGame(discRules(world), [...s.seats], party.me, party.hostId), party, sent: 0, sleep: keepAwake() };
    standIns.clear();
    humans = s.seats.map((_, p) => p === me);
    bots = humans.map(() => null);
    glide = false;
    pad.hidden = true;
    table.setup(world.shape, mode, me);
    enter();
  }

  function enter() {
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
    if (net) {
      net.sleep();
      net = null;
      lobby.rest();
    }
    waiting.hidden = true;
    signal.show(null);
    table.setup(demo.shape, 'equipes');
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
    const people = humans.filter(Boolean).length > 1;
    const good = mode === 'equipes' ? winner === me % 2 : winner === me;
    const won = people ? `${NAMES[mode][winner]} venceu` : good ? 'Vitória!' : 'Derrota';
    if (good || people) SOUND.win(); else SOUND.lose();
    stage.append(el('div', { class: 'panel end' }, el('div', {},
      el('h2', {}, won),
      el('p', {}, mode === 'todos' ? (winner < 0 ? 'Suas vidas acabaram.' : `${NAMES.todos[winner]} foi quem sobrou na mesa.`) : `Placar final: ${world!.score[0]} a ${world!.score[1]}.`),
      el('div', { class: 'row' },
        net && !net.party.isHost ? el('p', {}, 'Esperando quem criou a mesa começar outra.')
          : el('button', { type: 'button', class: 'main-btn', onclick: () => (net ? lobby.begin() : start()) }, 'Jogar de novo'),
        el('button', { type: 'button', class: 'main-btn second', onclick: () => finish() }, net ? 'Voltar para a mesa' : 'Trocar habilidades')))));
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
      pop(humans[e.player] && !(humans[1] && me === 0) ? 'Você saiu' : `${NAMES.todos[e.player]} saiu`, PLAYER[e.player]);
      // Sem gente na mesa, não faz sentido esperar os computadores.
      if (!net && !humans[1] && e.player === 0) over = 1.3;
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
      const { shape } = world!;
      const x = from.mx + (at.x - from.x) * 1.35;
      const y = from.my + (at.y - from.y) * 1.35;
      const edge = shape.rects[p].x0;
      const cx = Math.max(edge + r, Math.min(edge + DISCOS.width - r, x));
      const cy = Math.max(DISC_LENGTH / 2 + DISCOS.gap / 2 + r, Math.min(DISC_LENGTH - r, y));
      // Passou da borda: o ponto de partida acompanha, para a volta responder na hora.
      from.mx += cx - x;
      from.my += cy - y;
      targets[p] = { x: cx, y: cy };
      return;
    }
    const up = world!.shape.dirToGlobal(p, 0, -1);
    targets[p] = { x: at.x + up.x * lead, y: at.y + up.y * lead };
  };
  /** Qual jogador está no pedaço de mesa tocado. */
  const seatAt = (e: PointerEvent) => {
    if (humans.filter(Boolean).length === 1) return me;
    const at = point(e);
    return (at.y < DISC_LENGTH / 2 ? 1 : 0) + (humans.length > 2 && at.x > world!.shape.bounds.x1 / 2 ? 2 : 0);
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

  /** Rede: comandos daqui, mensagens dos outros e lugares de quem saiu. */
  function stepNet(dt: number) {
    const n = net!;
    const w = world!;
    const { game, party } = n;
    party.receive((from, m) => game.receive(from, m));
    pending += dt * game.rate;
    while (pending >= 1 / 60) {
      pending -= 1 / 60;
      const d = deck[0];
      const t = targets[me];
      const inputs: Record<number, DiscInput> = { [me]: { target: t && w.shape.toLocal(me, t), grip: d.grip, use: d.use } };
      d.use = null;
      for (const [p, bot] of standIns) {
        const i = bot.think(w, 1 / 60);
        inputs[p] = { ...i, target: i.target && w.shape.toLocal(p, i.target) };
      }
      game.advance(inputs).forEach(onEvent);
      if (!world) return;
    }
    game.ease(dt);
    if (performance.now() - n.sent > 30) {
      n.sent = performance.now();
      party.send(game.message());
    }
    const quiet = game.owner.findIndex((o) => o !== party.me && party.silence(o) > 5);
    if (party.isHost && quiet >= 0 && w.winner === null) {
      game.takeOver(quiet);
      standIns.set(quiet, new DiscBot(quiet, 'normal', quiet + 1));
      pop('Celular saiu', PLAYER[quiet]);
    }
    if (game.lost) {
      lobby.leave('Este celular ficou sem sinal e saiu da partida.');
      return finish();
    }
    const text = game.waiting !== null && w.winner === null ? 'Esperando o outro celular…' : '';
    signal.show(game.latency);
    waiting.hidden = !text;
    waiting.textContent = text;
  }

  /** Desenha com a correção da rede ainda deslizando. */
  function withDrift(w: DiscWorld, draw: () => void) {
    const moved: { o: { x: number; y: number; prevX?: number; prevY?: number }; x: number; y: number }[] = [];
    const nudge = (id: string, o: { x: number; y: number; prevX?: number; prevY?: number }) => {
      const d = net?.game.drift.get(id);
      if (!d) return;
      moved.push({ o, x: o.x, y: o.y });
      o.x += d.x;
      o.y += d.y;
    };
    w.mallets.forEach((m, i) => nudge(`m${i}`, m));
    w.discs.forEach((d) => nudge(`d${d.id}`, d));
    draw();
    for (const { o, x, y } of moved) [o.x, o.y] = [x, y];
  }

  const stopLoop = loop((dt) => {
    if (net && world) stepNet(dt);
    const w = world ?? demo;
    if (net) freeze = slow = 0;
    else if (freeze > 0) freeze -= dt;
    else {
      slow = Math.max(0, slow - dt);
      pending += dt * (slow > 0 ? 0.35 : 1);
    }
    while (!net && pending >= step) {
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
        const above = d.seat;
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
    withDrift(w, () => table.render(w, net ? 1 : pending / step, dt, world ? humans : [true, true, true, true]));
    if (world && endTimer > 0 && (endTimer -= dt) <= 0) showEnd(world.winner!);
  });
  const resizing = new ResizeObserver(fit);
  resizing.observe(stage);
  // Só no desenvolvimento: deixa os testes de tela lerem a partida.
  if (import.meta.env.DEV) Object.assign(window, { discos: () => world, rede: () => net?.game });

  return () => {
    net?.sleep();
    lobby.dispose();
    stopLoop();
    beat(null);
    discHum(null);
    resizing.disconnect();
    keys.abort();
    stage.remove();
  };
};
