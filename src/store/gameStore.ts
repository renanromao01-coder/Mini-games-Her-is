import { CHARACTERS, CHARACTER_MAP, DifficultyId, DIFFICULTY_MAP, GameModeId, getScaledStats } from '../data/characters';

const SAVE_KEY = 'mvdc_multiverse_arcade_save_v1';

export const INITIAL_UNLOCKED = ['ironman', 'hulk', 'batman', 'flash'];
export const CAPSULE_COST = 100;

export interface SaveState {
  coins: number;
  unlocked: string[];
  levels: Record<string, number>;
  activeId: string;
  difficulty: DifficultyId;
  muted: boolean;
  highScores: Record<GameModeId, number>;
  vibrate: boolean;
  duelBest: number; // recorde do Duelo Infinito
  duelWins: number; // campanhas do Duelo vencidas
  duelAlbum: string[]; // encontros temáticos descobertos
  duelGems: number; // Joias do Infinito (0 a 5)
  duelHideTypes: boolean;
  tutorialsSeen: string[]; // modos cujo tutorial já foi visto
  duelSeen: string[]; // coleção: cartas do Duelo que já apareceram
  duelShiny: string[]; // coleção: cartas que já apareceram brilhantes
  duelBosses: string[]; // chefes do Duelo já derrotados
  trunfoWins: number; // partidas de Super Trunfo vencidas
}

export interface CapsuleResult {
  charId: string;
  isNew: boolean;
  newLevel: number;
  refundedCoins: number;
}

const DEFAULT_SAVE: SaveState = {
  coins: 200,
  unlocked: [...INITIAL_UNLOCKED],
  levels: Object.fromEntries(INITIAL_UNLOCKED.map((id) => [id, 1])),
  activeId: 'ironman',
  difficulty: 'normal',
  muted: false,
  highScores: {
    tap_smash: 0,
    tower_defense: 0,
    bullet_heaven: 0,
    battle_push: 0,
    slingshot: 0,
    rescue: 0,
  },
  vibrate: true,
  duelBest: 0,
  duelWins: 0,
  duelAlbum: [],
  duelGems: 0,
  duelHideTypes: false,
  tutorialsSeen: [],
  duelSeen: [],
  duelShiny: [],
  duelBosses: [],
  trunfoWins: 0,
};

const freshSave = (): SaveState => ({
  ...DEFAULT_SAVE,
  levels: { ...DEFAULT_SAVE.levels },
  highScores: { ...DEFAULT_SAVE.highScores },
  duelAlbum: [],
  tutorialsSeen: [],
  duelSeen: [],
  duelShiny: [],
  duelBosses: [],
});

const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);

export function loadSaveState(): SaveState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return freshSave();
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const unlocked = Array.isArray(parsed.unlocked) && parsed.unlocked.length > 0
      ? parsed.unlocked.filter((id) => Boolean(CHARACTER_MAP[id]))
      : [...INITIAL_UNLOCKED];
    const levels: Record<string, number> = { ...DEFAULT_SAVE.levels, ...(parsed.levels || {}) };
    unlocked.forEach((id) => {
      if (!levels[id]) levels[id] = 1;
    });
    const activeId = parsed.activeId && unlocked.includes(parsed.activeId) ? parsed.activeId : unlocked[0];
    const difficulty: DifficultyId =
      parsed.difficulty && DIFFICULTY_MAP[parsed.difficulty] ? parsed.difficulty : 'normal';
    return {
      coins: typeof parsed.coins === 'number' && !Number.isNaN(parsed.coins) ? Math.max(0, Math.floor(parsed.coins)) : 200,
      unlocked,
      levels,
      activeId,
      difficulty,
      muted: Boolean(parsed.muted),
      highScores: {
        ...DEFAULT_SAVE.highScores,
        ...(parsed.highScores || {}),
      },
      vibrate: parsed.vibrate !== false,
      duelBest: num(parsed.duelBest),
      duelWins: num(parsed.duelWins),
      duelAlbum: Array.isArray(parsed.duelAlbum) ? parsed.duelAlbum.filter((x) => typeof x === 'string') : [],
      duelGems: Math.min(5, num(parsed.duelGems)),
      duelHideTypes: Boolean(parsed.duelHideTypes),
      tutorialsSeen: strList(parsed.tutorialsSeen),
      duelSeen: strList(parsed.duelSeen),
      duelShiny: strList(parsed.duelShiny),
      duelBosses: strList(parsed.duelBosses),
      trunfoWins: num(parsed.trunfoWins),
    };
  } catch {
    return freshSave();
  }
}

export function persistSaveState(state: SaveState) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage issues
  }
}

export function rollMultiverseCapsule(state: SaveState): { nextState: SaveState; result: CapsuleResult } | null {
  if (state.coins < CAPSULE_COST) return null;

  const locked = CHARACTERS.filter((c) => !state.unlocked.includes(c.id));
  const upgradeable = CHARACTERS.filter(
    (c) => state.unlocked.includes(c.id) && (state.levels[c.id] || 1) < 10,
  );

  // High chance (72%) to unlock a new hero if any remain locked — maximum dopamine!
  let chosen = CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)];
  if (locked.length > 0 && Math.random() < 0.72) {
    chosen = locked[Math.floor(Math.random() * locked.length)];
  } else if (upgradeable.length > 0 && Math.random() < 0.85) {
    chosen = upgradeable[Math.floor(Math.random() * upgradeable.length)];
  }

  const isNew = !state.unlocked.includes(chosen.id);
  const nextUnlocked = isNew ? [...state.unlocked, chosen.id] : [...state.unlocked];
  const currentLevel = state.levels[chosen.id] || 1;

  let newLevel = currentLevel;
  let refundedCoins = 0;

  if (isNew) {
    newLevel = 1;
  } else if (currentLevel < 10) {
    newLevel = currentLevel + 1;
  } else {
    refundedCoins = 60;
  }

  const nextLevels = { ...state.levels, [chosen.id]: newLevel };
  const nextState: SaveState = {
    ...state,
    coins: state.coins - CAPSULE_COST + refundedCoins,
    unlocked: nextUnlocked,
    levels: nextLevels,
  };

  return {
    nextState,
    result: {
      charId: chosen.id,
      isNew,
      newLevel,
      refundedCoins,
    },
  };
}

export function upgradeCharacter(state: SaveState, charId: string): SaveState | null {
  const char = CHARACTER_MAP[charId];
  if (!char || !state.unlocked.includes(charId)) return null;
  const currentLevel = state.levels[charId] || 1;
  if (currentLevel >= 10) return null;
  const { upgradeCost } = getScaledStats(char, currentLevel);
  if (state.coins < upgradeCost) return null;

  return {
    ...state,
    coins: state.coins - upgradeCost,
    levels: {
      ...state.levels,
      [charId]: currentLevel + 1,
    },
  };
}
