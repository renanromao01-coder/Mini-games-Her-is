import type { RebateInput } from '../../../shared/rebate';

/** Unidades da quadra por px de dedo: a quadra inteira cabe num arrasto curto do polegar. */
const GAIN = 0.78;
const EDGE = 43;
const FULL = 85;

/**
 * Dois polegares. Esquerda: arrasta para andar, desliza para cima (ou toca) para pular, para baixo para o peixinho.
 * Direita: arrasta para mirar e solta para bater; um toque bate com a mira automática.
 */
export class Thumbs {
  private left: { id: number; x: number; from: number; y: number; base: number; armed: boolean; at: number; far: number } | null = null;
  private right: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  private to: number | null = null;
  private jump = false;
  private dive = false;
  private swing: { angle: number; force: number } | null = null;
  power = false;
  readonly keys = new Set<string>();

  /** `flip`: quem joga de cabeça para baixo, do outro lado do celular. */
  constructor(readonly flip: boolean, private readonly auto: () => number) {}

  get aiming() { return this.right; }
  get moving() { return !!this.left; }

  down(id: number, x: number, y: number, side: 'left' | 'right', me: number) {
    if (this.flip) [x, y] = [-x, -y];
    if (side === 'left' && !this.left) {
      this.left = { id, x, from: me, y, base: y, armed: true, at: performance.now(), far: 0 };
      this.to = me;
    } else if (side === 'right' && !this.right) this.right = { id, x, y, dx: 0, dy: 0 };
  }

  move(id: number, x: number, y: number) {
    if (this.flip) [x, y] = [-x, -y];
    const { left: l, right: r } = this;
    if (l?.id === id) {
      const to = l.from + (x - l.x) * GAIN;
      this.to = Math.max(-EDGE, Math.min(EDGE, to));
      // Passou da borda: o começo acompanha, para a volta responder na hora.
      l.from += this.to - to;
      l.far = Math.max(l.far, Math.abs(x - l.x), Math.abs(y - l.base));
      l.y = y;
      const dy = y - l.base;
      if (l.armed && dy < -24) { this.jump = true; l.armed = false; }
      if (l.armed && dy > 30) { this.dive = true; l.armed = false; }
    }
    if (r?.id === id) { r.dx = x - r.x; r.dy = y - r.y; }
  }

  up(id: number, cancel = false) {
    const { left: l, right: r } = this;
    if (l?.id === id) {
      if (!cancel && l.far < 9 && performance.now() - l.at < 200) this.jump = true;
      this.left = null;
      this.to = null;
    }
    if (r?.id === id) {
      if (!cancel) this.swing = this.vector() ?? { angle: this.auto(), force: 0.6 };
      this.right = null;
    }
  }

  private vector() {
    const r = this.right;
    const len = r ? Math.hypot(r.dx, r.dy) : 0;
    return r && len > 14 ? { angle: Math.atan2(-r.dy, r.dx), force: Math.min(1, len / FULL) } : null;
  }

  /** Base do deslize acompanha o dedo devagar: só gesto rápido vira pulo ou peixinho. */
  tick(dt: number) {
    const l = this.left;
    if (!l) return;
    l.base += (l.y - l.base) * Math.min(1, dt * 7);
    if (!l.armed && Math.abs(l.y - l.base) < 8) l.armed = true;
  }

  key(code: string) {
    if (code === 'ArrowUp' || code === 'KeyW') this.jump = true;
    if (code === 'ArrowDown' || code === 'KeyS') this.dive = true;
    if (code === 'Space') this.swing = { angle: this.auto(), force: 0.7 };
    if (code === 'KeyE') this.power = true;
  }

  /** Comando deste passo; os toques valem uma vez só. */
  read(me: number): RebateInput {
    const walk = Number(this.keys.has('ArrowRight') || this.keys.has('KeyD')) - Number(this.keys.has('ArrowLeft') || this.keys.has('KeyA'));
    const out: RebateInput = { to: walk ? walk * EDGE : this.to, jump: this.jump, dive: this.dive, power: this.power, swing: !!this.swing, aim: this.swing ?? this.vector() };
    if (walk && Math.abs(me) >= EDGE && Math.sign(me) === walk) out.to = me;
    this.jump = this.dive = this.power = false;
    this.swing = null;
    return out;
  }
}
