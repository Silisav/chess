import { describe, expect, it } from 'vitest';
import { PUZZLE_THEMES, type PuzzleTheme } from '../puzzles';
import type { PuzzleAttempt, SavedGame } from '../store';
import {
  countResults,
  countStars,
  countStreak,
  extremes,
  strongestOpen,
  suggestTheme,
  themeProgress,
} from './index';

const at = (day: number, hour = 12) => new Date(2026, 2, day, hour).getTime();

const game = (changes: Partial<SavedGame> = {}): SavedGame => ({
  id: 'game',
  mode: 'computer',
  opponentLevel: 1,
  whiteProfileId: 'anna',
  blackProfileId: null,
  profileIds: ['anna'],
  pgn: '',
  moveCount: 10,
  result: '1-0',
  startedAt: at(1),
  updatedAt: at(1),
  finishedAt: at(1),
  ...changes,
});

const attempt = (changes: Partial<PuzzleAttempt> = {}): PuzzleAttempt => ({
  id: 'attempt',
  profileId: 'anna',
  puzzleId: 'puzzle',
  theme: 'fork',
  puzzleRating: 600,
  solved: true,
  mistakes: 0,
  attemptedAt: at(1),
  ...changes,
});

const asBlack = { whiteProfileId: null, blackProfileId: 'anna' };

describe('results and stars', () => {
  const games = [
    game(),
    game({ ...asBlack, result: '0-1' }),
    game({ ...asBlack, result: '1-0' }),
    game({ result: '1/2-1/2' }),
    game({ result: '*' }),
    game({ mode: 'local', result: '1-0' }),
  ];

  it('counts games against the computer from the player’s side', () => {
    expect(countResults(games)).toEqual({ won: 2, drawn: 1, lost: 1 });
  });

  it('gives stars for wins and for every solved puzzle', () => {
    const attempts = [attempt(), attempt({ mistakes: 2 }), attempt({ solved: false })];
    expect(countStars(games, attempts)).toBe(8);
    expect(countStars([], [])).toBe(0);
  });
});

describe('countStreak', () => {
  const on = (...days: number[]) => days.map((day) => attempt({ attemptedAt: at(day) }));
  const now = new Date(at(10, 9));

  it('counts the days in a row up to today', () => {
    expect(countStreak([], on(10, 9, 8, 6), now)).toBe(3);
    expect(countStreak([], on(10, 10, 10), now)).toBe(1);
    expect(countStreak([], [], now)).toBe(0);
  });

  it('is not broken by a day that has only just begun', () => {
    expect(countStreak([], on(9, 8), now)).toBe(2);
    expect(countStreak([], on(8, 7), now)).toBe(0);
  });

  it('counts games and puzzles together', () => {
    const played = game({ startedAt: at(8), updatedAt: at(9) });
    expect(countStreak([played], on(10), now)).toBe(3);
  });

  it('works late at night and across months and changes of the clocks', () => {
    // The clocks in Europe change on 29 March 2026.
    const times = [at(27, 23), at(28, 0), at(29, 1), at(30, 23), at(31, 0), at(32, 23)];
    const attempts = times.map((attemptedAt) => attempt({ attemptedAt }));
    expect(countStreak([], attempts, new Date(at(32, 23)))).toBe(6);
  });
});

describe('strongestOpen', () => {
  it('opens the next opponent after a win', () => {
    expect(strongestOpen([])).toBe(1);
    expect(strongestOpen([game({ result: '0-1' })])).toBe(1);
    expect(strongestOpen([game()])).toBe(2);
    expect(strongestOpen([game({ opponentLevel: 8 })])).toBe(8);
  });

  it('keeps opponents open that were already played', () => {
    expect(strongestOpen([game({ opponentLevel: 5, result: '*' })])).toBe(5);
    expect(strongestOpen([game({ mode: 'local', opponentLevel: undefined as never })])).toBe(1);
  });
});

describe('themes', () => {
  const tries = (theme: PuzzleTheme, clean: number, failed: number) => [
    ...Array.from({ length: clean }, () => attempt({ theme })),
    ...Array.from({ length: failed }, () => attempt({ theme, mistakes: 1 })),
  ];

  it('orders them by how many were solved at once', () => {
    const progress = themeProgress([...tries('pin', 1, 3), ...tries('fork', 3, 1)]);
    expect(progress).toEqual([
      { theme: 'fork', tries: 4, share: 0.75 },
      { theme: 'pin', tries: 4, share: 0.25 },
    ]);
  });

  it('names the strongest and weakest only when there is enough to go on', () => {
    const few = themeProgress([...tries('pin', 1, 3), ...tries('fork', 3, 1)]);
    expect(extremes(few)).toEqual({});
    const more = themeProgress([
      ...tries('pin', 1, 4),
      ...tries('fork', 4, 1),
      ...tries('skewer', 1, 0),
    ]);
    expect(extremes(more)).toEqual({ strongest: 'fork', weakest: 'pin' });
    expect(extremes(themeProgress([...tries('pin', 3, 3), ...tries('fork', 3, 3)]))).toEqual({});
  });

  it('suggests a new theme, or the weakest one once that is clear', () => {
    expect(suggestTheme([])).toBe('mateIn1');
    expect(suggestTheme(themeProgress(tries('mateIn1', 1, 0)))).toBe('mateIn2');
    expect(suggestTheme(themeProgress([...tries('pin', 1, 4), ...tries('fork', 4, 1)]))).toBe(
      'pin',
    );
    expect(suggestTheme(themeProgress(PUZZLE_THEMES.flatMap((one) => tries(one, 1, 0))))).toBe(
      'mix',
    );
  });
});
