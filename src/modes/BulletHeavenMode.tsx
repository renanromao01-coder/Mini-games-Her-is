import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Heart, Zap, Sparkles } from 'lucide-react';
import { getScaledStats, MODE_BOSSES } from '../data/characters';
import { CombatTarget, executeCharacterUltimate } from '../engine/abilities';
import { isCinematicPaused, playUltCinematic } from '../engine/cinematic';
import { useRunDifficulty } from '../engine/runDifficulty';
import { getPassive, passiveHurt, passiveUltGain } from '../data/passives';
import { audioEngine } from '../engine/audio';
import { drawCharacterSprite, getEnemySprite } from '../engine/sprites';
import { VFXManager } from '../engine/vfx';
import { BossBanner } from './BossBanner';
import { ModeOverlay } from './ModeOverlay';
import { ModeProps } from './types';

interface BHEnemy extends CombatTarget {
  kind: 'drone' | 'parademon' | 'bot' | 'boss';
  bossCharId?: string;
  speed: number;
  hitFlash: number;
  shootCd?: number;
}

interface BHBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  color: string;
  life: number;
  fromBoss?: boolean;
}

interface XPGem {
  x: number;
  y: number;
  val: number;
}

interface UpgradeOption {
  id: string;
  title: string;
  desc: string;
  color: string;
}

const UPGRADE_POOL: UpgradeOption[] = [
  { id: 'multishot', title: '+1 Projétil', desc: 'Dispara um projétil extra por rajada', color: '#38bdf8' },
  { id: 'damage', title: 'Força +35%', desc: 'Aumenta o dano de todos os ataques', color: '#ef4444' },
  { id: 'firerate', title: 'Cadência +25%', desc: 'Atira mais rápido automaticamente', color: '#facc15' },
  { id: 'speed', title: 'Agilidade +20%', desc: 'Move mais rápido pela arena', color: '#22c55e' },
  { id: 'heal', title: 'Cura +45 HP', desc: 'Recupera vida e aumenta HP máximo', color: '#f472b6' },
  { id: 'orbit', title: 'Escudo Orbital', desc: 'Esfera de energia gira cortando inimigos', color: '#a855f7' },
];

const SURVIVE_SECONDS = 45; // At 0s, DARKSEID arrives as Final Boss!

export const BulletHeavenMode: React.FC<ModeProps> = ({
  activeChar,
  activeLevel,
  difficulty,
  onExit,
  onFinishRun,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stats = getScaledStats(activeChar, activeLevel);
  const diff = useRunDifficulty(difficulty);
  const passive = getPassive(activeChar.id);
  const ultK = diff.ultMult * passiveUltGain(passive);
  const bossDef = MODE_BOSSES.bullet_heaven;

  const [hud, setHud] = useState({
    hp: stats.hp,
    maxHp: stats.hp,
    lv: 1,
    xp: 0,
    xpNeed: 28,
    score: 0,
    ult: 0,
    timeLeft: SURVIVE_SECONDS,
    bossHp: 0,
    bossMaxHp: 0,
    bossWarning: false,
  });
  const [upgradeChoices, setUpgradeChoices] = useState<UpgradeOption[] | null>(null);
  const [runEnd, setRunEnd] = useState<{
    status: 'victory' | 'gameover';
    score: number;
    coins: number;
    lv: number;
  } | null>(null);
  const [runKey, setRunKey] = useState(0);

  const finishCalledRef = useRef(false);

  const stateRef = useRef<{
    px: number;
    py: number;
    hp: number;
    maxHp: number;
    invuln: number;
    lv: number;
    xp: number;
    xpNeed: number;
    score: number;
    ult: number;
    timeLeft: number;
    bossSpawned: boolean;
    bossWarningTimer: number;
    dmgMult: number;
    shotCount: number;
    fireRateMult: number;
    speedMult: number;
    orbitCount: number;
    orbitAngle: number;
    fireTimer: number;
    spawnTimer: number;
    paused: boolean;
    ended: boolean;
    enemies: BHEnemy[];
    bullets: BHBullet[];
    gems: XPGem[];
    vfx: VFXManager;
    nextId: number;
    joyActive: boolean;
    joyBaseX: number;
    joyBaseY: number;
    joyCurrX: number;
    joyCurrY: number;
    width: number;
    height: number;
  } | null>(null);

  const applyUpgrade = (opt: UpgradeOption) => {
    const s = stateRef.current;
    if (!s) return;
    audioEngine.playFanfare();
    switch (opt.id) {
      case 'multishot':
        s.shotCount = Math.min(5, s.shotCount + 1);
        break;
      case 'damage':
        s.dmgMult *= 1.35;
        break;
      case 'firerate':
        s.fireRateMult *= 1.25;
        break;
      case 'speed':
        s.speedMult *= 1.2;
        break;
      case 'heal':
        s.maxHp += 25;
        s.hp = Math.min(s.maxHp, s.hp + 45);
        break;
      case 'orbit':
        s.orbitCount = Math.min(4, s.orbitCount + 1);
        break;
    }
    s.paused = false;
    setUpgradeChoices(null);
  };

  const triggerUltimate = () => {
    const s = stateRef.current;
    if (!s || s.ended || s.paused || s.ult < 100) return;
    s.ult = 0;
    playUltCinematic(activeChar, () => {
      const s = stateRef.current;
      if (!s || s.ended) return;
      executeCharacterUltimate({
        char: activeChar,
        dmg: Math.round(stats.dmg * s.dmgMult),
        width: s.width,
        height: s.height,
        originX: s.px,
        originY: s.py,
        tapCount: 1,
        hpFrac: s.hp / s.maxHp,
        targets: s.enemies,
        vfx: s.vfx,
        onDamage: (target, amount, color, isCrit) => {
          const e = target as BHEnemy;
          e.hp -= amount;
          e.hitFlash = 0.14;
          s.vfx.addPopup(e.x, e.y - 10, `${amount}`, color || '#fef08a', isCrit ? 1.2 : 1);
        },
        onHealBase: (amt) => {
          s.hp = Math.min(s.maxHp, s.hp + amt);
        },
      });
    });
  };

  useEffect(() => {
    finishCalledRef.current = false;
    setRunEnd(null);
    setUpgradeChoices(null);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (stateRef.current) {
        stateRef.current.width = w;
        stateRef.current.height = h;
      }
    };

    const initW = canvas.parentElement?.clientWidth || 360;
    const initH = canvas.parentElement?.clientHeight || 540;

    stateRef.current = {
      px: initW / 2,
      py: initH / 2,
      hp: stats.hp,
      maxHp: stats.hp,
      invuln: 0,
      lv: 1,
      xp: 0,
      xpNeed: 28,
      score: 0,
      ult: Math.max(30, passive.ultStart ?? 0),
      timeLeft: SURVIVE_SECONDS,
      bossSpawned: false,
      bossWarningTimer: 0,
      dmgMult: 1,
      shotCount: 1,
      fireRateMult: 1,
      speedMult: 1,
      orbitCount: 0,
      orbitAngle: 0,
      fireTimer: 0.2,
      spawnTimer: 0.4,
      paused: false,
      ended: false,
      enemies: [],
      bullets: [],
      gems: [],
      vfx: new VFXManager(),
      nextId: 1,
      joyActive: false,
      joyBaseX: 0,
      joyBaseY: 0,
      joyCurrX: 0,
      joyCurrY: 0,
      width: initW,
      height: initH,
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const s = stateRef.current;
      if (!s) return;
      if (isCinematicPaused()) {
        rafId = requestAnimationFrame(loop);
        return;
      }

      const hitstopFrozen = s.vfx.update(dt);

      if (!s.ended && !s.paused && !hitstopFrozen) {
        // Passiva: regeneração e especial que carrega sozinho
        if (passive.regen) s.hp = Math.min(s.maxHp, s.hp + passive.regen * dt);
        if (passive.ultPerSec) s.ult = Math.min(100, s.ult + passive.ultPerSec * dt * ultK);
        if (s.bossWarningTimer > 0) s.bossWarningTimer = Math.max(0, s.bossWarningTimer - dt);

        if (!s.bossSpawned) {
          s.timeLeft = Math.max(0, s.timeLeft - dt);
          if (s.timeLeft <= 0) {
            // Spawn Final Boss: DARKSEID!
            s.bossSpawned = true;
            s.bossWarningTimer = 2.2;
            const bossHp = Math.round((720 + activeLevel * 85) * diff.hpMult);
            s.vfx.triggerShake(13);
            s.vfx.triggerFlash(bossDef.accent, 0.5);
            audioEngine.playCharacterSound(bossDef.charId, 'ult');
            s.enemies.push({
              id: s.nextId++,
              x: s.width / 2,
              y: 78,
              hp: bossHp,
              maxHp: bossHp,
              radius: 34,
              isBoss: true,
              kind: 'boss',
              bossCharId: bossDef.charId,
              speed: 44 * diff.speedMult,
              stunTimer: 0,
              slowTimer: 0,
              freezeTimer: 0,
              hitFlash: 0,
              shootCd: 1.8,
            });
          }
        } else {
          // Check if Darkseid is defeated!
          const bossAlive = s.enemies.some((e) => e.isBoss && e.hp > 0);
          if (!bossAlive && !s.ended) {
            s.ended = true;
            const coins = Math.round((70 + Math.floor(s.score / 22)) * diff.rewardMult);
            audioEngine.playFanfare();
            setRunEnd({ status: 'victory', score: s.score, coins, lv: s.lv });
            if (!finishCalledRef.current) {
              finishCalledRef.current = true;
              onFinishRun('bullet_heaven', s.score, coins, true);
            }
          }
        }

        if (s.invuln > 0) s.invuln -= dt;

        // Joystick 360 movement
        if (s.joyActive) {
          const dx = s.joyCurrX - s.joyBaseX;
          const dy = s.joyCurrY - s.joyBaseY;
          const mag = Math.hypot(dx, dy);
          if (mag > 4) {
            const clamped = Math.min(1, mag / 48);
            const moveSpd = 152 * stats.speed * s.speedMult * clamped;
            s.px = Math.max(22, Math.min(s.width - 22, s.px + (dx / mag) * moveSpd * dt));
            s.py = Math.max(22, Math.min(s.height - 22, s.py + (dy / mag) * moveSpd * dt));
          }
        }

        // Spawn horde from screen edges (slower trickle during boss)
        s.spawnTimer -= dt;
        const cap = s.bossSpawned ? 12 : 30;
        if (s.spawnTimer <= 0 && s.enemies.length < cap) {
          const edge = Math.floor(Math.random() * 4);
          let ex = 0;
          let ey = 0;
          if (edge === 0) {
            ex = Math.random() * s.width;
            ey = -22;
          } else if (edge === 1) {
            ex = Math.random() * s.width;
            ey = s.height + 22;
          } else if (edge === 2) {
            ex = -22;
            ey = Math.random() * s.height;
          } else {
            ex = s.width + 22;
            ey = Math.random() * s.height;
          }
          const elapsed = SURVIVE_SECONDS - s.timeLeft;
          const kinds: Array<BHEnemy['kind']> = ['drone', 'parademon', 'bot'];
          const hp = Math.round((28 + elapsed * 1.1) * diff.hpMult);
          s.enemies.push({
            id: s.nextId++,
            x: ex,
            y: ey,
            hp,
            maxHp: hp,
            radius: 15,
            isBoss: false,
            kind: kinds[Math.floor(Math.random() * kinds.length)],
            speed: (52 + Math.random() * 22 + elapsed * 0.45) * diff.speedMult,
            stunTimer: 0,
            slowTimer: 0,
            freezeTimer: 0,
            hitFlash: 0,
          });
          s.spawnTimer = s.bossSpawned
            ? Math.max(1.2, 2.2 / diff.spawnMult)
            : Math.max(0.26, (0.95 - elapsed * 0.01) / diff.spawnMult);
        }

        // Auto-fire at nearest enemy
        s.fireTimer -= dt;
        if (s.fireTimer <= 0 && s.enemies.length > 0) {
          let nearest = s.enemies[0];
          let minD = Infinity;
          for (const e of s.enemies) {
            const d = Math.hypot(e.x - s.px, e.y - s.py);
            if (d < minD) {
              minD = d;
              nearest = e;
            }
          }
          const baseAng = Math.atan2(nearest.y - s.py, nearest.x - s.px);
          const count = s.shotCount;
          for (let i = 0; i < count; i++) {
            const ang = baseAng + (i - (count - 1) / 2) * 0.22;
            s.bullets.push({
              x: s.px,
              y: s.py,
              vx: Math.cos(ang) * 350,
              vy: Math.sin(ang) * 350,
              dmg: Math.round(stats.dmg * 0.9 * s.dmgMult),
              color: activeChar.colors.accent,
              life: 1.4,
            });
          }
          audioEngine.playCharacterSound(activeChar.id, 'tap');
          s.fireTimer = Math.max(0.16, 0.54 / s.fireRateMult);
        }

        // Orbital shield
        if (s.orbitCount > 0) {
          s.orbitAngle += dt * 4.2;
          for (let k = 0; k < s.orbitCount; k++) {
            const ang = s.orbitAngle + (k / s.orbitCount) * Math.PI * 2;
            const ox = s.px + Math.cos(ang) * 52;
            const oy = s.py + Math.sin(ang) * 52;
            for (const e of s.enemies) {
              if (e.hp > 0 && Math.hypot(e.x - ox, e.y - oy) < e.radius + 12 && e.hitFlash <= 0) {
                const dmg = Math.round(stats.dmg * 0.65 * s.dmgMult);
                e.hp -= dmg;
                e.hitFlash = 0.22;
                s.vfx.addPopup(e.x, e.y - 8, `${dmg}`, '#c084fc', 0.8);
              }
            }
          }
        }

        const hurtPlayer = (rawDmg: number) => {
          if (s.invuln > 0) return;
          const hitDmg = passiveHurt(passive, rawDmg);
          if (hitDmg === 0) {
            // Passiva de desvio (Homem-Aranha, Loki, Robin)
            s.invuln = 0.4;
            s.vfx.addPopup(s.px, s.py - 18, 'DESVIOU!', '#7dd3fc', 1);
            return;
          }
          s.hp = Math.max(0, s.hp - hitDmg);
          s.invuln = 0.55;
          s.vfx.triggerShake(8);
          s.vfx.triggerFlash('#ef4444', 0.3);
          s.vfx.addPopup(s.px, s.py - 18, `-${hitDmg}`, '#f87171', 1.1);
          audioEngine.playHit();
          if (s.hp <= 0 && !s.ended) {
            s.ended = true;
            const coins = Math.max(18, Math.round((20 + Math.floor(s.score / 24)) * diff.rewardMult));
            audioEngine.playGameOver();
            setRunEnd({ status: 'gameover', score: s.score, coins, lv: s.lv });
            if (!finishCalledRef.current) {
              finishCalledRef.current = true;
              onFinishRun('bullet_heaven', s.score, coins, false);
            }
          }
        };

        // Bullets update (both hero shots and Darkseid Omega shots!)
        for (let i = s.bullets.length - 1; i >= 0; i--) {
          const b = s.bullets[i];
          b.life -= dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.life <= 0 || b.x < -20 || b.x > s.width + 20 || b.y < -20 || b.y > s.height + 20) {
            s.bullets.splice(i, 1);
            continue;
          }
          if (b.fromBoss) {
            if (Math.hypot(b.x - s.px, b.y - s.py) < 18) {
              hurtPlayer(b.dmg);
              s.bullets.splice(i, 1);
            }
            continue;
          }
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x - b.x, e.y - b.y) < e.radius + 8) {
              e.hp -= b.dmg;
              e.hitFlash = 0.1;
              s.vfx.spawnParticles(b.x, b.y, 4, b.color, 95, 3);
              s.vfx.addPopup(e.x, e.y - 8, `${b.dmg}`, b.color, 0.85);
              s.bullets.splice(i, 1);
              break;
            }
          }
        }

        // Enemies chase + Darkseid Omega Volley!
        for (let i = s.enemies.length - 1; i >= 0; i--) {
          const e = s.enemies[i];
          if (e.hitFlash > 0) e.hitFlash -= dt;
          if (e.hp <= 0) {
            s.score += e.isBoss ? 550 : 20;
            s.ult = Math.min(100, s.ult + (e.isBoss ? 40 : 6) * ultK);
            s.gems.push({ x: e.x, y: e.y, val: e.isBoss ? 40 : 8 });
            s.vfx.spawnParticles(e.x, e.y, e.isBoss ? 36 : 8, e.isBoss ? bossDef.accent : '#facc15', 160, 4);
            if (e.isBoss) {
              s.vfx.triggerShake(16);
              s.vfx.triggerFlash('#ffffff', 0.65);
            }
            s.enemies.splice(i, 1);
            continue;
          }
          if (e.freezeTimer > 0) {
            e.freezeTimer -= dt;
            continue;
          }
          if (e.stunTimer > 0) {
            e.stunTimer -= dt;
            continue;
          }
          const dx = s.px - e.x;
          const dy = s.py - e.y;
          const d = Math.hypot(dx, dy) || 1;
          e.x += (dx / d) * e.speed * dt;
          e.y += (dy / d) * e.speed * dt;

          // Darkseid shoots 3-way crimson Omega orbs!
          if (e.isBoss) {
            e.shootCd = (e.shootCd ?? 2.0) - dt;
            if (e.shootCd <= 0) {
              e.shootCd = Math.max(1.3, 2.3 / diff.spawnMult);
              const aim = Math.atan2(dy, dx);
              for (const offset of [-0.32, 0, 0.32]) {
                s.bullets.push({
                  x: e.x,
                  y: e.y,
                  vx: Math.cos(aim + offset) * (155 * diff.speedMult),
                  vy: Math.sin(aim + offset) * (155 * diff.speedMult),
                  dmg: Math.round(14 * diff.dmgMult),
                  color: '#ff1e38',
                  life: 3.0,
                  fromBoss: true,
                });
              }
              audioEngine.playCharacterSound(bossDef.charId, 'tap');
            }
          }

          if (d < e.radius + 16) {
            hurtPlayer(Math.round((e.isBoss ? 20 : 12) * diff.dmgMult));
          }
        }

        // XP Gems
        for (let i = s.gems.length - 1; i >= 0; i--) {
          const g = s.gems[i];
          const dx = s.px - g.x;
          const dy = s.py - g.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < 85) {
            g.x += (dx / d) * 260 * dt;
            g.y += (dy / d) * 260 * dt;
          }
          if (d < 22) {
            s.xp += g.val;
            s.gems.splice(i, 1);
            if (s.xp >= s.xpNeed) {
              s.xp -= s.xpNeed;
              s.lv++;
              s.xpNeed = Math.round(s.xpNeed * 1.35);
              s.paused = true;
              s.joyActive = false;
              const shuffled = [...UPGRADE_POOL].sort(() => Math.random() - 0.5).slice(0, 3);
              setUpgradeChoices(shuffled);
            }
          }
        }
      }

      // Render Arena
      ctx.save();
      s.vfx.applyShake(ctx);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, s.width, s.height);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.07)';
      ctx.lineWidth = 1;
      for (let x = 0; x < s.width; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, s.height);
        ctx.stroke();
      }
      for (let y = 0; y < s.height; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(s.width, y);
        ctx.stroke();
      }

      for (const g of s.gems) {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(g.x - 5, g.y - 5, 10, 10);
        ctx.fillStyle = g.val > 10 ? '#facc15' : '#38f2ff';
        ctx.fillRect(g.x - 3, g.y - 3, 6, 6);
      }

      for (let k = 0; k < s.orbitCount; k++) {
        const ang = s.orbitAngle + (k / s.orbitCount) * Math.PI * 2;
        const ox = s.px + Math.cos(ang) * 52;
        const oy = s.py + Math.sin(ang) * 52;
        ctx.fillStyle = '#a855f7';
        ctx.beginPath();
        ctx.arc(ox, oy, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      for (const b of s.bullets) {
        ctx.fillStyle = '#090d16';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.fromBoss ? 8 : 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.fromBoss ? 6 : 4, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const e of s.enemies) {
        const size = e.isBoss ? 72 : 32;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        if (e.isBoss && e.bossCharId) {
          ctx.strokeStyle = bossDef.accent;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(e.x, e.y, size * 0.56, 0, Math.PI * 2);
          ctx.stroke();
          drawCharacterSprite(ctx, e.bossCharId, e.x, e.y, size);
        } else {
          ctx.drawImage(getEnemySprite(e.kind), Math.round(e.x - size / 2), Math.round(e.y - size / 2), size, size);
        }
        if (e.hitFlash > 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.fillRect(e.x - size / 2, e.y - size / 2, size, size);
        }
        ctx.restore();
      }

      if (s.invuln <= 0 || Math.floor(s.invuln * 20) % 2 === 0) {
        drawCharacterSprite(ctx, activeChar.id, s.px, s.py, 44);
      }

      if (s.joyActive) {
        const dx = s.joyCurrX - s.joyBaseX;
        const dy = s.joyCurrY - s.joyBaseY;
        const mag = Math.hypot(dx, dy);
        const clampR = Math.min(mag, 44);
        const kx = mag > 0 ? s.joyBaseX + (dx / mag) * clampR : s.joyBaseX;
        const ky = mag > 0 ? s.joyBaseY + (dy / mag) * clampR : s.joyBaseY;

        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(s.joyBaseX, s.joyBaseY, 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = activeChar.colors.accent;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(kx, ky, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      s.vfx.renderForeground(ctx, s.width, s.height);
      ctx.restore();

      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        const boss = s.enemies.find((en) => en.isBoss);
        setHud({
          hp: Math.ceil(s.hp),
          maxHp: s.maxHp,
          lv: s.lv,
          xp: s.xp,
          xpNeed: s.xpNeed,
          score: s.score,
          ult: Math.floor(s.ult),
          timeLeft: Math.ceil(s.timeLeft),
          bossHp: boss ? boss.hp : 0,
          bossMaxHp: boss ? boss.maxHp : 0,
          bossWarning: s.bossWarningTimer > 0,
        });
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [activeChar, activeLevel, stats.dmg, stats.hp, stats.speed, diff, bossDef, onFinishRun, runKey]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s || s.ended || s.paused) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    s.joyActive = true;
    s.joyBaseX = x;
    s.joyBaseY = y;
    s.joyCurrX = x;
    s.joyCurrY = y;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s || !s.joyActive) return;
    const rect = e.currentTarget.getBoundingClientRect();
    s.joyCurrX = e.clientX - rect.left;
    s.joyCurrY = e.clientY - rect.top;
  };

  const handlePointerUp = () => {
    if (stateRef.current) stateRef.current.joyActive = false;
  };

  return (
    <div className="relative flex h-full w-full flex-col bg-[#0f172a]">
      <header className="z-10 border-b-3 border-[#090d16] bg-[#131b31] px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onExit}
            className="arcade-btn flex h-10 w-10 items-center justify-center rounded-lg bg-slate-700 text-white"
            aria-label="Voltar ao Hub"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="flex-1 px-1">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="flex items-center gap-1 text-rose-400 tabular-nums">
                <Heart className="h-3.5 w-3.5 fill-rose-500" />
                {hud.hp}/{hud.maxHp}
              </span>
              <span className="text-[11px]" style={{ color: diff.color }}>
                {diff.label}
              </span>
              <span className="font-pixel text-[9px] text-amber-300 tabular-nums">
                {hud.bossMaxHp > 0 ? 'CHEFE!' : `${hud.timeLeft}s`}
              </span>
              <span className="font-pixel text-[9px] text-cyan-300 tabular-nums">
                NV.{hud.lv}
              </span>
            </div>
            <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-sm border-2 border-[#090d16] bg-slate-900">
              <div
                className="h-full bg-cyan-400 transition-all duration-100"
                style={{ width: `${Math.min(100, (hud.xp / hud.xpNeed) * 100)}%` }}
              />
            </div>
          </div>
        </div>
      </header>

      <div className="relative flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="block h-full w-full"
        />

        {hud.bossMaxHp > 0 ? (
          <BossBanner
            boss={bossDef}
            hp={hud.bossHp}
            maxHp={hud.bossMaxHp}
            warningActive={hud.bossWarning}
          />
        ) : (
          <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-md border-2 border-[#090d16] bg-slate-950/70 px-2.5 py-1 text-[10px] font-semibold text-slate-300 whitespace-nowrap">
            Sobreviva {hud.timeLeft}s até {bossDef.name} chegar!
          </div>
        )}

        <button
          type="button"
          disabled={hud.ult < 100}
          onClick={triggerUltimate}
          className={`arcade-btn absolute right-3 bottom-3 z-20 flex h-16 w-16 flex-col items-center justify-center rounded-full ${
            hud.ult >= 100
              ? 'bg-amber-400 text-slate-950 animate-pulse'
              : 'bg-slate-800/90 text-slate-300'
          }`}
        >
          <Zap className="h-5 w-5" />
          <span className="font-pixel mt-0.5 text-[8px] tabular-nums">
            {hud.ult >= 100 ? 'ULT!' : `${hud.ult}%`}
          </span>
        </button>
      </div>

      {upgradeChoices && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs">
          <div className="arcade-box w-full max-w-[330px] rounded-xl bg-[#131b31] p-4">
            <div className="mb-3 flex items-center justify-center gap-2 text-amber-300">
              <Sparkles className="h-5 w-5" />
              <h3 className="font-pixel text-xs">NÍVEL {hud.lv}! ESCOLHA 1</h3>
            </div>
            <div className="space-y-2.5">
              {upgradeChoices.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => applyUpgrade(opt)}
                  className="arcade-btn flex min-h-[58px] w-full items-center gap-3 rounded-lg bg-[#1d2845] p-3 text-left hover:bg-[#26355a]"
                >
                  <span
                    className="h-8 w-8 shrink-0 rounded-md border-2 border-[#090d16]"
                    style={{ backgroundColor: opt.color }}
                  />
                  <div>
                    <div className="text-sm font-bold text-white">{opt.title}</div>
                    <div className="text-[11px] text-slate-300">{opt.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {runEnd && (
        <ModeOverlay
          status={runEnd.status}
          title={`Bullet Heaven (${diff.label})`}
          score={runEnd.score}
          coinsEarned={runEnd.coins}
          detailLine={
            runEnd.status === 'victory'
              ? `Derrotou ${bossDef.name} no Nível ${runEnd.lv}!`
              : `Alcançou Nível ${runEnd.lv} com ${activeChar.name}`
          }
          onReplay={() => setRunKey((k) => k + 1)}
          onExit={onExit}
        />
      )}
    </div>
  );
};
