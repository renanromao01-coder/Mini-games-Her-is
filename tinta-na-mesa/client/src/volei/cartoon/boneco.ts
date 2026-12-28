import * as THREE from 'three';
import { TRAITS } from '../../../../shared/atletas';
import { VOLEI, type Athlete } from '../../../../shared/volei';
import { LOOKS } from '../formas';
import { JUICE } from './config';
import { Mold, outline, toon } from './toon';

const O = { torso: 0, shorts: 1, head: 2, uaL: 3, faL: 4, haL: 5, uaR: 6, faR: 7, haR: 8, thL: 9, shL: 10, ftL: 11, thR: 12, shR: 13, ftR: 14, eyes: 15, brows: 16, smile: 17, shout: 18, sad: 19 };
const SKIN = '#e0996a';

/** Boneco de cabeça grande. Cada peça segue um osso inteiro, então braços e pernas podem esticar. */
function shape(color: string) {
  const m = new Mold();
  const limb = new THREE.CylinderGeometry(1, 1, 1, 10, 1).translate(0, -0.5, 0);
  // Tronco e calção; a origem de cada um é o quadril.
  m.ball(color, [0, 0.25, 0], [0.225, 0.27, 0.19], O.torso).ball(color, [0, 0.1, 0], [0.215, 0.15, 0.185], O.torso);
  m.ball('#2b3350', [0, 0.02, 0], [0.225, 0.14, 0.195], O.shorts);
  // Cabeça, orelhas, cabelo na nuca e boné
  m.ball(SKIN, [0, 0, 0], [0.37, 0.345, 0.345], O.head);
  for (const s of [-1, 1]) m.ball(SKIN, [s * 0.365, -0.04, 0.02], [0.06, 0.085, 0.06], O.head);
  m.ball('#3a2018', [0, -0.015, 0.06], [0.375, 0.3, 0.325], O.head);
  const cap = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  m.add(cap, color, [0, 0.075, 0.015], [0.395, 0.335, 0.385], [0.1, 0, 0], O.head);
  m.add(new THREE.CylinderGeometry(1, 1, 1, 24), '#ffffff', [0, 0.085, 0.015], [0.4, 0.05, 0.39], [0.1, 0, 0], O.head, 0.6);
  m.ball(color, [0, 0.105, -0.41], [0.27, 0.035, 0.24], O.head, 1, [0.16, 0, 0]);
  m.ball('#ffffff', [0, 0.41, 0.0], [0.045, 0.03, 0.045], O.head);
  // Rosto: fica à frente da cabeça, sem contorno
  m.ball('#d07c58', [0, -0.075, -0.35], [0.045, 0.04, 0.045], O.head, 0);
  for (const s of [-1, 1]) {
    m.ball('#f0836f', [s * 0.215, -0.115, -0.262], [0.06, 0.036, 0.02], O.head, 0, [0, s * 0.7, 0]);
    m.ball('#ffffff', [s * 0.13, 0, -0.312], [0.072, 0.092, 0.03], O.eyes, 0, [0, s * 0.35, 0]);
    m.ball('#24131a', [s * 0.122, -0.004, -0.33], [0.046, 0.068, 0.025], O.eyes, 0, [0, s * 0.35, 0]);
    m.ball('#ffffff', [s * 0.122 - 0.014, 0.026, -0.352], [0.016, 0.02, 0.01], O.eyes, 0);
    m.ball('#3a2018', [s * 0.135, 0, -0.325], [0.065, 0.016, 0.025], O.brows, 0, [0, s * 0.35, s * 0.18]);
  }
  const arc = new THREE.TorusGeometry(0.075, 0.014, 6, 14, Math.PI);
  m.add(arc, '#5a1f24', [0, 0.02, -0.327], [1, 0.7, 1], [0, 0, Math.PI], O.smile, 0);
  m.ball('#5a1524', [0, -0.02, -0.312], [0.088, 0.068, 0.028], O.shout, 0).ball('#ff7a80', [0, -0.052, -0.326], [0.055, 0.03, 0.02], O.shout, 0);
  m.add(new THREE.BoxGeometry(1, 1, 1), '#ffffff', [0, 0.022, -0.333], [0.11, 0.022, 0.016], [0, 0, 0], O.shout, 0);
  m.add(arc, '#5a1f24', [0, -0.05, -0.322], [0.85, 0.6, 1], [0, 0, 0], O.sad, 0);
  // Braços e pernas: tubos de um metro que o osso encolhe ou estica até a medida certa.
  for (const [ua, fa, ha, th, sh, ft, s] of [[O.uaL, O.faL, O.haL, O.thL, O.shL, O.ftL, -1], [O.uaR, O.faR, O.haR, O.thR, O.shR, O.ftR, 1]]) {
    m.add(limb, color, [0, 0, 0], [0.088, 0.8, 0.088], [0, 0, 0], ua).ball(color, [0, 0, 0], [0.092, 0.1, 0.092], ua, 1);
    m.add(limb, SKIN, [0, -0.6, 0], [0.066, 0.42, 0.066], [0, 0, 0], ua).add(limb, SKIN, [0, 0.02, 0], [0.066, 1, 0.066], [0, 0, 0], fa);
    m.ball(SKIN, [0, 0, 0], [0.1, 0.105, 0.095], ha).ball(SKIN, [-s * 0.075, 0.03, -0.04], [0.042, 0.055, 0.042], ha);
    m.add(limb, '#2b3350', [0, 0.04, 0], [0.112, 0.92, 0.112], [0, 0, 0], th).add(limb, SKIN, [0, -0.7, 0], [0.078, 0.32, 0.078], [0, 0, 0], th);
    m.add(limb, SKIN, [0, 0.02, 0], [0.075, 0.7, 0.075], [0, 0, 0], sh).add(limb, '#ffffff', [0, -0.55, 0], [0.086, 0.5, 0.086], [0, 0, 0], sh);
    m.ball('#ffffff', [0, 0, -0.05], [0.105, 0.085, 0.17], ft).ball(color, [0, 0.03, -0.02], [0.1, 0.075, 0.11], ft, 0);
    m.ball('#2b1420', [0, -0.055, -0.05], [0.108, 0.035, 0.175], ft, 0.5);
  }
  return m.build(true);
}

/** Número nas costas, colado na curva do tronco. */
function badge(text: string, color: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  Object.assign(g, { font: '900 104px "Arial Narrow", system-ui, sans-serif', textAlign: 'center', textBaseline: 'middle', fillStyle: color, strokeStyle: '#2b1420', lineWidth: 12, lineJoin: 'round' });
  g.strokeText(text, 64, 68);
  g.fillText(text, 64, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Pose: altura do quadril, inclinação e onde ficam mãos e pés, em metros a partir do chão do boneco. */
interface Shape { hip: number; lean: number; twist: number; tip: number; lx: number; ly: number; lz: number; rx: number; ry: number; rz: number; fl: number; hl: number; fr: number; hr: number; wide: number; nod: number }
const BASE: Shape = { hip: 0.4, lean: 0.12, twist: 0, tip: 0, lx: 0.4, ly: 0.5, lz: -0.12, rx: 0.4, ry: 0.5, rz: -0.12, fl: 0, hl: 0, fr: 0, hr: 0, wide: 0.17, nod: 0 };
const make = (p: Partial<Shape>): Shape => ({ ...BASE, ...p });
const both = (x: number, y: number, z: number) => ({ lx: x, ly: y, lz: z, rx: x, ry: y, rz: z });
const P = {
  pronto: make({ hip: 0.33, lean: 0.32, ...both(0.42, 0.62, -0.32), wide: 0.25 }),
  corre: make({ hip: 0.4, lean: 0.34, ...both(0.36, 0.66, -0.1), wide: 0.1 }),
  manchete1: make({ hip: 0.24, lean: 0.4, ...both(0.08, 0.5, -0.5), wide: 0.3, nod: 0.1 }),
  manchete2: make({ hip: 0.46, lean: 0.1, ...both(0.07, 1, -0.62), wide: 0.22 }),
  toque1: make({ hip: 0.28, lean: 0, ...both(0.4, 1.35, -0.34), wide: 0.22 }),
  toque2: make({ hip: 0.52, lean: -0.08, ...both(0.16, 2, -0.2), wide: 0.13 }),
  impulso: make({ hip: 0.2, lean: 0.55, ...both(0.42, 0.45, 0.42), wide: 0.2 }),
  sobe: make({ hip: 0.46, lean: -0.1, lx: 0.4, ly: 1.7, lz: -0.2, rx: 0.5, ry: 1.35, rz: 0.1, hl: 0, hr: 0.14, fr: 0.2, wide: 0.12 }),
  arma: make({ hip: 0.46, lean: -0.42, twist: -0.7, lx: 0.42, ly: 1.7, lz: -0.42, rx: 0.56, ry: 1.3, rz: 0.46, fl: 0.24, hl: 0.12, fr: 0.42, hr: 0.3, wide: 0.15 }),
  segue: make({ hip: 0.44, lean: 0.62, twist: 0.8, lx: 0.52, ly: 0.75, lz: 0.2, rx: 0.05, ry: 0.5, rz: -0.6, fl: -0.2, hl: 0.16, fr: -0.05, hr: 0.08, wide: 0.18 }),
  bloqueia: make({ hip: 0.48, lean: 0.05, ...both(0.2, 2.02, -0.24), fl: 0.14, hl: 0.08, fr: 0.2, hr: 0.12, wide: 0.13 }),
  mergulha: make({ hip: 0.42, lean: -0.1, tip: 1.32, ...both(0.14, 1.95, -0.2), fl: 0.22, hl: 0, fr: 0.05, hr: 0.05, wide: 0.15 }),
  levanta: make({ hip: 0.24, lean: 0.55, tip: 0.25, ...both(0.36, 0.2, -0.5), fl: -0.18, fr: 0.25, wide: 0.24 }),
  segura: make({ hip: 0.4, lean: 0.02, lx: 0.36, ly: 0.8, lz: -0.4, rx: 0.3, ry: 0.75, rz: -0.4, fl: -0.1, fr: 0.12 }),
  lanca: make({ hip: 0.43, lean: -0.3, twist: -0.6, lx: 0.4, ly: 1.75, lz: -0.35, rx: 0.56, ry: 1.25, rz: 0.42, fl: -0.18, fr: 0.18 }),
  festa: make({ hip: 0.44, lean: -0.15, ...both(0.52, 1.62, -0.05), wide: 0.2 }),
  triste: make({ hip: 0.33, lean: 0.4, ...both(0.32, 0.22, -0.2), nod: 0.5 }),
};
const KEYS = Object.keys(BASE) as (keyof Shape)[];

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const DOWN = new THREE.Vector3(0, -1, 0);

export class ToonAthlete {
  readonly root = new THREE.Group();
  private readonly rig = new THREE.Group();
  private readonly bones = Array.from({ length: 20 }, () => new THREE.Bone());
  private readonly now: Shape = { ...P.pronto };
  private readonly speed = Object.fromEntries(KEYS.map((k) => [k, 0])) as unknown as Shape;
  private readonly at = { x: Infinity, y: 0 };
  private readonly vel = { x: 0, y: 0 };
  private readonly trash: { dispose(): void }[] = [];
  private readonly rise: number;
  private readonly size: number;
  private ready: Shape = P.pronto;
  private face = 0;
  private gaze = { yaw: 0, pitch: 0 };
  private phase = 0;
  private run = 0;
  /** Achata (negativo) e estica (positivo). */
  private sq = 0;
  private sqV = 0;
  private flying = false;
  private last = '';
  private grab = 0;
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly goal = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();

  /** `size` fixa o tamanho; sem ele vale a altura do atleta no vôlei. */
  constructor(id: number, size?: number) {
    const look = LOOKS[id];
    this.rise = VOLEI.dive.time + VOLEI.dive.recover * TRAITS[id].dive.recover * 0.5;
    // Diferença de altura exagerada, para se ver de longe quem é quem.
    this.size = size ?? 1.1 * TRAITS[id].height ** 1.7;
    const { bones } = this;
    for (const [i, b] of bones.entries()) (i >= O.eyes ? bones[O.head] : this.rig).add(b);
    bones[O.eyes].position.y = -0.02;
    bones[O.brows].position.y = 0.075;
    for (const k of [O.smile, O.shout, O.sad]) bones[k].position.y = -0.17;
    this.root.add(this.rig);
    const g = shape(look.jersey);
    const skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()));
    const paint = toon({ vertexColors: true });
    const ink = outline();
    for (const [i, material] of [paint, ink].entries()) {
      const mesh = new THREE.SkinnedMesh(g, material);
      mesh.castShadow = i === 0;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      mesh.bind(skeleton, new THREE.Matrix4());
    }
    const map = badge(look.number, look.trim);
    const patch = new THREE.SphereGeometry(1, 12, 10, Math.PI * 1.5 - 0.75, 1.5, 0.95, 1.15);
    const back = new THREE.Mesh(patch, new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false }));
    back.scale.set(-0.234, 0.28, -0.2);
    (back.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
    back.position.y = 0.25;
    bones[O.torso].add(back);
    this.trash.push(g, paint, ink, map, patch, back.material as THREE.Material, skeleton);
  }

  prepare(kind: 'manchete' | 'levantamento' | 'ataque' | null) {
    this.ready = kind === 'manchete' ? P.manchete1 : kind === 'levantamento' ? P.toque1 : kind === 'ataque' ? P.impulso : P.pronto;
  }

  update(p: Athlete, mix: number, dt: number, clock: number, ballLeft: number, ball: { x: number; y: number; z: number }) {
    const x = p.prevX + (p.x - p.prevX) * mix;
    const y = p.prevY + (p.y - p.prevY) * mix;
    const z = p.prevZ + (p.z - p.prevZ) * mix;
    const front = p.side === 0 ? 0 : Math.PI;
    const pace = (rate: number) => 1 - Math.exp(-dt * rate);
    const placed = this.at.x === Infinity || Math.hypot(x - this.at.x, y - this.at.y) > 0.7;
    if (placed) this.vel.x = this.vel.y = 0;
    else if (dt > 0) {
      this.vel.x += ((x - this.at.x) / dt - this.vel.x) * pace(22);
      this.vel.y += ((y - this.at.y) / dt - this.vel.y) * pace(22);
    }
    this.at.x = x;
    this.at.y = y;
    const speed = Math.hypot(this.vel.x, this.vel.y);
    const ahead = p.side === 0 ? -this.vel.y : this.vel.y;
    const sideways = p.side === 0 ? this.vel.x : -this.vel.x;
    const near = ballLeft >= 0 && ballLeft < (this.ready === P.impulso ? 0.6 : 0.4);
    const air = z > 0.02;

    let turn = 0;
    if (p.pose === 'mergulho') turn = Math.atan2(p.side === 0 ? -p.diveX : p.diveX, p.side === 0 ? -p.diveY : p.diveY);
    else if (!air && p.pose === 'livre' && !near) turn = clamp(Math.atan2(-sideways, Math.max(ahead, 0) + 1.2), -1.25, 1.25) * clamp((speed - 0.6) / 2.4, 0, 1);
    else if (p.pose === 'manchete' || (near && this.ready === P.manchete1)) {
      const [bx, by] = [ball.x - x, ball.y - y];
      if (Math.hypot(bx, by) > 0.3 && Math.hypot(bx, by) < 5 && p.poseT < 0.12) turn = clamp(wrap(Math.atan2(-bx, -by) - front), -0.9, 0.9);
      else turn = this.face;
    }
    this.face = wrap(this.face + wrap(turn - this.face) * pace(p.pose === 'mergulho' ? 16 : 10));

    const [target, stiff, damp] = this.target(p, speed, ballLeft, near);
    if (placed) Object.assign(this.now, target);
    // Batida, saída do chão e queda dão um tranco na mola do corpo.
    if (p.pose !== this.last) {
      if (p.pose === 'manchete' || p.pose === 'levantamento') this.sqV += 3.2;
      if (p.pose === 'ataque' || p.pose === 'saque') this.sqV -= 3.4;
      this.last = p.pose;
    }
    if (air !== this.flying) { this.sqV += air ? 5.5 : -5; this.flying = air; }
    const crouch = air ? 0 : (near && this.ready === P.impulso ? -0.12 : 0) - p.charge * 0.2;
    const n = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      for (const k of KEYS) {
        this.speed[k] += ((target[k] - this.now[k]) * stiff * stiff - 2 * damp * stiff * this.speed[k]) * h;
        this.now[k] += this.speed[k] * h;
      }
      this.sqV += ((crouch - this.sq) * 260 - this.sqV * 15) * h;
      this.sq += this.sqV * h;
    }
    const s = { ...this.now };
    const idle = p.pose === 'livre' && speed < 0.5 && !near ? Math.sin(clock * 5 + p.id * 1.7) : 0;
    const party = p.pose === 'festa' ? Math.abs(Math.sin(clock * 6.5 + p.id * 0.8)) : 0;
    const tall = 1 + clamp(this.sq * JUICE.squash, -0.32, 0.32) + idle * 0.022 + (party ? (party - 0.45) * 0.14 : 0);

    // Cheio: treme de tanta força.
    const buzz = p.charge >= 1 && !air ? Math.sin(clock * 90) * 0.018 : 0;
    this.root.position.set(x + buzz, z * JUICE.jump + party * 0.45, y);
    this.root.rotation.y = front + this.face;
    this.root.scale.set(this.size / Math.sqrt(tall), this.size * tall, this.size / Math.sqrt(tall));
    const lying = clamp(s.tip / 1.32, 0, 1);
    this.rig.rotation.x = -s.tip;
    this.rig.position.set(0, lying * 0.14, lying * 0.8);

    // Passada pela distância andada: o pé de apoio acompanha o chão, sem patinar.
    this.run += ((!air && p.pose !== 'mergulho' ? clamp((speed - 0.5) / 1.2, 0, 1) : 0) - this.run) * pace(16);
    const half = (0.24 + speed * 0.028) * this.size;
    this.phase = (this.phase + (speed * dt) / (4 * half)) % 1;
    const c = Math.cos(this.root.rotation.y);
    const sn = Math.sin(this.root.rotation.y);
    const dir = speed > 0.2 ? { x: (this.vel.x * c - this.vel.y * sn) / speed, z: (this.vel.x * sn + this.vel.y * c) / speed } : { x: 0, z: -1 };
    const feet = [0, 1].map((i) => {
      const u = (this.phase + i * 0.5) % 1;
      const along = u < 0.5 ? 1 - u * 4 : -1 + (u - 0.5) * 4;
      return { x: (dir.x * along * half) / this.size, z: (dir.z * along * half) / this.size, y: u < 0.5 ? 0 : Math.sin((u - 0.5) * Math.PI * 2) * 0.2 };
    });
    s.hip += (Math.abs(Math.sin(this.phase * Math.PI * 2)) * 0.09 - 0.03) * this.run;
    const pump = Math.sin(this.phase * Math.PI * 2) * this.run * (p.pose === 'livre' && !near ? 1 : 0);
    s.lz += pump * 0.34;
    s.rz -= pump * 0.34;
    s.twist += pump * 0.25;
    if (party) { s.ly += party * 0.2; s.ry += party * 0.2; }

    // Tronco, cabeça e rosto
    const { bones } = this;
    this.q.setFromEuler(this.e.set(-s.lean, s.twist, 0, 'YXZ'));
    bones[O.torso].position.set(0, s.hip, 0);
    bones[O.torso].quaternion.copy(this.q);
    bones[O.shorts].position.set(0, s.hip, 0);
    bones[O.shorts].rotation.set(-s.lean * 0.4, s.twist * 0.4, 0);
    bones[O.head].position.copy(this.a.set(0, 0.76, 0).applyQuaternion(this.q)).y += s.hip;
    this.watch(p, s, ball, x, y, front, pace(14), lying);
    this.mood(p, clock, near);

    // No instante do toque a mão vai mesmo até a bola, esticando o braço se precisar.
    const reach = p.pose === 'livre' && ballLeft < 0 ? 1
      : (p.pose === 'manchete' || p.pose === 'levantamento' || p.pose === 'ataque' || p.pose === 'saque' || p.pose === 'mergulho') && p.poseT < 0.09 ? 1 : 0;
    this.grab += (reach - this.grab) * (reach ? pace(60) : pace(16));
    this.root.updateMatrixWorld(true);
    this.goal.set(ball.x, ball.z, ball.y);
    this.rig.worldToLocal(this.goal);
    const single = p.pose === 'ataque' || p.pose === 'saque';
    for (const [i, sign] of [-1, 1].entries()) {
      const [ua, fa, ha, th, sh, ft] = i === 0 ? [O.uaL, O.faL, O.haL, O.thL, O.shL, O.ftL] : [O.uaR, O.faR, O.haR, O.thR, O.shR, O.ftR];
      const shoulder = this.a.set(sign * 0.2, 0.4, 0).applyQuaternion(this.q);
      shoulder.y += s.hip;
      const hand = i === 0 ? this.b.set(-s.lx, s.ly, s.lz) : this.b.set(s.rx, s.ry, s.rz);
      if (this.grab > 0.01 && (!single || i === 1)) {
        const g = this.c.copy(this.goal);
        g.x += single ? 0 : sign * 0.11;
        g.y -= p.pose === 'manchete' || p.pose === 'mergulho' || p.pose === 'livre' ? 0.12 : 0.05;
        g.z += 0.08;
        g.sub(shoulder).clampLength(0, 1.35).add(shoulder);
        hand.lerp(g, this.grab);
      }
      this.limb(ua, fa, shoulder, hand, 0.26, this.d.set(sign * 0.7, -0.6, 0.35));
      bones[ha].position.copy(hand);
      const foot = feet[i];
      const [fz, fy] = i === 0 ? [s.fl, s.hl] : [s.fr, s.hr];
      const w = 1 - this.run;
      const ankle = this.b.set(sign * (s.wide * w + 0.11 * this.run) + foot.x * this.run, 0.1 + fy * w + foot.y * this.run, fz * w + foot.z * this.run);
      bones[ft].position.copy(ankle);
      bones[ft].rotation.set(-clamp(foot.y * 3 * this.run + fy * 3 + lying * 1.2, 0, 1.3), -sign * 0.2 * w, 0);
      const joint = this.a.set(sign * 0.115, s.hip - 0.02, 0);
      this.limb(th, sh, joint, ankle, 0.2, this.d.set(sign * 0.25, 0, -1));
    }
  }

  /** Dois segmentos do ombro à mão (ou do quadril ao pé); esticam quando o alvo está longe. */
  private limb(upper: number, lower: number, from: THREE.Vector3, to: THREE.Vector3, len: number, pole: THREE.Vector3) {
    const { bones } = this;
    const span = from.distanceTo(to);
    const seg = Math.max(len, span * 0.503);
    const bend = Math.sqrt(Math.max(0, seg * seg - (span * span) / 4));
    const line = this.c.copy(to).sub(from).divideScalar(span || 1);
    pole.addScaledVector(line, -pole.dot(line)).normalize();
    const mid = pole.multiplyScalar(bend).add(from).addScaledVector(line, span / 2);
    // Braço esticado afina um pouco, como borracha.
    const thin = clamp(Math.sqrt(len / seg), 0.72, 1);
    for (const [bone, a, b] of [[upper, from, mid], [lower, mid, to]] as const) {
      bones[bone].position.copy(a);
      bones[bone].quaternion.setFromUnitVectors(DOWN, this.goalDir.copy(b).sub(a).normalize());
      bones[bone].scale.set(thin, a.distanceTo(b), thin);
    }
  }
  private readonly goalDir = new THREE.Vector3();

  private watch(p: Athlete, s: Shape, ball: { x: number; y: number; z: number }, x: number, y: number, front: number, k: number, lying: number) {
    const flat = Math.hypot(ball.x - x, ball.y - y);
    const heading = flat > 0.3 ? Math.atan2(-(ball.x - x), -(ball.y - y)) : front + this.face;
    const sad = p.pose === 'triste';
    const yaw = sad ? 0 : clamp(wrap(heading - front - this.face), -0.95, 0.95);
    const up = sad ? 0 : clamp(Math.atan2(ball.z - this.root.position.y - 1.3, Math.max(0.6, flat)), -0.4, 0.75);
    this.gaze.yaw += (yaw - this.gaze.yaw) * k;
    this.gaze.pitch += (up - this.gaze.pitch) * k;
    this.bones[O.head].rotation.set(this.gaze.pitch * (1 - lying) + lying * 0.75 - s.nod, this.gaze.yaw, 0, 'YXZ');
  }

  /** Rosto por estado: calmo, esforço, comemoração e tristeza; pisca de vez em quando. */
  private mood(p: Athlete, clock: number, near: boolean) {
    const { bones } = this;
    const sad = p.pose === 'triste';
    const shout = p.pose === 'festa' || p.pose === 'ataque' || p.pose === 'saque' || p.pose === 'mergulho' || p.pose === 'bloqueio';
    const show = (bone: number, on: boolean) => bones[bone].scale.setScalar(on ? 1 : 0.0001);
    show(O.smile, !sad && !shout);
    show(O.shout, shout);
    show(O.sad, sad);
    const blink = (clock * 0.37 + p.id * 0.31) % 1 > 0.965;
    bones[O.eyes].scale.set(1, blink ? 0.1 : p.pose === 'festa' ? 1.12 : sad ? 0.7 : 1, 1);
    bones[O.brows].position.y = sad ? 0.07 : near || p.pose === 'salto' ? 0.055 : p.pose === 'festa' ? 0.105 : 0.085;
  }

  private target(p: Athlete, speed: number, ballLeft: number, near: boolean): [Shape, number, number] {
    switch (p.pose) {
      case 'manchete': return p.poseT < 0.2 ? [P.manchete2, 30, 0.55] : [P.pronto, 14, 0.7];
      case 'levantamento': return p.poseT < 0.24 ? [P.toque2, 32, 0.55] : [P.pronto, 13, 0.7];
      case 'salto': return p.poseT < 0.13 ? [P.sobe, 28, 0.7] : [P.arma, 20, 0.6];
      case 'ataque': case 'saque': return [P.segue, p.poseT < 0.09 ? 44 : 24, 0.6];
      case 'lancando': return [P.lanca, 15, 0.7];
      case 'bloqueio': return [P.bloqueia, 28, 0.6];
      case 'mergulho': return p.poseT < this.rise ? [P.mergulha, 22, 0.75] : [P.levanta, 13, 0.8];
      case 'festa': return [P.festa, 16, 0.5];
      case 'triste': return [P.triste, 6, 0.8];
      default:
    }
    if (ballLeft < 0) return [P.segura, 12, 0.7];
    if (near) return [this.ready, 19, 0.65];
    return speed > 0.9 ? [P.corre, 16, 0.7] : [P.pronto, 13, 0.65];
  }

  dispose() {
    this.trash.forEach((t) => t.dispose());
  }
}
