import { CONFIG } from '../../../shared/config';
import type { PlayerInput } from '../../../shared/world';

/**
 * Gesto da bolinha única, sem depender do DOM (o tempo vem de fora):
 * toque rápido = um tiro, segurar parada = tiro contínuo, arrastar = andar.
 */
export class BallGesture {
  private state: 'solta' | 'pressionada' | 'segurando' | 'arrastando' = 'solta';
  private startX = 0;
  private startY = 0;
  private startT = 0;
  private tap = false;
  /** Deslocamento do dedo em relação ao ponto do toque, em px. */
  dx = 0;
  dy = 0;

  get active() {
    return this.state !== 'solta';
  }

  down(x: number, y: number, t: number) {
    this.state = 'pressionada';
    this.startX = x;
    this.startY = y;
    this.startT = t;
    this.dx = this.dy = 0;
  }

  move(x: number, y: number) {
    if (!this.active) return;
    const dx = x - this.startX;
    const dy = y - this.startY;
    if (Math.hypot(dx, dy) > CONFIG.control.dragPx) this.state = 'arrastando';
    if (this.state === 'arrastando') {
      this.dx = dx;
      this.dy = dy;
    }
  }

  up(t: number) {
    // Soltou antes de começar o tiro contínuo: vale como toque, sem zona morta entre os dois.
    if (this.state === 'pressionada' && t - this.startT <= CONFIG.control.holdMs) this.tap = true;
    this.cancel();
  }

  cancel() {
    this.state = 'solta';
    this.dx = this.dy = 0;
  }

  /** Lê o comando atual; o toque é entregue uma vez só. */
  read(t: number): PlayerInput {
    if (this.state === 'pressionada' && t - this.startT > CONFIG.control.holdMs) this.state = 'segurando';
    const tap = this.tap;
    this.tap = false;
    const { dragPx, fullSpeedPx, minSpeed } = CONFIG.control;
    const d = Math.hypot(this.dx, this.dy);
    let speed = 0;
    if (d > dragPx) {
      speed = minSpeed + (1 - minSpeed) * Math.min(1, (d - dragPx) / (fullSpeedPx - dragPx));
    }
    return {
      mx: speed && (this.dx / d) * speed,
      my: speed && (this.dy / d) * speed,
      firing: this.state === 'segurando',
      tap,
    };
  }
}
