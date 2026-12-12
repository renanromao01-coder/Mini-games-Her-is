import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Shield, Zap } from 'lucide-react';
import { CharacterDef, getScaledStats, MODE_BOSSES } from '../data/characters';
import { CombatTarget, executeCharacterTap } from '../engine/abilities';
import { useRunDifficulty } from '../engine/runDifficulty';
import { audioEngine } from '../engine/audio';
import { drawCharacterSprite, getCharacterSpriteDataUrl, getEnemySprite } from '../engine/sprites';
import { VFXManager } from '../engine/vfx';
import { BossBanner } from './BossBanner';
import { ModeOverlay } from './ModeOverlay';
import { ModeProps } from './types';

interface TowerUnit {
  col: number;
  row: number;
  char: CharacterDef;
  dmg: number;
  fireCd: number;
  specialCd: number;
  maxSpecialCd: number;
  tapCount: number;
}

interface TDEnemy extends CombatTarget {
  col: number;
  speed: number;
  kind: 'drone' | 'parademon' | 'bot' | 'boss';
  bossCharId?: string;
  hitFlash: number;
  abilityCd?: number;
}

interface TDProjectile {
  x: number;
  y: number;
  vy: number;
  dmg: number;
  color: string;
  col: number;
}

const COLS = 5;
const ROWS = 5;
const TOTAL_WAVES = 4; // Wave 4 is Final Boss: DOUTOR DESTINO!

export const TowerDefenseMode: React.FC<ModeProps> = ({
  activeChar,
  activeLevel,
  unlockedChars,
  levels,
  difficulty,
  onExit,
  onFinishRun,
}) => {
  const diff = useRunDifficulty(difficulty);
  const bossDef = MODE_BOSSES.tower_defense;

  const deckChars = React.useMemo(() => {
    const others = unlockedChars.filter((c) => c.id !== activeChar.id);
    return [activeChar, ...others].slice(0, 5);
  }, [activeChar, unlockedChars]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hud, setHud] = useState({
    hp: 100,
    energy: 95,
    wave: 1,
    score: 0,
    bossHp: 0,
    bossMaxHp: 0,
    bossWarning: false,
  });
  const [draggingChar, setDraggingChar] = useState<CharacterDef | null>(null);
  const [dragScreenPos, setDragScreenPos] = useState<{ x: number; y: number } | null>(null);
  const [runEnd, setRunEnd] = useState<{
    status: 'victory' | 'gameover';
    score: number;
    coins: number;
    wave: number;
  } | null>(null);
  const [runKey, setRunKey] = useState(0);

  const finishCalledRef = useRef(false);
  const hoverCellRef = useRef<{ col: number; row: number } | null>(null);

  const stateRef = useRef<{
    towers: TowerUnit[];
    enemies: TDEnemy[];
    projectiles: TDProjectile[];
    vfx: VFXManager;
    nextId: number;
    hp: number;
    energy: number;
    wave: number;
    score: number;
    spawnTimer: number;
    waveSpawned: number;
    waveTarget: number;
    bossWarningTimer: number;
    ended: boolean;
    width: number;
    height: number;
    gridX: number;
    gridY: number;
    cellW: number;
    cellH: number;
  } | null>(null);

  useEffect(() => {
    finishCalledRef.current = false;
    setRunEnd(null);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const computeGrid = (w: number, h: number) => {
      const padX = 14;
      const topZone = 64;
      const bottomPad = 14;
      const gridW = w - padX * 2;
      const gridH = Math.max(200, h - topZone - bottomPad);
      return {
        gridX: padX,
        gridY: topZone,
        cellW: gridW / COLS,
        cellH: gridH / ROWS,
      };
    };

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
        Object.assign(stateRef.current, computeGrid(w, h));
      }
    };

    const initW = canvas.parentElement?.clientWidth || 360;
    const initH = canvas.parentElement?.clientHeight || 520;
    const g = computeGrid(initW, initH);

    const starterStats = getScaledStats(activeChar, levels[activeChar.id] || 1);
    stateRef.current = {
      towers: [
        {
          col: 2,
          row: 4,
          char: activeChar,
          dmg: starterStats.dmg,
          fireCd: 0.2,
          specialCd: 0,
          maxSpecialCd: 4.2,
          tapCount: 0,
        },
      ],
      enemies: [],
      projectiles: [],
      vfx: new VFXManager(),
      nextId: 1,
      hp: 100,
      energy: 105,
      wave: 1,
      score: 0,
      spawnTimer: 0.7,
      waveSpawned: 0,
      waveTarget: Math.round(7 * diff.spawnMult),
      bossWarningTimer: 0,
      ended: false,
      width: initW,
      height: initH,
      ...g,
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const spawnLaneEnemy = (s: NonNullable<typeof stateRef.current>, col: number) => {
      const kinds: Array<TDEnemy['kind']> = ['drone', 'parademon', 'bot'];
      const hp = Math.round((46 + s.wave * 18) * diff.hpMult);
      s.enemies.push({
        id: s.nextId++,
        col,
        x: s.gridX + col * s.cellW + s.cellW / 2,
        y: 22,
        hp,
        maxHp: hp,
        radius: 16,
        isBoss: false,
        kind: kinds[Math.floor(Math.random() * kinds.length)],
        speed: (28 + Math.random() * 14 + s.wave * 2.5) * diff.speedMult,
        stunTimer: 0,
        slowTimer: 0,
        freezeTimer: 0,
        hitFlash: 0,
      });
    };

    const spawnFinalBoss = (s: NonNullable<typeof stateRef.current>) => {
      const bossHp = Math.round((620 + activeLevel * 60) * diff.hpMult);
      const col = 2;
      s.bossWarningTimer = 2.2;
      s.vfx.triggerShake(12);
      s.vfx.triggerFlash(bossDef.accent, 0.45);
      audioEngine.playCharacterSound(bossDef.charId, 'ult');
      s.enemies.push({
        id: s.nextId++,
        col,
        x: s.gridX + col * s.cellW + s.cellW / 2,
        y: 34,
        hp: bossHp,
        maxHp: bossHp,
        radius: 30,
        isBoss: true,
        kind: 'boss',
        bossCharId: bossDef.charId,
        speed: 14 * diff.speedMult,
        stunTimer: 0,
        slowTimer: 0,
        freezeTimer: 0,
        hitFlash: 0,
        abilityCd: 3.2,
      });
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const s = stateRef.current;
      if (!s) return;

      const frozen = s.vfx.update(dt);

      if (!s.ended && !frozen) {
        s.energy = Math.min(200, s.energy + dt * 12);
        if (s.bossWarningTimer > 0) s.bossWarningTimer = Math.max(0, s.bossWarningTimer - dt);

        if (s.wave < TOTAL_WAVES) {
          if (s.waveSpawned < s.waveTarget) {
            s.spawnTimer -= dt;
            if (s.spawnTimer <= 0) {
              spawnLaneEnemy(s, Math.floor(Math.random() * COLS));
              s.waveSpawned++;
              s.spawnTimer = Math.max(0.5, (1.55 - s.wave * 0.14) / diff.spawnMult);
            }
          } else if (s.enemies.length === 0) {
            s.wave++;
            s.waveSpawned = 0;
            s.energy = Math.min(200, s.energy + 45);
            if (s.wave === TOTAL_WAVES) {
              spawnFinalBoss(s);
              s.waveSpawned = 1;
              s.waveTarget = 1;
            } else {
              s.waveTarget = Math.round((7 + s.wave * 3) * diff.spawnMult);
              s.spawnTimer = 1.1;
              s.vfx.addPopup(s.width / 2, s.height * 0.3, `ONDA ${s.wave}!`, '#38bdf8', 1.3);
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
              onFinishRun('tower_defense', s.score, coins, true);
            }
          }
        }

        // Towers auto-fire
        for (const t of s.towers) {
          if (t.specialCd > 0) t.specialCd = Math.max(0, t.specialCd - dt);
          t.fireCd -= dt;
          const hasTarget = s.enemies.some(
            (e) => e.hp > 0 && (e.col === t.col || (e.isBoss && Math.abs(e.col - t.col) <= 1)),
          );
          if (t.fireCd <= 0 && hasTarget) {
            const tx = s.gridX + t.col * s.cellW + s.cellW / 2;
            const ty = s.gridY + t.row * s.cellH + s.cellH / 2;
            s.projectiles.push({
              x: tx,
              y: ty - 14,
              vy: -320,
              dmg: Math.round(t.dmg * 0.78),
              color: t.char.colors.accent,
              col: t.col,
            });
            t.fireCd = Math.max(0.32, 0.88 / t.char.speed);
          }
        }

        // Update projectiles
        for (let i = s.projectiles.length - 1; i >= 0; i--) {
          const p = s.projectiles[i];
          p.y += p.vy * dt;
          if (p.y < -16) {
            s.projectiles.splice(i, 1);
            continue;
          }
          let hit = false;
          for (const e of s.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x - p.x, e.y - p.y) < e.radius + 12) {
              e.hp -= p.dmg;
              e.hitFlash = 0.1;
              s.vfx.spawnParticles(p.x, p.y, 4, p.color, 90, 3);
              s.vfx.addPopup(e.x, e.y - 10, `${p.dmg}`, p.color, 0.85);
              hit = true;
              break;
            }
          }
          if (hit) s.projectiles.splice(i, 1);
        }

        // Update enemies & Dr. Doom boss
        const bottomEdge = s.gridY + ROWS * s.cellH;
        for (let i = s.enemies.length - 1; i >= 0; i--) {
          const e = s.enemies[i];
          if (e.hitFlash > 0) e.hitFlash -= dt;
          if (e.hp <= 0) {
            s.score += e.isBoss ? 520 : 30;
            s.energy = Math.min(200, s.energy + (e.isBoss ? 60 : 14));
            s.vfx.spawnParticles(e.x, e.y, e.isBoss ? 34 : 9, e.isBoss ? bossDef.accent : '#facc15', 160, 4);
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
          const mult = e.slowTimer > 0 ? 0.45 : 1;
          if (e.slowTimer > 0) e.slowTimer -= dt;
          e.y += e.speed * mult * dt;

          // Dr. Doom teleports lanes & summons Doombots periodically!
          if (e.isBoss) {
            e.abilityCd = (e.abilityCd ?? 3.2) - dt;
            if (e.abilityCd <= 0) {
              e.abilityCd = Math.max(2.2, 3.6 / diff.spawnMult);
              const nextCol = Math.floor(Math.random() * COLS);
              e.col = nextCol;
              e.x = s.gridX + nextCol * s.cellW + s.cellW / 2;
              s.vfx.addEffect({ kind: 'ring', x: e.x, y: e.y, color: bossDef.accent, radius: 52, life: 0.35 });
              audioEngine.playCharacterSound(bossDef.charId, 'tap');
              if (s.enemies.length < 7) {
                spawnLaneEnemy(s, (nextCol + 1) % COLS);
              }
            }
          }

          if (e.y >= bottomEdge) {
            const dmg = Math.round((e.isBoss ? 65 : 15) * diff.dmgMult);
            s.hp = Math.max(0, s.hp - dmg);
            s.vfx.triggerShake(9);
            s.vfx.triggerFlash('#ef4444', 0.35);
            audioEngine.playHit();
            if (e.isBoss) {
              // Boss resets slightly up if player survives hit
              e.y = s.gridY + s.cellH;
            } else {
              s.enemies.splice(i, 1);
            }
            if (s.hp <= 0 && !s.ended) {
              s.ended = true;
              const coins = Math.max(18, Math.round((20 + Math.floor(s.score / 25)) * diff.rewardMult));
              audioEngine.playGameOver();
              setRunEnd({ status: 'gameover', score: s.score, coins, wave: s.wave });
              if (!finishCalledRef.current) {
                finishCalledRef.current = true;
                onFinishRun('tower_defense', s.score, coins, false);
              }
            }
          }
        }
      }

      // Render 5x5 tactical board
      ctx.save();
      s.vfx.applyShake(ctx);
      ctx.fillStyle = '#0d1426';
      ctx.fillRect(0, 0, s.width, s.height);

      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(s.gridX, 8, COLS * s.cellW, 44);
      ctx.strokeStyle = '#312e81';
      ctx.lineWidth = 2;
      ctx.strokeRect(s.gridX, 8, COLS * s.cellW, 44);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 9px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PORTAL INIMIGO', s.width / 2, 34);

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const cx = s.gridX + c * s.cellW;
          const cy = s.gridY + r * s.cellH;
          const isHover = hoverCellRef.current?.col === c && hoverCellRef.current?.row === r;
          const occupied = s.towers.some((t) => t.col === c && t.row === r);
          ctx.fillStyle = isHover
            ? occupied
              ? 'rgba(239,68,68,0.38)'
              : 'rgba(56,189,248,0.38)'
            : (r + c) % 2 === 0
              ? '#15203a'
              : '#192644';
          ctx.fillRect(cx + 2, cy + 2, s.cellW - 4, s.cellH - 4);
          ctx.strokeStyle = isHover ? '#38bdf8' : '#090d16';
          ctx.lineWidth = isHover ? 3 : 2;
          ctx.strokeRect(cx + 2, cy + 2, s.cellW - 4, s.cellH - 4);
        }
      }

      s.vfx.renderGroundMarks(ctx);

      for (const t of s.towers) {
        const cx = s.gridX + t.col * s.cellW + s.cellW / 2;
        const cy = s.gridY + t.row * s.cellH + s.cellH / 2;
        const ready = t.specialCd <= 0;
        ctx.strokeStyle = ready ? '#facc15' : '#475569';
        ctx.lineWidth = ready ? 3 : 2;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(s.cellW, s.cellH) * 0.4, 0, Math.PI * 2);
        ctx.stroke();

        drawCharacterSprite(ctx, t.char.id, cx, cy, Math.min(s.cellW, s.cellH) * 0.72);
        if (ready) {
          ctx.fillStyle = '#facc15';
          ctx.font = 'bold 8px "Press Start 2P", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('TAP!', cx, cy + Math.min(s.cellW, s.cellH) * 0.44);
        }
      }

      for (const p of s.projectiles) {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(p.x - 5, p.y - 9, 10, 18);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 3, p.y - 7, 6, 14);
      }

      for (const e of s.enemies) {
        const size = e.isBoss ? 68 : 34;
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
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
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

      s.vfx.renderForeground(ctx, s.width, s.height);
      ctx.restore();

      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        const boss = s.enemies.find((en) => en.isBoss);
        setHud({
          hp: s.hp,
          energy: Math.floor(s.energy),
          wave: s.wave,
          score: s.score,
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

  const getCellFromClient = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const s = stateRef.current;
    if (!canvas || !s) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const col = Math.floor((x - s.gridX) / s.cellW);
    const row = Math.floor((y - s.gridY) / s.cellH);
    if (col >= 0 && col < COLS && row >= 0 && row < ROWS) return { col, row };
    return null;
  };

  const handleCanvasTap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s || s.ended) return;
    const cell = getCellFromClient(e.clientX, e.clientY);
    if (!cell) return;
    const tower = s.towers.find((t) => t.col === cell.col && t.row === cell.row);
    if (!tower || tower.specialCd > 0) return;

    tower.specialCd = tower.maxSpecialCd;
    tower.tapCount++;
    const cx = s.gridX + tower.col * s.cellW + s.cellW / 2;
    const cy = s.gridY + tower.row * s.cellH + s.cellH / 2;

    const laneEnemies = s.enemies.filter((en) => en.col === tower.col && en.hp > 0);
    const target = laneEnemies[0] || s.enemies[0];
    const targetX = target ? target.x : cx;
    const targetY = target ? target.y : s.gridY + s.cellH;

    executeCharacterTap(
      {
        char: tower.char,
        dmg: Math.round(tower.dmg * 1.75),
        width: s.width,
        height: s.height,
        originX: cx,
        originY: cy,
        tapCount: tower.tapCount,
        targets: laneEnemies.length > 0 ? laneEnemies : s.enemies,
        vfx: s.vfx,
        onDamage: (t, amount, color) => {
          const en = t as TDEnemy;
          en.hp -= amount;
          en.hitFlash = 0.14;
          s.vfx.addPopup(en.x, en.y - 10, `${amount}`, color || '#facc15', 1.1);
        },
        onHealBase: (amt) => {
          s.hp = Math.min(100, s.hp + amt);
        },
      },
      targetX,
      targetY,
    );
  };

  const startDragCard = (char: CharacterDef, e: React.PointerEvent<HTMLButtonElement>) => {
    const s = stateRef.current;
    if (!s || s.ended || s.energy < char.cost) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingChar(char);
    setDragScreenPos({ x: e.clientX, y: e.clientY });
    hoverCellRef.current = getCellFromClient(e.clientX, e.clientY);
  };

  const moveDragCard = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingChar) return;
    setDragScreenPos({ x: e.clientX, y: e.clientY });
    hoverCellRef.current = getCellFromClient(e.clientX, e.clientY);
  };

  const endDragCard = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingChar) return;
    const s = stateRef.current;
    const cell = getCellFromClient(e.clientX, e.clientY);
    if (s && !s.ended && cell && s.energy >= draggingChar.cost) {
      const occupied = s.towers.some((t) => t.col === cell.col && t.row === cell.row);
      if (!occupied) {
        const st = getScaledStats(draggingChar, levels[draggingChar.id] || 1);
        s.energy -= draggingChar.cost;
        s.towers.push({
          col: cell.col,
          row: cell.row,
          char: draggingChar,
          dmg: st.dmg,
          fireCd: 0.15,
          specialCd: 0.4,
          maxSpecialCd: 4.2,
          tapCount: 0,
        });
        const cx = s.gridX + cell.col * s.cellW + s.cellW / 2;
        const cy = s.gridY + cell.row * s.cellH + s.cellH / 2;
        s.vfx.spawnParticles(cx, cy, 14, draggingChar.colors.accent, 140, 4);
        audioEngine.playCharacterSound(draggingChar.id, 'spawn');
      }
    }
    setDraggingChar(null);
    setDragScreenPos(null);
    hoverCellRef.current = null;
  };

  return (
    <div className="relative flex h-full w-full flex-col bg-[#0d1426]">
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
          <div className="flex items-center gap-1 text-emerald-400 tabular-nums">
            <Shield className="h-4 w-4" />
            <span>{hud.hp}</span>
          </div>
          <div className="flex items-center gap-1 text-amber-300 tabular-nums">
            <Zap className="h-4 w-4" />
            <span>{hud.energy}</span>
          </div>
          <div className="text-[11px] font-bold" style={{ color: diff.color }}>
            {diff.label}
          </div>
          <div className="font-pixel text-[9px] text-cyan-300 tabular-nums">
            {hud.wave === TOTAL_WAVES ? 'CHEFE!' : `${hud.wave}/${TOTAL_WAVES}`}
          </div>
        </div>
      </header>

      <div className="relative flex-1 overflow-hidden">
        <canvas ref={canvasRef} onPointerDown={handleCanvasTap} className="block h-full w-full" />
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
          Arraste heróis para a grade 5×5 · Toque neles para Especial
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {deckChars.map((char) => {
            const canAfford = hud.energy >= char.cost;
            return (
              <button
                key={char.id}
                type="button"
                onPointerDown={(e) => startDragCard(char, e)}
                onPointerMove={moveDragCard}
                onPointerUp={endDragCard}
                onPointerCancel={endDragCard}
                className={`arcade-btn flex flex-col items-center justify-center rounded-lg p-1.5 ${
                  canAfford ? 'bg-[#1e293b] text-white' : 'bg-slate-900/70 opacity-45'
                }`}
              >
                <img
                  src={getCharacterSpriteDataUrl(char.id)}
                  alt={char.name}
                  className="pixel-render h-9 w-9 object-contain"
                  draggable={false}
                />
                <span className="mt-0.5 text-[10px] font-bold text-amber-300 tabular-nums">
                  {char.cost}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {draggingChar && dragScreenPos && (
        <div
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2"
          style={{ left: dragScreenPos.x, top: dragScreenPos.y - 24 }}
        >
          <img
            src={getCharacterSpriteDataUrl(draggingChar.id)}
            alt={draggingChar.name}
            className="pixel-render h-14 w-14 drop-shadow-[0_4px_0_#000]"
          />
        </div>
      )}

      {runEnd && (
        <ModeOverlay
          status={runEnd.status}
          title={`Tower Defense (${diff.label})`}
          score={runEnd.score}
          coinsEarned={runEnd.coins}
          detailLine={
            runEnd.status === 'victory'
              ? `Derrotou ${bossDef.name} na grade 5×5!`
              : `Defendeu até a Onda ${runEnd.wave}`
          }
          onReplay={() => setRunKey((k) => k + 1)}
          onExit={onExit}
        />
      )}
    </div>
  );
};
