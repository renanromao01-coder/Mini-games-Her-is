// Dificuldade da partida: a configuração da dificuldade + o mutador sorteado (só no Insano).
// O App sorteia o mutador ao abrir um modo (setRunMutator) e mostra a faixa de aviso;
// os modos leem a configuração final com useRunDifficulty().
import { useMemo } from 'react';
import { DIFFICULTY_MAP, DifficultyConfig, DifficultyId } from '../data/characters';

export interface Mutator {
  id: string;
  label: string;
  desc: string;
  apply: (d: Required<Pick<DifficultyConfig, 'hpMult' | 'speedMult' | 'dmgMult' | 'spawnMult' | 'ultMult'>>) => void;
}

export const MUTATORS: Mutator[] = [
  { id: 'velozes', label: 'INIMIGOS VELOZES', desc: 'Todo mundo corre mais', apply: (d) => (d.speedMult *= 1.25) },
  { id: 'blindados', label: 'INIMIGOS BLINDADOS', desc: 'Inimigos com mais vida', apply: (d) => (d.hpMult *= 1.3) },
  { id: 'horda', label: 'HORDA', desc: 'Muito mais inimigos', apply: (d) => (d.spawnMult *= 1.3) },
  { id: 'golpes', label: 'GOLPES FORTES', desc: 'Inimigos batem mais forte', apply: (d) => (d.dmgMult *= 1.35) },
  { id: 'especial', label: 'ESPECIAL LENTO', desc: 'O especial carrega na metade', apply: (d) => (d.ultMult *= 0.5) },
];

let runMutator: Mutator | null = null;

/** Sorteia (ou limpa) o mutador da próxima partida. */
export function rollRunMutator(difficulty: DifficultyId): Mutator | null {
  runMutator = DIFFICULTY_MAP[difficulty]?.mutators ? MUTATORS[Math.floor(Math.random() * MUTATORS.length)] : null;
  return runMutator;
}

export function getRunMutator(): Mutator | null {
  return runMutator;
}

export type RunDifficulty = DifficultyConfig & { ultMult: number; mutator: Mutator | null };

export function runDifficulty(difficulty: DifficultyId): RunDifficulty {
  const base = DIFFICULTY_MAP[difficulty] || DIFFICULTY_MAP.normal;
  const d = {
    hpMult: base.hpMult,
    speedMult: base.speedMult,
    dmgMult: base.dmgMult,
    spawnMult: base.spawnMult,
    ultMult: base.ultMult ?? 1,
  };
  const mutator = base.mutators ? runMutator : null;
  mutator?.apply(d);
  return { ...base, ...d, mutator };
}

/** Configuração da partida (fixa enquanto o modo estiver aberto). */
export function useRunDifficulty(difficulty: DifficultyId): RunDifficulty {
  return useMemo(() => runDifficulty(difficulty), [difficulty]);
}
