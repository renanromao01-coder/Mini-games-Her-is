import { CONFIG } from '../../../shared/config';
import type { PlayerInput } from '../../../shared/world';

const C = CONFIG.control;

/**
 * Gesto da bolinha única, sem depender do DOM (o tempo vem de fora):
 * - toque rápido: um tiro; segurar parada: tiro contínuo;
 * - arrastar pouco: só mira, e soltar atira; arrastar mais: anda;
 * - segundo dedo, em qualquer lugar: atira sem parar de andar.
 */
export class BallGesture {
  private state: 'solta' | 'pressionada' | 'segurando' | 'mirando' | 'arrastando' = 'solta';
  private startT = 0;
  private tap = false;
  /** Mira do gesto que acabou de soltar, para o tiro sair nela. */
  private aim: { x: number; y: number } | null = null;
  private triggerT: number | null = null;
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
  triggerDown(t: number) {
    this.tap = true;
    this.triggerT = t;
  }

  triggerUp() {
    this.triggerT = null;
  }

  /** Lê o comando atual; o toque é entregue uma vez só. */
  read(t: number): PlayerInput {
    if (this.state === 'pressionada' && t - this.startT > C.holdMs) this.state = 'segurando';
    const { tap } = this;
    const { x, y } = this.aim ?? { x: this.dx, y: this.dy };
    this.tap = false;
    this.aim = null;
    const d = Math.hypot(x, y);
    let speed = 0;
    if (d > C.dragPx) {
      // Para a simulação, mirar é andar quase nada: vira o personagem sem tirá-lo do lugar.
      speed = d <= C.walkPx ? 0.005 : C.minSpeed + (1 - C.minSpeed) * Math.min(1, (d - C.walkPx) / (C.fullSpeedPx - C.walkPx));
    }
    return {
      mx: speed && (x / d) * speed,
      my: speed && (y / d) * speed,
      firing: this.state === 'segurando' || (this.triggerT !== null && t - this.triggerT > C.holdMs),
      tap,
    };
  }
}
