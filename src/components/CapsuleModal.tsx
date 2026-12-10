import React, { useEffect, useState } from 'react';
import { X, Sparkles, Coins, Check } from 'lucide-react';
import { CHARACTER_MAP } from '../data/characters';
import { audioEngine } from '../engine/audio';
import { getCharacterSpriteDataUrl } from '../engine/sprites';
import { CAPSULE_COST, CapsuleResult } from '../store/gameStore';
import { CharacterPortrait } from './CharacterPortrait';

interface CapsuleModalProps {
  coins: number;
  onPull: () => CapsuleResult | null;
  onEquip: (charId: string) => void;
  onClose: () => void;
}

export const CapsuleModal: React.FC<CapsuleModalProps> = ({
  coins,
  onPull,
  onEquip,
  onClose,
}) => {
  const [phase, setPhase] = useState<'ready' | 'shaking' | 'revealed'>('ready');
  const [result, setResult] = useState<CapsuleResult | null>(null);
  const [equipped, setEquipped] = useState(false);

  const startPull = () => {
    if (coins < CAPSULE_COST || phase === 'shaking') return;
    const pullRes = onPull();
    if (!pullRes) return;
    setResult(pullRes);
    setEquipped(false);
    setPhase('shaking');

    // Rhythmic rising arcade capsule ticks!
    [0, 1, 2, 3, 4, 5].forEach((step) => {
      window.setTimeout(() => audioEngine.playCapsuleTick(step), step * 180);
    });

    window.setTimeout(() => {
      setPhase('revealed');
      audioEngine.playFanfare();
      audioEngine.playCharacterSound(pullRes.charId, 'spawn');
    }, 1250);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase !== 'shaking') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, onClose]);

  const revealedChar = result ? CHARACTER_MAP[result.charId] : null;

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-xs">
      <div className="arcade-box relative w-full max-w-[340px] rounded-xl bg-[#131b31] p-5 text-center">
        {phase !== 'shaking' && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar cápsula"
            className="arcade-btn absolute top-3 right-3 flex h-10 w-10 items-center justify-center rounded-lg bg-slate-700 text-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        <h2 className="font-pixel arcade-text-shadow text-xs text-amber-300">
          CÁPSULA MULTIVERSO
        </h2>
        <p className="mt-1.5 flex items-center justify-center gap-1 text-xs font-semibold text-slate-300 tabular-nums">
          <Coins className="h-3.5 w-3.5 text-amber-400" />
          <span>Saldo: {coins} Fragmentos</span>
        </p>

        {/* Capsule / Reveal Stage */}
        <div className="relative my-5 flex min-h-[210px] flex-col items-center justify-center rounded-xl border-3 border-[#090d16] bg-[#0b1020] p-4">
          {phase === 'ready' && (
            <>
              <div className="animate-float-pixel relative flex h-28 w-28 items-center justify-center rounded-full border-4 border-[#090d16] bg-gradient-to-b from-red-500 via-amber-400 to-blue-600 shadow-[0_6px_0_#090d16]">
                <div className="h-10 w-10 rounded-full border-4 border-[#090d16] bg-white shadow-inner" />
              </div>
              <p className="mt-4 text-xs text-slate-300">
                Desbloqueie novos heróis e vilões Marvel &amp; DC ou suba o nível dos seus favoritos!
              </p>
            </>
          )}

          {phase === 'shaking' && (
            <>
              <div className="animate-capsule-shake relative flex h-32 w-32 items-center justify-center rounded-full border-4 border-[#090d16] bg-gradient-to-b from-amber-300 via-red-500 to-blue-600 shadow-[0_0_30px_rgba(250,204,21,0.55)]">
                <Sparkles className="h-12 w-12 text-white" />
              </div>
              <p className="font-pixel mt-4 text-[10px] text-amber-300">
                ABRINDO FENDA...
              </p>
            </>
          )}

          {phase === 'revealed' && revealedChar && result && (
            <div className="flex w-full flex-col items-center">
              <div
                className="font-pixel text-[10px]"
                style={{ color: result.isNew ? '#4ade80' : '#facc15' }}
              >
                {result.isNew
                  ? 'NOVO PERSONAGEM!'
                  : result.refundedCoins > 0
                    ? `NÍVEL MÁXIMO! +${result.refundedCoins} FRAG.`
                    : `LEVEL UP! NV.${result.newLevel}`}
              </div>

              <div className="mt-3 flex items-center justify-center gap-4">
                <CharacterPortrait char={revealedChar} className="h-24 w-24 shadow-[0_4px_0_#090d16]" />
                <div className="flex flex-col items-center rounded-lg border-3 border-[#090d16] bg-[#16203a] p-2">
                  <img
                    src={getCharacterSpriteDataUrl(revealedChar.id)}
                    alt={`${revealedChar.name} sprite`}
                    className="pixel-render h-16 w-16 object-contain"
                  />
                  <span className="mt-1 text-[10px] font-bold text-slate-300">SPRITE 16-BIT</span>
                </div>
              </div>

              <h3 className="font-pixel mt-3 text-xs text-white">{revealedChar.name}</h3>
              <p className="mt-1 text-[11px] font-medium text-slate-400">
                {revealedChar.universe === 'marvel' ? 'Marvel' : 'DC Comics'} ·{' '}
                {revealedChar.side === 'hero' ? 'Herói' : 'Vilão'}
              </p>
              <p className="mt-1.5 text-[11px] text-cyan-300">{revealedChar.ultTitle}</p>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="space-y-2.5">
          {phase === 'revealed' && revealedChar && (
            <button
              type="button"
              onClick={() => {
                onEquip(revealedChar.id);
                setEquipped(true);
                audioEngine.playUiClick();
              }}
              className={`arcade-btn flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap ${
                equipped
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
              }`}
            >
              <Check className="h-4 w-4" />
              <span>{equipped ? 'EQUIPADO!' : `USAR ${revealedChar.name.toUpperCase()}`}</span>
            </button>
          )}

          <button
            type="button"
            disabled={coins < CAPSULE_COST || phase === 'shaking'}
            onClick={startPull}
            className={`arcade-btn flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap ${
              coins >= CAPSULE_COST && phase !== 'shaking'
                ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                : 'bg-slate-800 text-slate-500'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span className="font-pixel text-[10px]">
              {phase === 'revealed'
                ? `ABRIR OUTRA (${CAPSULE_COST})`
                : `ABRIR CÁPSULA (${CAPSULE_COST})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
