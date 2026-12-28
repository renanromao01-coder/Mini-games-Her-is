import '../volei/volei.css';
import './rebate.css';
import { POWERS, POWER_IDS, REBATE as R, RebateBot, RebateWorld, solo, type Level, type PowerId, type RebateEvent, type RebateInput, type RebateMode, type RebateSave } from '../../../shared/rebate';
import { rebateRules } from '../../../shared/rebate-rede';
import type { Seat } from '../../../shared/mesa-discos';
import { NetGame } from '../../../shared/rede';
import { SeatEditor } from '../discos/montagem';
import { Lobby } from '../net/lobby';
import { keepAwake, type Party, type Start } from '../net/party';
import { Signal } from '../net/sinal';
import { beat, SOUND, vibrate } from '../ui/audio';
import { backButton, choices, el, icon, loop, soundButton, type Mount } from '../ui/kit';
import { Arena, COLORS, heatColor, NAMES } from './draw';
import { Thumbs } from './thumbs';

interface TableOptions { seats: Seat[]; mode: RebateMode; powers: boolean }

const ART: Record<PowerId, string> = {
  fantasma: 'M5 21V11a7 7 0 0114 0v10l-3.5-2.5L12 21l-3.5-2.5L5 21zM9.5 11h.01M14.5 11h.01',
  parabolica: 'M3 20C5 2 17 2 19 17M15.5 14l3.5 4 3-4.5',
  lento: 'M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z',
  fogo: 'M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-2 1-3.500 2-4.500 0 2 1 3 2 3 1.500 0 1-4 2-9.500z',
  gelo: 'M12 2v20M3.5 7l17 10M20.5 7l-17 10M9.500 3.500L12 6l2.500-2.500M9.500 20.500L12 18l2.500 2.500',
  curva: 'M4 20c14 0 18-6 12-15M12 6l4-2 1 4.500',
  gigante: 'M12 3a9 9 0 100 18 9 9 0 000-18zM8 8.500a6 6 0 013-2',
  relampago: 'M13 2L5 13h6l-1 9 9-12h-7l1-8z',
  clone: 'M9 6a5 5 0 100 10A5 5 0 009 6zM15 8a5 5 0 11-1.500 9.700M18.500 6.500a5 5 0 011.500 8',
  ima: 'M5 4v8a7 7 0 0014 0V4h-4v8a3 3 0 01-6 0V4H5zM5 8h4M15 8h4',
  portal: 'M7 3c3 0 4 4 4 9s-1 9-4 9-4-4-4-9 1-9 4-9zM14 12h7M18 9l3 3-3 3',
  escudo: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6l8-3z',
  bomba: 'M10 8a7 7 0 100 14 7 7 0 000-14zM14 9l3-3M17 6c1-2 3-2 4 0M7 14a3 3 0 012.500-2.500',
};
const RULE: Record<RebateMode, string> = {
  chao: 'Se a bola tocar o seu chão, você perde uma vida.',
  queimada: 'O chão está liberado e a bola quica em tudo. Perde uma vida quem levar bolada.',
};
const livesFor = (n: number) => (n === 2 ? 5 : 3);

export const mount: Mount = (root, exit, join = null) => {
  const arena = new Arena();
  const stage = el('div', { class: 'stage rebate-stage cartoon' }, arena.node);
  root.append(stage);

  let world: RebateWorld | null = null;
  let bots: (RebateBot | null)[] = [];
  let humans: boolean[] = [];
  let thumbs = new Map<number, Thumbs>();
  let pads: { node: HTMLElement; button: HTMLButtonElement | null; p: number }[] = [];
  const fingers = new Map<number, Thumbs>();
  /** Duas pessoas no mesmo celular, uma de cada lado. */
  let facing = false;
  let me = 0;
  let mode: RebateMode = 'chao';
  let freeze = 0;
  let slow = 0;
  let pending = 0;
  let endTimer = 0;
  let over = 0;
  let ticking = 0;
  let net: { game: NetGame<RebateSave, RebateInput, RebateEvent>; party: Party<TableOptions, PowerId>; sent: number; sleep: () => void } | null = null;
  const standIns = new Map<number, RebateBot>();

  // ---------- escolha ----------
  const where = choices({ label: 'Onde', store: 'rebate.onde', initial: ['aqui'], options: [{ id: 'aqui', name: 'Neste celular' }, { id: 'varios', name: 'Vários celulares' }] });
  const kind = choices({ label: 'Modo', store: 'rebate.modo', initial: ['chao'], compact: true, options: [{ id: 'chao', name: 'Não deixa cair', text: RULE.chao }, { id: 'queimada', name: 'Queimada', text: RULE.queimada }] });
  kind.node.classList.add('two');
  const rival = choices({ label: 'Contra quem', store: 'rebate.rival', initial: ['normal'], options: [{ id: 'facil', name: 'Fácil' }, { id: 'normal', name: 'Normal' }, { id: 'dificil', name: 'Difícil' }, { id: 'dois', name: '2 pessoas' }] });
  const size = choices({ label: 'Jogadores', store: 'rebate.mesa', initial: ['2'], options: [{ id: '2', name: '2' }, { id: '3', name: '3' }, { id: '4', name: '4' }] });
  const withPowers = choices({ label: 'Poderes', store: 'rebate.poderes', initial: ['sim'], options: [{ id: 'sim', name: 'Com poderes' }, { id: 'nao', name: 'Sem poderes' }] });
  const list = POWER_IDS.map((id) => ({ id, name: POWERS[id].name, text: POWERS[id].text, icon: ART[id] }));
  const picks = (['fantasma', 'parabolica'] as PowerId[]).map((first, p) => choices({ label: p ? 'Poder de quem fica do outro lado' : 'Seu poder', store: `rebate.poder${p}`, initial: [first], options: list, compact: true }));
  const help = el('ul', { class: 'howto' },
    el('li', {}, el('b', {}, 'Polegar esquerdo: '), 'arraste para andar, deslize para cima para pular e para baixo para o peixinho.'),
    el('li', {}, el('b', {}, 'Polegar direito: '), 'arraste para mirar e solte para bater. Um toque rápido bate com mira automática.'),
    el('li', {}, el('b', {}, 'Na hora certa: '), 'solte quando o anel fechar na bola. Dourado é perfeito e sai mais rápido.'),
    el('li', {}, el('b', {}, 'Cortada: '), 'só no alto do pulo dá para bater para baixo.'));
  const editor = new SeatEditor(R.width, R.own, R.gap, () => lobby.refresh(), 'o chão');
  const mine = el('div', {});
  const hostNode = el('div', { class: 'host-options' });
  const lobby = new Lobby<TableOptions, PowerId>({
    game: 'rebate', max: 4, tableNode: editor.node, hostNode, pickNode: mine,
    onSync: (party, ids) => editor.sync(party, ids),
    pick: () => picks[0].value()[0],
    options: (n) => (n >= 2 && editor.count === n ? { seats: editor.seats, mode: kind.value()[0] as RebateMode, powers: withPowers.value()[0] === 'sim' } : null),
    why: () => 'Esperando mais um celular entrar…',
    color: (seat) => COLORS[seat],
    onMembers: () => editor.paint(COLORS),
    onStart: (party, s) => startNet(party, s),
    onClosed: () => finish(),
  }, join);
  const play = el('button', { type: 'button', class: 'main-btn', onclick: () => start() }, 'Jogar');
  const setup = el('div', { class: 'panel' }, el('div', {},
    el('div', { class: 'panel-head' }, backButton(exit), el('h2', {}, 'Não Deixa Cair!'), soundButton()),
    where.node, kind.node, rival.node, size.node, lobby.node, withPowers.node, ...picks.map((c) => c.node), help, play));
  const sync = () => {
    const many = where.value()[0] === 'varios';
    const two = rival.value()[0] === 'dois';
    const on = withPowers.value()[0] === 'sim';
    lobby.node.hidden = !many;
    rival.node.hidden = play.hidden = many;
    size.node.hidden = many || two;
    if (many) { hostNode.append(kind.node, withPowers.node); mine.append(picks[0].node); }
    else {
      where.node.after(kind.node);
      help.before(withPowers.node, ...picks.map((c) => c.node));
      if (lobby.party) lobby.leave();
    }
    picks[0].node.hidden = !on && !many;
    picks[1].node.hidden = !on || many || !two;
  };
  for (const c of [where, rival, withPowers]) c.node.addEventListener('click', sync);
  for (const c of [picks[0], kind, withPowers]) c.node.addEventListener('click', () => lobby.refresh());
  if (join) where.node.querySelectorAll('button')[1].click();
  sync();
  stage.append(setup);

  // ---------- partida ----------
  const rally = el('div', { class: 'rally' }, el('b', {}, '0'), el('small', {}, 'rebatidas'));
  const signal = new Signal();
  const hud = el('div', { class: 'hud', hidden: true }, backButton(() => finish()), rally, soundButton(), signal.node);
  const waiting = el('div', { class: 'hint', hidden: true });
  stage.append(hud, waiting);

  const fit = () => {
    const [w, h] = [stage.clientWidth, stage.clientHeight];
    if (!w || !h) return;
    const low = !!net && !!world?.shape.open(me).top;
    hud.classList.toggle('low', low);
    hud.classList.toggle('mid', facing);
    const wide = w > h;
    // Espaço dos polegares embaixo; na tela dividida, um pouco em cada ponta.
    let bottom = world ? (facing ? 104 : wide ? 96 : clamp(h * (net ? 0.2 : 0.24), 150, 230)) : 20;
    if (world && !facing && !wide && !net) {
      const b = world.shape.bounds;
      const need = ((b.y1 - b.y0 + 34) * (w - 8)) / (b.x1 - b.x0);
      bottom = Math.max(bottom, Math.min(h * 0.42, h - 70 - need));
    }
    stage.style.setProperty('--h', `${Math.round(bottom)}px`);
    arena.resize(w, h, world ? (facing ? 104 : low ? 0 : 66) : 20, bottom + (net ? 34 : 0) + (low ? 56 : 0));
  };
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

  function start() {
    SOUND.click();
    const level = rival.value()[0];
    const people = level === 'dois';
    const count = people ? 2 : Number(size.value()[0]);
    const seed = Math.floor(Math.random() * 1e9);
    const t = solo(count, people);
    facing = people;
    mode = kind.value()[0] as RebateMode;
    me = 0;
    humans = Array.from({ length: count }, (_, p) => p === 0 || people);
    const powers = humans.map((h, p) => (h ? picks[p].value()[0] : POWER_IDS[Math.floor(Math.random() * POWER_IDS.length)]));
    world = new RebateWorld(powers, seed, mode, t.seats, t.height, livesFor(count), withPowers.value()[0] === 'sim');
    bots = humans.map((h, p) => (h ? null : new RebateBot(p, level as Level, seed + p)));
    enter();
  }

  function startNet(party: Party<TableOptions, PowerId>, s: Start<TableOptions, PowerId>) {
    net?.sleep();
    facing = false;
    mode = s.options.mode === 'queimada' ? 'queimada' : 'chao';
    me = s.seats.indexOf(party.me);
    const powers = s.seats.map((_, i) => (POWER_IDS.includes(s.picks[i]) ? s.picks[i] : 'fantasma'));
    world = new RebateWorld(powers, s.seed, mode, s.options.seats.slice(0, s.seats.length), R.own, livesFor(s.seats.length), s.options.powers !== false);
    net = { game: new NetGame(rebateRules(world), [...s.seats], party.me, party.hostId), party, sent: 0, sleep: keepAwake() };
    standIns.clear();
    humans = s.seats.map((_, p) => p === me);
    bots = humans.map(() => null);
    enter();
  }

  function enter() {
    const w = world!;
    arena.setup(w, net ? me : null);
    fingers.clear();
    pads.forEach((p) => p.node.remove());
    thumbs = new Map(humans.flatMap((h, p) => (h ? [[p, new Thumbs(facing && p === 1, () => w.autoAim(p))]] : [])));
    pads = [...thumbs.keys()].map((p) => {
      const id = w.powers[p];
      const button = w.withPowers ? el('button', { type: 'button', class: 'super', ariaLabel: `Poder: ${POWERS[id].name}` }, icon(ART[id]), el('small', {}, POWERS[id].name)) : null;
      button?.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); thumbs.get(p)!.power = true; });
      const node = el('div', { class: `pads p${facing ? p : 0}` },
        el('div', { class: 'pad' }, el('b', {}, 'Mover'), el('span', {}, 'para cima, pula')), button,
        el('div', { class: 'pad' }, el('b', {}, 'Mirar'), el('span', {}, 'solte para bater')));
      return { node, button, p };
    });
    stage.append(...pads.map((p) => p.node));
    stage.querySelector('.panel.end')?.remove();
    setup.hidden = true;
    hud.hidden = false;
    freeze = slow = pending = endTimer = over = 0;
    showRally();
    fit();
    pop(mode === 'chao' ? 'Não deixa cair!' : 'Queimada!');
    SOUND.whistle();
  }

  function finish() {
    if (net) { net.sleep(); net = null; lobby.rest(); }
    world = null;
    facing = false;
    waiting.hidden = true;
    signal.show(null);
    pads.forEach((p) => p.node.remove());
    pads = [];
    hud.hidden = true;
    setup.hidden = false;
    stage.classList.remove('lento');
    stage.querySelector('.panel.end')?.remove();
    arena.setup(demo, null);
    fit();
  }

  function showRally() {
    const w = world!;
    rally.firstElementChild!.textContent = String(w.game.rally);
    rally.style.setProperty('--heat', heatColor(w.heat));
    rally.classList.remove('up');
    void rally.offsetWidth;
    if (w.game.rally) rally.classList.add('up');
  }

  function pop(text: string, color = '#fff') {
    stage.querySelectorAll('.pop').forEach((p) => p.remove());
    const p = el('div', { class: 'pop' }, text);
    p.style.color = color;
    setTimeout(() => p.remove(), 1100);
    stage.append(p);
  }
  function grade(text: string, at: { x: number; y: number }, good: boolean) {
    const s = arena.toScreen(at);
    const g = el('div', { class: `grade ${good ? 'perfeito' : ''}` }, text);
    g.style.left = `${clamp(s.x, 60, stage.clientWidth - 60)}px`;
    g.style.top = `${s.y - 10}px`;
    setTimeout(() => g.remove(), 760);
    stage.append(g);
  }

  function showEnd(winner: number) {
    const people = humans.filter(Boolean).length > 1;
    const good = winner === me;
    if (good || people) SOUND.win(); else SOUND.lose();
    stage.append(el('div', { class: 'panel end' }, el('div', {},
      el('h2', {}, people ? `${NAMES[winner]} venceu!` : good ? 'Vitória!' : 'Derrota'),
      el('p', {}, winner < 0 ? 'Suas vidas acabaram.' : good || people ? `Sobrou com ${world!.fighters[winner].lives} ${world!.fighters[winner].lives === 1 ? 'vida' : 'vidas'}.` : `${NAMES[winner]} foi quem sobrou.`),
      el('div', { class: 'row' },
        net && !net.party.isHost ? el('p', {}, 'Esperando quem criou a mesa começar outra.')
          : el('button', { type: 'button', class: 'main-btn', onclick: () => (net ? lobby.begin() : start()) }, 'Jogar de novo'),
        el('button', { type: 'button', class: 'main-btn second', onclick: () => finish() }, net ? 'Voltar para a mesa' : 'Mudar opções')))));
  }

  /** Som e efeito forte só do que se vê neste celular; o resto fica mais discreto. */
  const visible = (p: { x: number; y: number }) => !net || world!.shape.at(p) === me;

  function onEvent(e: RebateEvent) {
    const w = world!;
    const here = !('x' in e) || visible(e);
    if (here || e.type === 'point') arena.onEvent(e);
    if (e.type === 'hit') {
      SOUND.thock(w.heat, e.grade === 'perfeito');
      const own = humans[e.by];
      if (own) {
        vibrate(e.grade === 'perfeito' ? 28 : 12);
        if (e.grade === 'peixinho') pop('Peixinho!', COLORS[e.by]);
        else if (!e.power) grade(e.air && e.grade !== 'fraco' && w.game.rally > 1 ? (e.grade === 'perfeito' ? 'Cortada perfeita!' : 'Cortada!') : { perfeito: 'Perfeito!', bom: 'Bom', fraco: 'Fraco', peixinho: '' }[e.grade], e, e.grade === 'perfeito');
      }
      freeze = e.power ? 0.1 : e.grade === 'perfeito' ? JUICE_STOP + w.heat * 0.03 : 0;
      if (e.power) {
        pop(`${POWERS[e.power].name}!`, COLORS[e.by]);
        ({ fogo: SOUND.cannon, relampago: SOUND.boost, fantasma: SOUND.ghost, gelo: SOUND.ice, clone: SOUND.illusion, portal: SOUND.portal } as Partial<Record<PowerId, () => void>>)[e.power]?.();
        if (e.power === 'parabolica') SOUND.whoosh(1);
      }
      showRally();
    } else if (e.type === 'wall' || e.type === 'floor') { if (here) SOUND.rail(Math.min(1, e.speed / 400)); }
    else if (e.type === 'swing') { if (humans[e.by]) SOUND.swish(); }
    else if (e.type === 'jump') { if (humans[e.by]) SOUND.hop(); }
    else if (e.type === 'dive') { if (humans[e.by]) SOUND.sand(); }
    else if (e.type === 'point') {
      if (e.reason === 'bomba') SOUND.cannon(); else SOUND.spike(1);
      SOUND.whistle(e.last);
      const own = humans[e.on];
      vibrate(own ? [70, 40, 110] : 30);
      freeze = 0.12;
      slow = 0.5;
      pop(e.reason === 'bomba' ? 'Explodiu!' : e.reason === 'corpo' ? (own && !facing ? 'Levou bolada!' : 'Bolada!') : own && !facing ? 'Caiu!' : 'Ponto!', COLORS[e.on]);
      showRally();
      if (!net && !facing && e.on === 0 && e.last && w.alive.length > 1) over = 1.6;
    } else if (e.type === 'out') SOUND.out();
    else if (e.type === 'ability') {
      if (e.power === 'lento') SOUND.stop(); else if (e.power === 'escudo') SOUND.shield(); else SOUND.ability();
      pop(`${POWERS[e.power].name}!`, COLORS[e.by]);
    } else if (e.type === 'ready') { if (humans[e.by]) { SOUND.ready(); vibrate(20); } }
    else if (e.type === 'shield') { SOUND.block(); pop('Escudo!', COLORS[e.by]); }
    else if (e.type === 'portal') { if (here) SOUND.portal(); }
    else if (e.type === 'ice') SOUND.ice();
    else if (e.type === 'end') endTimer = 1.5;
  }
  const JUICE_STOP = 0.05;

  // ---------- dedos ----------
  arena.node.addEventListener('pointerdown', (e) => {
    if (!world) return;
    e.preventDefault();
    const [w, h] = [stage.clientWidth, stage.clientHeight];
    const p = facing && e.clientY - stage.getBoundingClientRect().top < h / 2 ? 1 : me;
    const t = thumbs.get(p);
    if (!t) return;
    arena.node.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, t);
    const left = (e.clientX < w / 2) !== t.flip;
    t.down(e.pointerId, e.clientX, e.clientY, left ? 'left' : 'right', world.fighters[p].x);
    if (world.game.lost + world.game.rally > 2) pads.forEach((x) => x.node.classList.add('quiet'));
  });
  arena.node.addEventListener('pointermove', (e) => fingers.get(e.pointerId)?.move(e.pointerId, e.clientX, e.clientY));
  for (const type of ['pointerup', 'pointercancel'] as const) arena.node.addEventListener(type, (e) => {
    fingers.get(e.pointerId)?.up(e.pointerId, type === 'pointercancel');
    fingers.delete(e.pointerId);
  });
  const keys = new AbortController();
  addEventListener('keydown', (e) => {
    const t = thumbs.get(me);
    if (!world || !t) return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    t.keys.add(e.code);
    if (!e.repeat) t.key(e.code);
  }, { signal: keys.signal });
  addEventListener('keyup', (e) => thumbs.get(me)?.keys.delete(e.code), { signal: keys.signal });

  // ---------- quadro ----------
  const demoTable = solo(2);
  const demo = new RebateWorld(['fantasma', 'fogo'], 7, 'queimada', demoTable.seats, demoTable.height, 99);
  const demoBots = [new RebateBot(0, 'normal', 1), new RebateBot(1, 'normal', 2)];
  arena.setup(demo, null);

  function stepNet(dt: number) {
    const n = net!;
    const w = world!;
    const { game, party } = n;
    party.receive((from, m) => game.receive(from, m));
    pending += dt * game.rate;
    while (pending >= 1 / 60) {
      pending -= 1 / 60;
      const inputs: Record<number, RebateInput> = { [me]: thumbs.get(me)!.read(w.fighters[me].x) };
      for (const [p, bot] of standIns) inputs[p] = bot.think(w);
      game.advance(inputs).forEach(onEvent);
      if (!world) return;
    }
    game.ease(dt);
    if (performance.now() - n.sent > 30) { n.sent = performance.now(); party.send(game.message()); }
    const quiet = game.owner.findIndex((o) => o !== party.me && party.silence(o) > 5);
    if (party.isHost && quiet >= 0 && w.game.winner < 0) {
      game.takeOver(quiet);
      standIns.set(quiet, new RebateBot(quiet, 'normal', quiet + 1));
      pop('Celular saiu', COLORS[quiet]);
    }
    if (game.lost) {
      lobby.leave('Este celular ficou sem sinal e saiu da partida.');
      return finish();
    }
    const text = game.waiting !== null && w.game.winner < 0 ? 'Esperando o outro celular…' : '';
    signal.show(game.latency);
    waiting.hidden = !text;
    waiting.textContent = text;
  }

  const stopLoop = loop((dt) => {
    thumbs.forEach((t) => t.tick(dt));
    if (net && world) { stepNet(dt); freeze = slow = 0; }
    else if (freeze > 0) freeze -= dt;
    else {
      slow = Math.max(0, slow - dt);
      pending += dt * (slow > 0 ? 0.4 : 1);
      while (pending >= 1 / 60) {
        pending -= 1 / 60;
        const w = world ?? demo;
        const events = w.step(w.fighters.map((f, p) => (world ? thumbs.get(p)?.read(f.x) ?? bots[p]!.think(w) : demoBots[p].think(w))));
        if (!world) events.forEach((e) => arena.onEvent(e));
        else events.forEach(onEvent);
      }
    }
    if (world) {
      for (const { button, p } of pads) {
        const f = world.fighters[p];
        button?.style.setProperty('--k', String(f.lives > 0 ? f.energy : 0));
        button?.classList.toggle('ready', f.energy >= 1 && !f.armed);
        button?.classList.toggle('on', !!f.armed || f.magnet > 0 || !!f.shield);
      }
      stage.classList.toggle('lento', world.game.slow > 0);
      const fuse = world.real?.fuse ?? -1;
      if (fuse > 0 && Math.ceil(fuse * 3) !== ticking) { ticking = Math.ceil(fuse * 3); SOUND.tick(fuse); }
      beat(world.game.winner < 0 && over <= 0 ? Math.min(1, world.heat * 1.4) : null);
      // Sozinho e eliminado: não faz sentido assistir aos computadores até o fim.
      if (over > 0 && world.game.winner < 0 && (over -= dt) <= 0) { world.game.winner = world.alive[0]; showEnd(-1); }
      if (endTimer > 0 && (endTimer -= dt) <= 0) showEnd(world.game.winner);
    } else beat(null);
    arena.render(freeze > 0 ? 0 : dt, world ? humans : [], net?.game.drift ?? null);
  });
  const resizing = new ResizeObserver(fit);
  resizing.observe(stage);
  if (import.meta.env.DEV) Object.assign(window, { rebate: () => world, rede: () => net?.game });

  return () => {
    net?.sleep();
    lobby.dispose();
    stopLoop();
    beat(null);
    resizing.disconnect();
    keys.abort();
    arena.dispose();
    stage.remove();
  };
};
