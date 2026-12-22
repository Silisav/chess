import type { Puzzle } from '../puzzles';
import { type Database, database, type PuzzleAttempt } from './database';

/** A new attempt, not stored until `saveAttempt`. */
export const createAttempt = (profileId: string, puzzle: Puzzle): PuzzleAttempt => ({
  id: crypto.randomUUID(),
  profileId,
  puzzleId: puzzle.id,
  theme: puzzle.theme,
  puzzleRating: puzzle.rating,
  solved: false,
  mistakes: 0,
  attemptedAt: Date.now(),
});

/** Saved at the first mistake and again when solved, so leaving half-way still counts. */
export async function saveAttempt(attempt: PuzzleAttempt, db: Database = database) {
  await db.puzzleAttempts.put(attempt);
}

/** A player's attempts, oldest first. */
export const listAttempts = (profileId: string, db: Database = database) =>
  db.puzzleAttempts.where('profileId').equals(profileId).sortBy('attemptedAt');
