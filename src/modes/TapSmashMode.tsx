import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Zap, Shield } from 'lucide-react';
import { getScaledStats, MODE_BOSSES } from '../data/characters';
import {
  CombatTarget,
  executeCharacterSwipe,
  executeCharacterTap,
  executeCharacterUltimate,
} from '../engine/abilities';
import { isCinematicPaused, playUltCinematic } from '../engine/cinematic';
import { useRunDifficulty } from '../engine/runDifficulty';
import { getPassive, passiveHurt, passiveUltGain } from '../data/passives';
import { audioEngine } from '../engine/audio';
import { drawCharacterSprite, getEnemySprite } from '../engine/sprites';
import { VFXManager } from '../engine/vfx';
import { BossBanner } from './BossBanner';
import { ModeOverlay } from './ModeOverlay';
import { ModeProps } from './types';

interface SmashEnemy extends CombatTarget {
  kind: 'drone' | 'parademon' | 'bot' | 'boss';
  bossCharId?: string;
  speed: number;
  hitFlash: number;
  attackTimer?: number;
  dirX?: number;
}

const TOTAL_WAVES = 4; // Wave 4 is Final Boss: THANOS!

export const TapSmashMode: React.FC<ModeProps> = ({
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
  const bossDef = MODE_BOSSES.tap_smash;

  const [hud, setHud] = useState({
    hp: 100,
    maxHp: 100,
    wave: 1,
    score: 0,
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

  const stateRef = useRef<{
    enemies: SmashEnemy[];
    vfx: VFXManager;
    nextId: number;
    hp: number;
    maxHp: number;
    wave: number;
    score: number;
    ult: number;
    tapCount: number;
    spawnTimer: number;
    waveSpawned: number;
    waveTarget: number;
    timeFreeze: number;
    bossWarningTimer: number;
    ended: boolean;
    pointerDown: boolean;
    startX: number;
    startY: number;
    currX: number;
    currY: number;
    width: number;
    height: number;
  } | null>(null);

  const finishCalledRef = useRef(false);

  const triggerUltimate = () => {
    const s = stateRef.current;
    if (!s || s.ended || s.ult < 100) return;
    s.ult = 0;
    const defY = s.height - 64;
    playUltCinematic(activeChar, () => {
      const s = stateRef.current;
      if (!s || s.ended) return;
      executeCharacterUltimate({
        char: activeChar,
        dmg: stats.dmg,
        width: s.width,
        height: s.height,
        originX: s.width / 2,
        originY: defY,
        tapCount: s.tapCount,
        hpFrac: s.hp / s.maxHp,
        targets: s.enemies,
        vfx: s.vfx,
        onDamage: (target, amount, color, isCrit) => {
          const enemy = target as SmashEnemy;
          enemy.hp -= amount;
          enemy.hitFlash = 0.14;
          s.vfx.addPopup(enemy.x, enemy.y - 12, `${amount}`, color || '#fef08a', isCrit ? 1.25 : 1);
        },
        onHealBase: (amt) => {
          s.hp = Math.min(s.maxHp, s.hp + amt);
        },
        onTimeFreeze: (secs) => {
          s.timeFreeze = Math.max(s.timeFreeze, secs);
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
    const initH = canvas.parentElement?.clientHeight || 560;

    stateRef.current = {
      enemies: [],
      vfx: new VFXManager(),
      nextId: 1,
      hp: 100,
      maxHp: 100,
      wave: 1,
      score: 0,
      ult: Math.max(25, passive.ultStart ?? 0),
      tapCount: 0,
      spawnTimer: 0.4,
      waveSpawned: 0,
      waveTarget: Math.round(9 * diff.spawnMult),
      timeFreeze: 0,
      bossWarningTimer: 0,
      ended: false,
      pointerDown: false,
      startX: 0,
      startY: 0,
      currX: 0,
      currY: 0,
      width: initW,
      height: initH,
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const spawnCommon = (s: NonNullable<typeof stateRef.current>, yStart = -24) => {
      const kinds: Array<SmashEnemy['kind']> = ['drone', 'parademon', 'bot'];
      const baseHp = Math.round((34 + s.wave * 15) * diff.hpMult);
      const speed = (44 + Math.random() * 22 + s.wave * 4) * diff.speedMult;
      s.enemies.push({
        id: s.nextId++,
        x: 34 + Math.random() * (s.width - 68),
        y: yStart,
        hp: baseHp,
        maxHp: baseHp,
        radius: 18,
        isBoss: false,
        kind: kinds[Math.floor(Math.random() * kinds.length)],
        speed,
        stunTimer: 0,
        slowTimer: 0,
        freezeTimer: 0,
        hitFlash: 0,
      });
    };

    const spawnFinalBoss = (s: NonNullable<typeof stateRef.current>) => {
      const bossHp = Math.round((560 + activeLevel * 55) * diff.hpMult);
      s.bossWarningTimer = 2.2;
      s.vfx.triggerShake(12);
      s.vfx.triggerFlash(bossDef.accent, 0.45);
      audioEngine.playCharacterSound(bossDef.charId, 'ult');
      s.enemies.push({
        id: s.nextId++,
        x: s.width / 2,
        y: 88,
        hp: bossHp,
        maxHp: bossHp,
        radius: 38,
        isBoss: true,
        kind: 'boss',
        bossCharId: bossDef.charId,
        speed: 14 * diff.speedMult,
        stunTimer: 0,
        slowTimer: 0,
        freezeTimer: 0,
        hitFlash: 0,
        attackTimer: 2.2,
        dirX: 1,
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

      const frozenByHitstop = s.vfx.update(dt);

      if (!s.ended && !frozenByHitstop) {
        // Passiva: regeneração e especial que carrega sozinho
        if (passive.regen) s.hp = Math.min(s.maxHp, s.hp + passive.regen * dt);
        if (passive.ultPerSec) s.ult = Math.min(100, s.ult + passive.ultPerSec * dt * ultK);
        if (s.timeFreeze > 0) s.timeFreeze = Math.max(0, s.timeFreeze - dt);
        if (s.bossWarningTimer > 0) s.bossWarningTimer = Math.max(0, s.bossWarningTimer - dt);

        // Spawn logic
        if (s.wave < TOTAL_WAVES) {
          if (s.waveSpawned < s.waveTarget) {
            s.spawnTimer -= dt;
            if (s.spawnTimer <= 0) {
              spawnCommon(s);
              s.waveSpawned++;
              s.spawnTimer = Math.max(0.28, (1.12 - s.wave * 0.1) / diff.spawnMult);
            }
          } else if (s.enemies.length === 0) {
            s.wave++;
            s.waveSpawned = 0;
            if (s.wave === TOTAL_WAVES) {
              s.waveTarget = 1;
              spawnFinalBoss(s);
              s.waveSpawned = 1;
            } else {
              s.waveTarget = Math.round((9 + s.wave * 3) * diff.spawnMult);
              s.spawnTimer = 1.0;
              s.vfx.addPopup(s.width / 2, s.height * 0.35, `ONDA ${s.wave}!`, '#38bdf8', 1.3);
              audioEngine.playFanfare();
            }
          }
        } else {
          // Final Boss wave: victory once boss is defeated!
          const bossAlive = s.enemies.some((e) => e.isBoss && e.hp > 0);
          if (!bossAlive && !s.ended) {
            s.enemies = [];
            s.ended = true;
            const baseCoins = 60 + Math.floor(s.score / 22);
            const coins = Math.round(baseCoins * diff.rewardMult);
            audioEngine.playFanfare();
            setRunEnd({ status: 'victory', score: s.score, coins, wave: s.wave });
            if (!finishCalledRef.current) {
              finishCalledRef.current = true;
              onFinishRun('tap_smash', s.score, coins, true);
            }
          }
        }

        // Move enemies & Boss behavior
        const defenseY = s.height - 76;
        for (let i = s.enemies.length - 1; i >= 0; i--) {
          const e = s.enemies[i];
          if (e.hitFlash > 0) e.hitFlash -= dt;

          if (e.hp <= 0) {
            s.score += e.isBoss ? 500 : 25;
            s.ult = Math.min(100, s.ult + (e.isBoss ? 40 : 7) * ultK);
            s.vfx.spawnParticles(e.x, e.y, e.isBoss ? 36 : 10, e.isBoss ? bossDef.accent : '#facc15', 190, e.isBoss ? 6 : 4);
            if (e.isBoss) {
              s.vfx.triggerShake(16);
              s.vfx.triggerFlash('#ffffff', 0.7);
            }
            s.enemies.splice(i, 1);
            continue;
          }

          if (e.freezeTimer > 0) {
            e.freezeTimer -= dt;
            continue;
          }
          if (s.timeFreeze > 0) continue;
          if (e.stunTimer > 0) {
            e.stunTimer -= dt;
            continue;
          }

          let spd = e.speed;
          if (e.slowTimer > 0) {
            e.slowTimer -= dt;
            spd *= 0.45;
          }

          if (e.isBoss) {
            // Thanos patrols left/right, descends slowly, and launches Power Stone waves + drones!
            e.x += (e.dirX || 1) * 68 * diff.speedMult * dt;
            if (e.x < 52) {
              e.x = 52;
              e.dirX = 1;
            } else if (e.x > s.width - 52) {
              e.x = s.width - 52;
              e.dirX = -1;
            }
            e.y = Math.min(s.height * 0.46, e.y + spd * 0.55 * dt);

            e.attackTimer = (e.attackTimer ?? 2.5) - dt;
            if (e.attackTimer <= 0) {
              e.attackTimer = Math.max(1.7, 3.0 / diff.spawnMult);
              // Purple Power Stone blast toward defense line + summon 2 drones!
              const bossDmg = passiveHurt(passive, Math.round(10 * diff.dmgMult));
              s.hp = Math.max(0, s.hp - bossDmg);
              s.vfx.addEffect({
                kind: 'beam',
                x: e.x,
                y: e.y + 18,
                x2: s.width / 2,
                y2: defenseY,
                color: bossDef.accent,
                color2: '#facc15',
                radius: 22,
                life: 0.35,
              });
              s.vfx.triggerShake(8);
              s.vfx.addPopup(s.width / 2, defenseY - 14, bossDmg ? `-${bossDmg}` : 'DESVIOU!', '#c084fc', 1.15);
              audioEngine.playCharacterSound(bossDef.charId, 'tap');
              if (s.enemies.length < 7) {
                spawnCommon(s, e.y + 24);
                spawnCommon(s, e.y + 24);
              }
              if (s.hp <= 0 && !s.ended) {
                s.ended = true;
                const coins = Math.max(18, Math.round((20 + Math.floor(s.score / 28)) * diff.rewardMult));
                audioEngine.playGameOver();
                setRunEnd({ status: 'gameover', score: s.score, coins, wave: s.wave });
                if (!finishCalledRef.current) {
                  finishCalledRef.current = true;
                  onFinishRun('tap_smash', s.score, coins, false);
                }
              }
            }
          } else {
            e.y += spd * dt;
            e.x = Math.max(24, Math.min(s.width - 24, e.x));
            if (e.y >= defenseY) {
              const dmgToBase = passiveHurt(passive, Math.round(12 * diff.dmgMult));
              s.hp = Math.max(0, s.hp - dmgToBase);
              s.vfx.triggerShake(10);
              s.vfx.triggerFlash('#ef4444', 0.35);
              s.vfx.addPopup(e.x, defenseY - 10, dmgToBase ? `-${dmgToBase}` : 'DESVIOU!', '#f87171', 1.1);
              audioEngine.playHit();
              s.enemies.splice(i, 1);
              if (s.hp <= 0 && !s.ended) {
                s.ended = true;
                const coins = Math.max(18, Math.round((20 + Math.floor(s.score / 28)) * diff.rewardMult));
                audioEngine.playGameOver();
                setRunEnd({ status: 'gameover', score: s.score, coins, wave: s.wave });
                if (!finishCalledRef.current) {
                  finishCalledRef.current = true;
                  onFinishRun('tap_smash', s.score, coins, false);
                }
              }
            }
          }
        }
      }

      // Render arena
      ctx.save();
      s.vfx.applyShake(ctx);
      ctx.fillStyle = '#11182c';
      ctx.fillRect(0, 0, s.width, s.height);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 0; x < s.width; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, s.height);
        ctx.stroke();
      }
      for (let y = 0; y < s.height; y += 36) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(s.width, y);
        ctx.stroke();
      }

      s.vfx.renderGroundMarks(ctx);

      const defenseY = s.height - 76;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, defenseY, s.width, s.height - defenseY);
      ctx.fillStyle = activeChar.colors.accent;
      ctx.fillRect(0, defenseY - 3, s.width, 4);

      if (s.timeFreeze > 0) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
        ctx.fillRect(0, 0, s.width, s.height);
      }

      for (const e of s.enemies) {
        const size = e.isBoss ? 78 : 38;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + size * 0.42, size * 0.36, 7, 0, 0, Math.PI * 2);
        ctx.fill();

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
        if (!e.isBoss) {
          const bw = 30;
          ctx.fillStyle = '#090d16';
          ctx.fillRect(e.x - bw / 2 - 1, e.y - size / 2 - 8, bw + 2, 5);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(e.x - bw / 2, e.y - size / 2 - 7, bw * Math.max(0, e.hp / e.maxHp), 3);
        }
        ctx.restore();
      }

      drawCharacterSprite(ctx, activeChar.id, s.width / 2, s.height - 42, 54);

      if (s.pointerDown && Math.hypot(s.currX - s.startX, s.currY - s.startY) > 22) {
        ctx.save();
        ctx.strokeStyle = activeChar.colors.accent;
        ctx.lineWidth = 4;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(s.startX, s.startY);
        ctx.lineTo(s.currX, s.currY);
        ctx.stroke();
        ctx.restore();
      }

      s.vfx.renderForeground(ctx, s.width, s.height);
      ctx.restore();

      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        const boss = s.enemies.find((en) => en.isBoss);
        setHud({
          hp: s.hp,
          maxHp: s.maxHp,
          wave: s.wave,
          score: s.score,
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

  const getLocalPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s || s.ended) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = getLocalPos(e);
    s.pointerDown = true;
    s.startX = x;
    s.startY = y;
    s.currX = x;
    s.currY = y;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s || !s.pointerDown) return;
    const { x, y } = getLocalPos(e);
    s.currX = x;
    s.currY = y;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s || !s.pointerDown || s.ended) return;
    s.pointerDown = false;
    const { x, y } = getLocalPos(e);
    const dragDist = Math.hypot(x - s.startX, y - s.startY);
    s.tapCount++;

    const abilityCtx = {
      char: activeChar,
      dmg: stats.dmg,
      width: s.width,
      height: s.height,
      originX: s.width / 2,
      originY: s.height - 54,
      tapCount: s.tapCount,
        hpFrac: s.hp / s.maxHp,
      targets: s.enemies,
      vfx: s.vfx,
      onDamage: (target: CombatTarget, amount: number, color?: string, isCrit?: boolean) => {
        const enemy = target as SmashEnemy;
        enemy.hp -= amount;
        enemy.hitFlash = 0.12;
        s.vfx.addPopup(enemy.x, enemy.y - 10, `${amount}`, color || '#fef08a', isCrit ? 1.2 : 1);
      },
      onHealBase: (amt: number) => {
        s.hp = Math.min(s.maxHp, s.hp + amt);
      },
    };

    const hits =
      dragDist >= 38
        ? executeCharacterSwipe(abilityCtx, s.startX, s.startY, x, y)
        : executeCharacterTap(abilityCtx, x, y);

    if (hits > 0) {
      s.ult = Math.min(100, s.ult + hits * 4 * ultK);
    }
  };

  return (
    <div className="relative flex h-full w-full flex-col bg-[#0c1222]">
      <header className="z-10 flex items-center justify-between gap-2 border-b-3 border-[#090d16] bg-[#131b31] px-3 py-2">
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
            <span className="truncate text-white">
              {activeChar.name}{' '}
              <span style={{ color: diff.color }}>· {diff.label}</span>
            </span>
            <span className="font-pixel text-[9px] text-amber-300 tabular-nums">
              {hud.wave === TOTAL_WAVES ? 'CHEFE!' : `ONDA ${hud.wave}/${TOTAL_WAVES}`}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <Shield className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <div className="h-2.5 flex-1 overflow-hidden rounded-sm border-2 border-[#090d16] bg-slate-900">
              <div
                className="h-full bg-emerald-400 transition-all duration-100"
                style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }}
              />
            </div>
            <span className="text-[11px] font-bold text-slate-200 tabular-nums">{hud.hp}</span>
          </div>
        </div>

        <div className="text-right">
          <div className="text-[10px] font-semibold text-slate-400">PTS</div>
          <div className="font-pixel text-[11px] text-cyan-300 tabular-nums">{hud.score}</div>
        </div>
      </header>

      <div className="relative flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="block h-full w-full cursor-crosshair"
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
            Toque: {activeChar.tapTitle} · Deslize: {activeChar.swipeTitle}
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
            className="absolute inset-y-0 left-0 bg-amber-500/30 transition-all duration-100"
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
          title={`Arena Tap-Smash (${diff.label})`}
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
