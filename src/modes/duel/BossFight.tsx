// Luta contra o chefe final do Duelo.
// Base: o chefe tem um tipo (pedra/papel/tesoura) e embaixo aparecem 3 heróis, um de cada tipo.
// Quem vence o tipo do chefe tira 1 bloco de vida; mesmo tipo bloqueia; o outro leva o golpe (perde 1 coração).
// Cada chefe muda a base:
//   Coringa  (cups)  : os heróis viram de costas e são embaralhados — siga a carta certa.
//   Lex      (armor) : primeiro quebre as 3 partes da armadura (cada uma tem um tipo).
//   Destino  (bots)  : 3 Destinos; só o de olhos brilhando é o verdadeiro.
//   Darkseid (omega) : uma mira fecha sobre um herói; quando o raio dispara, a carta é destruída.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Heart, Skull } from 'lucide-react';
import { CHARACTER_MAP } from '../../data/characters';
import {
  BOSS_HP,
  BOSS_MAP,
  DUEL_CARDS,
  DUEL_MAP,
  DuelCard,
  RPS_COLOR,
  RPS_LABEL,
  RpsType,
  Strike,
  bossClash,
} from '../../data/duel';
import { audioEngine } from '../../engine/audio';
import { playUltCinematic } from '../../engine/cinematic';
import { IMPACT, STRIKE_END, StrikeAnimator } from '../../engine/strikeFx';
import { ComicBurst, burstShapeFor } from '../../components/ComicBurst';
import { CardArt } from './CardArt';
import { RpsIcon } from './DuelArt';

export interface BossResult {
  won: boolean;
  lives: number;
  coins: number;
}

interface BossFightProps {
  bossId: string;
  difficulty: string;
  lives: number;
  maxLives: number;
  hideTypes: boolean;
  vibrate: boolean;
  rewardMult: number;
  onEnd: (r: BossResult) => void;
}

const TYPES: RpsType[] = ['pedra', 'papel', 'tesoura'];
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const shuffle = <T,>(a: T[]): T[] => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

// Quanto mais difícil, mais rápido e mais vezes.
const LEVEL: Record<string, number> = { easy: 0, normal: 1, hard: 2, multiverse: 3, insane: 4 };

/** Um herói (não capanga, não o chefe) de cada tipo, sem repetir personagem. */
function heroOptions(bossId: string): string[] {
  const used = new Set<string>([bossId]);
  return shuffle(TYPES).map((t) => {
    const pool = DUEL_CARDS.filter((c) => c.rps === t && c.side === 'hero' && !used.has(c.base));
    const c = pick(pool.length ? pool : DUEL_CARDS.filter((x) => x.rps === t && !used.has(x.base)));
    used.add(c.base);
    return c.id;
  });
}

function vib(on: boolean, p: number | number[]) {
  if (!on) return;
  try {
    navigator.vibrate?.(p);
  } catch {
    // sem vibração
  }
}

type Phase = 'intro' | 'setup' | 'choose' | 'strike' | 'msg' | 'done';

interface Doom {
  type: RpsType;
  real: boolean;
}

export const BossFight: React.FC<BossFightProps> = ({ bossId, difficulty, lives: startLives, maxLives, hideTypes, vibrate, rewardMult, onEnd }) => {
  const boss = BOSS_MAP[bossId];
  const bossCard = DUEL_MAP[bossId];
  const level = LEVEL[difficulty] ?? 1;
  const maxHp = BOSS_HP[difficulty] ?? 5;

  const [phase, setPhase] = useState<Phase>('intro');
  const [hp, setHp] = useState(maxHp);
  const [lives, setLives] = useState(startLives);
  const [coins, setCoins] = useState(0);
  const [fury, setFury] = useState(false);
  const [bossType, setBossType] = useState<RpsType>('pedra');
  const [options, setOptions] = useState<string[]>([]);
  const [order, setOrder] = useState<number[]>([0, 1, 2]); // posição de cada opção (copos)
  const [faceDown, setFaceDown] = useState(false);
  const [destroyed, setDestroyed] = useState<number[]>([]);
  const [target, setTarget] = useState<{ idx: number; ms: number; key: number } | null>(null);
  const [dooms, setDooms] = useState<Doom[]>([]);
  const [armor, setArmor] = useState<{ type: RpsType; broken: boolean }[]>([]);
  const [message, setMessage] = useState('');
  const [burst, setBurst] = useState<{ word: string; color: string; shape: ReturnType<typeof burstShapeFor>; x: number; y: number; key: number } | null>(null);
  const [hitCard, setHitCard] = useState<number | null>(null);
  const [bossHit, setBossHit] = useState(0);
  const [transform, setTransform] = useState(0);

  // Valores lidos por callbacks atrasados (setTimeout/raf): sempre o atual.
  const bossTypeRef = useRef<RpsType>('pedra');
  const vibRef = useRef(vibrate);
  vibRef.current = vibrate;
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;

  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const arenaRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bossRef = useRef<HTMLDivElement>(null);
  const slotRefs = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const rafRef = useRef(0);
  const state = useRef({ hp: maxHp, lives: startLives, coins: 0, fury: false, armor: [] as { type: RpsType; broken: boolean }[] });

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
  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const center = (el: HTMLElement | null) => {
    const a = arenaRef.current!.getBoundingClientRect();
    const b = el!.getBoundingClientRect();
    return { x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height / 2, w: b.width, h: b.height };
  };

  /** Anima um golpe de um ponto a outro e chama onImpact no impacto. */
  const animateStrike = (strike: Strike, from: HTMLElement | null, to: HTMLElement | null, onImpact: () => void, onDone: () => void) => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const arena = arenaRef.current!;
    const dpr = canvas.width / Math.max(1, arena.clientWidth);
    const f = center(from);
    const t = center(to);
    const anim = new StrikeAnimator(strike, f, t, Math.min(f.w, t.w), Math.min(f.h, t.h));
    const start = performance.now();
    let impacted = false;
    audioEngine.playStrikeCharge();
    window.setTimeout(() => audioEngine.playStrikeLaunch(strike.kind), 320);
    const frame = (now: number) => {
      const el = now - start;
      if (!impacted && el >= IMPACT) {
        impacted = true;
        onImpact();
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      anim.draw(ctx, Math.min(el, STRIKE_END), arena.clientWidth, arena.clientHeight);
      if (el < STRIKE_END) rafRef.current = requestAnimationFrame(frame);
      else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        onDone();
      }
    };
    rafRef.current = requestAnimationFrame(frame);
  };

  // ------------------------------------------------------------ rodada nova
  const newRound = () => {
    const s = state.current;
    setDestroyed([]);
    targetKeyRef.current = 0;
    setTarget(null);
    setHitCard(null);
    setFaceDown(false);
    setOrder([0, 1, 2]);
    setMessage('');

    let type: RpsType = pick(TYPES);
    if (boss.mechanic === 'armor') {
      const piece = s.armor.find((p) => !p.broken);
      if (piece) type = piece.type;
    }
    if (boss.mechanic === 'bots') {
      const types = shuffle(TYPES);
      const realIdx = Math.floor(Math.random() * 3);
      setDooms(types.map((t, i) => ({ type: t, real: i === realIdx })));
      type = types[realIdx];
    }
    setBossType(type);
    bossTypeRef.current = type;
    setTransform((k) => k + 1);
    audioEngine.playEncounterSting();
    const opts = heroOptions(bossId);
    setOptions(opts);
    setPhase('setup');

    if (boss.mechanic === 'cups') {
      // mostra, vira e embaralha
      const show = 1400 - level * 150;
      const swaps = 2 + level + (s.fury ? 2 : 0);
      const swapMs = Math.max(260, 520 - level * 60 - (s.fury ? 80 : 0));
      setMessage('Olhe bem...');
      later(() => {
        setFaceDown(true);
        audioEngine.playCardFlyOff();
        setMessage('HA HA HA! Siga a carta certa!');
        let ord = [0, 1, 2];
        for (let i = 0; i < swaps; i++) {
          later(() => {
            const a = Math.floor(Math.random() * 3);
            const b = (a + 1 + Math.floor(Math.random() * 2)) % 3;
            ord = [...ord];
            [ord[a], ord[b]] = [ord[b], ord[a]];
            setOrder(ord);
            audioEngine.playCapsuleTick(i);
          }, 350 + i * swapMs);
        }
        later(() => {
          setMessage('Onde está o herói que vence?');
          setPhase('choose');
        }, 350 + swaps * swapMs + 200);
      }, show);
      return;
    }

    later(() => {
      setPhase('choose');
      setMessage(
        boss.mechanic === 'bots'
          ? 'Qual é o Destino de verdade?'
          : boss.mechanic === 'armor' && s.armor.some((p) => !p.broken)
            ? 'Quebre a parte que está piscando!'
            : 'Qual herói vence?',
      );
      if (boss.mechanic === 'omega') aimOmega(opts, []);
    }, 700);
  };

  // Darkseid: mira um herói; quando o tempo acaba, o raio destrói a carta.
  const aimOmega = (opts: string[], gone: number[]) => {
    const alive = [0, 1, 2].filter((i) => !gone.includes(i));
    if (alive.length === 0) return;
    const idx = pick(alive);
    const ms = Math.max(1600, 5000 - level * 700 - (state.current.fury ? 700 : 0));
    const key = Date.now();
    targetKeyRef.current = key;
    setTarget({ idx, ms, key });
    later(() => {
      if (targetKeyRef.current !== key) return; // já escolheu antes do raio
      targetKeyRef.current = 0;
      setTarget(null);
      fireOmega(opts, gone, idx);
    }, ms);
  };

  const targetKeyRef = useRef(0);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const fireOmega = (opts: string[], gone: number[], idx: number) => {
    if (phaseRef.current !== 'choose') return;
    const strike = DUEL_MAP['darkseid'].strikes[0];
    setPhase('strike');
    animateStrike(
      strike,
      bossRef.current,
      slotRefs[idx].current,
      () => {
        audioEngine.playStrikeImpact(1);
        vib(vibRef.current, 60);
        setHitCard(idx);
      },
      () => {
        const nowGone = [...gone, idx];
        setDestroyed(nowGone);
        const correct = bossClash(DUEL_MAP[opts[idx]].rps, bossTypeRef.current) === 'hit';
        if (correct) {
          loseLife('O raio destruiu o herói certo!');
          return;
        }
        setPhase('choose');
        setHitCard(null);
        aimOmega(opts, nowGone);
      },
    );
  };

  // ------------------------------------------------------------ início
  useEffect(() => {
    // cut-scene com o rosto do chefe, depois a primeira rodada
    const s = state.current;
    if (boss.mechanic === 'armor') {
      s.armor = shuffle(TYPES).map((t) => ({ type: t, broken: false }));
      setArmor(s.armor);
    }
    const char = CHARACTER_MAP[bossId];
    later(() => {
      playUltCinematic(char, () => later(() => newRound(), 200));
    }, 1600);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ------------------------------------------------------------ escolha
  const choose = (i: number) => {
    if (phase !== 'choose' || destroyed.includes(i)) return;
    targetKeyRef.current = 0;
    setTarget(null);
    const hero = DUEL_MAP[options[i]];
    const result = bossClash(hero.rps, bossType);
    setPhase('strike');
    setFaceDown(false);

    if (result === 'hit') {
      const strike = pick(hero.strikes);
      animateStrike(
        strike,
        slotRefs[i].current,
        bossRef.current,
        () => {
          audioEngine.playStrikeImpact(1.2);
          vib(vibRef.current, [70, 30, 50]);
          setBossHit((k) => k + 1);
          const b = center(bossRef.current);
          setBurst({ word: strike.word, color: strike.color, shape: burstShapeFor(strike.kind), x: b.x, y: b.y, key: Date.now() });
        },
        () => damageBoss(hero),
      );
      return;
    }
    if (result === 'block') {
      audioEngine.playStrikeImpact(0.6);
      const b = center(bossRef.current);
      setBurst({ word: 'BLOQUEOU!', color: '#38bdf8', shape: 'crack', x: b.x, y: b.y, key: Date.now() });
      setMessage(`Os dois são ${RPS_LABEL[hero.rps]}: empate!`);
      later(() => newRound(), 1300);
      return;
    }
    // errou: o chefe ataca o herói
    const strike = pick(bossCard.strikes);
    animateStrike(
      strike,
      bossRef.current,
      slotRefs[i].current,
      () => {
        audioEngine.playStrikeImpact(1);
        vib(vibRef.current, 80);
        setHitCard(i);
        const c = center(slotRefs[i].current);
        setBurst({ word: strike.word, color: strike.color, shape: burstShapeFor(strike.kind), x: c.x, y: c.y, key: Date.now() });
      },
      () => loseLife(`${RPS_LABEL[bossType]} vence ${RPS_LABEL[hero.rps]}!`),
    );
  };

  const damageBoss = (hero: DuelCard) => {
    const s = state.current;
    let text = 'ACERTOU!';
    if (boss.mechanic === 'armor' && s.armor.some((p) => !p.broken)) {
      const piece = s.armor.find((p) => !p.broken)!;
      piece.broken = true;
      setArmor([...s.armor]);
      text = s.armor.every((p) => p.broken) ? 'ARMADURA QUEBRADA!' : 'Uma parte quebrou!';
    }
    s.hp -= 1;
    s.coins += Math.round(5 * rewardMult);
    setHp(s.hp);
    setCoins(s.coins);
    audioEngine.playCorrect();
    if (s.hp <= 0) {
      setMessage('CHEFE DERROTADO!');
      setPhase('done');
      s.coins += Math.round(80 * rewardMult);
      setCoins(s.coins);
      const heroChar = CHARACTER_MAP[hero.base];
      later(() => {
        if (heroChar) playUltCinematic(heroChar, () => later(() => finish(true), 300));
        else finish(true);
      }, 600);
      return;
    }
    if (!s.fury && s.hp <= Math.floor(maxHp / 2)) {
      s.fury = true;
      setFury(true);
      text = 'FÚRIA! Agora ele está mais rápido!';
      vib(vibRef.current, [90, 40, 90]);
    }
    setMessage(text);
    setPhase('msg');
    later(() => newRound(), 1100);
  };

  const loseLife = (text: string) => {
    const s = state.current;
    s.lives -= 1;
    setLives(s.lives);
    audioEngine.playWrong();
    setMessage(text);
    setPhase('msg');
    if (s.lives <= 0) {
      later(() => finish(false), 1200);
      return;
    }
    later(() => newRound(), 1300);
  };

  const finish = (won: boolean) => {
    const s = state.current;
    onEndRef.current({ won, lives: s.lives, coins: s.coins });
  };

  // ------------------------------------------------------------ tela
  const correctIdx = options.findIndex((id) => bossClash(DUEL_MAP[id].rps, bossType) === 'hit');
  const showTypes = !hideTypes;

  return (
    <div className={`boss-bg relative flex h-full w-full flex-col overflow-hidden ${fury ? 'fury' : ''}`} style={{ ['--boss' as string]: boss.color }}>
      <header className="z-20 flex items-center justify-between gap-2 border-b-3 border-[#090d16] bg-[#131b31]/95 px-3 py-2">
        <div className="flex items-center gap-0.5">
          {Array.from({ length: maxLives }).map((_, i) => (
            <Heart key={i} className={`h-5 w-5 ${i < lives ? 'fill-rose-500 text-rose-300' : 'text-slate-600'}`} />
          ))}
        </div>
        <div className="duel-title text-lg leading-none text-white">{boss.name}</div>
        <div className="font-pixel text-[10px] text-amber-300 tabular-nums">+{coins}</div>
      </header>

      <div ref={arenaRef} className="relative flex flex-1 flex-col items-center px-3 pt-3">
        {/* Vida do chefe em blocos */}
        <div className="flex w-full max-w-[320px] items-center gap-1">
          <Skull className="h-5 w-5 shrink-0" style={{ color: boss.color }} />
          {Array.from({ length: maxHp }).map((_, i) => (
            <span key={i} className={`boss-hp h-4 flex-1 rounded-sm border-2 border-[#090d16] ${i < hp ? 'on' : ''}`} />
          ))}
        </div>

        {/* Chefe */}
        <div className="relative mt-3 flex items-start justify-center gap-2">
          {boss.mechanic === 'bots' && phase !== 'intro' ? (
            <div className="flex gap-2">
              {dooms.map((d, i) => (
                <div key={`${transform}-${i}`} ref={d.real ? bossRef : undefined} className={`doom-bot ${d.real ? 'real' : ''} ${fury ? 'quick' : ''}`}>
                  <div className="relative aspect-[4/5] w-[88px] overflow-hidden rounded-lg border-3 border-[#090d16]">
                    <CardArt card={bossCard} />
                    <span className="doom-eyes" />
                  </div>
                  <div className="mt-1 flex items-center justify-center gap-1 rounded-md border-2 border-[#090d16] py-0.5" style={{ background: RPS_COLOR[d.type] }}>
                    <RpsIcon type={d.type} size={18} />
                    <span className="duel-title text-sm leading-none text-white">{RPS_LABEL[d.type]}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div ref={bossRef} key={bossHit} className={`boss-card ${bossHit ? 'hit' : ''}`}>
              <div className="relative aspect-[4/5] w-[150px] overflow-hidden rounded-xl border-4 border-[#090d16]">
                <CardArt card={bossCard} />
                {boss.mechanic === 'armor' && (
                  <div className="absolute inset-x-1 bottom-1 flex justify-between">
                    {armor.map((p, i) => (
                      <span
                        key={i}
                        className={`armor-piece ${p.broken ? 'broken' : ''} ${!p.broken && armor.findIndex((x) => !x.broken) === i ? 'current' : ''}`}
                        style={{ background: p.broken ? '#334155' : RPS_COLOR[p.type] }}
                      >
                        <RpsIcon type={p.type} size={20} />
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {phase !== 'intro' && (
                <div key={transform} className="boss-type mt-1.5 flex items-center justify-center gap-1 rounded-lg border-3 border-[#090d16] py-1" style={{ background: RPS_COLOR[bossType] }}>
                  <RpsIcon type={bossType} size={26} />
                  <span className="duel-title text-xl leading-none text-white" style={{ textShadow: '2px 2px 0 #0b1020' }}>
                    {RPS_LABEL[bossType]}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mt-2 min-h-[44px] px-2 text-center">
          {phase === 'intro' ? (
            <>
              <div className="duel-title text-3xl text-rose-400">CHEFE FINAL!</div>
              <div className="text-xs font-bold text-slate-200">{boss.howTo}</div>
            </>
          ) : (
            <div key={message} className="boss-msg duel-title text-xl text-amber-300">{message}</div>
          )}
        </div>

        {/* 3 heróis */}
        <div className="relative mt-auto mb-4 h-[188px] w-full max-w-[380px]">
          {options.map((id, i) => {
            const card = DUEL_MAP[id];
            const pos = order.indexOf(i);
            const gone = destroyed.includes(i);
            const aimed = target?.idx === i;
            return (
              <div
                key={`${transform}-${i}`}
                ref={slotRefs[i]}
                className={`boss-option ${gone ? 'gone' : ''} ${hitCard === i ? 'hurt' : ''}`}
                style={{ left: `${pos * 33.33}%` }}
              >
                <button
                  type="button"
                  disabled={phase !== 'choose' || gone}
                  onClick={() => choose(i)}
                  className={`duel-card relative w-full overflow-hidden rounded-xl text-left ${faceDown ? 'face-down' : ''} ${phase === 'choose' && !gone ? 'pickable-opt' : ''}`}
                  style={{ ['--type' as string]: showTypes && !faceDown ? RPS_COLOR[card.rps] : '#64748b' }}
                >
                  {faceDown ? (
                    <div className="card-back flex aspect-[4/6] items-center justify-center">
                      <span className="duel-title text-4xl text-amber-300">?</span>
                    </div>
                  ) : (
                    <>
                      <div className="truncate px-1 pt-0.5 text-[10px] font-extrabold text-white">{card.name}</div>
                      <div className="relative mx-1 aspect-[4/5] overflow-hidden rounded-md border-2 border-[#090d16]">
                        <CardArt card={card} />
                      </div>
                      <div
                        className="m-1 flex items-center justify-center gap-0.5 rounded border-2 border-[#090d16] py-0.5"
                        style={{ background: showTypes ? RPS_COLOR[card.rps] : '#334155' }}
                      >
                        <RpsIcon type={showTypes ? card.rps : null} size={18} />
                        <span className="duel-title text-sm leading-none text-white">{showTypes ? RPS_LABEL[card.rps] : '???'}</span>
                      </div>
                    </>
                  )}
                </button>
                {aimed && (
                  <div key={target!.key} className="omega-reticle" style={{ animationDuration: `${target!.ms}ms` }}>
                    <span />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-20" />
        {burst && <ComicBurst key={burst.key} word={burst.word} color={burst.color} shape={burst.shape} x={burst.x} y={burst.y} rot={-8} />}
        {/* dica para quem está aprendendo: no Fácil o herói certo pisca depois de um tempo */}
        {difficulty === 'easy' && phase === 'choose' && correctIdx >= 0 && !faceDown && boss.mechanic !== 'cups' && (
          <HintPulse slot={slotRefs[correctIdx]} />
        )}
      </div>
    </div>
  );
};

/** No Fácil, depois de 6 segundos parado, o herói certo dá uma piscada de ajuda. */
const HintPulse: React.FC<{ slot: React.RefObject<HTMLDivElement | null> }> = ({ slot }) => {
  useEffect(() => {
    const t = window.setTimeout(() => slot.current?.classList.add('hint'), 6000);
    const el = slot.current;
    return () => {
      window.clearTimeout(t);
      el?.classList.remove('hint');
    };
  }, [slot]);
  return null;
};

