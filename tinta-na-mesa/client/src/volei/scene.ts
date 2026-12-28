import * as THREE from 'three';
import { VOLEI, attackDir, type Plan, type VolleyWorld } from '../../../shared/volei';
import { AthleteModel } from './athlete';
import { ToonAthlete } from './cartoon/boneco';
import { JUICE } from './cartoon/config';
import { Effects } from './cartoon/efeitos';
import { flatten, toonBeach, toonSky } from './cartoon/praia';
import { screenSize, toon } from './cartoon/toon';

/** x da quadra = x, comprimento da quadra = z, altura = y. */
export type View = 'atras' | 'mesa';
/** Visual da partida: o de sempre, ou o cartoon em teste. As regras são as mesmas. */
export type Art = 'real' | 'cartoon';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const sandTexture = () => canvasTexture(512, 512, (g) => {
  g.fillStyle = '#d9b683';
  g.fillRect(0, 0, 512, 512);
  // Marcas de pisada e vento; repetem sem emenda porque são desenhadas nas bordas também.
  const blot = (x: number, y: number, r: number, color: string, a: number) => {
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
      const s = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      s.addColorStop(0, color);
      s.addColorStop(1, 'transparent');
      g.globalAlpha = a;
      g.fillStyle = s;
      g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  };
  for (let i = 0; i < 26; i++) blot(rnd(0, 512), rnd(0, 512), rnd(40, 110), Math.random() < 0.5 ? '#bf9762' : '#ecd0a2', 0.2);
  for (let i = 0; i < 120; i++) {
    const x = rnd(0, 512), y = rnd(0, 512), r = rnd(7, 16);
    blot(x, y, r, '#b08853', 0.22);
    blot(x - 3, y - 4, r * 0.8, '#f3d9ab', 0.24);
  }
  for (let i = 0; i < 9000; i++) {
    g.globalAlpha = rnd(0.1, 0.4);
    g.fillStyle = Math.random() < 0.5 ? '#8a6539' : '#fff0d0';
    g.fillRect(rnd(0, 512), rnd(0, 512), 1.3, 1.3);
  }
});

/**
 * A bola é um disco sempre de frente para a câmera, com a esfera calculada dentro dele. Uma esfera comum
 * estica perto das bordas da tela, por causa da lente; o disco paralelo à tela continua um círculo perfeito.
 */
const ballMaterial = () => new THREE.ShaderMaterial({
  alphaToCoverage: true,
  uniforms: { spin: { value: new THREE.Matrix3() }, eye: { value: new THREE.Matrix3() }, hot: { value: 0 }, tint: { value: new THREE.Color() }, flat2: { value: 0 } },
  vertexShader: 'varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform mat3 spin; uniform mat3 eye; uniform float hot; uniform vec3 tint; uniform float flat2; varying vec2 at;
    // 18 gomos: três faixas em cada face de um cubo inflado.
    vec4 panel(vec3 n) {
      vec3 a = abs(n);
      vec2 q; float face;
      if (a.x >= a.y && a.x >= a.z) { q = vec2(n.y, n.z) / a.x; face = n.x > 0.0 ? 0.0 : 1.0; }
      else if (a.y >= a.z) { q = vec2(n.z, n.x) / a.y; face = n.y > 0.0 ? 2.0 : 3.0; }
      else { q = vec2(n.x, n.y) / a.z; face = n.z > 0.0 ? 4.0 : 5.0; }
      float bend = q.y + 0.16 * sin(q.x * 1.57);
      float strip = clamp(floor((bend + 1.0) * 1.5), 0.0, 2.0);
      float inside = abs(fract((bend + 1.0) * 1.5) - 0.5) * 2.0;
      float seam = max(smoothstep(0.86, 1.0, inside), smoothstep(0.95, 1.0, max(abs(q.x), abs(q.y))));
      vec3 c = strip == 1.0 ? vec3(0.02, 0.13, 0.46) : vec3(1.0, 0.56, 0.02);
      if (face > 1.5 && face < 3.5) c = strip == 1.0 ? vec3(1.0, 0.56, 0.02) : vec3(0.88, 0.87, 0.82);
      return vec4(c, seam);
    }
    void main() {
      float r = length(at);
      float w = fwidth(r);
      float cover = 1.0 - smoothstep(1.0 - w, 1.0 + w * 0.5, r);
      if (cover <= 0.01) discard;
      vec3 n = vec3(at, sqrt(max(0.0, 1.0 - r * r)));
      vec3 world = eye * n;
      vec4 p = panel(spin * world);
      vec3 sun = normalize(vec3(-9.0, 13.0, 5.0));
      float lit = max(0.0, dot(world, sun));
      vec3 light = mix(vec3(0.50, 0.40, 0.30), vec3(0.62, 0.72, 0.80), world.y * 0.5 + 0.5) + vec3(1.0, 0.86, 0.66) * lit * 0.95;
      vec3 c = p.rgb * (1.0 - p.a * 0.55) * light;
      c += vec3(1.0, 0.92, 0.78) * pow(max(0.0, dot(world, normalize(sun + eye[2]))), 38.0) * 0.28;
      // Contorno escuro suave: a bola não some contra o céu nem contra a areia.
      c *= 1.0 - smoothstep(0.80, 1.0, r) * 0.55;
      if (flat2 > 0.5) {
        c = p.rgb * (1.0 - p.a * 0.75) * (dot(world, sun) > -0.05 ? 1.12 : 0.66);
        c += step(0.955, dot(world, normalize(sun + eye[2]))) * 0.6;
        c = mix(c, vec3(0.024, 0.007, 0.013), smoothstep(0.84 - w, 0.84 + w, r));
      }
      c = mix(c, tint, (1.0 - flat2 * 0.6) * hot * (0.22 + 0.6 * smoothstep(0.55, 0.95, r)));
      gl_FragColor = vec4(c, cover);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

const glowTexture = () => canvasTexture(128, 128, (g) => {
  const s = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  s.addColorStop(0, 'rgba(255,255,255,1)');
  s.addColorStop(0.45, 'rgba(255,255,255,.5)');
  s.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = s;
  g.fillRect(0, 0, 128, 128);
});

/** Céu de fim de tarde numa cúpula: a cor depende da altura, então o horizonte bate com o mar. */
const skyDome = () => new THREE.Mesh(new THREE.SphereGeometry(140, 24, 32), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 p;
    float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 q) {
      vec2 i = floor(q), f = fract(q);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    float cloud(vec2 q) { return noise(q) * 0.5 + noise(q * 2.1 + 3.0) * 0.28 + noise(q * 4.3 + 7.0) * 0.15 + noise(q * 8.7) * 0.07; }
    void main() {
      vec3 d = normalize(p);
      float h = max(d.y, 0.0);
      vec3 c = mix(vec3(1.0, 0.80, 0.56), vec3(0.98, 0.68, 0.48), smoothstep(0.0, 0.07, h));
      c = mix(c, vec3(0.52, 0.66, 0.75), smoothstep(0.05, 0.24, h));
      c = mix(c, vec3(0.15, 0.34, 0.55), smoothstep(0.18, 0.7, h));
      vec3 sunDir = normalize(vec3(-0.35, 0.10, -1.0));
      float sun = max(dot(d, sunDir), 0.0);
      // Nuvens compridas, acesas por baixo
      vec2 q = d.xz / (h + 0.09);
      float n = smoothstep(0.50, 0.78, cloud(q * vec2(0.55, 1.5) + 4.0)) * smoothstep(0.03, 0.16, h);
      c = mix(c, mix(vec3(1.0, 0.70, 0.50), vec3(0.93, 0.90, 0.90), smoothstep(0.08, 0.5, h)) + pow(sun, 8.0) * 0.25, n * 0.72);
      c += vec3(1.0, 0.72, 0.38) * (smoothstep(0.9992, 0.9996, sun) * 1.4 + pow(sun, 260.0) * 0.55 + pow(sun, 22.0) * 0.3);
      // Morros ao longe, em duas camadas de névoa
      float a = atan(d.x, -d.z);
      float far = 0.030 + 0.050 * pow(noise(vec2(a * 3.1 + 2.0, 0.0)), 2.0) + 0.012 * noise(vec2(a * 14.0, 3.0));
      far += 0.075 * exp(-pow((a - 0.42) * 7.5, 2.0)) + 0.045 * exp(-pow((a - 0.60) * 6.0, 2.0));
      float close = 0.012 + 0.042 * pow(noise(vec2(a * 4.7 + 9.0, 5.0)), 2.0) * smoothstep(0.05, 0.5, abs(a));
      c = mix(c, vec3(0.62, 0.50, 0.50), (1.0 - smoothstep(far - 0.001, far + 0.001, d.y)) * 0.62);
      c = mix(c, vec3(0.30, 0.30, 0.34), (1.0 - smoothstep(close - 0.001, close + 0.001, d.y)) * 0.72);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));

/** Areia: a mesma textura em três tamanhos misturados, para a repetição não aparecer. */
function sandMaterial(map: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 1, envMapIntensity: 0.4 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
      vec3 fine = texture2D(map, vMapUv).rgb;
      vec3 wide = texture2D(map, vMapUv.yx * 0.31 + 0.37).rgb;
      vec3 huge = texture2D(map, vMapUv * 0.067 + 0.11).rgb;
      vec3 mid = vec3(0.70, 0.48, 0.24);
      diffuseColor.rgb *= clamp(mid + 0.05 + (fine - mid) * 0.6 + (wide - mid) * 0.42 + (huge - mid) * 0.3, 0.0, 1.0);`);
  };
  return m;
}

/** Mar: ondas que chegam à areia, brilho do sol e espuma. */
const seaMaterial = (time: { value: number }) => new THREE.ShaderMaterial({
  uniforms: { time },
  transparent: true,
  vertexShader: 'varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float time; varying vec2 at;
    float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 q) {
      vec2 i = floor(q), f = fract(q);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    void main() {
      // 'sai' cresce da areia para o fundo.
      float sai = at.y + 55.0;
      float shore = 2.4 + sin(time * 0.55) * 1.0 + noise(vec2(at.x * 0.22, time * 0.12)) * 2.2;
      float depth = sai - shore;
      vec3 c = mix(vec3(0.16, 0.50, 0.50), vec3(0.03, 0.22, 0.34), smoothstep(0.0, 34.0, depth));
      c = mix(c, vec3(0.62, 0.50, 0.42), smoothstep(40.0, 108.0, sai) * 0.55);
      float wave = noise(vec2(at.x * 0.28, sai * 1.3 - time * 0.9)) + 0.5 * noise(vec2(at.x * 0.8 + time * 0.3, sai * 2.6 - time * 1.4));
      c += (wave - 0.75) * 0.10;
      // Caminho de luz do sol
      float path = exp(-pow((at.x + sai * 0.33) / (5.0 + sai * 0.10), 2.0));
      c += vec3(1.0, 0.68, 0.34) * path * smoothstep(0.86, 1.25, wave) * 0.85;
      // Rolos de espuma vindo para a praia
      float roll = fract(sai * 0.105 + time * 0.11 + noise(vec2(at.x * 0.09, 2.0)) * 0.7);
      float crest = smoothstep(0.90, 0.985, roll) * smoothstep(30.0, 5.0, sai) * smoothstep(0.35, 0.65, noise(vec2(at.x * 0.5, floor(sai * 0.105 + time * 0.11) * 7.0)));
      float edge = smoothstep(1.5, 0.0, abs(depth - 0.35)) * (0.55 + 0.45 * noise(vec2(at.x * 2.0, time)));
      c = mix(c, vec3(1.0, 0.95, 0.87), clamp(crest * 0.8 + edge, 0.0, 1.0));
      gl_FragColor = vec4(c, smoothstep(-0.3, 0.7, depth));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

const TRAIL = 26;
const SPARKS = 90;
/** Cor do golpe: borda e miolo do rastro. Fraco, bom, perfeito (dourado) e ataque forte (roxo). */
const AURA = [
  { edge: '#ffffff', core: '#ffffff', alpha: 0, wide: 0 },
  { edge: '#ffffff', core: '#ffffff', alpha: 0.5, wide: 0.85 },
  { edge: '#ffa800', core: '#fff45c', alpha: 1, wide: 1.6 },
  { edge: '#7a12ff', core: '#f0c4ff', alpha: 1, wide: 1.6 },
].map((a) => ({ ...a, edge: new THREE.Color(a.edge), core: new THREE.Color(a.core) }));
const GRAINS = 160;

export class VolleyScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  view: View = 'atras';
  private readonly scene = new THREE.Scene();
  private readonly light: THREE.WebGLRenderTarget;
  private readonly sky: THREE.WebGLCubeRenderTarget;
  private readonly eye = new THREE.PerspectiveCamera(50, 1, 0.5, 160);
  private readonly over = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 90);
  private readonly arena = new THREE.Group();
  private readonly models: (AthleteModel | ToonAthlete)[] = [];
  private readonly ball: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly roll = new THREE.Object3D();
  private readonly glow: THREE.Sprite;
  /** Céu, mar e coqueiros: ficam sempre atrás do lado adversário. */
  private readonly scenery = new THREE.Group();
  private readonly sea: { value: number } = { value: 0 };
  private readonly shadow: THREE.Mesh;
  /** Lugar da queda, anel que fecha na hora do toque e alvo da mira. */
  private readonly spot: THREE.Mesh;
  private readonly timing: THREE.Mesh;
  private readonly goalRing: THREE.Mesh;
  private readonly aims: THREE.Group[] = [];
  /** Arco de força no chão, um por atleta, e a parede de mãos em cima da rede. */
  private readonly arcs: THREE.Mesh[] = [];
  private readonly wall: THREE.Mesh;
  private readonly trail: THREE.Mesh;
  private readonly sparks: THREE.Points;
  private readonly glints: { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; aura: number }[] = [];
  private drip = 0;
  private trailAura = 0;
  private readonly mixed = new THREE.Color();
  private readonly trailAt: { x: number; y: number; z: number }[] = [];
  private readonly grains: { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number }[] = [];
  private readonly sand: THREE.Points;
  private readonly look = new THREE.Vector3(0, 1, 0);
  private readonly spin = new THREE.Vector3();
  private shakeT = 0;
  private shakeA = 0;
  private zoom = 0;
  private camX = 0;
  private camZ = 14;
  private width = 5.4;
  private w = 1;
  private h = 1;
  private ratio = Math.min(2, devicePixelRatio || 1);
  private slowFrames = 0;
  private readonly m3 = new THREE.Matrix3();
  private readonly v3 = new THREE.Vector3();
  private readonly look3 = new THREE.Vector3();

  /** Só no cartoon. */
  private readonly fx: Effects | null;
  private steps = 0;

  constructor(readonly art: Art = 'real') {
    const cartoon = art === 'cartoon';
    this.fx = cartoon ? new Effects() : null;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.canvas = this.renderer.domElement;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    const { scene } = this;
    scene.add(this.scenery);
    // O céu é desenhado uma vez só e vira imagem de fundo: não gasta o celular durante o jogo.
    const only = new THREE.Scene();
    const dome = cartoon ? toonSky() : skyDome();
    only.add(dome);
    this.sky = new THREE.WebGLCubeRenderTarget(1024, { colorSpace: THREE.SRGBColorSpace });
    new THREE.CubeCamera(0.1, 200, this.sky).update(this.renderer, only);
    scene.background = this.sky.texture;
    scene.fog = cartoon ? new THREE.Fog('#ffe3a8', 60, 170) : new THREE.Fog('#eec394', 38, 120);
    // O próprio céu ilumina pele, roupa e metal.
    const maker = new THREE.PMREMGenerator(this.renderer);
    this.light = maker.fromScene(only, 0.03, 1, 200);
    scene.environment = this.light.texture;
    scene.environmentIntensity = 0.55;
    maker.dispose();
    dome.geometry.dispose();
    dome.material.dispose();

    scene.add(cartoon ? new THREE.HemisphereLight('#ffffff', '#ffdcb8', 1.5) : new THREE.HemisphereLight('#cfe6ff', '#c08f58', 1.05));
    const sun = cartoon ? new THREE.DirectionalLight('#fff1d6', 2.3) : new THREE.DirectionalLight('#ffdca6', 3.3);
    sun.position.set(-9, 13, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 13, bottom: -13, near: 1, far: 40 });
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.03;
    scene.add(sun);

    const sandMap = sandTexture();
    sandMap.wrapS = sandMap.wrapT = THREE.RepeatWrapping;
    sandMap.repeat.set(26, 26);
    sandMap.anisotropy = 4;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), cartoon ? toon({ color: '#f5bd62' }) : sandMaterial(sandMap));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor, this.arena);
    if (cartoon) toonBeach(this.scenery, this.sea); else this.beach();

    this.ball = new THREE.Mesh(new THREE.CircleGeometry(1.12, 40), ballMaterial());
    this.ball.scale.setScalar(VOLEI.ballRadius * (cartoon ? 1.65 : 1.25));
    this.ball.material.uniforms.flat2.value = cartoon ? 1 : 0;
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, fog: false, toneMapped: false }));
    const flat = (g: THREE.BufferGeometry, color: string, opacity: number) => {
      const m = new THREE.Mesh(g.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false }));
      m.renderOrder = 2;
      return m;
    };
    this.shadow = flat(new THREE.CircleGeometry(0.2, 24), '#2a1a0a', 0.5);
    this.spot = flat(new THREE.RingGeometry(0.4, 0.5, 40), '#ffffff', 0.95);
    // O anel de tempo acompanha a bola e fica de frente para a câmera.
    this.timing = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 56, 1), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    this.goalRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.55, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    this.timing.renderOrder = this.goalRing.renderOrder = 5;
    this.timing.frustumCulled = false;
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      g.add(flat(new THREE.RingGeometry(0.42, 0.52, 40), '#fff', 1), flat(new THREE.CircleGeometry(0.42, 40), '#fff', 0.28), flat(new THREE.CircleGeometry(0.09, 20), '#fff', 1));
      g.visible = false;
      this.aims.push(g);
    }
    for (let i = 0; i < 4; i++) {
      const arc = flat(new THREE.RingGeometry(0.5, 0.68, 48, 1), '#fff', 1);
      const base = flat(new THREE.RingGeometry(0.46, 0.72, 48, 1), '#2b1420', 0.55);
      base.position.y = -0.004;
      arc.renderOrder = 3;
      arc.add(base);
      arc.visible = false;
      this.arcs.push(arc);
    }
    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.62), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
    const ribbon = new THREE.BufferGeometry();
    ribbon.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 9), 3));
    ribbon.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL * 12), 4));
    ribbon.setIndex(Array.from({ length: TRAIL - 1 }, (_, i) => [0, 1].flatMap((c) => { const a = i * 3 + c; return [a, a + 1, a + 3, a + 1, a + 4, a + 3]; })).flat());
    this.trail = new THREE.Mesh(ribbon, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
    this.trail.frustumCulled = false;
    const points = new THREE.BufferGeometry();
    points.setAttribute('position', new THREE.BufferAttribute(new Float32Array(GRAINS * 3), 3));
    this.sand = new THREE.Points(points, new THREE.PointsMaterial({ color: '#e6c591', size: 0.075, transparent: true, opacity: 0.9, depthWrite: false }));
    this.sand.frustumCulled = false;
    for (let i = 0; i < GRAINS; i++) this.grains.push({ x: 0, y: -5, z: 0, vx: 0, vy: 0, vz: 0, life: 0 });
    const lights = new THREE.BufferGeometry();
    lights.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
    lights.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SPARKS * 4), 4));
    this.sparks = new THREE.Points(lights, new THREE.PointsMaterial({ size: 0.13, map: glowTexture(), vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
    this.sparks.frustumCulled = false;
    for (let i = 0; i < SPARKS; i++) this.glints.push({ x: 0, y: -5, z: 0, vx: 0, vy: 0, vz: 0, life: 0, aura: 2 });
    if (this.fx) scene.add(this.fx.node);
    scene.add(this.sparks, this.ball, this.glow, this.shadow, this.spot, this.timing, this.goalRing, this.trail, this.sand, this.wall, ...this.arcs, ...this.aims);
  }

  /** Mar, coqueiros e guarda-sóis: só o fundo, longe da quadra. */
  private beach() {
    const mat = (color: string, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(280, 110), seaMaterial(this.sea));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(0, 0.05, -78);
    this.scenery.add(sea);
    const bark = mat('#6d5138');
    const leaf = new THREE.MeshStandardMaterial({ color: '#3b6b34', roughness: 0.85, side: THREE.DoubleSide });
    const frond = new THREE.PlaneGeometry(0.6, 2.9, 1, 6);
    frond.translate(0, 1.45, 0);
    const pos = frond.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getY(i) / 2.9;
      pos.setX(i, pos.getX(i) * Math.sin(Math.PI * (0.12 + t * 0.86)));
      pos.setZ(i, -t * t * 1.5);
    }
    frond.computeVertexNormals();
    for (const [x, z, h] of [[-9.5, -15, 6.5], [-12.5, -9, 7.6], [10, -16, 7.2], [12.5, -7, 6.4], [-6, -20, 5.6], [15, -12, 8]]) {
      const palm = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, h, 8), bark);
      trunk.position.y = h / 2;
      palm.add(trunk);
      for (let i = 0; i < 9; i++) {
        const f = new THREE.Mesh(frond, leaf);
        f.position.y = h;
        f.rotation.set(-1.05 - (i % 2) * 0.25, 0, 0);
        const holder = new THREE.Group();
        holder.rotation.y = (i / 9) * Math.PI * 2;
        f.position.y = 0;
        holder.position.y = h;
        holder.add(f);
        palm.add(holder);
      }
      palm.position.set(x, 0, z);
      palm.rotation.z = x > 0 ? 0.08 : -0.08;
      this.scenery.add(palm);
    }
    for (const [x, z, color] of [[-7.5, -13, '#c2452d'], [7.8, -13.5, '#e7e0cf'], [4, -18, '#2c6d86'], [-3, -17, '#d99a2b']] as const) {
      const top = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.6, 10), mat(color));
      top.position.set(x, 2.3, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 6), mat('#e8e4da'));
      pole.position.set(x, 1.15, z);
      // Cadeira de praia embaixo de cada guarda-sol
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 1.0), mat('#e9dfc8'));
      seat.position.set(x + 0.7, 0.32, z + 0.2);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.8), mat(color));
      back.position.set(x + 0.7, 0.6, z - 0.5);
      back.rotation.x = -0.95;
      this.scenery.add(top, pole, seat, back);
    }
  }

  /** Cadeira do juiz, ao lado do poste. */
  private referee(x: number) {
    const wood = new THREE.MeshStandardMaterial({ color: '#c9ccd1', roughness: 0.5, metalness: 0.4 });
    const g = new THREE.Group();
    const bar = (w: number, h: number, d: number, px: number, py: number, pz: number, rz = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood);
      m.position.set(px, py, pz);
      m.rotation.z = rz;
      m.castShadow = true;
      g.add(m);
    };
    for (const z of [-0.3, 0.3]) {
      bar(0.05, 1.75, 0.05, -0.22, 0.85, z, -0.12);
      bar(0.05, 1.75, 0.05, 0.22, 0.85, z, 0.12);
    }
    for (const y of [0.4, 0.8, 1.2]) bar(0.06, 0.04, 0.6, -0.3 + y * 0.11, y, 0);
    bar(0.52, 0.06, 0.66, 0, 1.7, 0);
    bar(0.05, 0.6, 0.62, 0.25, 2, 0);
    g.position.set(x, 0, 0);
    this.arena.add(g);
  }

  private court(width: number) {
    this.width = width;
    this.arena.clear();
    const tape = new THREE.MeshStandardMaterial({ color: this.fx ? '#ffffff' : '#1f4f94', roughness: 0.8 });
    const bold = this.fx ? 0.15 : 0.09;
    const line = (w: number, d: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), tape);
      m.position.set(x, 0.012, z);
      m.receiveShadow = true;
      this.arena.add(m);
    };
    const D = VOLEI.depth;
    for (const s of [-1, 1]) {
      line(bold, D * 2 + bold, (s * width) / 2, 0);
      line(width, bold, 0, s * D);
    }
    const top = VOLEI.netHeight;
    const netW = width + 1.1;
    const mesh = canvasTexture(64, 64, (g) => {
      g.strokeStyle = '#1b1d22';
      g.lineWidth = 7;
      g.strokeRect(0, 0, 64, 64);
    });
    mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping;
    mesh.repeat.set(netW * 9, 8);
    mesh.anisotropy = 4;
    const net = new THREE.Mesh(new THREE.PlaneGeometry(netW, 0.86), new THREE.MeshStandardMaterial({ map: mesh, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, alphaTest: 0.05 }));
    net.position.set(0, top - 0.46, 0);
    this.arena.add(net);
    const white = new THREE.MeshStandardMaterial({ color: '#f4f1e8', roughness: 0.7 });
    for (const [y, h] of [[top - 0.035, this.fx ? 0.13 : 0.08], [top - 0.9, 0.05]]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(netW, h, 0.03), white);
      band.position.set(0, y, 0);
      band.castShadow = true;
      this.arena.add(band);
    }
    if (!this.fx) this.referee(netW / 2 + 0.95);
    const pole = new THREE.MeshStandardMaterial({ color: '#d7d9dc', roughness: 0.4, metalness: 0.5 });
    const pad = new THREE.MeshStandardMaterial({ color: '#1f4f94', roughness: 0.85 });
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, top + 0.15, 12), pole);
      p.position.set((s * netW) / 2 + s * 0.1, (top + 0.15) / 2, 0);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.5, 14), pad);
      c.position.set(p.position.x, 0.75, 0);
      p.castShadow = c.castShadow = true;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.7, 8), new THREE.MeshStandardMaterial({ color: '#d8362a' }));
      rod.position.set((s * width) / 2, top + 0.1, 0);
      this.arena.add(p, c, rod);
    }
    if (!this.fx) return;
    // Dentro da quadra a areia é mais clara: o olho acha o campo na hora.
    const inside = new THREE.Mesh(new THREE.BoxGeometry(width, 0.01, D * 2), new THREE.MeshStandardMaterial({ color: '#ffd98c' }));
    inside.position.y = 0.004;
    inside.receiveShadow = true;
    this.arena.add(inside);
    flatten(this.arena);
  }

  /** Prepara quadra e atletas para uma partida nova. `looks` diz qual atleta é cada jogador. */
  setup(world: VolleyWorld, looks: readonly number[], view: View, me = 0) {
    this.view = view;
    // Quem joga do outro lado também vê o mar à frente.
    this.scenery.rotation.y = this.scene.backgroundRotation.y = world.players[me].side === 0 ? 0 : Math.PI;
    this.court(world.width);
    for (const m of this.models.splice(0)) {
      this.scene.remove(m.root);
      m.dispose();
    }
    for (const p of world.players) {
      const model = this.fx ? new ToonAthlete(looks[p.id]) : new AthleteModel(looks[p.id]);
      this.models.push(model);
      this.scene.add(model.root);
    }
    this.camX = 0;
    this.resize(this.w, this.h);
  }

  resize(w: number, h: number) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    screenSize.value.set(this.w, this.h);
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(this.w, this.h, false);
    const aspect = this.w / this.h;
    this.eye.aspect = aspect;
    this.eye.fov = aspect < 0.8 ? 58 : aspect < 1.2 ? 48 : 38;
    this.eye.updateProjectionMatrix();
    // Vista da mesa: a quadra inteira, com a rede no meio da tela.
    const long = Math.max(VOLEI.depth * 2 + 3.4, (this.width + 1.6) / aspect);
    Object.assign(this.over, { top: long / 2, bottom: -long / 2, left: (-long * aspect) / 2, right: (long * aspect) / 2 });
    this.over.updateProjectionMatrix();
  }

  /** Ponto da quadra em pixels da tela. */
  project(x: number, y: number, z: number) {
    this.v3.set(x, z, y).project(this.camera);
    return { x: (this.v3.x * 0.5 + 0.5) * this.w, y: (0.5 - this.v3.y * 0.5) * this.h };
  }

  private get camera(): THREE.Camera {
    return this.view === 'mesa' ? this.over : this.eye;
  }

  shake(amount: number) {
    this.shakeA = Math.max(this.shakeA, amount * (this.fx ? JUICE.shake : 1));
    this.shakeT = 0.35;
  }

  punch(amount: number) {
    this.zoom = Math.max(this.zoom, amount * (this.fx ? JUICE.zoom : 1));
  }

  /** Efeitos que só o cartoon tem; no visual realista não fazem nada. */
  impact(x: number, y: number, z: number, aura: number, power: number) {
    this.fx?.hit(x, y, z, aura === 3 ? '#a43dff' : aura === 2 ? '#ffb800' : '#ffffff', power);
  }

  confetti(x: number, y: number) {
    this.fx?.confetti(x, y);
  }

  leap(x: number, y: number, amount: number) {
    this.fx?.column(x, y, amount);
  }

  /** Faíscas na cor do golpe, no ponto em que a mão bate na bola. */
  burst(x: number, y: number, z: number, aura: number) {
    let n = aura === 3 ? 34 : 16;
    for (const g of this.glints) {
      if (g.life > 0) continue;
      if (n-- <= 0) break;
      const a = Math.random() * Math.PI * 2;
      const up = rnd(-0.6, 1);
      const v = rnd(1.2, aura === 3 ? 5 : 3.2);
      Object.assign(g, { x, y: z, z: y, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: up * v, life: rnd(0.25, 0.55), aura });
    }
  }

  /** Move as faíscas; bola dourada ou roxa ainda solta algumas pelo caminho. */
  private stepSparks(dt: number, aura: number) {
    this.drip += aura >= 2 ? dt * (aura === 3 ? 70 : 22) : -this.drip;
    const at = this.sparks.geometry.attributes.position as THREE.BufferAttribute;
    const color = this.sparks.geometry.attributes.color as THREE.BufferAttribute;
    const from = this.ball.position;
    this.glints.forEach((g, i) => {
      if (g.life <= 0 && this.drip >= 1) {
        this.drip--;
        Object.assign(g, { x: from.x + rnd(-0.1, 0.1), y: from.y + rnd(-0.1, 0.1), z: from.z + rnd(-0.1, 0.1), vx: rnd(-0.4, 0.4), vy: rnd(-0.3, 0.5), vz: rnd(-0.4, 0.4), life: rnd(0.25, 0.5), aura });
      }
      g.life -= dt;
      g.vy -= 3 * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.z += g.vz * dt;
      const { core, edge } = AURA[g.aura];
      const c = i % 3 ? edge : core;
      at.setXYZ(i, g.x, g.life > 0 ? g.y : -5, g.z);
      color.setXYZW(i, c.r, c.g, c.b, Math.min(1, Math.max(0, g.life) * 5));
    });
    this.drip = Math.min(this.drip, 3);
    at.needsUpdate = color.needsUpdate = true;
  }

  puff(x: number, y: number, n: number, force: number) {
    if (this.fx) { this.fx.column(x, y, Math.min(1.2, force * 0.7)); return; }
    for (const g of this.grains) {
      if (g.life > 0) continue;
      if (n-- <= 0) break;
      const a = Math.random() * Math.PI * 2;
      const v = rnd(0.2, 1) * force;
      Object.assign(g, { x, y: 0.05, z: y, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rnd(0.8, 2) * force, life: rnd(0.4, 0.8) });
    }
  }

  /** `me` é quem a câmera acompanha; `eyes` quem recebe marcas de ajuda. */
  render(world: VolleyWorld, mix: number, dt: number, me: number, eyes: readonly number[]) {
    const { ball, plan } = world;
    const bx = ball.prevX + (ball.x - ball.prevX) * mix;
    const by = ball.prevY + (ball.y - ball.prevY) * mix;
    const bz = ball.prevZ + (ball.z - ball.prevZ) * mix;
    const time = world.timeScale;

    world.players.forEach((p, i) => {
      const m = this.models[i];
      const mine = plan?.player === p.id;
      m.prepare(mine && plan!.kind !== 'saque' ? plan!.kind : null);
      const holding = ball.inHand && world.server === p.id;
      m.update(p, mix, dt * time, world.clock, holding ? -1 : mine ? Math.max(0.001, world.timeLeft) : Infinity, { x: bx, y: by, z: bz });
    });

    this.sea.value += dt;
    if (this.fx) {
      this.fx.step(dt * time, this.ratio);
      // Poeira de quem corre rápido ou mergulha, e fumaça atrás de quem sobe.
      this.steps += dt * time;
      if (this.steps > 0.085) {
        this.steps = 0;
        for (const p of world.players) {
          if (p.pose === 'mergulho' && p.poseT < 0.35) this.fx.tuft(p.x, p.y, 0.12, 0.26);
          else if (p.vz > 1 && p.z > 0.05) this.fx.tuft(p.x, p.y, p.z * JUICE.jump, 0.24);
          else if (p.z === 0 && Math.hypot(p.vx, p.vy) > 4) this.fx.tuft(p.x, p.y, 0.08, 0.13);
        }
      }
    }
    this.ball.position.set(bx, bz, by);
    const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
    if (!ball.inHand && speed > 0.1) {
      this.spin.set(ball.vy, 0, -ball.vx).normalize();
      this.roll.rotateOnWorldAxis(this.spin, dt * time * Math.min(22, 3 + speed * 1.4));
    }
    const aura = AURA[ball.aura] ?? AURA[0];
    this.glow.visible = ball.aura >= 2 && !ball.inHand;
    (this.glow.material as THREE.SpriteMaterial).color.copy(aura.edge);
    (this.glow.material as THREE.SpriteMaterial).opacity = ball.power ? 0.85 : 0.8;
    this.glow.position.copy(this.ball.position);
    this.glow.scale.setScalar(VOLEI.ballRadius * ((ball.power ? 6 : 5.4) + Math.sin(world.clock * 40) * 0.4));
    this.shadow.position.set(bx, 0.03, by);
    this.shadow.scale.setScalar(Math.max(0.55, 1.25 - bz * 0.13));
    this.shadow.visible = !ball.inHand;
    this.marks(world, plan, eyes);
    this.stepSand(dt * time);
    this.stepSparks(dt * time, ball.inHand ? 0 : ball.aura);
    this.moveCamera(world, bx, by, bz, dt, me);
    this.drawTrail(bx, by, bz, ball.aura >= 2 || ball.hot > 6 ? Math.max(1, ball.aura) : 0);
    this.ball.quaternion.copy(this.camera.quaternion);
    // O brilho fica atrás da bola: ela continua nítida e redonda no ataque.
    this.glow.position.sub(this.camera.position).multiplyScalar(1 + (VOLEI.ballRadius * 1.5) / this.ball.position.distanceTo(this.camera.position)).add(this.camera.position);
    const { uniforms } = this.ball.material;
    this.camera.updateMatrixWorld();
    uniforms.eye.value.setFromMatrix4(this.camera.matrixWorld);
    this.roll.updateMatrix();
    uniforms.spin.value.copy(this.m3.setFromMatrix4(this.roll.matrix)).transpose();
    uniforms.hot.value += ((ball.power ? 0.85 : ball.aura === 2 ? 0.6 : 0) - uniforms.hot.value) * (1 - Math.exp(-dt * 20));
    if (ball.aura >= 2) uniforms.tint.value.copy(aura.edge);
    this.timing.quaternion.copy(this.camera.quaternion);
    this.goalRing.quaternion.copy(this.camera.quaternion);
    this.renderer.render(this.scene, this.camera);
  }

  /** Fita que afina atrás da bola, de frente para a câmera: miolo claro e bordas na cor do golpe. */
  private drawTrail(x: number, y: number, z: number, aura: number) {
    // Golpe novo, rastro novo: a cor antiga não se mistura.
    if (aura !== this.trailAura) this.trailAt.length = Math.min(1, this.trailAt.length);
    this.trailAura = aura;
    this.trailAt.unshift({ x, y: z, z: y });
    if (this.trailAt.length > TRAIL) this.trailAt.length = TRAIL;
    const show = aura > 0 && this.trailAt.length > 2;
    this.trail.visible = show;
    if (!show) return;
    const at = this.trail.geometry.attributes.position as THREE.BufferAttribute;
    const color = this.trail.geometry.attributes.color as THREE.BufferAttribute;
    const n = this.trailAt.length;
    const { edge, core, alpha, wide } = AURA[aura];
    const eye = this.camera.position;
    for (let i = 0; i < TRAIL; i++) {
      const p = this.trailAt[Math.min(i, n - 1)];
      const q = this.trailAt[Math.min(i + 1, n - 1)];
      const o = this.trailAt[Math.max(0, Math.min(i - 1, n - 2))];
      this.v3.set(o.x - q.x, o.y - q.y, o.z - q.z).cross(this.look3.set(p.x - eye.x, p.y - eye.y, p.z - eye.z));
      const k = Math.max(0, 1 - i / (n - 1));
      this.v3.normalize().multiplyScalar(VOLEI.ballRadius * wide * k ** 0.7);
      at.setXYZ(i * 3, p.x + this.v3.x, p.y + this.v3.y, p.z + this.v3.z);
      at.setXYZ(i * 3 + 1, p.x, p.y, p.z);
      at.setXYZ(i * 3 + 2, p.x - this.v3.x, p.y - this.v3.y, p.z - this.v3.z);
      const a = alpha * k;
      color.setXYZW(i * 3, edge.r, edge.g, edge.b, a * 0.8);
      // O miolo claro vai virando a cor da borda na ponta.
      this.mixed.lerpColors(edge, core, Math.min(1, k * 1.4));
      color.setXYZW(i * 3 + 1, this.mixed.r, this.mixed.g, this.mixed.b, a);
      color.setXYZW(i * 3 + 2, edge.r, edge.g, edge.b, a * 0.8);
    }
    at.needsUpdate = color.needsUpdate = true;
  }

  private marks(world: VolleyWorld, plan: Plan | null, eyes: readonly number[]) {
    this.arcs.forEach((arc, i) => {
      const p = world.players[i];
      arc.visible = !!p && p.charge > 0.04 && p.z < 0.02;
      if (!arc.visible) return;
      arc.position.set(p.x, 0.05, p.y);
      // Gira para encher a partir do fundo da tela.
      arc.rotation.y = -Math.PI / 2;
      arc.geometry.setDrawRange(0, Math.ceil(p.charge * 48) * 6);
      (arc.material as THREE.MeshBasicMaterial).color.set(p.charge >= 1 ? '#b04dff' : p.charge >= 0.75 ? '#ffc21a' : '#ffffff');
      arc.scale.setScalar(p.charge >= 1 ? 1.08 + Math.sin(world.clock * 26) * 0.06 : 1);
    });
    const guard = world.players.find((p) => eyes.includes(p.id) && world.guarding(p));
    this.wall.visible = !!guard;
    if (guard) {
      const paint = this.wall.material as THREE.MeshBasicMaterial;
      this.wall.position.set(guard.x, VOLEI.netHeight + 0.34, 0);
      this.wall.scale.x = VOLEI.guard.half * 2 * world.traits[guard.id].block;
      paint.color.set(guard.charge >= 0.75 ? '#ffc21a' : '#ffffff');
      paint.opacity = 0.24 + guard.charge * 0.36;
    }
    const own = plan && eyes.includes(plan.player);
    const live = world.phase === 'jogo' && !!plan;
    // Queda: branca se for sua, vermelha se vai para fora.
    this.spot.visible = live && plan!.kind === 'manchete';
    if (this.spot.visible) {
      const p = plan!;
      const x = p.out ? p.landX : p.x;
      const y = p.out ? p.landY : p.y;
      this.spot.position.set(x, 0.035, y);
      const mat = this.spot.material as THREE.MeshBasicMaterial;
      mat.color.set(p.out ? '#e2341d' : own ? '#ffffff' : '#5b4630');
      mat.opacity = own ? 0.95 : 0.5;
      this.spot.scale.setScalar(own ? 1.25 + Math.sin(world.clock * 9) * 0.08 : 1);
    }
    // Para quem bloqueia, o anel fecha na hora de soltar.
    const foe = !!guard && plan?.kind === 'ataque';
    const left = world.timeLeft - (foe ? VOLEI.guard.lead : 0);
    const ring = (!!own || foe) && !plan!.out && left < 0.95 && left > -0.2 && (live || plan!.kind === 'saque');
    this.timing.visible = this.goalRing.visible = ring;
    if (ring) {
      const mat = this.timing.material as THREE.MeshBasicMaterial;
      const now = Math.abs(left) <= (foe ? 0.1 : world.perfectWindow);
      mat.color.set(now ? '#ffe04a' : left < 0 ? '#ff5a3c' : '#ffffff');
      const base = 0.3;
      this.setRing(base + Math.max(0, left) * 1.05, now ? 0.07 : 0.045);
      this.goalRing.scale.setScalar(base);
      (this.goalRing.material as THREE.MeshBasicMaterial).color.set(now ? '#ffe04a' : '#ffffff');
      this.timing.position.copy(this.ball.position);
      this.goalRing.position.copy(this.ball.position);
    }
    this.aims.forEach((g, i) => {
      const p = world.players[eyes[i]];
      const on = !!p && !!p.press && p.press.mode !== 'campo' && plan?.player === p.id;
      g.visible = on;
      if (!on) return;
      const t = world.aimTarget(p);
      g.position.set(t.x, 0.05, t.y);
      g.scale.setScalar(p.aimY < -0.55 && p.press!.mode === 'ataque' ? 0.8 : 1.15);
      for (const c of g.children) ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(p.aimY < -0.55 && p.press!.mode === 'ataque' ? '#7fe3ff' : '#ff3d2e');
    });
  }

  /** Anel de espessura constante, para não virar uma faixa quando está grande. */
  private setRing(radius: number, thick: number) {
    const a = this.timing.geometry.attributes.position as THREE.BufferAttribute;
    const n = a.count / 2;
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * Math.PI * 2;
      a.setXY(i, Math.cos(t) * (radius - thick / 2), Math.sin(t) * (radius - thick / 2));
      a.setXY(i + n, Math.cos(t) * (radius + thick / 2), Math.sin(t) * (radius + thick / 2));
    }
    a.needsUpdate = true;
  }

  private stepSand(dt: number) {
    const a = this.sand.geometry.attributes.position as THREE.BufferAttribute;
    this.grains.forEach((g, i) => {
      if (g.life > 0) {
        g.life -= dt;
        g.vy -= 7 * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.z += g.vz * dt;
        if (g.y < 0) g.life = 0;
      }
      a.setXYZ(i, g.x, g.life > 0 ? g.y : -5, g.z);
    });
    a.needsUpdate = true;
  }

  private moveCamera(world: VolleyWorld, bx: number, by: number, bz: number, dt: number, me: number) {
    this.shakeT = Math.max(0, this.shakeT - dt);
    if (!this.shakeT) this.shakeA = 0;
    this.zoom *= Math.exp(-dt * 5);
    const s = this.shakeA * (this.shakeT / 0.35);
    const sx = rnd(-s, s);
    const sy = rnd(-s, s);
    if (this.view === 'mesa') {
      this.over.position.set(sx, 30, 15 + sy);
      this.over.lookAt(sx, 0, sy);
      return;
    }
    const p = world.players[me];
    const back = -attackDir(p.side);
    const portrait = this.w / this.h < 0.8;
    const k = 1 - Math.exp(-dt * 4.5);
    const wide = this.width > 6;
    const far = portrait ? (wide ? 1.6 : 0) : 1;
    const follow = p.x * 0.5 + bx * 0.32;
    this.camX += (follow - this.camX) * k;
    this.look.y += (1 + Math.max(0, bz - 3) * 0.35 - this.look.y) * k;
    // Chega perto quando a jogada é na rede e abre quando a bola vem para o fundo.
    const drop = world.plan && world.side === p.side ? world.plan.y * back : 0;
    const deep = Math.max(p.y * back, drop, by * back * 0.8);
    const wantZ = Math.min(portrait ? 14.6 : 14, Math.max(portrait ? 11.2 : 11.6, deep + 6.4)) + far;
    this.camZ += (wantZ - this.camZ) * (1 - Math.exp(-dt * 2.6));
    const z = this.camZ - this.zoom * 1.6;
    this.eye.position.set(this.camX + sx, (portrait ? 6.3 : 5.2) - this.zoom * 0.5 + sy, back * z);
    this.eye.lookAt(this.camX * 0.86 + sx, this.look.y + sy, back * (this.camZ - (portrait ? 12.8 : 13.4)));
  }

  /** Celular lento: baixa a resolução aos poucos em vez de travar. */
  adapt(raw: number) {
    this.slowFrames = raw > 0.024 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 0.5);
    if (this.slowFrames > 50 && this.ratio > 1) {
      this.ratio = Math.max(1, this.ratio - 0.35);
      this.slowFrames = 0;
      this.resize(this.w, this.h);
    }
  }

  dispose() {
    this.models.forEach((m) => m.dispose());
    this.models.forEach((m) => this.scene.remove(m.root));
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const x of [m.material].flat()) {
        (x as THREE.MeshStandardMaterial | undefined)?.map?.dispose();
        x?.dispose();
      }
    });
    this.light.dispose();
    this.sky.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
