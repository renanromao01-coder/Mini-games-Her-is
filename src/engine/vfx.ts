import { buzz } from './haptics';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity?: number;
  shape?: 'square' | 'star' | 'heart' | 'ring';
}

export interface DamagePopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface GroundCrack {
  x: number;
  y: number;
  radius: number;
  kind: 'crack' | 'scorch' | 'web' | 'gas';
  life: number; // -1 for permanent (like Hulk cracks!)
  maxLife: number;
  seed: number;
}

export interface VisualEffect {
  kind:
    | 'beam'
    | 'omega_beam'
    | 'claws'
    | 'lightning'
    | 'fists'
    | 'ring'
    | 'slash_line'
    | 'mallet'
    | 'construct'
    | 'tentacles'
    | 'shark'
    | 'train'
    | 'jaws'
    | 'shield_arc'
    | 'wave'
    | 'bats'
    | 'smoke'
    | 'clown_bomb'
    | 'clones'
    | 'tornado';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  color: string;
  color2?: string;
  radius?: number;
  life: number;
  maxLife: number;
  angle?: number;
  points?: Array<{ x: number; y: number }>;
}

/** Balão de onomatopeia desenhado no canvas (golpes fortes nos modos arcade). */
export interface ComicWord {
  x: number;
  y: number;
  word: string;
  color: string;
  life: number;
  maxLife: number;
  rot: number;
  spikes: number[];
}

const COMIC_WORDS = ['POW!', 'BAM!', 'WHAM!', 'ZAP!', 'BOOM!', 'KA-POW!', 'SMASH!', 'CRASH!', 'THWACK!'];
const COMIC_FILLS = ['#fde047', '#ffffff', '#fb923c', '#67e8f9', '#f9a8d4'];

export class VFXManager {
  comics: ComicWord[] = [];
  private lastComic = 0;
  particles: Particle[] = [];
  popups: DamagePopup[] = [];
  cracks: GroundCrack[] = [];
  effects: VisualEffect[] = [];
  shake = 0;
  hitstop = 0;
  flashAlpha = 0;
  flashColor = '#ffffff';

  triggerShake(amount: number) {
    this.shake = Math.min(18, Math.max(this.shake, amount));
    if (amount >= 9) buzz(amount >= 14 ? [60, 30, 40] : 35);
  }

  /** Balão de quadrinho no ponto (x, y). Sem palavra: sorteia uma. */
  addComic(x: number, y: number, word?: string, color = '#ef4444') {
    if (this.comics.length > 3) this.comics.shift();
    const spikes = Array.from({ length: 24 }, (_, i) => (i % 2 ? 0.68 + Math.random() * 0.06 : 1 + Math.random() * 0.18));
    this.comics.push({
      // fica sempre visível, mesmo com o inimigo colado na borda
      x: Math.max(52, x),
      y: Math.max(48, y),
      word: word ?? COMIC_WORDS[Math.floor(Math.random() * COMIC_WORDS.length)],
      color,
      life: 0.75,
      maxLife: 0.75,
      rot: (Math.random() - 0.5) * 0.4,
      spikes,
    });
    buzz(20);
  }

  triggerHitstop(seconds: number) {
    this.hitstop = Math.max(this.hitstop, seconds);
  }

  triggerFlash(color: string, alpha = 0.65) {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }

  addPopup(x: number, y: number, text: string, color = '#fef08a', scale = 1) {
    // Golpe crítico: além do número, um balão de quadrinho (no máximo a cada 0,4 s).
    if (scale >= 1.2) {
      const now = performance.now();
      if (now - this.lastComic > 400) {
        this.lastComic = now;
        this.addComic(x, y - 26, undefined, color === '#fef08a' ? '#ef4444' : color);
      }
    }
    this.popups.push({
      x: x + (Math.random() - 0.5) * 16,
      y: y - 8,
      vy: -56 - Math.random() * 20,
      text,
      color,
      life: 0.72,
      maxLife: 0.72,
      scale,
    });
  }

  spawnParticles(
    x: number,
    y: number,
    count: number,
    color: string,
    speed = 120,
    size = 4,
    shape: Particle['shape'] = 'square',
    gravity = 160,
  ) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      const life = 0.25 + Math.random() * 0.35;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        size: size * (0.7 + Math.random() * 0.6),
        color,
        life,
        maxLife: life,
        gravity,
        shape,
      });
    }
  }

  addGroundMark(x: number, y: number, radius: number, kind: GroundCrack['kind'], permanent = false) {
    // Cap total marks so canvas stays 60fps
    if (this.cracks.length > 36) {
      this.cracks.shift();
    }
    this.cracks.push({
      x,
      y,
      radius,
      kind,
      life: permanent ? -1 : 3.2,
      maxLife: 3.2,
      seed: Math.random() * 100,
    });
  }

  addEffect(fx: Omit<VisualEffect, 'maxLife'>) {
    this.effects.push({ ...fx, maxLife: fx.life });
  }

  update(dt: number): boolean {
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.2);
    }
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 42);
    }
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return true; // Game simulation briefly frozen for crunchy impact!
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.gravity) p.vy += p.gravity * dt;
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const d = this.popups[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      d.y += d.vy * dt;
      d.vy *= 0.92;
    }

    for (let i = this.comics.length - 1; i >= 0; i--) {
      const c = this.comics[i];
      c.life -= dt;
      if (c.life <= 0) this.comics.splice(i, 1);
    }

    for (let i = this.cracks.length - 1; i >= 0; i--) {
      const c = this.cracks[i];
      if (c.life > 0) {
        c.life -= dt;
        if (c.life <= 0) this.cracks.splice(i, 1);
      }
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.life -= dt;
      if (e.life <= 0) this.effects.splice(i, 1);
    }

    return false;
  }

  applyShake(ctx: CanvasRenderingContext2D) {
    if (this.shake > 0.2) {
      const ox = (Math.random() - 0.5) * this.shake * 2;
      const oy = (Math.random() - 0.5) * this.shake * 2;
      ctx.translate(Math.round(ox), Math.round(oy));
    }
  }

  renderGroundMarks(ctx: CanvasRenderingContext2D) {
    for (const c of this.cracks) {
      const alpha = c.life < 0 ? 0.78 : Math.min(0.75, c.life / c.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y);

      if (c.kind === 'crack') {
        // Permanent Hulk-style cracked floor crater
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 3;
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 + c.seed;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          const midX = Math.cos(ang + 0.18) * c.radius * 0.55;
          const midY = Math.sin(ang + 0.18) * c.radius * 0.55;
          ctx.lineTo(midX, midY);
          ctx.lineTo(Math.cos(ang) * c.radius, Math.sin(ang) * c.radius);
          ctx.stroke();
        }
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, c.radius * 0.28, 0, Math.PI * 2);
        ctx.stroke();
      } else if (c.kind === 'scorch') {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, c.radius * 0.75, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.globalAlpha = alpha * 0.45;
        ctx.beginPath();
        ctx.arc(0, 0, c.radius * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else if (c.kind === 'web') {
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(ang) * c.radius, Math.sin(ang) * c.radius);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, c.radius * 0.45, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, c.radius * 0.85, 0, Math.PI * 2);
        ctx.stroke();
      } else if (c.kind === 'gas') {
        ctx.fillStyle = '#22c55e';
        ctx.globalAlpha = alpha * 0.35;
        ctx.beginPath();
        ctx.arc(0, 0, c.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  renderForeground(ctx: CanvasRenderingContext2D, w: number, h: number) {
    // 1. Visual effects
    for (const fx of this.effects) {
      const t = Math.max(0, fx.life / fx.maxLife);
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 1.4);

      switch (fx.kind) {
        case 'beam': {
          const x2 = fx.x2 ?? fx.x;
          const y2 = fx.y2 ?? 0;
          const width = (fx.radius ?? 14) * (0.5 + t * 0.8);
          ctx.strokeStyle = fx.color;
          ctx.lineWidth = width;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(fx.x, fx.y);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.strokeStyle = fx.color2 || '#ffffff';
          ctx.lineWidth = Math.max(3, width * 0.42);
          ctx.beginPath();
          ctx.moveTo(fx.x, fx.y);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          break;
        }

        case 'omega_beam': {
          // Darkseid 90-degree zigzagging crimson laser!
          const pts = fx.points || [
            { x: fx.x, y: fx.y },
            { x: fx.x2 ?? fx.x, y: fx.y2 ?? fx.y },
          ];
          ctx.lineJoin = 'miter';
          ctx.strokeStyle = '#ff1e38';
          ctx.lineWidth = 10 * t + 3;
          ctx.beginPath();
          pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.stroke();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 3 * t + 1;
          ctx.beginPath();
          pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.stroke();
          break;
        }

        case 'claws': {
          // Wolverine 3 gleaming Adamantium claw slashes
          const r = fx.radius ?? 46;
          const ang = fx.angle ?? -Math.PI / 4;
          ctx.translate(fx.x, fx.y);
          ctx.rotate(ang);
          for (const offset of [-14, 0, 14]) {
            ctx.strokeStyle = '#090d16';
            ctx.lineWidth = 8;
            ctx.beginPath();
            ctx.moveTo(-r, offset);
            ctx.lineTo(r, offset);
            ctx.stroke();

            ctx.strokeStyle = fx.color;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(-r, offset);
            ctx.lineTo(r, offset);
            ctx.stroke();

            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-r * 0.8, offset);
            ctx.lineTo(r * 0.8, offset);
            ctx.stroke();
          }
          break;
        }

        case 'lightning': {
          const sx = fx.x;
          const sy = fx.y;
          const ex = fx.x2 ?? fx.x;
          const ey = fx.y2 ?? fx.y + 120;
          const segs = 6;
          ctx.strokeStyle = fx.color;
          ctx.lineWidth = 7 * t + 2;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          for (let i = 1; i < segs; i++) {
            const frac = i / segs;
            const jx = (Math.random() - 0.5) * 28;
            ctx.lineTo(sx + (ex - sx) * frac + jx, sy + (ey - sy) * frac);
          }
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          break;
        }

        case 'fists': {
          // Giant pixel green Hulk fists slamming down!
          const drop = (1 - t) * 22;
          const s = fx.radius ?? 26;
          for (const side of [-1, 1]) {
            const fxPos = fx.x + side * (s * 0.85);
            const fyPos = fx.y - 26 + drop * 1.4;
            ctx.fillStyle = '#090d16';
            ctx.fillRect(fxPos - s / 2 - 3, fyPos - s / 2 - 3, s + 6, s + 6);
            ctx.fillStyle = fx.color;
            ctx.fillRect(fxPos - s / 2, fyPos - s / 2, s, s);
            ctx.fillStyle = '#86efac';
            ctx.fillRect(fxPos - s / 2 + 4, fyPos - s / 2 + 4, s - 8, 6);
            // Knuckle lines
            ctx.fillStyle = '#14532d';
            ctx.fillRect(fxPos - 6, fyPos + 4, 3, s / 2 - 6);
            ctx.fillRect(fxPos + 3, fyPos + 4, 3, s / 2 - 6);
          }
          break;
        }

        case 'mallet':
        case 'construct': {
          const swing = (1 - t) * 1.2 - 0.4;
          ctx.translate(fx.x, fx.y);
          ctx.rotate(swing);
          ctx.fillStyle = '#090d16';
          ctx.fillRect(-26, -42, 52, 28);
          ctx.fillStyle = fx.color;
          ctx.fillRect(-23, -39, 46, 22);
          ctx.fillStyle = fx.color2 || '#facc15';
          ctx.fillRect(-5, -14, 10, 32);
          break;
        }

        case 'tentacles': {
          for (let i = -2; i <= 2; i++) {
            ctx.strokeStyle = '#090d16';
            ctx.lineWidth = 9;
            ctx.beginPath();
            ctx.moveTo(fx.x + i * 12, fx.y + 34);
            ctx.quadraticCurveTo(fx.x + i * 20, fx.y, fx.x + i * 6, fx.y - 28 * t);
            ctx.stroke();
            ctx.strokeStyle = fx.color2 || '#ef4444';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          break;
        }

        case 'jaws': {
          // Giant Venom symbiote jaws
          const open = t * 28;
          ctx.fillStyle = '#090d16';
          ctx.beginPath();
          ctx.arc(fx.x, fx.y - open, 64, Math.PI, 0);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(fx.x, fx.y + open, 64, 0, Math.PI);
          ctx.fill();
          ctx.fillStyle = '#f8fafc';
          for (let i = -3; i <= 3; i++) {
            ctx.fillRect(fx.x + i * 15 - 4, fx.y - open - 6, 8, 12);
            ctx.fillRect(fx.x + i * 15 - 4, fx.y + open - 6, 8, 12);
          }
          break;
        }

        case 'shark': {
          // Aquaman giant pixel shark leaping
          const progress = 1 - t;
          const sy = fx.y + 80 - progress * 170;
          ctx.fillStyle = '#090d16';
          ctx.fillRect(fx.x - 44, sy - 34, 88, 68);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(fx.x - 40, sy - 30, 80, 60);
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(fx.x - 28, sy - 10, 56, 20);
          ctx.fillStyle = '#090d16';
          ctx.fillRect(fx.x - 20, sy - 22, 8, 8);
          ctx.fillRect(fx.x + 12, sy - 22, 8, 8);
          break;
        }

        case 'train': {
          // Green Lantern giant emerald train/jet sweeping horizontally
          const progress = 1 - t;
          const tx = -80 + progress * (w + 180);
          ctx.fillStyle = '#16a34a';
          ctx.fillRect(tx - 60, fx.y - 36, 120, 72);
          ctx.fillStyle = '#86efac';
          ctx.fillRect(tx - 52, fx.y - 26, 104, 18);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.strokeRect(tx - 60, fx.y - 36, 120, 72);
          break;
        }

        case 'clown_bomb': {
          const r = (fx.radius ?? 80) * (1.2 - t * 0.4);
          ctx.fillStyle = '#7e22ce';
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 5;
          ctx.stroke();
          break;
        }

        case 'wave':
        case 'tornado':
        case 'ring': {
          const maxR = fx.radius ?? 56;
          const curR = maxR * (1.15 - t * 0.75);
          ctx.strokeStyle = fx.color;
          ctx.lineWidth = Math.max(3, 8 * t);
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, Math.max(6, curR), 0, Math.PI * 2);
          ctx.stroke();
          if (fx.color2) {
            ctx.strokeStyle = fx.color2;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(fx.x, fx.y, Math.max(4, curR * 0.65), 0, Math.PI * 2);
            ctx.stroke();
          }
          break;
        }

        case 'slash_line': {
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 10 * t + 2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(fx.x, fx.y);
          ctx.lineTo(fx.x2 ?? fx.x, fx.y2 ?? fx.y);
          ctx.stroke();

          ctx.strokeStyle = fx.color;
          ctx.lineWidth = 6 * t + 1;
          ctx.beginPath();
          ctx.moveTo(fx.x, fx.y);
          ctx.lineTo(fx.x2 ?? fx.x, fx.y2 ?? fx.y);
          ctx.stroke();
          break;
        }

        case 'smoke': {
          ctx.fillStyle = fx.color;
          ctx.globalAlpha = t * 0.55;
          for (let i = 0; i < 5; i++) {
            const ang = (i / 5) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(fx.x + Math.cos(ang) * 18, fx.y + Math.sin(ang) * 18, 22, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }

        case 'bats':
        case 'clones':
        case 'shield_arc': {
          const r = fx.radius ?? 44;
          ctx.strokeStyle = fx.color;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, r * (1.2 - t * 0.5), 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
      }

      ctx.restore();
    }

    // 2. Particles
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.shape === 'star') {
        ctx.fillRect(p.x - p.size, p.y - p.size / 3, p.size * 2, p.size * 0.66);
        ctx.fillRect(p.x - p.size / 3, p.y - p.size, p.size * 0.66, p.size * 2);
      } else if (p.shape === 'heart') {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
      } else {
        ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), Math.ceil(p.size), Math.ceil(p.size));
      }
      ctx.restore();
    }

    // 3. Damage popups
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const d of this.popups) {
      const alpha = Math.min(1, (d.life / d.maxLife) * 1.6);
      const fontSize = Math.round(11 * d.scale);
      ctx.globalAlpha = alpha;
      ctx.font = `bold ${fontSize}px "Press Start 2P", monospace`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#090d16';
      ctx.strokeText(d.text, Math.round(d.x), Math.round(d.y));
      ctx.fillStyle = d.color;
      ctx.fillText(d.text, Math.round(d.x), Math.round(d.y));
    }
    ctx.restore();

    // 3b. Balões de onomatopeia
    for (const c of this.comics) {
      const t = 1 - c.life / c.maxLife; // 0 → 1
      const pop = t < 0.15 ? t / 0.15 * 1.25 : t < 0.25 ? 1.25 - (t - 0.15) * 2.5 : 1;
      const alpha = t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
      const fill = COMIC_FILLS[Math.abs(Math.round(c.spikes[0] * 100)) % COMIC_FILLS.length];
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y - t * 10);
      ctx.rotate(c.rot);
      ctx.scale(pop, pop);
      const rx = 44;
      const ry = 30;
      const path = () => {
        ctx.beginPath();
        c.spikes.forEach((k, i) => {
          const a = (i / c.spikes.length) * Math.PI * 2;
          const px = Math.cos(a) * rx * k;
          const py = Math.sin(a) * ry * k;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
      };
      ctx.fillStyle = '#090d16';
      ctx.save();
      ctx.translate(4, 5);
      path();
      ctx.fill();
      ctx.restore();
      path();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#090d16';
      ctx.lineJoin = 'round';
      ctx.stroke();
      const size = c.word.length > 6 ? 17 : 21;
      ctx.font = `${size}px Bangers, "Press Start 2P", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#090d16';
      ctx.strokeText(c.word, 0, 1);
      ctx.fillStyle = c.color;
      ctx.fillText(c.word, 0, 1);
      ctx.restore();
    }

    // 4. Fullscreen flash (e.g. Thanos Snap white flash / Wolverine Berserker red flash)
    if (this.flashAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(-30, -30, w + 60, h + 60);
      ctx.restore();
    }
  }
}
