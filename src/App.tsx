import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Coins,
  Volume2,
  VolumeX,
  Sparkles,
  Users,
  Play,
  Trophy,
  Zap,
  Shield,
  Crosshair,
  Compass,
  Hand,
  Vibrate,
  VibrateOff,
  Layers,
  LifeBuoy,
} from 'lucide-react';
import {
  CHARACTERS,
  CHARACTER_MAP,
  DIFFICULTIES,
  DifficultyId,
  DIFFICULTY_MAP,
  GAME_MODES,
  GameModeId,
  getScaledStats,
} from './data/characters';
import { audioEngine } from './engine/audio';
import { prefetchAllPortraits } from './engine/portraits';
import { getCharacterSpriteDataUrl, preloadCustomSprites } from './engine/sprites';
import {
  CAPSULE_COST,
  loadSaveState,
  persistSaveState,
  rollMultiverseCapsule,
  SaveState,
  upgradeCharacter,
} from './store/gameStore';
import { CharacterPortrait } from './components/CharacterPortrait';
import { CapsuleModal } from './components/CapsuleModal';
import { GalleryView } from './components/GalleryView';
import { TapSmashMode } from './modes/TapSmashMode';
import { TowerDefenseMode } from './modes/TowerDefenseMode';
import { BulletHeavenMode } from './modes/BulletHeavenMode';
import { BattlePushMode } from './modes/BattlePushMode';
import { SlingshotMode } from './modes/SlingshotMode';
import { RescueMode } from './modes/RescueMode';
import { DuelMode, DuelRunResult } from './modes/DuelMode';
import { TrunfoMode, TrunfoResult } from './modes/TrunfoMode';
import { COLLECTION_MILESTONES, COLLECTION_REWARD } from './modes/duel/Collection';
import { UltCutInHost } from './components/UltCutIn';
import { TutorialId, TutorialOverlay } from './components/Tutorial';
import { Mutator, rollRunMutator } from './engine/runDifficulty';
import { setHaptics } from './engine/haptics';
import { getPassive } from './data/passives';

type Screen = 'hub' | 'gallery' | 'duel' | 'trunfo' | GameModeId;

const MODE_ICONS: Record<GameModeId, React.ReactNode> = {
  tap_smash: <Hand className="h-5 w-5" />,
  tower_defense: <Shield className="h-5 w-5" />,
  bullet_heaven: <Compass className="h-5 w-5" />,
  battle_push: <Crosshair className="h-5 w-5" />,
  slingshot: <Zap className="h-5 w-5" />,
  rescue: <LifeBuoy className="h-5 w-5" />,
};

export default function App() {
  const [save, setSave] = useState<SaveState>(() => loadSaveState());
  const [screen, setScreen] = useState<Screen>('hub');
  const [capsuleOpen, setCapsuleOpen] = useState(false);
  // Tutorial aberto: { id, then } — then = modo que abre ao fechar (primeira vez)
  const [mutatorBanner, setMutatorBanner] = useState<{ m: Mutator; key: number } | null>(null);
  const [tutorial, setTutorial] = useState<{ id: TutorialId; then?: Screen } | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;

  // Sync audio mute + preload hybrid assets on boot
  useEffect(() => {
    audioEngine.setMuted(save.muted);
    preloadCustomSprites();
    prefetchAllPortraits();
  }, []);

  useEffect(() => {
    audioEngine.setMuted(save.muted);
    setHaptics(save.vibrate);
    persistSaveState(save);
  }, [save]);

  const activeChar = CHARACTER_MAP[save.activeId] || CHARACTERS[0];
  const activeLevel = save.levels[activeChar.id] || 1;
  const activeStats = getScaledStats(activeChar, activeLevel);
  const activePassive = getPassive(activeChar.id);
  const currentDiff = DIFFICULTY_MAP[save.difficulty] || DIFFICULTY_MAP.normal;

  const unlockedChars = useMemo(
    () => CHARACTERS.filter((c) => save.unlocked.includes(c.id)),
    [save.unlocked],
  );

  const handleToggleMute = () => {
    setSave((prev) => ({ ...prev, muted: !prev.muted }));
  };

  const handleSelectActive = (charId: string) => {
    setSave((prev) => ({ ...prev, activeId: charId }));
  };

  const handleSelectDifficulty = (difficulty: DifficultyId) => {
    audioEngine.playUiClick();
    setSave((prev) => ({ ...prev, difficulty }));
  };

  const handleUpgrade = (charId: string) => {
    setSave((prev) => upgradeCharacter(prev, charId) || prev);
  };

  const handleCapsulePull = () => {
    const res = rollMultiverseCapsule(save);
    if (!res) return null;
    setSave(res.nextState);
    return res.result;
  };

  // Must keep the same identity across renders: every mode restarts its game loop when
  // onFinishRun changes, and adding the coins re-renders App. Without useCallback the
  // victory/defeat screen vanished and a new run started in a loop.
  const handleFinishRun = useCallback((mode: GameModeId, score: number, coinsEarned: number) => {
    setSave((prev) => ({
      ...prev,
      coins: prev.coins + coinsEarned,
      highScores: {
        ...prev.highScores,
        [mode]: Math.max(prev.highScores[mode] || 0, score),
      },
    }));
  }, []);

  // Callbacks do Duelo: estáveis pelo mesmo motivo do handleFinishRun.
  const handleDuelEnd = useCallback((r: DuelRunResult) => {
    setSave((prev) => ({
      ...prev,
      coins: prev.coins + r.coins,
      duelBest: r.sub === 'endless' ? Math.max(prev.duelBest, r.defeated) : prev.duelBest,
      duelWins: prev.duelWins + (r.won ? 1 : 0),
    }));
  }, []);

  const handleDuelDiscover = useCallback((id: string) => {
    setSave((prev) => (prev.duelAlbum.includes(id) ? prev : { ...prev, duelAlbum: [...prev.duelAlbum, id] }));
  }, []);

  // Junta uma Joia do Infinito; devolve true quando completa as 6 (e zera).
  const handleDuelGem = useCallback(() => {
    const done = saveRef.current.duelGems + 1 >= 6;
    setSave((prev) => ({ ...prev, duelGems: done ? 0 : Math.min(5, prev.duelGems + 1) }));
    return done;
  }, []);

  // Coleção: registra as cartas vistas e paga +100 de ouro a cada marco (30, 60, 90).
  const handleDuelSee = useCallback((ids: string[], shinyIds: string[]) => {
    setSave((prev) => {
      const newIds = ids.filter((id) => !prev.duelSeen.includes(id));
      const newShiny = shinyIds.filter((id) => !prev.duelShiny.includes(id));
      if (newIds.length === 0 && newShiny.length === 0) return prev;
      const before = prev.duelSeen.length;
      const after = before + newIds.length;
      const reached = COLLECTION_MILESTONES.filter((m) => before < m && after >= m).length;
      return {
        ...prev,
        coins: prev.coins + reached * COLLECTION_REWARD,
        duelSeen: [...prev.duelSeen, ...newIds],
        duelShiny: [...prev.duelShiny, ...newShiny],
      };
    });
  }, []);

  const handleTrunfoEnd = useCallback((r: TrunfoResult) => {
    setSave((prev) => ({ ...prev, coins: prev.coins + r.coins, trunfoWins: prev.trunfoWins + (r.won ? 1 : 0) }));
  }, []);

  const handleBossDefeated = useCallback((id: string) => {
    setSave((prev) => (prev.duelBosses.includes(id) ? prev : { ...prev, duelBosses: [...prev.duelBosses, id] }));
  }, []);

  const handleToggleVibrate = () => {
    setSave((prev) => {
      const next = !prev.vibrate;
      if (next) {
        try {
          navigator.vibrate?.(60);
        } catch {
          // sem vibração
        }
      }
      return { ...prev, vibrate: next };
    });
  };

  // Abre um modo arcade: no Insano sorteia o mutador da partida e mostra a faixa de aviso.
  const openArcade = (mode: GameModeId) => {
    const m = rollRunMutator(save.difficulty);
    if (m) {
      setMutatorBanner({ m, key: Date.now() });
      window.setTimeout(() => setMutatorBanner(null), 2600);
    }
    setScreen(mode);
  };

  const launchMode = (mode: GameModeId) => {
    audioEngine.playCharacterSound(activeChar.id, 'spawn');
    if (!save.tutorialsSeen.includes(mode)) {
      setTutorial({ id: mode, then: mode });
      return;
    }
    openArcade(mode);
  };

  const closeTutorial = () => {
    if (!tutorial) return;
    const { id, then } = tutorial;
    setSave((prev) => (prev.tutorialsSeen.includes(id) ? prev : { ...prev, tutorialsSeen: [...prev.tutorialsSeen, id] }));
    setTutorial(null);
    if (!then) return;
    if (then === 'duel' || then === 'trunfo' || then === 'hub' || then === 'gallery') setScreen(then);
    else openArcade(then);
  };

  const modeCommonProps = {
    activeChar,
    activeLevel,
    unlockedChars,
    levels: save.levels,
    difficulty: save.difficulty,
    onExit: () => {
      audioEngine.playUiClick();
      setScreen('hub');
    },
    onFinishRun: handleFinishRun,
  };

  return (
    <div className="flex h-[100dvh] w-full items-center justify-center bg-[#050811] sm:p-3">
      {/* Mobile Portrait 9:16 Cabinet Frame (100dvh full-bleed on phone, centered 9:16 on desktop) */}
      <main className="relative flex h-full w-full max-w-[440px] flex-col overflow-hidden bg-[#0c1222] sm:h-[min(94dvh,840px)] sm:aspect-[9/16] sm:w-auto sm:rounded-2xl sm:border-4 sm:border-[#1e293b] sm:shadow-[0_0_60px_rgba(0,0,0,0.85)]">
        {screen === 'hub' && (
          <div className="flex h-full w-full flex-col">
            {/* Compact Arcade Top Bar */}
            <header className="flex items-center justify-between gap-2 border-b-3 border-[#090d16] bg-[#131b31] px-3 py-2.5">
              <div className="min-w-0">
                <h1 className="font-pixel arcade-text-shadow truncate text-[11px] text-amber-300">
                  MARVEL vs DC
                </h1>
                <div className="text-[10px] font-bold tracking-wide text-cyan-300">
                  MULTIVERSE ARCADE
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <div className="flex items-center gap-1.5 rounded-lg border-2 border-[#090d16] bg-[#0a0f1f] px-2.5 py-1.5 text-xs font-bold text-amber-300 tabular-nums">
                  <Coins className="h-4 w-4 text-amber-400" />
                  <span>{save.coins}</span>
                </div>
                <button
                  type="button"
                  onClick={handleToggleVibrate}
                  aria-label={save.vibrate ? 'Desligar vibração' : 'Ligar vibração'}
                  className="arcade-btn flex h-10 w-10 items-center justify-center rounded-lg bg-[#1e293b] text-slate-100"
                >
                  {save.vibrate ? <Vibrate className="h-4 w-4 text-cyan-300" /> : <VibrateOff className="h-4 w-4 text-rose-400" />}
                </button>
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={save.muted ? 'Ativar som' : 'Silenciar som'}
                  className="arcade-btn flex h-10 w-10 items-center justify-center rounded-lg bg-[#1e293b] text-slate-100"
                >
                  {save.muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-cyan-300" />}
                </button>
              </div>
            </header>

            {/* Scrollable Hub Content */}
            <div className="scrollable-y arcade-scroll flex-1 overflow-y-auto px-3 py-3">
              {/* Active Hero Showcase */}
              <section className="arcade-box rounded-xl bg-gradient-to-br from-[#192442] to-[#11182d] p-3">
                <div className="flex items-center gap-3">
                  <div className="relative shrink-0">
                    <CharacterPortrait char={activeChar} className="h-20 w-20" />
                    <img
                      src={getCharacterSpriteDataUrl(activeChar.id)}
                      alt={activeChar.name}
                      className="pixel-render animate-float-pixel absolute -right-2 -bottom-2 h-11 w-11 rounded-md border-2 border-[#090d16] bg-[#0c1222] p-0.5"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-bold text-cyan-300">
                      {activeChar.universe === 'marvel' ? 'Marvel' : 'DC Comics'} ·{' '}
                      {activeChar.side === 'hero' ? 'Herói' : 'Vilão'} · Nv.{activeLevel}
                    </div>
                    <h2 className="mt-0.5 truncate text-base font-extrabold text-white">
                      {activeChar.name}
                    </h2>
                    <div className="mt-1.5 flex items-center gap-3 text-[11px] font-bold text-slate-300 tabular-nums">
                      <span className="text-emerald-300">HP {activeStats.hp}</span>
                      <span className="text-rose-300">DMG {activeStats.dmg}</span>
                      <span className="text-amber-300">VEL {activeStats.speed}</span>
                    </div>
                    <div className="mt-1 truncate text-[11px] text-slate-400">
                      Ult: {activeChar.ultTitle}
                    </div>
                    {activePassive.title && (
                      <div className="mt-0.5 text-[11px] leading-tight text-emerald-300">
                        <span className="font-extrabold">Passiva: {activePassive.title}</span>
                        <span className="text-slate-400"> · {activePassive.desc}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Primary Progression Actions: Capsule + Gallery */}
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      setCapsuleOpen(true);
                    }}
                    className="arcade-btn flex min-h-[46px] items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-2.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 whitespace-nowrap"
                  >
                    <Sparkles className="h-4 w-4 shrink-0" />
                    <span>CÁPSULA ({CAPSULE_COST})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      setScreen('gallery');
                    }}
                    className="arcade-btn flex min-h-[46px] items-center justify-center gap-1.5 rounded-lg bg-[#253459] px-2.5 py-2 text-xs font-extrabold text-white hover:bg-[#2f4270] whitespace-nowrap tabular-nums"
                  >
                    <Users className="h-4 w-4 shrink-0 text-cyan-300" />
                    <span>ELENCO ({save.unlocked.length}/26)</span>
                  </button>
                </div>
              </section>

              {/* Difficulty Selector */}
              <section className="mt-3.5">
                <div className="mb-1.5 flex items-center justify-between px-0.5">
                  <span className="font-pixel text-[9px] text-slate-200">DIFICULDADE</span>
                  <span
                    className="text-[11px] font-bold tabular-nums"
                    style={{ color: currentDiff.color }}
                  >
                    Recompensa ×{currentDiff.rewardMult.toFixed(1)}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {DIFFICULTIES.map((d) => {
                    const active = save.difficulty === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => handleSelectDifficulty(d.id)}
                        className={`min-h-[40px] rounded-lg border-2 px-0.5 py-1.5 text-[10px] font-extrabold transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[#090d16] text-slate-950 shadow-[0_3px_0_#090d16]'
                            : 'border-[#090d16] bg-[#151f38] text-slate-300 hover:text-white'
                        }`}
                        style={active ? { backgroundColor: d.color } : undefined}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Duelo de Cartas */}
              <section className="mt-4">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    if (!save.tutorialsSeen.includes('duel')) setTutorial({ id: 'duel', then: 'duel' });
                    else setScreen('duel');
                  }}
                  className="arcade-btn duel-bg relative flex w-full items-center gap-3 overflow-hidden rounded-xl p-3 text-left"
                >
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border-3 border-[#090d16] bg-amber-400 text-slate-950">
                    <Layers className="h-7 w-7" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="duel-title text-2xl leading-none text-amber-300">DUELO DE CARTAS</div>
                    <p className="mt-0.5 text-[11px] font-semibold text-slate-200">Pedra, papel e tesoura: quem vence?</p>
                    <div className="mt-1 flex gap-3 text-[10px] font-bold text-slate-400 tabular-nums">
                      <span>Campanha · Infinito</span>
                      {save.duelBest > 0 && (
                        <span className="flex items-center gap-1 text-cyan-300">
                          <Trophy className="h-3 w-3" />
                          {save.duelBest}
                        </span>
                      )}
                    </div>
                  </div>
                  <Play className="h-4 w-4 shrink-0 text-slate-300" />
                </button>
              </section>

              {/* Super Trunfo */}
              <section className="mt-2.5">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    if (!save.tutorialsSeen.includes('trunfo')) setTutorial({ id: 'trunfo', then: 'trunfo' });
                    else setScreen('trunfo');
                  }}
                  className="arcade-btn relative flex w-full items-center gap-3 overflow-hidden rounded-xl bg-gradient-to-r from-[#3b1d06] to-[#1c2747] p-3 text-left"
                >
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border-3 border-[#090d16] bg-orange-400 text-slate-950">
                    <Trophy className="h-7 w-7" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="duel-title text-2xl leading-none text-orange-300">SUPER TRUNFO</div>
                    <p className="mt-0.5 text-[11px] font-semibold text-slate-200">Escolha o número maior e leve a carta!</p>
                    <div className="mt-1 text-[10px] font-bold text-slate-400 tabular-nums">
                      {save.trunfoWins > 0 ? `${save.trunfoWins} vitórias` : 'Contra o computador'}
                    </div>
                  </div>
                  <Play className="h-4 w-4 shrink-0 text-slate-300" />
                </button>
              </section>

              {/* 5 Playable Touch Modes */}
              <section className="mt-4">
                <div className="mb-2 flex items-center justify-between px-0.5">
                  <h3 className="font-pixel text-[10px] text-slate-200">
                    {GAME_MODES.length} MODOS ARCADE
                  </h3>
                  <span className="text-[11px] font-semibold text-slate-400">
                    Com Chefe Final
                  </span>
                </div>

                <div className="space-y-2.5 pb-4">
                  {GAME_MODES.map((mode) => {
                    const best = save.highScores[mode.id] || 0;
                    return (
                      <div key={mode.id} className="relative">
                      <button
                        type="button"
                        onClick={() => launchMode(mode.id)}
                        className="arcade-btn flex w-full items-center gap-3 rounded-xl bg-[#151f38] p-3 pr-12 text-left hover:bg-[#1c294a]"
                      >
                        <div
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border-3 border-[#090d16] text-slate-950"
                          style={{ backgroundColor: mode.accent }}
                        >
                          {MODE_ICONS[mode.id]}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-extrabold text-white">
                              {mode.title}
                            </span>
                            <span className="shrink-0 text-[10px] font-bold text-rose-400 whitespace-nowrap">
                              {mode.bossName}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-300">
                            {mode.subtitle}
                          </p>
                          <div className="mt-1 flex items-center justify-between text-[10px] font-semibold text-slate-400">
                            <span>{mode.controls}</span>
                            {best > 0 ? (
                              <span className="flex items-center gap-1 text-cyan-300 tabular-nums">
                                <Trophy className="h-3 w-3" />
                                {best}
                              </span>
                            ) : (
                              <span className="text-amber-300 tabular-nums">
                                {mode.rewardHint} ×{currentDiff.rewardMult.toFixed(1)}
                              </span>
                            )}
                          </div>
                        </div>

                        <Play className="h-4 w-4 shrink-0 text-slate-300" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Como jogar ${mode.title}`}
                        onClick={() => {
                          audioEngine.playUiClick();
                          setTutorial({ id: mode.id });
                        }}
                        className="absolute right-2 bottom-2 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#090d16] bg-cyan-400 font-extrabold text-slate-950"
                      >
                        ?
                      </button>
                      </div>
                    );
                  })}
                </div>

              </section>
            </div>
          </div>
        )}

        {screen === 'gallery' && (
          <GalleryView
            save={save}
            onSelectActive={handleSelectActive}
            onUpgrade={handleUpgrade}
            onOpenCapsule={() => setCapsuleOpen(true)}
            onBack={() => setScreen('hub')}
          />
        )}

        {screen === 'tap_smash' && <TapSmashMode {...modeCommonProps} />}
        {screen === 'tower_defense' && <TowerDefenseMode {...modeCommonProps} />}
        {screen === 'bullet_heaven' && <BulletHeavenMode {...modeCommonProps} />}
        {screen === 'battle_push' && <BattlePushMode {...modeCommonProps} />}
        {screen === 'slingshot' && <SlingshotMode {...modeCommonProps} />}
        {screen === 'rescue' && <RescueMode {...modeCommonProps} />}
        {screen === 'trunfo' && (
          <TrunfoMode
            difficulty={save.difficulty}
            vibrate={save.vibrate}
            onRunEnd={handleTrunfoEnd}
            onExit={modeCommonProps.onExit}
            onHowTo={() => setTutorial({ id: 'trunfo' })}
          />
        )}
        {screen === 'duel' && (
          <DuelMode
            difficulty={save.difficulty}
            hideTypes={save.duelHideTypes}
            vibrate={save.vibrate}
            best={save.duelBest}
            album={save.duelAlbum}
            gems={save.duelGems}
            onToggleHideTypes={() => setSave((prev) => ({ ...prev, duelHideTypes: !prev.duelHideTypes }))}
            onDiscover={handleDuelDiscover}
            onGem={handleDuelGem}
            onRunEnd={handleDuelEnd}
            onExit={modeCommonProps.onExit}
            onHowTo={() => setTutorial({ id: 'duel' })}
            seen={save.duelSeen}
            shiny={save.duelShiny}
            onSeeCards={handleDuelSee}
            bossesBeaten={save.duelBosses}
            onBossDefeated={handleBossDefeated}
          />
        )}

        <UltCutInHost vibrate={save.vibrate} />

        {tutorial && <TutorialOverlay id={tutorial.id} onClose={closeTutorial} />}

        {mutatorBanner && (
          <div key={mutatorBanner.key} className="encounter-banner pointer-events-none absolute inset-x-0 top-[30%] z-[55]">
            <div className="encounter-stripe mutator">
              <span className="text-[11px] font-extrabold tracking-widest text-white">INSANO · MUTADOR</span>
              <span className="duel-title text-3xl text-white">{mutatorBanner.m.label}</span>
              <span className="text-xs font-bold text-white/90">{mutatorBanner.m.desc}</span>
            </div>
          </div>
        )}

        {capsuleOpen && (
          <CapsuleModal
            coins={save.coins}
            onPull={handleCapsulePull}
            onEquip={handleSelectActive}
            onClose={() => setCapsuleOpen(false)}
          />
        )}
      </main>
    </div>
  );
}
