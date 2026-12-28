import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Athlete } from '../../../shared/volei';

export interface Look {
  name: string;
  role: string;
  jersey: string;
  shorts: string;
  skin: string;
  hair: string;
  style: 'curto' | 'coque' | 'faixa' | 'rabo';
  female: boolean;
  height: number;
  build: number;
  pads: string;
  sleeves?: string;
}

/** Os quatro atletas, nas mesmas descrições dos prompts de docs/personagem-3d.md. */
export const LOOKS: Look[] = [
  { name: 'Magenta', role: 'Atacante', jersey: '#f5188a', shorts: '#33363d', skin: '#a86f48', hair: '#17120f', style: 'curto', female: false, height: 1.04, build: 1.08, pads: '#15161a' },
  { name: 'Ciano', role: 'Defensora', jersey: '#00a9d6', shorts: '#17191f', skin: '#6b4329', hair: '#130e0c', style: 'coque', female: true, height: 0.95, build: 0.9, pads: '#f0f0ee', sleeves: '#f0f0ee' },
  { name: 'Amarelo', role: 'Levantador', jersey: '#f7cf22', shorts: '#1d2c55', skin: '#dfae88', hair: '#caa054', style: 'faixa', female: false, height: 1, build: 0.93, pads: '#f0f0ee' },
  { name: 'Verde', role: 'Bloqueadora', jersey: '#4ca200', shorts: '#17191f', skin: '#d9a882', hair: '#120f12', style: 'rabo', female: true, height: 1.02, build: 0.97, pads: '#15161a', sleeves: '#1b1c20' },
];

/** Ângulos de cada junta, em radianos. Positivo leva o membro para a frente. */
interface Joints {
  drop: number; lean: number; twist: number; pitch: number; head: number;
  armL: number; armR: number; outL: number; outR: number; elL: number; elR: number;
  legL: number; legR: number; spread: number; knL: number; knR: number;
}

const POSES: Record<string, Joints> = {
  parado: { drop: 0.05, lean: 0.1, twist: 0, pitch: 0, head: 0, armL: 0.25, armR: 0.25, outL: 0.16, outR: 0.16, elL: 0.45, elR: 0.45, legL: 0.12, legR: 0.12, spread: 0.12, knL: 0.22, knR: 0.22 },
  pronto: { drop: 0.17, lean: 0.42, twist: 0, pitch: 0, head: 0.35, armL: 0.75, armR: 0.75, outL: 0.24, outR: 0.24, elL: 0.75, elR: 0.75, legL: 0.72, legR: 0.6, spread: 0.24, knL: 1.02, knR: 0.95 },
  corre: { drop: 0.09, lean: 0.3, twist: 0, pitch: 0, head: 0.2, armL: 0, armR: 0, outL: 0.14, outR: 0.14, elL: 1.35, elR: 1.35, legL: 0.15, legR: 0.15, spread: 0.05, knL: 0.55, knR: 0.55 },
  manchete1: { drop: 0.3, lean: 0.5, twist: 0, pitch: 0, head: 0.45, armL: 0.75, armR: 0.75, outL: -0.33, outR: -0.33, elL: 0, elR: 0, legL: 1, legR: 0.85, spread: 0.24, knL: 1.45, knR: 1.4 },
  manchete2: { drop: 0.1, lean: 0.22, twist: 0, pitch: 0, head: 0.55, armL: 1.5, armR: 1.5, outL: -0.33, outR: -0.33, elL: 0, elR: 0, legL: 0.5, legR: 0.4, spread: 0.22, knL: 0.7, knR: 0.65 },
  toque1: { drop: 0.16, lean: 0.02, twist: 0, pitch: 0, head: 0.75, armL: 2.45, armR: 2.45, outL: 0.36, outR: 0.36, elL: 1.35, elR: 1.35, legL: 0.6, legR: 0.45, spread: 0.18, knL: 0.95, knR: 0.8 },
  toque2: { drop: -0.03, lean: 0, twist: 0, pitch: 0, head: 0.7, armL: 2.9, armR: 2.9, outL: 0.16, outR: 0.16, elL: 0.12, elR: 0.12, legL: 0.05, legR: 0, spread: 0.12, knL: 0.06, knR: 0.06 },
  arma: { drop: 0, lean: -0.32, twist: -0.6, pitch: 0, head: 0.45, armL: 2.5, armR: 2.75, outL: 0.1, outR: 0.62, elL: 0.12, elR: 1.95, legL: -0.25, legR: -0.4, spread: 0.12, knL: 1.05, knR: 1.35 },
  bate: { drop: 0, lean: 0.55, twist: 0.5, pitch: 0, head: 0.1, armL: 0.35, armR: 1.75, outL: 0.45, outR: 0.05, elL: 0.95, elR: 0.05, legL: 0.65, legR: 0.45, spread: 0.12, knL: 0.35, knR: 0.6 },
  bloqueia: { drop: 0, lean: 0.08, twist: 0, pitch: 0, head: 0.3, armL: 2.95, armR: 2.95, outL: 0.13, outR: 0.13, elL: 0, elR: 0, legL: -0.08, legR: -0.12, spread: 0.1, knL: 0.35, knR: 0.4 },
  mergulha: { drop: 0.62, lean: 0.05, twist: 0, pitch: 1.36, head: 0.75, armL: 2.75, armR: 2.75, outL: -0.12, outR: -0.12, elL: 0.05, elR: 0.05, legL: -0.12, legR: 0.12, spread: 0.12, knL: 0.35, knR: 0.6 },
  segura: { drop: 0.03, lean: 0.05, twist: -0.15, pitch: 0, head: 0.05, armL: 1.05, armR: 0.95, outL: -0.12, outR: -0.05, elL: 0.75, elR: 0.75, legL: 0.25, legR: -0.12, spread: 0.12, knL: 0.2, knR: 0.12 },
  lanca: { drop: 0.02, lean: -0.22, twist: -0.55, pitch: 0, head: 0.75, armL: 2.7, armR: 2.55, outL: 0.05, outR: 0.6, elL: 0.05, elR: 1.8, legL: 0.35, legR: -0.25, spread: 0.12, knL: 0.2, knR: 0.35 },
  festa1: { drop: 0, lean: -0.12, twist: 0, pitch: 0, head: 0.25, armL: 2.8, armR: 2.8, outL: 0.45, outR: 0.45, elL: 0.35, elR: 0.35, legL: 0.1, legR: 0, spread: 0.16, knL: 0.3, knR: 0.45 },
  festa2: { drop: 0.14, lean: 0.12, twist: 0.2, pitch: 0, head: 0.1, armL: 1.9, armR: 2.3, outL: 0.4, outR: 0.4, elL: 1.5, elR: 1.5, legL: 0.5, legR: 0.4, spread: 0.18, knL: 0.8, knR: 0.8 },
  triste: { drop: 0.05, lean: 0.32, twist: 0, pitch: 0, head: -0.45, armL: 0.1, armR: 0.1, outL: 0.22, outR: 0.22, elL: 0.7, elR: 0.7, legL: 0.1, legR: 0.1, spread: 0.14, knL: 0.2, knR: 0.2 },
};
const KEYS = Object.keys(POSES.parado) as (keyof Joints)[];

const HIP = 0.95;
const THIGH = 0.44;
const SHIN = 0.43;

/** Atleta articulado feito em código; será trocado pelo modelo do Gemini quando ele chegar. */
export class AthleteModel {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly arms: { upper: THREE.Group; fore: THREE.Group }[] = [];
  private readonly legs: { thigh: THREE.Group; shin: THREE.Group; foot: THREE.Group }[] = [];
  private readonly tail?: THREE.Object3D;
  private readonly now: Joints = { ...POSES.parado };
  private stride = 0;
  private face = 0;

  constructor(look: Look) {
    const mat = (color: string, roughness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness });
    const skin = mat(look.skin, 0.58);
    const jersey = mat(look.jersey, 0.72);
    const shorts = mat(look.shorts, 0.85);
    const hair = mat(look.hair, 0.65);
    const pads = mat(look.pads, 0.9);
    const white = mat('#eeeeec', 0.7);
    const dark = mat('#1a1b20', 0.6);
    const b = look.build;
    const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    /** Peça torneada: pares [altura, raio], de baixo para cima. */
    const lathe = (profile: [number, number][], squash = 1) => {
      const g = new THREE.LatheGeometry(new THREE.SplineCurve(profile.map(([y, r]) => new THREE.Vector2(r, y))).getPoints(18), 18);
      g.scale(1, 1, squash);
      g.computeVertexNormals();
      return g;
    };

    this.root.add(this.body);
    this.root.scale.setScalar(look.height);
    // Quadril e calção
    const hipW = look.female ? 0.178 : 0.168;
    add(this.body, lathe([[-0.13, 0.001], [-0.125, hipW * 0.82], [-0.03, hipW], [0.08, hipW * 0.9], [0.12, 0.001]], 0.7), shorts);

    this.torso.position.y = 0.06;
    this.body.add(this.torso);
    const chest = (look.female ? 0.168 : 0.198) * b;
    const waist = (look.female ? 0.122 : 0.142) * b;
    add(this.torso, lathe([[-0.02, hipW * 0.86], [0.1, waist], [0.24, chest * 0.93], [0.36, chest], [0.44, chest * 0.8], [0.485, 0.075], [0.49, 0.001]], 0.64), jersey);
    if (look.female) for (const x of [-1, 1]) add(this.torso, new THREE.SphereGeometry(0.068, 14, 10), jersey, x * 0.07, 0.31, -0.075).scale.set(1.05, 0.95, 0.72);
    else add(this.torso, new RoundedBoxGeometry(0.29 * b, 0.13, 0.1, 3, 0.05), jersey, 0, 0.35, -0.072);
    // Faixa branca da camisa
    add(this.torso, new THREE.TorusGeometry(chest * 0.955, 0.009, 6, 30), white, 0, 0.255, 0).rotation.x = Math.PI / 2;
    this.torso.children.at(-1)!.scale.y = 0.65;
    add(this.torso, new THREE.CylinderGeometry(0.052, 0.062, 0.12, 14), skin, 0, 0.52, 0);

    // Cabeça
    this.head.position.set(0, 0.565, 0);
    this.torso.add(this.head);
    add(this.head, new THREE.SphereGeometry(0.1, 24, 18), skin, 0, 0.125, 0).scale.set(0.86, 1.12, 0.98);
    add(this.head, new THREE.SphereGeometry(0.066, 16, 12), skin, 0, 0.055, -0.028).scale.set(0.92, 0.85, 1);
    add(this.head, new THREE.ConeGeometry(0.016, 0.045, 8), skin, 0, 0.105, -0.099).rotation.x = -0.25;
    if (look.style === 'faixa') add(this.head, new RoundedBoxGeometry(0.155, 0.038, 0.03, 3, 0.012), dark, 0, 0.133, -0.086);
    else {
      for (const x of [-0.034, 0.034]) {
        add(this.head, new THREE.SphereGeometry(0.0125, 10, 8), white, x, 0.13, -0.0865);
        add(this.head, new THREE.SphereGeometry(0.0072, 8, 6), dark, x, 0.13, -0.0965);
        add(this.head, new THREE.BoxGeometry(0.032, 0.007, 0.012), hair, x, 0.155, -0.0905);
      }
    }
    for (const x of [-1, 1]) add(this.head, new THREE.SphereGeometry(0.02, 8, 8), skin, x * 0.086, 0.115, 0.004).scale.set(0.5, 1.2, 0.8);
    const cap = (r: number, cut: number, tilt: number) => {
      const m = add(this.head, new THREE.SphereGeometry(r, 24, 14, 0, Math.PI * 2, 0, Math.PI * cut), hair, 0, 0.133, 0.008);
      m.scale.set(0.89, 1.12, 1.02);
      m.rotation.x = tilt;
    };
    cap(0.108, look.style === 'curto' ? 0.46 : 0.5, 0.42);
    if (!look.female && look.style === 'curto') add(this.head, new THREE.SphereGeometry(0.07, 14, 10, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), hair, 0, 0.06, -0.026).scale.set(0.93, 0.92, 1);
    if (look.style === 'faixa') add(this.head, new THREE.TorusGeometry(0.1, 0.012, 8, 26), white, 0, 0.172, 0).rotation.x = Math.PI / 2 - 0.12;
    if (look.style === 'coque') add(this.head, new THREE.SphereGeometry(0.058, 14, 12), hair, 0, 0.25, 0.055);
    if (look.style === 'rabo') {
      const tail = new THREE.Group();
      tail.position.set(0, 0.19, 0.09);
      add(tail, new THREE.SphereGeometry(0.026, 10, 8), pads);
      add(tail, lathe([[-0.4, 0.004], [-0.3, 0.026], [-0.1, 0.038], [0, 0.016]]), hair);
      this.head.add(tail);
      this.tail = tail;
    }

    // Braços: manga, bíceps, antebraço e mão
    const arm = look.female ? 0.86 : 1.04 * b;
    for (const side of [-1, 1]) {
      const upper = new THREE.Group();
      upper.position.set(side * (chest + 0.026), 0.415, 0);
      this.torso.add(upper);
      add(upper, new THREE.SphereGeometry(0.063 * arm, 16, 12), jersey);
      add(upper, lathe([[-0.29, 0.031 * arm], [-0.17, 0.046 * arm], [-0.06, 0.05 * arm], [0, 0.045 * arm]]), skin);
      if (look.style !== 'curto') add(upper, lathe([[-0.13, 0.058 * arm], [-0.05, 0.061 * arm], [0.01, 0.055 * arm]]), look.style === 'rabo' ? mat(look.sleeves!) : jersey);
      const fore = new THREE.Group();
      fore.position.y = -0.29;
      upper.add(fore);
      const cover = look.sleeves ? mat(look.sleeves, 0.85) : skin;
      add(fore, new THREE.SphereGeometry(0.034 * arm, 12, 10), cover);
      add(fore, lathe([[-0.255, 0.022 * arm], [-0.17, 0.031 * arm], [-0.07, 0.04 * arm], [0, 0.034 * arm]]), cover);
      add(fore, new RoundedBoxGeometry(0.036, 0.1, 0.075, 3, 0.016), skin, 0, -0.305, 0);
      add(fore, new THREE.CapsuleGeometry(0.0105, 0.055, 4, 8), skin, 0, -0.38, -0.018);
      add(fore, new THREE.CapsuleGeometry(0.0105, 0.055, 4, 8), skin, 0, -0.38, 0.018);
      add(fore, new THREE.CapsuleGeometry(0.0105, 0.032, 4, 8), skin, 0, -0.31, -0.047).rotation.x = 0.55;
      this.arms.push({ upper, fore });
    }

    // Pernas: coxa com calção, joelheira, panturrilha e tênis
    const leg = look.female ? 0.98 : 1.03 * b;
    for (const side of [-1, 1]) {
      const thigh = new THREE.Group();
      thigh.position.set(side * 0.092, -0.05, 0);
      this.body.add(thigh);
      add(thigh, lathe([[-THIGH, 0.052 * leg], [-0.28, 0.07 * leg], [-0.1, 0.086 * leg], [0, 0.08 * leg]]), skin);
      const hem = look.female ? -0.33 : -0.27;
      add(thigh, lathe([[hem, 0.091 * leg], [-0.16, 0.098 * leg], [-0.03, 0.095 * leg], [0.03, 0.05]]), shorts);
      const shin = new THREE.Group();
      shin.position.y = -THIGH;
      thigh.add(shin);
      add(shin, new THREE.SphereGeometry(0.063 * leg, 14, 12), pads, 0, 0, -0.006).scale.set(1, 1.25, 1.04);
      add(shin, lathe([[-SHIN + 0.03, 0.034 * leg], [-0.27, 0.046 * leg], [-0.13, 0.062 * leg], [0, 0.052 * leg]]), skin, 0, 0, 0.006);
      add(shin, new THREE.CylinderGeometry(0.041 * leg, 0.039 * leg, 0.08, 12), white, 0, -SHIN + 0.055, 0);
      const foot = new THREE.Group();
      foot.position.y = -SHIN;
      shin.add(foot);
      add(foot, new RoundedBoxGeometry(0.092, 0.075, 0.25, 4, 0.034), white, 0, -0.005, -0.055);
      add(foot, new RoundedBoxGeometry(0.098, 0.026, 0.262, 3, 0.012), jersey, 0, -0.036, -0.056);
      this.legs.push({ thigh, shin, foot });
    }
    this.merge();
  }

  /** Junta as peças de cada junta numa malha só, com a cor nos vértices: poucas chamadas de desenho. */
  private merge() {
    const one = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
    const groups: THREE.Object3D[] = [];
    this.root.traverse((o) => { if (!(o instanceof THREE.Mesh)) groups.push(o); });
    for (const g of groups) {
      const parts = g.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh);
      if (!parts.length) continue;
      const list = parts.map((m) => {
        m.updateMatrix();
        const geo = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
        for (const name of Object.keys(geo.attributes)) if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
        const { color } = m.material as THREE.MeshStandardMaterial;
        const n = geo.attributes.position.count;
        const c = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) color.toArray(c, i * 3);
        geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
        return geo;
      });
      const mesh = new THREE.Mesh(mergeGeometries(list), one);
      mesh.castShadow = mesh.receiveShadow = true;
      for (const m of parts) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); g.remove(m); }
      list.forEach((x) => x.dispose());
      g.add(mesh);
    }
  }

  /** Atualiza posição e pose a partir da simulação. */
  update(p: Athlete, mix: number, dt: number, clock: number, ballLeft: number) {
    const x = p.prevX + (p.x - p.prevX) * mix;
    const y = p.prevY + (p.y - p.prevY) * mix;
    const z = p.prevZ + (p.z - p.prevZ) * mix;
    this.root.position.set(x, z, y);
    // Olha para a rede; correndo, gira parte do corpo para onde vai.
    const front = p.side === 0 ? 0 : Math.PI;
    const speed = Math.hypot(p.vx, p.vy);
    const ahead = p.side === 0 ? -p.vy : p.vy;
    const sideways = p.side === 0 ? p.vx : -p.vx;
    let turn = 0;
    if (p.pose === 'mergulho') turn = Math.atan2(p.side === 0 ? -p.diveX : p.diveX, p.side === 0 ? -p.diveY : p.diveY);
    else if (p.pose === 'livre' && speed > 1.2) turn = Math.atan2(-sideways, Math.max(ahead, -speed * 0.3) + 1.4) * 0.8;
    this.face += (turn - this.face) * Math.min(1, dt * (p.pose === 'mergulho' ? 30 : 11));
    this.root.rotation.y = front + this.face;

    const [target, rate] = this.target(p, speed, clock, ballLeft);
    const k = 1 - Math.exp(-dt * rate);
    for (const key of KEYS) this.now[key] += (target[key] - this.now[key]) * k;
    const j = { ...this.now };
    if (p.pose === 'livre' && speed > 0.4) {
      const dir = ahead < -0.5 ? -1 : 1;
      this.stride += speed * dt * 2.7 * dir;
      const amp = Math.min(1, speed / 4.5);
      const s = Math.sin(this.stride);
      j.legL += s * 0.85 * amp;
      j.legR -= s * 0.85 * amp;
      j.knL += Math.max(0, -Math.cos(this.stride)) * 1.15 * amp;
      j.knR += Math.max(0, Math.cos(this.stride)) * 1.15 * amp;
      j.armL -= s * 0.75 * amp;
      j.armR += s * 0.75 * amp;
      j.drop -= Math.abs(Math.cos(this.stride)) * 0.04 * amp;
    } else if (p.pose === 'livre') j.drop += Math.sin(clock * 5 + p.id * 2) * 0.012;

    this.body.position.y = HIP - j.drop;
    this.body.rotation.set(-j.pitch, 0, 0);
    this.torso.rotation.set(-j.lean, j.twist, 0);
    this.head.rotation.x = j.head + j.pitch * 0.25;
    this.arms.forEach(({ upper, fore }, i) => {
      const s = i === 0 ? -1 : 1;
      upper.rotation.set(i === 0 ? j.armL : j.armR, 0, s * (i === 0 ? j.outL : j.outR), 'ZXY');
      fore.rotation.x = i === 0 ? j.elL : j.elR;
    });
    this.legs.forEach(({ thigh, shin, foot }, i) => {
      const s = i === 0 ? -1 : 1;
      const hip = i === 0 ? j.legL : j.legR;
      const knee = i === 0 ? j.knL : j.knR;
      thigh.rotation.set(hip, 0, s * j.spread, 'ZXY');
      shin.rotation.x = -knee;
      foot.rotation.x = p.z > 0.05 || j.pitch > 0.5 ? -0.7 : knee - hip;
    });
    if (this.tail) this.tail.rotation.x = 0.35 + Math.min(1.1, speed * 0.14) + p.vz * -0.12 + Math.sin(this.stride) * 0.12;
  }

  private target(p: Athlete, speed: number, clock: number, ballLeft: number): [Joints, number] {
    switch (p.pose) {
      case 'manchete': return [POSES.manchete2, 26];
      case 'levantamento': return [POSES.toque2, 26];
      case 'salto': return [POSES.arma, 15];
      case 'ataque': return [POSES.bate, 34];
      case 'saque': return [POSES.bate, 34];
      case 'lancando': return [POSES.lanca, 12];
      case 'bloqueio': return [POSES.bloqueia, 20];
      case 'mergulho': return [POSES.mergulha, 20];
      case 'festa': return [Math.sin(clock * 9 + p.id) > 0 ? POSES.festa1 : POSES.festa2, 11];
      case 'triste': return [POSES.triste, 5];
      default:
    }
    if (ballLeft < 0) return [POSES.segura, 9];
    // Já arma o gesto quando a bola está chegando.
    if (ballLeft < 0.42) return [this.ready, 14];
    if (speed > 1) return [POSES.corre, 10];
    return [POSES.pronto, 8];
  }

  /** Gesto preparado para o próximo toque; definido por quem conhece o plano. */
  ready: Joints = POSES.pronto;
  prepare(kind: 'manchete' | 'levantamento' | null) {
    this.ready = kind === 'manchete' ? POSES.manchete1 : kind === 'levantamento' ? POSES.toque1 : POSES.pronto;
  }

  dispose() {
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
  }
}
