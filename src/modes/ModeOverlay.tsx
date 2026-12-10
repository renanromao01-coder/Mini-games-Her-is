import React from 'react';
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
          {isVictory ? 'VITÓRIA!' : 'FIM DE JOGO'}
        </h2>
        <p className="mt-1 text-xs font-medium text-slate-300">{title}</p>
        <p className="mt-0.5 text-[11px] text-slate-400">{detailLine}</p>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-lg border-2 border-[#090d16] bg-[#0b1020] p-2.5">
            <div className="text-[10px] font-semibold text-slate-400">PONTOS</div>
            <div className="font-pixel mt-1 text-xs text-white tabular-nums">{score}</div>
          </div>
          <div className="rounded-lg border-2 border-[#090d16] bg-[#0b1020] p-2.5">
            <div className="flex items-center justify-center gap-1 text-[10px] font-semibold text-amber-300">
              <Coins className="h-3 w-3" />
              <span>RECOMPENSA</span>
            </div>
            <div className="font-pixel mt-1 text-xs text-amber-300 tabular-nums">+{coinsEarned}</div>
          </div>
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
