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
  corre: pose({ lean: 0.3, armL: 0.1, armR: 0.1, outL: 0.16, outR: 0.16, elL: 1.5, elR: 1.5, legL: 0.3, legR: 0.3, spread: 0.03, knL: 0.55, knR: 0.55 }),
  manchete1: pose({ lean: 0.62, armL: 1.02, armR: 1.02, outL: -0.36, outR: -0.36, elL: 0.04, elR: 0.04, wrL: -0.35, wrR: -0.35, legL: 1.12, legR: 0.86, spread: 0.26, knL: 1.55, knR: 1.5 }),
  manchete2: pose({ lean: 0.24, armL: 1.62, armR: 1.62, outL: -0.36, outR: -0.36, elL: 0, elR: 0, wrL: -0.4, wrR: -0.4, legL: 0.5, legR: 0.34, spread: 0.24, knL: 0.62, knR: 0.6 }),
  toque1: pose({ lean: -0.04, armL: 2.35, armR: 2.35, outL: 0.12, outR: 0.12, elL: 1.5, elR: 1.5, wrL: -0.75, wrR: -0.75, legL: 0.66, legR: 0.4, spread: 0.18, knL: 1, knR: 0.86 }),
  toque2: pose({ lean: -0.06, armL: 2.92, armR: 2.92, outL: -0.03, outR: -0.03, elL: 0.12, elR: 0.12, wrL: 0.35, wrR: 0.35, legL: 0.08, legR: -0.06, spread: 0.12, knL: 0.05, knR: 0.12 }),
  /** Passada final: agacha com os braços para trás. */
  impulso: pose({ lean: 0.72, armL: -1.05, armR: -1.05, outL: 0.24, outR: 0.24, elL: 0.12, elR: 0.12, legL: 1.12, legR: 0.8, spread: 0.12, knL: 1.45, knR: 1.32 }),
  sobe: pose({ lean: -0.05, armL: 2.6, armR: 2.3, outL: 0.2, outR: 0.35, elL: 0.3, elR: 0.7, legL: 0.05, legR: -0.12, spread: 0.08, knL: 0.2, knR: 0.35 }),
  arma: pose({ lean: -0.36, twist: -0.75, side: -0.14, armL: 2.5, armR: 2.35, outL: 0.12, outR: 0.86, elL: 0.16, elR: 2.05, wrL: 0, wrR: -0.5, legL: -0.18, legR: -0.5, spread: 0.12, knL: 0.95, knR: 1.5 }),
  bate: pose({ lean: 0.2, twist: 0.5, side: 0.2, armL: 0.7, armR: 2.75, outL: 0.4, outR: 0.12, elL: 1.35, elR: 0.05, wrR: 0.5, legL: 0.5, legR: 0.3, spread: 0.12, knL: 0.45, knR: 0.7 }),
  /** Depois da batida o braço cruza o corpo. */
  segue: pose({ lean: 0.62, twist: 0.8, side: 0.12, armL: 0.1, armR: 0.95, outL: 0.55, outR: -0.35, elL: 1.1, elR: 0.35, wrR: 0.9, legL: 0.5, legR: 0.42, spread: 0.13, knL: 0.5, knR: 0.6 }),
  largada: pose({ lean: 0.05, twist: 0.15, armL: 1.3, armR: 2.85, outL: 0.4, outR: 0.05, elL: 1.2, elR: 0.35, wrR: 0.85, legL: 0.1, legR: -0.1, spread: 0.12, knL: 0.6, knR: 0.8 }),
  bloqueia: pose({ lean: 0.1, armL: 2.9, armR: 2.9, outL: 0.02, outR: 0.02, elL: 0.03, elR: 0.03, wrL: 0.5, wrR: 0.5, legL: 0.12, legR: 0.05, spread: 0.1, knL: 0.32, knR: 0.42 }),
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

interface Foot { x: number; y: number; u: number; lift: number; yaw: number; fromX: number; fromY: number }

/** Atleta feito em código; será trocado pelo modelo do Gemini quando ele chegar. */
export class AthleteModel {
  readonly root = new THREE.Group();
  private readonly bones: THREE.Bone[];
  private readonly rest: THREE.Vector3[];
  private readonly now: Joints = { ...POSES.pronto };
  private readonly speed = Object.fromEntries(KEYS.map((k) => [k, 0])) as unknown as Joints;
  private readonly materials: THREE.MeshStandardMaterial[] = [];
  private readonly texture: THREE.Texture;
  /** Pés presos na quadra: posição, e `u` de 0 a 1 enquanto estão no ar (-1 apoiado). */
  private readonly feet: Foot[] = [0, 1].map(() => ({ x: 0, y: 0, u: -1, lift: 0, yaw: 0, fromX: 0, fromY: 0 }));
  private readonly at = { x: Infinity, y: 0 };
  private readonly vel = { x: 0, y: 0 };
  private phase = 0;
  private moving = false;
  /** Quanto as pernas obedecem ao chão (1) ou só à pose (0, no ar). */
  private ground = 1;
  private air = 0;
  private swing = 0;
  private calm = 0;
  private bob = 0;
  private fall = 0;
  private readonly v1 = new THREE.Vector3();
  private readonly v2 = new THREE.Vector3();
  private readonly q1 = new THREE.Quaternion();
  private readonly q2 = new THREE.Quaternion();
  private readonly q3 = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private face = 0;
  private gaze = { yaw: 0, pitch: 0 };
  /** Joelhos que cedem no pouso e voltam. */
  private squash = 0;
  private squashV = 0;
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
    const front = p.side === 0 ? 0 : Math.PI;
    const pace = (rate: number) => 1 - Math.exp(-dt * rate);

    // Velocidade medida no que se vê: já inclui câmera lenta e correções da rede.
    const jump = Math.hypot(x - this.at.x, y - this.at.y);
    const placed = this.at.x === Infinity || jump > 0.7;
    if (!placed && dt > 0) {
      this.vel.x += ((x - this.at.x) / dt - this.vel.x) * pace(22);
      this.vel.y += ((y - this.at.y) / dt - this.vel.y) * pace(22);
    } else if (placed) this.vel.x = this.vel.y = 0;
    this.at.x = x;
    this.at.y = y;
    const speed = Math.hypot(this.vel.x, this.vel.y);
    const ahead = p.side === 0 ? -this.vel.y : this.vel.y;
    const sideways = p.side === 0 ? this.vel.x : -this.vel.x;
    const ground = z < 0.02 && p.pose !== 'mergulho';
    const near = ballLeft >= 0 && ballLeft < (this.ready === POSES.impulso ? 0.75 : 0.45);

    // Corre virado para onde vai; recuando ou perto do toque, fica de frente para a rede.
    let turn = 0;
    if (p.pose === 'mergulho') turn = Math.atan2(p.side === 0 ? -p.diveX : p.diveX, p.side === 0 ? -p.diveY : p.diveY);
    else if (ground && p.pose === 'livre' && !near) turn = clamp(Math.atan2(-sideways, Math.max(ahead, 0) + 1.2), -1.25, 1.25) * clamp((speed - 0.6) / 2.4, 0, 1);
    else if ((near && this.ready === POSES.manchete1) || (p.pose === 'manchete' && p.poseT < 0.12)) {
      // Bola ao lado: gira o corpo para ela.
      const [bx, by] = [ball.x - x, ball.y - y];
      if (Math.hypot(bx, by) > 0.3 && Math.hypot(bx, by) < 5) turn = clamp(wrap(Math.atan2(-bx, -by) - front), -0.9, 0.9);
    } else if (p.pose === 'manchete') turn = this.face;
    this.face = wrap(this.face + wrap(turn - this.face) * pace(p.pose === 'mergulho' ? 15 : 9));
    this.root.position.set(x, z, y);
    this.root.rotation.y = front + this.face;

    const [target, stiff, damp] = this.target(p, speed, clock, ballLeft, near);
    if (placed) Object.assign(this.now, target);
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
    if (this.fall > 0 && z < 0.02) { this.squashV += clamp(this.fall * 0.5, 0.8, 2.6); this.fall = 0; }
    if (z >= 0.02) this.fall = Math.max(0.01, -p.vz);

    const j = { ...this.now };
    // Parado, troca o peso de perna e respira.
    this.calm += ((ground && p.pose === 'livre' && speed < 0.5 && !near ? 1 : 0) - this.calm) * pace(5);
    const sway = Math.sin(clock * 2.6 + p.id * 1.7) * this.calm;
    const breath = Math.sin(clock * 1.9 + p.id) * this.calm;
    j.side += sway * 0.04;
    j.lean += breath * 0.018;
    j.armL += breath * 0.03;
    j.armR += breath * 0.035;
    const give = Math.max(-0.1, this.squash * 2.6);
    for (const k of ['knL', 'knR'] as const) j[k] = clamp(j[k] + give * 2, 0, 2.2);
    j.legL += give;
    j.legR += give;
    j.lean += give * 0.4;

    this.air += ((z >= 0.02 ? 1 : 0) - this.air) * pace(18);
    // Só pisa de novo depois de erguer o corpo do mergulho.
    const stands = ground && this.now.pitch < 0.4;
    this.ground = placed ? (stands ? 1 : 0) : this.ground + ((stands ? 1 : 0) - this.ground) * pace(stands ? 13 : 20);
    const rest = this.stance(j, x, y, speed);
    this.step(rest, speed, dt, stands, placed);
    // Braços e tronco balançam contra as pernas, medidos nos próprios pés.
    this.swing += ((p.pose === 'livre' && ground && !near ? clamp((speed - 0.6) / 1.6, 0, 1) : 0) - this.swing) * pace(12);
    const [dx, dy] = speed > 0.3 ? [this.vel.x / speed, this.vel.y / speed] : [0, 0];
    const split = clamp(((this.feet[0].x - this.feet[1].x) * dx + (this.feet[0].y - this.feet[1].y) * dy) * 0.95, -1, 1) * this.swing;
    j.armL -= split * 0.95;
    j.armR += split * 0.95;
    j.elL -= split * 0.3;
    j.elR += split * 0.3;
    j.twist += split * 0.3;
    j.lean -= Math.max(0, this.gaze.pitch) * 0.22;

    this.upper(j);
    this.legs(j, rest);
    this.watch(j, p, ball, x, y, z, dt, front);
  }

  /** Onde a pose quer os pés, no chão, e a altura do quadril que ela pede. */
  private stance(j: Joints, x: number, y: number, speed: number) {
    const fore = (hip: number, knee: number) => THIGH * Math.sin(hip) + SHIN * Math.sin(hip - knee);
    const tall = (hip: number, knee: number) => THIGH * Math.cos(hip) + SHIN * Math.cos(hip - knee);
    const [fl, fr] = [fore(j.legL, j.knL), fore(j.legR, j.knR)];
    const back = (fl + fr) / 2;
    const run = clamp((speed - 0.6) / 2, 0, 1);
    const scale = this.root.scale.x;
    const [c, s] = [Math.cos(this.root.rotation.y), Math.sin(this.root.rotation.y)];
    const place = (sign: number, f: number, len: number) => {
      const across = sign * ((0.092 + Math.sin(j.spread) * len) * (1 - run) + 0.075 * run) * scale;
      const along = -(f - back) * (1 - run) * scale;
      return { x: x + across * c + along * s, y: y - across * s + along * c };
    };
    const [tl, tr] = [tall(j.legL, j.knL), tall(j.legR, j.knR)];
    return { feet: [place(-1, fl, tl), place(1, fr, tr)], back, height: 0.04 + ((tl + tr) / 2) * Math.cos(j.spread) + ANKLE };
  }

  /** Passos: cada pé pisa num ponto da quadra e fica preso ali até a hora de levantar. */
  private step(rest: { feet: { x: number; y: number }[] }, speed: number, dt: number, ground: boolean, placed: boolean) {
    const yaw = this.root.rotation.y;
    if (placed) this.feet.forEach((f, i) => Object.assign(f, rest.feet[i], { u: -1, lift: 0, yaw }));
    if (!ground) {
      // No ar os pés acompanham o corpo, prontos para a queda.
      this.feet.forEach((f, i) => { f.x = rest.feet[i].x; f.y = rest.feet[i].y; f.u = -1; f.lift = 0; f.yaw = yaw; });
      this.moving = false;
      return;
    }
    const rate = 1.3 + speed * 0.2;
    const duty = clamp(0.66 - speed * 0.055, 0.36, 0.62);
    const go = speed > (this.moving ? 0.45 : 0.8);
    if (go && !this.moving) {
      const up = this.feet.findIndex((f) => f.u >= 0);
      // Começa pelo pé que ficou para trás.
      const behind = (i: number) => (rest.feet[i].x - this.feet[i].x) * this.vel.x + (rest.feet[i].y - this.feet[i].y) * this.vel.y;
      const first = up >= 0 ? up : behind(0) > behind(1) ? 0 : 1;
      this.phase = duty + Math.max(0, this.feet[first].u) * (1 - duty) + first * 0.5;
    }
    this.moving = go;
    if (go) this.phase = (this.phase + dt * rate) % 1;
    this.feet.forEach((f, i) => {
      const other = this.feet[1 - i];
      const far = Math.hypot(rest.feet[i].x - f.x, rest.feet[i].y - f.y);
      let lead = 0;
      if (go) {
        const at = (this.phase + i * 0.5) % 1;
        if (at >= duty) {
          if (f.u < 0) this.lift(f);
          f.u = Math.max(f.u, (at - duty) / (1 - duty));
        } else if (f.u >= 0) {
          // Termina de pousar em vez de cair de repente.
          f.u += dt * 9;
        } else if (far > 0.75) this.lift(f);
        lead = (duty / 2 + (1 - duty) * (1 - Math.max(0, f.u))) / rate;
      } else if (f.u >= 0) f.u += dt / 0.17;
      else if (far > 0.12 && other.u < 0 && far >= Math.hypot(rest.feet[1 - i].x - other.x, rest.feet[1 - i].y - other.y)) this.lift(f);
      if (f.u < 0) { f.lift *= Math.exp(-dt * 30); return; }
      const u = Math.min(1, f.u);
      const e = u * u * (3 - 2 * u);
      const [tx, ty] = [rest.feet[i].x + this.vel.x * lead, rest.feet[i].y + this.vel.y * lead];
      f.x = f.fromX + (tx - f.fromX) * e;
      f.y = f.fromY + (ty - f.fromY) * e;
      f.lift = Math.sin(Math.PI * u ** 0.8) * clamp(0.05 + speed * 0.055, 0.05, 0.34);
      f.yaw += wrap(yaw - f.yaw) * (1 - Math.exp(-dt * 16));
      if (f.u >= 1) f.u = -1;
    });
  }

  private lift(f: Foot) {
    f.u = 0;
    f.fromX = f.x;
    f.fromY = f.y;
  }

  private upper(j: Joints) {
    const b = this.bones;
    b[B.spine].rotation.set(-j.lean * 0.5, j.twist * 0.35, -j.side * 0.5);
    b[B.chest].rotation.set(-j.lean * 0.5, j.twist * 0.65, -j.side * 0.5);
    for (const [i, arm, fore, hand] of [[0, B.armL, B.foreL, B.handL], [1, B.armR, B.foreR, B.handR]]) {
      const s = i === 0 ? -1 : 1;
      const [up, out, el, wr] = i === 0 ? [j.armL, j.outL, j.elL, j.wrL] : [j.armR, j.outR, j.elR, j.wrR];
      // Abre primeiro e ergue depois: assim "para fora" continua para fora com o braço no alto.
      b[arm].rotation.set(up, 0, s * out, 'XZY');
      // Braço no alto leva o ombro junto.
      const high = clamp((up - 1.2) / 1.6, 0, 1);
      b[arm].position.copy(this.rest[arm]);
      b[arm].position.y += high * 0.045;
      b[arm].position.x -= s * high * 0.028;
      // A palma vira para a frente quando o braço sobe; metade no antebraço, metade no punho.
      b[fore].rotation.set(Math.max(0, el), s * high * 0.6, 0);
      b[hand].rotation.set(0, s * high * 0.6, -s * wr * (0.2 + 0.8 * high), 'YXZ');
    }
  }

  private legs(j: Joints, rest: { back: number; height: number }) {
    const b = this.bones;
    const g = this.ground;
    const lying = clamp(j.pitch / 1.2, 0, 1);
    const speed = Math.hypot(this.vel.x, this.vel.y);
    const bounce = this.moving ? Math.cos(this.phase * Math.PI * 4) * 0.022 * clamp(speed / 4, 0, 1) : 0;
    this.bob += (bounce - this.bob) * 0.35;
    const stand = rest.height * (1 - this.air) + 0.93 * this.air + this.bob * g;
    const hip = b[B.hip];
    hip.position.set(0, stand * (1 - lying) + (HIP - j.drop) * lying, rest.back * g * (1 - lying));
    hip.rotation.set(-j.pitch, -j.twist * 0.3, 0);
    const back = this.q1.copy(hip.quaternion).invert();
    const yaw = this.root.rotation.y;
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const scale = this.root.scale.x;
    for (const [i, leg, shin, foot] of [[0, B.legL, B.shinL, B.footL], [1, B.legR, B.shinR, B.footR]]) {
      const sign = i === 0 ? -1 : 1;
      const f = this.feet[i];
      // Do chão da quadra para dentro do quadril.
      const [wx, wy] = [(f.x - this.at.x) / scale, (f.y - this.at.y) / scale];
      const v = this.v1.set(wx * c - wy * s, 0, wx * s + wy * c);
      const trail = clamp(v.z - hip.position.z - 0.12, 0, 0.5);
      const swing = f.u >= 0 ? Math.sin(Math.PI * Math.min(1, f.u)) : 0;
      // Calcanhar sobe quando a perna fica para trás e no começo do voo do pé.
      const toe = -clamp(trail * 1.7 + f.lift * (f.u < 0.6 ? 2.2 : 1), 0, 1.05) + (f.u > 0.6 ? swing * 0.35 : 0);
      v.y = ANKLE + f.lift + Math.sin(Math.max(0, -toe)) * 0.1 - this.root.position.y / scale;
      v.sub(hip.position).applyQuaternion(back);
      v.x -= sign * 0.092;
      v.y += 0.04;
      // A pose sozinha, para o ar e o mergulho.
      const [a, k] = i === 0 ? [j.legL, Math.max(0, j.knL)] : [j.legR, Math.max(0, j.knR)];
      const down = THIGH * Math.cos(a) + SHIN * Math.cos(a - k);
      const free = this.v2.set(sign * Math.sin(j.spread) * down, -Math.cos(j.spread) * down, -(THIGH * Math.sin(a) + SHIN * Math.sin(a - k)));
      v.lerpVectors(free, v, g);
      // Dois ossos: da distância até o tornozelo sai a dobra do joelho.
      const r = Math.hypot(v.x, v.y);
      const reach = clamp(Math.hypot(r, v.z), 0.3, (THIGH + SHIN) * 0.997);
      const knee = Math.acos(clamp((reach * reach - THIGH * THIGH - SHIN * SHIN) / (2 * THIGH * SHIN), -1, 1));
      const thigh = Math.atan2(-v.z, r) + Math.atan2(SHIN * Math.sin(knee), THIGH + SHIN * Math.cos(knee));
      b[leg].rotation.set(thigh, 0, clamp(Math.atan2(v.x, -v.y), -0.9, 0.9), 'ZXY');
      b[shin].rotation.set(-knee, 0, 0);
      // Sola paralela ao chão no apoio, ponta caída no ar.
      const flat = this.q2.copy(hip.quaternion).multiply(b[leg].quaternion).multiply(b[shin].quaternion).invert();
      flat.multiply(this.q3.setFromEuler(this.e.set(toe, clamp(wrap(f.yaw - yaw), -0.6, 0.6) - sign * 0.12, 0, 'YXZ')));
      b[foot].quaternion.setFromEuler(this.e.set(-0.7, 0, 0, 'YXZ')).slerp(flat, g);
    }
  }

  /** Cabeça acompanha a bola, dentro do que o pescoço aguenta. */
  private watch(j: Joints, p: Athlete, ball: { x: number; y: number; z: number }, x: number, y: number, z: number, dt: number, front: number) {
    const [dx, dz] = [ball.x - x, ball.y - y];
    const flat = Math.hypot(dx, dz);
    const heading = flat > 0.25 ? Math.atan2(-dx, -dz) : front + this.face;
    const sad = p.pose === 'triste';
    const yaw = sad ? 0 : clamp(wrap(heading - front - this.face - j.twist * 0.7), -1.1, 1.1);
    const up = sad ? -0.5 : clamp(Math.atan2(ball.z - z - 1.62, Math.max(0.6, flat)), -0.6, 0.85);
    const k = 1 - Math.exp(-dt * 13);
    this.gaze.yaw += (yaw - this.gaze.yaw) * k;
    this.gaze.pitch += (up - this.gaze.pitch) * k;
    this.bones[B.head].rotation.set(clamp(this.gaze.pitch + j.lean * 0.8 + j.pitch * 0.55, -0.6, 0.72), this.gaze.yaw, 0, 'YXZ');
    // Rabo de cavalo com inércia
    const want = clamp(Math.hypot(p.vx, p.vy) * 0.13 - p.vz * 0.16 - j.lean * 0.3, -0.7, 1.6);
    const h = Math.min(dt, 0.03);
    this.tail.v += ((want - this.tail.x) * 90 - this.tail.v * 9) * h;
    this.tail.x += this.tail.v * h;
    this.bones[B.tail].rotation.set(-this.tail.x, 0, Math.sin(this.phase * Math.PI * 2) * 0.18 * Math.min(1, Math.hypot(p.vx, p.vy) / 3));
  }

  /** Pose que ele busca, com que força e com quanto amortecimento. */
  private target(p: Athlete, speed: number, clock: number, ballLeft: number, near: boolean): [Joints, number, number] {
    switch (p.pose) {
      case 'manchete': return p.poseT < 0.2 ? [POSES.manchete2, 30, 0.75] : [POSES.pronto, 13, 0.85];
      case 'levantamento': return p.poseT < 0.24 ? [POSES.toque2, 32, 0.8] : [POSES.pronto, 12, 0.85];
      case 'salto': return p.poseT < 0.13 ? [POSES.sobe, 26, 0.8] : [POSES.arma, 19, 0.75];
      case 'ataque': return p.poseT < 0.09 ? [p.aimY < -0.55 ? POSES.largada : POSES.bate, 40, 0.85] : [p.aimY < -0.55 ? POSES.largada : POSES.segue, 22, 0.8];
      case 'saque': return p.poseT < 0.09 ? [POSES.bate, 40, 0.85] : [POSES.segue, 20, 0.8];
      case 'lancando': return [POSES.lanca, 13, 0.85];
      case 'bloqueio': return [POSES.bloqueia, 24, 0.8];
      case 'mergulho': return p.poseT < 0.62 ? [POSES.mergulha, 20, 0.85] : [POSES.levanta, 11, 0.9];
      case 'festa': return [Math.sin(clock * 6.5 + p.id) > -0.2 ? POSES.festa1 : POSES.festa2, 12, 0.8];
      case 'triste': return [POSES.triste, 5, 1];
      default:
    }
    if (ballLeft < 0) return [POSES.segura, 11, 0.85];
    // Já arma o gesto quando a bola está chegando.
    if (near) return [this.ready, 17, 0.8];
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
