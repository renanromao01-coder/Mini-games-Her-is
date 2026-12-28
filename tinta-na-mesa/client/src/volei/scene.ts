import * as THREE from 'three';
import { VOLEI, attackDir, type Plan, type VolleyWorld } from '../../../shared/volei';
import { AthleteModel, LOOKS } from './athlete';

/** x da quadra = x, comprimento da quadra = z, altura = y. */
export type View = 'atras' | 'mesa';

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
  for (let i = 0; i < 190; i++) {
    const x = rnd(0, 512), y = rnd(0, 512), r = rnd(7, 16);
    blot(x, y, r, '#a37c4c', 0.3);
    blot(x - 3, y - 4, r * 0.8, '#f3d9ab', 0.34);
  }
  for (let i = 0; i < 9000; i++) {
    g.globalAlpha = rnd(0.1, 0.4);
    g.fillStyle = Math.random() < 0.5 ? '#8a6539' : '#fff0d0';
    g.fillRect(rnd(0, 512), rnd(0, 512), 1.3, 1.3);
  }
});

const ballTexture = () => canvasTexture(256, 128, (g) => {
  g.fillStyle = '#f7f4ea';
  g.fillRect(0, 0, 256, 128);
  const colors = ['#ffc928', '#f7f4ea', '#1f66b8'];
  for (let i = 0; i < 6; i++) {
    g.fillStyle = colors[i % 3];
    g.beginPath();
    g.moveTo(i * 42.7, 0);
    g.bezierCurveTo(i * 42.7 + 46, 40, i * 42.7 - 30, 90, i * 42.7 + 10, 128);
    g.lineTo(i * 42.7 + 52, 128);
    g.bezierCurveTo(i * 42.7 + 12, 90, i * 42.7 + 88, 40, i * 42.7 + 42.7, 0);
    g.fill();
  }
  g.strokeStyle = '#0003';
  g.lineWidth = 1.5;
  for (let i = 0; i < 12; i++) {
    g.beginPath();
    g.moveTo(i * 21.3, 0);
    g.bezierCurveTo(i * 21.3 + 46, 40, i * 21.3 - 30, 90, i * 21.3 + 10, 128);
    g.stroke();
  }
});

/** Céu de fim de tarde numa cúpula: a cor depende da altura, então o horizonte bate com o mar. */
const skyDome = () => new THREE.Mesh(new THREE.SphereGeometry(140, 24, 32), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 p;
    void main() {
      vec3 d = normalize(p);
      float h = max(d.y, 0.0);
      vec3 c = mix(vec3(1.0, 0.83, 0.62), vec3(0.98, 0.72, 0.52), smoothstep(0.0, 0.06, h));
      c = mix(c, vec3(0.55, 0.70, 0.78), smoothstep(0.04, 0.2, h));
      c = mix(c, vec3(0.20, 0.42, 0.62), smoothstep(0.16, 0.6, h));
      float sun = max(dot(d, normalize(vec3(-0.35, 0.07, -1.0))), 0.0);
      c += vec3(1.0, 0.75, 0.4) * (pow(sun, 900.0) * 1.2 + pow(sun, 30.0) * 0.28);
      gl_FragColor = vec4(c, 1.0);
    }`,
}));

const TRAIL = 22;
const GRAINS = 160;

export class VolleyScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  view: View = 'atras';
  private readonly scene = new THREE.Scene();
  private readonly eye = new THREE.PerspectiveCamera(50, 1, 0.5, 160);
  private readonly over = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 90);
  private readonly arena = new THREE.Group();
  private readonly models: AthleteModel[] = [];
  private readonly ball: THREE.Mesh;
  private readonly glow: THREE.Mesh;
  private readonly shadow: THREE.Mesh;
  /** Lugar da queda, anel que fecha na hora do toque e alvo da mira. */
  private readonly spot: THREE.Mesh;
  private readonly timing: THREE.Mesh;
  private readonly goalRing: THREE.Mesh;
  private readonly aims: THREE.Group[] = [];
  private readonly trail: THREE.InstancedMesh;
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
  private readonly m4 = new THREE.Matrix4();
  private readonly v3 = new THREE.Vector3();

  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.canvas = this.renderer.domElement;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    const { scene } = this;
    scene.add(skyDome());
    scene.fog = new THREE.Fog('#f2d2a4', 34, 95);

    scene.add(new THREE.HemisphereLight('#d5ecff', '#c99a62', 1.75));
    const sun = new THREE.DirectionalLight('#ffe2b4', 3.1);
    sun.position.set(-9, 13, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 13, bottom: -13, near: 1, far: 40 });
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.03;
    scene.add(sun);

    const sandMap = sandTexture();
    sandMap.wrapS = sandMap.wrapT = THREE.RepeatWrapping;
    sandMap.repeat.set(21, 21);
    sandMap.anisotropy = 4;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ map: sandMap, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor, this.arena);
    this.beach();

    this.ball = new THREE.Mesh(new THREE.SphereGeometry(VOLEI.ballRadius * 1.25, 28, 20), new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.55 }));
    this.ball.castShadow = true;
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(VOLEI.ballRadius * 2.1, 16, 12), new THREE.MeshBasicMaterial({ color: '#ff8a1e', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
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
    this.trail = new THREE.InstancedMesh(new THREE.SphereGeometry(VOLEI.ballRadius * 1.15, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.28, depthWrite: false }), TRAIL);
    this.trail.frustumCulled = false;
    const points = new THREE.BufferGeometry();
    points.setAttribute('position', new THREE.BufferAttribute(new Float32Array(GRAINS * 3), 3));
    this.sand = new THREE.Points(points, new THREE.PointsMaterial({ color: '#e6c591', size: 0.075, transparent: true, opacity: 0.9, depthWrite: false }));
    this.sand.frustumCulled = false;
    for (let i = 0; i < GRAINS; i++) this.grains.push({ x: 0, y: -5, z: 0, vx: 0, vy: 0, vz: 0, life: 0 });
    scene.add(this.ball, this.glow, this.shadow, this.spot, this.timing, this.goalRing, this.trail, this.sand, ...this.aims);
  }

  /** Mar, coqueiros e guarda-sóis: só o fundo, longe da quadra. */
  private beach() {
    const mat = (color: string, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(260, 90), new THREE.MeshStandardMaterial({ color: '#23809a', roughness: 0.35, metalness: 0.1 }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(0, 0.03, -68);
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(260, 0.8), new THREE.MeshBasicMaterial({ color: '#f7efe0' }));
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(0, 0.04, -23);
    this.scene.add(sea, foam);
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
      this.scene.add(palm);
    }
    for (const [x, z, color] of [[-7.5, -13, '#c2452d'], [7.8, -13.5, '#e7e0cf'], [4, -18, '#2c6d86'], [-3, -17, '#d99a2b']] as const) {
      const top = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.6, 10), mat(color));
      top.position.set(x, 2.3, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 6), mat('#e8e4da'));
      pole.position.set(x, 1.15, z);
      this.scene.add(top, pole);
    }
  }

  private court(width: number) {
    this.width = width;
    this.arena.clear();
    const tape = new THREE.MeshStandardMaterial({ color: '#1f4f94', roughness: 0.8 });
    const line = (w: number, d: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), tape);
      m.position.set(x, 0.012, z);
      m.receiveShadow = true;
      this.arena.add(m);
    };
    const D = VOLEI.depth;
    for (const s of [-1, 1]) {
      line(0.09, D * 2 + 0.09, (s * width) / 2, 0);
      line(width, 0.09, 0, s * D);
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
    for (const [y, h] of [[top - 0.035, 0.08], [top - 0.9, 0.05]]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(netW, h, 0.03), white);
      band.position.set(0, y, 0);
      band.castShadow = true;
      this.arena.add(band);
    }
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
  }

  /** Prepara quadra e atletas para uma partida nova. `looks` diz qual atleta é cada jogador. */
  setup(world: VolleyWorld, looks: readonly number[], view: View) {
    this.view = view;
    this.court(world.width);
    for (const m of this.models.splice(0)) {
      this.scene.remove(m.root);
      m.dispose();
    }
    for (const p of world.players) {
      const model = new AthleteModel(LOOKS[looks[p.id]]);
      this.models.push(model);
      this.scene.add(model.root);
    }
    this.camX = 0;
    this.resize(this.w, this.h);
  }

  resize(w: number, h: number) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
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
    this.shakeA = Math.max(this.shakeA, amount);
    this.shakeT = 0.35;
  }

  punch(amount: number) {
    this.zoom = Math.max(this.zoom, amount);
  }

  puff(x: number, y: number, n: number, force: number) {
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
      m.prepare(mine && plan!.kind !== 'ataque' && plan!.kind !== 'saque' ? (plan!.kind as 'manchete' | 'levantamento') : null);
      const holding = ball.inHand && world.server === p.id;
      m.update(p, mix, dt * time, world.clock, holding ? -1 : mine ? Math.max(0.001, world.timeLeft) : Infinity);
    });

    this.ball.position.set(bx, bz, by);
    const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
    if (!ball.inHand && speed > 0.1) {
      this.spin.set(ball.vy, 0, -ball.vx).normalize();
      this.ball.rotateOnWorldAxis(this.spin, dt * time * Math.min(22, 3 + speed * 1.4));
    }
    this.glow.visible = ball.power;
    this.glow.position.copy(this.ball.position);
    this.glow.scale.setScalar(1 + Math.sin(world.clock * 40) * 0.12);
    this.shadow.position.set(bx, 0.03, by);
    this.shadow.scale.setScalar(Math.max(0.55, 1.25 - bz * 0.13));
    this.shadow.visible = !ball.inHand;
    this.drawTrail(bx, by, bz, ball.hot, ball.power);
    this.marks(world, plan, eyes);
    this.stepSand(dt * time);
    this.moveCamera(world, bx, by, bz, dt, me);
    this.timing.quaternion.copy(this.camera.quaternion);
    this.goalRing.quaternion.copy(this.camera.quaternion);
    this.renderer.render(this.scene, this.camera);
  }

  private drawTrail(x: number, y: number, z: number, hot: number, power: boolean) {
    this.trailAt.unshift({ x, y, z });
    if (this.trailAt.length > TRAIL / 2 + 1) this.trailAt.length = TRAIL / 2 + 1;
    const show = hot > 6;
    this.trail.visible = show;
    if (!show) { this.trailAt.length = 1; return; }
    const mat = this.trail.material as THREE.MeshBasicMaterial;
    mat.color.set(power ? '#ff7a18' : '#ffffff');
    mat.opacity = power ? 0.5 : 0.24;
    for (let i = 0; i < TRAIL; i++) {
      // Meio passo entre quadros, para o rastro ficar contínuo em bola rápida.
      const a = this.trailAt[Math.min(this.trailAt.length - 1, i >> 1)];
      const b = this.trailAt[Math.min(this.trailAt.length - 1, (i + 1) >> 1)];
      const s = Math.max(0, 1 - i / TRAIL) * (power ? 1.25 : 0.95);
      this.m4.makeScale(s, s, s).setPosition((a.x + b.x) / 2, (a.z + b.z) / 2, (a.y + b.y) / 2);
      this.trail.setMatrixAt(i, this.m4);
    }
    this.trail.instanceMatrix.needsUpdate = true;
  }

  private marks(world: VolleyWorld, plan: Plan | null, eyes: readonly number[]) {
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
    const left = world.timeLeft;
    const ring = !!own && !plan!.out && left < 0.95 && left > -0.2 && (live || plan!.kind === 'saque');
    this.timing.visible = this.goalRing.visible = ring;
    if (ring) {
      const mat = this.timing.material as THREE.MeshBasicMaterial;
      const now = Math.abs(left) <= world.perfectWindow;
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
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const x of [m.material].flat()) {
        (x as THREE.MeshStandardMaterial | undefined)?.map?.dispose();
        x?.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
