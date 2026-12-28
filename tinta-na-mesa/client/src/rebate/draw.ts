import * as THREE from 'three';
import { POWER_IDS, REBATE as R, type Fighter, type RBall, type RebateEvent, type RebateWorld } from '../../../shared/rebate';
import type { Athlete, Pose } from '../../../shared/volei';
import { ToonAthlete } from '../volei/cartoon/boneco';
import { JUICE } from '../volei/cartoon/config';
import { screenSize } from '../volei/cartoon/toon';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const INK = '#2b1420';
/** Cor de cada um: camisa e boné do boneco, quadra e mira. */
export const COLORS = ['#e0127c', '#0095c4', '#eebb12', '#3f8f10'];
export const NAMES = ['Rosa', 'Azul', 'Amarelo', 'Verde'];
const WALL = [['#f59cc4', '#f8b2d1'], ['#86cdea', '#a0d9f0'], ['#ffd873', '#ffe293'], ['#a9d986', '#bbe39d']];
const FLOOR = ['#b83a78', '#2c84ab', '#d0951c', '#5c963b'];
const PAPER = ['#ff3d6e', '#ffc21a', '#19b5f0', '#5fd03a', '#ffffff', '#a24bff'];
/** Unidades da mesa por metro do boneco. */
const MAN = 23;
/** Faixa de chão desenhada abaixo da linha. */
const STRIP = 17;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

interface Bit { kind: 'smoke' | 'paper' | 'ring' | 'star' | 'spark'; x: number; y: number; vx: number; vy: number; g: { x: number; y: number }; life: number; full: number; size: number; spin: number; color: string }

/** Branca, amarela, laranja e vermelha pegando fogo. */
export function heatColor(k: number) {
  const stops: [number, number, number][] = [[255, 255, 255], [255, 226, 74], [255, 146, 38], [255, 62, 38]];
  const at = clamp(k, 0, 1) * 3;
  const i = Math.min(2, Math.floor(at));
  return `rgb(${stops[i].map((c, n) => Math.round(c + (stops[i + 1][n] - c) * (at - i))).join()})`;
}

/** Três camadas: quadras paradas, bonecos em 3D e, por cima, tudo o que se mexe em 2D. */
export class Arena {
  readonly node = document.createElement('div');
  private readonly base = document.createElement('canvas');
  private readonly top = document.createElement('canvas');
  private readonly bg = this.base.getContext('2d')!;
  private readonly c = this.top.getContext('2d')!;
  private readonly gl = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(0, 1, 0, -1, -1000, 1000);
  private men: { model: ToonAthlete; outer: THREE.Group; inner: THREE.Group }[] = [];
  private world!: RebateWorld;
  /** Lugar que este celular mostra sozinho; null mostra a mesa inteira. */
  private view: number | null = null;
  private w = 1;
  private h = 1;
  private dpr = 1;
  scale = 1;
  /** Meio da tela da mesa, em px, e o ponto da mesa que fica nele. */
  private cx = 0;
  private cy = 0;
  private mid = { x: 0, y: 0 };
  private bits: Bit[] = [];
  private trails = new Map<number, { x: number; y: number }[]>();
  private shake = 0;
  private punch = 0;
  private clock = 0;
  private readonly spare = new THREE.Vector3();

  constructor() {
    this.node.className = 'arena';
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#ffdcb8', 1.6));
    const sun = new THREE.DirectionalLight('#fff1d6', 2.2);
    sun.position.set(-5, 9, 8);
    this.scene.add(sun);
    this.gl.toneMapping = THREE.NeutralToneMapping;
    this.node.append(this.base, this.gl.domElement, this.top);
  }

  setup(world: RebateWorld, view: number | null) {
    this.world = world;
    this.view = view;
    this.bits = [];
    this.trails.clear();
    this.clearMen();
    this.men = world.fighters.map((_, i) => {
      const model = new ToonAthlete(i, 1);
      const [outer, inner] = [new THREE.Group(), new THREE.Group()];
      inner.add(model.root);
      outer.add(inner);
      this.scene.add(outer);
      return { model, outer, inner };
    });
  }
  private clearMen() {
    for (const m of this.men) { this.scene.remove(m.outer); m.model.dispose(); }
    this.men = [];
  }

  private get turn() { return this.view === null ? 0 : this.world.shape.seats[this.view].turn; }

  /** `top` e `bottom`: px livres para placar e controles. */
  resize(w: number, h: number, top: number, bottom: number) {
    [this.w, this.h] = [w, h];
    this.dpr = Math.min(2, devicePixelRatio || 1);
    for (const c of [this.base, this.top]) { c.width = Math.round(w * this.dpr); c.height = Math.round(h * this.dpr); }
    this.gl.setPixelRatio(this.dpr);
    this.gl.setSize(w, h, false);
    screenSize.value.set(w, h);
    Object.assign(this.camera, { right: w, bottom: -h });
    this.camera.updateProjectionMatrix();
    const { shape, height } = this.world;
    if (this.view !== null) {
      this.scale = Math.min(w / R.width, (h - top - bottom) / height);
      this.mid = shape.seats[this.view];
      this.cx = w / 2;
      // Encosta no topo: é por ali que a bola passa para o vizinho da frente.
      this.cy = top + (height * this.scale) / 2;
    } else {
      const b = shape.bounds;
      const strips = shape.seats.some((s) => s.turn === 2) ? 2 : 1;
      this.scale = Math.min((w - 8) / (b.x1 - b.x0), (h - top - bottom) / (b.y1 - b.y0 + STRIP * strips));
      this.mid = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
      this.cx = w / 2;
      this.cy = top + (h - top - bottom) / 2 - (strips === 1 ? (STRIP * this.scale) / 2 : 0);
    }
    this.paint();
  }

  private place(c: Ctx, seat?: number) {
    const k = this.dpr * this.scale;
    c.setTransform(k, 0, 0, k, this.cx * this.dpr, this.cy * this.dpr);
    c.rotate((-this.turn * TAU) / 4);
    c.translate(-this.mid.x, -this.mid.y);
    if (seat === undefined) return;
    // Coordenadas da quadra: x a partir do meio, y negativo para cima a partir do chão.
    const s = this.world.shape.seats[seat];
    c.translate(s.x, s.y);
    c.rotate((s.turn * TAU) / 4);
    c.translate(0, this.world.height / 2);
  }
  toScreen(p: { x: number; y: number }) {
    const a = (-this.turn * TAU) / 4;
    const [dx, dy] = [p.x - this.mid.x, p.y - this.mid.y];
    return { x: this.cx + (dx * Math.cos(a) - dy * Math.sin(a)) * this.scale, y: this.cy + (dx * Math.sin(a) + dy * Math.cos(a)) * this.scale };
  }

  // ---------- quadras paradas ----------
  private paint() {
    const { bg: c, world } = this;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = INK;
    c.fillRect(0, 0, this.base.width, this.base.height);
    const H = world.height;
    const W = R.width;
    world.shape.seats.forEach((_, i) => {
      if (this.view !== null && this.view !== i) return;
      const own = this.view !== null;
      // No próprio celular a cor vai até a borda da tela, para emendar com o vizinho.
      const more = own ? 80 : R.gap / 2;
      this.place(c, i);
      c.save();
      c.beginPath();
      c.rect(-W / 2 - more, -H - more, W + more * 2, H + more + (own ? 200 : STRIP));
      c.clip();
      c.fillStyle = WALL[i][0];
      c.fillRect(-W, -H * 2, W * 2, H * 4);
      c.fillStyle = WALL[i][1];
      for (let x = -4; x < 6; x++) {
        c.beginPath();
        c.moveTo(x * 44, 0); c.lineTo(x * 44 + 22, 0); c.lineTo(x * 44 + 22 - H * 0.55, -H * 1.6); c.lineTo(x * 44 - H * 0.55, -H * 1.6);
        c.fill();
      }
      // Rodapé e chão
      c.fillStyle = '#ffffff66';
      c.fillRect(-W, -5, W * 2, 5);
      c.fillStyle = FLOOR[i];
      c.fillRect(-W, 0, W * 2, 260);
      c.fillStyle = '#ffffff30';
      c.fillRect(-W, 0, W * 2, 3.2);
      c.strokeStyle = INK;
      c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(-W, 0); c.lineTo(W, 0); c.stroke();
      c.restore();
    });
    // Paredes de verdade têm traço grosso; passagem para outra quadra, tracejado.
    this.place(c);
    c.lineCap = 'round';
    for (const w of world.shape.walls) {
      if (this.view !== null && w.seat !== this.view) continue;
      const k = this.view === null ? 1.4 : 0;
      c.strokeStyle = INK;
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(w.x - w.nx * k, w.y - w.ny * k);
      c.lineTo(w.x - w.nx * k + w.tx * w.length, w.y - w.ny * k + w.ty * w.length);
      c.stroke();
    }
    c.setLineDash([5, 6]);
    c.strokeStyle = '#ffffffd0';
    c.lineWidth = 1.7;
    for (const s of world.shape.seams) {
      if (this.view !== null && s.a !== this.view && s.b !== this.view) continue;
      c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x + s.tx * s.length, s.y + s.ty * s.length); c.stroke();
    }
    c.setLineDash([]);
  }

  // ---------- efeitos ----------
  private add(b: Partial<Bit> & Pick<Bit, 'kind' | 'x' | 'y' | 'full' | 'size' | 'color'>) {
    if (this.bits.length > 130) this.bits.shift();
    this.bits.push({ vx: 0, vy: 0, g: { x: 0, y: 0 }, life: b.full, spin: rnd(0, TAU), ...b });
  }
  private down(p: { x: number; y: number }) {
    const seat = Math.max(0, this.world.shape.at(p));
    return this.world.shape.dirToGlobal(seat, 0, 1);
  }
  smoke(p: { x: number; y: number }, n: number, spread = 30) {
    const d = this.down(p);
    for (let i = 0; i < n; i++) this.add({ kind: 'smoke', x: p.x + rnd(-4, 4), y: p.y + rnd(-2, 2), vx: rnd(-spread, spread) - d.x * 14, vy: rnd(-spread, spread) - d.y * 14, full: rnd(0.25, 0.5), size: rnd(2.5, 5), color: '#ffffff' });
  }
  confetti(p: { x: number; y: number }, n: number) {
    const d = this.down(p);
    for (let i = 0; i < n; i++) this.add({ kind: 'paper', x: p.x, y: p.y, vx: rnd(-90, 90) - d.x * 90, vy: rnd(-90, 90) - d.y * 90, g: { x: d.x * 170, y: d.y * 170 }, full: rnd(0.8, 1.5), size: rnd(1.8, 3), color: PAPER[i % PAPER.length] });
  }
  burst(p: { x: number; y: number }, color: string, size: number) {
    this.add({ kind: 'ring', x: p.x, y: p.y, full: 0.32, size, color });
    this.add({ kind: 'star', x: p.x, y: p.y, full: 0.16, size: size * 0.75, color });
  }

  onEvent(e: RebateEvent) {
    const { world } = this;
    if (e.type === 'hit') {
      const strong = e.grade === 'perfeito' || e.power;
      this.burst(e, strong ? '#ffd23c' : '#ffffff', strong ? 26 : 17);
      this.shake = Math.max(this.shake, strong ? 5 : 2);
      if (strong) this.punch = 1;
      for (let i = 0; i < (strong ? 9 : 4); i++) this.add({ kind: 'spark', x: e.x, y: e.y, vx: rnd(-190, 190), vy: rnd(-190, 190), full: rnd(0.14, 0.26), size: 1.6, color: strong ? '#ffd23c' : '#ffffff' });
    } else if (e.type === 'wall' || e.type === 'floor') {
      this.add({ kind: 'ring', x: e.x, y: e.y, full: 0.22, size: 9, color: '#ffffff' });
      if (e.speed > 250) { this.smoke(e, 2); this.shake = Math.max(this.shake, 1.6); }
    } else if (e.type === 'jump' || e.type === 'land') this.smoke(world.spot(e.by, world.fighters[e.by].x, 2), e.type === 'jump' ? 6 : 3, 22);
    else if (e.type === 'dive') this.smoke(world.spot(e.by, world.fighters[e.by].x, 2), 5);
    else if (e.type === 'point') {
      this.shake = 10;
      this.punch = 1;
      this.burst(e, e.reason === 'bomba' ? '#ff6a2b' : '#ffffff', e.reason === 'bomba' ? 60 : 38);
      this.smoke(e, 10, 60);
      this.confetti(e, e.reason === 'bomba' ? 50 : 14);
    } else if (e.type === 'end') {
      const f = world.fighters[e.winner];
      this.confetti(world.spot(e.winner, f.x, 45), 60);
    } else if (e.type === 'shield') { this.burst(e, '#c98d4b', 28); this.confetti(e, 10); }
    else if (e.type === 'portal') this.burst(e, '#a24bff', 22);
    else if (e.type === 'ice') this.burst(e, '#7fe3ff', 26);
    else if (e.type === 'drop') this.burst(e, '#ffffff', 20);
    else if (e.type === 'ability') { const f = world.fighters[e.by]; this.burst(world.spot(e.by, f.x, f.h + 18), COLORS[e.by], 34); }
  }

  // ---------- quadro ----------
  render(dt: number, humans: readonly boolean[], drift: ReadonlyMap<string, { x: number; y: number }> | null) {
    const { world } = this;
    this.clock += dt;
    const near = (p: number) => {
      const b = world.real;
      return b && b.seat === p && b.sky <= 0 && b.by !== p ? Math.max(0, world.arrival(p, b)) : Infinity;
    };
    world.fighters.forEach((f, i) => this.man(i, f, dt, near(i), drift?.get(`f${i}`)));
    this.gl.render(this.scene, this.camera);

    const { c } = this;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.top.width, this.top.height);
    c.lineJoin = 'round';
    world.fighters.forEach((f, i) => { if (this.view === null || this.view === i) this.card(i, f, humans[i]); });
    this.place(c);
    for (const b of world.balls) this.ball(b, dt, drift?.get(`b${b.id}`));
    for (const id of this.trails.keys()) if (!world.balls.some((b) => b.id === id)) this.trails.delete(id);
    this.drawBits(dt);
    humans.forEach((h, i) => { if (h) this.timing(i); });
    if (this.view !== null) this.outside();

    // Tremida e empurrão mexem na pilha inteira de camadas, sem redesenhar nada.
    this.shake *= Math.exp(-dt * 11);
    this.punch *= Math.exp(-dt * 10);
    const s = this.shake * JUICE.shake;
    this.node.style.transform = s < 0.2 && this.punch < 0.02 ? '' : `translate(${rnd(-s, s).toFixed(1)}px, ${rnd(-s, s).toFixed(1)}px) scale(${(1 + this.punch * 0.022).toFixed(4)})`;
  }

  private man(i: number, f: Fighter, dt: number, ballLeft: number, off?: { x: number; y: number }) {
    const { world } = this;
    const { model, outer, inner } = this.men[i];
    const shown = this.view === null || this.view === i;
    outer.visible = shown;
    if (!shown) return;
    const g = world.game;
    const over = g.winner >= 0;
    let pose: Pose = 'livre';
    let poseT = f.actT;
    if (f.lives <= 0 || (f.act === 3 && f.actT < 1.7)) pose = 'triste';
    else if (over || (g.pause > 0 && g.lost > 0 && g.pause > 0.5)) pose = 'festa';
    else if (f.dive > 0) pose = 'mergulho';
    else if (f.down > 0 && f.act === 2) { pose = 'mergulho'; poseT = f.down > 0.18 ? 0.3 : 0.8; }
    else if (f.act === 1 && f.actT < 0.24) pose = 'ataque';
    else if (f.h > 0) { pose = 'salto'; poseT = (R.jump - f.vh) / R.gravity; }
    else if (f.aiming) pose = 'lancando';
    const side = f.face > 0 ? 0 : 1;
    const x = f.x + (off?.x ?? 0);
    const h = f.h + (off?.y ?? 0);
    const y = -x / MAN;
    const z = h / MAN / JUICE.jump;
    const b = world.real;
    const l = b && b.seat === i && b.sky <= 0 ? world.local(i, b) : { x: x + f.face * 60, h: 60 };
    // O boneco calcula a pose no próprio mundo; depois a peça inteira vai para o lugar na tela.
    for (const o of [outer, inner]) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); }
    outer.updateMatrixWorld(true);
    const p = { id: i, side, x: 0, y, z, prevX: 0, prevY: y, prevZ: z, pose, poseT, diveX: 0, diveY: side ? 1 : -1, charge: f.armed ? 0.5 : 0 } as unknown as Athlete;
    model.update(p, 1, dt, this.clock, ballLeft, { x: 0, y: -l.x / MAN, z: l.h / MAN });
    // De perfil, um pouco virado para a câmera, para o rosto aparecer.
    inner.rotation.y = side ? -Math.PI / 3 : (-Math.PI * 2) / 3;
    this.spare.set(model.root.position.x, 0, model.root.position.z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, inner.rotation.y);
    inner.position.set(-this.spare.x, 0, -this.spare.z);
    const at = this.toScreen(world.spot(i, x, 0));
    outer.position.set(at.x, -at.y, 0);
    outer.rotation.z = (-(world.shape.seats[i].turn - this.turn) * TAU) / 4;
    outer.scale.setScalar(MAN * this.scale);
  }

  /** Chão da quadra: vidas, barra do poder e estado do jogador. */
  private card(i: number, f: Fighter, human: boolean) {
    const { c, world } = this;
    this.place(c, i);
    const W = R.width;
    if (f.lives <= 0) {
      c.fillStyle = '#2b1420a8';
      c.fillRect(-W / 2 - R.gap / 2, -world.height, W + R.gap, world.height + STRIP);
    }
    // No próprio celular a barra do poder já é o botão, e as vidas podem ser menores.
    const s = this.view === null ? 4.4 : 2.5;
    const first = this.view === null ? -W / 2 + 9 : -((world.startLives - 1) * s * 2.4) / 2;
    for (let k = 0; k < world.startLives; k++) heart(c, first + k * s * 2.4, this.view === null ? 9.5 : 4.8, s, k < f.lives ? '#ffffff' : '#00000045');
    if (world.withPowers && f.lives > 0 && this.view === null) {
      const [x, w] = [W / 2 - 38, 32];
      c.fillStyle = INK;
      round(c, x - 1.4, 5, w + 2.8, 9, 4.5);
      const full = f.energy >= 1;
      c.fillStyle = f.armed ? '#ffffff' : full ? (this.clock % 0.4 < 0.2 ? '#fff3a6' : '#ffd23c') : '#ffd23c';
      if (f.energy > 0.03) round(c, x, 6.4, Math.max(6.2, w * f.energy), 6.2, 3.1);
    }
    if (f.lives <= 0) return;
    // Sombra do boneco
    c.fillStyle = '#2b142055';
    c.beginPath(); c.ellipse(f.x, 1.6, 11 * (1 - f.h / 140), 2.2, 0, 0, TAU); c.fill();
    const mid = -(f.h + 18);
    if (f.armed) {
      c.strokeStyle = this.clock % 0.24 < 0.12 ? '#ffffff' : '#ffd23c';
      c.lineWidth = 1.8;
      c.beginPath(); c.arc(f.x, mid, 24 + Math.sin(this.clock * 14), 0, TAU); c.stroke();
    }
    if (f.shield) {
      c.strokeStyle = INK; c.lineWidth = 4.6;
      c.beginPath(); c.arc(f.x, mid, 25, 0, TAU); c.stroke();
      c.strokeStyle = '#d9a05c'; c.lineWidth = 2.6; c.stroke();
    }
    if (f.magnet > 0) for (let k = 0; k < 3; k++) {
      const t = 1 - ((this.clock * 1.4 + k / 3) % 1);
      c.globalAlpha = 1 - t;
      c.strokeStyle = '#ff3d6e'; c.lineWidth = 1.8;
      c.beginPath(); c.arc(f.x, mid, 12 + t * 34, 0, TAU); c.stroke();
      c.globalAlpha = 1;
    }
    // Arco do golpe
    if (f.act === 1 && f.actT < 0.16) {
      const k = f.actT / 0.16;
      const a = -f.angle;
      c.globalAlpha = 1 - k;
      c.strokeStyle = '#ffffff';
      c.lineWidth = 6 * (1 - k) + 1;
      c.beginPath(); c.arc(f.x, mid, 25, a - 1.2 * f.face + k * f.face, a + 0.5 * f.face + k * f.face * 0.6, f.face < 0); c.stroke();
      c.globalAlpha = 1;
    }
    if (f.aiming) this.arrow(f, i, human);
  }

  /** Seta da intenção: todo mundo vê para onde cada um vai mandar. */
  private arrow(f: Fighter, i: number, human: boolean) {
    const { c, world } = this;
    const a = world.aimed(i, f.angle);
    const len = 12 + f.force * 20;
    c.save();
    c.translate(f.x, -(f.h + 19));
    c.rotate(-a);
    c.lineCap = 'round';
    c.globalAlpha = human ? 1 : 0.55;
    for (const [color, w] of [[INK, 5.4], [COLORS[i], 3]] as const) {
      c.strokeStyle = c.fillStyle = color;
      c.lineWidth = w;
      c.beginPath(); c.moveTo(15, 0); c.lineTo(15 + len, 0); c.stroke();
      const g = w - 3;
      c.beginPath(); c.moveTo(24 + len + g * 1.4, 0); c.lineTo(13 + len - g * 0.6, -5.5 - g); c.lineTo(13 + len - g * 0.6, 5.5 + g); c.fill();
    }
    c.restore();
    if (!human) return;
    // Pontinhos: começo do caminho que a bola faria.
    const from = world.spot(i, f.x, f.h + 24);
    const d = world.shape.dirToGlobal(i, Math.cos(a), -Math.sin(a));
    const v = world.game.pace;
    const b: RBall = { id: 0, ...from, vx: d.x * v, vy: d.y * v, r: R.ball.radius, mult: 0.86 + 0.24 * f.force, kind: -1, by: i, left: 0, t: 0, seat: i, seatT: 0, bounces: 0, fake: 0, fuse: -1, ice: 0, sky: 0, skySeat: -1, skyX: 0, curve: 0 };
    this.place(c);
    c.fillStyle = '#ffffff';
    let n = 0;
    world.forecast(b, (170 * 1) / v, (p, t) => {
      if ((t * v) / 15 < n + 3) return;
      n++;
      c.globalAlpha = 0.9 - n * 0.09;
      c.beginPath(); c.arc(p.x, p.y, 1.7, 0, TAU); c.fill();
      return n > 8;
    });
    c.globalAlpha = 1;
    this.place(c, i);
  }

  private ball(b: RBall, dt: number, off?: { x: number; y: number }) {
    const { c, world } = this;
    const kind = b.kind < 0 ? null : POWER_IDS[b.kind];
    if (b.sky > 0) {
      // Parabólica: a marca no chão fecha até a bola chegar.
      if (this.view !== null && this.view !== b.skySeat) return;
      const k = 1 - b.sky / R.sky;
      this.place(c, b.skySeat);
      c.strokeStyle = '#ffffff'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(b.skyX, 0, 26 - k * 14, 6 - k * 3, 0, 0, TAU); c.stroke();
      c.fillStyle = `rgba(43,20,32,${0.2 + k * 0.5})`;
      c.beginPath(); c.ellipse(b.skyX, 0, 3 + k * 8, 1 + k * 2, 0, 0, TAU); c.fill();
      this.place(c);
      return;
    }
    const x = b.x + (off?.x ?? 0);
    const y = b.y + (off?.y ?? 0);
    const seat = b.seat;
    const l = world.local(seat, { x, y });
    if (!b.fake && (this.view === null || this.view === seat)) {
      this.place(c, seat);
      c.fillStyle = `rgba(43,20,32,${clamp(0.65 - l.h / 340, 0.22, 0.65)})`;
      c.beginPath(); c.ellipse(l.x, 1.8, b.r * (0.75 + l.h / 260), 2.4, 0, 0, TAU); c.fill();
      this.place(c);
    }
    // Fantasma: some depois da batida e reaparece perto do chão ou de alguém.
    const ghost = kind === 'fantasma' ? 1 - clamp((b.t - 0.12) * 8, 0, 1) * (b.left ? clamp((world.distance(seat, b) - 34) / 16, 0, 1) * clamp((l.h - 32) / 16, 0, 1) : 1) : 1;
    const speed = Math.hypot(b.vx, b.vy);
    const heat = b.by < 0 ? 0 : clamp((speed - R.ball.start) / (R.ball.max * 0.85 - R.ball.start), 0, 1);
    const color = kind === 'fogo' ? '#ff5a1f' : kind === 'gelo' || b.ice > 0 ? '#9beaff' : kind === 'curva' ? '#b06bff' : kind === 'fantasma' ? '#c9a5ff' : kind === 'relampago' ? '#fff04a' : b.fuse > 0 ? '#4a3a52' : heatColor(heat);

    // Rastro: guarda o caminho e desenha uma fita que afina.
    let t = this.trails.get(b.id);
    if (!t) this.trails.set(b.id, (t = []));
    const last = t[t.length - 1];
    if (last && Math.hypot(x - last.x, y - last.y) > 34) t.length = 0;
    if (dt > 0) t.push({ x, y });
    while (t.length > 13) t.shift();
    if (ghost > 0.05 && t.length > 2 && speed > 60) {
      c.lineCap = 'round';
      for (let i = 1; i < t.length; i++) {
        const k = i / t.length;
        c.globalAlpha = k * 0.75 * ghost * (0.45 + heat * 0.55);
        c.strokeStyle = kind === 'curva' && i % 2 ? '#ffffff' : color;
        c.lineWidth = b.r * 1.7 * k;
        c.beginPath(); c.moveTo(t[i - 1].x, t[i - 1].y); c.lineTo(t[i].x, t[i].y); c.stroke();
      }
      if ((heat > 0.7 || kind === 'fogo') && Math.random() < 0.6) this.add({ kind: 'spark', x, y, vx: -b.vx * 0.2 + rnd(-40, 40), vy: -b.vy * 0.2 + rnd(-40, 40), full: 0.3, size: 2, color: Math.random() < 0.5 ? '#ffb02a' : '#ff4a22' });
    }
    if (ghost <= 0.02) { c.globalAlpha = 1; return; }
    c.globalAlpha = ghost;
    c.save();
    c.translate(x, y);
    const a = Math.atan2(b.vy, b.vx);
    const stretch = 1 + clamp((speed - 160) / 900, 0, 0.32);
    c.rotate(a);
    c.scale(stretch, 1 / stretch);
    c.fillStyle = INK;
    c.beginPath(); c.arc(0, 0, b.r + 1.5, 0, TAU); c.fill();
    c.fillStyle = color;
    c.beginPath(); c.arc(0, 0, b.r, 0, TAU); c.fill();
    c.rotate(-a + (b.x + b.y) * 0.05);
    c.strokeStyle = '#2b142066';
    c.lineWidth = b.r * 0.16;
    c.beginPath(); c.arc(-b.r * 0.9, 0, b.r * 0.95, -0.85, 0.85); c.stroke();
    c.beginPath(); c.arc(b.r * 0.9, 0, b.r * 0.95, Math.PI - 0.85, Math.PI + 0.85); c.stroke();
    c.restore();
    c.fillStyle = '#ffffffb0';
    const up = this.world.shape.dirToGlobal(this.view ?? 0, -0.35, -0.4);
    c.beginPath(); c.arc(x + up.x * b.r, y + up.y * b.r, b.r * 0.24, 0, TAU); c.fill();
    if (b.fuse > 0) {
      c.save();
      c.translate(x, y);
      c.rotate((this.turnOf(seat) * TAU) / 4);
      c.fillStyle = b.fuse < 1.5 && this.clock % 0.2 < 0.1 ? '#ff4a22' : '#ffffff';
      c.font = '900 9px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(String(Math.ceil(b.fuse)), 0, 0.6);
      c.restore();
      this.add({ kind: 'spark', x, y, vx: rnd(-60, 60), vy: rnd(-60, 60), full: 0.2, size: 1.4, color: '#ffd23c' });
    }
    c.globalAlpha = 1;
  }
  private turnOf(seat: number) { return this.world.shape.seats[seat].turn; }

  /** Anel que fecha na bola: encostou, é a hora. Dourado quando já sai perfeita. */
  private timing(i: number) {
    const { c, world } = this;
    const b = world.real;
    if (!b || b.seat !== i || b.sky > 0 || b.ice > 0 || world.fighters[i].lives <= 0 || (b.by === i && !b.left)) return;
    const left = b.by < 0 ? 0 : world.arrival(i, b);
    if (left < 0 || left > 0.55 || (b.kind >= 0 && POWER_IDS[b.kind] === 'fantasma')) return;
    const near = world.distance(i, b) <= world.reach(b);
    if (!near && world.distance(i, b) > 95) return;
    this.place(c);
    const good = near && left <= R.swing.perfect;
    c.strokeStyle = good ? '#ffd23c' : near ? '#ffffff' : '#ffffff8c';
    c.lineWidth = good ? 3 : 1.7;
    c.beginPath(); c.arc(b.x, b.y, b.r + 2.5 + left * 60, 0, TAU); c.stroke();
  }

  /** A bola está na tela de outro: um aviso na borda mostra por onde ela vem. */
  private outside() {
    const { c, world } = this;
    const b = world.real;
    if (!b || b.sky > 0 || b.seat === this.view) return;
    const p = this.toScreen(b);
    const m = 22;
    const at = { x: clamp(p.x, m, this.w - m), y: clamp(p.y, m, this.h - m) };
    const far = Math.hypot(p.x - at.x, p.y - at.y) / this.scale;
    if (far < 4) return;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.save();
    c.translate(at.x, at.y);
    c.rotate(Math.atan2(p.y - at.y, p.x - at.x));
    const s = clamp(17 - far * 0.05, 8, 17);
    c.fillStyle = INK;
    c.beginPath(); c.moveTo(s + 4, 0); c.lineTo(-s, -s - 3); c.lineTo(-s, s + 3); c.fill();
    c.fillStyle = heatColor(world.heat);
    c.beginPath(); c.moveTo(s - 2, 0); c.lineTo(-s + 4, -s + 3); c.lineTo(-s + 4, s - 3); c.fill();
    c.restore();
  }

  private drawBits(dt: number) {
    const { c } = this;
    this.bits = this.bits.filter((b) => (b.life -= dt) > 0);
    for (const b of this.bits) {
      b.vx += b.g.x * dt; b.vy += b.g.y * dt;
      const drag = Math.exp(-dt * (b.kind === 'paper' ? 1.6 : 4));
      b.vx *= drag; b.vy *= drag;
      b.x += b.vx * dt; b.y += b.vy * dt;
      const k = b.life / b.full;
      if (b.kind === 'smoke') {
        c.fillStyle = '#7d6a78'; c.beginPath(); c.arc(b.x, b.y, b.size * (0.4 + k * 0.6) + 0.7, 0, TAU); c.fill();
        c.fillStyle = b.color; c.beginPath(); c.arc(b.x, b.y, b.size * (0.4 + k * 0.6), 0, TAU); c.fill();
      } else if (b.kind === 'paper') {
        b.spin += dt * 9;
        c.save(); c.translate(b.x, b.y); c.rotate(b.spin); c.scale(1, Math.sin(b.spin * 1.7)); c.fillStyle = b.color;
        c.globalAlpha = Math.min(1, k * 3); c.fillRect(-b.size, -b.size * 0.6, b.size * 2, b.size * 1.2); c.restore();
      } else if (b.kind === 'ring') {
        const e = 1 - k ** 3;
        c.strokeStyle = b.color; c.lineWidth = Math.max(0.3, b.size * 0.16 * k);
        c.beginPath(); c.arc(b.x, b.y, b.size * e, 0, TAU); c.stroke();
      } else if (b.kind === 'star') {
        c.save(); c.translate(b.x, b.y); c.rotate(b.spin);
        for (const [color, s] of [[b.color, 1], ['#ffffff', 0.62]] as const) {
          c.fillStyle = color; c.beginPath();
          for (let i = 0; i < 16; i++) { const r = b.size * s * (i % 2 ? 0.42 : 1) * (0.5 + k * 0.5); c.lineTo(Math.cos((i / 16) * TAU) * r, Math.sin((i / 16) * TAU) * r); }
          c.fill();
        }
        c.restore();
      } else {
        c.strokeStyle = b.color; c.lineWidth = b.size * k; c.lineCap = 'round';
        c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.x - b.vx * 0.045, b.y - b.vy * 0.045); c.stroke();
      }
    }
    c.globalAlpha = 1;
  }

  dispose() {
    this.clearMen();
    this.gl.dispose();
    this.gl.forceContextLoss();
  }
}

function round(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
}
function heart(c: Ctx, x: number, y: number, s: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y + s * 0.95);
  c.bezierCurveTo(x - s * 1.7, y - s * 0.15, x - s * 0.75, y - s * 1.25, x, y - s * 0.4);
  c.bezierCurveTo(x + s * 0.75, y - s * 1.25, x + s * 1.7, y - s * 0.15, x, y + s * 0.95);
  c.fill();
}
