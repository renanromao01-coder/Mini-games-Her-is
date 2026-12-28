import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeRng } from '../../../shared/rng';
import type { Palette } from './palette';

/**
 * Jogador de paintball em 3D. O modelo é renderizado uma vez para uma folha de quadros
 * (direções x passos) e o WebGL é liberado: durante a partida só existe Canvas 2D.
 */

/** Lado do quadro, em unidades de mundo; o centro do quadro é a posição do personagem. */
export const CELL = 28;
export const ANGLES = 32;
/** Quadro 0 parado, os outros são o ciclo do passo. */
export const STEPS = 8;
const FRAMES = STEPS + 1;
const COLUMNS = 16;
const TILT = 0.62;
const SIZE = 1.2;

type Material = THREE.MeshStandardMaterial;
type V3 = [number, number, number];

/** Tecido camuflado em tons de pedra: quebra as superfícies lisas que davam cara de boneco. */
function camo() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const rng = makeRng(11);
  g.fillStyle = '#85857a';
  g.fillRect(0, 0, 128, 128);
  for (const tone of ['#5d6058', '#a29f90', '#474a46', '#6f6a5a']) {
    g.fillStyle = tone;
    for (let i = 0; i < 13; i++) {
      const x = rng() * 128, y = rng() * 128, w = 7 + rng() * 15, h = 4 + rng() * 7, a = rng() * 3;
      // Repete nas bordas para o desenho não ter emenda.
      for (const ox of [-128, 0, 128]) for (const oy of [-128, 0, 128]) {
        g.beginPath();
        g.ellipse(x + ox, y + oy, w, h, a, 0, Math.PI * 2);
        g.ellipse(x + ox + w * 0.6, y + oy + h * 0.7, w * 0.5, h * 0.8, a + 1, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function buildModel(color: string) {
  const mat = (hex: string, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
  const cloth = mat('#ffffff', 0.95);
  cloth.map = camo();
  const glove = mat('#22252a', 0.85);
  const gear = mat('#34383d', 0.75);
  const metal = mat('#6a7078', 0.35, 0.6);
  const glass = mat('#0c1420', 0.12, 0.4);
  const team = mat(color, 0.7);
  // Um pouco de luz própria: a cor do jogador continua legível na sombra e à noite.
  team.emissive = new THREE.Color(color);
  team.emissiveIntensity = 0.1;

  const root = new THREE.Group();
  const add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: Material, at: V3 = [0, 0, 0]) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...at);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (x: number, y: number, z: number, r = 0.25) => new RoundedBoxGeometry(x, y, z, 3, r);
  /** Cápsula que afina de uma ponta à outra. */
  const tapered = (r0: number, r1: number, length: number) => {
    const points = [];
    for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2); points.push(new THREE.Vector2(Math.cos(a) * r0, -length / 2 + Math.sin(a) * r0)); }
    // Um pouco de volume de músculo no primeiro terço
    points.push(new THREE.Vector2(r0 * 1.08, -length * 0.2));
    for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); points.push(new THREE.Vector2(Math.cos(a) * r1, length / 2 + Math.sin(a) * r1)); }
    return new THREE.LatheGeometry(points, 14);
  };
  /** Membro entre dois pontos. */
  const limb = (parent: THREE.Object3D, a: V3, b: V3, radius: number, material: Material, end = radius) => {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const mesh = add(parent, tapered(radius, end, from.distanceTo(to)), material);
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
  };

  // Pernas em duas partes: o joelho dobra no passo
  const legs = [-1, 1].map((side) => {
    const thigh = new THREE.Group();
    thigh.position.set(-0.2, 6.1, side * 1.15);
    limb(thigh, [0, 0, 0], [0.15, -2.8, side * 0.12], 1.02, cloth, 0.78);
    add(thigh, box(1.1, 1.3, 0.55, 0.2), gear, [0.1, -1.3, side * 0.95]);
    const shin = new THREE.Group();
    shin.position.set(0.15, -2.8, side * 0.12);
    limb(shin, [0, 0, 0], [-0.1, -2.5, 0], 0.76, cloth, 0.56);
    add(shin, box(0.75, 1.35, 1.3, 0.3), gear, [0.62, -0.1, 0]);
    add(shin, box(1.35, 1.1, 1.2, 0.35), glove, [-0.05, -2.45, 0]);
    add(shin, box(2.5, 0.85, 1.2, 0.38), glove, [0.5, -3, 0]);
    thigh.add(shin);
    root.add(thigh);
    return { thigh, shin };
  });

  const torso = new THREE.Group();
  root.add(torso);
  add(torso, box(2.6, 1.6, 3.6, 0.6), cloth, [-0.2, 6.6, 0]);
  add(torso, box(2.8, 4, 4.3, 1.1), cloth, [-0.3, 9, 0]);
  // Colete na cor do jogador, com placas, bolsos e alças escuras
  add(torso, box(3.3, 3.2, 3.9, 0.7), team, [-0.3, 9.15, 0]);
  for (const z of [-1.05, 0, 1.05]) add(torso, box(0.6, 1.2, 0.85, 0.15), gear, [1.75, 8.3, z]);
  add(torso, box(0.7, 1.3, 3.4), gear, [1.5, 7.9, 0]);
  for (const z of [-1.45, 1.45]) add(torso, box(3.2, 0.35, 0.75, 0.15), gear, [-0.3, 10.8, z]);
  // Mochila com cilindro de ar
  add(torso, box(1.7, 3.3, 3, 0.5), gear, [-2.5, 9.2, 0]);
  const air = add(torso, new THREE.CapsuleGeometry(0.6, 1.9, 5, 14), metal, [-2.7, 11, 0]);
  air.rotation.x = Math.PI / 2;
  add(torso, box(1.75, 0.4, 0.8, 0.1), team, [-2.5, 9.4, 0]);

  // Ombreiras e braços segurando o marcador
  for (const z of [-2.75, 2.75]) {
    const pad = add(torso, box(1.9, 0.75, 1.5, 0.35), team, [-0.1, 10.55, z]);
    pad.rotation.x = z > 0 ? 0.45 : -0.45;
  }
  limb(torso, [0, 10.1, 2.45], [1.2, 8.2, 2.75], 0.82, cloth, 0.6);
  limb(torso, [1.2, 8.2, 2.75], [3.1, 8.8, 0.75], 0.62, cloth, 0.44);
  limb(torso, [0, 10.1, -2.45], [2.7, 8.5, -2.6], 0.82, cloth, 0.6);
  limb(torso, [2.7, 8.5, -2.6], [5.5, 8.95, -0.65], 0.62, cloth, 0.44);
  // Cotoveleiras
  add(torso, new THREE.SphereGeometry(0.72, 12, 8), gear, [1.15, 8.15, 2.85]);
  add(torso, new THREE.SphereGeometry(0.72, 12, 8), gear, [2.7, 8.4, -2.75]);
  add(torso, new THREE.SphereGeometry(0.62, 14, 10), glove, [3.3, 8.9, 0.5]);
  add(torso, new THREE.SphereGeometry(0.62, 14, 10), glove, [5.7, 9, -0.3]);

  // Marcador de paintball, no eixo do tiro
  add(torso, box(4.6, 1.1, 0.8, 0.15), gear, [4.1, 9.5, 0]);
  add(torso, box(1.7, 0.7, 0.6, 0.15), gear, [1.2, 9.5, 0.1]);
  const barrel = add(torso, new THREE.CylinderGeometry(0.27, 0.27, 3.6, 14), metal, [7.6, 9.6, 0]);
  barrel.rotation.z = Math.PI / 2;
  const tip = add(torso, new THREE.CylinderGeometry(0.4, 0.4, 0.8, 14), team, [9.1, 9.6, 0]);
  tip.rotation.z = Math.PI / 2;
  const hopper = add(torso, new THREE.SphereGeometry(0.85, 18, 14), gear, [3.7, 10.55, 0]);
  hopper.scale.set(1.3, 0.65, 0.7);

  // Cabeça: capacete tático, máscara e óculos
  const head = new THREE.Group();
  head.position.set(0.2, 12.5, 0);
  head.scale.setScalar(0.78);
  torso.add(head);
  add(head, new THREE.SphereGeometry(1.35, 20, 16), gear, [0.25, -0.35, 0]);
  const shell = add(head, new THREE.SphereGeometry(1.75, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), team, [-0.1, 0, 0]);
  shell.scale.set(1.14, 1, 1);
  add(head, box(3, 0.25, 0.9, 0.12), gear, [-0.1, 1.68, 0]);
  // Aba, placas laterais e trava traseira do capacete
  add(head, box(0.9, 0.25, 2.5, 0.12), gear, [1.75, 0.75, 0]);
  add(head, box(0.5, 0.8, 1.5, 0.2), gear, [-1.95, 0.1, 0]);
  add(head, box(0.75, 0.95, 2.4, 0.3), glass, [1.55, 0.05, 0]);
  add(head, box(0.9, 0.9, 1.7, 0.3), gear, [1.35, -0.85, 0]);
  for (const z of [-1.6, 1.6]) add(head, box(1.2, 1.2, 0.5, 0.25), gear, [-0.1, -0.2, z]);

  root.scale.setScalar(SIZE);
  return { root, legs, torso };
}

/** Tempo de geração por fatia, em ms; entre as fatias o jogo desenha normalmente. */
const SLICE_MS = 5;

/**
 * Gera a folha de quadros de um jogador. `onPoses` recebe a folha logo que as poses paradas estão prontas;
 * os passos vêm em seguida, na mesma folha. Devolve true se ela ficou completa.
 * Para no meio se `wanted` disser que ela não é mais necessária; sem WebGL, lança erro.
 */
export async function bakeCharacter(pal: Palette, player: number, cell: number, wanted: () => boolean, onPoses: (sheet: HTMLCanvasElement) => void): Promise<boolean> {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  const rows = Math.ceil((ANGLES * FRAMES) / COLUMNS);
  const sheet = document.createElement('canvas');
  sheet.width = COLUMNS * cell;
  sheet.height = rows * cell;
  const out = sheet.getContext('2d')!;

  renderer.setPixelRatio(1);
  renderer.setSize(cell, cell, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const { root, legs, torso } = buildModel(pal.paints[player].wet);
  scene.add(root);

  // O mesmo ambiente de luz da arena: direção, cor quente da luz e preenchimento frio.
  const rgb = (c: readonly number[]) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
  const sun = new THREE.DirectionalLight(rgb(pal.keyColor), 3.4 * pal.keyPower);
  sun.position.set(pal.lx * 20, 26, pal.ly * 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(512, 512);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 18, bottom: -14, near: 1, far: 70 });
  sun.shadow.bias = -0.002;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, new THREE.HemisphereLight(rgb([0.86, 0.9, 1]), rgb([0.35, 0.33, 0.4]), 1.7 * (0.4 + 0.6 * pal.keyPower)));

  const half = CELL / 2;
  const camera = new THREE.OrthographicCamera(-half, half, half, -half, 1, 120);
  const middle = 6.5 * SIZE;
  camera.position.set(0, middle + 60 * Math.cos(TILT), 60 * Math.sin(TILT));
  camera.lookAt(0, middle, 0);

  let sliceStart = performance.now();
  let cancelled = false;
  for (let n = 0; n < ANGLES * FRAMES; n++) {
    // Uma volta inteira por pose, começando pela parada.
    const frame = Math.floor(n / ANGLES);
    const angle = n % ANGLES;
    const index = angle * FRAMES + frame;
    if (n === ANGLES) onPoses(sheet);
    if (performance.now() - sliceStart > SLICE_MS) {
      await new Promise((next) => setTimeout(next, 12));
      if ((cancelled = !wanted())) break;
      sliceStart = performance.now();
    }
    const phase = ((frame - 1) / STEPS) * Math.PI * 2;
    const swing = frame ? Math.sin(phase) : 0;
    root.rotation.y = (-angle / ANGLES) * Math.PI * 2;
    legs.forEach(({ thigh, shin }, i) => {
      const s = i ? -1 : 1;
      // Base de tiro: um pé à frente, joelhos flexionados.
      thigh.rotation.z = frame ? swing * s * 0.78 + 0.22 : i ? 0.05 : 0.5;
      const lift = Math.max(0, Math.cos(phase) * s);
      shin.rotation.z = frame ? -0.25 - lift * 1.15 : i ? -0.35 : -0.5;
    });
    torso.position.set(frame ? 0.35 : 0.1, frame ? Math.abs(Math.cos(phase)) * 0.28 - 0.25 : -0.25, 0);
    torso.rotation.set(swing * 0.05, swing * 0.09, frame ? -0.13 : -0.05);
    root.position.y = -0.1;
    renderer.render(scene, camera);
    out.drawImage(renderer.domElement, (index % COLUMNS) * cell, Math.floor(index / COLUMNS) * cell);
  }

  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as Material).dispose();
    }
  });
  renderer.dispose();
  renderer.forceContextLoss();
  return !cancelled;
}

/** Posição do quadro na folha, em quadros. */
export function cellOf(angle: number, walk: number, moving: boolean): [number, number] {
  const turn = Math.round((angle / (Math.PI * 2)) * ANGLES);
  const a = ((turn % ANGLES) + ANGLES) % ANGLES;
  const step = ((Math.floor((walk / (Math.PI * 2)) * STEPS) % STEPS) + STEPS) % STEPS;
  const index = a * FRAMES + (moving ? 1 + step : 0);
  return [index % COLUMNS, Math.floor(index / COLUMNS)];
}
