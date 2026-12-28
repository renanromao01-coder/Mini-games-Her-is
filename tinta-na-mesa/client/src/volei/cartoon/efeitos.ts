import * as THREE from 'three';
import { JUICE } from './config';
import { screenSize } from './toon';

const N = 150;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
enum Kind { Smoke, Paper, Ring, Star }
interface Bit { kind: Kind; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; full: number; size: number; spin: number; color: THREE.Color }
const PAPER = ['#ff3d6e', '#ffc21a', '#19b5f0', '#5fd03a', '#ffffff', '#a24bff'].map((c) => new THREE.Color(c));
const WHITE = new THREE.Color('#ffffff');

/** Fumaça, confete, anéis e clarões do cartoon: poucas peças grandes, todas num desenho só. */
export class Effects {
  readonly node: THREE.Points;
  private readonly bits: Bit[] = Array.from({ length: N }, () => ({ kind: 0, x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, life: 0, full: 1, size: 0, spin: 0, color: WHITE }));
  private next = 0;

  constructor() {
    const g = new THREE.BufferGeometry();
    for (const [name, n] of [['position', 3], ['tone', 3], ['info', 4]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(N * n), n));
    this.node = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { screenSize },
      vertexShader: `attribute vec3 tone; attribute vec4 info; uniform vec2 screenSize; varying vec3 c; varying vec4 i; varying float px;
        void main() {
          c = tone; i = info;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          px = info.y * projectionMatrix[1][1] * screenSize.y / gl_Position.w;
          gl_PointSize = info.w > 0.0 ? px * screenRatio : 0.0;
        }`.replace('uniform vec2 screenSize;', 'uniform vec2 screenSize; uniform float screenRatio;'),
      fragmentShader: `varying vec3 c; varying vec4 i; varying float px;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float r = length(p), age = 1.0 - i.w, line = 4.4 / px, w = 2.0 / px;
          vec3 k = c; float a = 1.0;
          if (i.x < 0.5) {
            a = 1.0 - smoothstep(1.0 - w, 1.0, r);
            k = length(p - vec2(-0.22, -0.26)) > 0.92 ? c * vec3(0.80, 0.78, 0.86) : c;
            k = mix(k, vec3(0.17, 0.08, 0.13), smoothstep(1.0 - line - w, 1.0 - line, r) * 0.75);
          } else if (i.x < 1.5) {
            float s = sin(i.z), q = cos(i.z);
            vec2 f = mat2(q, -s, s, q) * p;
            f.x /= 0.25 + 0.75 * abs(sin(i.z * 1.7));
            a = step(max(abs(f.x), abs(f.y) * 1.5), 0.62);
            if (sin(i.z * 1.7) < 0.0) k *= 0.78;
          } else if (i.x < 2.5) {
            float out1 = 1.0 - pow(1.0 - age, 3.0), thick = 0.17 * (1.0 - age);
            a = smoothstep(out1 - thick - w, out1 - thick, r) * (1.0 - smoothstep(out1 - w, out1, r));
          } else {
            float t = atan(p.y, p.x) + i.z;
            float edge = (0.42 + 0.5 * pow(abs(cos(t * 4.0)), 3.0)) * (1.0 - age * 0.6);
            a = 1.0 - smoothstep(edge - w, edge, r);
            k = r < edge * 0.62 ? vec3(1.0) : c;
          }
          if (a < 0.02) discard;
          gl_FragColor = vec4(k, a);
          #include <colorspace_fragment>
        }`,
    }));
    (this.node.material as THREE.ShaderMaterial).uniforms.screenRatio = this.ratio;
    this.node.frustumCulled = false;
    this.node.renderOrder = 4;
  }
  private readonly ratio = { value: 1 };

  private emit(b: Omit<Bit, 'full' | 'spin'> & { spin?: number }) {
    Object.assign(this.bits[this.next], { spin: rnd(0, 6), ...b, full: b.life });
    this.next = (this.next + 1) % N;
  }

  /** Coluna de fumaça do salto: uma pilha de bolas grandes subindo atrás do boneco. */
  column(x: number, y: number, amount: number) {
    const n = Math.round(9 * amount * JUICE.smoke);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.emit({ kind: Kind.Smoke, x: x + Math.cos(a) * 0.2, y: 0.12, z: y + Math.sin(a) * 0.2, vx: Math.cos(a) * rnd(1.2, 2.2), vz: Math.sin(a) * rnd(0.8, 1.6), vy: rnd(0.2, 0.8), life: rnd(0.35, 0.6), size: rnd(0.2, 0.36), color: WHITE });
    }
    for (let i = 0; i < n * 0.6; i++) this.emit({ kind: Kind.Smoke, x: x + rnd(-0.08, 0.08), y: 0.2 + i * 0.13, z: y + rnd(-0.05, 0.05), vx: rnd(-0.2, 0.2), vz: rnd(-0.2, 0.2), vy: rnd(1, 2.4) + i * 0.2, life: 0.32 + i * 0.05, size: 0.3 - i * 0.022, color: WHITE });
  }

  /** Um tufo só, para corrida e mergulho. */
  tuft(x: number, y: number, z = 0.1, size = 0.2) {
    this.emit({ kind: Kind.Smoke, x, y: z, z: y, vx: rnd(-0.4, 0.4), vz: rnd(-0.4, 0.4), vy: rnd(0.3, 0.8), life: rnd(0.3, 0.45), size, color: WHITE });
  }

  /** Clarão e anel no ponto do contato. `power` de 0 a 1. */
  hit(x: number, y: number, z: number, color: string, power: number) {
    const c = new THREE.Color(color);
    const still = { x, y: z, z: y, vx: 0, vy: 0, vz: 0 };
    this.emit({ ...still, kind: Kind.Ring, life: 0.3 + power * 0.2, size: 0.5 + power * 0.9, color: c });
    if (power > 0.3) this.emit({ ...still, kind: Kind.Star, life: 0.12 + power * 0.1, size: 0.4 + power * 0.5, color: c });
    if (power > 0.8) this.emit({ ...still, kind: Kind.Ring, life: 0.75, size: 2.4, color: WHITE });
  }

  confetti(x: number, y: number) {
    for (let i = 0; i < JUICE.confetti; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = rnd(0.5, 3.4);
      this.emit({ kind: Kind.Paper, x: x + rnd(-0.6, 0.6), y: rnd(0.6, 1.4), z: y + rnd(-0.6, 0.6), vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rnd(4, 8.5), life: rnd(1.3, 2.2), size: rnd(0.09, 0.15), color: PAPER[i % PAPER.length] });
    }
  }

  step(dt: number, ratio: number) {
    this.ratio.value = ratio;
    const { position, tone, info } = this.node.geometry.attributes as Record<string, THREE.BufferAttribute>;
    this.bits.forEach((b, i) => {
      b.life -= dt;
      const left = Math.max(0, b.life / b.full);
      if (b.kind === Kind.Paper) {
        b.vy -= 9 * dt;
        const drag = Math.exp(-dt * 1.9);
        b.vx *= drag;
        b.vz *= drag;
        b.vy = Math.max(-1.5, b.vy);
        b.spin += dt * 7;
      } else if (b.kind === Kind.Smoke) {
        const drag = Math.exp(-dt * 4.5);
        b.vx *= drag;
        b.vy *= drag;
        b.vz *= drag;
      }
      b.x += b.vx * dt;
      b.y = Math.max(0.04, b.y + b.vy * dt);
      b.z += b.vz * dt;
      position.setXYZ(i, b.x, left > 0 ? b.y : -9, b.z);
      tone.setXYZ(i, b.color.r, b.color.g, b.color.b);
      // Fumaça cresce depressa e some encolhendo, sem ficar transparente.
      const grow = b.kind === Kind.Smoke ? Math.min(1, (1 - left) * 6 + 0.4) * Math.min(1, left * 2.2) : b.kind === Kind.Paper ? Math.min(1, left * 5) : 1;
      info.setXYZW(i, b.kind, b.size * grow, b.spin, left);
    });
    position.needsUpdate = tone.needsUpdate = info.needsUpdate = true;
  }
}
