import './volei.css';
import { VOLEI, VOLLEY_IDLE, VolleyBot, VolleyWorld, type Format, type TouchKind, type VolleyEvent, type VolleyInput, type VolleyLevel, type VolleySave } from '../../../shared/volei';
import { NetGame } from '../../../shared/rede';
import { volleyRules } from '../../../shared/volei-rede';
import { Lobby } from '../net/lobby';
import { keepAwake, type Party, type Start } from '../net/party';
import { Signal } from '../net/sinal';
import { load, save, SOUND, vibrate } from '../ui/audio';
import { backButton, choices, el, loop, soundButton, type Mount } from '../ui/kit';
import { RATINGS } from '../../../shared/atletas';
import { LOOKS } from './athlete';
import { JUICE } from './cartoon/config';
import { VolleyScene, type Art } from './scene';

/** Dedos de um jogador: o primeiro arrasta e bate, o segundo só bate. */
class Pad {
  private id: number | null = null;
  private x = 0;
  private y = 0;
  private dx = 0;
  private dy = 0;
  private downs = false;
  private ups = false;
  private taps = false;
  readonly keys = new Set<string>();

  press(e: PointerEvent) {
    if (this.id !== null) { this.taps = true; return; }
    [this.id, this.x, this.y, this.dx, this.dy] = [e.pointerId, e.clientX, e.clientY, 0, 0];
    this.downs = true;
  }

  move(e: PointerEvent) {
    if (e.pointerId !== this.id) return;
    const reach = 62;
    this.dx = (e.clientX - this.x) / reach;
    this.dy = (e.clientY - this.y) / reach;
    const d = Math.hypot(this.dx, this.dy);
    if (d <= 1.15) return;
    // O centro anda atrás do dedo: mudar de direção responde na hora.
    this.x += this.dx * reach * (1 - 1.15 / d);
    this.y += this.dy * reach * (1 - 1.15 / d);
    this.dx *= 1.15 / d;
    this.dy *= 1.15 / d;
  }

  release(e: PointerEvent) {
    if (e.pointerId !== this.id) return;
    this.id = null;
    this.ups = true;
  }

  key(down: boolean) {
    if (down) this.downs = true; else this.ups = true;
  }

  read(): VolleyInput {
    const k = (a: string, b: string) => Number(this.keys.has(b)) - Number(this.keys.has(a));
    const kx = k('ArrowLeft', 'ArrowRight');
    const ky = k('ArrowUp', 'ArrowDown');
    const typed = kx || ky;
    const input = {
      held: this.id !== null || !!typed || this.keys.has('Space'),
      down: this.downs, up: this.ups, tap: this.taps,
      dx: typed ? kx : this.dx, dy: typed ? ky : this.dy,
    };
    this.downs = this.ups = this.taps = false;
    return input;
  }
}

const HINTS: Record<TouchKind | 'bloqueio', string> = {
  bloqueio: 'Segure para carregar o bloqueio e solte quando o anel fechar',
  saque: 'Segure para lançar, arraste para mirar e solte quando o anel fechar',
  manchete: 'Toque quando o anel fechar na bola',
  levantamento: 'Toque no anel de novo. Deslize para o lado e escolha onde levantar',
  ataque: 'Segure já para carregar, arraste para mirar e solte no anel',
};
const LEARN = 3;

type Teams = 'contra' | 'juntos';
interface CourtOptions { format: Format; teams: Teams; level: VolleyLevel }
/** Lugar na quadra de cada aparelho, na ordem em que entraram. Metade dos lugares é de cada lado. */
const placesFor = (format: Format, teams: Teams, count: number) =>
  (format === 1 ? [0, 1] : teams === 'juntos' && count <= 2 ? [0, 1] : [0, 2, 1, 3]).slice(0, count);

export const mount: Mount = (root, exit, join = null) => {
  const stage = el('div', { class: 'stage volei-stage' });
  root.append(stage);
  const art = choices({ label: 'Visual', store: 'volei.visual', initial: ['cartoon'], options: [{ id: 'cartoon', name: 'Cartoon' }, { id: 'real', name: 'Realista' }] });
  const table = el('div', { class: 'table' });
  stage.append(table);
  const dress = () => {
    const kind = art.value()[0] as Art;
    const made = new VolleyScene(kind);
    table.replaceChildren(made.canvas);
    stage.classList.toggle('cartoon', kind === 'cartoon');
    return made;
  };
  let scene = dress();

  let world: VolleyWorld | null = null;
  let bots: (VolleyBot | null)[] = [];
  let looks: number[] = [];
  let people: number[] = [0];
  const pads = [new Pad(), new Pad()];
  const fingers = new Map<number, Pad>();
  let freeze = 0;
  let slow = 0;
  let pending = 0;
  let endTimer = 0;
  /** Lugar de quem joga neste aparelho. */
  let me = 0;
  /** Partida entre aparelhos: cada um vê a quadra do próprio lado. */
  let net: { game: NetGame<VolleySave, VolleyInput, VolleyEvent>; party: Party<CourtOptions, number>; sent: number; sleep: () => void } | null = null;
  const learned: Record<string, number> = JSON.parse(load('volei.aprendido') ?? '{}');

  // ---------- escolha ----------
  const format = choices({ label: 'Formato', store: 'volei.formato', initial: ['1'], options: [{ id: '1', name: '1 contra 1' }, { id: '2', name: '2 contra 2' }] });
  const rival = choices({
    label: 'Contra quem', store: 'volei.rival', initial: ['facil'],
    options: [{ id: 'facil', name: 'Fácil' }, { id: 'normal', name: 'Normal' }, { id: 'dificil', name: 'Difícil' }, { id: 'dois', name: '2 pessoas' }],
  });
  const who = choices({ label: 'Seu atleta', store: 'volei.atleta', initial: ['0'], options: LOOKS.map((l, i) => ({ id: String(i), name: l.name })) });
  who.node.classList.add('team');
  who.node.querySelectorAll<HTMLElement>('.opt').forEach((b, i) => b.style.setProperty('--c', LOOKS[i].jersey));
  const skills = el('div', { class: 'skills' });
  who.node.append(skills);
  const syncSkills = () => {
    const id = Number(who.value()[0]);
    const { text, bars } = RATINGS[id];
    skills.style.setProperty('--c', LOOKS[id].jersey);
    skills.replaceChildren(el('p', {}, el('b', {}, `${LOOKS[id].role}. `), text), el('dl', {}, ...bars.map(([name, n]) => el('div', {},
      el('dt', {}, name), el('dd', { ariaLabel: `${n} de 5` }, ...Array.from({ length: 5 }, (_, i) => el('i', { class: i < n ? 'on' : '' })))))));
  };
  who.node.addEventListener('click', syncSkills);
  syncSkills();
  const where = choices({ label: 'Onde', store: 'volei.onde', initial: ['aqui'], options: [{ id: 'aqui', name: 'Neste celular' }, { id: 'varios', name: 'Vários celulares' }] });
  const teams = choices({ label: 'Times', store: 'volei.times', initial: ['contra'], options: [{ id: 'contra', name: 'Um contra o outro' }, { id: 'juntos', name: 'Juntos contra o computador' }] });
  const helpers = choices({ label: 'Nível', store: 'volei.nivel', initial: ['facil'], options: [{ id: 'facil', name: 'Fácil' }, { id: 'normal', name: 'Normal' }, { id: 'dificil', name: 'Difícil' }] });
  const mine = el('div', {});
  const formatSlot = el('div', {});
  const hostNode = el('div', { class: 'host-options' }, formatSlot, teams.node, helpers.node);
  const courtOptions = (n: number): CourtOptions => ({ format: n > 2 ? 2 : (Number(format.value()[0]) as Format), teams: teams.value()[0] as Teams, level: helpers.value()[0] as VolleyLevel });
  const lobby = new Lobby<CourtOptions, number>({
    game: 'volei', max: 4, hostNode, pickNode: mine,
    pick: () => Number(who.value()[0]),
    options: (n) => (n >= 2 ? courtOptions(n) : null),
    why: () => 'Esperando mais um celular entrar…',
    color: (seat) => ['#ffffff', '#ffd23c', '#7fd6ff', '#9be86b'][seat],
    onMembers: () => syncHost(),
    onStart: (party, s) => startNet(party, s),
    onClosed: () => finish(),
  }, join);
  const syncHost = () => {
    const n = lobby.party?.members().length ?? 1;
    formatSlot.hidden = n > 2;
    teams.node.hidden = n > 2 || format.value()[0] !== '2';
  };
  hostNode.addEventListener('click', () => { syncHost(); lobby.refresh(); });
  mine.addEventListener('click', () => lobby.refresh());
  const howto = el('ul', { class: 'howto' },
    el('li', {}, el('b', {}, 'Receber e levantar: '), 'toque quando o anel fechar na bola.'),
    el('li', {}, el('b', {}, 'Atacar: '), 'segure cedo para carregar, arraste para mirar, solte no anel. Para baixo é largada.'),
    el('li', {}, el('b', {}, 'Correr: '), 'arraste. Um deslize rápido até a bola é mergulho.'),
    el('li', {}, el('b', {}, 'Bloquear: '), 'arraste até a rede e segure para carregar. Solte quando o anel fechar. Na frente da bola, na hora certa e carregado, vira paredão.'),
    el('li', {}, el('b', {}, 'Ataque forte: '), 'três toques perfeitos seguidos. A bola fica dourada no toque perfeito e roxa no ataque forte.'));
  const play = el('button', { type: 'button', class: 'main-btn', onclick: () => start() }, 'Jogar');
  const setup = el('div', { class: 'panel' }, el('div', {},
    el('div', { class: 'panel-head' }, backButton(exit), el('h2', {}, 'Vôlei'), soundButton()),
    where.node, format.node, rival.node, lobby.node, who.node, art.node, howto, play));
  const syncWhere = () => {
    const many = where.value()[0] === 'varios';
    lobby.node.hidden = !many;
    rival.node.hidden = play.hidden = many;
    if (many) {
      formatSlot.append(format.node);
      mine.append(who.node);
    } else {
      rival.node.before(format.node);
      art.node.before(who.node);
      if (lobby.party) lobby.leave();
    }
    syncHost();
  };
  art.node.addEventListener('click', () => {
    if (art.value()[0] === scene.art) return;
    scene.dispose();
    scene = dress();
    scene.resize(stage.clientWidth, stage.clientHeight);
    scene.setup(demo.w, [0, 1, 2, 3], 'atras');
  });
  where.node.addEventListener('click', syncWhere);
  if (join) where.node.querySelectorAll('button')[1].click();
  syncWhere();
  stage.append(setup);

  // ---------- partida ----------
  const score = el('div', { class: 'volley-score', ariaLabel: 'Placar' });
  const signal = new Signal();
  const hud = el('div', { class: 'hud', hidden: true }, backButton(() => finish()), score, soundButton(), signal.node);
  const chain = el('div', { class: 'chain', hidden: true }, el('i'), el('i'), el('i'));
  const hint = el('div', { class: 'hint', hidden: true });
  const waiting = el('div', { class: 'hint wait', hidden: true });
  stage.append(hud, chain, hint, waiting);

  const demoWorld = () => {
    const w = new VolleyWorld(2, [], 'normal', Math.floor(Math.random() * 1e6), [0, 1, 2, 3]);
    return { w, b: w.players.map((p) => new VolleyBot(p.id, 'normal', p.id + 3, w)) };
  };
  let demo = demoWorld();
  scene.setup(demo.w, [0, 1, 2, 3], 'atras');

  function start() {
    SOUND.click();
    const f = Number(format.value()[0]) as Format;
    const level = rival.value()[0];
    const two = level === 'dois';
    const skill: VolleyLevel = two ? 'normal' : (level as VolleyLevel);
    people = two ? [0, f] : [0];
    const count = f * 2;
    const seed = Math.floor(Math.random() * 1e9);
    const first = Number(who.value()[0]);
    const rest = [0, 1, 2, 3].filter((i) => i !== first);
    // No 1 contra 1, o rival muda a cada partida.
    looks = f === 1 ? [first, rest[seed % 3]] : [first, ...rest];
    world = new VolleyWorld(f, Array.from({ length: count }, (_, i) => people.includes(i)), skill, seed, looks);
    bots = world.players.map((p) => (people.includes(p.id) ? null : new VolleyBot(p.id, skill, seed + p.id * 7, world!)));
    me = 0;
    scene.setup(world, looks, two ? 'mesa' : 'atras');
    enter();
  }

  /** Partida entre aparelhos: `s` é igual em todos. */
  function startNet(party: Party<CourtOptions, number>, s: Start<CourtOptions, number>) {
    net?.sleep();
    const f: Format = s.options.format === 2 ? 2 : 1;
    const level = (['facil', 'normal', 'dificil'] as const).find((l) => l === s.options.level) ?? 'normal';
    const places = placesFor(f, s.options.teams, s.seats.length);
    const owner = Array.from({ length: f * 2 }, (_, slot) => s.seats[places.indexOf(slot)] ?? party.hostId);
    me = places[s.seats.indexOf(party.me)];
    people = [me];
    // Cada um com o atleta que escolheu; repetido fica com o próximo livre.
    looks = [];
    const free = [0, 1, 2, 3];
    const take = (wanted: number) => free.splice(Math.max(0, free.indexOf(wanted)), 1)[0];
    places.forEach((slot, i) => { looks[slot] = take(Number(s.picks[i])); });
    owner.forEach((_, slot) => { looks[slot] ??= take(-1); });
    world = new VolleyWorld(f, owner.map((_, slot) => places.includes(slot)), level, s.seed, looks);
    world.relief = true;
    // O computador completa os times no aparelho de quem criou a mesa.
    bots = owner.map((_, slot) => (party.isHost && !places.includes(slot) ? new VolleyBot(slot, level, s.seed + slot * 7, world!) : null));
    net = { game: new NetGame(volleyRules(world), owner, party.me, party.hostId), party, sent: 0, sleep: keepAwake() };
    scene.setup(world, looks, 'atras', me);
    enter();
  }

  function enter() {
    const w = world!;
    stage.querySelector('.panel.end')?.remove();
    setup.hidden = true;
    hud.hidden = false;
    freeze = slow = pending = endTimer = 0;
    fingers.clear();
    pads[0] = new Pad();
    pads[1] = new Pad();
    showScore();
    SOUND.whistle();
    pop(people.includes(w.server) ? 'Seu saque' : 'Valendo!');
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
    demo = demoWorld();
    scene.setup(demo.w, [0, 1, 2, 3], 'atras');
    hud.hidden = chain.hidden = hint.hidden = true;
    setup.hidden = false;
    stage.querySelector('.panel.end')?.remove();
  }

  const colorOf = (side: number) => LOOKS[looks[side * world!.format]].jersey;
  function showScore(scored = -1) {
    // O próprio time fica sempre à esquerda.
    const own = world!.players[me].side;
    score.replaceChildren(...[own, 1 - own].map((s) => {
      const b = el('b', { class: `${world!.side === s ? 'serving' : ''}${s === scored ? ' up' : ''}` }, String(world!.score[s]));
      b.style.setProperty('--c', colorOf(s));
      return b;
    }));
  }

  const cartoon = () => scene.art === 'cartoon';
  /** Linhas de velocidade em volta da tela no ataque forte. */
  function rush() {
    const r = el('div', { class: 'rush' });
    setTimeout(() => r.remove(), 420);
    table.after(r);
  }

  function pop(text: string, color = '#fff') {
    stage.querySelectorAll('.pop').forEach((p) => p.remove());
    const p = el('div', { class: 'pop' }, text);
    p.style.color = color;
    setTimeout(() => p.remove(), 1100);
    stage.append(p);
  }

  /** Nota do toque, ao lado de quem tocou. */
  function float(text: string, kind: string, x: number, y: number, z: number) {
    const at = scene.project(x, y, z);
    const f = el('div', { class: `grade ${kind}` }, text);
    f.style.left = `${Math.max(56, Math.min(stage.clientWidth - 56, at.x))}px`;
    f.style.top = `${Math.max(90, at.y)}px`;
    setTimeout(() => f.remove(), 750);
    stage.append(f);
  }

  function showEnd(winner: number) {
    const w = world!;
    const won = people.length > 1 ? `${LOOKS[looks[winner * w.format]].name} venceu` : winner === w.players[me].side ? 'Vitória!' : 'Derrota';
    if (winner === w.players[me].side || people.length > 1) SOUND.win(); else SOUND.lose();
    const s = w.players[me].stats;
    const own = w.players[me].side;
    stage.append(el('div', { class: 'panel end' }, el('div', {},
      el('h2', {}, won),
      el('p', {}, `Placar final: ${w.score[own]} a ${w.score[1 - own]}.`),
      el('dl', { class: 'stats' }, ...([['Pontos', s.points], ['Toques perfeitos', s.perfects], ['Defesas', s.digs], ['Bloqueios', s.blocks]] as const)
        .map(([name, n]) => el('div', {}, el('dt', {}, name), el('dd', {}, String(n))))),
      el('div', { class: 'row' },
        net && !net.party.isHost ? el('p', {}, 'Esperando quem criou a mesa começar outra.')
          : el('button', { type: 'button', class: 'main-btn', onclick: () => (net ? lobby.begin() : start()) }, 'Jogar de novo'),
        el('button', { type: 'button', class: 'main-btn second', onclick: () => finish() }, net ? 'Voltar para a mesa' : 'Trocar opções')))));
  }

  const human = (id: number) => people.includes(id);
  function onEvent(e: VolleyEvent) {
    const w = world!;
    switch (e.type) {
      case 'touch': {
        const { kind } = e;
        if (kind === 'manchete') SOUND.bump(e.grade === 'perfeito' ? 1 : 0.3);
        else if (kind === 'levantamento') SOUND.set();
        else if (kind === 'saque') SOUND.spike(0.3);
        if (e.grade === 'perfeito') scene.burst(e.x, e.y, e.z, 2);
        scene.impact(e.x, e.y, e.z, e.grade === 'perfeito' ? 2 : 1, e.grade === 'perfeito' ? 0.5 : 0.2);
        if (cartoon() && e.grade === 'perfeito' && kind !== 'ataque') freeze = JUICE.stop.bom;
        if (!human(e.player)) break;
        if (e.grade === 'perfeito') SOUND.perfect(Math.min(3, e.chain));
        vibrate(e.grade === 'perfeito' ? 22 : 10);
        const text = e.grade === 'perfeito' ? (cartoon() && e.chain > 1 ? `x${Math.min(3, e.chain)}` : 'Perfeito') : e.grade === 'bom' ? 'Bom' : e.off > 0 ? 'Cedo' : 'Tarde';
        float(text, e.grade, e.x, e.y, e.z + 0.35);
        if (e.grade !== 'fraco' && (learned[kind] ?? 0) < LEARN) {
          learned[kind] = (learned[kind] ?? 0) + 1;
          save('volei.aprendido', JSON.stringify(learned));
        }
        break;
      }
      case 'spike':
        if (e.tip) { SOUND.set(); if (human(e.player)) pop('Largada'); break; }
        SOUND.spike(e.power ? 1 : e.grade === 'perfeito' ? 0.7 : 0.3);
        freeze = e.power ? 0.13 : e.grade === 'perfeito' ? 0.06 : 0.02;
        if (cartoon()) {
          freeze = e.power ? JUICE.stop.forte : JUICE.stop[e.grade === 'perfeito' ? 'perfeito' : 'bom'];
          scene.impact(w.ball.x, w.ball.y, w.ball.z, e.power ? 3 : e.grade === 'perfeito' ? 2 : 1, e.power ? 1 : e.grade === 'perfeito' ? 0.7 : 0.4);
          if (e.power) rush();
        }
        scene.shake(e.power ? 0.3 : e.grade === 'perfeito' ? 0.13 : 0.05);
        scene.punch(e.power ? 1 : 0.35);
        if (e.power) { SOUND.cannon(); slow = 0.28; scene.burst(w.ball.x, w.ball.y, w.ball.z, 3); pop('Ataque forte!', '#c77bff'); }
        if (human(e.player)) vibrate(e.power ? [30, 30, 70] : 28);
        break;
      case 'jump': {
        const p = w.players[e.player];
        scene.puff(p.x, p.y, 10, 0.8);
        scene.leap(p.x, p.y, 0.7);
        break;
      }
      case 'dive': {
        const p = w.players[e.player];
        scene.puff(p.x + p.diveX, p.y + p.diveY, 24, 1.3);
        SOUND.sand();
        break;
      }
      case 'full':
        if (human(e.player)) { SOUND.ready(); vibrate(14); }
        break;
      case 'toss': SOUND.click(); break;
      case 'block':
        SOUND.block();
        scene.shake(0.2);
        freeze = 0.07;
        scene.impact(e.x, 0, e.z, e.clean ? 2 : 1, e.clean ? 0.75 : 0.35);
        if (e.super) {
          SOUND.cannon();
          slow = 0.35;
          freeze = JUICE.stop.forte;
          scene.shake(0.32);
          scene.punch(1);
          scene.impact(e.x, 0, e.z, 3, 1);
          if (cartoon()) rush();
        }
        pop(e.super ? 'Paredão!' : e.clean ? 'Bloqueio!' : 'Resvalou', e.super ? '#c77bff' : colorOf(w.players[e.player].side));
        if (!human(e.player)) break;
        vibrate(e.super ? [30, 20, 90] : 45);
        // Diz o que faltou no tempo do salto.
        if (!e.super && Math.abs(e.off) >= VOLEI.guard.slack) float(e.off > 0 ? 'Cedo' : 'Tarde', 'fraco', e.x, 0, e.z + 0.5);
        if (e.clean) {
          learned.bloqueio = (learned.bloqueio ?? 0) + 1;
          save('volei.aprendido', JSON.stringify(learned));
        }
        break;
      case 'net': SOUND.net(); break;
      case 'ground':
        SOUND.sand();
        scene.puff(e.x, e.y, 20 + e.speed * 3, 0.7 + e.speed * 0.07);
        if (e.speed > 11) scene.shake(0.12);
        break;
      case 'point': {
        SOUND.whistle();
        SOUND.crowd(Math.min(1, w.rally / 5));
        const mine = people.length === 1 && e.side === w.players[me].side;
        if (mine) vibrate([40, 40, 40]);
        slow = 0.45;
        for (const p of w.players) if (p.side === e.side) scene.confetti(p.x, p.y);
        const words = { chao: 'Ponto!', fora: 'Fora!', rede: 'Na rede!', bloqueio: 'Ponto de bloqueio!', 'ponto-de-saque': 'Ponto de saque!' };
        pop(words[e.reason], colorOf(e.side));
        showScore(e.side);
        break;
      }
      case 'serve':
        showScore();
        if (human(e.player)) pop('Seu saque');
        break;
      case 'end': endTimer = 0.2; break;
      default:
    }
  }

  // ---------- toque, mouse e teclado ----------
  table.addEventListener('pointerdown', (e) => {
    if (!world) return;
    e.preventDefault();
    const box = table.getBoundingClientRect();
    const pad = pads[people.length > 1 && e.clientY - box.top < box.height / 2 ? 1 : 0];
    fingers.set(e.pointerId, pad);
    table.setPointerCapture(e.pointerId);
    pad.press(e);
  });
  table.addEventListener('pointermove', (e) => fingers.get(e.pointerId)?.move(e));
  for (const t of ['pointerup', 'pointercancel'] as const) table.addEventListener(t, (e) => {
    fingers.get(e.pointerId)?.release(e);
    fingers.delete(e.pointerId);
  });
  const off = new AbortController();
  addEventListener('keydown', (e) => {
    if (!world || !(e.code === 'Space' || e.code.startsWith('Arrow'))) return;
    e.preventDefault();
    if (e.repeat) return;
    pads[0].keys.add(e.code);
    if (e.code === 'Space') pads[0].key(true);
  }, { signal: off.signal });
  addEventListener('keyup', (e) => {
    pads[0].keys.delete(e.code);
    if (world && e.code === 'Space') pads[0].key(false);
  }, { signal: off.signal });

  function showHint() {
    const w = world!;
    const guard = human(me) && w.guarding(w.players[me]);
    const kind: TouchKind | 'bloqueio' | null = guard ? 'bloqueio' : w.phase === 'saque' ? (human(w.server) ? 'saque' : null)
      : w.phase === 'jogo' && w.plan && human(w.plan.player) && !w.plan.out ? w.plan.kind : null;
    const out = w.phase === 'jogo' && !!w.plan?.out && human(w.plan.player);
    const show = out || (!!kind && (learned[kind] ?? 0) < LEARN);
    hint.hidden = !show;
    if (show) {
      const text = out ? 'Vai para fora: deixe cair' : HINTS[kind!];
      if (hint.textContent !== text) hint.textContent = text;
    }
    const lit = w.phase === 'jogo' && w.players[people[0]].side === w.side ? w.chain : 0;
    chain.hidden = lit === 0 || people.length > 1;
    [...chain.children].forEach((c, i) => c.classList.toggle('on', i < lit));
  }

  const step = 1 / VOLEI.tickRate;

  /** Rede: comando daqui, mensagens dos outros e lugares de quem saiu. */
  function stepNet(dt: number) {
    const n = net!;
    const w = world!;
    const { game, party } = n;
    party.receive((from, m) => game.receive(from, m));
    pending += dt * game.rate;
    while (pending >= step) {
      pending -= step;
      const i = pads[0].read();
      // Do outro lado da rede, a tela está virada em relação à quadra.
      const turn = w.players[me].side === 0 ? 1 : -1;
      const inputs: Record<number, VolleyInput> = { [me]: { ...i, dx: i.dx * turn, dy: i.dy * turn } };
      bots.forEach((b, slot) => { if (b) inputs[slot] = b.think(w); });
      game.advance(inputs).forEach(onEvent);
      if (!world) return;
    }
    game.ease(dt);
    if (performance.now() - n.sent > 30) {
      n.sent = performance.now();
      party.send(game.message());
    }
    const quiet = game.owner.findIndex((o) => o !== party.me && party.silence(o) > 5);
    if (party.isHost && quiet >= 0 && w.phase !== 'fim') {
      game.takeOver(quiet);
      bots[quiet] = new VolleyBot(quiet, 'normal', quiet + 1, w);
      pop('Celular saiu');
    }
    if (game.lost) {
      lobby.leave('Este celular ficou sem sinal e saiu da partida.');
      return finish();
    }
    signal.show(game.latency);
    waiting.hidden = game.waiting === null || w.phase === 'fim';
    waiting.textContent = 'Esperando o outro celular…';
  }

  /** Desenha com a correção da rede ainda deslizando. */
  function withDrift(w: VolleyWorld, draw: () => void) {
    const moved: { o: { x: number; y: number; z: number; prevX: number; prevY: number; prevZ: number }; v: number[] }[] = [];
    const things = [['bola', w.ball] as const, ...w.players.map((p) => [`p${p.id}`, p] as const)];
    for (const [id, o] of things) {
      const d = net?.game.drift.get(id);
      if (!d) continue;
      moved.push({ o, v: [o.x, o.y, o.z, o.prevX, o.prevY, o.prevZ] });
      o.x += d.x; o.y += d.y; o.z = Math.max(0, o.z + d.z);
      o.prevX += d.x; o.prevY += d.y; o.prevZ = Math.max(0, o.prevZ + d.z);
    }
    draw();
    for (const { o, v } of moved) [o.x, o.y, o.z, o.prevX, o.prevY, o.prevZ] = v;
  }

  const stopLoop = loop((dt, raw) => {
    if (net && world) stepNet(dt);
    const w = world ?? demo.w;
    if (net) freeze = slow = 0;
    else if (freeze > 0) freeze -= dt;
    else {
      slow = Math.max(0, slow - dt);
      pending += dt * (slow > 0 ? 0.4 : 1);
    }
    while (!net && pending >= step) {
      pending -= step;
      if (!world) {
        w.step(demo.b.map((b) => b.think(w)));
        if (w.phase === 'fim') { demo = demoWorld(); scene.setup(demo.w, [0, 1, 2, 3], 'atras'); break; }
        continue;
      }
      const inputs = w.players.map((p) => {
        const i = people.indexOf(p.id);
        return i >= 0 ? pads[i].read() : bots[p.id]?.think(w) ?? VOLLEY_IDLE;
      });
      w.step(inputs).forEach(onEvent);
    }
    if (world) showHint();
    scene.adapt(raw);
    withDrift(world ?? demo.w, () => scene.render(world ?? demo.w, pending / step, freeze > 0 ? 0 : dt, world ? me : 0, world ? people : []));
    if (world && endTimer > 0 && (endTimer -= dt) <= 0) showEnd(world.winner!);
  });
  const resizing = new ResizeObserver(() => scene.resize(stage.clientWidth, stage.clientHeight));
  resizing.observe(stage);
  if (import.meta.env.DEV) Object.assign(window, { volei: () => world, rede: () => net?.game });

  return () => {
    net?.sleep();
    lobby.dispose();
    stopLoop();
    resizing.disconnect();
    off.abort();
    scene.dispose();
    stage.remove();
  };
};
