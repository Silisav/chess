/** What the rating needs to know about one attempt at a puzzle. */
export interface PuzzleResult {
  puzzleRating: number;
  /** Whether the player found the whole solution. */
  solved: boolean;
  /** Wrong moves on the way. */
  mistakes: number;
}

/** Where every player begins: about the level of a child who knows the first tactics. */
export const STARTING_RATING = 600;
const LOWEST_RATING = 300;

/**
 * The most one puzzle can change the rating. Large at first, so that a new player, child
 * or adult, soon gets puzzles that suit them.
 */
function stepAfter(attempts: number): number {
  if (attempts < 20) return 80;
  if (attempts < 40) return 40;
  return 20;
}

/** The usual Elo formula. Only a puzzle solved without a wrong move counts as a win. */
function rate(rating: number, result: PuzzleResult, attempts: number): number {
  const expected = 1 / (1 + 10 ** ((result.puzzleRating - rating) / 400));
  const score = result.solved && result.mistakes === 0 ? 1 : 0;
  return Math.max(LOWEST_RATING, rating + stepAfter(attempts) * (score - expected));
}

/**
 * A player's puzzle rating, worked out from all their attempts, oldest first. Only the
 * attempts are stored, so those from two devices can be combined later.
 */
export const puzzleRating = (results: readonly PuzzleResult[]): number =>
  Math.round(results.reduce(rate, STARTING_RATING));
