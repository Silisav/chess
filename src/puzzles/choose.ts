import type { Puzzle } from './puzzle';
import { type PuzzleResult, puzzleRating } from './rating';

export interface PuzzleAttemptLike extends PuzzleResult {
  puzzleId: string;
}

/** Slightly easier than the player's rating, so that about two in three go well. */
const EASIER_BY = 100;

/** How many suitable puzzles to pick from, so that two players do not get the same order. */
const CHOICE = 8;

/** Mixes text into a number that looks random but is always the same for the same text. */
function scramble(text: string): number {
  let hash = 2166136261;
  for (const letter of text) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619);
  return hash >>> 0;
}

/**
 * The next puzzle for a player, near their rating. None comes back until all the others
 * have been tried. The same attempts always give the same puzzle, so leaving a puzzle and
 * returning is not a way to swap it.
 */
export function nextPuzzle(
  puzzles: readonly Puzzle[],
  attempts: readonly PuzzleAttemptLike[],
  playerId: string,
): Puzzle | undefined {
  const tries = new Map<string, number>();
  for (const { puzzleId } of attempts) tries.set(puzzleId, (tries.get(puzzleId) ?? 0) + 1);
  const triesOf = ({ id }: Puzzle) => tries.get(id) ?? 0;
  const fewest = puzzles.reduce((least, puzzle) => Math.min(least, triesOf(puzzle)), Infinity);

  const target = puzzleRating(attempts) - EASIER_BY;
  const distance = ({ rating }: Puzzle) => Math.abs(rating - target);
  const [first, ...others] = puzzles
    .filter((puzzle) => triesOf(puzzle) === fewest)
    .sort((a, b) => distance(a) - distance(b) || scramble(a.id) - scramble(b.id))
    .slice(0, CHOICE);
  if (!first) return undefined;
  const orderOf = ({ id }: Puzzle) => scramble(playerId + id);
  return others.reduce((best, puzzle) => (orderOf(puzzle) < orderOf(best) ? puzzle : best), first);
}
