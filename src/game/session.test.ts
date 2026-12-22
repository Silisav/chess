import { describe, expect, it, vi } from 'vitest';
import { GameSession } from './session';
import type { PromotionRole, Square } from './types';

/** Plays moves written like `e2e4` or `e7e8=queen`, failing on the first illegal one. */
function play(session: GameSession, moves: string) {
  for (const move of moves.split(' ')) {
    const [squares = '', promotion] = move.split('=');
    const from = squares.slice(0, 2) as Square;
    const to = squares.slice(2, 4) as Square;
    expect(session.move(from, to, promotion as PromotionRole | undefined), move).toBe(true);
  }
  return session;
}

const destinations = (session: GameSession, square: Square) =>
  [...(session.getState().destinations.get(square) ?? [])].sort();

describe('moves', () => {
  it('starts with white to move and 20 legal moves', () => {
    const state = new GameSession().getState();
    expect(state.turn).toBe('white');
    expect(state.pieces.size).toBe(32);
    expect([...state.destinations.values()].flat()).toHaveLength(20);
  });

  it('rejects illegal moves and leaves the game alone', () => {
    const session = new GameSession();
    const before = session.getState();
    expect(session.move('e2', 'e5')).toBe(false);
    expect(session.move('e7', 'e5')).toBe(false);
    expect(session.move('e4', 'e5')).toBe(false);
    expect(session.getState()).toBe(before);
  });

  it('records captures', () => {
    const session = play(new GameSession(), 'e2e4 d7d5 e4d5');
    expect(session.getState().moves.at(-1)).toEqual({
      color: 'white',
      role: 'pawn',
      from: 'e4',
      to: 'd5',
      san: 'exd5',
      captured: 'pawn',
    });
  });

  it('does not let a pinned piece expose its king', () => {
    const session = new GameSession('4r2k/8/8/8/8/8/4N3/4K3 w - - 0 1');
    expect(destinations(session, 'e2')).toEqual([]);
  });

  it('forces a reply to check', () => {
    const checked = play(new GameSession(), 'e2e4 d7d5 f1b5');
    expect(checked.getState().check).toBe(true);
    expect([...checked.getState().destinations.keys()].sort()).toEqual(['b8', 'c7', 'c8', 'd8']);
  });
});

describe('castling', () => {
  const open = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';

  it('castles on both sides and moves the rook', () => {
    const short = play(new GameSession(open), 'e1g1').getState();
    expect(short.pieces.get('f1')).toEqual({ color: 'white', role: 'rook' });
    expect(short.moves.at(-1)?.castle).toBe('short');

    const long = play(new GameSession(open), 'e1c1').getState();
    expect(long.pieces.get('d1')).toEqual({ color: 'white', role: 'rook' });
    expect(long.moves.at(-1)?.castle).toBe('long');
  });

  it('is lost once the king or that rook has moved', () => {
    const king = play(new GameSession(open), 'e1e2 a8b8 e2e1 b8a8');
    expect(destinations(king, 'e1')).not.toContain('g1');
    expect(destinations(king, 'e1')).not.toContain('c1');

    const rook = play(new GameSession(open), 'h1h2 e8e7 h2h1 e7e8');
    expect(destinations(rook, 'e1')).not.toContain('g1');
    expect(destinations(rook, 'e1')).toContain('c1');
  });

  it('is not allowed through or out of check', () => {
    const through = new GameSession('5r1k/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(destinations(through, 'e1')).not.toContain('g1');
    expect(destinations(through, 'e1')).toContain('c1');

    const outOf = new GameSession('4r2k/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(destinations(outOf, 'e1')).not.toContain('g1');
    expect(destinations(outOf, 'e1')).not.toContain('c1');
  });
});

describe('en passant', () => {
  it('captures the pawn that just passed', () => {
    const session = play(new GameSession(), 'e2e4 a7a6 e4e5 d7d5 e5d6');
    expect(session.getState().pieces.has('d5')).toBe(false);
    expect(session.getState().moves.at(-1)?.captured).toBe('pawn');
  });

  it('is only possible straight away', () => {
    const session = play(new GameSession(), 'e2e4 a7a6 e4e5 d7d5 a2a3 a6a5');
    expect(destinations(session, 'e5')).toEqual(['e6']);
  });
});

describe('promotion', () => {
  const ready = '3r3k/4P3/8/8/8/8/8/4K3 w - - 0 1';

  it('needs a piece to be chosen', () => {
    const session = new GameSession(ready);
    expect(session.needsPromotion('e7', 'e8')).toBe(true);
    expect(session.needsPromotion('e1', 'e2')).toBe(false);
    expect(session.move('e7', 'e8')).toBe(false);
    expect(destinations(session, 'e7')).toEqual(['d8', 'e8']);
  });

  it.each(['queen', 'rook', 'bishop', 'knight'] as const)('can become a %s', (role) => {
    const session = play(new GameSession(ready), `e7e8=${role}`);
    expect(session.getState().pieces.get('e8')).toEqual({ color: 'white', role });
    expect(session.getState().moves.at(-1)?.promotion).toBe(role);
  });

  it('works for black and while capturing', () => {
    const session = play(new GameSession('4k3/8/8/8/8/8/3p4/2R1K3 b - - 0 1'), 'd2c1=queen');
    expect(session.getState().pieces.get('c1')).toEqual({ color: 'black', role: 'queen' });
  });
});

describe('how games end', () => {
  it('checkmate stops the game', () => {
    const state = play(new GameSession(), 'f2f3 e7e5 g2g4 d8h4').getState();
    expect(state.status).toEqual({ kind: 'checkmate', winner: 'black' });
    expect(state.destinations.size).toBe(0);
  });

  it('stalemate', () => {
    const session = play(new GameSession('7k/8/5KQ1/8/8/8/8/8 w - - 0 1'), 'g6f7');
    expect(session.getState().status).toEqual({ kind: 'draw', reason: 'stalemate' });
  });

  it('insufficient material', () => {
    const session = play(new GameSession('7k/8/8/8/8/8/4p3/4K3 w - - 0 1'), 'e1e2');
    expect(session.getState().status).toEqual({ kind: 'draw', reason: 'insufficient' });
  });

  it('threefold repetition', () => {
    const session = play(new GameSession(), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1');
    expect(session.getState().status.kind).toBe('playing');
    play(session, 'f6g8');
    expect(session.getState().status).toEqual({ kind: 'draw', reason: 'threefold' });
  });

  it('fifty moves without a capture or pawn move', () => {
    const session = play(new GameSession('7k/8/8/8/8/8/R7/K7 w - - 98 80'), 'a2b2');
    expect(session.getState().status.kind).toBe('playing');
    play(session, 'h8g8');
    expect(session.getState().status).toEqual({ kind: 'draw', reason: 'fifty' });
  });
});

describe('undo', () => {
  it('takes moves back one at a time, including the one that ended the game', () => {
    const session = play(new GameSession(), 'f2f3 e7e5 g2g4 d8h4');
    expect(session.undo()).toBe(true);
    expect(session.getState().status.kind).toBe('playing');
    expect(session.getState().turn).toBe('black');
    expect(session.getState().moves).toHaveLength(3);
  });

  it('restores castling, en passant and promotion exactly', () => {
    for (const [fen, move] of [
      ['r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1g1'],
      ['4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', 'e5d6'],
      ['3r3k/4P3/8/8/8/8/8/4K3 w - - 0 1', 'e7d8=queen'],
    ] as const) {
      const session = new GameSession(fen);
      const before = session.getState();
      play(session, move).undo();
      expect(session.getState()).toEqual(before);
    }
  });

  it('does nothing at the start', () => {
    expect(new GameSession().undo()).toBe(false);
  });

  it('can be reversed, move by move, up to the end of the game', () => {
    const session = play(new GameSession(), 'f2f3 e7e5 g2g4 d8h4');
    const [state, pgn] = [session.getState(), session.toPgn()];
    while (session.undo());
    expect(session.getState().moves).toEqual([]);
    for (let move = 1; move <= 4; move++) {
      expect(session.canRedo).toBe(true);
      expect(session.redo()).toBe(true);
      expect(session.getState().moves).toHaveLength(move);
    }
    expect(session.getState()).toEqual(state);
    expect(session.toPgn()).toBe(pgn);
    expect(session.canRedo).toBe(false);
    expect(session.redo()).toBe(false);
  });

  it('can be reversed for a promotion, but not after a different move', () => {
    const session = new GameSession('3r3k/4P3/8/8/8/8/8/4K3 w - - 0 1');
    play(session, 'e7d8=rook').undo();
    session.redo();
    expect(session.getState().pieces.get('d8')?.role).toBe('rook');
    session.undo();
    expect(session.move('e1', 'e8')).toBe(false);
    expect(session.canRedo).toBe(true);
    session.move('e1', 'e2');
    expect(session.canRedo).toBe(false);
  });
});

describe('saving', () => {
  it('continues exactly where it stopped, with the moves still there to take back', () => {
    const session = play(
      new GameSession(),
      'e2e4 a7a6 e4e5 d7d5 e5d6 g8f6 g1f3 b8c6 f1c4 c8g4 e1g1',
    );
    const saved = GameSession.fromPgn(session.toPgn());
    expect(saved.getState()).toEqual(session.getState());
    saved.undo();
    session.undo();
    expect(saved.getState()).toEqual(session.getState());
  });

  it('remembers repeated positions', () => {
    const session = play(new GameSession(), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1');
    const saved = play(GameSession.fromPgn(session.toPgn()), 'f6g8');
    expect(saved.getState().status).toEqual({ kind: 'draw', reason: 'threefold' });
  });

  it('records the result, and clears it when the last move is taken back', () => {
    const session = play(new GameSession(), 'f2f3 e7e5 g2g4 d8h4');
    expect(session.getState().result).toBe('0-1');
    expect(session.toPgn()).toContain('[Result "0-1"]');
    session.undo();
    expect(session.toPgn()).toContain('[Result "*"]');
  });

  it('handles a game with no moves and refuses nonsense', () => {
    const session = new GameSession();
    expect(GameSession.fromPgn(session.toPgn()).getState()).toEqual(session.getState());
    expect(() => GameSession.fromPgn('1. e4 e4')).toThrow();
  });
});

it('tells listeners about changes until they unsubscribe', () => {
  const session = new GameSession();
  const listener = vi.fn();
  const unsubscribe = session.subscribe(listener);
  play(session, 'e2e4');
  session.move('e4', 'e6');
  expect(listener).toHaveBeenCalledTimes(1);
  unsubscribe();
  session.undo();
  expect(listener).toHaveBeenCalledTimes(1);
});

describe("the engine's notation", () => {
  it('describes the game and plays moves, including promotions and castling', () => {
    const session = play(new GameSession(), 'e2e4 a7a6 e4e5 d7d5 e5d6 g8f6 g1f3 b8c6 f1c4 c8g4');
    expect(session.moveUci('e1g1')).toBe(true);
    for (const move of ['g4f3', 'd6c7', 'f3g2', 'c7d8n']) expect(session.moveUci(move)).toBe(true);
    expect(session.toUci().slice(-5)).toEqual(['e1g1', 'g4f3', 'd6c7', 'f3g2', 'c7d8n']);
    expect(session.getState().pieces.get('d8')?.role).toBe('knight');
  });

  it('refuses illegal moves and nonsense', () => {
    const session = new GameSession();
    for (const move of ['e2e5', '(none)', '', 'e7e8q']) expect(session.moveUci(move)).toBe(false);
    expect(session.toUci()).toEqual([]);
  });
});
