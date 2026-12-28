import * as THREE from 'three';
import { Mold, outline, toon } from './toon';

/** Céu em faixas de cor, com sol grande; as nuvens são bolas de verdade no cenário. */
export const toonSky = () => new THREE.Mesh(new THREE.SphereGeometry(140, 24, 32), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
  vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 p;
    void main() {
      vec3 d = normalize(p);
      vec3 c = mix(vec3(0.62, 0.90, 1.0), vec3(0.10, 0.50, 0.92), smoothstep(0.0, 0.55, d.y));
      gl_FragColor = vec4(c, 1.0);
    }`,
}));

/** Mar chapado com duas faixas de espuma que vão e vêm. */
const sea = (time: { value: number }) => new THREE.ShaderMaterial({
  uniforms: { time }, transparent: true,
  vertexShader: 'varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float time; varying vec2 at;
    void main() {
      float sai = at.y + 55.0 - 2.2 - sin(time * 0.8) * 0.8 - sin(at.x * 0.7 + time) * 0.35;
      vec3 c = sai < 5.0 ? vec3(0.10, 0.72, 0.80) : sai < 16.0 ? vec3(0.02, 0.52, 0.76) : vec3(0.01, 0.36, 0.66);
      if (sai < 0.7) c = vec3(1.0);
      float row = floor(sai / 5.0);
      float dash = sin(at.x * 0.5 + row * 2.3 + time * 0.4) * sin(at.x * 0.21 - row);
      if (sai > 5.0 && sai < 60.0 && fract(sai / 5.0) < 0.05 && dash > 0.45) c = vec3(0.55, 0.88, 0.95);
      gl_FragColor = vec4(c, step(0.0, sai));
      #include <colorspace_fragment>
    }`,
});

/** Cenário simples e quieto: nuvens, ilhas, coqueiros e guarda-sóis, tudo numa malha só. */
export function toonBeach(into: THREE.Group, time: { value: number }) {
  const water = new THREE.Mesh(new THREE.PlaneGeometry(280, 110), sea(time));
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0.05, -78);
  const m = new Mold();
  const trunk = new THREE.CylinderGeometry(0.8, 1, 1, 10);
  const cone = new THREE.ConeGeometry(1, 1, 10);
  for (const [x, z, h] of [[-9.5, -15, 6], [-13, -9, 7], [10.5, -16, 6.6], [13, -7, 6]]) {
    m.add(trunk, '#b06a35', [x, h / 2, z], [0.26, h, 0.26]);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + x;
      m.ball(i % 2 ? '#2fae4a' : '#45c94f', [x + Math.cos(a) * 1.15, h - 0.15, z + Math.sin(a) * 1.15], [1.4, 0.16, 0.42], 0, 1, [0, -a, -0.42]);
    }
    for (const s of [-1, 1]) m.ball('#7a4526', [x + s * 0.24, h - 0.3, z + 0.2], [0.22, 0.24, 0.22]);
  }
  for (const [x, z, color] of [[-6.8, -13, '#ff4d5e'], [7, -13.5, '#ffb81f']] as const) {
    m.add(cone, color, [x, 2.4, z], [1.7, 0.8, 1.7]).ball('#ffffff', [x, 2.85, z], [0.14, 0.14, 0.14]);
    m.add(trunk, '#ffffff', [x, 1.05, z], [0.06, 2.1, 0.06]);
  }
  for (const [x, w, h] of [[-46, 22, 9], [-28, 13, 5], [40, 26, 11], [62, 18, 7]]) m.ball('#58bf74', [x, 0, -118], [w, h, 6], 0, 0.5);
  const solid = m.build(false);
  into.add(water, new THREE.Mesh(solid, toon({ vertexColors: true, fog: false })), new THREE.Mesh(solid, outline()));
  // Nuvens fofas, sem contorno para não puxar o olho.
  const sky = new Mold();
  for (const [x, y, s] of [[-34, 38, 1.1], [6, 52, 1.3], [38, 34, 0.95], [-8, 27, 0.6]]) {
    for (const [dx, dy, r] of [[-7, 0, 3.6], [-2.4, 1.8, 5], [3, 1, 4.2], [7.6, -0.3, 3]]) sky.ball('#ffffff', [x + dx * s, y + dy * s, -112], [r * s * 1.25, r * s * 0.8, r * s * 0.6]);
  }
  into.add(new THREE.Mesh(sky.build(false), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false })));
}

/** Troca os materiais realistas da quadra por cor chapada. */
export function flatten(group: THREE.Group) {
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const old = mesh.material as THREE.MeshStandardMaterial | undefined;
    if (!old?.isMeshStandardMaterial) return;
    mesh.material = toon({ color: old.color, map: old.map, transparent: old.transparent, opacity: old.opacity, side: old.side, depthWrite: old.depthWrite, alphaTest: old.alphaTest });
    old.dispose();
  });
}
