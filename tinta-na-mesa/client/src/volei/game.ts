import './volei.css';
import { VOLEI, VOLLEY_IDLE, VolleyBot, VolleyWorld, type Format, type TouchKind, type VolleyEvent, type VolleyInput, type VolleyLevel } from '../../../shared/volei';
import { load, save, SOUND, vibrate } from '../ui/audio';
import { backButton, choices, el, loop, soundButton, type Mount } from '../ui/kit';
import { LOOKS } from './athlete';
import { VolleyScene } from './scene';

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

const HINTS: Record<TouchKind, string> = {
  saque: 'Segure para lançar, arraste para mirar e solte quando o anel fechar',
  manchete: 'Toque quando o anel fechar na bola',
  levantamento: 'Toque no anel de novo. Deslize para o lado e escolha onde levantar',
  ataque: 'Segure para saltar, arraste para mirar e solte no anel',
};
const LEARN = 3;

export const mount: Mount = (root, exit) => {
  const stage = el('div', { class: 'stage volei-stage' });
  root.append(stage);
  const scene = new VolleyScene();
  stage.append(scene.canvas);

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
  const setup = el('div', { class: 'panel' }, el('div', {},
    el('div', { class: 'panel-head' }, backButton(exit), el('h2', {}, 'Vôlei'), soundButton()),
    format.node, rival.node, who.node,
    el('ul', { class: 'howto' },
      el('li', {}, el('b', {}, 'Receber e levantar: '), 'toque quando o anel fechar na bola.'),
      el('li', {}, el('b', {}, 'Atacar: '), 'segure para saltar, arraste para mirar, solte no anel. Para baixo é largada.'),
      el('li', {}, el('b', {}, 'Correr: '), 'arraste. Um deslize rápido até a bola é mergulho.'),
      el('li', {}, el('b', {}, 'Bloquear: '), 'chegue perto da rede e toque na hora do ataque.'),
      el('li', {}, el('b', {}, 'Ataque forte: '), 'acerte os três toques perfeitos.')),
    el('button', { type: 'button', class: 'main-btn', onclick: () => start() }, 'Jogar')));
  stage.append(setup);

  // ---------- partida ----------
  const score = el('div', { class: 'volley-score', ariaLabel: 'Placar' });
  const hud = el('div', { class: 'hud', hidden: true }, backButton(() => finish()), score, soundButton());
  const chain = el('div', { class: 'chain', hidden: true }, el('i'), el('i'), el('i'));
  const hint = el('div', { class: 'hint', hidden: true });
  stage.append(hud, chain, hint);

  const demoWorld = () => {
    const w = new VolleyWorld(2, [], 'normal', Math.floor(Math.random() * 1e6));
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
    world = new VolleyWorld(f, Array.from({ length: count }, (_, i) => people.includes(i)), skill, seed);
    bots = world.players.map((p) => (people.includes(p.id) ? null : new VolleyBot(p.id, skill, seed + p.id * 7, world!)));
    const first = Number(who.value()[0]);
    const rest = [0, 1, 2, 3].filter((i) => i !== first);
    // O rival do 1 contra 1 fica com a cor mais diferente da sua.
    looks = f === 1 ? [first, first === 1 ? 0 : 1] : [first, ...rest];
    scene.setup(world, looks, two ? 'mesa' : 'atras');
    stage.querySelector('.panel.end')?.remove();
    setup.hidden = true;
    hud.hidden = false;
    freeze = slow = pending = endTimer = 0;
    fingers.clear();
    pads[0] = new Pad();
    pads[1] = new Pad();
    showScore();
    SOUND.whistle();
    pop(people.includes(world.server) ? 'Seu saque' : 'Valendo!');
  }

  function finish() {
    world = null;
    demo = demoWorld();
    scene.setup(demo.w, [0, 1, 2, 3], 'atras');
    hud.hidden = chain.hidden = hint.hidden = true;
    setup.hidden = false;
    stage.querySelector('.panel.end')?.remove();
  }

  const colorOf = (side: number) => LOOKS[looks[side * world!.format]].jersey;
  function showScore() {
    score.replaceChildren(...[0, 1].map((s) => {
      const b = el('b', { class: world!.side === s ? 'serving' : '' }, String(world!.score[s]));
      b.style.setProperty('--c', colorOf(s));
      return b;
    }));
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
    const won = people.length > 1 ? `${LOOKS[looks[winner * w.format]].name} venceu` : winner === 0 ? 'Vitória!' : 'Derrota';
    if (winner === 0 || people.length > 1) SOUND.win(); else SOUND.lose();
    const s = w.players[0].stats;
    stage.append(el('div', { class: 'panel end' }, el('div', {},
      el('h2', {}, won),
      el('p', {}, `Placar final: ${w.score[0]} a ${w.score[1]}.`),
      el('dl', { class: 'stats' }, ...([['Pontos', s.points], ['Toques perfeitos', s.perfects], ['Defesas', s.digs], ['Bloqueios', s.blocks]] as const)
        .map(([name, n]) => el('div', {}, el('dt', {}, name), el('dd', {}, String(n))))),
      el('div', { class: 'row' },
        el('button', { type: 'button', class: 'main-btn', onclick: () => start() }, 'Jogar de novo'),
        el('button', { type: 'button', class: 'main-btn second', onclick: () => finish() }, 'Trocar opções')))));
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
        if (!human(e.player)) break;
        if (e.grade === 'perfeito') SOUND.perfect(Math.min(3, e.chain));
        vibrate(e.grade === 'perfeito' ? 22 : 10);
        const text = e.grade === 'perfeito' ? 'Perfeito' : e.grade === 'bom' ? 'Bom' : e.off > 0 ? 'Cedo' : 'Tarde';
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
        scene.shake(e.power ? 0.3 : e.grade === 'perfeito' ? 0.13 : 0.05);
        scene.punch(e.power ? 1 : 0.35);
        if (e.power) { SOUND.cannon(); slow = 0.28; pop('Ataque forte!', '#ffb02e'); }
        if (human(e.player)) vibrate(e.power ? [30, 30, 70] : 28);
        break;
      case 'jump': {
        const p = w.players[e.player];
        scene.puff(p.x, p.y, 10, 0.8);
        break;
      }
      case 'dive': {
        const p = w.players[e.player];
        scene.puff(p.x + p.diveX, p.y + p.diveY, 24, 1.3);
        SOUND.sand();
        break;
      }
      case 'toss': SOUND.click(); break;
      case 'block':
        SOUND.block();
        scene.shake(0.2);
        freeze = 0.07;
        pop(e.clean ? 'Bloqueio!' : 'Resvalou', colorOf(w.players[e.player].side));
        if (human(e.player)) vibrate(45);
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
        const mine = people.length === 1 && e.side === 0;
        if (mine) vibrate([40, 40, 40]);
        slow = 0.45;
        const words = { chao: 'Ponto!', fora: 'Fora!', rede: 'Na rede!', bloqueio: 'Ponto de bloqueio!', 'ponto-de-saque': 'Ponto de saque!' };
        pop(words[e.reason], colorOf(e.side));
        showScore();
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
  const { canvas } = scene;
  canvas.addEventListener('pointerdown', (e) => {
    if (!world) return;
    e.preventDefault();
    const box = canvas.getBoundingClientRect();
    const pad = pads[people.length > 1 && e.clientY - box.top < box.height / 2 ? 1 : 0];
    fingers.set(e.pointerId, pad);
    canvas.setPointerCapture(e.pointerId);
    pad.press(e);
  });
  canvas.addEventListener('pointermove', (e) => fingers.get(e.pointerId)?.move(e));
  for (const t of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(t, (e) => {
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
    const kind: TouchKind | null = w.phase === 'saque' ? (human(w.server) ? 'saque' : null)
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
  const stopLoop = loop((dt, raw) => {
    const w = world ?? demo.w;
    if (freeze > 0) freeze -= dt;
    else {
      slow = Math.max(0, slow - dt);
      pending += dt * (slow > 0 ? 0.4 : 1);
    }
    while (pending >= step) {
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
    scene.render(world ?? demo.w, pending / step, freeze > 0 ? 0 : dt, 0, world ? people : []);
    if (world && endTimer > 0 && (endTimer -= dt) <= 0) showEnd(world.winner!);
  });
  const resizing = new ResizeObserver(() => scene.resize(stage.clientWidth, stage.clientHeight));
  resizing.observe(stage);
  if (import.meta.env.DEV) Object.assign(window, { volei: () => world });

  return () => {
    stopLoop();
    resizing.disconnect();
    off.abort();
    scene.dispose();
    stage.remove();
  };
};
