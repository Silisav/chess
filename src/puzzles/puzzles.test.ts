import { beforeAll, describe, expect, it } from 'vitest';
import type { Square } from '../game';
import { loadPuzzles, nextPuzzle, PUZZLE_THEMES, type Puzzle, puzzleRating } from './index';
import { STARTING_RATING } from './rating';
import { PuzzleSolver } from './solver';

const split = (move: string) => {
  const promotion = move.endsWith('q') ? ('queen' as const) : undefined;
  return [move.slice(0, 2) as Square, move.slice(2, 4) as Square, promotion] as const;
};

/** Two moves to find: a knight check that wins the queen. */
const FORK: Puzzle = {
  id: 'fork',
  theme: 'fork',
  fen: '4k3/8/8/3N4/8/8/q6P/6K1 b - - 0 1',
  moves: ['a2a1', 'g1f2', 'a1a8', 'd5c7'],
  rating: 700,
};

/** Either rook can mate, but only one of them is in the solution. */
const TWO_MATES: Puzzle = {
  id: 'mate',
  theme: 'mateIn1',
  fen: '7k/8/6K1/8/8/8/1RR5/8 b - - 0 1',
  moves: ['h8g8', 'b2b8'],
  rating: 500,
};

describe('the packs', () => {
  let all: Puzzle[];
  beforeAll(async () => {
    all = await loadPuzzles('mix');
  });

  it('hold 400 puzzles for every theme, each in one pack only', () => {
    for (const theme of PUZZLE_THEMES) {
      expect(all.filter((puzzle) => puzzle.theme === theme)).toHaveLength(400);
    }
    expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
  });

  // `npm run puzzles` checks every solution. A fifth of them, evenly spread, is enough here.
  it('can be solved on the board', () => {
    const sample = all.filter((_, index) => index % 5 === 0);
    const broken = sample.filter((puzzle) => {
      const solver = new PuzzleSolver(puzzle);
      let answer = '';
      while (solver.advance() && !solver.finished) {
        const move = puzzle.moves[solver.session.getState().moves.length] ?? '';
        answer = solver.answer(...split(move));
        if (answer !== 'right') break;
      }
      const mate = solver.session.getState().status.kind === 'checkmate';
      return answer !== 'solved' || mate !== /mate/i.test(puzzle.theme);
    });
    expect(broken).toEqual([]);
    // Takes seconds of pure calculation, and the machines at GitHub and Cloudflare are slower.
  }, 60_000);
});

describe('PuzzleSolver', () => {
  it('gives the player the side that answers the first move', () => {
    const solver = new PuzzleSolver(FORK);
    expect(solver.color).toBe('white');
    solver.advance();
    expect(solver.session.getState().turn).toBe('white');
  });

  it('goes through every move of the solution', () => {
    const solver = new PuzzleSolver(FORK);
    solver.advance();
    expect(solver.answer('g1', 'f2')).toBe('right');
    solver.advance();
    expect(solver.answer('d5', 'c7')).toBe('solved');
    expect(solver.finished).toBe(true);
    expect(solver.advance()).toBe(false);
  });

  it('takes back a wrong move and the reply to it', () => {
    const solver = new PuzzleSolver(FORK);
    solver.advance();
    const { fen } = solver.session.getState();
    expect(solver.answer('g1', 'g2')).toBe('wrong');
    solver.session.move('a1', 'h8');
    solver.takeBack();
    expect(solver.session.getState().fen).toBe(fen);
    expect(solver.answer('g1', 'f2')).toBe('right');
  });

  it('leaves the board alone after an illegal move', () => {
    const solver = new PuzzleSolver(FORK);
    solver.advance();
    expect(solver.answer('g1', 'g5')).toBe('illegal');
    expect(solver.session.getState().moves).toHaveLength(1);
  });

  it('accepts any checkmate, not only the one in the solution', () => {
    const solver = new PuzzleSolver(TWO_MATES);
    solver.advance();
    expect(solver.answer('c2', 'c8')).toBe('solved');
    expect(solver.finished).toBe(true);
  });
});

describe('puzzleRating', () => {
  const result = (rating: number, solved: boolean, mistakes = 0) => ({
    puzzleRating: rating,
    solved,
    mistakes,
  });

  it('starts everyone in the same place', () => {
    expect(puzzleRating([])).toBe(STARTING_RATING);
  });

  it('rises when a puzzle is solved and falls when it is not', () => {
    expect(puzzleRating([result(600, true)])).toBe(640);
    expect(puzzleRating([result(600, false)])).toBe(560);
  });

  it('falls after a mistake, even when the puzzle is solved in the end', () => {
    expect(puzzleRating([result(600, true, 1)])).toBe(560);
  });

  it('moves more for a surprise, and less once the player is well known', () => {
    const gain = (before: number, rating: number) => {
      const known = Array.from({ length: before }, (_, n) => result(600, n % 2 === 0));
      return puzzleRating([...known, result(rating, true)]) - puzzleRating(known);
    };
    expect(gain(0, 900)).toBeGreaterThan(gain(0, 600));
    expect(gain(0, 600)).toBeGreaterThan(gain(30, 600));
    expect(gain(30, 600)).toBeGreaterThan(gain(60, 600));
  });

  it('has a floor, so a bad day does not go on for ever', () => {
    expect(puzzleRating(Array.from({ length: 200 }, () => result(400, false)))).toBe(300);
  });
});

describe('nextPuzzle', () => {
  type Attempts = Parameters<typeof nextPuzzle>[1][number][];
  const attempt = ({ id, rating }: Puzzle, solved: boolean) => ({
    puzzleId: id,
    puzzleRating: rating,
    solved,
    mistakes: solved ? 0 : 1,
  });
  const numbers = (seed: number) => () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  it('repeats nothing until the whole pack has been tried', async () => {
    const pack = await loadPuzzles('fork');
    const random = numbers(7);
    const attempts: Attempts = [];
    const seen: string[] = [];
    for (let round = 0; round < pack.length * 2; round += 1) {
      const puzzle = nextPuzzle(pack, attempts, 'anna');
      if (!puzzle) throw new Error('No puzzle');
      seen.push(puzzle.id);
      attempts.push(attempt(puzzle, random() < 0.6));
    }
    expect(new Set(seen.slice(0, pack.length)).size).toBe(pack.length);
    expect(new Set(seen.slice(pack.length)).size).toBe(pack.length);
  });

  it('gives the same puzzle again if nothing was tried, but not the same to everyone', async () => {
    const pack = await loadPuzzles('pin');
    const first = (player: string) => nextPuzzle(pack, [], player)?.id;
    expect(first('anna')).toBe(first('anna'));
    const players = ['anna', 'leo', 'mina', 'nikos', 'pio', 'rosa'];
    expect(new Set(players.map(first)).size).toBeGreaterThan(1);
  });

  it.each([500, 900, 1400])('settles near the real strength of a player at %i', async (real) => {
    const pack = await loadPuzzles('mix');
    const ratings: number[] = [];
    const offered: number[] = [];
    for (let player = 0; player < 20; player += 1) {
      const random = numbers(player + 1);
      const attempts: Attempts = [];
      for (let round = 0; round < 60; round += 1) {
        const puzzle = nextPuzzle(pack, attempts, `player ${player}`);
        if (!puzzle) throw new Error('No puzzle');
        if (round > 30) offered.push(puzzle.rating);
        attempts.push(attempt(puzzle, random() < 1 / (1 + 10 ** ((puzzle.rating - real) / 400))));
      }
      ratings.push(puzzleRating(attempts));
    }
    const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
    expect(Math.abs(average(ratings) - real)).toBeLessThan(120);
    expect(Math.abs(average(offered) - (real - 100))).toBeLessThan(150);
  });
});
