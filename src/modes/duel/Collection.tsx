// Coleção de cartas do Duelo: todas as cartas (114), apagadas até aparecerem numa partida.
// Cartas que já apareceram brilhantes ganham o brilho holográfico na coleção.
import React, { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { DUEL_CARDS, DuelCard, RPS_COLOR, RPS_LABEL } from '../../data/duel';
import { CardArt } from './CardArt';
import { RpsIcon, SpeedRow, StarsRow } from './DuelArt';

export const COLLECTION_MILESTONES = [30, 60, 90, 114];
export const COLLECTION_REWARD = 100;

type Filter = 'all' | 'hero' | 'villain' | 'henchman' | 'shiny';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'hero', label: 'Heróis' },
  { id: 'villain', label: 'Vilões' },
  { id: 'henchman', label: 'Capangas' },
  { id: 'shiny', label: 'Brilhantes' },
];

const MiniCard: React.FC<{ card: DuelCard; owned: boolean; shiny: boolean; onOpen: () => void }> = ({ card, owned, shiny, onOpen }) => (
  <button
    type="button"
    onClick={onOpen}
    disabled={!owned}
    className={`relative overflow-hidden rounded-lg border-3 bg-[#1c2747] p-1 text-left ${owned ? '' : 'opacity-60'}`}
    style={{ borderColor: owned ? RPS_COLOR[card.rps] : '#334155' }}
  >
    <div className="relative aspect-[4/5] overflow-hidden rounded border-2 border-[#090d16] bg-slate-900">
      {owned ? (
        <CardArt card={card} />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <span className="duel-title text-3xl text-slate-600">?</span>
        </div>
      )}
      {owned && shiny && <div className="holo pointer-events-none absolute inset-0" />}
    </div>
    <div className="mt-0.5 truncate text-[9px] font-extrabold leading-tight text-white">{owned ? card.name : '???'}</div>
    <div className="flex items-center justify-between">
      <span className="truncate text-[8px] font-bold" style={{ color: owned ? RPS_COLOR[card.rps] : '#64748b' }}>
        {owned ? RPS_LABEL[card.rps] : '—'}
      </span>
      {owned && <RpsIcon type={card.rps} size={14} />}
    </div>
  </button>
);

export const CollectionView: React.FC<{ seen: string[]; shiny: string[]; onClose: () => void }> = ({ seen, shiny, onClose }) => {
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<DuelCard | null>(null);
  const seenSet = useMemo(() => new Set(seen), [seen]);
  const shinySet = useMemo(() => new Set(shiny), [shiny]);
  const total = DUEL_CARDS.length;
  const owned = DUEL_CARDS.filter((c) => seenSet.has(c.id)).length;
  const next = COLLECTION_MILESTONES.find((m) => owned < m);

  const list = DUEL_CARDS.filter((c) => {
    if (filter === 'all') return true;
    if (filter === 'shiny') return shinySet.has(c.id);
    return c.side === filter;
  });

  return (
    <div className="duel-bg absolute inset-0 z-40 flex flex-col">
      <header className="flex items-center gap-3 border-b-3 border-[#090d16] bg-[#131b31] px-3 py-2.5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Voltar"
          className="arcade-btn flex h-10 w-10 items-center justify-center rounded-lg bg-[#1e293b] text-white"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="flex-1">
          <h2 className="duel-title text-2xl leading-none text-amber-300">COLEÇÃO DE CARTAS</h2>
          <div className="text-[11px] font-bold text-slate-300 tabular-nums">
            {owned}/{total} cartas · {shiny.length} brilhantes
          </div>
        </div>
      </header>
      <div className="px-3 pt-2">
        <div className="h-3 w-full overflow-hidden rounded-full border-2 border-[#090d16] bg-[#0a0f1f]">
          <div className="h-full bg-gradient-to-r from-amber-400 to-rose-500" style={{ width: `${(owned / total) * 100}%` }} />
        </div>
        <div className="mt-1 text-center text-[11px] font-semibold text-slate-300">
          {next ? `Ao chegar em ${next} cartas: +${COLLECTION_REWARD} de ouro` : 'Coleção completa!'}
        </div>
        <div className="scrollable-x mt-2 flex gap-1.5 overflow-x-auto pb-1">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`shrink-0 rounded-full border-2 border-[#090d16] px-3 py-1 text-[11px] font-extrabold ${
                filter === f.id ? 'bg-amber-400 text-slate-950' : 'bg-[#1e293b] text-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <div className="scrollable-y arcade-scroll grid flex-1 auto-rows-max grid-cols-4 content-start gap-1.5 overflow-y-auto px-3 py-2">
        {list.map((c) => (
          <MiniCard key={c.id} card={c} owned={seenSet.has(c.id)} shiny={shinySet.has(c.id)} onOpen={() => setOpen(c)} />
        ))}
        {list.length === 0 && (
          <p className="col-span-4 py-6 text-center text-xs font-semibold text-slate-400">Nenhuma carta aqui ainda.</p>
        )}
      </div>

      {open && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-6" onClick={() => setOpen(null)}>
          <div
            className={`duel-card relative w-[230px] overflow-hidden rounded-xl ${shinySet.has(open.id) ? 'shiny' : ''}`}
            style={{ ['--type' as string]: RPS_COLOR[open.rps] }}
          >
            <div className="px-2 pt-1.5 text-sm font-extrabold text-white">
              {open.name}
              {open.variant && <span className="ml-1 text-[11px]" style={{ color: RPS_COLOR[open.rps] }}>{open.variant}</span>}
            </div>
            <div className="relative mx-2 mt-1 aspect-[4/5] overflow-hidden rounded-lg border-2 border-[#090d16]">
              <CardArt card={open} />
            </div>
            <div className="mt-1.5 flex items-center justify-center gap-3">
              <StarsRow stars={open.stars} size={16} />
              <SpeedRow vel={open.vel} size={16} />
            </div>
            <div className="mx-2 mt-1 text-center text-[10px] font-semibold text-slate-300">
              Golpes: {open.strikes.map((k) => k.name).join(' · ')}
            </div>
            <div
              className="mx-2 mb-2 mt-1.5 flex items-center justify-center gap-1 rounded-md border-2 border-[#090d16] py-0.5"
              style={{ background: RPS_COLOR[open.rps] }}
            >
              <RpsIcon type={open.rps} size={26} />
              <span className="duel-title text-xl text-white" style={{ textShadow: '2px 2px 0 #0b1020' }}>
                {RPS_LABEL[open.rps]}
              </span>
            </div>
            {shinySet.has(open.id) && <div className="holo pointer-events-none absolute inset-0" />}
          </div>
        </div>
      )}
    </div>
  );
};
