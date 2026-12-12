import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Crosshair, Zap } from 'lucide-react';
import { CharacterDef, getScaledStats, MODE_BOSSES } from '../data/characters';
import { CombatTarget, executeCharacterTap } from '../engine/abilities';
import { useRunDifficulty } from '../engine/runDifficulty';
import { audioEngine } from '../engine/audio';
import { drawCharacterSprite, getCharacterSpriteDataUrl, getEnemySprite } from '../engine/sprites';
import { VFXManager } from '../engine/vfx';
import { BossBanner } from './BossBanner';
import { ModeOverlay } from './ModeOverlay';
import { ModeProps } from './types';

interface PushUnit extends CombatTarget {
  team: 'ally' | 'enemy';
  charId?: string;
  enemyKind?: 'drone' | 'parademon' | 'bot' | 'boss';
  bossCharId?: string;
  dmg: number;
  speed: number;
  attackCd: number;
  hitFlash: number;
  color: string;
}

export const BattlePushMode: React.FC<ModeProps> = ({
  activeChar,
  activeLevel,
  unlockedChars,
  levels,
  difficulty,
  onExit,
  onFinishRun,
}) => {
  const diff = useRunDifficulty(difficulty);
  const bossDef = MODE_BOSSES.battle_push;

  const squad = React.useMemo(() => {
    const others = unlockedChars.filter((c) => c.id !== activeChar.id);
    return [activeChar, ...others].slice(0, 5);
  }, [activeChar, unlockedChars]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hud, setHud] = useState({
    heroHp: 600,
    heroMax: 600,
    villainHp: Math.round(650 * diff.hpMult),
    villainMax: Math.round(650 * diff.hpMult),
    energy: 95,
    orbitalCd: 0,
    bossHp: 0,
    bossMaxHp: 0,
    bossWarning: false,
  });
  const [runEnd, setRunEnd] = useState<{
    status: 'victory' | 'gameover';
    score: number;
    coins: number;
  } | null>(null);
  const [runKey, setRunKey] = useState(0);

  const finishCalledRef = useRef(false);

  const stateRef = useRef<{
    units: PushUnit[];
    vfx: VFXManager;
    nextId: number;
    heroHp: number;
    heroMax: number;
    villainHp: number;
    villainMax: number;
    bossSpawned: boolean;
    bossWarningTimer: number;
    energy: number;
    orbitalCd: number;
    maxOrbitalCd: number;
    enemySpawnTimer: number;
    score: number;
    ended: boolean;
    aiming: boolean;
    aimX: number;
    aimY: number;
    width: number;
    height: number;
  } | null>(null);

  const summonTroop = (char: CharacterDef) => {
    const s = stateRef.current;
    if (!s || s.ended || s.energy < char.cost) return;
    s.energy -= char.cost;
    const st = getScaledStats(char, levels[char.id] || 1);
    const laneX = s.width / 2 + (Math.random() - 0.5) * 84;
    s.units.push({
      id: s.nextId++,
      team: 'ally',
      charId: char.id,
      x: laneX,
      y: s.height - 62,
      hp: st.hp,
      maxHp: st.hp,
      radius: 18,
      dmg: st.dmg,
      speed: 44 * st.speed,
      attackCd: 0,
      hitFlash: 0,
      stunTimer: 0,
      slowTimer: 0,
      freezeTimer: 0,
      color: char.colors.accent,
    });
    s.vfx.spawnParticles(laneX, s.height - 62, 10, char.colors.accent, 110, 4);
    audioEngine.playCharacterSound(char.id, 'spawn');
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
    const initH = canvas.parentElement?.clientHeight || 520;
    const villainMax = Math.round(620 * diff.hpMult);

    stateRef.current = {
      units: [],
      vfx: new VFXManager(),
      nextId: 1,
      heroHp: 600,
      heroMax: 600,
      villainHp: villainMax,
      villainMax,
      bossSpawned: false,
      bossWarningTimer: 0,
      energy: 100,
      orbitalCd: 0,
      maxOrbitalCd: 4.8,
      enemySpawnTimer: 1.0,
      score: 0,
      ended: false,
      aiming: false,
      aimX: initW / 2,
      aimY: initH / 2,
      width: initW,
      height: initH,
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const spawnLexBoss = (s: NonNullable<typeof stateRef.current>) => {
      s.bossSpawned = true;
      s.bossWarningTimer = 2.2;
      const bossHp = Math.round((460 + activeLevel * 50) * diff.hpMult);
      s.vfx.triggerShake(12);
      s.vfx.triggerFlash(bossDef.accent, 0.45);
      audioEngine.playCharacterSound(bossDef.charId, 'ult');
      s.units.push({
        id: s.nextId++,
        team: 'enemy',
        enemyKind: 'boss',
        bossCharId: bossDef.charId,
        x: s.width / 2,
        y: 82,
        hp: bossHp,
        maxHp: bossHp,
        radius: 30,
        isBoss: true,
        dmg: Math.round(38 * diff.dmgMult),
        speed: 24 * diff.speedMult,
        attackCd: 0.4,
        hitFlash: 0,
        stunTimer: 0,
        slowTimer: 0,
        freezeTimer: 0,
        color: bossDef.accent,
      });
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const s = stateRef.current;
      if (!s) return;

      const frozen = s.vfx.update(dt);

      if (!s.ended && !frozen) {
        s.energy = Math.min(200, s.energy + dt * 16);
        if (s.orbitalCd > 0) s.orbitalCd = Math.max(0, s.orbitalCd - dt);
        if (s.bossWarningTimer > 0) s.bossWarningTimer = Math.max(0, s.bossWarningTimer - dt);

        // Trigger Final Boss LEX LUTHOR when Villain Lair drops to <= 55% HP!
        if (!s.bossSpawned && s.villainHp <= s.villainMax * 0.55) {
          spawnLexBoss(s);
        }

        // Enemy lair spawns villains
        s.enemySpawnTimer -= dt;
        if (s.enemySpawnTimer <= 0) {
          const kinds: Array<'drone' | 'parademon' | 'bot'> = ['drone', 'parademon', 'bot'];
          const laneX = s.width / 2 + (Math.random() - 0.5) * 88;
          const hp = Math.round(78 * diff.hpMult);
          s.units.push({
            id: s.nextId++,
            team: 'enemy',
            enemyKind: kinds[Math.floor(Math.random() * kinds.length)],
            x: laneX,
            y: 66,
            hp,
            maxHp: hp,
            radius: 17,
            isBoss: false,
            dmg: Math.round(14 * diff.dmgMult),
            speed: 45 * diff.speedMult,
            attackCd: 0,
            hitFlash: 0,
            stunTimer: 0,
            slowTimer: 0,
            freezeTimer: 0,
            color: '#ef4444',
          });
          s.enemySpawnTimer = Math.max(1.2, (2.1 + Math.random() * 0.9) / diff.spawnMult);
        }

        const villainTowerY = 58;
        const heroTowerY = s.height - 58;

        for (let i = s.units.length - 1; i >= 0; i--) {
          const u = s.units[i];
          if (u.hitFlash > 0) u.hitFlash -= dt;
          if (u.attackCd > 0) u.attackCd -= dt;
          if (u.hp <= 0) {
            if (u.team === 'enemy') {
              s.score += u.isBoss ? 480 : 35;
              s.energy = Math.min(200, s.energy + (u.isBoss ? 70 : 12));
            }
            s.vfx.spawnParticles(u.x, u.y, u.isBoss ? 34 : 10, u.color, 150, u.isBoss ? 5 : 4);
            if (u.isBoss) {
              s.vfx.triggerShake(15);
              s.vfx.triggerFlash('#ffffff', 0.6);
            }
            s.units.splice(i, 1);
            continue;
          }
          if (u.stunTimer > 0) {
            u.stunTimer -= dt;
            continue;
          }
          if (u.freezeTimer > 0) {
            u.freezeTimer -= dt;
            continue;
          }

          let target: PushUnit | null = null;
          let minDist = u.isBoss ? 62 : 48;
          for (const other of s.units) {
            if (other.team === u.team || other.hp <= 0) continue;
            const d = Math.hypot(other.x - u.x, other.y - u.y);
            if (d < minDist) {
              minDist = d;
              target = other;
            }
          }

          if (target) {
            if (u.attackCd <= 0) {
              target.hp -= u.dmg;
              target.hitFlash = 0.12;
              u.attackCd = 0.72;
              if (u.isBoss) {
                // Lex Luthor kryptonite splash hits nearby allies!
                s.vfx.addEffect({ kind: 'ring', x: target.x, y: target.y, color: bossDef.accent, radius: 52, life: 0.25 });
              }
              s.vfx.spawnParticles(target.x, target.y, 5, u.color, 100, 3);
              s.vfx.addPopup(target.x, target.y - 10, `${u.dmg}`, u.color, 0.85);
            }
          } else if (u.team === 'ally' && u.y <= villainTowerY + 26) {
            if (u.attackCd <= 0) {
              s.villainHp = Math.max(0, s.villainHp - u.dmg);
              s.score += u.dmg;
              u.attackCd = 0.75;
              s.vfx.triggerShake(4);
              s.vfx.addPopup(s.width / 2, villainTowerY, `-${u.dmg}`, '#facc15', 1);
              // Ensure boss spawns if lair is destroyed rapidly
              if (!s.bossSpawned && s.villainHp <= s.villainMax * 0.55) {
                spawnLexBoss(s);
              }
            }
          } else if (u.team === 'enemy' && u.y >= heroTowerY - 26) {
            if (u.attackCd <= 0) {
              s.heroHp = Math.max(0, s.heroHp - u.dmg);
              u.attackCd = 0.8;
              s.vfx.triggerShake(5);
              s.vfx.addPopup(s.width / 2, heroTowerY, `-${u.dmg}`, '#f87171', 1);
              audioEngine.playHit();
              if (s.heroHp <= 0 && !s.ended) {
                s.ended = true;
                const coins = Math.max(18, Math.round((20 + Math.floor(s.score / 30)) * diff.rewardMult));
                audioEngine.playGameOver();
                setRunEnd({ status: 'gameover', score: s.score, coins });
                if (!finishCalledRef.current) {
                  finishCalledRef.current = true;
                  onFinishRun('battle_push', s.score, coins, false);
                }
              }
            }
          } else {
            const dir = u.team === 'ally' ? -1 : 1;
            const slowMult = u.slowTimer > 0 ? 0.5 : 1;
            if (u.slowTimer > 0) u.slowTimer -= dt;
            u.y += dir * u.speed * slowMult * dt;
          }
        }

        // Victory requires Villain Lair destroyed AND Boss Lex Luthor defeated!
        const bossAlive = s.units.some((u) => u.isBoss && u.hp > 0);
        if (s.villainHp <= 0 && s.bossSpawned && !bossAlive && !s.ended) {
          s.ended = true;
          const coins = Math.round((70 + Math.floor(s.score / 25)) * diff.rewardMult);
          audioEngine.playFanfare();
          setRunEnd({ status: 'victory', score: s.score, coins });
          if (!finishCalledRef.current) {
            finishCalledRef.current = true;
            onFinishRun('battle_push', s.score, coins, true);
          }
        }
      }

      // Render Bridge Arena
      ctx.save();
      s.vfx.applyShake(ctx);
      ctx.fillStyle = '#090e1d';
      ctx.fillRect(0, 0, s.width, s.height);

      const bridgeW = Math.min(200, s.width - 48);
      const bridgeX = (s.width - bridgeW) / 2;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(bridgeX, 46, bridgeW, s.height - 92);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.strokeRect(bridgeX, 46, bridgeW, s.height - 92);

      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.setLineDash([12, 12]);
      ctx.beginPath();
      ctx.moveTo(s.width / 2, 54);
      ctx.lineTo(s.width / 2, s.height - 54);
      ctx.stroke();
      ctx.setLineDash([]);

      s.vfx.renderGroundMarks(ctx);

      // TOP: Covil dos Vilões
      ctx.fillStyle = '#4c1d95';
      ctx.fillRect(bridgeX - 10, 6, bridgeW + 20, 48);
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 3;
      ctx.strokeRect(bridgeX - 10, 6, bridgeW + 20, 48);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 9px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('COVIL DOS VILÕES', s.width / 2, 24);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(bridgeX + 6, 32, bridgeW - 12, 12);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(bridgeX + 8, 34, (bridgeW - 16) * (s.villainHp / s.villainMax), 8);

      // BOTTOM: Torre dos Heróis
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(bridgeX - 10, s.height - 54, bridgeW + 20, 48);
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 3;
      ctx.strokeRect(bridgeX - 10, s.height - 54, bridgeW + 20, 48);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText('TORRE DOS HERÓIS', s.width / 2, s.height - 34);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(bridgeX + 6, s.height - 24, bridgeW - 12, 12);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(bridgeX + 8, s.height - 22, (bridgeW - 16) * (s.heroHp / s.heroMax), 8);

      for (const u of s.units) {
        const size = u.isBoss ? 64 : 36;
        if (u.team === 'ally' && u.charId) {
          drawCharacterSprite(ctx, u.charId, u.x, u.y, size);
        } else if (u.isBoss && u.bossCharId) {
          ctx.strokeStyle = bossDef.accent;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(u.x, u.y, size * 0.54, 0, Math.PI * 2);
          ctx.stroke();
          drawCharacterSprite(ctx, u.bossCharId, u.x, u.y, size);
        } else if (u.enemyKind) {
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(getEnemySprite(u.enemyKind), Math.round(u.x - size / 2), Math.round(u.y - size / 2), size, size);
          ctx.restore();
        }
        if (!u.isBoss) {
          const bw = 28;
          ctx.fillStyle = '#090d16';
          ctx.fillRect(u.x - bw / 2 - 1, u.y - size / 2 - 7, bw + 2, 5);
          ctx.fillStyle = u.team === 'ally' ? '#22c55e' : '#ef4444';
          ctx.fillRect(u.x - bw / 2, u.y - size / 2 - 6, bw * Math.max(0, u.hp / u.maxHp), 3);
        }
      }

      if (s.aiming) {
        const ready = s.orbitalCd <= 0;
        ctx.save();
        ctx.strokeStyle = ready ? '#facc15' : '#94a3b8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(s.aimX, s.aimY, 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(s.aimX - 54, s.aimY);
        ctx.lineTo(s.aimX + 54, s.aimY);
        ctx.moveTo(s.aimX, s.aimY - 54);
        ctx.lineTo(s.aimX, s.aimY + 54);
        ctx.stroke();
        ctx.fillStyle = ready ? 'rgba(250, 204, 21, 0.2)' : 'rgba(148, 163, 184, 0.15)';
        ctx.beginPath();
        ctx.arc(s.aimX, s.aimY, 44, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      s.vfx.renderForeground(ctx, s.width, s.height);
      ctx.restore();

      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        const boss = s.units.find((u) => u.isBoss);
        setHud({
          heroHp: Math.ceil(s.heroHp),
          heroMax: s.heroMax,
          villainHp: Math.ceil(s.villainHp),
          villainMax: s.villainMax,
          energy: Math.floor(s.energy),
          orbitalCd: Number(s.orbitalCd.toFixed(1)),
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
  }, [activeChar, activeLevel, levels, diff, bossDef, onFinishRun, runKey]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s || s.ended) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    s.aiming = true;
    s.aimX = e.clientX - rect.left;
    s.aimY = e.clientY - rect.top;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s || !s.aiming) return;
    const rect = e.currentTarget.getBoundingClientRect();
    s.aimX = e.clientX - rect.left;
    s.aimY = e.clientY - rect.top;
  };

  const handlePointerUp = () => {
    const s = stateRef.current;
    if (!s || !s.aiming || s.ended) return;
    s.aiming = false;
    if (s.orbitalCd > 0) return;

    s.orbitalCd = s.maxOrbitalCd;
    const st = getScaledStats(activeChar, levels[activeChar.id] || 1);
    const enemyTargets = s.units.filter((u) => u.team === 'enemy' && u.hp > 0);
    s.vfx.addEffect({
      kind: 'beam',
      x: s.aimX,
      y: 0,
      x2: s.aimX,
      y2: s.aimY,
      color: activeChar.colors.accent,
      color2: '#ffffff',
      radius: 36,
      life: 0.42,
    });
    executeCharacterTap(
      {
        char: activeChar,
        dmg: Math.round(st.dmg * 2.2),
        width: s.width,
        height: s.height,
        originX: s.aimX,
        originY: 0,
        tapCount: 3,
        targets: enemyTargets,
        vfx: s.vfx,
        onDamage: (target, amount, color) => {
          const u = target as PushUnit;
          u.hp -= amount;
          u.hitFlash = 0.16;
          s.vfx.addPopup(u.x, u.y - 12, `${amount}`, color || '#facc15', 1.2);
        },
      },
      s.aimX,
      s.aimY,
    );
    if (s.aimY < 80) {
      const towerDmg = Math.round(st.dmg * 1.4);
      s.villainHp = Math.max(0, s.villainHp - towerDmg);
      s.vfx.addPopup(s.aimX, 42, `-${towerDmg}`, '#facc15', 1.2);
    }
    s.vfx.triggerShake(11);
  };

  return (
    <div className="relative flex h-full w-full flex-col bg-[#090e1d]">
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
          <div className="flex items-center gap-1 text-amber-300 tabular-nums">
            <Zap className="h-4 w-4" />
            <span>{hud.energy}</span>
          </div>
          <div className="text-[11px]" style={{ color: diff.color }}>
            {diff.label}
          </div>
          <div className="flex items-center gap-1 text-cyan-300 tabular-nums">
            <Crosshair className="h-4 w-4" />
            <span>{hud.orbitalCd > 0 ? `${hud.orbitalCd}s` : 'Orbital OK'}</span>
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
          className="block h-full w-full cursor-crosshair"
        />
        {hud.bossMaxHp > 0 && (
          <BossBanner
            boss={bossDef}
            hp={hud.bossHp}
            maxHp={hud.bossMaxHp}
            warningActive={hud.bossWarning}
          />
        )}
      </div>

      <div className="z-10 border-t-3 border-[#090d16] bg-[#131b31] px-2 py-2">
        <div className="mb-1 text-center text-[10px] font-semibold text-slate-400">
          Toque para invocar tropas · Arraste na pista para Ataque Orbital
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {squad.map((char) => {
            const ready = hud.energy >= char.cost;
            return (
              <button
                key={char.id}
                type="button"
                disabled={!ready}
                onClick={() => summonTroop(char)}
                className={`arcade-btn flex flex-col items-center justify-center rounded-lg p-1.5 ${
                  ready ? 'bg-[#1e293b] text-white' : 'bg-slate-900/70 opacity-45'
                }`}
              >
                <img
                  src={getCharacterSpriteDataUrl(char.id)}
                  alt={char.name}
                  className="pixel-render h-9 w-9 object-contain"
                />
                <span className="mt-0.5 text-[10px] font-bold text-amber-300 tabular-nums">
                  {char.cost}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {runEnd && (
        <ModeOverlay
          status={runEnd.status}
          title={`Batalha de Empurrão (${diff.label})`}
          score={runEnd.score}
          coinsEarned={runEnd.coins}
          detailLine={
            runEnd.status === 'victory'
              ? `Derrotou ${bossDef.name} e destruiu o Covil!`
              : 'A Torre dos Heróis caiu!'
          }
          onReplay={() => setRunKey((k) => k + 1)}
          onExit={onExit}
        />
      )}
    </div>
  );
};
