import * as THREE from 'three';
import type { Athlete } from '../../../shared/volei';
import { ANKLE, B, HIP, LOOKS, SCULPT, SHIN, THIGH, skeleton, type Look, type Piece } from './formas';

export { LOOKS };

/** Ângulos de cada junta, em radianos. Positivo leva o membro para a frente. */
interface Joints {
  /** Altura do quadril no ar ou no chão (só mergulho); em pé, quem manda são as pernas. */
  drop: number;
  lean: number; twist: number; side: number; pitch: number;
  armL: number; armR: number; outL: number; outR: number; elL: number; elR: number; wrL: number; wrR: number;
  legL: number; legR: number; spread: number; knL: number; knR: number;
}
const BASE: Joints = {
  drop: 0, lean: 0, twist: 0, side: 0, pitch: 0, armL: 0.1, armR: 0.1, outL: 0.14, outR: 0.14, elL: 0.3, elR: 0.3, wrL: 0, wrR: 0,
  legL: 0.05, legR: 0.05, spread: 0.08, knL: 0.1, knR: 0.1,
};
const pose = (p: Partial<Joints>): Joints => ({ ...BASE, ...p });
const POSES = {
  pronto: pose({ lean: 0.5, armL: 0.95, armR: 0.95, outL: 0.26, outR: 0.26, elL: 0.72, elR: 0.72, legL: 0.78, legR: 0.62, spread: 0.24, knL: 1.02, knR: 0.98 }),
  corre: pose({ lean: 0.3, armL: 0.1, armR: 0.1, outL: 0.16, outR: 0.16, elL: 1.5, elR: 1.5, legL: 0.22, legR: 0.22, spread: 0.03, knL: 0.35, knR: 0.35 }),
  manchete1: pose({ lean: 0.62, armL: 1.02, armR: 1.02, outL: -0.36, outR: -0.36, elL: 0.04, elR: 0.04, wrL: -0.35, wrR: -0.35, legL: 1.12, legR: 0.86, spread: 0.26, knL: 1.55, knR: 1.5 }),
  manchete2: pose({ lean: 0.24, armL: 1.62, armR: 1.62, outL: -0.36, outR: -0.36, elL: 0, elR: 0, wrL: -0.4, wrR: -0.4, legL: 0.5, legR: 0.34, spread: 0.24, knL: 0.62, knR: 0.6 }),
  toque1: pose({ lean: -0.04, armL: 2.35, armR: 2.35, outL: 0.42, outR: 0.42, elL: 1.5, elR: 1.5, wrL: -0.75, wrR: -0.75, legL: 0.66, legR: 0.4, spread: 0.18, knL: 1, knR: 0.86 }),
  toque2: pose({ lean: -0.06, armL: 2.92, armR: 2.92, outL: 0.16, outR: 0.16, elL: 0.12, elR: 0.12, wrL: 0.35, wrR: 0.35, legL: 0.08, legR: -0.06, spread: 0.12, knL: 0.05, knR: 0.12 }),
  /** Passada final: agacha com os braços para trás. */
  impulso: pose({ lean: 0.72, armL: -1.05, armR: -1.05, outL: 0.24, outR: 0.24, elL: 0.12, elR: 0.12, legL: 1.12, legR: 0.8, spread: 0.12, knL: 1.45, knR: 1.32 }),
  sobe: pose({ lean: -0.05, armL: 2.6, armR: 2.3, outL: 0.2, outR: 0.35, elL: 0.3, elR: 0.7, legL: 0.05, legR: -0.12, spread: 0.08, knL: 0.2, knR: 0.35 }),
  arma: pose({ lean: -0.36, twist: -0.75, side: -0.14, armL: 2.5, armR: 2.35, outL: 0.12, outR: 0.86, elL: 0.16, elR: 2.05, wrL: 0, wrR: -0.5, legL: -0.18, legR: -0.5, spread: 0.12, knL: 0.95, knR: 1.5 }),
  bate: pose({ lean: 0.2, twist: 0.5, side: 0.2, armL: 0.7, armR: 2.75, outL: 0.4, outR: 0.12, elL: 1.35, elR: 0.05, wrR: 0.5, legL: 0.5, legR: 0.3, spread: 0.12, knL: 0.45, knR: 0.7 }),
  /** Depois da batida o braço cruza o corpo. */
  segue: pose({ lean: 0.62, twist: 0.8, side: 0.12, armL: 0.1, armR: 0.95, outL: 0.55, outR: -0.35, elL: 1.1, elR: 0.35, wrR: 0.9, legL: 0.5, legR: 0.42, spread: 0.13, knL: 0.5, knR: 0.6 }),
  largada: pose({ lean: 0.05, twist: 0.15, armL: 1.3, armR: 2.85, outL: 0.4, outR: 0.05, elL: 1.2, elR: 0.35, wrR: 0.85, legL: 0.1, legR: -0.1, spread: 0.12, knL: 0.6, knR: 0.8 }),
  bloqueia: pose({ lean: 0.1, armL: 2.9, armR: 2.9, outL: 0.12, outR: 0.12, elL: 0.03, elR: 0.03, wrL: 0.5, wrR: 0.5, legL: 0.12, legR: 0.05, spread: 0.1, knL: 0.32, knR: 0.42 }),
  mergulha: pose({ drop: 0.72, lean: -0.12, pitch: 1.42, armL: 2.75, armR: 2.75, outL: 0.05, outR: 0.05, elL: 0.1, elR: 0.1, wrL: 0.3, wrR: 0.3, legL: -0.25, legR: 0.05, spread: 0.16, knL: 0.55, knR: 0.95 }),
  levanta: pose({ drop: 0.42, lean: 0.5, pitch: 0.55, armL: 1.15, armR: 1.35, outL: 0.25, outR: 0.25, elL: 0.35, elR: 0.35, wrL: -1, wrR: -1, legL: 1.5, legR: 0.1, spread: 0.2, knL: 2, knR: 1.5 }),
  segura: pose({ lean: 0.08, twist: -0.12, armL: 1.12, armR: 0.95, outL: -0.1, outR: -0.12, elL: 0.72, elR: 0.85, legL: 0.3, legR: -0.16, spread: 0.12, knL: 0.22, knR: 0.12 }),
  lanca: pose({ lean: -0.2, twist: -0.6, side: -0.1, armL: 2.8, armR: 2.2, outL: 0.05, outR: 0.8, elL: 0.05, elR: 1.8, wrL: -0.3, legL: 0.42, legR: -0.3, spread: 0.12, knL: 0.2, knR: 0.42 }),
  festa1: pose({ lean: -0.16, armL: 2.75, armR: 2.85, outL: 0.4, outR: 0.4, elL: 0.3, elR: 0.3, legL: 0.05, legR: -0.05, spread: 0.18, knL: 0.08, knR: 0.12 }),
  festa2: pose({ lean: 0.18, twist: 0.28, armL: 1.5, armR: 2.2, outL: 0.35, outR: 0.3, elL: 1.9, elR: 1.7, legL: 0.72, legR: 0.55, spread: 0.2, knL: 1.1, knR: 1 }),
  triste: pose({ lean: 0.55, armL: 0.62, armR: 0.62, outL: 0.24, outR: 0.24, elL: 0.35, elR: 0.35, legL: 0.42, legR: 0.4, spread: 0.2, knL: 0.55, knR: 0.55 }),
};
const KEYS = Object.keys(BASE) as (keyof Joints)[];

/** Costas com número e frente com faixa, desenhadas uma vez por atleta. */
function shirtTexture(look: Look) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = look.jersey;
  g.fillRect(0, 0, 1024, 512);
  // Trama leve do tecido
  for (let y = 0; y < 512; y += 4) { g.fillStyle = y % 8 ? '#00000005' : '#ffffff05'; g.fillRect(0, y, 1024, 2); }
  for (const half of [0, 512]) {
    // Recorte diagonal nas laterais
    g.fillStyle = look.trim;
    g.globalAlpha = 0.92;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(half + 256 + s * 128, 512);
      g.quadraticCurveTo(half + 256 + s * 150, 330, half + 256 + s * 256, 200);
      g.lineTo(half + 256 + s * 256, 232);
      g.quadraticCurveTo(half + 256 + s * 172, 350, half + 256 + s * 150, 512);
      g.fill();
    }
    g.globalAlpha = 1;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.fillStyle = look.trim;
    if (half) {
      g.font = '900 190px "Arial Narrow", system-ui, sans-serif';
      g.fillText(look.number, half + 256, 262);
    } else {
      g.font = '900 78px "Arial Narrow", system-ui, sans-serif';
      g.fillText(look.number, half + 256, 205);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Projeta a estampa na frente e nas costas; cada triângulo fica inteiro de um lado. */
function projectShirt(geo: THREE.BufferGeometry) {
  const flat = geo.toNonIndexed();
  geo.dispose();
  const p = flat.attributes.position;
  const n = flat.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    const back = n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2) > 0;
    for (let k = i; k < i + 3; k++) {
      // De frente, a direita do atleta aparece à esquerda; nas costas, não.
      const u = Math.min(0.995, Math.max(0.005, 0.5 + (back ? p.getX(k) : -p.getX(k)) / 0.5));
      uv[k * 2] = u * 0.5 + (back ? 0.5 : 0);
      uv[k * 2 + 1] = Math.min(0.99, Math.max(0.01, (p.getY(k) - 0.93) / 0.62));
    }
  }
  flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return flat;
}

interface Packed { counts: [string, number, number][][]; data: string }
let bodies: Piece[][] = [];

/** Carrega os corpos já esculpidos (gravados por scripts/atletas.ts). */
export async function loadBodies() {
  if (bodies.length) return;
  const { counts, data } = (await import('./corpos.json')).default as unknown as Packed;
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  let at = 0;
  const take = <T,>(Type: new (b: ArrayBuffer, o: number, n: number) => T, size: number, n: number) => {
    const a = new Type(bytes.buffer, at, n);
    at += Math.ceil((n * size) / 4) * 4;
    return a;
  };
  bodies = counts.map((list) => list.map(([kind, points, corners]) => {
    const geometry = new THREE.BufferGeometry();
    // Posição em décimos de milímetro.
    const position = Float32Array.from(take(Int16Array, 2, points * 3), (v) => v / 10000);
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(take(Int8Array, 1, points * 4), 4, true));
    geometry.setAttribute('color', new THREE.BufferAttribute(take(Uint8Array, 1, points * 4), 4, true));
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(take(Uint8Array, 1, points * 4), 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(take(Uint8Array, 1, points * 4), 4, true));
    geometry.setIndex(new THREE.BufferAttribute(take(Uint16Array, 2, corners), 1));
    return { kind: kind as Piece['kind'], geometry: kind === 'shirt' ? projectShirt(geometry) : geometry };
  }));
}

/** Relevo fino calculado no próprio corpo: dobras no pano, poros na pele. */
function relief(material: THREE.MeshStandardMaterial, scale: number, depth: number) {
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBody;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBody = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vBody;
      float fold(vec3 p) {
        p += 0.6 * sin(p.yzx * 1.7 + 1.3);
        return sin(p.x + sin(p.y * 1.3)) * sin(p.y * 0.7 + sin(p.z * 1.1)) + 0.5 * sin(p.z * 2.1 + p.x) * sin(p.y * 1.9);
      }`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        float h = fold(vBody * ${scale.toFixed(1)}) * ${depth.toFixed(4)};
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
        vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
        float det = dot(dx, r1);
        vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
        normal = normalize(abs(det) * normal - grad);
      }`);
  };
  material.customProgramCacheKey = () => `${scale}/${depth}`;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Atleta feito em código; será trocado pelo modelo do Gemini quando ele chegar. */
export class AthleteModel {
  readonly root = new THREE.Group();
  private readonly bones: THREE.Bone[];
  private readonly rest: THREE.Vector3[];
  private readonly now: Joints = { ...POSES.pronto };
  private readonly speed = Object.fromEntries(KEYS.map((k) => [k, 0])) as unknown as Joints;
  private readonly materials: THREE.MeshStandardMaterial[] = [];
  private readonly texture: THREE.Texture;
  private stride = 0;
  private face = 0;
  private gaze = { yaw: 0, pitch: 0 };
  /** Joelhos que cedem no pouso e voltam. */
  private squash = 0;
  private squashV = 0;
  private wasZ = 0;
  private tail = { x: 0, v: 0 };

  constructor(id: number) {
    const look = LOOKS[id];
    const parts = bodies[id];
    this.bones = skeleton(look);
    this.rest = this.bones.map((b) => b.position.clone());
    this.root.add(this.bones[B.hip]);
    this.root.scale.setScalar(look.height);
    // O esqueleto precisa estar na pose em que o corpo foi esculpido na hora de ligar os dois.
    for (const [s, arm, leg] of [[-1, B.armL, B.legL], [1, B.armR, B.legR]]) {
      this.bones[arm].rotation.z = s * SCULPT.arm;
      this.bones[leg].rotation.z = s * SCULPT.leg;
    }
    this.bones[B.hip].updateMatrixWorld(true);
    const bind = new THREE.Skeleton(this.bones, this.bones.map((b) => {
      // Sem a escala da raiz.
      const m = new THREE.Matrix4();
      for (let o: THREE.Object3D | null = b; o && o !== this.root; o = o.parent) { o.updateMatrix(); m.premultiply(o.matrix); }
      return m.invert();
    }));
    this.texture = shirtTexture(look);
    const make = {
      skin: () => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52 }); relief(m, 330, 0.00006); return m; },
      shirt: () => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: this.texture, roughness: 0.78 }); relief(m, 21, 0.005); return m; },
      cloth: () => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }); relief(m, 34, 0.0016); return m; },
      hair: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }),
    };
    for (const { geometry, kind } of parts) {
      const material = make[kind]();
      this.materials.push(material);
      const mesh = new THREE.SkinnedMesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      mesh.bind(bind, new THREE.Matrix4());
    }
  }

  /** Atualiza posição e pose a partir da simulação. `ball` é para onde ele olha. */
  update(p: Athlete, mix: number, dt: number, clock: number, ballLeft: number, ball: { x: number; y: number; z: number }) {
    const x = p.prevX + (p.x - p.prevX) * mix;
    const y = p.prevY + (p.y - p.prevY) * mix;
    const z = p.prevZ + (p.z - p.prevZ) * mix;
    this.root.position.set(x, z, y);
    const front = p.side === 0 ? 0 : Math.PI;
    const speed = Math.hypot(p.vx, p.vy);
    const ahead = p.side === 0 ? -p.vy : p.vy;
    const sideways = p.side === 0 ? p.vx : -p.vx;
    const free = p.pose === 'livre' && z < 0.02;

    // Corre virado para onde vai; devagar, desloca de lado sem tirar os olhos da rede.
    let turn = 0;
    if (p.pose === 'mergulho') turn = Math.atan2(p.side === 0 ? -p.diveX : p.diveX, p.side === 0 ? -p.diveY : p.diveY);
    else if (free && speed > 1) turn = Math.atan2(-sideways, Math.max(ahead, -speed * 0.35) + 1.1) * Math.min(1, speed / 3.6);
    this.face += wrap(turn - this.face) * (1 - Math.exp(-dt * (p.pose === 'mergulho' ? 26 : 10)));
    this.root.rotation.y = front + this.face;

    const [target, stiff, damp] = this.target(p, speed, clock, ballLeft, z);
    // Mola em vez de deslizar: o corpo ganha peso e passa um pouco do ponto antes de assentar.
    const steps = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      for (const k of KEYS) {
        this.speed[k] += ((target[k] - this.now[k]) * stiff * stiff - 2 * damp * stiff * this.speed[k]) * h;
        this.now[k] += this.speed[k] * h;
      }
      this.squashV += (-this.squash * 210 - this.squashV * 21) * h;
      this.squash += this.squashV * h;
    }
    if (this.wasZ > 0.03 && z <= 0.03) this.squashV += clamp(3 + this.wasZ * 40, 3, 9);
    this.wasZ = z > 0.03 ? Math.max(z, -p.vz * 0.03) : 0;

    const j = { ...this.now };
    if (dt === 0 && clock === 0) Object.assign(j, target);
    let bob = 0;
    if (free && speed > 0.35) this.run(j, speed, ahead, dt, clock);
    else if (free) {
      // Parado, troca o peso de perna e respira.
      const sway = Math.sin(clock * 2.6 + p.id * 1.7);
      const breath = Math.sin(clock * 1.9 + p.id);
      j.side += sway * 0.035;
      j.knL += sway * 0.1;
      j.knR -= sway * 0.1;
      j.lean += breath * 0.018;
      j.armL += breath * 0.03;
      j.armR += Math.sin(clock * 1.9 + p.id + 0.4) * 0.03;
    }
    const give = Math.max(-0.12, this.squash * 2.6);
    j.knL = clamp(j.knL + give * 2, 0, 2.3);
    j.knR = clamp(j.knR + give * 2, 0, 2.3);
    j.legL += give;
    j.legR += give;
    j.lean += give * 0.55;
    if (p.pose === 'festa') bob = Math.abs(Math.sin(clock * 6.5 + p.id)) * 0.16;

    this.apply(j, z, bob, speed, p);
    this.watch(j, p, ball, x, y, z, dt, front);
  }

  /** Passada: a perna que vem à frente dobra o joelho, a que apoia estende; ombros giram contra o quadril. */
  private run(j: Joints, speed: number, ahead: number, dt: number, clock: number) {
    const dir = ahead < -0.6 && Math.abs(this.face) < 0.9 ? -1 : 1;
    const amp = clamp(speed / 5, 0.25, 1.1);
    this.stride = (this.stride + dt * (5.5 + speed * 1.75) * dir) % (Math.PI * 2);
    const s = Math.sin(this.stride);
    const c = Math.cos(this.stride) * dir;
    j.legL += s * 0.82 * amp;
    j.legR -= s * 0.82 * amp;
    const swing = (v: number) => Math.max(0, v) ** 1.3;
    j.knL += swing(c) * 1.45 * amp + swing(-s) * 0.12;
    j.knR += swing(-c) * 1.45 * amp + swing(s) * 0.12;
    j.armL -= s * 0.8 * amp;
    j.armR += s * 0.8 * amp;
    j.elL += -s * 0.3 * amp;
    j.elR += s * 0.3 * amp;
    j.twist += s * 0.24 * amp;
    j.side += Math.cos(this.stride) * 0.05 * amp;
    j.lean += Math.sin(this.stride * 2 + clock * 0) * 0.03 * amp;
  }

  private apply(j: Joints, z: number, bob: number, speed: number, p: Athlete) {
    const b = this.bones;
    b[B.spine].rotation.set(-j.lean * 0.5, j.twist * 0.35, -j.side * 0.5);
    b[B.chest].rotation.set(-j.lean * 0.5, j.twist * 0.65, -j.side * 0.5);
    for (const [i, arm, fore, hand] of [[0, B.armL, B.foreL, B.handL], [1, B.armR, B.foreR, B.handR]]) {
      const s = i === 0 ? -1 : 1;
      const [up, out, el, wr] = i === 0 ? [j.armL, j.outL, j.elL, j.wrL] : [j.armR, j.outR, j.elR, j.wrR];
      b[arm].rotation.set(up, 0, s * out, 'ZXY');
      // Braço no alto leva o ombro junto.
      const high = clamp((up - 1.2) / 1.6, 0, 1);
      b[arm].position.copy(this.rest[arm]);
      b[arm].position.y += high * 0.045;
      b[arm].position.x -= s * high * 0.028;
      b[fore].rotation.set(el, 0, 0);
      b[hand].rotation.set(0, 0, -s * wr * 0.2);
      // A palma vira para a frente quando o braço sobe.
      b[fore].rotation.y = s * high * 1.2;
      if (Math.abs(wr) > 0.01) b[hand].rotation.z += -s * wr * 0.8 * high;
    }
    const legs = [[0, B.legL, B.shinL, B.footL], [1, B.legR, B.shinR, B.footR]];
    let reach = 0;
    const air = z > 0.03 || j.pitch > 0.35;
    for (const [i, leg, shin, foot] of legs) {
      const s = i === 0 ? -1 : 1;
      const hip = i === 0 ? j.legL : j.legR;
      const knee = i === 0 ? j.knL : j.knR;
      b[leg].rotation.set(hip, 0, s * j.spread, 'ZXY');
      b[shin].rotation.set(-knee, 0, 0);
      const flat = knee - hip;
      // No ar a ponta cai; correndo, o pé de trás empurra com a ponta.
      const push = !air && speed > 1.2 ? -clamp(-hip * 1.1, 0, 0.7) - clamp(knee - 1, 0, 0.8) * 0.5 : 0;
      b[foot].rotation.set(air ? -0.75 : flat + push, 0, -s * j.spread * 0.8);
      const tip = push < 0 ? Math.sin(-push) * 0.12 : 0;
      reach = Math.max(reach, Math.cos(j.spread) * (THIGH * Math.cos(hip) + SHIN * Math.cos(hip - knee)) + tip);
    }
    // O pé mais baixo encosta no chão: a altura do quadril sai das pernas.
    const lying = clamp(j.pitch / 1.2, 0, 1);
    const stand = 0.04 + reach + ANKLE;
    const h = z > 0.03 ? Math.max(stand, 0.86) : stand;
    b[B.hip].position.set(0, (h + bob) * (1 - lying) + (HIP - j.drop) * lying, 0);
    b[B.hip].rotation.set(-j.pitch, -j.twist * 0.3, 0);
    void p;
  }

  /** Cabeça acompanha a bola, dentro do que o pescoço aguenta. */
  private watch(j: Joints, p: Athlete, ball: { x: number; y: number; z: number }, x: number, y: number, z: number, dt: number, front: number) {
    const [dx, dz] = [ball.x - x, ball.y - y];
    const flat = Math.hypot(dx, dz);
    const heading = flat > 0.25 ? Math.atan2(-dx, -dz) : front + this.face;
    const sad = p.pose === 'triste';
    const yaw = sad ? 0 : clamp(wrap(heading - front - this.face - j.twist * 0.7), -1.1, 1.1);
    const up = sad ? -0.5 : clamp(Math.atan2(ball.z - z - 1.62, Math.max(0.6, flat)), -0.6, 0.95);
    const k = 1 - Math.exp(-dt * 13);
    this.gaze.yaw += (yaw - this.gaze.yaw) * k;
    this.gaze.pitch += (up - this.gaze.pitch) * k;
    this.bones[B.head].rotation.set(clamp(this.gaze.pitch + j.lean * 0.85 + j.pitch * 0.55, -0.6, 0.95), this.gaze.yaw, 0, 'YXZ');
    // Rabo de cavalo com inércia
    const want = clamp(Math.hypot(p.vx, p.vy) * 0.13 - p.vz * 0.16 - j.lean * 0.3, -0.7, 1.6);
    const h = Math.min(dt, 0.03);
    this.tail.v += ((want - this.tail.x) * 90 - this.tail.v * 9) * h;
    this.tail.x += this.tail.v * h;
    this.bones[B.tail].rotation.set(-this.tail.x, 0, Math.sin(this.stride) * 0.18 * Math.min(1, Math.hypot(p.vx, p.vy) / 3));
  }

  /** Pose que ele busca, com que força e com quanto amortecimento. */
  private target(p: Athlete, speed: number, clock: number, ballLeft: number, z: number): [Joints, number, number] {
    switch (p.pose) {
      case 'manchete': return p.poseT < 0.2 ? [POSES.manchete2, 30, 0.75] : [POSES.pronto, 13, 0.85];
      case 'levantamento': return p.poseT < 0.24 ? [POSES.toque2, 32, 0.8] : [POSES.pronto, 12, 0.85];
      case 'salto': return p.poseT < 0.13 ? [POSES.sobe, 26, 0.8] : [POSES.arma, 19, 0.75];
      case 'ataque': return p.poseT < 0.09 ? [p.aimY < -0.55 ? POSES.largada : POSES.bate, 52, 0.85] : [p.aimY < -0.55 ? POSES.largada : POSES.segue, 22, 0.8];
      case 'saque': return p.poseT < 0.09 ? [POSES.bate, 52, 0.85] : [POSES.segue, 20, 0.8];
      case 'lancando': return [POSES.lanca, 13, 0.85];
      case 'bloqueio': return [POSES.bloqueia, 24, 0.8];
      case 'mergulho': return p.poseT < 0.62 ? [POSES.mergulha, 24, 0.85] : [POSES.levanta, 11, 0.9];
      case 'festa': return [Math.sin(clock * 6.5 + p.id) ** 2 > 0.3 ? POSES.festa1 : POSES.festa2, 14, 0.75];
      case 'triste': return [POSES.triste, 5, 1];
      default:
    }
    if (ballLeft < 0) return [POSES.segura, 11, 0.85];
    // Já arma o gesto quando a bola está chegando.
    if (z < 0.03 && ballLeft < (this.ready === POSES.impulso ? 0.75 : 0.45)) return [this.ready, 17, 0.8];
    if (speed > 0.9) return [POSES.corre, 14, 0.85];
    return [POSES.pronto, 11, 0.8];
  }

  /** Gesto preparado para o próximo toque; definido por quem conhece o plano. */
  private ready: Joints = POSES.pronto;
  prepare(kind: 'manchete' | 'levantamento' | 'ataque' | null) {
    this.ready = kind === 'manchete' ? POSES.manchete1 : kind === 'levantamento' ? POSES.toque1 : kind === 'ataque' ? POSES.impulso : POSES.pronto;
  }

  /** O corpo esculpido fica guardado para a próxima partida; só o que é desta sai da memória. */
  dispose() {
    this.materials.forEach((m) => m.dispose());
    this.texture.dispose();
  }
}
