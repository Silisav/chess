import type { Candidate } from './uci';

export interface LevelStrength {
  /** How many moves ahead the engine looks before the opponent chooses. */
  depth: number;
  /** How often the opponent does not look at all and plays any legal move. */
  carelessness: number;
  /**
   * How badly it misjudges the rest, in hundredths of a pawn. At 100, a move that is a
   * pawn worse than the best one is chosen about a third as often.
   */
  misjudgement: number;
}

/**
 * From a first opponent for a young child to a strong club player. Stockfish's own strength
 * settings start far above a beginner, so these are our own. After changing one, run
 * `npm run ladder` to check that each level still beats the one below.
 */
export const LEVELS: readonly LevelStrength[] = [
  { depth: 1, carelessness: 0.8, misjudgement: 300 },
  { depth: 1, carelessness: 0.54, misjudgement: 260 },
  { depth: 1, carelessness: 0.34, misjudgement: 220 },
  { depth: 2, carelessness: 0.21, misjudgement: 190 },
  { depth: 2, carelessness: 0.12, misjudgement: 150 },
  { depth: 3, carelessness: 0.07, misjudgement: 120 },
  { depth: 4, carelessness: 0.035, misjudgement: 85 },
  { depth: 5, carelessness: 0.012, misjudgement: 60 },
];

/** Picks a move the way this level would. `random` gives numbers from 0 up to 1. */
export function chooseMove(
  candidates: readonly Candidate[],
  { carelessness, misjudgement }: LevelStrength,
  random: () => number = Math.random,
): string | undefined {
  const pick = (weights: readonly number[]) => {
    let left = random() * weights.reduce((sum, weight) => sum + weight, 0);
    const index = weights.findIndex((weight) => {
      left -= weight;
      return left < 0;
    });
    return candidates[index]?.move;
  };
  if (random() < carelessness) return pick(candidates.map(() => 1));
  const best = Math.max(...candidates.map(({ score }) => score));
  return pick(candidates.map(({ score }) => Math.exp((score - best) / misjudgement)));
}
