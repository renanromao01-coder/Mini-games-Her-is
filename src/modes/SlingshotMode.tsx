import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Heart, Zap } from 'lucide-react';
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

interface SlingEnemy extends CombatTarget {
  kind: 'drone' | 'parademon' | 'bot' | 'boss';
  bossCharId?: string;
  speed: number;
  hitFlash: number;
  hitCooldown: number;
  dirX?: number;
  attackCd?: number;
}

const TOTAL_WAVES = 4; // Wave 4 is Final Boss: VENOM ALFA!

export const SlingshotMode: React.FC<ModeProps> = ({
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
  const bossDef = MODE_BOSSES.slingshot;

  const [hud, setHud] = useState({
    hp: 100,
    wave: 1,
    score: 0,
    combo: 0,
    ult: 0,
    bossHp: 0,
    bossMaxHp: 0,
    bossWarning: false,
  });
  const [runEnd, setRunEnd] = useState<{
    status: 'victory' | 'gameover';
    score: number;
    coins: number;
    wave: number;
  } | null>(null);
  const [runKey, setRunKey] = useState(0);

  const finishCalledRef = useRef(false);

  const stateRef = useRef<{
    hx: number;
    hy: number;
    hvx: number;
    hvy: number;
    trail: Array<{ x: number; y: number }>;
    pulling: boolean;
    pullStartX: number;
    pullStartY: number;
    pullCurrX: number;
    pullCurrY: number;
    hp: number;
    wave: number;
    score: number;
    combo: number;
    ult: number;
    bossWarningTimer: number;
    enemies: SlingEnemy[];
    vfx: VFXManager;
    nextId: number;
    spawned: number;
    waveTarget: number;
    spawnTimer: number;
    ended: boolean;
    width: number;
    height: number;
  } | null>(null);

  const triggerUltimate = () => {
    const s = stateRef.current;
    if (!s || s.ended || s.ult < 100) return;
    s.ult = 0;
    playUltCinematic(activeChar, () => {
      const s = stateRef.current;
      if (!s || s.ended) return;
      executeCharacterUltimate({
        char: activeChar,
        dmg: stats.dmg,
        width: s.width,
        height: s.height,
        originX: s.hx,
        originY: s.hy,
        tapCount: 1,
        hpFrac: s.hp / 100,
        targets: s.enemies,
        vfx: s.vfx,
        onDamage: (target, amount, color, isCrit) => {
          const e = target as SlingEnemy;
          e.hp -= amount;
          e.hitFlash = 0.14;
          s.vfx.addPopup(e.x, e.y - 10, `${amount}`, color || '#fef08a', isCrit ? 1.25 : 1);
        },
        onHealBase: (amt) => {
          s.hp = Math.min(100, s.hp + amt);
        },
      });
    });
  };

  useEffect(() => {
    finishCalledRef.current = false;
    setRunEnd(null);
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
      hx: initW / 2,
      hy: initH * 0.76,
      hvx: 0,
      hvy: 0,
      trail: [],
      pulling: false,
      pullStartX: 0,
      pullStartY: 0,
      pullCurrX: 0,
      pullCurrY: 0,
      hp: 100,
      wave: 1,
      score: 0,
      combo: 0,
      ult: Math.max(25, passive.ultStart ?? 0),
      bossWarningTimer: 0,
      enemies: [],
      vfx: new VFXManager(),
      nextId: 1,
      spawned: 0,
      waveTarget: Math.round(7 * diff.spawnMult),
      spawnTimer: 0.4,
      ended: false,
      width: initW,
      height: initH,
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const spawnCommon = (s: NonNullable<typeof stateRef.current>, yStart = -22) => {
      const kinds: Array<SlingEnemy['kind']> = ['drone', 'parademon', 'bot'];
      const hp = Math.round((42 + s.wave * 15) * diff.hpMult);
      s.enemies.push({
        id: s.nextId++,
        x: 34 + Math.random() * (s.width - 68),
        y: yStart,
        hp,
        maxHp: hp,
        radius: 18,
        isBoss: false,
        kind: kinds[Math.floor(Math.random() * kinds.length)],
        speed: (28 + Math.random() * 14 + s.wave * 2.5) * diff.speedMult,
        stunTimer: 0,
        slowTimer: 0,
        freezeTimer: 0,
        hitFlash: 0,
        hitCooldown: 0,
      });
    };

    const spawnFinalBoss = (s: NonNullable<typeof stateRef.current>) => {
      const bossHp = Math.round((600 + activeLevel * 60) * diff.hpMult);
      s.bossWarningTimer = 2.2;
      s.vfx.triggerShake(13);
      s.vfx.triggerFlash(bossDef.accent, 0.48);
      audioEngine.playCharacterSound(bossDef.charId, 'ult');
      s.enemies.push({
        id: s.nextId++,
        x: s.width / 2,
        y: 104,
        hp: bossHp,
        maxHp: bossHp,
        radius: 38,
        isBoss: true,
        kind: 'boss',
        bossCharId: bossDef.charId,
        speed: 12 * diff.speedMult,
        stunTimer: 0,
        slowTimer: 0,
        freezeTimer: 0,
        hitFlash: 0,
        hitCooldown: 0,
        dirX: 1,
        attackCd: 2.6,
      });
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const s = stateRef.current;
      if (!s) return;
      if (isCinematicPaused()) {
        rafId = requestAnimationFrame(loop);
        return;
      }

      const frozen = s.vfx.update(dt);

      if (!s.ended && !frozen) {
        // Passiva: regeneração e especial que carrega sozinho
        if (passive.regen) s.hp = Math.min(100, s.hp + passive.regen * dt);
        if (passive.ultPerSec) s.ult = Math.min(100, s.ult + passive.ultPerSec * dt * ultK);
        if (s.bossWarningTimer > 0) s.bossWarningTimer = Math.max(0, s.bossWarningTimer - dt);

        if (s.wave < TOTAL_WAVES) {
          if (s.spawned < s.waveTarget) {
            s.spawnTimer -= dt;
            if (s.spawnTimer <= 0) {
              spawnCommon(s);
              s.spawned++;
              s.spawnTimer = Math.max(0.42, (1.28 - s.wave * 0.1) / diff.spawnMult);
            }
          } else if (s.enemies.length === 0) {
            s.wave++;
            s.spawned = 0;
            if (s.wave === TOTAL_WAVES) {
              spawnFinalBoss(s);
              s.spawned = 1;
              s.waveTarget = 1;
            } else {
              s.waveTarget = Math.round((7 + s.wave * 3) * diff.spawnMult);
              s.spawnTimer = 1.0;
              s.vfx.addPopup(s.width / 2, s.height * 0.35, `ONDA ${s.wave}!`, '#a855f7', 1.3);
              audioEngine.playFanfare();
            }
          }
        } else {
          const bossAlive = s.enemies.some((e) => e.isBoss && e.hp > 0);
          if (!bossAlive && !s.ended) {
            s.enemies = [];
            s.ended = true;
            const coins = Math.round((65 + Math.floor(s.score / 22)) * diff.rewardMult);
            audioEngine.playFanfare();
            setRunEnd({ status: 'victory', score: s.score, coins, wave: s.wave });
            if (!finishCalledRef.current) {
              finishCalledRef.current = true;
              onFinishRun('slingshot', s.score, coins, true);
            }
          }
        }

        // Hero slingshot physics
        const speed = Math.hypot(s.hvx, s.hvy);
        const isDashing = speed > 125;

        s.hx += s.hvx * dt;
        s.hy += s.hvy * dt;

        const drag = Math.pow(0.18, dt);
        s.hvx *= drag;
        s.hvy *= drag;
        if (speed < 18) {
          s.hvx = 0;
          s.hvy = 0;
          s.combo = 0;
        }

        const r = 22;
        if (s.hx < r) {
          s.hx = r;
          s.hvx = Math.abs(s.hvx) * 0.85;
          s.vfx.spawnParticles(s.hx, s.hy, 6, activeChar.colors.accent, 110, 3);
        } else if (s.hx > s.width - r) {
          s.hx = s.width - r;
          s.hvx = -Math.abs(s.hvx) * 0.85;
          s.vfx.spawnParticles(s.hx, s.hy, 6, activeChar.colors.accent, 110, 3);
        }
        if (s.hy < r) {
          s.hy = r;
          s.hvy = Math.abs(s.hvy) * 0.85;
          s.vfx.spawnParticles(s.hx, s.hy, 6, activeChar.colors.accent, 110, 3);
        } else if (s.hy > s.height - r) {
          s.hy = s.height - r;
          s.hvy = -Math.abs(s.hvy) * 0.85;
          s.vfx.spawnParticles(s.hx, s.hy, 6, activeChar.colors.accent, 110, 3);
        }

        if (isDashing) {
          s.trail.push({ x: s.hx, y: s.hy });
          if (s.trail.length > 10) s.trail.shift();
        } else if (s.trail.length > 0) {
          s.trail.shift();
        }

        for (let i = s.enemies.length - 1; i >= 0; i--) {
          const e = s.enemies[i];
          if (e.hitFlash > 0) e.hitFlash -= dt;
          if (e.hitCooldown > 0) e.hitCooldown -= dt;

          if (e.hp <= 0) {
            s.score += (e.isBoss ? 520 : 30) + s.combo * 5;
            s.ult = Math.min(100, s.ult + (e.isBoss ? 40 : 8) * ultK);
            s.vfx.spawnParticles(e.x, e.y, e.isBoss ? 36 : 12, e.isBoss ? bossDef.accent : '#facc15', 180, 4);
            if (e.isBoss) {
              s.vfx.triggerShake(16);
              s.vfx.triggerFlash('#ffffff', 0.65);
            }
            s.enemies.splice(i, 1);
            continue;
          }

          if (isDashing && e.hitCooldown <= 0 && Math.hypot(e.x - s.hx, e.y - s.hy) < e.radius + 26) {
            s.combo++;
            const dashDmg = Math.round(stats.dmg * (1.35 + Math.min(1.5, s.combo * 0.16)));
            e.hp -= dashDmg;
            e.hitFlash = 0.15;
            e.hitCooldown = 0.24;
            if (e.isBoss) {
              // Pinball bounce off Venom Boss!
              const ang = Math.atan2(s.hy - e.y, s.hx - e.x);
              const spd = Math.max(360, Math.hypot(s.hvx, s.hvy) * 0.85);
              s.hvx = Math.cos(ang) * spd;
              s.hvy = Math.sin(ang) * spd;
            } else {
              e.y -= 24;
            }
            s.vfx.triggerShake(7);
            s.vfx.triggerHitstop(0.025);
            s.vfx.addEffect({ kind: 'ring', x: e.x, y: e.y, color: activeChar.colors.accent, radius: 48, life: 0.24 });
            s.vfx.spawnParticles(e.x, e.y, 12, activeChar.colors.accent, 160, 4, 'star');
            s.vfx.addPopup(
              e.x,
              e.y - 12,
              s.combo > 1 ? `${dashDmg} x${s.combo}!` : `${dashDmg}`,
              activeChar.colors.accent,
              s.combo > 2 ? 1.25 : 1.05,
            );
            audioEngine.playCharacterSound(activeChar.id, 'tap');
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

          if (e.isBoss) {
            // Venom Alfa prowls horizontally & launches symbiote tentacle slams + spawns minions!
            e.x += (e.dirX || 1) * 74 * diff.speedMult * dt;
            if (e.x < 56) {
              e.x = 56;
              e.dirX = 1;
            } else if (e.x > s.width - 56) {
              e.x = s.width - 56;
              e.dirX = -1;
            }
            e.attackCd = (e.attackCd ?? 2.6) - dt;
            if (e.attackCd <= 0) {
              e.attackCd = Math.max(1.8, 3.0 / diff.spawnMult);
              const bossDmg = passiveHurt(passive, Math.round(10 * diff.dmgMult));
              s.hp = Math.max(0, s.hp - bossDmg);
              s.vfx.addEffect({ kind: 'tentacles', x: s.hx, y: s.hy, color: '#090d16', color2: '#ef4444', life: 0.36 });
              s.vfx.triggerShake(8);
              s.vfx.addPopup(s.hx, s.hy - 18, bossDmg ? `-${bossDmg}` : 'DESVIOU!', '#ef4444', 1.1);
              audioEngine.playCharacterSound(bossDef.charId, 'tap');
              if (s.enemies.length < 6) {
                spawnCommon(s, e.y + 34);
              }
              if (s.hp <= 0 && !s.ended) {
                s.ended = true;
                const coins = Math.max(18, Math.round((20 + Math.floor(s.score / 25)) * diff.rewardMult));
                audioEngine.playGameOver();
                setRunEnd({ status: 'gameover', score: s.score, coins, wave: s.wave });
                if (!finishCalledRef.current) {
                  finishCalledRef.current = true;
                  onFinishRun('slingshot', s.score, coins, false);
                }
              }
            }
          } else {
            e.y += e.speed * dt;
            if (e.y >= s.height - 28) {
              const dmg = passiveHurt(passive, Math.round(14 * diff.dmgMult));
              s.hp = Math.max(0, s.hp - dmg);
              s.vfx.triggerShake(9);
              s.vfx.triggerFlash('#ef4444', 0.35);
              audioEngine.playHit();
              s.enemies.splice(i, 1);
              if (s.hp <= 0 && !s.ended) {
                s.ended = true;
                const coins = Math.max(18, Math.round((20 + Math.floor(s.score / 25)) * diff.rewardMult));
                audioEngine.playGameOver();
                setRunEnd({ status: 'gameover', score: s.score, coins, wave: s.wave });
                if (!finishCalledRef.current) {
                  finishCalledRef.current = true;
                  onFinishRun('slingshot', s.score, coins, false);
                }
              }
            }
          }
        }
      }

      // Render Arena
      ctx.save();
      s.vfx.applyShake(ctx);
      ctx.fillStyle = '#120f24';
      ctx.fillRect(0, 0, s.width, s.height);

      ctx.strokeStyle = '#6d28d9';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, s.width - 8, s.height - 8);

      ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
      ctx.fillRect(4, s.height - 28, s.width - 8, 24);

      for (let i = 0; i < s.trail.length; i++) {
        const pt = s.trail[i];
        ctx.fillStyle = activeChar.colors.accent;
        ctx.globalAlpha = ((i + 1) / s.trail.length) * 0.4;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 10 + i * 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (s.pulling) {
        const dx = s.pullStartX - s.pullCurrX;
        const dy = s.pullStartY - s.pullCurrY;
        const mag = Math.min(130, Math.hypot(dx, dy));
        const ang = Math.atan2(dy, dx);

        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(s.hx, s.hy);
        ctx.lineTo(s.hx - Math.cos(ang) * mag * 0.65, s.hy - Math.sin(ang) * mag * 0.65);
        ctx.stroke();

        ctx.strokeStyle = activeChar.colors.accent;
        ctx.lineWidth = 4;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(s.hx, s.hy);
        ctx.lineTo(s.hx + Math.cos(ang) * mag * 2.1, s.hy + Math.sin(ang) * mag * 2.1);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      for (const e of s.enemies) {
        const size = e.isBoss ? 78 : 36;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        if (e.isBoss && e.bossCharId) {
          ctx.strokeStyle = bossDef.accent;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(e.x, e.y, size * 0.54, 0, Math.PI * 2);
          ctx.stroke();
          drawCharacterSprite(ctx, e.bossCharId, e.x, e.y, size);
        } else {
          ctx.drawImage(getEnemySprite(e.kind), Math.round(e.x - size / 2), Math.round(e.y - size / 2), size, size);
        }
        if (e.hitFlash > 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.fillRect(e.x - size / 2, e.y - size / 2, size, size);
        }
        if (!e.isBoss) {
          const bw = 28;
          ctx.fillStyle = '#090d16';
          ctx.fillRect(e.x - bw / 2 - 1, e.y - size / 2 - 7, bw + 2, 5);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(e.x - bw / 2, e.y - size / 2 - 6, bw * Math.max(0, e.hp / e.maxHp), 3);
        }
        ctx.restore();
      }

      ctx.strokeStyle = activeChar.colors.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.hx, s.hy, 25, 0, Math.PI * 2);
      ctx.stroke();
      drawCharacterSprite(ctx, activeChar.id, s.hx, s.hy, 46);

      s.vfx.renderForeground(ctx, s.width, s.height);
      ctx.restore();

      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        const boss = s.enemies.find((en) => en.isBoss);
        setHud({
          hp: s.hp,
          wave: s.wave,
          score: s.score,
          combo: s.combo,
          ult: Math.floor(s.ult),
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
  }, [activeChar, activeLevel, stats.dmg, diff, bossDef, onFinishRun, runKey]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s || s.ended) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    s.pulling = true;
    s.pullStartX = x;
    s.pullStartY = y;
    s.pullCurrX = x;
    s.pullCurrY = y;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s || !s.pulling) return;
    const rect = e.currentTarget.getBoundingClientRect();
    s.pullCurrX = e.clientX - rect.left;
    s.pullCurrY = e.clientY - rect.top;
  };

  const handlePointerUp = () => {
    const s = stateRef.current;
    if (!s || !s.pulling || s.ended) return;
    s.pulling = false;
    const dx = s.pullStartX - s.pullCurrX;
    const dy = s.pullStartY - s.pullCurrY;
    const mag = Math.hypot(dx, dy);
    if (mag < 12) return;
    const power = Math.min(130, mag) * 9.4 * stats.speed;
    const ang = Math.atan2(dy, dx);
    s.hvx = Math.cos(ang) * power;
    s.hvy = Math.sin(ang) * power;
    s.combo = 0;
    s.vfx.spawnParticles(s.hx, s.hy, 10, activeChar.colors.accent, 140, 4);
    audioEngine.playCharacterSound(activeChar.id, 'spawn');
  };

  return (
    <div className="relative flex h-full w-full flex-col bg-[#120f24]">
      <header className="z-10 flex items-center justify-between gap-2 border-b-3 border-[#090d16] bg-[#131b31] px-3 py-2">
        <button
          type="button"
          onClick={onExit}
          className="arcade-btn flex h-10 w-10 items-center justify-center rounded-lg bg-slate-700 text-white"
          aria-label="Voltar ao Hub"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="flex flex-1 items-center justify-around gap-1.5 text-xs font-bold">
          <div className="flex items-center gap-1 text-rose-400 tabular-nums">
            <Heart className="h-4 w-4 fill-rose-500" />
            <span>{hud.hp}</span>
          </div>
          <div className="text-[11px]" style={{ color: diff.color }}>
            {diff.label}
          </div>
          <div className="font-pixel text-[9px] text-purple-300 tabular-nums">
            {hud.wave === TOTAL_WAVES ? 'CHEFE!' : `${hud.wave}/${TOTAL_WAVES}`}
          </div>
          <div className="font-pixel text-[9px] text-amber-300 tabular-nums">{hud.score}</div>
        </div>
      </header>

      <div className="relative flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="block h-full w-full cursor-grab active:cursor-grabbing"
        />

        {hud.bossMaxHp > 0 ? (
          <BossBanner
            boss={bossDef}
            hp={hud.bossHp}
            maxHp={hud.bossMaxHp}
            warningActive={hud.bossWarning}
          />
        ) : (
          <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-md border-2 border-[#090d16] bg-slate-950/75 px-2.5 py-1 text-[10px] font-semibold text-slate-200 whitespace-nowrap">
            Puxe para trás e solte para lançar {activeChar.name}!
          </div>
        )}
      </div>

      <div className="z-10 border-t-3 border-[#090d16] bg-[#131b31] px-3 py-2.5">
        <button
          type="button"
          disabled={hud.ult < 100}
          onClick={triggerUltimate}
          className={`arcade-btn relative flex min-h-[48px] w-full items-center justify-center gap-2 overflow-hidden rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap ${
            hud.ult >= 100
              ? 'bg-amber-400 text-slate-950 animate-pulse'
              : 'bg-slate-800 text-slate-300'
          }`}
        >
          <div
            className="absolute inset-y-0 left-0 bg-purple-500/35 transition-all duration-100"
            style={{ width: `${hud.ult}%` }}
          />
          <Zap className="relative z-10 h-4 w-4" />
          <span className="font-pixel relative z-10 text-[10px]">
            {hud.ult >= 100 ? `ULT: ${activeChar.ultTitle.toUpperCase()}!` : `ULTIMATE ${hud.ult}%`}
          </span>
        </button>
      </div>

      {runEnd && (
        <ModeOverlay
          status={runEnd.status}
          title={`Brawler Estilingue (${diff.label})`}
          score={runEnd.score}
          coinsEarned={runEnd.coins}
          detailLine={
            runEnd.status === 'victory'
              ? `Derrotou ${bossDef.name} com ${activeChar.name}!`
              : `Chegou à Onda ${runEnd.wave} com ${activeChar.name}`
          }
          onReplay={() => setRunKey((k) => k + 1)}
          onExit={onExit}
        />
      )}
    </div>
  );
};
