import { OPPONENT_LEVELS, type OpponentLevel } from '../opponents';
import { PUZZLE_THEMES, type PuzzleTheme } from '../puzzles';
import { computerColor, type PuzzleAttempt, type SavedGame } from '../store';

/** Everything here is worked out from the stored games and attempts, so it cannot drift. */

/** A game takes much longer than a puzzle. */
export const STARS_FOR_A_WIN = 3;
export const STARS_FOR_A_PUZZLE = 1;

/** Fewer tries than this say little about a theme. */
const ENOUGH_TRIES = 5;

export interface ComputerGames {
  won: number;
  drawn: number;
  lost: number;
}

/** Whether the player beat the computer in this game. */
export const isWin = (game: SavedGame) =>
  game.mode === 'computer' && game.result === (computerColor(game) === 'white' ? '0-1' : '1-0');

/** How the finished games against the computer ended. */
export function countResults(games: readonly SavedGame[]): ComputerGames {
  const finished = games.filter(({ mode, result }) => mode === 'computer' && result !== '*');
  const won = finished.filter(isWin).length;
  const drawn = finished.filter(({ result }) => result === '1/2-1/2').length;
  return { won, drawn, lost: finished.length - won - drawn };
}

export const countStars = (games: readonly SavedGame[], attempts: readonly PuzzleAttempt[]) =>
  STARS_FOR_A_WIN * games.filter(isWin).length +
  STARS_FOR_A_PUZZLE * attempts.filter(({ solved }) => solved).length;

/** A day in the player's own time zone. */
const dayOf = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

/**
 * How many days in a row the player has played or solved something, up to today. A day
 * that is not over yet does not break it.
 */
export function countStreak(
  games: readonly SavedGame[],
  attempts: readonly PuzzleAttempt[],
  now = new Date(),
): number {
  const days = new Set(
    [
      ...games.flatMap(({ startedAt, updatedAt }) => [startedAt, updatedAt]),
      ...attempts.map(({ attemptedAt }) => attemptedAt),
    ].map((time) => dayOf(new Date(time))),
  );
  // Noon, so that the hour lost or gained when the clocks change cannot skip a day.
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const goBack = () => day.setDate(day.getDate() - 1);
  if (!days.has(dayOf(day))) goBack();
  let streak = 0;
  while (days.has(dayOf(day))) {
    streak += 1;
    goBack();
  }
  return streak;
}

/**
 * The strongest opponent the player may choose: the one after the strongest they have
 * beaten. Opponents played before this rule existed stay open.
 */
export function strongestOpen(games: readonly SavedGame[]): OpponentLevel {
  const reached = games.map((game) => (game.opponentLevel ?? 0) + (isWin(game) ? 1 : 0));
  return Math.min(OPPONENT_LEVELS.length, Math.max(1, ...reached)) as OpponentLevel;
}

export interface ThemeProgress {
  theme: PuzzleTheme;
  tries: number;
  /** How many were solved without a wrong move, from 0 to 1. */
  share: number;
}

/**
 * How the player does in each theme they have tried, best first. Puzzles are always chosen
 * near the player's rating, so the themes can be compared.
 */
export function themeProgress(attempts: readonly PuzzleAttempt[]): ThemeProgress[] {
  return PUZZLE_THEMES.map((theme) => {
    const tried = attempts.filter((attempt) => attempt.theme === theme);
    const clean = tried.filter(({ solved, mistakes }) => solved && mistakes === 0);
    return { theme, tries: tried.length, share: clean.length / Math.max(1, tried.length) };
  })
    .filter(({ tries }) => tries > 0)
    .sort((a, b) => b.share - a.share || b.tries - a.tries);
}

/** The strongest and weakest themes, once there are enough tries to tell them apart. */
export function extremes(themes: readonly ThemeProgress[]): {
  strongest?: PuzzleTheme;
  weakest?: PuzzleTheme;
} {
  const sure = themes.filter(({ tries }) => tries >= ENOUGH_TRIES);
  const [first, last] = [sure[0], sure.at(-1)];
  if (!first || !last || first.share === last.share) return {};
  return { strongest: first.theme, weakest: last.theme };
}

/** What to practise next: the weakest theme once that is clear, before that a new one. */
export function suggestTheme(themes: readonly ThemeProgress[]): PuzzleTheme | 'mix' {
  const tried = new Set(themes.map(({ theme }) => theme));
  return extremes(themes).weakest ?? PUZZLE_THEMES.find((theme) => !tried.has(theme)) ?? 'mix';
}
