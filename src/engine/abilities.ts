import { CharacterDef } from '../data/characters';
import { getPassive } from '../data/passives';
import { audioEngine } from './audio';
import { VFXManager } from './vfx';

export interface CombatTarget {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  radius: number;
  isBoss?: boolean;
  stunTimer: number;
  slowTimer: number;
  freezeTimer: number;
  vx?: number;
  vy?: number;
}

export interface AbilityContext {
  char: CharacterDef;
  dmg: number;
  width: number;
  height: number;
  originX: number;
  originY: number;
  tapCount: number;
  targets: CombatTarget[];
  vfx: VFXManager;
  onDamage: (target: CombatTarget, amount: number, color?: string, isCrit?: boolean) => void;
  onHealBase?: (amount: number) => void;
  onTimeFreeze?: (seconds: number) => void;
  hpFrac?: number; // vida atual / máxima do jogador (para a Fúria do Hulk)
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return dist(px, py, x1, y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return dist(px, py, x1 + t * dx, y1 + t * dy);
}

function hitCircle(
  ctx: AbilityContext,
  cx: number,
  cy: number,
  radius: number,
  dmgMult = 1,
  color?: string,
  effect?: (t: CombatTarget) => void,
): number {
  let hits = 0;
  for (const t of ctx.targets) {
    if (t.hp <= 0) continue;
    if (dist(cx, cy, t.x, t.y) <= radius + t.radius) {
      ctx.onDamage(t, Math.round(ctx.dmg * dmgMult), color, dmgMult >= 1.4);
      if (effect) effect(t);
      hits++;
    }
  }
  return hits;
}

function hitLine(
  ctx: AbilityContext,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness: number,
  dmgMult = 1,
  color?: string,
  effect?: (t: CombatTarget) => void,
): number {
  let hits = 0;
  for (const t of ctx.targets) {
    if (t.hp <= 0) continue;
    if (distToSegment(t.x, t.y, x1, y1, x2, y2) <= thickness + t.radius) {
      ctx.onDamage(t, Math.round(ctx.dmg * dmgMult), color, dmgMult >= 1.35);
      if (effect) effect(t);
      hits++;
    }
  }
  return hits;
}

/**
 * Executes the character-exclusive TAP attack at (tx, ty)
 */
function tapImpl(ctx: AbilityContext, tx: number, ty: number): number {
  const { char, vfx, originX, originY, tapCount } = ctx;
  audioEngine.playCharacterSound(char.id, 'tap');

  switch (char.id) {
    case 'ironman': {
      // Blue/white repulsor beam + 3 mini-missiles every 3rd tap!
      vfx.addEffect({
        kind: 'beam',
        x: originX,
        y: originY,
        x2: tx,
        y2: ty,
        color: '#38f2ff',
        color2: '#ffffff',
        radius: 12,
        life: 0.22,
      });
      vfx.spawnParticles(tx, ty, 12, '#38f2ff', 140, 4);
      let hits = hitCircle(ctx, tx, ty, 52, 1.0, '#38f2ff');

      if (tapCount % 3 === 0) {
        // 3 mini-missiles seek nearby enemies or spread around tap!
        const living = ctx.targets.filter((t) => t.hp > 0).slice(0, 3);
        for (let i = 0; i < 3; i++) {
          const mx = living[i] ? living[i].x : tx + (i - 1) * 44;
          const my = living[i] ? living[i].y : ty - 24;
          vfx.addEffect({
            kind: 'slash_line',
            x: originX + (i - 1) * 18,
            y: originY,
            x2: mx,
            y2: my,
            color: '#f97316',
            life: 0.28,
          });
          vfx.addEffect({ kind: 'ring', x: mx, y: my, color: '#f5b82e', radius: 38, life: 0.25 });
          vfx.spawnParticles(mx, my, 10, '#f97316', 150, 5);
          hits += hitCircle(ctx, mx, my, 42, 0.85, '#f5b82e');
        }
        vfx.triggerShake(6);
      }
      return hits;
    }

    case 'capamerica': {
      // Shield bounces across up to 3 enemies
      const sorted = ctx.targets
        .filter((t) => t.hp > 0)
        .sort((a, b) => dist(tx, ty, a.x, a.y) - dist(tx, ty, b.x, b.y))
        .slice(0, 3);
      let prevX = originX;
      let prevY = originY;
      let hits = 0;
      if (sorted.length === 0) {
        vfx.addEffect({ kind: 'slash_line', x: originX, y: originY, x2: tx, y2: ty, color: '#dc2626', life: 0.25 });
        vfx.addEffect({ kind: 'ring', x: tx, y: ty, color: '#1d4ed8', color2: '#f8fafc', radius: 34, life: 0.28 });
        return 0;
      }
      for (const target of sorted) {
        vfx.addEffect({ kind: 'slash_line', x: prevX, y: prevY, x2: target.x, y2: target.y, color: '#dc2626', life: 0.26 });
        vfx.addEffect({ kind: 'ring', x: target.x, y: target.y, color: '#f8fafc', color2: '#1d4ed8', radius: 32, life: 0.26 });
        ctx.onDamage(target, Math.round(ctx.dmg * 1.05), '#60a5fa');
        vfx.spawnParticles(target.x, target.y, 7, '#f8fafc', 120, 4);
        prevX = target.x;
        prevY = target.y;
        hits++;
      }
      vfx.triggerShake(4);
      return hits;
    }

    case 'thor': {
      // Sky lightning strike right onto tapped point
      vfx.addEffect({ kind: 'lightning', x: tx + (Math.random() - 0.5) * 30, y: 0, x2: tx, y2: ty, color: '#67e8f9', life: 0.3 });
      vfx.addEffect({ kind: 'ring', x: tx, y: ty, color: '#38bdf8', color2: '#ffffff', radius: 60, life: 0.3 });
      vfx.spawnParticles(tx, ty, 16, '#67e8f9', 180, 4);
      vfx.triggerShake(7);
      return hitCircle(ctx, tx, ty, 60, 1.2, '#67e8f9', (t) => {
        t.stunTimer = Math.max(t.stunTimer, 0.5);
      });
    }

    case 'hulk': {
      // Two giant green fists smash down & leave PERMANENT cracks!
      vfx.addEffect({ kind: 'fists', x: tx, y: ty, color: '#22c55e', radius: 28, life: 0.34 });
      vfx.addEffect({ kind: 'ring', x: tx, y: ty, color: '#86efac', radius: 68, life: 0.32 });
      vfx.addGroundMark(tx, ty, 36, 'crack', true);
      vfx.spawnParticles(tx, ty, 18, '#22c55e', 170, 5);
      vfx.triggerShake(10);
      vfx.triggerHitstop(0.035);
      return hitCircle(ctx, tx, ty, 68, 1.3, '#4ade80', (t) => {
        t.y -= 18;
        t.stunTimer = Math.max(t.stunTimer, 0.55);
      });
    }

    case 'spiderman': {
      // Web ball traps & slows enemies
      vfx.addEffect({ kind: 'slash_line', x: originX, y: originY, x2: tx, y2: ty, color: '#f8fafc', life: 0.18 });
      vfx.addGroundMark(tx, ty, 44, 'web', false);
      vfx.spawnParticles(tx, ty, 12, '#f8fafc', 110, 4);
      return hitCircle(ctx, tx, ty, 58, 0.9, '#f8fafc', (t) => {
        t.slowTimer = Math.max(t.slowTimer, 2.5);
        t.stunTimer = Math.max(t.stunTimer, 0.65);
      });
    }

    case 'wolverine': {
      // 3 gleaming Adamantium claw slashes + bright sparks
      vfx.addEffect({ kind: 'claws', x: tx, y: ty, color: '#e2e8f0', radius: 48, angle: -0.55 + Math.random() * 0.4, life: 0.28 });
      vfx.spawnParticles(tx, ty, 18, '#fef08a', 220, 4, 'star');
      vfx.triggerShake(6);
      vfx.triggerHitstop(0.025);
      return hitCircle(ctx, tx, ty, 56, 1.25, '#f8fafc');
    }

    case 'cyclops': {
      // Red concussive optic blast pushing enemies up
      vfx.addEffect({ kind: 'beam', x: originX, y: originY, x2: tx, y2: ty, color: '#ff1e38', color2: '#fecaca', radius: 18, life: 0.25 });
      vfx.spawnParticles(tx, ty, 14, '#ff1e38', 160, 4);
      vfx.triggerShake(5);
      return hitLine(ctx, originX, originY, tx, ty, 28, 1.1, '#ff4d6d', (t) => {
        t.y -= 26;
      });
    }

    case 'thanos': {
      // Purple Power Stone blast
      vfx.addEffect({ kind: 'ring', x: tx, y: ty, color: '#a855f7', color2: '#facc15', radius: 70, life: 0.34 });
      vfx.spawnParticles(tx, ty, 20, '#c084fc', 190, 5);
      vfx.triggerShake(9);
      return hitCircle(ctx, tx, ty, 70, 1.35, '#d8b4fe');
    }

    case 'venom': {
      // Black tentacles emerge from ground biting & healing HP!
      vfx.addEffect({ kind: 'tentacles', x: tx, y: ty, color: '#090d16', color2: '#ef4444', life: 0.34 });
      vfx.spawnParticles(tx, ty, 14, '#111827', 140, 5);
      const hits = hitCircle(ctx, tx, ty, 58, 1.15, '#ef4444');
      if (hits > 0 && ctx.onHealBase) {
        ctx.onHealBase(4);
        vfx.addPopup(originX, originY - 18, '+4 HP', '#4ade80', 0.9);
      }
      return hits;
    }

    case 'magneto': {
      // Piercing metal shards
      vfx.addEffect({ kind: 'slash_line', x: originX - 24, y: originY, x2: tx, y2: ty - 40, color: '#94a3b8', life: 0.25 });
      vfx.addEffect({ kind: 'slash_line', x: originX + 24, y: originY, x2: tx, y2: ty - 40, color: '#cbd5e1', life: 0.25 });
      vfx.spawnParticles(tx, ty, 14, '#cbd5e1', 160, 4);
      return hitLine(ctx, originX, originY, tx, Math.max(0, ty - 50), 26, 1.15, '#cbd5e1');
    }

    case 'drdoom': {
      // Green arcane energy + lightning
      vfx.addEffect({ kind: 'lightning', x: originX, y: originY, x2: tx, y2: ty, color: '#4ade80', life: 0.28 });
      vfx.addEffect({ kind: 'ring', x: tx, y: ty, color: '#22c55e', radius: 56, life: 0.28 });
      vfx.spawnParticles(tx, ty, 14, '#4ade80', 150, 4);
      return hitCircle(ctx, tx, ty, 58, 1.15, '#4ade80');
    }

    case 'loki': {
      // Scepter cyan blast + explosive clone burst
      vfx.addEffect({ kind: 'beam', x: originX, y: originY, x2: tx, y2: ty, color: '#38bdf8', color2: '#eab308', radius: 10, life: 0.22 });
      vfx.addEffect({ kind: 'ring', x: tx, y: ty, color: '#22c55e', color2: '#facc15', radius: 52, life: 0.3 });
      vfx.spawnParticles(tx, ty, 14, '#38bdf8', 140, 4, 'star');
      return hitCircle(ctx, tx, ty, 56, 1.1, '#38bdf8');
    }

    case 'greengoblin': {
      // Pumpkin bomb explosion
      vfx.addEffect({ kind: 'ring', x: tx, y: ty, color: '#f97316', color2: '#facc15', radius: 66, life: 0.34 });
      vfx.addGroundMark(tx, ty, 32, 'scorch', false);
      vfx.spawnParticles(tx, ty, 18, '#f97316', 180, 5);
      vfx.triggerShake(7);
      return hitCircle(ctx, tx, ty, 66, 1.2, '#fb923c');
    }

    case 'superman': {
      // Red Heat Vision burning the ground
      vfx.addEffect({ kind: 'beam', x: originX - 8, y: originY, x2: tx, y2: ty, color: '#ef4444', color2: '#fef08a', radius: 10, life: 0.26 });
      vfx.addEffect({ kind: 'beam', x: originX + 8, y: originY, x2: tx, y2: ty, color: '#ef4444', color2: '#fef08a', radius: 10, life: 0.26 });
      vfx.addGroundMark(tx, ty, 30, 'scorch', false);
      vfx.spawnParticles(tx, ty, 14, '#ef4444', 150, 4);
      vfx.triggerShake(6);
      return hitCircle(ctx, tx, ty, 58, 1.25, '#f87171');
    }

    case 'batman': {
      // 3 bouncing Batarangs
      const sorted = ctx.targets
        .filter((t) => t.hp > 0)
        .sort((a, b) => dist(tx, ty, a.x, a.y) - dist(tx, ty, b.x, b.y))
        .slice(0, 3);
      let hits = 0;
      const targets = sorted.length > 0 ? sorted : [];
      if (targets.length === 0) {
        vfx.addEffect({ kind: 'slash_line', x: originX, y: originY, x2: tx, y2: ty, color: '#facc15', life: 0.2 });
        return 0;
      }
      for (const target of targets) {
        vfx.addEffect({ kind: 'slash_line', x: originX, y: originY, x2: target.x, y2: target.y, color: '#facc15', life: 0.22 });
        vfx.spawnParticles(target.x, target.y, 8, '#facc15', 140, 4);
        ctx.onDamage(target, Math.round(ctx.dmg * 0.95), '#facc15');
        hits++;
      }
      return hits;
    }

    case 'wonderwoman': {
      // Golden Lasso of Truth
      vfx.addEffect({ kind: 'beam', x: originX, y: originY, x2: tx, y2: ty, color: '#facc15', color2: '#fef9c3', radius: 8, life: 0.28 });
      vfx.addEffect({ kind: 'ring', x: tx, y: ty, color: '#facc15', radius: 52, life: 0.3 });
      vfx.spawnParticles(tx, ty, 14, '#facc15', 140, 4, 'star');
      return hitCircle(ctx, tx, ty, 56, 1.2, '#fde047', (t) => {
        t.stunTimer = Math.max(t.stunTimer, 0.7);
      });
    }

    case 'flash': {
      // Red speed blur with yellow lightning AoE
      vfx.addEffect({ kind: 'lightning', x: originX, y: originY, x2: tx, y2: ty, color: '#facc15', life: 0.2 });
      vfx.addEffect({ kind: 'ring', x: tx, y: ty, color: '#ef4444', color2: '#facc15', radius: 62, life: 0.24 });
      vfx.spawnParticles(tx, ty, 16, '#facc15', 210, 4);
      return hitCircle(ctx, tx, ty, 62, 1.05, '#fef08a');
    }

    case 'greenlantern': {
      // Green construct hammer/anvil smashing spot
      vfx.addEffect({ kind: 'construct', x: tx, y: ty, color: '#22c55e', color2: '#86efac', life: 0.34 });
      vfx.addEffect({ kind: 'ring', x: tx, y: ty, color: '#4ade80', radius: 64, life: 0.3 });
      vfx.spawnParticles(tx, ty, 16, '#4ade80', 170, 5);
      vfx.triggerShake(8);
      return hitCircle(ctx, tx, ty, 64, 1.25, '#4ade80');
    }

    case 'aquaman': {
      // Water geyser erupting under enemy
      vfx.addEffect({ kind: 'beam', x: tx, y: ty + 45, x2: tx, y2: ty - 45, color: '#0ea5e9', color2: '#bae6fd', radius: 22, life: 0.3 });
      vfx.addEffect({ kind: 'ring', x: tx, y: ty, color: '#38bdf8', radius: 56, life: 0.3 });
      vfx.spawnParticles(tx, ty, 16, '#38bdf8', 160, 4);
      return hitCircle(ctx, tx, ty, 58, 1.15, '#38bdf8', (t) => {
        t.y -= 16;
      });
    }

    case 'robin': {
      // Acrobatic staff + explosive Birdarang
      vfx.addEffect({ kind: 'slash_line', x: tx - 28, y: ty - 18, x2: tx + 28, y2: ty + 18, color: '#facc15', life: 0.24 });
      vfx.addEffect({ kind: 'ring', x: tx, y: ty, color: '#ef4444', color2: '#facc15', radius: 48, life: 0.26 });
      vfx.spawnParticles(tx, ty, 12, '#facc15', 150, 4);
      return hitCircle(ctx, tx, ty, 52, 1.1, '#facc15');
    }

    case 'joker': {
      // Razor cards + Green Laughing Gas
      vfx.addEffect({ kind: 'slash_line', x: originX, y: originY, x2: tx, y2: ty, color: '#f8fafc', life: 0.2 });
      vfx.addGroundMark(tx, ty, 48, 'gas', false);
      vfx.spawnParticles(tx, ty, 14, '#22c55e', 130, 5);
      return hitCircle(ctx, tx, ty, 58, 1.05, '#4ade80', (t) => {
        t.slowTimer = Math.max(t.slowTimer, 2.0);
      });
    }

    case 'darkseid': {
      // Iconic 90-degree zigzagging crimson OMEGA BEAM!
      const midY = originY - (originY - ty) * 0.45;
      const sideX = tx > originX ? Math.min(ctx.width - 18, tx + 64) : Math.max(18, tx - 64);
      vfx.addEffect({
        kind: 'omega_beam',
        x: originX,
        y: originY,
        color: '#ff1e38',
        life: 0.34,
        points: [
          { x: originX, y: originY },
          { x: originX, y: midY },
          { x: sideX, y: midY },
          { x: sideX, y: ty },
          { x: tx, y: ty },
        ],
      });
      vfx.addEffect({ kind: 'ring', x: tx, y: ty, color: '#ff1e38', color2: '#facc15', radius: 60, life: 0.32 });
      vfx.spawnParticles(tx, ty, 18, '#ff1e38', 180, 5);
      vfx.triggerShake(8);
      return hitCircle(ctx, tx, ty, 64, 1.4, '#ff4d6d');
    }

    case 'lexluthor': {
      // Green Kryptonite blast
      vfx.addEffect({ kind: 'beam', x: originX, y: originY, x2: tx, y2: ty, color: '#22c55e', color2: '#bbf7d0', radius: 14, life: 0.26 });
      vfx.addEffect({ kind: 'ring', x: tx, y: ty, color: '#4ade80', radius: 56, life: 0.28 });
      vfx.spawnParticles(tx, ty, 14, '#4ade80', 160, 4);
      return hitCircle(ctx, tx, ty, 58, 1.2, '#86efac', (t) => {
        t.slowTimer = Math.max(t.slowTimer, 1.4);
      });
    }

    case 'harleyquinn': {
      // Giant mallet smash with stars and hearts!
      vfx.addEffect({ kind: 'mallet', x: tx, y: ty, color: '#e11d48', color2: '#d97706', life: 0.34 });
      vfx.spawnParticles(tx, ty, 10, '#facc15', 160, 6, 'star');
      vfx.spawnParticles(tx, ty, 10, '#f472b6', 140, 6, 'heart');
      vfx.triggerShake(7);
      return hitCircle(ctx, tx, ty, 60, 1.2, '#f472b6', (t) => {
        t.stunTimer = Math.max(t.stunTimer, 0.6);
      });
    }

    case 'blackadam': {
      // Golden chain lightning hopping across enemies
      const sorted = ctx.targets
        .filter((t) => t.hp > 0)
        .sort((a, b) => dist(tx, ty, a.x, a.y) - dist(tx, ty, b.x, b.y))
        .slice(0, 3);
      let hits = 0;
      let px = tx;
      let py = Math.max(0, ty - 140);
      if (sorted.length === 0) {
        vfx.addEffect({ kind: 'lightning', x: tx, y: 0, x2: tx, y2: ty, color: '#fde047', life: 0.26 });
        return 0;
      }
      for (const target of sorted) {
        vfx.addEffect({ kind: 'lightning', x: px, y: py, x2: target.x, y2: target.y, color: '#fde047', life: 0.3 });
        ctx.onDamage(target, Math.round(ctx.dmg * 1.15), '#fde047');
        vfx.spawnParticles(target.x, target.y, 10, '#fde047', 160, 4);
        px = target.x;
        py = target.y;
        hits++;
      }
      vfx.triggerShake(6);
      return hits;
    }

    case 'deathstroke':
    default: {
      // Precision rifle shot + orange sword slash
      vfx.addEffect({ kind: 'beam', x: originX, y: originY, x2: tx, y2: ty, color: '#fb923c', color2: '#ffffff', radius: 6, life: 0.16 });
      vfx.addEffect({ kind: 'slash_line', x: tx - 38, y: ty - 28, x2: tx + 38, y2: ty + 28, color: '#ea580c', life: 0.28 });
      vfx.spawnParticles(tx, ty, 16, '#fb923c', 180, 4, 'star');
      vfx.triggerShake(6);
      return hitCircle(ctx, tx, ty, 58, 1.3, '#fb923c');
    }
  }
}

/**
 * Executes the character-exclusive SWIPE attack from (x1, y1) to (x2, y2)
 */
function swipeImpl(
  ctx: AbilityContext,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const { char, vfx } = ctx;
  audioEngine.playCharacterSound(char.id, 'tap');
  vfx.triggerShake(7);

  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;

  switch (char.id) {
    case 'ironman':
      vfx.addEffect({ kind: 'beam', x: x1, y: y1, x2, y2, color: '#38f2ff', color2: '#ffffff', radius: 22, life: 0.35 });
      vfx.spawnParticles(midX, midY, 18, '#38f2ff', 170, 4);
      return hitLine(ctx, x1, y1, x2, y2, 34, 1.45, '#38f2ff');

    case 'superman':
      // Freeze breath paralyzes!
      vfx.addEffect({ kind: 'beam', x: x1, y: y1, x2, y2, color: '#7dd3fc', color2: '#ffffff', radius: 34, life: 0.42 });
      vfx.spawnParticles(midX, midY, 22, '#bae6fd', 150, 5);
      return hitLine(ctx, x1, y1, x2, y2, 46, 1.15, '#7dd3fc', (t) => {
        t.freezeTimer = Math.max(t.freezeTimer, 2.4);
      });

    case 'spiderman':
    case 'magneto':
      // Pull enemies toward swipe destination!
      vfx.addEffect({ kind: 'ring', x: x2, y: y2, color: char.colors.accent, radius: 95, life: 0.38 });
      vfx.addEffect({ kind: 'slash_line', x: x1, y: y1, x2, y2, color: char.colors.primary, life: 0.3 });
      vfx.spawnParticles(x2, y2, 18, char.colors.accent, 150, 4);
      return hitCircle(ctx, midX, midY, 130, 1.1, char.colors.accent, (t) => {
        t.x += (x2 - t.x) * 0.6;
        t.y += (y2 - t.y) * 0.6;
        t.stunTimer = Math.max(t.stunTimer, 0.7);
      });

    case 'batman':
      // Smoke bomb stun
      vfx.addEffect({ kind: 'smoke', x: midX, y: midY, color: '#64748b', life: 0.65 });
      return hitCircle(ctx, midX, midY, 85, 1.1, '#facc15', (t) => {
        t.stunTimer = Math.max(t.stunTimer, 2.0);
      });

    case 'hulk':
      vfx.addEffect({ kind: 'slash_line', x: x1, y: y1, x2, y2, color: '#22c55e', life: 0.36 });
      vfx.addGroundMark(midX, midY, 42, 'crack', true);
      vfx.spawnParticles(midX, midY, 20, '#4ade80', 180, 5);
      return hitLine(ctx, x1, y1, x2, y2, 42, 1.5, '#4ade80', (t) => {
        t.y -= 34;
        t.stunTimer = Math.max(t.stunTimer, 0.8);
      });

    case 'flash':
      // Electric tornado
      vfx.addEffect({ kind: 'tornado', x: x2, y: y2, color: '#ef4444', color2: '#facc15', radius: 85, life: 0.45 });
      vfx.addEffect({ kind: 'lightning', x: x1, y: y1, x2, y2, color: '#facc15', life: 0.3 });
      return hitLine(ctx, x1, y1, x2, y2, 44, 1.35, '#fde047', (t) => {
        t.y -= 28;
      });

    case 'aquaman':
    case 'greenlantern':
    case 'capamerica':
    case 'drdoom':
      // Sweeping pushback wall / tidal wave / shield rush
      vfx.addEffect({ kind: 'beam', x: x1, y: y1, x2, y2, color: char.colors.accent, color2: char.colors.primary, radius: 34, life: 0.38 });
      vfx.spawnParticles(midX, midY, 20, char.colors.accent, 170, 5);
      return hitLine(ctx, x1, y1, x2, y2, 44, 1.35, char.colors.accent, (t) => {
        t.y -= 48;
      });

    case 'wolverine':
    case 'deathstroke':
    case 'wonderwoman':
    case 'robin':
      vfx.addEffect({ kind: 'claws', x: midX, y: midY, color: char.colors.accent, radius: 64, angle: Math.atan2(y2 - y1, x2 - x1), life: 0.3 });
      vfx.addEffect({ kind: 'slash_line', x: x1, y: y1, x2, y2, color: char.colors.primary, life: 0.3 });
      vfx.spawnParticles(midX, midY, 20, '#fef08a', 200, 4, 'star');
      return hitLine(ctx, x1, y1, x2, y2, 38, 1.5, char.colors.accent);

    default:
      vfx.addEffect({ kind: 'beam', x: x1, y: y1, x2, y2, color: char.colors.primary, color2: char.colors.accent, radius: 24, life: 0.34 });
      vfx.spawnParticles(midX, midY, 18, char.colors.accent, 170, 4);
      return hitLine(ctx, x1, y1, x2, y2, 36, 1.4, char.colors.accent, (t) => {
        t.y -= 22;
      });
  }
}

/**
 * Executes the full-screen character-exclusive ULTIMATE!
 */
function ultimateImpl(ctx: AbilityContext): number {
  const { char, vfx, width, height } = ctx;
  audioEngine.playCharacterSound(char.id, 'ult');
  vfx.triggerShake(15);
  vfx.triggerHitstop(0.06);

  let hits = 0;

  switch (char.id) {
    case 'thanos': {
      // THE SNAP: White blinding flash erases half of common enemies!
      vfx.triggerFlash('#ffffff', 0.92);
      const commons = ctx.targets.filter((t) => t.hp > 0 && !t.isBoss);
      const halfCount = Math.ceil(commons.length / 2);
      for (let i = 0; i < halfCount; i++) {
        const target = commons[i];
        vfx.spawnParticles(target.x, target.y, 16, '#a855f7', 110, 4);
        ctx.onDamage(target, target.hp + 999, '#ffffff', true);
        hits++;
      }
      for (const boss of ctx.targets.filter((t) => t.hp > 0 && t.isBoss)) {
        ctx.onDamage(boss, Math.round(ctx.dmg * 4.5), '#c084fc', true);
        hits++;
      }
      return hits;
    }

    case 'flash': {
      // SPEED FORCE: Freezes ALL enemies for 4 full seconds!
      vfx.triggerFlash('#fde047', 0.6);
      if (ctx.onTimeFreeze) ctx.onTimeFreeze(4.0);
      for (const t of ctx.targets) {
        if (t.hp <= 0) continue;
        t.freezeTimer = Math.max(t.freezeTimer, 4.0);
        vfx.addEffect({ kind: 'lightning', x: width / 2, y: height * 0.85, x2: t.x, y2: t.y, color: '#facc15', life: 0.4 });
        ctx.onDamage(t, Math.round(ctx.dmg * 2.2), '#fef08a', true);
        hits++;
      }
      return hits;
    }

    case 'wolverine': {
      // BERSERKER RAGE: Red screen + dozens of Adamantium slashes!
      vfx.triggerFlash('#dc2626', 0.72);
      for (let i = 0; i < 12; i++) {
        vfx.addEffect({
          kind: 'claws',
          x: 40 + Math.random() * (width - 80),
          y: 60 + Math.random() * (height - 180),
          color: '#ffffff',
          radius: 65,
          angle: Math.random() * Math.PI,
          life: 0.45,
        });
      }
      for (const t of ctx.targets) {
        if (t.hp <= 0) continue;
        ctx.onDamage(t, Math.round(ctx.dmg * 3.8), '#fecaca', true);
        hits++;
      }
      return hits;
    }

    case 'hulk': {
      // HULK SMASH THUNDERCLAP!
      vfx.triggerFlash('#22c55e', 0.65);
      vfx.addEffect({ kind: 'fists', x: width / 2, y: height * 0.42, color: '#22c55e', radius: 52, life: 0.55 });
      vfx.addEffect({ kind: 'ring', x: width / 2, y: height * 0.42, color: '#86efac', radius: width * 0.85, life: 0.55 });
      vfx.addGroundMark(width / 2, height * 0.42, 65, 'crack', true);
      for (const t of ctx.targets) {
        if (t.hp <= 0) continue;
        ctx.onDamage(t, Math.round(ctx.dmg * 4.2), '#4ade80', true);
        t.y -= 60;
        t.stunTimer = Math.max(t.stunTimer, 1.5);
        hits++;
      }
      return hits;
    }

    case 'ironman': {
      // IRON LEGION: Multiple lasers sweeping entire screen
      vfx.triggerFlash('#38f2ff', 0.55);
      for (let i = 0; i < 7; i++) {
        const x = (width / 8) * (i + 1);
        vfx.addEffect({ kind: 'beam', x, y: 0, x2: width - x, y2: height * 0.82, color: '#38f2ff', color2: '#ffffff', radius: 14, life: 0.55 });
      }
      for (const t of ctx.targets) {
        if (t.hp <= 0) continue;
        ctx.onDamage(t, Math.round(ctx.dmg * 3.5), '#38f2ff', true);
        hits++;
      }
      return hits;
    }

    case 'darkseid': {
      // OMEGA SANCTION: Multiple 90° Omega Beams chasing every target!
      vfx.triggerFlash('#ef4444', 0.58);
      for (const t of ctx.targets) {
        if (t.hp <= 0) continue;
        const midX = t.x > width / 2 ? t.x - 50 : t.x + 50;
        vfx.addEffect({
          kind: 'omega_beam',
          x: width / 2,
          y: height * 0.86,
          color: '#ff1e38',
          life: 0.55,
          points: [
            { x: width / 2, y: height * 0.86 },
            { x: midX, y: height * 0.86 },
            { x: midX, y: t.y },
            { x: t.x, y: t.y },
          ],
        });
        ctx.onDamage(t, Math.round(ctx.dmg * 4.0), '#ff4d6d', true);
        hits++;
      }
      return hits;
    }

    case 'venom': {
      // WE ARE VENOM: Giant jaws devouring center
      vfx.triggerFlash('#111827', 0.65);
      vfx.addEffect({ kind: 'jaws', x: width / 2, y: height * 0.45, color: '#090d16', life: 0.6 });
      if (ctx.onHealBase) ctx.onHealBase(18);
      for (const t of ctx.targets) {
        if (t.hp <= 0) continue;
        ctx.onDamage(t, Math.round(ctx.dmg * 3.6), '#ef4444', true);
        hits++;
      }
      return hits;
    }

    case 'aquaman': {
      // SEVEN SEAS: Giant Shark leaps through the horde!
      vfx.triggerFlash('#0ea5e9', 0.52);
      vfx.addEffect({ kind: 'shark', x: width / 2, y: height * 0.5, color: '#38bdf8', life: 0.7 });
      for (const t of ctx.targets) {
        if (t.hp <= 0) continue;
        ctx.onDamage(t, Math.round(ctx.dmg * 3.5), '#38bdf8', true);
        hits++;
      }
      return hits;
    }

    case 'greenlantern': {
      // CORPS OATH: Giant Emerald Train sweeps the screen!
      vfx.triggerFlash('#22c55e', 0.52);
      vfx.addEffect({ kind: 'train', x: 0, y: height * 0.45, color: '#22c55e', life: 0.65 });
      for (const t of ctx.targets) {
        if (t.hp <= 0) continue;
        ctx.onDamage(t, Math.round(ctx.dmg * 3.6), '#4ade80', true);
        hits++;
      }
      return hits;
    }

    case 'joker': {
      // GRAND FINALE: Giant clown bomb + rainbow confetti!
      vfx.triggerFlash('#a855f7', 0.6);
      vfx.addEffect({ kind: 'clown_bomb', x: width / 2, y: height * 0.45, color: '#7e22ce', radius: 130, life: 0.55 });
      const confetti = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#f472b6'];
      confetti.forEach((col) => vfx.spawnParticles(width / 2, height * 0.45, 14, col, 260, 6, 'star'));
      for (const t of ctx.targets) {
        if (t.hp <= 0) continue;
        ctx.onDamage(t, Math.round(ctx.dmg * 3.5), '#fde047', true);
        hits++;
      }
      return hits;
    }

    case 'thor':
    case 'blackadam':
    case 'drdoom': {
      // Sky lightning storm
      const boltColor = char.id === 'drdoom' ? '#4ade80' : char.id === 'blackadam' ? '#fde047' : '#67e8f9';
      vfx.triggerFlash(boltColor, 0.58);
      for (let i = 0; i < 6; i++) {
        const lx = 30 + (i / 5) * (width - 60);
        vfx.addEffect({ kind: 'lightning', x: lx, y: 0, x2: lx, y2: height * 0.78, color: boltColor, life: 0.55 });
      }
      for (const t of ctx.targets) {
        if (t.hp <= 0) continue;
        ctx.onDamage(t, Math.round(ctx.dmg * 3.8), boltColor, true);
        t.stunTimer = Math.max(t.stunTimer, 1.4);
        hits++;
      }
      return hits;
    }

    case 'cyclops':
    case 'lexluthor': {
      // Colossal vertical beam
      const beamColor = char.id === 'cyclops' ? '#ff1e38' : '#22c55e';
      vfx.triggerFlash(beamColor, 0.58);
      vfx.addEffect({ kind: 'beam', x: width / 2, y: 0, x2: width / 2, y2: height * 0.85, color: beamColor, color2: '#ffffff', radius: 92, life: 0.6 });
      for (const t of ctx.targets) {
        if (t.hp <= 0) continue;
        ctx.onDamage(t, Math.round(ctx.dmg * 3.8), beamColor, true);
        hits++;
      }
      return hits;
    }

    default: {
      // Full-screen hero signature devastation!
      vfx.triggerFlash(char.colors.accent, 0.58);
      vfx.addEffect({ kind: 'ring', x: width / 2, y: height * 0.45, color: char.colors.primary, color2: char.colors.accent, radius: width * 0.9, life: 0.55 });
      vfx.spawnParticles(width / 2, height * 0.45, 36, char.colors.accent, 260, 6, 'star');
      for (const t of ctx.targets) {
        if (t.hp <= 0) continue;
        ctx.onDamage(t, Math.round(ctx.dmg * 3.6), char.colors.accent, true);
        t.stunTimer = Math.max(t.stunTimer, 1.2);
        hits++;
      }
      return hits;
    }
  }
}

// ===================== Passivas =====================

/** Aplica a passiva do personagem ao ataque: dano extra, Fúria, crítico, Caos e cura ao derrotar. */
function withPassive(ctx: AbilityContext): AbilityContext {
  const p = getPassive(ctx.char.id);
  const mult = (p.dmg ?? 1) * (1 + (p.fury ?? 0) * (1 - Math.max(0, Math.min(1, ctx.hpFrac ?? 1))));
  if (mult === 1 && !p.crit && !p.chaos && !p.healOnKill) return ctx;
  return {
    ...ctx,
    dmg: Math.round(ctx.dmg * mult),
    onDamage: (target, amount, color, isCrit) => {
      let a = amount;
      let crit = isCrit;
      if (p.chaos) {
        const k = 0.5 + Math.random() * 2;
        a = Math.max(1, Math.round(a * k));
        if (k > 1.9) crit = true;
      }
      if (p.crit && Math.random() < p.crit) {
        a *= 2;
        crit = true;
      }
      const wasAlive = target.hp > 0;
      ctx.onDamage(target, a, color, crit);
      if (p.healOnKill && wasAlive && target.hp <= 0) ctx.onHealBase?.(p.healOnKill);
    },
  };
}

export function executeCharacterTap(ctx: AbilityContext, tx: number, ty: number): number {
  return tapImpl(withPassive(ctx), tx, ty);
}

export function executeCharacterSwipe(ctx: AbilityContext, x1: number, y1: number, x2: number, y2: number): number {
  return swipeImpl(withPassive(ctx), x1, y1, x2, y2);
}

export function executeCharacterUltimate(ctx: AbilityContext): number {
  return ultimateImpl(withPassive(ctx));
}
