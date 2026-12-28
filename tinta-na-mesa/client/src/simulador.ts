import './simulador.css';
import { Bot } from '../../shared/bot';
import { CONFIG, type LightPreset, type QualityLevel } from '../../shared/config';
import { buildArena, type Slot } from '../../shared/layout';
import { World, type PlayerInput, type WorldEvent } from '../../shared/world';
import { Keyboard, KEYMAPS } from './input/keyboard';
import { Palette } from './render/palette';
import { QualityGovernor, TECHNIQUES, type Technique, type VisualSettings } from './render/quality';
import { ScreenView } from './render/ScreenView';
import { SOUND, vibrate } from './ui/audio';
import { backButton, choices, el, soundButton, type Mount } from './ui/kit';

const HTML = `
  <header>
    <button id="exit" type="button">Menu</button>
    <h1>Paintball</h1>
    <button id="play" type="button">Jogar nesta tela</button>
    <label>Mesa <select id="layout"></select></label>
    <label>Distância entre telas <input id="gap" type="range" min="0" step="1"><output id="gap-value"></output></label>
    <label>Semente <input id="seed" type="number" min="0" step="1" value="2026"></label>
    <details>
      <summary>Visual</summary>
      <div id="visual">
        <label>Luz <select id="preset"></select></label>
        <label>Qualidade <select id="quality"><option value="auto">Automática</option><option value="alto">Alta</option><option value="medio">Média</option><option value="baixo">Baixa</option></select></label>
        <div id="techniques"></div>
        <button id="effects" type="button">Ver eliminação, volta e gota</button>
      </div>
    </details>
    <label><input id="bot-0" type="checkbox"> Bot magenta</label>
    <label><input id="bot-1" type="checkbox" checked> Bot ciano</label>
    <button id="clear" type="button">Limpar tinta</button>
    <button id="map" type="button">Novo mapa</button>
  </header>
  <main id="table"></main>
  <div id="hud" hidden>
    <p id="hud-score" aria-label="Acertos"></p>
    <button id="menu" type="button">Sair</button>
  </div>
  <p id="tip" hidden>Um dedo anda. O outro atira:<br>toque e ele mira sozinho, ou arraste para mirar.</p>
  <footer>
    <p id="score" aria-label="Acertos"></p>
    <p id="fps"></p>
    <p>Em qualquer ponto da sua tela: arraste para andar, toque para atirar. O segundo dedo atira andando e, arrastado, mira.
      <span class="keys">Teclado: WASD e espaço no magenta, setas e Enter no ciano.</span></p>
  </footer>
`;

/** Paintball: simulador da mesa e modo de jogar numa tela só. */
export const mount: Mount = (root, exit) => {
  root.innerHTML = HTML;
  const { long, short } = CONFIG.screen;

  const LAYOUTS: { name: string; slots: Slot[] }[] = [
    { name: 'Lado a lado, deitados', slots: [{ x: 0, y: 0, orientation: 'paisagem' }, { x: long, y: 0, orientation: 'paisagem' }] },
    { name: 'Lado a lado, em pé', slots: [{ x: 0, y: 0, orientation: 'retrato' }, { x: short, y: 0, orientation: 'retrato' }] },
    { name: 'Um acima do outro', slots: [{ x: 0, y: 0, orientation: 'paisagem' }, { x: 0, y: short, orientation: 'paisagem' }] },
    { name: 'Desencontrados (meia borda)', slots: [{ x: 0, y: 0, orientation: 'retrato' }, { x: short, y: long / 2, orientation: 'retrato' }] },
    { name: 'Um em pé, um deitado', slots: [{ x: 0, y: 0, orientation: 'retrato' }, { x: short, y: 35, orientation: 'paisagem' }] },
    { name: '4 telas em L', slots: [
      { x: 0, y: 0, orientation: 'paisagem' }, { x: 0, y: short, orientation: 'paisagem' },
      { x: 0, y: 2 * short, orientation: 'paisagem' }, { x: long, y: 2 * short, orientation: 'paisagem' },
    ] },
  ];

  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const table = $('table');
  const layoutSelect = $<HTMLSelectElement>('layout');
  const gapInput = $<HTMLInputElement>('gap');
  const seedInput = $<HTMLInputElement>('seed');
  const qualitySelect = $<HTMLSelectElement>('quality');
  const presetSelect = $<HTMLSelectElement>('preset');
  const botBoxes = [$<HTMLInputElement>('bot-0'), $<HTMLInputElement>('bot-1')];

  LAYOUTS.forEach((l, i) => layoutSelect.add(new Option(l.name, String(i))));
  // Em celular em pé, o desenho empilhado é o que aproveita melhor a largura.
  layoutSelect.value = innerHeight > innerWidth ? '2' : '0';
  gapInput.max = String(CONFIG.gap.max);
  gapInput.value = String(CONFIG.gap.default);

  // Cena por endereço, para comparar sempre a mesma: /simulador?mesa=5&semente=2026&luz=noite&sem=piso,relevo
  // (sem=tudo mostra o desenho original)
  const params = new URLSearchParams(location.search);
  if (LAYOUTS[Number(params.get('mesa') ?? NaN)]) layoutSelect.value = params.get('mesa')!;
  if (params.get('semente')) seedInput.value = params.get('semente')!;
  const without = (params.get('sem') ?? '').split(',');

  // ---------- escolha da partida ----------
  // Fica fora de #app porque os botões do simulador têm estilo próprio.
  const overlay = el('div', { class: 'stage paintball-stage', hidden: true });
  document.body.append(overlay);
  const rival = choices({ label: 'Adversário', store: 'paintball.nivel', initial: ['facil'], options: [{ id: 'facil', name: 'Fácil' }, { id: 'normal', name: 'Normal' }, { id: 'dificil', name: 'Difícil' }] });
  const goal = choices({ label: 'Partida', store: 'paintball.meta', initial: ['5'], options: [{ id: '5', name: 'Até 5' }, { id: '10', name: 'Até 10' }, { id: '0', name: 'Treino livre' }] });
  const light = choices({ label: 'Luz', store: 'paintball.luz', initial: ['fimDeTarde'], options: Object.entries(CONFIG.visual.light.presets).map(([id, p]) => ({ id, name: p.name })) });
  const setup = el('div', { class: 'panel' }, el('div', {},
    el('div', { class: 'panel-head' }, backButton(() => exit()), el('h2', {}, 'Paintball'), soundButton()),
    rival.node, goal.node, light.node,
    el('ul', { class: 'howto' },
      el('li', {}, el('b', {}, 'Andar: '), 'arraste um dedo em qualquer lugar da sua tela.'),
      el('li', {}, el('b', {}, 'Atirar: '), 'toque com o outro dedo. Ele mira sozinho em quem está à vista; segure para rajada.'),
      el('li', {}, el('b', {}, 'Mirar você mesmo: '), 'arraste o segundo dedo para onde quer atirar.'),
      el('li', {}, el('b', {}, 'Esconder: '), 'caixotes e barreiras seguram os tiros. Três acertos eliminam.')),
    el('button', { type: 'button', class: 'main-btn second', onclick: () => { SOUND.click(); playing = false; start(); } }, 'Ver a mesa inteira'),
    el('button', { type: 'button', class: 'main-btn', onclick: () => begin() }, 'Jogar')));
  let endTimer = 0;

  function begin() {
    SOUND.click();
    playing = true;
    visual.preset = presetSelect.value = light.value()[0] as LightPreset;
    seedInput.value = String(Math.floor(Math.random() * 1e6));
    start();
    SOUND.whistle();
    pop('Valendo!');
  }

  function pop(text: string, color = '#fff') {
    document.querySelectorAll('body > .pop').forEach((p) => p.remove());
    const p = el('div', { class: 'pop' }, text);
    p.style.color = color;
    setTimeout(() => p.remove(), 1100);
    document.body.append(p);
  }

  function showPanel(panel: HTMLElement | null) {
    overlay.replaceChildren(...(panel ? [panel] : []));
    overlay.hidden = !panel;
  }

  function showEnd() {
    const won = world.winner === 0;
    if (won) SOUND.win(); else SOUND.lose();
    const [me, other] = world.players;
    showPanel(el('div', { class: 'panel end' }, el('div', {},
      el('h2', {}, won ? 'Vitória!' : 'Derrota'),
      el('p', {}, `Eliminações: ${me.kills} a ${other.kills}. Você acertou ${me.hitsGiven} ${me.hitsGiven === 1 ? 'tiro' : 'tiros'}.`),
      el('div', { class: 'row' },
        el('button', { type: 'button', class: 'main-btn', onclick: () => begin() }, 'Jogar de novo'),
        el('button', { type: 'button', class: 'main-btn second', onclick: () => showPanel(setup) }, 'Trocar opções')))));
  }

  function onEvent(e: WorldEvent) {
    if (!playing) return;
    const { hud } = new Palette(visual);
    if (e.type === 'shot') { if (e.owner === 0) { SOUND.shot(); vibrate(8); } else SOUND.shot(0.35); }
    else if (e.type === 'splat') { const s = world.arena.screens[0]; if (e.splat.x > s.x && e.splat.x < s.x + s.w && e.splat.y > s.y && e.splat.y < s.y + s.h) SOUND.splat(); }
    else if (e.type === 'hit') { if (e.target === 0) { SOUND.hurt(); vibrate(60); } else SOUND.puck(0.4); }
    else if (e.type === 'out') {
      SOUND.out();
      vibrate(e.target === 0 ? [80, 40, 120] : 40);
      pop(e.target === 0 ? 'Eliminado' : 'Eliminou!', hud[e.by]);
    } else if (e.type === 'back' && e.player === 0) SOUND.ability();
    else if (e.type === 'end') endTimer = 1.3;
  }

  /** Jogar: a tela da pessoa ocupa o aparelho e a vizinha vira miniatura, no lugar em que estaria na mesa. */
  let playing = params.get('modo') === 'jogar'
    || (params.get('modo') !== 'mesa' && !params.has('mesa') && matchMedia('(pointer: coarse)').matches);
  const PLAY_LAYOUT: Record<'tall' | 'wide', Slot[]> = {
    tall: [{ x: 0, y: short, orientation: 'retrato' }, { x: -35, y: 0, orientation: 'paisagem' }],
    wide: [{ x: 0, y: 0, orientation: 'paisagem' }, { x: long, y: -35, orientation: 'retrato' }],
  };
  const shape = (): 'tall' | 'wide' => (innerHeight > innerWidth ? 'tall' : 'wide');
  let playShape = shape();

  const keyboard = new Keyboard();
  const governor = new QualityGovernor();
  const techniques = Object.keys(TECHNIQUES) as Technique[];
  const visual: VisualSettings = {
    quality: 'alto',
    preset: CONFIG.visual.light.preset,
    on: Object.fromEntries(techniques.map((t) => [
      t, TECHNIQUES[t].enabled && !without.includes(t) && !without.includes('tudo'),
    ])) as VisualSettings['on'],
  };
  for (const [id, p] of Object.entries(CONFIG.visual.light.presets)) presetSelect.add(new Option(p.name, id));
  const asked = params.get('luz') ?? '';
  if (asked in CONFIG.visual.light.presets) visual.preset = asked as LightPreset;
  presetSelect.value = visual.preset;

  let world: World;
  let views: ScreenView[] = [];
  let phones: HTMLElement[] = [];
  let bots: Bot[] = [];

  function start() {
    $('gap-value').textContent = gapInput.value;
    const seed = Math.floor(Number(seedInput.value)) || 0;
    document.body.classList.toggle('playing', playing);
    $('hud').hidden = $('tip').hidden = !playing;
    playShape = shape();
    const slots = playing ? PLAY_LAYOUT[playShape] : LAYOUTS[Number(layoutSelect.value)].slots;
    const target = playing ? Number(goal.value()[0]) : 0;
    world = new World(buildArena(slots, Number(gapInput.value)), seed, target ? { goal: target } : undefined);
    endTimer = 0;
    showPanel(null);
    views = world.players.map((p) => new ScreenView(world, p.id, seed, visual));
    bots = world.players.map((p) => new Bot(p.id, seed + p.id, playing ? (rival.value()[0] as 'facil' | 'normal' | 'dificil') : 'normal'));
    syncPlayers();
    phones = views.map(() => Object.assign(document.createElement('div'), { className: 'phone' }));
    table.replaceChildren(...phones, ...views.map((v) => v.canvas));
    fit();
    governor.reset();
    showScore();
  }

  const isBot = (i: number) => (playing ? i > 0 : (botBoxes[i]?.checked ?? true));

  function syncPlayers() {
    views.forEach((v, i) => {
      v.human = !isBot(i);
      v.interactive = !playing || i === 0;
    });
  }

  function place(i: number, scale: number, x: number, y: number, bezel: number) {
    const r = world.arena.screens[i];
    views[i].resize(scale);
    Object.assign(views[i].canvas.style, { left: `${x}px`, top: `${y}px` });
    Object.assign(phones[i].style, {
      left: `${x - bezel}px`,
      top: `${y - bezel}px`,
      width: `${r.w * scale + 2 * bezel}px`,
      height: `${r.h * scale + 2 * bezel}px`,
      borderRadius: `${bezel * 1.6}px`,
    });
  }

  /** Minha tela grande; a vizinha em cima (em pé) ou à direita (deitado). */
  function fitPlay() {
    const W = table.clientWidth;
    const H = table.clientHeight;
    const pad = 8;
    if (playShape === 'tall') {
      const mine = Math.min((W - 6) / short, (H * 0.83 - 3 * pad) / long);
      const other = Math.max(0.3, Math.min((H - mine * long - 3 * pad) / short, (W - 150) / long));
      const top = (H - mine * long - other * short - 3 * pad) / 2 + pad;
      place(0, mine, (W - mine * short) / 2, top + other * short + pad, 3);
      place(1, other, (W - other * long) / 2, top, 3);
    } else {
      const mine = Math.min((W * 0.8 - 3 * pad) / long, (H - 2 * pad) / short);
      const other = Math.max(0.3, Math.min((W - mine * long - 3 * pad) / short, (H - 60 - pad) / long));
      const left = (W - mine * long - other * short - 3 * pad) / 2 + pad;
      place(0, mine, left, (H - mine * short) / 2, 3);
      place(1, other, left + mine * long + pad, 56 + (H - 56 - pad - other * long) / 2, 3);
    }
  }

  /** Encaixa a mesa inteira na área livre, mantendo a proporção real entre os aparelhos. */
  function fit() {
    if (playing) return fitPlay();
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
      place(i, scale, ox + r.x * scale, oy + r.y * scale, bezel * scale);
    });
  }

  /** Aplica uma troca de aparência sem mexer na partida. */
  function redraw() {
    fit();
    showScore();
    governor.reset();
  }

  function showScore() {
    const { hud } = new Palette(visual);
    $('score').innerHTML = world.players
      .map((p) => `<span><i style="background:${hud[p.id]}"></i>${p.hitsGiven} ${p.hitsGiven === 1 ? 'acerto' : 'acertos'}</span>`)
      .join('');
    $('hud-score').innerHTML = world.players
      .map((p) => `<span><i style="background:${hud[p.id]}"></i>${world.rules ? p.kills : p.hitsGiven}</span>`).join('');
  }

  function readInput(i: number, now: number): PlayerInput {
    // Da terceira tela em diante não há controle para testar: sempre bot.
    if (!KEYMAPS[i]) return bots[i].think(world);
    const ball = views[i].gesture.read(now);
    const keys = keyboard.read(KEYMAPS[i]);
    if (isBot(i)) return bots[i].think(world);
    const moving = keys.mx || keys.my;
    return {
      mx: moving ? keys.mx : ball.mx,
      my: moving ? keys.my : ball.my,
      firing: keys.firing || ball.firing,
      tap: keys.tap || ball.tap,
      ax: ball.ax,
      ay: ball.ay,
      auto: ball.auto,
    };
  }

  const QUALITY_NAMES: Record<QualityLevel, string> = { alto: 'alta', medio: 'média', baixo: 'baixa' };
  const step = 1 / CONFIG.tickRate;
  let last = performance.now();
  let pending = 0;
  let raf = 0;

  function frame(now: number) {
    // Depois de uma pausa (aba escondida), não tenta recuperar o tempo perdido.
    const elapsed = Math.max(0, (now - last) / 1000);
    const dt = Math.min(0.1, elapsed);
    last = now;
    const fps = governor.sample(elapsed);
    if (fps !== null) {
      if (qualitySelect.value === 'auto') {
        const next = governor.lower(visual.quality, fps);
        if (next !== visual.quality) {
          visual.quality = next;
          fit();
          governor.reset();
        }
      }
      $('fps').textContent = `${Math.round(fps)} fps, ${QUALITY_NAMES[visual.quality]}`;
    }
    pending += dt;
    // Com o painel aberto a partida espera.
    if (!overlay.hidden) pending = 0;
    while (pending >= step) {
      pending -= step;
      const events = world.step(world.players.map((_, i) => readInput(i, performance.now())));
      for (const e of events) {
        views.forEach((v) => v.onEvent(e));
        onEvent(e);
      }
      if (events.some((e) => e.type === 'hit' || e.type === 'out')) showScore();
    }
    views.forEach((v) => v.render(pending / step, dt));
    if (endTimer > 0 && (endTimer -= dt) <= 0) showEnd();
    if (import.meta.env.DEV) Object.assign(window, { paintball: () => world });
    raf = requestAnimationFrame(frame);
  }

  layoutSelect.addEventListener('change', start);
  gapInput.addEventListener('input', start);
  $('map').addEventListener('click', () => {
    seedInput.value = String(Math.floor(Math.random() * 1e6));
    start();
  });
  seedInput.addEventListener('change', start);
  // Estes trocam só o desenho: partida e tinta continuam, para comparar a mesma cena.
  for (const t of techniques) {
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', id: `tec-${t}`, checked: visual.on[t] });
    const label = document.createElement('label');
    label.append(box, ` ${TECHNIQUES[t].name}`);
    $('techniques').append(label);
    box.addEventListener('change', () => {
      visual.on[t] = box.checked;
      redraw();
    });
  }
  presetSelect.addEventListener('change', () => {
    visual.preset = presetSelect.value as LightPreset;
    redraw();
    presetSelect.blur();
  });
  qualitySelect.addEventListener('change', () => {
    visual.quality = qualitySelect.value === 'auto' ? 'alto' : (qualitySelect.value as QualityLevel);
    fit();
    governor.reset();
    qualitySelect.blur();
  });
  $('effects').addEventListener('click', () => {
    const current = world;
    (['eliminacao', 'renascimento', 'gota'] as const).forEach((type, i) => setTimeout(() => {
      if (world !== current) return;
      const p = world.players[0];
      views.forEach((v) => v.onEffect(type, p.x, p.y, type === 'eliminacao' ? 1 : 0, 4242 + i));
    }, i * 1100));
  });
  $('clear').addEventListener('click', () => views.forEach((v) => v.clearPaint()));
  // Depois de usar um controle do topo, o teclado volta para o jogo.
  document.querySelector('header')!.addEventListener('pointerup', () => setTimeout(() => {
    if (!(document.activeElement as HTMLElement | null)?.matches('select, [type=number]')) (document.activeElement as HTMLElement | null)?.blur();
  }));
  layoutSelect.addEventListener('change', () => layoutSelect.blur());
  const resizing = new ResizeObserver(() => (playing && playShape !== shape() ? start() : fit()));
  resizing.observe(table);
  botBoxes.forEach((b) => b.addEventListener('change', syncPlayers));
  $('play').addEventListener('click', () => {
    showPanel(setup);
    // Nem todo navegador permite tela cheia; sem ela o jogo funciona igual.
    document.documentElement.requestFullscreen?.().catch(() => {});
  });
  $('menu').addEventListener('click', () => showPanel(setup));
  table.addEventListener('pointerdown', () => setTimeout(() => { $('tip').hidden = true; }, 2500));

  $('exit').addEventListener('click', exit);
  start();
  // Endereço com modo ou mesa abre direto; é o que os testes de tela usam.
  if (playing && !params.has('modo')) showPanel(setup);
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    resizing.disconnect();
    keyboard.dispose();
    document.body.classList.remove('playing');
    overlay.remove();
    document.querySelectorAll('body > .pop').forEach((p) => p.remove());
  };
};
