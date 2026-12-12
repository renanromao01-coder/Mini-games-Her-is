// Modo Resgate: prédios pegando fogo e pessoas caindo das janelas.
// Toque nas pessoas antes que cheguem ao chão: o herói voa, pega e leva até a ambulância.
// Sem inimigos, mas cada pessoa que cai custa um coração (dá para perder).
// Gatinhos valem 2 resgates; a estrela enche o especial. O especial salva todo mundo da tela.
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Heart, Zap } from 'lucide-react';
import { getPassive, passiveUltGain } from '../data/passives';
import { audioEngine } from '../engine/audio';
import { playUltCinematic, isCinematicPaused } from '../engine/cinematic';
import { useRunDifficulty } from '../engine/runDifficulty';
import { drawCharacterSprite } from '../engine/sprites';
import { VFXManager } from '../engine/vfx';
import { buzz } from '../engine/haptics';
import { ModeOverlay } from './ModeOverlay';
import { ModeProps } from './types';

type Kind = 'person' | 'cat' | 'star';

interface Faller {
  id: number;
  kind: Kind;
  x: number;
  y: number;
  vy: number;
  phase: number;
  shirt: string;
  skin: string;
  hair: string;
  shout: boolean;
}

interface Floater {
  kind: Kind;
  fromX: number;
  fromY: number;
  t: number;
  shirt: string;
  skin: string;
  hair: string;
  oops?: boolean;
}

interface Building {
  x: number;
  w: number;
  h: number;
  color: string;
  windows: { x: number; y: number; lit: boolean; fire: boolean; seed: number }[];
}

const SHIRTS = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6'];
const SKINS = ['#f1c29b', '#c68642', '#8d5524', '#ffdbac', '#e0ac69'];
const HAIRS = ['#1f2937', '#78350f', '#fbbf24', '#7c2d12', '#111827'];
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

const RESCUE_LIVES: Record<string, number> = { easy: 5, normal: 3, hard: 3, multiverse: 3, insane: 2 };
const RESCUE_TARGET: Record<string, number> = { easy: 15, normal: 20, hard: 28, multiverse: 35, insane: 45 };

function makeCity(w: number, h: number): Building[] {
  const ground = h - 70;
  const out: Building[] = [];
  const cols = ['#1e293b', '#273449', '#2b3a55', '#1f2a44'];
  let x = -6;
  while (x < w) {
    const bw = 74 + Math.random() * 40;
    const bh = ground * (0.42 + Math.random() * 0.4);
    const b: Building = { x, w: bw, h: bh, color: pick(cols), windows: [] };
    for (let wy = ground - bh + 16; wy < ground - 26; wy += 30) {
      for (let wx = x + 10; wx < x + bw - 18; wx += 22) {
        b.windows.push({ x: wx, y: wy, lit: Math.random() < 0.45, fire: false, seed: Math.random() * 10 });
      }
    }
    out.push(b);
    x += bw + 4;
  }
  // algumas janelas pegando fogo (de onde as pessoas caem), longe da ambulância
  const all = out.flatMap((b) => b.windows).filter((wd) => wd.x < w - 90 && wd.y < ground - 80);
  for (let i = 0; i < Math.min(7, all.length); i++) pick(all).fire = true;
  return out;
}

export const RescueMode: React.FC<ModeProps> = ({ activeChar, difficulty, onExit, onFinishRun }) => {
  const diff = useRunDifficulty(difficulty);
  const passive = getPassive(activeChar.id);
  const ultK = diff.ultMult * passiveUltGain(passive);
  const maxLives = RESCUE_LIVES[difficulty] ?? 3;
  const target = RESCUE_TARGET[difficulty] ?? 20;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hud, setHud] = useState({ lives: maxLives, rescued: 0, ult: 0 });
  const [runEnd, setRunEnd] = useState<{ status: 'victory' | 'gameover'; score: number; coins: number } | null>(null);
  const [runKey, setRunKey] = useState(0);
  const finishCalledRef = useRef(false);

  const stateRef = useRef<{
    w: number;
    h: number;
    city: Building[];
    people: Faller[];
    floaters: Floater[];
    hero: { x: number; y: number; fromX: number; fromY: number; toX: number; toY: number; t: number };
    lives: number;
    rescued: number;
    ult: number;
    spawn: number;
    time: number;
    nextId: number;
    ended: boolean;
    vfx: VFXManager;
  } | null>(null);

  useEffect(() => {
    finishCalledRef.current = false;
    setRunEnd(null);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fit = () => {
      const parent = canvas.parentElement!;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(parent.clientWidth * dpr);
      canvas.height = Math.floor(parent.clientHeight * dpr);
      canvas.style.width = `${parent.clientWidth}px`;
      canvas.style.height = `${parent.clientHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const s = stateRef.current;
      if (s) {
        s.w = parent.clientWidth;
        s.h = parent.clientHeight;
        s.city = makeCity(s.w, s.h);
      }
    };
    const w = canvas.parentElement?.clientWidth || 360;
    const h = canvas.parentElement?.clientHeight || 560;
    stateRef.current = {
      w,
      h,
      city: makeCity(w, h),
      people: [],
      floaters: [],
      hero: { x: w / 2, y: h - 110, fromX: w / 2, fromY: h - 110, toX: w / 2, toY: h - 110, t: 1 },
      lives: maxLives,
      rescued: 0,
      ult: Math.max(0, passive.ultStart ?? 0),
      spawn: 1.2,
      time: 0,
      nextId: 1,
      ended: false,
      vfx: new VFXManager(),
    };
    fit();
    window.addEventListener('resize', fit);

    let last = performance.now();
    let raf = 0;
    let hudTimer = 0;

    const end = (victory: boolean) => {
      const s = stateRef.current!;
      s.ended = true;
      const coins = Math.round((30 + s.rescued * 3 + (victory ? 40 : 0)) * diff.rewardMult);
      if (victory) audioEngine.playFanfare();
      else audioEngine.playGameOver();
      setRunEnd({ status: victory ? 'victory' : 'gameover', score: s.rescued * 10, coins });
      if (!finishCalledRef.current) {
        finishCalledRef.current = true;
        onFinishRun('rescue', s.rescued * 10, coins, victory);
      }
    };

    const spawnFaller = () => {
      const s = stateRef.current!;
      const fires = s.city.flatMap((b) => b.windows).filter((wd) => wd.fire);
      const wd = fires.length ? pick(fires) : { x: Math.random() * (s.w - 120) + 30, y: 80 };
      const r = Math.random();
      const kind: Kind = r < 0.1 ? 'star' : r < 0.25 ? 'cat' : 'person';
      const progress = s.rescued / target;
      s.people.push({
        id: s.nextId++,
        kind,
        x: wd.x + 6,
        y: wd.y + 6,
        vy: -40,
        phase: Math.random() * 6,
        shirt: pick(SHIRTS),
        skin: pick(SKINS),
        hair: pick(HAIRS),
        shout: Math.random() < 0.5,
      });
      s.spawn = Math.max(0.55, (1.7 - progress * 0.8) / diff.spawnMult);
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      if (!s) return;
      if (isCinematicPaused()) {
        raf = requestAnimationFrame(loop);
        return;
      }
      s.vfx.update(dt);
      const ground = s.h - 70;

      if (!s.ended) {
        s.time += dt;
        if (passive.ultPerSec) s.ult = Math.min(100, s.ult + passive.ultPerSec * dt * ultK);
        s.spawn -= dt;
        if (s.spawn <= 0) spawnFaller();
        const fall = (52 + (s.rescued / target) * 30) * diff.speedMult;
        for (let i = s.people.length - 1; i >= 0; i--) {
          const p = s.people[i];
          p.vy = Math.min(fall, p.vy + 120 * dt);
          p.y += p.vy * dt;
          p.x += Math.sin(s.time * 2 + p.phase) * 10 * dt;
          if (p.y >= ground - 14) {
            s.people.splice(i, 1);
            if (p.kind === 'star') continue; // estrela perdida não custa nada
            s.lives -= 1;
            s.floaters.push({ kind: p.kind, fromX: p.x, fromY: ground - 10, t: 0, shirt: p.shirt, skin: p.skin, hair: p.hair, oops: true });
            s.vfx.addComic(p.x, ground - 50, 'OPS!', '#f97316');
            s.vfx.triggerShake(7);
            audioEngine.playWrong();
            if (s.lives <= 0) end(false);
          }
        }
      }

      // herói voltando para o lugar depois do resgate
      if (s.hero.t < 1) {
        s.hero.t = Math.min(1, s.hero.t + dt / 0.18);
        const k = 1 - (1 - s.hero.t) * (1 - s.hero.t);
        s.hero.x = s.hero.fromX + (s.hero.toX - s.hero.fromX) * k;
        s.hero.y = s.hero.fromY + (s.hero.toY - s.hero.fromY) * k;
      } else {
        const homeX = s.w / 2 + Math.sin(s.time * 1.3) * 30;
        const homeY = s.h - 112 + Math.sin(s.time * 2.6) * 5;
        s.hero.x += (homeX - s.hero.x) * Math.min(1, dt * 3);
        s.hero.y += (homeY - s.hero.y) * Math.min(1, dt * 3);
      }

      for (let i = s.floaters.length - 1; i >= 0; i--) {
        const f = s.floaters[i];
        f.t += dt / (f.oops ? 1.1 : 0.9);
        if (f.t >= 1) s.floaters.splice(i, 1);
      }

      draw(ctx, s, now);
      hudTimer -= dt;
      if (hudTimer <= 0) {
        hudTimer = 0.1;
        setHud({ lives: s.lives, rescued: s.rescued, ult: Math.floor(s.ult) });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChar.id, difficulty, runKey]);

  // ------------------------------------------------------------ resgatar
  const rescue = (p: Faller, s: NonNullable<typeof stateRef.current>) => {
    s.people = s.people.filter((q) => q.id !== p.id);
    if (p.kind === 'star') {
      s.ult = Math.min(100, s.ult + 35 * ultK);
      s.vfx.addComic(p.x, p.y - 20, 'SUPER!', '#facc15');
      s.vfx.spawnParticles(p.x, p.y, 18, '#fde047', 160, 4);
      audioEngine.playCapsuleTick(6);
      return;
    }
    s.rescued += p.kind === 'cat' ? 2 : 1;
    s.ult = Math.min(100, s.ult + 12 * ultK);
    s.floaters.push({ kind: p.kind, fromX: p.x, fromY: p.y, t: 0, shirt: p.shirt, skin: p.skin, hair: p.hair });
    s.vfx.addComic(p.x, p.y - 24, p.kind === 'cat' ? 'MIAU!' : pick(['SALVO!', 'PEGUEI!', 'UFA!']), '#16a34a');
    s.vfx.spawnParticles(p.x, p.y, 12, '#86efac', 120, 3);
    audioEngine.playCorrect();
    buzz(25);
    if (s.rescued >= target && !s.ended) {
      s.people = [];
      window.setTimeout(() => {
        const st = stateRef.current;
        if (st && !st.ended) {
          st.ended = true;
          const coins = Math.round((30 + st.rescued * 3 + 40) * diff.rewardMult);
          audioEngine.playFanfare();
          setRunEnd({ status: 'victory', score: st.rescued * 10, coins });
          if (!finishCalledRef.current) {
            finishCalledRef.current = true;
            onFinishRun('rescue', st.rescued * 10, coins, true);
          }
        }
      }, 700);
    }
  };

  const handleTap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s || s.ended) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    // pega a pessoa mais perto do toque (área de toque bem generosa)
    let best: Faller | null = null;
    let bestD = 52;
    for (const p of s.people) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (!best) return;
    s.hero.fromX = s.hero.x;
    s.hero.fromY = s.hero.y;
    s.hero.toX = best.x;
    s.hero.toY = best.y;
    s.hero.t = 0;
    audioEngine.playCharacterSound(activeChar.id, 'tap');
    rescue(best, s);
  };

  const fireUlt = () => {
    const s = stateRef.current;
    if (!s || s.ended || s.ult < 100) return;
    s.ult = 0;
    playUltCinematic(activeChar, () => {
      const st = stateRef.current;
      if (!st || st.ended) return;
      audioEngine.playCharacterSound(activeChar.id, 'ult');
      st.vfx.triggerFlash('#fde047', 0.6);
      st.vfx.triggerShake(12);
      for (const p of [...st.people]) rescue(p, st);
      st.vfx.addComic(st.w / 2, st.h / 2 - 40, 'TODOS SALVOS!', '#16a34a');
    });
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#0b1230]">
      <header className="z-10 flex items-center justify-between gap-2 border-b-3 border-[#090d16] bg-[#131b31] px-3 py-2">
        <button type="button" onClick={onExit} aria-label="Voltar" className="arcade-btn flex h-10 w-10 items-center justify-center rounded-lg bg-[#1e293b] text-white">
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-0.5">
          {Array.from({ length: maxLives }).map((_, i) => (
            <Heart key={i} className={`h-5 w-5 ${i < hud.lives ? 'fill-rose-500 text-rose-300' : 'text-slate-600'}`} />
          ))}
        </div>
        <div className="text-right">
          <div className="text-[10px] font-bold text-slate-400">SALVOS</div>
          <div className="font-pixel text-[11px] text-emerald-300 tabular-nums">
            {Math.min(hud.rescued, target)}/{target}
          </div>
        </div>
      </header>
      <div className="h-2 w-full bg-[#0a0f1f]">
        <div className="h-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all" style={{ width: `${Math.min(100, (hud.rescued / target) * 100)}%` }} />
      </div>

      <div className="relative flex-1">
        <canvas ref={canvasRef} className="absolute inset-0 touch-none" onPointerDown={handleTap} />
        <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-md border-2 border-[#090d16] bg-slate-950/75 px-2.5 py-1 text-[10px] font-semibold whitespace-nowrap text-slate-200">
          Toque nas pessoas caindo para salvar!
        </div>
      </div>

      <div className="z-10 border-t-3 border-[#090d16] bg-[#131b31] px-3 py-2.5">
        <button
          type="button"
          disabled={hud.ult < 100}
          onClick={fireUlt}
          className={`arcade-btn relative flex min-h-[48px] w-full items-center justify-center gap-2 overflow-hidden rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap ${
            hud.ult >= 100 ? 'animate-pulse bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300'
          }`}
        >
          <div className="absolute inset-y-0 left-0 bg-amber-500/30" style={{ width: `${hud.ult}%` }} />
          <Zap className="relative h-4 w-4" />
          <span className="relative">{hud.ult >= 100 ? 'ESPECIAL: SALVAR TODO MUNDO!' : `ESPECIAL ${hud.ult}%`}</span>
        </button>
      </div>

      {runEnd && (
        <ModeOverlay
          status={runEnd.status}
          title={runEnd.status === 'victory' ? `Você salvou ${Math.min(hud.rescued, 999)} pessoas!` : 'Algumas pessoas caíram... tente de novo!'}
          score={runEnd.score}
          coinsEarned={runEnd.coins}
          detailLine={`Resgate · ${diff.label}`}
          onReplay={() => setRunKey((k) => k + 1)}
          onExit={onExit}
        />
      )}
    </div>
  );

  // ------------------------------------------------------------ desenho
  function draw(ctx: CanvasRenderingContext2D, s: NonNullable<typeof stateRef.current>, now: number) {
    const { w, h } = s;
    const ground = h - 70;
    ctx.save();
    s.vfx.applyShake(ctx);
    // céu
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0b1230');
    sky.addColorStop(1, '#3b1d4a');
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, w + 40, h + 40);
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(w - 50, 46, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff55';
    for (let i = 0; i < 24; i++) ctx.fillRect((i * 97) % w, (i * 53) % (ground * 0.5), 2, 2);

    // prédios
    for (const b of s.city) {
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, ground - b.h, b.w, b.h);
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(b.x, ground - b.h, b.w, 4);
      for (const wd of b.windows) {
        if (wd.fire) {
          ctx.fillStyle = '#f97316';
          ctx.fillRect(wd.x, wd.y, 12, 16);
          // chamas tremulando
          const f = Math.sin(now / 90 + wd.seed) * 3;
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.moveTo(wd.x - 2, wd.y + 4);
          ctx.quadraticCurveTo(wd.x + 6 + f, wd.y - 18, wd.x + 14, wd.y + 4);
          ctx.fill();
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.moveTo(wd.x + 1, wd.y + 4);
          ctx.quadraticCurveTo(wd.x + 6 - f, wd.y - 9, wd.x + 11, wd.y + 4);
          ctx.fill();
        } else {
          ctx.fillStyle = wd.lit ? '#fde68a' : '#0f172a';
          ctx.fillRect(wd.x, wd.y, 12, 16);
        }
      }
    }

    // rua e ambulância
    ctx.fillStyle = '#334155';
    ctx.fillRect(-20, ground, w + 40, 70);
    ctx.fillStyle = '#475569';
    ctx.fillRect(-20, ground, w + 40, 8);
    ctx.fillStyle = '#facc15';
    for (let x = 0; x < w; x += 40) ctx.fillRect(x, ground + 38, 20, 4);
    const ax = w - 74;
    const ay = ground + 6;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(ax, ay, 64, 30);
    ctx.fillRect(ax + 44, ay - 8, 20, 10);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(ax + 12, ay + 10, 16, 5);
    ctx.fillRect(ax + 17.5, ay + 4.5, 5, 16);
    ctx.fillStyle = Math.floor(now / 250) % 2 ? '#ef4444' : '#3b82f6';
    ctx.fillRect(ax + 50, ay - 13, 8, 5);
    ctx.fillStyle = '#0b1020';
    ctx.beginPath();
    ctx.arc(ax + 14, ay + 31, 6, 0, Math.PI * 2);
    ctx.arc(ax + 50, ay + 31, 6, 0, Math.PI * 2);
    ctx.fill();

    s.vfx.renderGroundMarks(ctx);

    // quem está caindo
    for (const p of s.people) {
      if (p.kind === 'star') drawStar(ctx, p.x, p.y, now);
      else if (p.kind === 'cat') drawCat(ctx, p.x, p.y, now + p.phase * 100);
      else drawPerson(ctx, p.x, p.y, p, now + p.phase * 100, true);
      if (p.shout && p.kind !== 'star') {
        ctx.font = '10px Bangers, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0b1020';
        ctx.lineWidth = 3;
        const word = p.kind === 'cat' ? 'MIAU!' : 'SOCORRO!';
        ctx.strokeText(word, p.x, p.y - 26);
        ctx.fillText(word, p.x, p.y - 26);
      }
    }

    // salvos voando até a ambulância (ou levantando zonzos depois de cair)
    for (const f of s.floaters) {
      if (f.oops) {
        ctx.globalAlpha = 1 - f.t;
        drawPerson(ctx, f.fromX, f.fromY, f, now, false);
        ctx.globalAlpha = 1;
        continue;
      }
      const k = f.t;
      const x = f.fromX + (ax + 30 - f.fromX) * k;
      const y = f.fromY + (ay - f.fromY) * k - Math.sin(k * Math.PI) * 80;
      ctx.globalAlpha = 1 - Math.max(0, k - 0.8) * 5;
      if (f.kind === 'cat') drawCat(ctx, x, y, now);
      else drawPerson(ctx, x, y, f, now, false);
      ctx.globalAlpha = 1;
    }

    // herói
    drawCharacterSprite(ctx, activeChar.id, s.hero.x, s.hero.y, 46, s.hero.toX < s.hero.fromX);

    s.vfx.renderForeground(ctx, w, h);
    ctx.restore();
  }
};

function drawPerson(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  p: { shirt: string; skin: string; hair: string },
  now: number,
  panic: boolean,
) {
  const wave = panic ? Math.sin(now / 80) * 5 : 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#0b1020';
  // braços para cima (pedindo ajuda)
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-5, -2);
  ctx.lineTo(-11, -14 + wave);
  ctx.moveTo(5, -2);
  ctx.lineTo(11, -14 - wave);
  ctx.stroke();
  ctx.strokeStyle = p.skin;
  ctx.lineWidth = 3;
  ctx.stroke();
  // pernas
  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-3, 8);
  ctx.lineTo(-5 - wave * 0.4, 17);
  ctx.moveTo(3, 8);
  ctx.lineTo(5 + wave * 0.4, 17);
  ctx.stroke();
  // corpo
  ctx.fillStyle = p.shirt;
  ctx.strokeStyle = '#0b1020';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-7, -4, 14, 14, 4);
  ctx.fill();
  ctx.stroke();
  // cabeça
  ctx.fillStyle = p.skin;
  ctx.beginPath();
  ctx.arc(0, -10, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = p.hair;
  ctx.beginPath();
  ctx.arc(0, -12, 7, Math.PI, Math.PI * 2);
  ctx.fill();
  // boca aberta (susto) ou sorriso
  ctx.fillStyle = '#0b1020';
  if (panic) {
    ctx.beginPath();
    ctx.arc(0, -7, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#0b1020';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -8.5, 2.6, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCat(ctx: CanvasRenderingContext2D, x: number, y: number, now: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(now / 150) * 0.3);
  ctx.fillStyle = '#fb923c';
  ctx.strokeStyle = '#0b1020';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 2, 10, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -7, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-6, -10);
  ctx.lineTo(-5, -17);
  ctx.lineTo(-1, -12);
  ctx.moveTo(6, -10);
  ctx.lineTo(5, -17);
  ctx.lineTo(1, -12);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fb923c';
  ctx.beginPath();
  ctx.moveTo(9, 4);
  ctx.quadraticCurveTo(18, 0, 14, -8);
  ctx.stroke();
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(-3, -8, 2, 2);
  ctx.fillRect(1, -8, 2, 2);
  ctx.restore();
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, now: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(now / 400);
  ctx.shadowColor = '#fde047';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#0b1020';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 6 : 14;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
