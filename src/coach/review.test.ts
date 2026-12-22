import { afterAll, describe, expect, it, vi } from 'vitest';
import { startStockfish } from '../../scripts/stockfish';
import { Engine } from '../engine/uci';
import type { Color } from '../game';
import type { Look } from './look';
import { isSerious } from './mistake';
import { findMoments } from './review';

// The app's real engine, because finding real mistakes is the point.
const stockfish = startStockfish();
const engine = new Engine(stockfish.port);
afterAll(() => stockfish.stop());
// The machines at GitHub and Cloudflare are slower.
vi.setConfig({ testTimeout: 60_000 });

const look: Look = (position, search) => engine.candidates(position, search);

const review = (moves: string, color: Color, result: '1-0' | '0-1' | '1/2-1/2' = '1-0') => {
  const progress: number[] = [];
  return findMoments({ moves: moves.split(' '), result, colors: [color] }, look, (done) =>
    progress.push(done),
  ).then((moments) => ({ moments, progress }));
};

describe('findMoments', () => {
  const scholarsMate = 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7';

  it('finds the move that allowed mate, and the moves that would have stopped it', async () => {
    const { moments } = await review(scholarsMate, 'black');
    expect(moments).toHaveLength(1);
    expect(moments[0]).toMatchObject({ ply: 5, color: 'black', played: 'g8f6' });
    expect(moments[0]?.accepted).toContain('g7g6');
    expect(moments[0]?.accepted).not.toContain('g8f6');
  });

  it('does not blame the last move when a game ends by agreement', async () => {
    // White is a queen up. Taken as a draw on the board, the last move would look terrible.
    const moves = 'e2e4 e7e5 g1f3 d8g5 f3g5 a7a6 b1c3'.split(' ');
    const game = { moves, result: '1/2-1/2', colors: ['white'] } as const;
    expect(await findMoments({ ...game, early: true }, look)).toEqual([]);
  });

  it('looks only at the moves of the player it is for', async () => {
    const { moments } = await review(scholarsMate, 'white');
    expect(moments).toEqual([]);
  });

  it('finds a chance that was missed', async () => {
    // Black leaves the queen on g5, and White does not take it.
    const { moments } = await review('e2e4 e7e5 g1f3 d8g5 a2a3 g5d8', 'white', '1/2-1/2');
    expect(moments).toMatchObject([{ ply: 4, played: 'a2a3', best: 'f3g5' }]);
    expect(moments[0]?.accepted).toEqual(['f3g5']);
  });

  it('gives at most three, in the order they were played', async () => {
    const { moments, progress } = await review(
      'e2e4 e7e5 g1f3 d8g5 a2a3 g5g2 h2h3 g2h1 f3e5 h1e4 d1e2 e4e5 b1c3 e5e2 f1e2',
      'white',
      '0-1',
    );
    expect(moments.length).toBeGreaterThan(1);
    expect(moments.length).toBeLessThanOrEqual(3);
    const plies = moments.map(({ ply }) => ply);
    expect(plies).toEqual([...plies].sort((a, b) => a - b));
    for (const { accepted, best, played } of moments) {
      expect(accepted).toContain(best);
      expect(accepted).not.toContain(played);
    }
    expect(progress).toEqual([...progress].sort((a, b) => a - b));
    expect(progress.at(-1)).toBe(1);
  });
});

describe('isSerious', () => {
  const serious = (fen: string, move: string) => isSerious(fen, move, look);

  it('agrees that a lost queen is serious, even when winning easily', async () => {
    const hanging = 'rnb1kbnr/pppp1ppp/8/4p3/4P1q1/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 1';
    expect(await serious(hanging, 'g4f3')).toBe(true);
    expect(await serious('6k1/5ppp/8/3r4/8/8/3Q1PPP/RR4K1 w - - 0 1', 'd2d4')).toBe(true);
  });

  it('allows a sacrifice that wins', async () => {
    // Queen takes on d8 with check, rook takes back, and rook takes again: mate.
    const backRank = '3r2k1/5ppp/8/8/3Q4/8/5PPP/3R2K1 w - - 0 1';
    expect(await serious(backRank, 'd4d8')).toBe(false);
  });

  it('does not nag when nothing is better', async () => {
    // The knight on c2 attacks the king and the rook, so the rook is lost.
    expect(await serious('4k3/8/8/8/8/8/2n5/R3K3 w - - 0 1', 'e1d1')).toBe(false);
  });
});
