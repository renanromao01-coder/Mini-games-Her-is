import { CONFIG } from '../../../shared/config';
import { rayRect, type Rect } from '../../../shared/geometry';
import { crossingFrom, exitOf } from '../../../shared/layout';
import { rayObstacle } from '../../../shared/obstacles';
import type { Player, World } from '../../../shared/world';
import type { Palette } from './palette';

type Ctx = CanvasRenderingContext2D;

/** Linha pontilhada até onde o tiro iria, já com a mira assistida. Só no aparelho de quem joga. */
export function drawAimLine(ctx: Ctx, world: World, p: Player, x: number, y: number, pal: Palette, manual: boolean): void {
  // Sem mira manual, um toque vai para o rival visível: a linha já aponta para ele.
  const target = manual ? null : world.autoTarget(p);
  const angle = target ? Math.atan2(target.y - y, target.x - x) : world.assistedAngle(p);
  const locked = !!target || Math.abs(angle - p.angle) > 1e-6;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let end = exitOf(world.arena.screens[p.id], x, y, dx, dy).dist;
  for (const o of world.obstacles) {
    if (o.screen === p.id) end = Math.min(end, rayObstacle(o, x, y, dx, dy, CONFIG.shot.radius));
  }
  const { aimLength } = CONFIG.visual;
  end = Math.min(end, aimLength);
  for (const [color, grow] of [['rgba(28,24,38,.55)', 0.35], [locked ? pal.hud[p.id] : '#ffffff', 0]] as const) {
    ctx.fillStyle = color;
    for (let d = 12; d < end; d += 4) {
      ctx.globalAlpha = 1 - (d / aimLength) * 0.75;
      ctx.beginPath();
      ctx.arc(x + dx * d, y + dy * d, (locked ? 0.75 : 0.55) + grow, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/** Acende o trecho da borda por onde um tiro está prestes a entrar, na cor dele. */
export function drawIncoming(ctx: Ctx, world: World, id: number, pal: Palette): void {
  const r: Rect = world.arena.screens[id];
  const { reach, size } = CONFIG.visual.incoming;
  for (const s of world.shots) {
    if (s.owner === id) continue;
    if (s.screen === id && !s.gapLeft) continue;
    if (s.screen !== id) {
      const exit = exitOf(world.arena.screens[s.screen], s.x, s.y, s.dx, s.dy);
      if (s.gapLeft || exit.dist > reach) continue;
      const blocked = world.obstacles.some((o) => o.screen === s.screen && rayObstacle(o, s.x, s.y, s.dx, s.dy, CONFIG.shot.radius) < exit.dist);
      const ex = s.x + s.dx * exit.dist;
      const ey = s.y + s.dy * exit.dist;
      if (blocked || crossingFrom(world.arena, s.screen, exit.side, ex, ey, s.dx, s.dy)?.screen !== id) continue;
    }
    const d = rayRect(s.x, s.y, s.dx, s.dy, r);
    if (d === Infinity) continue;
    const x = s.x + s.dx * d;
    const y = s.y + s.dy * d;
    const g = ctx.createRadialGradient(x, y, 0, x, y, size);
    g.addColorStop(0, pal.paints[s.owner].wet);
    g.addColorStop(1, pal.paints[s.owner].wet.replace(/[^,]+\)$/, '0)'));
    ctx.globalAlpha = 0.9 * (1 - Math.min(1, d / (reach * 1.3)));
    ctx.fillStyle = g;
    ctx.fillRect(x - size, y - size, 2 * size, 2 * size);
  }
  ctx.globalAlpha = 1;
}
