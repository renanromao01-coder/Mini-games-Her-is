import { CharacterDef, DifficultyId, GameModeId } from '../data/characters';

export interface ModeProps {
  activeChar: CharacterDef;
  activeLevel: number;
  unlockedChars: CharacterDef[];
  levels: Record<string, number>;
  difficulty: DifficultyId;
  onExit: () => void;
  onFinishRun: (mode: GameModeId, score: number, coinsEarned: number, victory: boolean) => void;
}
