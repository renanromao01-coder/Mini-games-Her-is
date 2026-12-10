import React, { useEffect, useState } from 'react';
import { RotateCcw, Home, Trophy, Skull, Coins } from 'lucide-react';

interface ModeOverlayProps {
  status: 'victory' | 'gameover';
  title: string;
  score: number;
  coinsEarned: number;
  detailLine: string;
  onReplay: () => void;
  onExit: () => void;
}

export const ModeOverlay: React.FC<ModeOverlayProps> = ({
  status,
  title,
  score,
  coinsEarned,
  detailLine,
  onReplay,
  onExit,
}) => {
  const isVictory = status === 'victory';

  // Count the gold up from 0 so the reward is easy to notice.
  const [shownCoins, setShownCoins] = useState(0);
  useEffect(() => {
    setShownCoins(0);
    if (coinsEarned <= 0) return;
    const start = performance.now();
    const duration = 900;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setShownCoins(Math.round(coinsEarned * t));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [coinsEarned]);

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/85 p-5 backdrop-blur-xs">
      <div className="arcade-box w-full max-w-[330px] rounded-xl bg-[#131b31] p-5 text-center">
        <div
          className={`mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl border-3 border-[#090d16] ${
            isVictory ? 'bg-amber-400 text-slate-950' : 'bg-rose-600 text-white'
          }`}
        >
          {isVictory ? <Trophy className="h-7 w-7" /> : <Skull className="h-7 w-7" />}
        </div>

        <h2
          className={`font-pixel arcade-text-shadow text-base leading-snug ${
            isVictory ? 'text-amber-300' : 'text-rose-400'
          }`}
        >
          {isVictory ? 'VITÓRIA!' : 'DERROTA'}
        </h2>
        <p className="mt-1 text-xs font-medium text-slate-300">{title}</p>
        <p className="mt-0.5 text-[11px] text-slate-400">{detailLine}</p>

        <div className="mt-4 rounded-xl border-3 border-[#090d16] bg-gradient-to-b from-amber-400 to-amber-500 p-3 text-slate-950">
          <div className="text-[11px] font-extrabold tracking-wide">VOCÊ GANHOU</div>
          <div className="mt-1 flex items-center justify-center gap-2">
            <Coins className="h-7 w-7" />
            <span className="font-pixel text-xl tabular-nums">+{shownCoins}</span>
          </div>
          <div className="mt-1 text-[11px] font-bold">moedas de ouro</div>
        </div>

        <div className="mt-2.5 rounded-lg border-2 border-[#090d16] bg-[#0b1020] p-2">
          <span className="text-[10px] font-semibold text-slate-400">PONTOS </span>
          <span className="font-pixel text-xs text-white tabular-nums">{score}</span>
        </div>

        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            onClick={onExit}
            className="arcade-btn flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-700 px-3 py-2 text-xs font-bold text-white hover:bg-slate-600 whitespace-nowrap"
          >
            <Home className="h-4 w-4" />
            <span>Hub</span>
          </button>
          <button
            type="button"
            onClick={onReplay}
            className="arcade-btn flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Jogar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
