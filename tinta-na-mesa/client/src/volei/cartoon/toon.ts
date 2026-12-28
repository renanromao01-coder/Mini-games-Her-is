import * as THREE from 'three';
import { JUICE } from './config';

const steps = (() => {
  const t = new THREE.DataTexture(new Uint8Array([120, 120, 255, 255]), 4, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

/** Cor chapada com um só tom de sombra. */
export const toon = (o: THREE.MeshToonMaterialParameters) => new THREE.MeshToonMaterial({ gradientMap: steps, ...o });

/** Tamanho da tela em pontos, para o contorno ter a mesma espessura em qualquer distância. */
export const screenSize = { value: new THREE.Vector2(400, 800) };

/** Contorno: cópia do corpo um pouco maior, escura, vista só por trás. */
export function outline() {
  const m = new THREE.MeshBasicMaterial({ color: '#2b1420', side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.screenSize = screenSize;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 screenSize; attribute float rim;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_SKINNING
          vec3 out3 = objectNormal;
        #else
          vec3 out3 = normal;
        #endif
        vec2 out2 = (projectionMatrix * vec4(normalMatrix * out3, 0.0)).xy * screenSize;
        out2 /= length(out2) + 0.0001;
        gl_Position.xy += out2 * rim * ${(JUICE.outline * 2).toFixed(2)} * clamp(11.0 / gl_Position.w, 0.35, 1.0) / screenSize * gl_Position.w;`);
  };
  return m;
}

type Vec = [number, number, number];

/** Junta peças simples numa malha só: cor por vértice, osso por peça e se a peça tem contorno. */
export class Mold {
  private readonly list: { g: THREE.BufferGeometry; color: THREE.Color; bone: number; rim: number }[] = [];
  private readonly m = new THREE.Matrix4();

  add(g: THREE.BufferGeometry, color: string, at: Vec = [0, 0, 0], size: Vec = [1, 1, 1], turn: Vec = [0, 0, 0], bone = 0, rim = 1) {
    this.m.compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size));
    this.list.push({ g: g.clone().applyMatrix4(this.m), color: new THREE.Color(color), bone, rim });
    return this;
  }

  ball(color: string, at: Vec, size: Vec, bone = 0, rim = 1, turn: Vec = [0, 0, 0]) {
    // Peça pequena não precisa de malha fina: alivia o celular.
    return this.add(Math.max(...size) < 0.13 ? BEAD : BALL, color, at, size, turn, bone, rim);
  }

  build(skinned: boolean) {
    const out = new THREE.BufferGeometry();
    const total = this.list.reduce((n, p) => n + p.g.attributes.position.count, 0);
    const [position, normal, color] = [0, 0, 0].map(() => new Float32Array(total * 3));
    const rim = new Float32Array(total);
    const bones = new Uint16Array(total * 4);
    const weights = new Float32Array(total * 4);
    const index: number[] = [];
    let at = 0;
    for (const p of this.list) {
      const n = p.g.attributes.position.count;
      position.set(p.g.attributes.position.array as Float32Array, at * 3);
      normal.set(p.g.attributes.normal.array as Float32Array, at * 3);
      for (let i = at; i < at + n; i++) {
        p.color.toArray(color, i * 3);
        rim[i] = p.rim;
        bones[i * 4] = p.bone;
        weights[i * 4] = 1;
      }
      if (p.g.index) for (const i of p.g.index.array) index.push(i + at);
      else for (let i = 0; i < n; i++) index.push(i + at);
      at += n;
      p.g.dispose();
    }
    out.setAttribute('position', new THREE.BufferAttribute(position, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    out.setAttribute('color', new THREE.BufferAttribute(color, 3));
    out.setAttribute('rim', new THREE.BufferAttribute(rim, 1));
    if (skinned) {
      out.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
      out.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    }
    out.setIndex(index);
    return out;
  }
}
const BALL = new THREE.SphereGeometry(1, 20, 14);
const BEAD = new THREE.SphereGeometry(1, 10, 8);
