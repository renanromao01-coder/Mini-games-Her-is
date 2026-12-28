export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Menor diferença entre dois ângulos, de -PI a PI. */
export function angleDiff(from: number, to: number): number {
  const d = to - from;
  return Math.atan2(Math.sin(d), Math.cos(d));
}

/** Distância até o raio entrar no retângulo; 0 se já está dentro, Infinity se não acerta. */
export function rayRect(x: number, y: number, dx: number, dy: number, r: Rect): number {
  let near = 0;
  let far = Infinity;
  for (const [p, d, min, max] of [
    [x, dx, r.x, r.x + r.w],
    [y, dy, r.y, r.y + r.h],
  ]) {
    if (d === 0) {
      if (p < min || p > max) return Infinity;
      continue;
    }
    const a = (min - p) / d;
    const b = (max - p) / d;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : Infinity;
}

/** Igual a rayRect, para círculo. */
export function rayCircle(
  x: number, y: number, dx: number, dy: number,
  cx: number, cy: number, r: number,
): number {
  const ox = cx - x;
  const oy = cy - y;
  if (ox * ox + oy * oy <= r * r) return 0;
  const along = ox * dx + oy * dy;
  if (along < 0) return Infinity;
  const off2 = ox * ox + oy * oy - along * along;
  return off2 > r * r ? Infinity : along - Math.sqrt(r * r - off2);
}
