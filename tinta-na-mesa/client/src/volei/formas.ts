import * as THREE from 'three';
import { BodyMesher, type Part, type Shape } from './corpo';

/** Aparência e formas dos atletas. `scripts/atletas.ts` esculpe e grava em `corpos.json`; o jogo só carrega. */
export interface Look {
  name: string;
  role: string;
  number: string;
  jersey: string;
  trim: string;
  shorts: string;
  skin: string;
  hair: string;
  eyes: string;
  style: 'curto' | 'coque' | 'faixa' | 'rabo';
  female: boolean;
  height: number;
  build: number;
  pads: string;
  sleeves?: string;
}

/** Os quatro atletas, nas mesmas descrições dos prompts de docs/personagem-3d.md. */
export const LOOKS: Look[] = [
  { name: 'Magenta', role: 'Atacante', number: '7', jersey: '#e0127c', trim: '#ffffff', shorts: '#2b2e36', skin: '#a5704b', hair: '#17120f', eyes: '#3a2416', style: 'curto', female: false, height: 1.04, build: 1.07, pads: '#15161a' },
  { name: 'Ciano', role: 'Defensora', number: '3', jersey: '#0095c4', trim: '#ffffff', shorts: '#17191f', skin: '#6f4630', hair: '#130e0c', eyes: '#24140c', style: 'coque', female: true, height: 0.96, build: 0.95, pads: '#e6e6e2', sleeves: '#e6e6e2' },
  { name: 'Amarelo', role: 'Levantador', number: '10', jersey: '#eebb12', trim: '#1d2c55', shorts: '#1d2c55', skin: '#d8a27c', hair: '#a97f3c', eyes: '#4a6a7c', style: 'faixa', female: false, height: 1, build: 0.96, pads: '#e6e6e2' },
  { name: 'Verde', role: 'Bloqueadora', number: '12', jersey: '#3f8f10', trim: '#ffffff', shorts: '#17191f', skin: '#d5a17c', hair: '#1c1412', eyes: '#3f5a34', style: 'rabo', female: true, height: 1.02, build: 1, pads: '#15161a', sleeves: '#1b1c20' },
];

export const HIP = 0.95;
export const THIGH = 0.44;
export const SHIN = 0.425;
export const ANKLE = 0.085;
/** Ossos, na ordem usada pelas formas. */
export const B = { hip: 0, spine: 1, chest: 2, head: 3, armL: 4, foreL: 5, handL: 6, armR: 7, foreR: 8, handR: 9, legL: 10, shinL: 11, footL: 12, legR: 13, shinR: 14, footR: 15, tail: 16 };
/** Braços afastados e pernas abertas enquanto o corpo é esculpido, para as formas não grudarem. */
export const SCULPT = { arm: 0.8, leg: 0.12 };

const noise = (x: number, y: number, z: number) => Math.sin(x * 91 + y * 37) * Math.sin(y * 83 + z * 59) * Math.sin(z * 71 + x * 47);

export function skeleton(look: Look) {
  const bones = Array.from({ length: 17 }, () => new THREE.Bone());
  const link = (child: number, parent: number, x: number, y: number, z: number) => {
    bones[parent].add(bones[child]);
    bones[child].position.set(x, y, z);
  };
  const shoulder = look.female ? 0.158 : 0.186 * look.build;
  link(B.spine, B.hip, 0, 0.08, 0);
  link(B.chest, B.spine, 0, 0.17, 0);
  link(B.head, B.chest, 0, 0.268, 0.004);
  link(B.tail, B.head, 0, 0.235, 0.09);
  for (const [s, arm, fore, hand, leg, shin, foot] of [[-1, B.armL, B.foreL, B.handL, B.legL, B.shinL, B.footL], [1, B.armR, B.foreR, B.handR, B.legR, B.shinR, B.footR]]) {
    link(arm, B.chest, s * shoulder, 0.2, 0.008);
    link(fore, arm, 0, -0.285, 0);
    link(hand, fore, 0, -0.255, 0);
    link(leg, B.hip, s * 0.092, -0.04, 0);
    link(shin, leg, 0, -THIGH, 0);
    link(foot, shin, 0, -SHIN, 0);
  }
  bones[B.hip].position.y = HIP;
  return bones;
}

export type Kind = 'skin' | 'shirt' | 'cloth' | 'hair';
export interface Piece { kind: Kind; geometry: THREE.BufferGeometry }

/** Esculpe o corpo uma vez por atleta. */
export function sculpt(look: Look): Piece[] {
  const bones = skeleton(look);
  for (const [s, arm, leg] of [[-1, B.armL, B.legL], [1, B.armR, B.legR]]) {
    bones[arm].rotation.z = s * SCULPT.arm;
    bones[leg].rotation.z = s * SCULPT.leg;
  }
  bones[B.hip].updateMatrixWorld(true);
  const mesher = new BodyMesher(bones);
  const f = look.female;
  const b = look.build;
  const m = f ? 0.88 : b;
  const skin = new THREE.Color(look.skin);
  const mix = (hex: string, k: number, base = skin) => base.clone().lerp(new THREE.Color(hex), k);
  const both = (make: (s: number, arm: number, fore: number, hand: number, leg: number, shin: number, foot: number) => Shape[]) => [
    ...make(-1, B.armL, B.foreL, B.handL, B.legL, B.shinL, B.footL), ...make(1, B.armR, B.foreR, B.handR, B.legR, B.shinR, B.footR)];

  const body: Part = {
    grain: 0.012, blend: 0.03,
    shapes: [
      { bone: B.chest, a: [0, 0.16, 0], r: [0.14 * m, 0.105, 0.082] },
      { bone: B.chest, a: [-0.1 * m, 0.232, 0.012], b: [0, 0.3, 0.008], ra: f ? 0.027 : 0.036, rb: f ? 0.036 : 0.046 },
      { bone: B.chest, a: [0.1 * m, 0.232, 0.012], b: [0, 0.3, 0.008], ra: f ? 0.027 : 0.036, rb: f ? 0.036 : 0.046 },
      { bone: B.head, a: [0, -0.04, 0.008], b: [0, 0.1, 0.012], ra: f ? 0.047 : 0.058 * b, rb: f ? 0.045 : 0.054 * b },
      ...both((s, arm, fore, hand, leg, shin) => [
        // Deltoide, bíceps e tríceps
        { bone: arm, a: [s * 0.004, -0.028, 0], r: [0.054 * m, 0.074, 0.056 * m] },
        { bone: arm, a: [0, -0.02, 0], b: [0, -0.28, 0], ra: 0.042 * m, rb: 0.031 * m },
        { bone: arm, a: [0, -0.15, -0.014], r: [0.034 * m, 0.082, 0.032 * m] },
        { bone: arm, a: [0, -0.13, 0.016], r: [0.034 * m, 0.09, 0.03 * m] },
        // Antebraço, mais largo perto do cotovelo
        { bone: fore, a: [0, 0, 0], b: [0, -0.255, 0], ra: 0.032 * m, rb: 0.0225 * m, flat: [0.92, 1.08] },
        { bone: fore, a: [s * 0.007, -0.068, -0.006], r: [0.033 * m, 0.082, 0.037 * m] },
        { bone: hand, a: [0, 0, 0], r: [0.021 * m, 0.03, 0.026 * m] },
        // Coxa: quadríceps na frente, posterior atrás
        { bone: leg, a: [0, 0, 0], b: [0, -THIGH, 0], ra: 0.076 * (f ? 1.04 : b), rb: 0.047 },
        { bone: leg, a: [s * 0.012, -0.19, -0.022], r: [0.062, 0.18, 0.056] },
        { bone: leg, a: [-s * 0.016, -0.35, -0.026], r: [0.03, 0.065, 0.028] },
        { bone: leg, a: [0, -0.2, 0.026], r: [0.054, 0.17, 0.045] },
        { bone: shin, a: [0, 0.004, -0.018], r: [0.036, 0.042, 0.034] },
        { bone: shin, a: [0, -0.01, 0], b: [0, -SHIN, 0.006], ra: 0.045, rb: 0.029 },
        // Panturrilha
        { bone: shin, a: [s * 0.012, -0.125, 0.022], r: [0.036, 0.1, 0.04] },
        { bone: shin, a: [-s * 0.014, -0.14, 0.02], r: [0.034, 0.1, 0.038] },
      ]),
    ],
    color: ([, y], n, bone) => {
      const joint = (bone === B.foreL || bone === B.foreR) && y > -0.03 && n[2] > 0.3 ? 0.18 : 0;
      return mix('#7c3f2c', joint);
    },
  };

  const hands: Part = {
    grain: 0.0056, blend: 0.011,
    shapes: both((s, _a, fore, hand) => {
      const fingers: Shape[] = [];
      [[-0.031, 0.062, -0.1], [-0.0105, 0.072, -0.02], [0.0105, 0.068, 0.03], [0.03, 0.052, 0.1]].forEach(([z, l, fan]) => {
        const curl = -s * 0.006;
        const mid: [number, number, number] = [curl * 0.4, -0.088 - l * 0.55, z + fan * 0.03];
        fingers.push({ bone: hand, a: [0, -0.086, z], b: mid, ra: 0.0095, rb: 0.0085 });
        fingers.push({ bone: hand, a: mid, b: [curl * 1.6, -0.088 - l * 1.18, z + fan * 0.07], ra: 0.0085, rb: 0.0072 });
      });
      return [
        { bone: fore, a: [0, -0.235, 0], b: [0, -0.262, 0], ra: 0.0225 * m, rb: 0.021 * m, flat: [0.92, 1.1] },
        { bone: hand, a: [0, -0.012, 0], b: [0, -0.07, 0], ra: 0.021, rb: 0.024, flat: [0.62, 1.55] },
        { bone: hand, a: [-s * 0.004, -0.03, -0.026], r: [0.015, 0.03, 0.016] },
        ...fingers,
        { bone: hand, a: [-s * 0.004, -0.028, -0.034], b: [-s * 0.01, -0.066, -0.058], ra: 0.0125, rb: 0.0105 },
        { bone: hand, a: [-s * 0.01, -0.066, -0.058], b: [-s * 0.012, -0.095, -0.063], ra: 0.0105, rb: 0.0085 },
      ];
    }),
    color: ([, y]) => mix('#b0584a', y < -0.13 ? 0.16 : 0.05),
  };

  const EYE = { x: 0.0305, y: 0.167, z: -0.0655 };
  const head: Part = {
    grain: 0.0045, blend: 0.022,
    shapes: [
      { bone: B.head, a: [0, 0.2, 0.012], r: [0.0735, 0.096, 0.094] },
      // Rosto: maçãs suaves, mandíbula e queixo
      { bone: B.head, a: [0, 0.137, -0.022], r: [f ? 0.056 : 0.06, 0.066, 0.063] },
      { bone: B.head, a: [0, 0.082, -0.054], r: [f ? 0.019 : 0.026, 0.017, 0.021] },
      { bone: B.head, a: [-0.047, 0.106, 0.0], b: [0, 0.08, -0.045], ra: f ? 0.012 : 0.0165, rb: 0.015 },
      { bone: B.head, a: [0.047, 0.106, 0.0], b: [0, 0.08, -0.045], ra: f ? 0.012 : 0.0165, rb: 0.015 },
      { bone: B.head, a: [0, -0.02, 0.01], b: [0, 0.11, 0.016], ra: f ? 0.043 : 0.054 * b, rb: f ? 0.044 : 0.053 * b },
      { bone: B.head, a: [-0.038, 0.142, -0.05], r: [0.022, 0.018, 0.018] },
      { bone: B.head, a: [0.038, 0.142, -0.05], r: [0.022, 0.018, 0.018] },
      // Testa e sobrancelha
      { bone: B.head, a: [-0.034, 0.188, -0.0675], b: [0.034, 0.188, -0.0675], ra: f ? 0.0105 : 0.0135, rb: f ? 0.0105 : 0.0135 },
      { bone: B.head, a: [0, 0.18, -0.078], b: [0, 0.143, -0.0925], ra: 0.0062, rb: 0.0092 },
      { bone: B.head, a: [-0.0095, 0.1375, -0.0855], r: [0.0075, 0.0068, 0.0085] },
      { bone: B.head, a: [0.0095, 0.1375, -0.0855], r: [0.0075, 0.0068, 0.0085] },
      { bone: B.head, a: [-0.078, 0.15, 0.012], r: [0.0085, 0.029, 0.018] },
      { bone: B.head, a: [0.078, 0.15, 0.012], r: [0.0085, 0.029, 0.018] },
      // Órbita, com a abertura do olho em amêndoa
      { bone: B.head, a: [-EYE.x - 0.001, EYE.y - 0.0008, EYE.z - 0.014], r: [0.0158, 0.0066, 0.016], cut: true },
      { bone: B.head, a: [EYE.x + 0.001, EYE.y - 0.0008, EYE.z - 0.014], r: [0.0158, 0.0066, 0.016], cut: true },
      { bone: B.head, a: [-0.017, 0.1088, -0.0865], b: [0.017, 0.1088, -0.0865], ra: 0.0016, rb: 0.0016, cut: true },
    ],
    color: ([x, y, z]) => {
      const c = skin.clone();
      const near = (cx: number, cy: number, r: number) => Math.max(0, 1 - Math.hypot(Math.abs(x) - cx, y - cy) / r);
      if (z < -0.03) {
        c.lerp(new THREE.Color('#b5503e'), near(0.042, 0.14, 0.034) * 0.14 + near(0, 0.14, 0.016) * 0.1);
        // Lábios
        const lip = Math.hypot(x / 0.023, (y - 0.1085) / 0.0085);
        if (lip < 1) c.lerp(new THREE.Color(f ? '#93333a' : '#7d3a30'), Math.min(1, (1 - lip) * 3) * (f ? 0.62 : 0.42));
        c.lerp(new THREE.Color('#2c1512'), near(EYE.x, EYE.y + 0.003, 0.02) * (f ? 0.5 : 0.3));
      }
      // Linha da boca
      if (z < -0.06 && Math.abs(x) < 0.0185 && Math.abs(y - 0.1088) < 0.0017) c.multiplyScalar(0.45);
      // Barba por fazer
      if (!f && y < 0.125 && y > 0.06 && z < 0.02) c.lerp(new THREE.Color(look.hair), 0.2 * Math.min(1, (0.125 - y) / 0.03));
      return c;
    },
  };

  /** Altura da linha do cabelo conforme a profundidade: testa alta, costeleta, nuca. */
  const line = (z: number) => (z < -0.045 ? 0.232 : z < 0.0 ? 0.232 - ((z + 0.045) / 0.045) * 0.085 : z < 0.03 ? 0.147 - (z / 0.03) * 0.01 : 0.137 - Math.min(1, (z - 0.03) / 0.05) * (f ? 0.02 : 0.045));
  const thick = look.style === 'curto' ? 0.007 : look.style === 'faixa' ? 0.012 : 0.0085;
  const hairShapes: Shape[] = [
    { bone: B.head, a: [0, 0.2 + thick * 0.4, 0.013], r: [0.0735 + thick, 0.096 + thick, 0.094 + thick] },
    ...(look.style === 'faixa' ? [
      { bone: B.head, a: [0.006, 0.283, -0.036] as [number, number, number], r: [0.066, 0.031, 0.072] as [number, number, number] },
      { bone: B.head, a: [0, 0.27, 0.03] as [number, number, number], r: [0.074, 0.044, 0.08] as [number, number, number] },
    ] : []),
    ...(look.style === 'coque' ? [{ bone: B.head, a: [0, 0.292, 0.062] as [number, number, number], r: [0.046, 0.042, 0.044] as [number, number, number] }] : []),
  ];
  const strand = look.style === 'curto' ? 0.0011 : 0.0024;
  const hair: Part = {
    grain: 0.0058, blend: 0.014, shapes: hairShapes, trimBone: B.head,
    trim: ([x, y, z]) => {
      const a = Math.atan2(x, z + 0.02);
      const wave = Math.sin(a * 34 + y * 40) * strand + Math.sin(a * 15 - y * 60) * strand;
      return Math.max(line(z) - y + noise(x, y, z) * 0.003, -0.02 + wave * 4) * 0.8;
    },
    color: ([x, y, z]) => mix('#ffffff', 0.045 + 0.05 * Math.sin(Math.atan2(x, z + 0.02) * 34 + y * 40), new THREE.Color(look.hair)),
  };
  const brows: Part = {
    grain: 0.003, blend: 0.005,
    shapes: [-1, 1].map((s) => ({ bone: B.head, a: [s * 0.015, 0.1835, -0.0795], b: [s * 0.045, 0.1868, -0.0645], ra: f ? 0.0034 : 0.0046, rb: 0.0026 })),
    color: () => new THREE.Color(look.hair).multiplyScalar(0.8),
  };
  const parts: { part: Part; kind: 'skin' | 'shirt' | 'cloth' | 'hair' }[] = [
    { part: body, kind: 'skin' }, { part: hands, kind: 'skin' }, { part: head, kind: 'skin' }, { part: hair, kind: 'hair' }, { part: brows, kind: 'hair' },
  ];
  if (look.style === 'rabo') parts.push({
    kind: 'hair',
    part: {
      grain: 0.008, blend: 0.02,
      shapes: [
        { bone: B.tail, a: [0, 0, 0], b: [0, -0.02, 0.05], ra: 0.02, rb: 0.026 },
        { bone: B.tail, a: [0, -0.02, 0.05], b: [0, -0.16, 0.085], ra: 0.028, rb: 0.031 },
        { bone: B.tail, a: [0, -0.16, 0.085], b: [0, -0.34, 0.075], ra: 0.031, rb: 0.007 },
      ],
      color: ([x, y, z]) => mix('#ffffff', 0.04 + 0.05 * Math.sin(Math.atan2(x, z - 0.07) * 14 + y * 20), new THREE.Color(look.hair)),
    },
  });

  // Camisa: justa no peito, com folga na cintura; regata para as mulheres e o atacante.
  const tank = f || look.style === 'curto';
  const shirt: Part = {
    grain: 0.0095, blend: 0.045,
    shapes: [
      { bone: B.chest, a: [0, 0.13, 0.002], r: [0.163 * m, 0.135, 0.105] },
      { bone: B.chest, a: [0, 0.235, 0.012], r: [(tank ? 0.128 : 0.15) * m, 0.05, 0.068] },
      ...(f ? [-1, 1].map((s) => ({ bone: B.chest, a: [s * 0.056, 0.122, -0.058], r: [0.058, 0.056, 0.045] })) as Shape[]
        : [-1, 1].map((s) => ({ bone: B.chest, a: [s * 0.062 * b, 0.155, -0.05], r: [0.082 * b, 0.066, 0.042] })) as Shape[]),
      // Costas largas
      ...[-1, 1].map((s) => ({ bone: B.chest, a: [s * 0.085 * m, 0.1, 0.045], r: [0.068 * m, 0.12, 0.05] })) as Shape[],
      { bone: B.spine, a: [0, 0.13, 0], r: [(f ? 0.122 : 0.145) * (f ? 1 : b), 0.13, 0.094] },
      { bone: B.spine, a: [0, 0.03, 0.002], r: [(f ? 0.14 : 0.15) * (f ? 1 : b), 0.11, 0.102] },
      { bone: B.hip, a: [0, 0.03, 0.004], r: [f ? 0.16 : 0.158 * b, 0.085, 0.112] },
      ...(tank ? [] : both((s, arm) => [{ bone: arm, a: [s * 0.004, 0.0, 0], b: [s * 0.006, -0.17, 0], ra: 0.066 * m, rb: 0.063 * m }])),
    ],
    color: () => new THREE.Color('#ffffff'),
    trimBone: B.chest,
    // Decote e cavas
    trim: (p) => {
      const neck = (f ? 0.076 : 0.074) - Math.hypot(p[0], (p[1] - 0.305) * 0.95, (p[2] + 0.012) * 0.9);
      const armhole = tank ? Math.abs(p[0]) - (0.148 * m + Math.max(0, 0.13 - p[1]) * 0.5) : -1;
      return Math.max(neck, armhole);
    },
  };
  const hem = f ? -0.13 : -0.27;
  const shorts: Part = {
    grain: 0.0105, blend: 0.035,
    shapes: [
      { bone: B.hip, a: [0, -0.02, 0.006], r: [f ? 0.162 : 0.16 * b, 0.11, 0.116] },
      ...both((s, _a, _f, _h, leg) => [
        { bone: leg, a: [0, 0.01, 0.002], b: [s * 0.004, hem, 0], ra: f ? 0.1 : 0.104, rb: f ? 0.093 : 0.104 },
        { bone: B.hip, a: [s * 0.06, -0.055, 0.062], r: [0.075, 0.078, 0.066] },
      ]),
    ],
    color: ([x, y]) => new THREE.Color(look.shorts).multiplyScalar(1 + noise(x, y, 0) * 0.06),
  };
  const pads: Part = {
    grain: 0.009, blend: 0.015,
    shapes: both((s, _a, fore, _h, leg, shin, foot) => [
      { bone: leg, a: [0, -THIGH + 0.075, -0.004], b: [0, -THIGH, -0.004], ra: 0.058, rb: 0.056 },
      { bone: shin, a: [0, 0, -0.006], b: [0, -0.075, -0.002], ra: 0.056, rb: 0.052 },
      { bone: shin, a: [0, 0.0, -0.032], r: [0.042, 0.062, 0.036] },
      { bone: shin, a: [0, -SHIN + 0.1, 0.005], b: [0, -SHIN + 0.02, 0.005], ra: 0.0385, rb: 0.04 },
      // Tênis: calcanhar, peito do pé e bico
      { bone: foot, a: [0, -0.022, 0.032], r: [0.041, 0.047, 0.045] },
      { bone: foot, a: [0, -0.012, 0.01], b: [0, -0.04, -0.115], ra: 0.043, rb: 0.033, flat: [1.02, 1] },
      { bone: foot, a: [s * 0.004, -0.045, -0.135], r: [0.049, 0.031, 0.058] },
      { bone: foot, a: [0, -0.068, 0.036], b: [s * 0.004, -0.068, -0.14], ra: 0.044, rb: 0.049, flat: [1.02, 1] },
      ...(look.sleeves ? [
        { bone: fore, a: [0, -0.02, 0] as [number, number, number], b: [0, -0.215, 0] as [number, number, number], ra: 0.041 * m, rb: 0.03 * m },
        { bone: fore, a: [s * 0.007, -0.075, -0.006] as [number, number, number], r: [0.041 * m, 0.085, 0.045 * m] as [number, number, number] },
      ] : []),
    ]),
    color: ([, y, z], n, bone) => {
      if (bone === B.footL || bone === B.footR) {
        if (y < -0.062) return new THREE.Color(y < -0.076 ? '#2a2c33' : '#f3f2ee');
        if (Math.abs(z + 0.05) < 0.022 && Math.abs(n[0]) > 0.45) return new THREE.Color(look.jersey);
        return new THREE.Color(z < -0.02 && z > -0.1 && n[1] > 0.6 && Math.sin(z * 380) > 0.2 ? '#c9c9c6' : '#ecebe6');
      }
      if ((bone === B.shinL || bone === B.shinR) && y < -0.2) return new THREE.Color('#e9e8e4');
      return new THREE.Color(bone === B.foreL || bone === B.foreR ? look.sleeves! : look.pads);
    },
  };
  parts.push({ part: shirt, kind: 'shirt' }, { part: shorts, kind: 'cloth' }, { part: pads, kind: 'cloth' });
  if (look.style === 'faixa') parts.push({
    kind: 'cloth',
    part: {
      grain: 0.0062, blend: 0.006,
      shapes: [{ bone: B.head, a: [0, 0.212, 0.013], r: [0.0905, 0.1135, 0.111] }], trimBone: B.head,
      trim: ([, y, z]) => Math.abs(y - 0.226 + (z - 0.013) * 0.16) - 0.0135,
      color: () => new THREE.Color('#f0efeb'),
    },
  });
  // Olhos: globo, íris e pupila
  parts.push({
    kind: 'cloth',
    part: {
      grain: 0.0028, blend: 0.001,
      shapes: [-1, 1].map((s) => ({ bone: B.head, a: [s * EYE.x, EYE.y, EYE.z], r: [0.0125, 0.0125, 0.0125] })),
      color: ([x, y]) => {
        const d = Math.hypot(Math.abs(x) - EYE.x + 0.0008, y - EYE.y);
        return new THREE.Color(d < 0.0027 ? '#070605' : d < 0.0061 ? look.eyes : '#cfc8bf');
      },
    },
  });

  const all = parts.map((p) => p.part);
  const made = parts.map(({ part, kind }) => {
    const close = kind === 'shirt' || kind === 'cloth' ? [] : all.filter((q) => q !== part && (q === shirt || q === shorts));
    const g = mesher.build(part, part === body ? close : []);
    return { geometry: g, kind };
  });
  return (['skin', 'shirt', 'cloth', 'hair'] as const).map((kind) => ({ kind, geometry: join(made.filter((x) => x.kind === kind).map((x) => x.geometry)) }));
}

function join(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (list.length === 1) return list[0];
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color', 'skinIndex', 'skinWeight']) {
    const parts = list.map((g) => g.attributes[name] as THREE.BufferAttribute);
    const total = parts.reduce((n, p) => n + p.array.length, 0);
    const array = name === 'skinIndex' ? new Uint16Array(total) : new Float32Array(total);
    let at = 0;
    for (const p of parts) { array.set(p.array as Float32Array, at); at += p.array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(array, parts[0].itemSize));
  }
  const index: number[] = [];
  let base = 0;
  for (const g of list) {
    for (const i of g.index!.array) index.push(i + base);
    base += g.attributes.position.count;
    g.dispose();
  }
  out.setIndex(index);
  return out;
}

