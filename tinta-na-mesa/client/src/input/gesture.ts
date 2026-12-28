import { CONFIG } from '../../../shared/config';
import type { PlayerInput } from '../../../shared/world';

const C = CONFIG.control;

/**
 * Gesto da bolinha única, sem depender do DOM (o tempo vem de fora):
 * - toque rápido: um tiro; segurar parada: tiro contínuo;
 * - arrastar pouco: só mira, e soltar atira; arrastar mais: anda;
 * - segundo dedo, em qualquer lugar: atira sem parar de andar; arrastado, vira a mira.
 * Sem arrastar a mira, o tiro procura sozinho o rival visível mais próximo.
 */
export class BallGesture {
  private state: 'solta' | 'pressionada' | 'segurando' | 'mirando' | 'arrastando' = 'solta';
  private startT = 0;
  private tap = false;
  /** Mira do gesto que acabou de soltar, para o tiro sair nela. */
  private aim: { x: number; y: number } | null = null;
  private triggerT: number | null = null;
  /** Alavanca de mira do segundo dedo: centro e deslocamento, em px. */
  aimX = 0;
  aimY = 0;
  adx = 0;
  ady = 0;
  /** Centro da bolinha, nas mesmas coordenadas do dedo. */
  originX = 0;
  originY = 0;
  /** Deslocamento do dedo em relação ao centro, em px. */
  dx = 0;
  dy = 0;

  get active() {
    return this.state !== 'solta';
  }

  down(x: number, y: number, t: number) {
    this.state = 'pressionada';
    this.originX = x;
    this.originY = y;
    this.startT = t;
    this.dx = this.dy = 0;
  }

  move(x: number, y: number) {
    if (!this.active) return;
    let dx = x - this.originX;
    let dy = y - this.originY;
    const d = Math.hypot(dx, dy);
    if (d > C.walkPx) this.state = 'arrastando';
    else if (d > C.dragPx && this.state !== 'arrastando') this.state = 'mirando';
    if (this.state !== 'arrastando' && this.state !== 'mirando') return;
    if (d > C.followPx) {
      // A bolinha acompanha o dedo que passou do limite: inverter a direção responde na hora.
      const k = 1 - C.followPx / d;
      this.originX += dx * k;
      this.originY += dy * k;
      dx -= dx * k;
      dy -= dy * k;
    }
    this.dx = dx;
    this.dy = dy;
  }

  up(t: number) {
    // Soltou antes de começar o tiro contínuo: vale como toque, sem zona morta entre os dois.
    if (this.state === 'pressionada' && t - this.startT <= C.holdMs) this.tap = true;
    if (this.state === 'mirando') {
      this.tap = true;
      this.aim = { x: this.dx, y: this.dy };
    }
    this.cancel();
  }

  cancel() {
    this.state = 'solta';
    this.dx = this.dy = 0;
  }

  /** Segundo dedo: gatilho. */
  triggerDown(t: number, x = 0, y = 0) {
    this.tap = true;
    this.triggerT = t;
    [this.aimX, this.aimY, this.adx, this.ady] = [x, y, 0, 0];
  }

  triggerMove(x: number, y: number) {
    if (this.triggerT === null) return;
    [this.adx, this.ady] = [x - this.aimX, y - this.aimY];
    const d = Math.hypot(this.adx, this.ady);
    if (d <= C.followPx) return;
    const k = 1 - C.followPx / d;
    this.aimX += this.adx * k;
    this.aimY += this.ady * k;
    this.adx -= this.adx * k;
    this.ady -= this.ady * k;
  }

  triggerUp() {
    this.triggerT = null;
    this.adx = this.ady = 0;
  }

  get aiming() {
    return this.triggerT !== null;
  }

  /** Lê o comando atual; o toque é entregue uma vez só. */
  read(t: number): PlayerInput {
    if (this.state === 'pressionada' && t - this.startT > C.holdMs) this.state = 'segurando';
    const { tap } = this;
    // Soltar depois de arrastar pouco é mira de propósito; o resto pode ser automático.
    const manual = this.aim !== null;
    const { x, y } = this.aim ?? { x: this.dx, y: this.dy };
    this.tap = false;
    this.aim = null;
    const d = Math.hypot(x, y);
    let speed = 0;
    if (d > C.dragPx) {
      // Para a simulação, mirar é andar quase nada: vira o personagem sem tirá-lo do lugar.
      speed = d <= C.walkPx ? 0.005 : C.minSpeed + (1 - C.minSpeed) * Math.min(1, (d - C.walkPx) / (C.fullSpeedPx - C.walkPx));
    }
    const a = Math.hypot(this.adx, this.ady);
    const steer = a > C.dragPx;
    return {
      ...(steer ? { ax: this.adx / a, ay: this.ady / a } : { auto: !manual }),
      mx: speed && (x / d) * speed,
      my: speed && (y / d) * speed,
      firing: this.state === 'segurando' || steer || (this.triggerT !== null && t - this.triggerT > C.holdMs),
      tap,
    };
  }
}
