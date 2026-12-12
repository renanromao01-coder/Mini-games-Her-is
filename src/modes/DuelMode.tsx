import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Heart, Coins, Infinity as InfinityIcon, Flag, Eye, EyeOff, BookOpen, Layers } from 'lucide-react';
import { DIFFICULTY_MAP, DifficultyId } from '../data/characters';
import {
  ALBUM_ENCOUNTERS,
  BOSSES,
  BOSS_MAP,
  BOSS_POOL,
  DUEL_CARDS,
  DUEL_DIFFICULTY,
  DUEL_MAP,
  DuelCard,
  DuelOutcome,
  ENCOUNTERS,
  RPS_BEATS,
  RPS_COLOR,
  RPS_LABEL,
  RPS_VERB,
  RpsType,
  Strike,
  resolveDuel,
} from '../data/duel';
import { audioEngine } from '../engine/audio';
import { CHARGE_END, IMPACT, STRIKE_END, StrikeAnimator } from '../engine/strikeFx';
import { RpsIcon, SpeedRow, StarsRow } from './duel/DuelArt';
import { CollectionView } from './duel/Collection';
import { BossFight, BossResult } from './duel/BossFight';
import { CardArt } from './duel/CardArt';
import { ComicBurst, BurstShape, burstShapeFor } from '../components/ComicBurst';
import { ModeOverlay } from './ModeOverlay';

export type DuelSub = 'campaign' | 'endless';

export interface DuelRunResult {
  sub: DuelSub;
  defeated: number;
  coins: number;
  won: boolean;
}

interface DuelModeProps {
  difficulty: DifficultyId;
  hideTypes: boolean;
  vibrate: boolean;
  best: number;
  album: string[];
  gems: number;
  onToggleHideTypes: () => void;
  onDiscover: (encounterId: string) => void;
  onGem: () => boolean; // true quando completou as 6 joias
  onRunEnd: (r: DuelRunResult) => void;
  onExit: () => void;
  onHowTo: () => void;
  seen: string[]; // cartas já vistas (coleção)
  shiny: string[]; // cartas brilhantes já vistas
  onSeeCards: (ids: string[], shinyIds: string[]) => void;
  bossesBeaten: string[];
  onBossDefeated: (bossId: string) => void;
}

/** Só em desenvolvimento: ?boss=joker leva ao chefe depois de 1 acerto (para testar). */
const DEV_BOSS = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('boss') : null;

/** No Infinito, um chefe a cada tantos acertos. */
const ENDLESS_BOSS_EVERY = 15;

/** Chance de uma carta entrar brilhante (holográfica): ouro em dobro se você acertar. */
export const SHINY_CHANCE = 1 / 14;

const ENTER_ANIMS = ['enter-slide', 'enter-drop', 'enter-spin', 'enter-flip', 'enter-zoom'];
const EXIT_ANIMS = ['exit-fly', 'exit-fall', 'exit-spin'];
const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

interface Slot {
  id: string;
  key: number;
  enter: string;
  wins: number;
  buff: number;
  shiny: boolean;
}

interface Run {
  sub: DuelSub;
  lives: number;
  defeated: number;
  streak: number;
  coins: number;
  slots: [Slot, Slot];
  recent: string[];
  nextBossAt: number; // Infinito: acertos para o próximo chefe
  bossCount: number; // chefes vencidos nesta partida
}

interface Pending {
  choice: 0 | 1;
  outcome: DuelOutcome;
  correct: boolean;
  gain: number;
  strike: Strike | null;
  winner: 0 | 1 | null;
  retire: boolean;
  gemDone: boolean;
}

type Phase = 'menu' | 'choose' | 'clash' | 'result' | 'boss' | 'over';

let slotKey = 1;

function drawCard(exclude: string[], recent: string[], partnerOf?: string): string {
  const exBase = exclude.map((id) => DUEL_MAP[id].base);
  // De vez em quando puxa um par de encontro temático com a carta que ficou na arena.
  if (partnerOf && Math.random() < 0.25) {
    const base = DUEL_MAP[partnerOf].base;
    const partners = ENCOUNTERS.filter((e) => e.b !== '*' && (e.a === base || e.b === base)).map((e) =>
      e.a === base ? e.b : e.a,
    );
    const options = DUEL_CARDS.filter((c) => partners.includes(c.base) && !exclude.includes(c.id));
    if (options.length) return pick(options).id;
  }
  // Raramente deixa entrar outra versão do mesmo personagem (Duelo no Espelho).
  const allowMirror = Math.random() < 0.06;
  const recentBase = recent.map((id) => DUEL_MAP[id]?.base);
  let pool = DUEL_CARDS.filter(
    (c) => !exclude.includes(c.id) && (allowMirror || !exBase.includes(c.base)) && !recentBase.includes(c.base),
  );
  if (pool.length === 0) pool = DUEL_CARDS.filter((c) => !exclude.includes(c.id));
  return pick(pool).id;
}

function newSlot(id: string): Slot {
  return { id, key: slotKey++, enter: pick(ENTER_ANIMS), wins: 0, buff: 0, shiny: Math.random() < SHINY_CHANCE };
}

function freshRun(sub: DuelSub, lives: number): Run {
  const a = drawCard([], []);
  const b = drawCard([a], [], a);
  return { sub, lives, defeated: 0, streak: 0, coins: 0, slots: [newSlot(a), newSlot(b)], recent: [a, b], nextBossAt: ENDLESS_BOSS_EVERY, bossCount: 0 };
}

function vibrateNow(enabled: boolean, pattern: number | number[]) {
  if (!enabled) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // sem vibração neste aparelho
  }
}

export const DuelMode: React.FC<DuelModeProps> = ({
  difficulty,
  hideTypes,
  vibrate,
  best,
  album,
  gems,
  onToggleHideTypes,
  onDiscover,
  onGem,
  onRunEnd,
  onExit,
  onHowTo,
  seen,
  shiny,
  onSeeCards,
  bossesBeaten,
  onBossDefeated,
}) => {
  const diff = DIFFICULTY_MAP[difficulty];
  const rules = DUEL_DIFFICULTY[difficulty] || DUEL_DIFFICULTY.normal;
  const [phase, setPhase] = useState<Phase>('menu');
  const [run, setRun] = useState<Run>(() => freshRun('campaign', rules.lives));
  const [pending, setPending] = useState<Pending | null>(null);
  const [banner, setBanner] = useState<{ title: string; key: number } | null>(null);
  // onCard: o balão fica preso na carta perdedora e sai de cena junto com ela
  const [impact, setImpact] = useState<{ word: string; color: string; shape: BurstShape; x: number; y: number; rot: number; key: number; onCard?: 0 | 1 } | null>(null);
  const [hitClass, setHitClass] = useState<string>('');
  const [exitClass, setExitClass] = useState<string>('');
  const [shake, setShake] = useState<{ cls: string; key: number } | null>(null);
  const [flash, setFlash] = useState<{ color: string; key: number } | null>(null);
  const [lunge, setLunge] = useState(false);
  const [finalCoins, setFinalCoins] = useState(0);
  const [won, setWon] = useState(false);
  const [showAlbum, setShowAlbum] = useState(false);
  const [showCollection, setShowCollection] = useState(false);
  const [bossId, setBossId] = useState<string | null>(null);

  const arenaRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cardRefs = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const rafRef = useRef(0);
  const skipRef = useRef(false);
  const vibRef = useRef(vibrate);
  vibRef.current = vibrate;

  const cards: [DuelCard, DuelCard] = [DUEL_MAP[run.slots[0].id], DUEL_MAP[run.slots[1].id]];
  const typeMult = hideTypes ? 1.5 : 1;

  // Ajusta o canvas ao tamanho da arena.
  useLayoutEffect(() => {
    const fit = () => {
      const c = canvasRef.current;
      const a = arenaRef.current;
      if (!c || !a) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = a.clientWidth * dpr;
      c.height = a.clientHeight * dpr;
      c.style.width = `${a.clientWidth}px`;
      c.style.height = `${a.clientHeight}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [phase]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  // Faixa de encontro temático quando as cartas entram.
  const seeRef = useRef(onSeeCards);
  seeRef.current = onSeeCards;
  const announceEncounter = useCallback((a: string, b: string, slots?: Slot[]) => {
    if (slots) {
      seeRef.current(
        slots.map((x) => x.id),
        slots.filter((x) => x.shiny).map((x) => x.id),
      );
      if (slots.some((x) => x.shiny)) window.setTimeout(() => audioEngine.playFanfare(), 250);
    }
    const enc = resolveDuel(DUEL_MAP[a], DUEL_MAP[b]).encounter;
    if (enc) {
      setBanner({ title: enc.title, key: Date.now() });
      audioEngine.playEncounterSting();
      vibrateNow(vibRef.current, 40);
    } else {
      setBanner(null);
    }
  }, []);

  const startRun = (sub: DuelSub) => {
    audioEngine.playUiClick();
    const r = freshRun(sub, rules.lives);
    setRun(r);
    setPending(null);
    setHitClass('');
    setExitClass('');
    setImpact(null);
    setPhase('choose');
    announceEncounter(r.slots[0].id, r.slots[1].id, r.slots);
  };

  // ------------------------------------------------------------ escolha
  // Insano: tempo para escolher. Se acabar, conta como erro (fica com a carta que perde).
  const chooseRef = useRef<(c: 0 | 1) => void>(() => {});
  useEffect(() => {
    if (phase !== 'choose' || !rules.timer) return;
    const t = window.setTimeout(() => {
      const o = resolveDuel(DUEL_MAP[run.slots[0].id], DUEL_MAP[run.slots[1].id], [run.slots[0].buff, run.slots[1].buff]);
      chooseRef.current(o.winner === null ? 0 : ((1 - o.winner) as 0 | 1));
    }, rules.timer * 1000);
    return () => window.clearTimeout(t);
  }, [phase, run.slots, rules.timer]);

  const choose = (choice: 0 | 1) => {
    if (phase !== 'choose') return;
    const buff: [number, number] = [run.slots[0].buff, run.slots[1].buff];
    const outcome = resolveDuel(cards[0], cards[1], buff);
    const winner = outcome.winner;
    const correct = winner === null || winner === choice;
    const enc = outcome.encounter;
    if (enc) onDiscover(enc.id);

    let strike: Strike | null = null;
    if (winner !== null) {
      const wCard = cards[winner];
      strike = enc?.strike && enc.strike.id === wCard.base ? wCard.strikes[enc.strike.idx] : pick(wCard.strikes);
    }
    const streak = correct ? run.streak + 1 : 0;
    let gain = 0;
    if (correct) {
      gain = Math.round((5 + Math.min(streak, 10)) * diff.rewardMult * typeMult) + (enc?.bonus ?? 0);
      if (run.slots[0].shiny || run.slots[1].shiny) gain *= 2; // carta brilhante: ouro em dobro
    }
    const retire = winner !== null && run.slots[winner].wins + 1 >= 3;
    let gemDone = false;
    if (correct && enc?.gem && winner !== null && cards[1 - winner].base === 'thanos') {
      gemDone = onGem();
      if (gemDone) gain += 150;
    }
    setPending({ choice, outcome, correct, gain, strike, winner, retire, gemDone });
    setBanner(null);
    playClash(winner, strike);
  };

  chooseRef.current = choose;

  // ------------------------------------------------------------ animação do golpe
  const playClash = (winner: 0 | 1 | null, strike: Strike | null) => {
    setPhase('clash');
    skipRef.current = false;
    const arena = arenaRef.current!;
    const ar = arena.getBoundingClientRect();
    const centers = cardRefs.map((r) => {
      const b = r.current!.getBoundingClientRect();
      return { x: b.left - ar.left + b.width / 2, y: b.top - ar.top + b.height / 2, w: b.width, h: b.height };
    });
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const dpr = canvas.width / Math.max(1, arena.clientWidth);

    if (winner === null) {
      // Empate: as duas cartas se chocam no meio e saem juntas.
      setLunge(true);
      audioEngine.playStrikeCharge();
      window.setTimeout(() => {
        audioEngine.playStrikeImpact(0.8);
        vibrateNow(vibRef.current, 60);
        setShake({ cls: 'shake-mid', key: Date.now() });
        setImpact({ word: 'KLASH!', color: '#f97316', shape: 'crack', x: ar.width / 2, y: centers[0].y, rot: -8, key: Date.now() });
      }, 420);
      window.setTimeout(() => setLunge(false), 700);
      window.setTimeout(() => setPhase('result'), 1250);
      return;
    }

    const loser = (1 - winner) as 0 | 1;
    const anim = new StrikeAnimator(strike!, centers[winner], centers[loser], centers[0].w, centers[0].h);
    const heavy = strike!.kind === 'punch' || strike!.kind === 'sky' || strike!.kind === 'quake' || strike!.kind === 'snap';
    const fired = { launch: false, impact: false, exit: false };
    let start = performance.now();
    let hitstopUntil = 0;
    audioEngine.playStrikeCharge();
    setLunge(strike!.kind === 'punch' || strike!.kind === 'slash');

    const frame = (now: number) => {
      if (now < hitstopUntil) {
        start += 16;
        rafRef.current = requestAnimationFrame(frame);
        return;
      }
      let t = now - start;
      if (skipRef.current) t = STRIKE_END;
      if (!fired.launch && t >= CHARGE_END) {
        fired.launch = true;
        audioEngine.playStrikeLaunch(strike!.kind);
      }
      if (!fired.impact && t >= IMPACT) {
        fired.impact = true;
        hitstopUntil = now + 80;
        audioEngine.playStrikeImpact(heavy ? 1.2 : 0.85);
        vibrateNow(vibRef.current, heavy ? [70, 30, 50] : 45);
        setShake({ cls: heavy ? 'shake-heavy' : strike!.kind === 'slash' ? 'shake-light' : 'shake-mid', key: now });
        if (strike!.kind === 'snap') setFlash({ color: '#ffffff', key: now });
        else if (heavy) setFlash({ color: strike!.color, key: now });
        setHitClass(`fx-${strike!.fx ?? defaultFx(strike!.kind)}`);
        setLunge(false);
        setImpact({
          word: strike!.word,
          color: strike!.color,
          shape: burstShapeFor(strike!.kind),
          onCard: loser,
          x: centers[loser].w / 2,
          y: centers[loser].h * 0.4,
          rot: (Math.random() - 0.5) * 24,
          key: now,
        });
      }
      if (!fired.exit && t >= IMPACT + 380) {
        fired.exit = true;
        audioEngine.playCardFlyOff();
        setExitClass(strike!.fx === 'dust' ? 'exit-dust' : pick(EXIT_ANIMS));
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      anim.draw(ctx, Math.min(t, STRIKE_END), arena.clientWidth, arena.clientHeight);
      if (t < STRIKE_END) {
        rafRef.current = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setPhase('result');
      }
    };
    rafRef.current = requestAnimationFrame(frame);
  };

  useEffect(() => {
    if (phase !== 'result' || !pending) return;
    if (pending.correct) audioEngine.playCorrect();
    else audioEngine.playWrong();
  }, [phase, pending]);

  // ------------------------------------------------------------ próximo duelo
  const next = () => {
    if (!pending) return;
    audioEngine.playUiClick();
    const p = pending;
    const r: Run = { ...run, slots: [{ ...run.slots[0], buff: 0 }, { ...run.slots[1], buff: 0 }] as [Slot, Slot] };
    if (p.correct) {
      r.streak = run.streak + 1;
      r.coins += p.gain;
      if (p.winner !== null) r.defeated += 1 + (p.retire ? 1 : 0);
    } else {
      r.streak = 0;
      r.lives -= 1;
    }

    // Monta a arena do próximo duelo.
    const onBoard = (): string[] => [r.slots[0].id, r.slots[1].id];
    if (p.winner === null || p.retire) {
      const a = drawCard(onBoard(), r.recent);
      const b = drawCard([...onBoard(), a], r.recent, a);
      r.slots = [newSlot(a), newSlot(b)];
    } else {
      const w = p.winner;
      const l = (1 - w) as 0 | 1;
      const champ = { ...r.slots[w], wins: r.slots[w].wins + 1, buff: p.outcome.encounter?.buff ? 1 : 0 };
      const challenger = newSlot(drawCard(onBoard(), r.recent, champ.id));
      const slots = [...r.slots] as [Slot, Slot];
      slots[w] = champ;
      slots[l] = challenger;
      r.slots = slots;
    }
    r.recent = [...r.recent, r.slots[0].id, r.slots[1].id].slice(-10);

    setPending(null);
    setHitClass('');
    setExitClass('');
    setImpact(null);

    if (r.lives <= 0) {
      endRun(r, false);
      return;
    }
    // Chefe: no fim da Campanha, e a cada 15 acertos no Infinito.
    const bossTime = DEV_BOSS
      ? r.defeated >= 1
      : r.sub === 'campaign'
        ? r.defeated >= rules.target
        : r.defeated >= r.nextBossAt;
    if (bossTime) {
      setRun(r);
      const pool = r.sub === 'campaign' ? BOSS_POOL[difficulty] || BOSS_POOL.normal : BOSS_POOL.hard;
      setBossId(DEV_BOSS || (r.sub === 'campaign' ? pick(pool) : pool[r.bossCount % pool.length]));
      setBanner(null);
      setPhase('boss');
      return;
    }
    setRun(r);
    setPhase('choose');
    announceEncounter(r.slots[0].id, r.slots[1].id, r.slots);
  };

  const endRun = (r: Run, campaignWon: boolean) => {
    const bonus = campaignWon ? Math.round(50 * diff.rewardMult * typeMult) : 0;
    const total = r.coins + bonus;
    setRun(r);
    setFinalCoins(total);
    setWon(campaignWon);
    setPhase('over');
    if (campaignWon) audioEngine.playFanfare();
    else audioEngine.playGameOver();
    onRunEnd({ sub: r.sub, defeated: r.defeated, coins: total, won: campaignWon });
  };

  const handleBossEnd = (res: BossResult) => {
    const r: Run = { ...run, lives: res.lives, coins: run.coins + Math.round(res.coins * typeMult) };
    if (!res.won) {
      endRun({ ...r, lives: 0 }, false);
      return;
    }
    if (bossId) onBossDefeated(bossId);
    r.bossCount += 1;
    if (r.sub === 'campaign') {
      endRun(r, true);
      return;
    }
    // Infinito: segue o jogo com cartas novas
    r.nextBossAt = r.defeated + ENDLESS_BOSS_EVERY;
    const a = drawCard([], r.recent);
    const b = drawCard([a], r.recent, a);
    r.slots = [newSlot(a), newSlot(b)];
    setRun(r);
    setBossId(null);
    setPhase('choose');
    announceEncounter(a, b, r.slots);
  };

  // ------------------------------------------------------------ telas
  if (phase === 'menu') {
    return (
      <>
      <DuelMenu
        difficultyLabel={diff.label}
        difficultyColor={diff.color}
        target={rules.target}
        lives={rules.lives}
        best={best}
        album={album}
        gems={gems}
        hideTypes={hideTypes}
        showAlbum={showAlbum}
        onShowAlbum={setShowAlbum}
        onToggleHideTypes={() => {
          audioEngine.playUiClick();
          onToggleHideTypes();
        }}
        onStart={startRun}
        onExit={onExit}
        onHowTo={onHowTo}
        bossesBeaten={bossesBeaten}
        collectionCount={DUEL_CARDS.filter((c) => seen.includes(c.id)).length}
        onOpenCollection={() => {
          audioEngine.playUiClick();
          setShowCollection(true);
        }}
      />
      {showCollection && <CollectionView seen={seen} shiny={shiny} onClose={() => setShowCollection(false)} />}
      </>
    );
  }

  if (phase === 'boss' && bossId) {
    return (
      <BossFight
        key={`${bossId}-${run.bossCount}`}
        bossId={bossId}
        difficulty={difficulty}
        lives={run.lives}
        maxLives={rules.lives}
        hideTypes={hideTypes}
        vibrate={vibrate}
        rewardMult={diff.rewardMult}
        onEnd={handleBossEnd}
      />
    );
  }

  const revealed = phase === 'clash' || phase === 'result' || !hideTypes;
  const loserIdx = pending && pending.winner !== null ? 1 - pending.winner : -1;

  return (
    <div className="duel-bg relative flex h-full w-full flex-col overflow-hidden">
      {/* Barra superior */}
      <header className="z-20 flex items-center justify-between gap-2 border-b-3 border-[#090d16] bg-[#131b31]/95 px-3 py-2">
        <button
          type="button"
          onClick={() => setPhase('menu')}
          aria-label="Voltar"
          className="arcade-btn flex h-10 w-10 items-center justify-center rounded-lg bg-[#1e293b] text-white"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-0.5">
          {Array.from({ length: rules.lives }).map((_, i) => (
            <Heart
              key={i}
              className={`h-5 w-5 ${i < run.lives ? 'fill-rose-500 text-rose-300' : 'text-slate-600'}`}
            />
          ))}
        </div>
        <div className="text-right">
          <div className="font-pixel text-[10px] text-white tabular-nums">
            {run.sub === 'campaign' ? `${Math.min(run.defeated, rules.target)}/${rules.target}` : run.defeated}
          </div>
          <div className="flex items-center justify-end gap-1 text-[11px] font-bold text-amber-300 tabular-nums">
            <Coins className="h-3.5 w-3.5" />+{run.coins}
          </div>
        </div>
      </header>

      {run.sub === 'campaign' && (
        <div className="z-10 h-2 w-full bg-[#0a0f1f]">
          <div
            className="h-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-500"
            style={{ width: `${Math.min(100, (run.defeated / rules.target) * 100)}%` }}
          />
        </div>
      )}

      <RuleStrip />

      {/* Arena */}
      <div
        ref={arenaRef}
        className={`relative flex flex-1 items-center justify-center px-3 ${shake ? shake.cls : ''}`}
        key={shake?.key}
        onPointerDown={() => {
          if (phase === 'clash') skipRef.current = true;
        }}
      >
        <div className="relative grid w-full grid-cols-2 gap-5">
          {[0, 1].map((i) => {
            const slot = run.slots[i];
            const card = cards[i];
            const isLoser = i === loserIdx;
            const isWinner = pending && pending.winner === i;
            const cls = [
              phase === 'choose' ? `${slot.enter} pickable` : '',
              lunge && (pending?.winner === i || pending?.winner === null) ? (i === 0 ? 'lunge-right' : 'lunge-left') : '',
              isLoser ? hitClass : '',
              isLoser && exitClass ? `${exitClass} ${i === 0 ? 'to-left' : 'to-right'}` : '',
              phase === 'result' && pending?.winner === null ? 'exit-up' : '',
            ].join(' ');
            return (
              <div key={slot.key} ref={cardRefs[i]} className={`duel-card-wrap ${cls}`}>
                {impact && impact.onCard === i && (
                  <ComicBurst
                    key={impact.key}
                    word={impact.word}
                    color={impact.color}
                    shape={impact.shape}
                    x={impact.x}
                    y={impact.y}
                    rot={impact.rot}
                    scale={0.85}
                  />
                )}
                <DuelCardView
                  card={card}
                  revealed={revealed}
                  buff={slot.buff}
                  wins={slot.wins}
                  shiny={slot.shiny}
                  onPick={() => choose(i as 0 | 1)}
                  disabled={phase !== 'choose'}
                  stamp={phase === 'result' && isWinner ? (pending!.retire ? 'IMBATÍVEL!' : 'VENCEU!') : null}
                  picked={pending?.choice === i}
                />
              </div>
            );
          })}
          <div className="vs-badge font-pixel">VS</div>
        </div>

        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-20" />
        {impact && impact.onCard === undefined && (
          <ComicBurst key={impact.key} word={impact.word} color={impact.color} shape={impact.shape} x={impact.x} y={impact.y} rot={impact.rot} />
        )}
        {flash && (
          <div
            key={flash.key}
            className={`duel-flash pointer-events-none absolute inset-0 z-30 ${flash.color === '#ffffff' ? '' : 'soft'}`}
            style={{ background: flash.color }}
          />
        )}
        {banner && phase === 'choose' && (
          <div key={banner.key} className="encounter-banner pointer-events-none absolute inset-x-0 top-3 z-30">
            <div className="encounter-stripe">
              <span className="text-[11px] font-extrabold tracking-widest text-slate-900">ENCONTRO ESPECIAL</span>
              <span className="duel-title text-2xl text-white">{banner.title}</span>
            </div>
          </div>
        )}
      </div>

      {/* Painel de baixo */}
      <div className="z-20 min-h-[150px] border-t-3 border-[#090d16] bg-[#131b31]/95 px-3 pb-4 pt-3">
        {phase === 'choose' && rules.timer && (
          <div key={`${run.slots[0].key}-${run.slots[1].key}`} className="duel-timer -mx-3 -mt-3 mb-2">
            <span style={{ animationDuration: `${rules.timer}s` }} />
          </div>
        )}
        {phase === 'choose' && (
          <div className="text-center">
            <div className="duel-title text-3xl text-amber-300">QUEM VENCE?</div>
            <p className="mt-1 text-xs font-semibold text-slate-300">Toque na carta que vai ganhar!</p>
          </div>
        )}
        {phase === 'clash' && (
          <div className="text-center text-xs font-semibold text-slate-400">Toque na tela para pular</div>
        )}
        {phase === 'result' && pending && (
          <ResultPanel pending={pending} cards={cards} onNext={next} />
        )}
      </div>

      {phase === 'over' && (
        <ModeOverlay
          status={won || run.sub === 'endless' ? 'victory' : 'gameover'}
          title={
            run.sub === 'campaign'
              ? won
                ? `Você derrotou ${rules.target} inimigos e o chefe ${bossId ? BOSS_MAP[bossId].name : ''}!`
                : bossId
                  ? `O chefe ${BOSS_MAP[bossId].name} venceu desta vez`
                  : 'As vidas acabaram'
              : `Modo Infinito: ${run.defeated} inimigos derrotados`
          }
          score={run.defeated}
          coinsEarned={finalCoins}
          detailLine={
            run.sub === 'endless'
              ? run.defeated > best
                ? 'NOVO RECORDE!'
                : `Recorde: ${Math.max(best, run.defeated)}`
              : `Dificuldade ${diff.label}`
          }
          onReplay={() => {
            setBossId(null);
            startRun(run.sub);
          }}
          onExit={onExit}
        />
      )}
    </div>
  );
};

function defaultFx(kind: string) {
  switch (kind) {
    case 'beam':
      return 'burn';
    case 'bolt':
      return 'shock';
    case 'slash':
      return 'cut';
    case 'sky':
    case 'quake':
      return 'crush';
    case 'snap':
      return 'dust';
    default:
      return 'knock';
  }
}

// ------------------------------------------------------------ carta
const SIDE_LABEL = { hero: 'HERÓI', villain: 'VILÃO', henchman: 'CAPANGA' } as const;

const DuelCardView: React.FC<{
  card: DuelCard;
  revealed: boolean;
  buff: number;
  wins: number;
  shiny?: boolean;
  disabled: boolean;
  picked: boolean;
  stamp: string | null;
  onPick: () => void;
}> = ({ card, revealed, buff, wins, shiny, disabled, picked, stamp, onPick }) => {
  const type = revealed ? card.rps : null;
  const border = type ? RPS_COLOR[type] : '#64748b';
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPick}
      className={`duel-card relative w-full overflow-hidden rounded-xl text-left ${picked ? 'picked' : ''} ${shiny ? 'shiny' : ''}`}
      style={{ ['--type' as string]: border }}
    >
      <div className="flex items-center justify-between gap-1 px-1.5 pt-1">
        <span className="min-w-0 truncate text-[11px] font-extrabold leading-tight text-white">
          {card.name}
          {card.variant && <span className="block truncate text-[9px] font-bold" style={{ color: border }}>{card.variant}</span>}
        </span>
        <span className="shrink-0 text-[8px] font-extrabold text-slate-300">{card.universe === 'marvel' ? 'MARVEL' : 'DC'}</span>
      </div>
      <div
        className="relative mx-1.5 mt-1 aspect-[4/5] overflow-hidden rounded-lg border-2 border-[#090d16]"
        style={{ background: `linear-gradient(145deg, ${card.colors.primary}, ${card.colors.secondary})` }}
      >
        <CardArt card={card} />
        <span
          className={`absolute left-1 top-1 rounded px-1 py-[1px] text-[8px] font-extrabold ${
            card.side === 'hero' ? 'bg-sky-500 text-slate-950' : card.side === 'villain' ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-200'
          }`}
        >
          {SIDE_LABEL[card.side]}
        </span>
        {shiny && <span className="shiny-tag absolute bottom-1 left-1/2 -translate-x-1/2 rounded px-1.5 py-[1px] text-[8px] font-extrabold">BRILHANTE x2</span>}
        {wins > 0 && (
          <span className="absolute right-1 top-1 rounded bg-amber-400 px-1 py-[1px] text-[8px] font-extrabold text-slate-950">
            {wins}/3
          </span>
        )}
      </div>
      <div className="mt-1 flex items-center justify-center gap-2 px-1">
        <StarsRow stars={card.stars} buff={buff} size={13} />
        <SpeedRow vel={card.vel} size={15} />
      </div>
      {shiny && <div className="holo pointer-events-none absolute inset-0" />}
      <div className="mx-1.5 mb-1.5 mt-1 flex items-center justify-center gap-1 rounded-md border-2 border-[#090d16] py-0.5" style={{ background: type ? RPS_COLOR[type] : '#334155' }}>
        <RpsIcon type={type} size={24} />
        <span className="duel-title text-lg leading-none text-white" style={{ textShadow: '2px 2px 0 #0b1020' }}>
          {type ? RPS_LABEL[type] : '???'}
        </span>
      </div>
      {stamp && <div className="duel-stamp duel-title">{stamp}</div>}
    </button>
  );
};

// ------------------------------------------------------------ régua de regras
const RuleStrip: React.FC = () => {
  const order: RpsType[] = ['pedra', 'tesoura', 'papel'];
  return (
    <div className="z-10 flex items-center justify-center gap-1 bg-[#0a0f1f]/80 px-2 py-1.5">
      {order.map((t) => (
        <React.Fragment key={t}>
          <span className="flex items-center gap-0.5">
            <RpsIcon type={t} size={22} />
          </span>
          <span className="text-[9px] font-extrabold uppercase text-slate-300">{RPS_VERB[t]}</span>
          <span className="text-slate-500">›</span>
        </React.Fragment>
      ))}
      <RpsIcon type="pedra" size={22} />
    </div>
  );
};

// ------------------------------------------------------------ resultado
const ResultPanel: React.FC<{ pending: Pending; cards: [DuelCard, DuelCard]; onNext: () => void }> = ({ pending, cards, onNext }) => {
  const { outcome, correct, gain, winner } = pending;
  const enc = outcome.encounter;
  let why: React.ReactNode;
  if (winner !== null && outcome.reason === 'rps') {
    const w = cards[winner];
    const l = cards[1 - winner];
    why = (
      <div className="flex items-center justify-center gap-2">
        <RpsIcon type={w.rps} size={30} />
        <span className="duel-title text-xl text-white">{RPS_VERB[w.rps]}</span>
        <RpsIcon type={l.rps} size={30} />
      </div>
    );
  } else if (winner !== null && outcome.reason === 'stars') {
    why = (
      <div className="text-center text-xs font-bold text-slate-200">
        Os dois são {RPS_LABEL[cards[0].rps]}: vence quem tem mais estrelas!
        <div className="mt-1 flex items-center justify-center gap-3">
          <StarsRow stars={outcome.stars[0]} size={13} />
          <span className="text-slate-500">x</span>
          <StarsRow stars={outcome.stars[1]} size={13} />
        </div>
      </div>
    );
  } else if (winner !== null && outcome.reason === 'speed') {
    why = (
      <div className="text-center text-xs font-bold text-slate-200">
        Mesmo tipo e mesmas estrelas: vence o mais rápido!
        <div className="mt-1 flex items-center justify-center gap-3">
          <SpeedRow vel={cards[0].vel} size={14} />
          <span className="text-slate-500">x</span>
          <SpeedRow vel={cards[1].vel} size={14} />
        </div>
      </div>
    );
  } else if (enc && enc.rule.kind !== 'normal') {
    why = null;
  } else {
    why = <div className="text-center text-xs font-bold text-slate-200">Empate perfeito! Ninguém perde.</div>;
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex items-center gap-3">
        <span className={`duel-title text-3xl ${correct ? 'text-emerald-400' : 'text-rose-400'}`}>
          {winner === null ? 'NINGUÉM PERDE!' : correct ? 'ACERTOU!' : 'ERROU!'}
        </span>
        {gain > 0 && (
          <span className="flex items-center gap-1 rounded-lg border-2 border-[#090d16] bg-amber-400 px-2 py-0.5 font-pixel text-[11px] text-slate-950">
            <Coins className="h-4 w-4" />+{gain}
          </span>
        )}
      </div>
      {enc && (
        <div className="text-center">
          <div className="duel-title text-lg text-amber-300">{enc.title}</div>
          <div className="text-xs font-semibold text-slate-200">{enc.line}</div>
        </div>
      )}
      {why}
      {pending.gemDone && <div className="text-xs font-extrabold text-fuchsia-300">6 JOIAS DO INFINITO! +150 de ouro!</div>}
      {winner !== null && pending.strike && (
        <div className="text-[11px] font-semibold text-slate-400">
          {cards[winner].name} usou {pending.strike.name}
        </div>
      )}
      <button
        type="button"
        onClick={onNext}
        className="arcade-btn duel-title mt-1 min-h-[48px] w-full max-w-[260px] rounded-xl bg-emerald-500 text-2xl text-white hover:bg-emerald-400"
      >
        PRÓXIMO
      </button>
    </div>
  );
};

// ------------------------------------------------------------ menu do modo
const DuelMenu: React.FC<{
  difficultyLabel: string;
  difficultyColor: string;
  target: number;
  lives: number;
  best: number;
  album: string[];
  gems: number;
  hideTypes: boolean;
  showAlbum: boolean;
  onShowAlbum: (v: boolean) => void;
  onToggleHideTypes: () => void;
  onStart: (sub: DuelSub) => void;
  onExit: () => void;
  onHowTo: () => void;
  collectionCount: number;
  onOpenCollection: () => void;
  bossesBeaten: string[];
}> = ({ onHowTo, bossesBeaten, collectionCount, onOpenCollection, difficultyLabel, difficultyColor, target, lives, best, album, gems, hideTypes, showAlbum, onShowAlbum, onToggleHideTypes, onStart, onExit }) => {
  const found = ALBUM_ENCOUNTERS.filter((e) => album.includes(e.id)).length;
  return (
    <div className="duel-bg relative flex h-full w-full flex-col">
      <header className="flex items-center gap-3 border-b-3 border-[#090d16] bg-[#131b31] px-3 py-2.5">
        <button
          type="button"
          onClick={onExit}
          aria-label="Voltar"
          className="arcade-btn flex h-10 w-10 items-center justify-center rounded-lg bg-[#1e293b] text-white"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="flex-1">
          <h1 className="duel-title text-2xl leading-none text-amber-300">DUELO DE CARTAS</h1>
          <div className="text-[11px] font-bold" style={{ color: difficultyColor }}>
            Dificuldade {difficultyLabel} · {lives} vidas
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            audioEngine.playUiClick();
            onHowTo();
          }}
          className="arcade-btn rounded-lg bg-cyan-400 px-2.5 py-2 text-[11px] font-extrabold text-slate-950"
        >
          COMO JOGAR
        </button>
      </header>

      <div className="scrollable-y arcade-scroll flex-1 overflow-y-auto px-3 py-3">
        {/* Regras em desenho */}
        <section className="arcade-box rounded-xl bg-[#131b31] p-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            {(['pedra', 'tesoura', 'papel'] as RpsType[]).map((t) => (
              <div key={t} className="flex flex-col items-center gap-1">
                <div className="flex items-center gap-1">
                  <RpsIcon type={t} size={34} />
                </div>
                <span className="duel-title text-base leading-none" style={{ color: RPS_COLOR[t] }}>
                  {RPS_LABEL[t]}
                </span>
                <span className="text-[10px] font-bold text-slate-300">
                  {RPS_VERB[t]} {RPS_LABEL[RPS_BEATS[t]].toLowerCase()}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-center text-[11px] font-semibold text-slate-400">
            Mesmo tipo? Vence quem tem mais estrelas.
          </p>
        </section>

        <div className="mt-3 grid gap-2.5">
          <button
            type="button"
            onClick={() => onStart('campaign')}
            className="arcade-btn flex items-center gap-3 rounded-xl bg-amber-400 p-3 text-left text-slate-950 hover:bg-amber-300"
          >
            <Flag className="h-7 w-7 shrink-0" />
            <div>
              <div className="duel-title text-2xl leading-none">CAMPANHA</div>
              <div className="text-xs font-bold">Derrote {target} inimigos acertando quem vence</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onStart('endless')}
            className="arcade-btn flex items-center gap-3 rounded-xl bg-violet-500 p-3 text-left text-white hover:bg-violet-400"
          >
            <InfinityIcon className="h-7 w-7 shrink-0" />
            <div>
              <div className="duel-title text-2xl leading-none">INFINITO</div>
              <div className="text-xs font-bold">Até as vidas acabarem · Recorde: {best}</div>
            </div>
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleHideTypes}
          className="arcade-btn mt-3 flex w-full items-center justify-between gap-2 rounded-xl bg-[#1e293b] p-3 text-left text-white"
        >
          <span className="flex items-center gap-2">
            {hideTypes ? <EyeOff className="h-5 w-5 text-rose-300" /> : <Eye className="h-5 w-5 text-emerald-300" />}
            <span>
              <span className="block text-sm font-extrabold">{hideTypes ? 'Tipos escondidos' : 'Tipos à mostra'}</span>
              <span className="block text-[11px] text-slate-400">
                {hideTypes ? 'Jogue sem ver pedra, papel ou tesoura (ouro ×1,5)' : 'As cartas mostram pedra, papel ou tesoura'}
              </span>
            </span>
          </span>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${hideTypes ? 'bg-rose-500' : 'bg-emerald-500 text-slate-950'}`}>
            {hideTypes ? 'DESAFIO' : 'NORMAL'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenCollection}
          className="arcade-btn mt-3 flex w-full items-center justify-between rounded-xl bg-[#1e293b] p-3 text-left text-white"
        >
          <span className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-cyan-300" />
            <span className="text-sm font-extrabold">Coleção de Cartas</span>
          </span>
          <span className="font-pixel text-[10px] text-cyan-300 tabular-nums">
            {collectionCount}/{DUEL_CARDS.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onShowAlbum(!showAlbum)}
          className="arcade-btn mt-3 flex w-full items-center justify-between rounded-xl bg-[#1e293b] p-3 text-left text-white"
        >
          <span className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-amber-300" />
            <span className="text-sm font-extrabold">Álbum de Encontros</span>
          </span>
          <span className="font-pixel text-[10px] text-amber-300 tabular-nums">
            {found}/{ALBUM_ENCOUNTERS.length}
          </span>
        </button>
        {showAlbum && (
          <div className="mt-2 grid grid-cols-2 gap-1.5 pb-2">
            {ALBUM_ENCOUNTERS.map((e) => {
              const ok = album.includes(e.id);
              const a = DUEL_MAP[e.a] ?? { name: '' };
              const b = e.b === '*' ? null : DUEL_MAP[e.b];
              return (
                <div key={e.id} className={`rounded-lg border-2 border-[#090d16] p-2 ${ok ? 'bg-[#22305a]' : 'bg-[#0f172a]'}`}>
                  <div className={`duel-title text-sm leading-tight ${ok ? 'text-amber-300' : 'text-slate-600'}`}>
                    {ok ? e.title : '???'}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-400">
                    {!ok
                      ? 'Ainda não encontrado'
                      : e.id === 'espelho'
                        ? 'Duas versões do mesmo personagem'
                        : `${a.name} x ${b ? b.name : 'qualquer um'}`}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-3 rounded-xl border-2 border-[#090d16] bg-[#131b31] p-3">
          <div className="text-center text-[11px] font-bold text-slate-300">Galeria de Chefes</div>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {BOSSES.map((b) => {
              const ok = bossesBeaten.includes(b.id);
              return (
                <div key={b.id} className="text-center">
                  <div
                    className={`relative mx-auto aspect-[4/5] w-full overflow-hidden rounded-lg border-3 ${ok ? '' : 'grayscale brightness-[0.3]'}`}
                    style={{ borderColor: ok ? b.color : '#334155' }}
                  >
                    <CardArt card={DUEL_MAP[b.id]} />
                  </div>
                  <div className={`mt-0.5 text-[9px] font-extrabold leading-tight ${ok ? 'text-amber-300' : 'text-slate-500'}`}>
                    {ok ? 'DERROTADO' : b.name}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-3 rounded-xl border-2 border-[#090d16] bg-[#131b31] p-3 text-center">
          <div className="text-[11px] font-bold text-slate-300">Joias do Infinito (vença o Thanos)</div>
          <div className="mt-1.5 flex justify-center gap-1.5">
            {['#a855f7', '#3b82f6', '#ef4444', '#facc15', '#f97316', '#22c55e'].map((c, i) => (
              <span
                key={c}
                className="h-5 w-4 rotate-45 rounded-sm border-2 border-[#090d16]"
                style={{ background: i < gems ? c : '#1e293b' }}
              />
            ))}
          </div>
        </div>
        <p className="mt-3 pb-4 text-center text-[11px] text-slate-500">{DUEL_CARDS.length} cartas: 26 personagens e 12 capangas, cada um em 3 versões</p>
      </div>
    </div>
  );
};
