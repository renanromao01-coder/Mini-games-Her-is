import type { Rect } from '../../../shared/geometry';
import type { Obstacle } from '../../../shared/obstacles';
import { makeRng } from '../../../shared/rng';

/** Piso antigo, que reinicia em cada tela. Fica só para comparar com o de floor.ts no simulador. */
export function drawFloor(ctx: CanvasRenderingContext2D, r: Rect, seed: number): void {
  const rng = makeRng(seed);
  ctx.fillStyle = '#e3e2dd';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  // Manchas largas do cimento
  for (let i = 0; i < 14; i++) {
    const x = r.x + rng() * r.w;
    const y = r.y + rng() * r.h;
    const k = 12 + rng() * 26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, k);
    const tone = rng() < 0.5 ? '255,255,255' : '120,116,105';
    g.addColorStop(0, `rgba(${tone},.13)`);
    g.addColorStop(1, `rgba(${tone},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - k, y - k, 2 * k, 2 * k);
  }
  // Grãos
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(90,86,78,.16)' : 'rgba(255,255,255,.5)';
    const s = 0.25 + rng() * 0.45;
    ctx.fillRect(r.x + rng() * r.w, r.y + rng() * r.h, s, s);
  }
  // Juntas de dilatação
  ctx.strokeStyle = 'rgba(80,76,68,.2)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  if (r.w > r.h) {
    ctx.moveTo(r.x + r.w / 2, r.y);
    ctx.lineTo(r.x + r.w / 2, r.y + r.h);
  } else {
    ctx.moveTo(r.x, r.y + r.h / 2);
    ctx.lineTo(r.x + r.w, r.y + r.h / 2);
  }
  ctx.stroke();
}

export function obstaclePath(ctx: CanvasRenderingContext2D, o: Obstacle): void {
  ctx.beginPath();
  if (o.kind === 'barril') ctx.arc(o.x + o.w / 2, o.y + o.h / 2, o.w / 2, 0, Math.PI * 2);
  else ctx.roundRect(o.x, o.y, o.w, o.h, 1.2);
}

/** `scale` é px por unidade: a sombra do canvas não acompanha a transformação. */
export function drawObstacle(ctx: CanvasRenderingContext2D, o: Obstacle, scale: number): void {
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(30,26,40,.42)';
  ctx.shadowBlur = 3 * scale;
  ctx.shadowOffsetX = 1.2 * scale;
  ctx.shadowOffsetY = 2 * scale;
  ctx.fillStyle = { caixote: '#c08a52', barreira: '#8f96a3', barril: '#55617a' }[o.kind];
  obstaclePath(ctx, o);
  ctx.fill();
  ctx.restore();

  ctx.save();
  obstaclePath(ctx, o);
  ctx.clip();
  if (o.kind === 'caixote') {
    ctx.strokeStyle = '#9c6b3a';
    ctx.lineWidth = 0.5;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(o.x, o.y + (o.h * i) / 5);
      ctx.lineTo(o.x + o.w, o.y + (o.h * i) / 5);
      ctx.stroke();
    }
    ctx.strokeStyle = '#d7a56c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(o.x, o.y);
    ctx.lineTo(o.x + o.w, o.y + o.h);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.strokeRect(o.x, o.y, o.w, o.h);
  } else if (o.kind === 'barreira') {
    const horizontal = o.w > o.h;
    const long = Math.max(o.w, o.h);
    ctx.fillStyle = '#f3f1ea';
    for (let d = 2; d < long; d += 8) {
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(o.x + d, o.y + o.h);
        ctx.lineTo(o.x + d + 4, o.y + o.h);
        ctx.lineTo(o.x + d + 6, o.y);
        ctx.lineTo(o.x + d + 2, o.y);
      } else {
        ctx.moveTo(o.x, o.y + d + 2);
        ctx.lineTo(o.x, o.y + d + 6);
        ctx.lineTo(o.x + o.w, o.y + d + 4);
        ctx.lineTo(o.x + o.w, o.y + d);
      }
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = '#7785a3';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(cx, cy, o.w / 2 - 1.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#3d465a';
    ctx.beginPath();
    ctx.arc(cx + 2, cy - 1.8, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(32,28,40,.75)';
  ctx.lineWidth = 0.7;
  obstaclePath(ctx, o);
  ctx.stroke();
}
