import React from 'react';
import { Skull } from 'lucide-react';
import { ModeBossDef } from '../data/characters';
import { getCharacterSpriteDataUrl } from '../engine/sprites';

interface BossBannerProps {
  boss: ModeBossDef;
  hp: number;
  maxHp: number;
  warningActive?: boolean;
}

export const BossBanner: React.FC<BossBannerProps> = ({
  boss,
  hp,
  maxHp,
  warningActive = false,
}) => {
  const pct = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));

  return (
    <>
      {/* Persistent Top Boss HP Bar */}
      <div className="pointer-events-none absolute top-2 right-2.5 left-2.5 z-20 rounded-lg border-3 border-[#090d16] bg-[#131b31]/95 px-2.5 py-1.5 shadow-[0_4px_0_#090d16]">
        <div className="flex items-center gap-2">
          <img
            src={getCharacterSpriteDataUrl(boss.charId)}
            alt={boss.name}
            className="pixel-render h-8 w-8 shrink-0 rounded border-2 border-[#090d16] bg-[#0b1020] p-0.5"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-pixel truncate text-[9px] text-rose-400">
                CHEFE: {boss.name}
              </span>
              <span className="text-[10px] font-bold text-slate-200 tabular-nums">
                {Math.max(0, Math.ceil(hp))}/{Math.ceil(maxHp)}
              </span>
            </div>
            <div className="mt-1 h-2.5 w-full overflow-hidden rounded-sm border-2 border-[#090d16] bg-slate-950">
              <div
                className="h-full transition-all duration-100"
                style={{ width: `${pct}%`, backgroundColor: boss.accent }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Dramatic Entrance Warning Banner */}
      {warningActive && (
        <div className="pointer-events-none absolute inset-x-3 top-1/3 z-25 rounded-xl border-4 border-[#090d16] bg-rose-700/95 px-4 py-3 text-center shadow-[0_6px_0_#090d16]">
          <div className="flex items-center justify-center gap-2 text-amber-300">
            <Skull className="h-5 w-5" />
            <span className="font-pixel text-[10px]">ALERTA DE CHEFE FINAL!</span>
            <Skull className="h-5 w-5" />
          </div>
          <div className="font-pixel arcade-text-shadow mt-1.5 text-sm text-white">
            {boss.name}
          </div>
          <div className="mt-0.5 text-xs font-semibold text-rose-100">{boss.title}</div>
        </div>
      )}
    </>
  );
};
