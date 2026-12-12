// Super Trunfo contra o computador.
// Cada um tem um monte. Quem tem a vez escolhe um atributo da sua carta de cima;
// o maior valor leva as duas cartas. Empate: as cartas vão para o "monte do meio"
// e ficam com quem vencer a próxima. Acaba quando alguém fica sem cartas
// ou no limite de rodadas (vence quem tiver mais cartas).
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Bot, User } from 'lucide-react';
import { DIFFICULTY_MAP, DifficultyId } from '../data/characters';
import { DUEL_MAP } from '../data/duel';
import {
  ATTR_COLOR,
  ATTR_LABEL,
  SUPER_TRUNFO_ID,
  TRUNFO_ATTRS,
  TRUNFO_CARDS,
  TRUNFO_DECK,
  TRUNFO_MAP,
  TRUNFO_ROUNDS,
  TrunfoAttr,
  TrunfoCard,
  bestAttr,
  isGroupA,
  trunfoRound,
} from '../data/trunfo';
import { audioEngine } from '../engine/audio';
import { IMPACT, STRIKE_END, StrikeAnimator } from '../engine/strikeFx';
import { ComicBurst, burstShapeFor } from '../components/ComicBurst';
import { CardArt } from './duel/CardArt';
import { ModeOverlay } from './ModeOverlay';

export interface TrunfoResult {
  won: boolean;
  coins: number;
  cards: number;
}

interface TrunfoModeProps {
  difficulty: DifficultyId;
  vibrate: boolean;
  onRunEnd: (r: TrunfoResult) => void;
  onExit: () => void;
  onHowTo: () => void;
}

const shuffle = <T,>(a: T[]): T[] => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

function deal(difficulty: string): [string[], string[]] {
  const size = TRUNFO_DECK[difficulty] ?? 24;
  // O Super Trunfo sempre entra; o resto é sorteado.
  const others = shuffle(TRUNFO_CARDS.filter((c) => c.id !== SUPER_TRUNFO_ID)).slice(0, size - 1);
  const deck = shuffle([TRUNFO_MAP[SUPER_TRUNFO_ID], ...others]).map((c) => c.id);
  const half = deck.length / 2;
  return [deck.slice(0, half), deck.slice(half)];
}

/** O computador escolhe: fácil = sorteio; normal = às vezes o melhor; difícil em diante = sempre o melhor. */
function cpuChoice(card: TrunfoCard, difficulty: string): TrunfoAttr {
  if (difficulty === 'easy') return pick(TRUNFO_ATTRS);
  if (difficulty === 'normal' && Math.random() < 0.4) return pick(TRUNFO_ATTRS);
  return bestAttr(card);
}

function vib(on: boolean, p: number | number[]) {
  if (!on) return;
  try {
    navigator.vibrate?.(p);
  } catch {
    // sem vibração
  }
}

type Phase = 'turn' | 'cpu-thinking' | 'reveal' | 'result' | 'over';

interface Outcome {
  attr: TrunfoAttr;
  winner: 0 | 1 | null; // 0 = você, 1 = computador
  bySuper: boolean;
}

export const TrunfoMode: React.FC<TrunfoModeProps> = ({ difficulty, vibrate, onRunEnd, onExit, onHowTo }) => {
  const diff = DIFFICULTY_MAP[difficulty];
  const limit = TRUNFO_ROUNDS[difficulty] ?? 32;
  const [decks, setDecks] = useState<[string[], string[]]>(() => deal(difficulty));
  const [pile, setPile] = useState<string[]>([]);
  const [turn, setTurn] = useState<0 | 1>(0);
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState<Phase>('turn');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [burst, setBurst] = useState<{ word: string; color: string; shape: ReturnType<typeof burstShapeFor>; x: number; y: number; key: number } | null>(null);
  const [hurt, setHurt] = useState<0 | 1 | null>(null);
  const [finalCoins, setFinalCoins] = useState(0);
  const [won, setWon] = useState(false);

  const arenaRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cardRefs = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const rafRef = useRef(0);
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  useEffect(
    () => () => {
      timers.current.forEach((t) => window.clearTimeout(t));
      cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  useLayoutEffect(() => {
    const c = canvasRef.current;
    const a = arenaRef.current;
    if (!c || !a) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = a.clientWidth * dpr;
    c.height = a.clientHeight * dpr;
    c.style.width = `${a.clientWidth}px`;
    c.style.height = `${a.clientHeight}px`;
  }, []);

  const mine = TRUNFO_MAP[decks[0][0]];
  const theirs = TRUNFO_MAP[decks[1][0]];

  // Vez do computador: ele "pensa" e escolhe.
  useEffect(() => {
    if (phase !== 'turn' || turn !== 1 || !theirs) return;
    setPhase('cpu-thinking');
    later(() => play(cpuChoice(theirs, difficulty)), 1300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, turn, round]);

  const play = (attr: TrunfoAttr) => {
    audioEngine.playUiClick();
    const r = trunfoRound(mine, theirs, attr);
    setOutcome({ attr, winner: r.winner, bySuper: r.bySuper });
    setPhase('reveal');
    audioEngine.playCardFlyOff();
    later(() => clash(r.winner), 900);
  };

  const center = (el: HTMLElement | null) => {
    const a = arenaRef.current!.getBoundingClientRect();
    const b = el!.getBoundingClientRect();
    return { x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height / 2, w: b.width, h: b.height };
  };

  const clash = (winner: 0 | 1 | null) => {
    if (winner === null) {
      audioEngine.playStrikeImpact(0.6);
      const a = arenaRef.current!;
      setBurst({ word: 'EMPATE!', color: '#38bdf8', shape: 'crack', x: a.clientWidth / 2, y: a.clientHeight / 2, key: Date.now() });
      later(() => setPhase('result'), 700);
      return;
    }
    const loser = (1 - winner) as 0 | 1;
    const wCard = DUEL_MAP[winner === 0 ? mine.id : theirs.id];
    const strike = pick(wCard.strikes);
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const arena = arenaRef.current!;
    const dpr = canvas.width / Math.max(1, arena.clientWidth);
    const f = center(cardRefs[winner].current);
    const t = center(cardRefs[loser].current);
    const anim = new StrikeAnimator(strike, f, t, Math.min(f.w, t.w) * 0.8, Math.min(f.h, t.h) * 0.6);
    const start = performance.now();
    let hit = false;
    audioEngine.playStrikeCharge();
    later(() => audioEngine.playStrikeLaunch(strike.kind), 320);
    const frame = (now: number) => {
      const el = now - start;
      if (!hit && el >= IMPACT) {
        hit = true;
        audioEngine.playStrikeImpact(1.1);
        vib(vibrate, [60, 30, 40]);
        setHurt(loser);
        setBurst({ word: strike.word, color: strike.color, shape: burstShapeFor(strike.kind), x: t.x, y: t.y, key: now });
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      anim.draw(ctx, Math.min(el, STRIKE_END), arena.clientWidth, arena.clientHeight);
      if (el < STRIKE_END) rafRef.current = requestAnimationFrame(frame);
      else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setPhase('result');
      }
    };
    rafRef.current = requestAnimationFrame(frame);
  };

  useEffect(() => {
    if (phase !== 'result' || !outcome) return;
    if (outcome.winner === 0) audioEngine.playCorrect();
    else if (outcome.winner === 1) audioEngine.playWrong();
  }, [phase, outcome]);

  const next = () => {
    if (!outcome) return;
    audioEngine.playUiClick();
    const [a, b] = decks;
    const table = [a[0], b[0]];
    let na = a.slice(1);
    let nb = b.slice(1);
    let np = pile;
    if (outcome.winner === null) {
      np = [...pile, ...table];
    } else if (outcome.winner === 0) {
      na = [...na, ...table, ...pile];
      np = [];
    } else {
      nb = [...nb, ...table, ...pile];
      np = [];
    }
    const nextTurn = outcome.winner === null ? turn : outcome.winner;
    setBurst(null);
    setHurt(null);
    setOutcome(null);
    setDecks([na, nb]);
    setPile(np);

    const over = na.length === 0 || nb.length === 0 || round >= limit;
    if (over) {
      const youWin = na.length > nb.length;
      const coins = youWin ? Math.round((60 + na.length * 2) * diff.rewardMult) : Math.round(na.length * diff.rewardMult);
      setWon(youWin);
      setFinalCoins(coins);
      setPhase('over');
      if (youWin) audioEngine.playFanfare();
      else audioEngine.playGameOver();
      onRunEnd({ won: youWin, coins, cards: na.length });
      return;
    }
    setTurn(nextTurn);
    setRound((r) => r + 1);
    setPhase('turn');
  };

  const restart = () => {
    setDecks(deal(difficulty));
    setPile([]);
    setTurn(0);
    setRound(1);
    setOutcome(null);
    setPhase('turn');
  };

  const showTheirs = phase === 'reveal' || phase === 'result';
  const superHere = outcome?.bySuper;

  return (
    <div className="duel-bg relative flex h-full w-full flex-col overflow-hidden">
      <header className="z-20 flex items-center justify-between gap-2 border-b-3 border-[#090d16] bg-[#131b31]/95 px-3 py-2">
        <button type="button" onClick={onExit} aria-label="Voltar" className="arcade-btn flex h-10 w-10 items-center justify-center rounded-lg bg-[#1e293b] text-white">
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-3 font-pixel text-[11px] tabular-nums">
          <span className="flex items-center gap-1 text-emerald-300">
            <User className="h-4 w-4" />
            {decks[0].length}
          </span>
          <span className="text-slate-500">x</span>
          <span className="flex items-center gap-1 text-rose-300">
            <Bot className="h-4 w-4" />
            {decks[1].length}
          </span>
        </div>
        <button type="button" onClick={onHowTo} className="arcade-btn rounded-lg bg-cyan-400 px-2 py-1.5 text-[10px] font-extrabold text-slate-950">
          COMO JOGAR
        </button>
      </header>
      <div className="flex items-center justify-between bg-[#0a0f1f]/80 px-3 py-1 text-[10px] font-bold text-slate-400">
        <span>
          Rodada {round}/{limit}
        </span>
        {pile.length > 0 && <span className="text-amber-300">Monte do meio: {pile.length} cartas</span>}
        <span>{diff.label}</span>
      </div>

      <div ref={arenaRef} className="relative flex flex-1 flex-col items-center justify-between gap-2 px-3 py-2">
        {/* carta do computador */}
        {theirs && (
          <div ref={cardRefs[1]} className={`w-[62%] ${hurt === 1 ? 'trunfo-hurt' : ''}`}>
            <TrunfoCardView card={theirs} faceDown={!showTheirs} chosen={outcome?.attr} highlight={outcome ? outcome.winner === 1 : false} compact />
          </div>
        )}

        <div className="min-h-[30px] text-center">
          {phase === 'turn' && turn === 0 && <div className="duel-title text-2xl text-amber-300">SUA VEZ! Escolha o mais forte</div>}
          {(phase === 'cpu-thinking' || (phase === 'turn' && turn === 1)) && <div className="duel-title text-2xl text-rose-300 animate-pulse">O computador está escolhendo...</div>}
          {(phase === 'reveal' || phase === 'result') && outcome && (
            <div className="duel-title text-2xl" style={{ color: ATTR_COLOR[outcome.attr] }}>
              {superHere ? 'SUPER TRUNFO!' : `${ATTR_LABEL[outcome.attr]}: ${mine.stats[outcome.attr]} x ${theirs.stats[outcome.attr]}`}
            </div>
          )}
        </div>

        {/* sua carta */}
        {mine && (
          <div ref={cardRefs[0]} className={`w-[78%] ${hurt === 0 ? 'trunfo-hurt' : ''}`}>
            <TrunfoCardView
              card={mine}
              chosen={outcome?.attr}
              highlight={outcome ? outcome.winner === 0 : false}
              onPick={phase === 'turn' && turn === 0 ? play : undefined}
            />
          </div>
        )}

        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-20" />
        {burst && <ComicBurst key={burst.key} word={burst.word} color={burst.color} shape={burst.shape} x={burst.x} y={burst.y} rot={-8} scale={0.85} />}
      </div>

      {phase === 'result' && outcome && (
        <div className="z-20 border-t-3 border-[#090d16] bg-[#131b31]/95 px-3 pb-4 pt-2 text-center">
          <div className={`duel-title text-3xl ${outcome.winner === 0 ? 'text-emerald-400' : outcome.winner === 1 ? 'text-rose-400' : 'text-sky-300'}`}>
            {outcome.winner === 0 ? 'VOCÊ LEVOU!' : outcome.winner === 1 ? 'O COMPUTADOR LEVOU!' : 'EMPATE!'}
          </div>
          <div className="text-xs font-semibold text-slate-300">
            {superHere
              ? outcome.winner !== null && (outcome.winner === 0 ? mine : theirs).superTrunfo
                ? 'O Super Trunfo vence todas as cartas, menos as do grupo A.'
                : 'Carta do grupo A: a única que vence o Super Trunfo!'
              : outcome.winner === null
                ? 'As duas cartas vão para o monte do meio. Quem vencer a próxima leva tudo!'
                : `${outcome.winner === 0 ? mine.stats[outcome.attr] : theirs.stats[outcome.attr]} é maior que ${outcome.winner === 0 ? theirs.stats[outcome.attr] : mine.stats[outcome.attr]}.`}
          </div>
          <button type="button" onClick={next} className="arcade-btn duel-title mt-2 min-h-[48px] w-full max-w-[260px] rounded-xl bg-emerald-500 text-2xl text-white">
            PRÓXIMA
          </button>
        </div>
      )}

      {phase === 'over' && (
        <ModeOverlay
          status={won ? 'victory' : 'gameover'}
          title={won ? 'Você ganhou o Super Trunfo!' : 'O computador ganhou desta vez'}
          score={decks[0].length}
          coinsEarned={finalCoins}
          detailLine={`Você terminou com ${decks[0].length} cartas`}
          onReplay={restart}
          onExit={onExit}
        />
      )}
    </div>
  );
};

const TrunfoCardView: React.FC<{
  card: TrunfoCard;
  faceDown?: boolean;
  chosen?: TrunfoAttr;
  highlight?: boolean;
  compact?: boolean;
  onPick?: (a: TrunfoAttr) => void;
}> = ({ card, faceDown, chosen, highlight, compact, onPick }) => {
  const duel = DUEL_MAP[card.id];
  if (faceDown) {
    return (
      <div className="trunfo-card face-down flex aspect-[5/4] items-center justify-center rounded-xl">
        <span className="duel-title text-5xl text-amber-300">?</span>
      </div>
    );
  }
  return (
    <div
      key={card.id}
      className={`trunfo-card rounded-xl ${highlight ? 'win' : ''} ${card.superTrunfo ? 'super' : ''}`}
      style={{ ['--accent' as string]: duel.colors.primary }}
    >
      <div className="flex items-center justify-between px-2 pt-1">
        <span className="truncate text-xs font-extrabold text-white">{duel.name}</span>
        <span className={`rounded px-1.5 text-[10px] font-extrabold ${isGroupA(card) ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-200'}`}>
          {card.superTrunfo ? 'SUPER TRUNFO' : card.code}
        </span>
      </div>
      <div className={`relative mx-2 mt-1 overflow-hidden rounded-lg border-2 border-[#090d16] ${compact ? 'h-[84px]' : 'h-[118px]'}`}>
        <CardArt card={duel} />
      </div>
      <div className="space-y-1 p-2">
        {TRUNFO_ATTRS.map((k) => {
          const v = card.stats[k];
          const isChosen = chosen === k;
          return (
            <button
              key={k}
              type="button"
              disabled={!onPick}
              onClick={() => onPick?.(k)}
              className={`trunfo-attr flex w-full items-center gap-2 rounded-md border-2 border-[#090d16] px-1.5 ${compact ? 'py-0' : 'py-1'} ${
                isChosen ? 'chosen' : ''
              } ${onPick ? 'pickable' : ''}`}
            >
              <span className={`w-[86px] shrink-0 text-left font-extrabold text-white ${compact ? 'text-[9px]' : 'text-[11px]'}`}>{ATTR_LABEL[k]}</span>
              <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#0a0f1f]">
                <span className="block h-full rounded-full" style={{ width: `${v}%`, background: ATTR_COLOR[k] }} />
              </span>
              <span className={`w-7 shrink-0 text-right font-pixel tabular-nums text-white ${compact ? 'text-[9px]' : 'text-[11px]'}`}>{v}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
