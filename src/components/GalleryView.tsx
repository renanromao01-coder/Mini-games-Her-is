import { getPassive } from '../data/passives';
import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpCircle, Check, Lock, Coins, Volume2 } from 'lucide-react';
import { CHARACTERS, CharacterDef, getScaledStats } from '../data/characters';
import { audioEngine } from '../engine/audio';
import { getCharacterSpriteDataUrl } from '../engine/sprites';
import { SaveState } from '../store/gameStore';
import { CharacterPortrait } from './CharacterPortrait';

type FilterType = 'all' | 'marvel' | 'dc' | 'hero' | 'villain';

interface GalleryViewProps {
  save: SaveState;
  onSelectActive: (charId: string) => void;
  onUpgrade: (charId: string) => void;
  onOpenCapsule: () => void;
  onBack: () => void;
}

const FILTERS: Array<{ id: FilterType; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'marvel', label: 'Marvel' },
  { id: 'dc', label: 'DC' },
  { id: 'hero', label: 'Heróis' },
  { id: 'villain', label: 'Vilões' },
];

export const GalleryView: React.FC<GalleryViewProps> = ({
  save,
  onSelectActive,
  onUpgrade,
  onOpenCapsule,
  onBack,
}) => {
  const [filter, setFilter] = useState<FilterType>('all');
  const [inspectId, setInspectId] = useState<string>(save.activeId);

  const filtered = useMemo(() => {
    return CHARACTERS.filter((c) => {
      if (filter === 'marvel') return c.universe === 'marvel';
      if (filter === 'dc') return c.universe === 'dc';
      if (filter === 'hero') return c.side === 'hero';
      if (filter === 'villain') return c.side === 'villain';
      return true;
    });
  }, [filter]);

  const inspected: CharacterDef =
    CHARACTERS.find((c) => c.id === inspectId) || CHARACTERS[0];
  const isUnlocked = save.unlocked.includes(inspected.id);
  const isActive = save.activeId === inspected.id;
  const level = save.levels[inspected.id] || 1;
  const stats = getScaledStats(inspected, level);
  const canUpgrade = isUnlocked && level < 10 && save.coins >= stats.upgradeCost;

  return (
    <div className="flex h-full w-full flex-col bg-[#0c1222]">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 border-b-3 border-[#090d16] bg-[#131b31] px-3 py-2.5">
        <button
          type="button"
          onClick={() => {
            audioEngine.playUiClick();
            onBack();
          }}
          className="arcade-btn flex h-10 w-10 items-center justify-center rounded-lg bg-slate-700 text-white"
          aria-label="Voltar ao Hub"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="text-center">
          <h1 className="font-pixel text-[11px] text-white">GALERIA</h1>
          <div className="text-[11px] font-semibold text-slate-400 tabular-nums">
            {save.unlocked.length}/26 Desbloqueados
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-lg border-2 border-[#090d16] bg-[#0b1020] px-2.5 py-1.5 text-xs font-bold text-amber-300 tabular-nums">
          <Coins className="h-3.5 w-3.5" />
          <span>{save.coins}</span>
        </div>
      </header>

      {/* Filter Bar */}
      <div className="flex items-center gap-1 border-b-2 border-[#090d16] bg-[#0f1629] px-2.5 py-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              setFilter(f.id);
            }}
            className={`min-h-[36px] flex-1 rounded-md px-1.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
              filter === f.id
                ? 'border-2 border-[#090d16] bg-amber-400 text-slate-950'
                : 'bg-[#1a233d] text-slate-300 hover:text-white'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Inspected Character Detail Card */}
      <section className="border-b-3 border-[#090d16] bg-[#141d36] p-3">
        <div className="flex items-start gap-3">
          <div className="relative shrink-0">
            <CharacterPortrait char={inspected} locked={!isUnlocked} className="h-20 w-20" />
            <img
              src={getCharacterSpriteDataUrl(inspected.id)}
              alt=""
              className="pixel-render absolute -right-2 -bottom-2 h-10 w-10 rounded-md border-2 border-[#090d16] bg-[#0c1222] p-0.5"
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="truncate text-sm font-extrabold text-white">{inspected.name}</h2>
              <button
                type="button"
                onClick={() => audioEngine.playCharacterSound(inspected.id, 'tap')}
                aria-label="Testar som do personagem"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border-2 border-[#090d16] bg-[#1e293b] text-cyan-300"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-slate-400 tabular-nums">
              {inspected.universe === 'marvel' ? 'Marvel' : 'DC Comics'} ·{' '}
              {inspected.side === 'hero' ? 'Herói' : 'Vilão'} ·{' '}
              {isUnlocked ? `Nível ${level}/10` : 'Bloqueado'}
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center text-[11px] font-bold tabular-nums">
              <div className="rounded bg-[#0b1020] px-1.5 py-1 text-emerald-300">
                HP {stats.hp}
              </div>
              <div className="rounded bg-[#0b1020] px-1.5 py-1 text-rose-300">
                DMG {stats.dmg}
              </div>
              <div className="rounded bg-[#0b1020] px-1.5 py-1 text-amber-300">
                EN {inspected.cost}
              </div>
            </div>
          </div>
        </div>

        {/* Ability breakdown */}
        <div className="mt-2.5 space-y-1 rounded-lg border-2 border-[#090d16] bg-[#0b1020] p-2 text-[11px] leading-snug text-slate-300">
          <div>
            <span className="font-bold text-cyan-300">Tap:</span> {inspected.tapDesc}
          </div>
          <div>
            <span className="font-bold text-amber-300">Swipe:</span> {inspected.swipeDesc}
          </div>
          <div>
            <span className="font-bold text-rose-400">Ult ({inspected.ultTitle}):</span>{' '}
            {inspected.ultDesc}
          </div>
          {getPassive(inspected.id).title && (
            <div>
              <span className="font-bold text-emerald-300">Passiva ({getPassive(inspected.id).title}):</span>{' '}
              {getPassive(inspected.id).desc}
            </div>
          )}
        </div>

        {/* Action Row */}
        <div className="mt-2.5 flex gap-2">
          {isUnlocked ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onSelectActive(inspected.id);
                  audioEngine.playCharacterSound(inspected.id, 'spawn');
                }}
                disabled={isActive}
                className={`arcade-btn flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-600/40 text-emerald-200'
                    : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                }`}
              >
                <Check className="h-4 w-4" />
                <span>{isActive ? 'ATIVO' : 'USAR'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (canUpgrade) {
                    onUpgrade(inspected.id);
                    audioEngine.playFanfare();
                  }
                }}
                disabled={!canUpgrade}
                className={`arcade-btn flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold whitespace-nowrap tabular-nums ${
                  level >= 10
                    ? 'bg-slate-800 text-amber-300'
                    : canUpgrade
                      ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                      : 'bg-slate-800 text-slate-500'
                }`}
              >
                <ArrowUpCircle className="h-4 w-4" />
                <span>
                  {level >= 10 ? 'NÍVEL MÁX' : `UPGRADE (${stats.upgradeCost})`}
                </span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenCapsule}
              className="arcade-btn flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 whitespace-nowrap"
            >
              <Lock className="h-4 w-4" />
              <span>DESBLOQUEAR NA CÁPSULA (100)</span>
            </button>
          )}
        </div>
      </section>

      {/* Scrollable Roster Grid */}
      <div className="scrollable-y arcade-scroll flex-1 overflow-y-auto p-3">
        <div className="grid grid-cols-3 gap-2.5 pb-4">
          {filtered.map((char) => {
            const owned = save.unlocked.includes(char.id);
            const selected = inspectId === char.id;
            const equipped = save.activeId === char.id;
            const lv = save.levels[char.id] || 1;

            return (
              <button
                key={char.id}
                type="button"
                onClick={() => {
                  setInspectId(char.id);
                  audioEngine.playUiClick();
                }}
                className={`relative flex flex-col items-center rounded-xl border-3 p-2 text-center transition-transform active:scale-95 ${
                  selected
                    ? 'border-amber-400 bg-[#1e2c4f]'
                    : 'border-[#090d16] bg-[#141d34] hover:bg-[#1a2542]'
                }`}
              >
                <div className="relative">
                  <CharacterPortrait char={char} locked={!owned} className="h-16 w-16" />
                  {!owned && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <Lock className="h-5 w-5 text-slate-200 drop-shadow-[0_2px_0_#000]" />
                    </div>
                  )}
                  {equipped && (
                    <span className="font-pixel absolute -top-1.5 -right-1.5 rounded bg-emerald-400 px-1 py-0.5 text-[7px] text-slate-950 border border-[#090d16]">
                      ON
                    </span>
                  )}
                </div>
                <span className="mt-1.5 w-full truncate text-[11px] font-bold text-white">
                  {char.name}
                </span>
                <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                  {owned ? `Nv.${lv}` : char.universe === 'marvel' ? 'Marvel' : 'DC'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
