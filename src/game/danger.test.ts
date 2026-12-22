import { describe, expect, it } from 'vitest';
import { attackedPieces, findDanger } from './danger';
import { GameSession } from './session';

const position = (moves: string) => GameSession.fromUci(moves.split(' ')).getState().fen;

describe('findDanger', () => {
  it('sees mate in one', () => {
    // The knight blocks nothing: the queen takes on f7.
    const fen = position('e2e4 e7e5 f1c4 b8c6 d1h5');
    expect(findDanger(fen, 'g8', 'f6')).toEqual({ kind: 'mate', from: 'h5', to: 'f7' });
    expect(findDanger(fen, 'g7', 'g6')).toBeNull();
    expect(findDanger(fen, 'd8', 'e7')).toBeNull();
  });

  it('sees a piece put where it can be taken for nothing', () => {
    const fen = position('e2e4 e7e5 g1f3');
    expect(findDanger(fen, 'd8', 'g5')).toEqual({ kind: 'loss', from: 'f3', to: 'g5' });
  });

  it('sees a piece left where it is attacked', () => {
    // The knight on c6 is attacked by the pawn on d5.
    const fen = position('e2e4 b8c6 d2d4 a7a6 d4d5');
    expect(findDanger(fen, 'h7', 'h6')).toEqual({ kind: 'loss', from: 'd5', to: 'c6' });
    expect(findDanger(fen, 'c6', 'e5')).toBeNull();
  });

  it('allows fair trades, small losses and protected pieces', () => {
    // Bishop takes knight, pawn takes bishop.
    expect(findDanger(position('e2e4 e7e5 g1f3 b8c6 f1b5 a7a6'), 'b5', 'c6')).toBeNull();
    // A pawn that can be taken.
    expect(findDanger(position('e2e4'), 'd7', 'd5')).toBeNull();
    // A knight attacked by a knight, but protected.
    expect(findDanger(position('g1f3 b8c6 f3g1 c6b8 b1c3 g8f6'), 'c3', 'e4')).toEqual(
      expect.objectContaining({ kind: 'loss' }),
    );
    expect(findDanger(position('e2e4 e7e5 b1c3 g8f6 d2d3 b8c6'), 'c3', 'd5')).toBeNull();
  });

  it('sees that a rook for a protected knight is a bad trade', () => {
    const fen = '4k3/8/2p5/3n4/8/8/8/3RK3 w - - 0 1';
    expect(findDanger(fen, 'd1', 'd5')).toEqual({ kind: 'loss', from: 'c6', to: 'd5' });
  });

  it('understands pins: a piece that may not move cannot take', () => {
    // The knight on d7 guards e5, but moving it would leave the king in check.
    const fen = '3k4/3n4/8/4p3/8/8/3R4/3RK2B w - - 0 1';
    expect(findDanger(fen, 'h1', 'c6')).toBeNull();
  });
});

describe('attackedPieces', () => {
  it('lists the attacked pieces of whoever is to move, without the king', () => {
    expect(attackedPieces(position('e2e4 d7d5')).sort()).toEqual(['e4']);
    expect(attackedPieces(position('e2e4 e7e5 d1h5')).sort()).toEqual(['e5', 'f7', 'h7']);
    expect(attackedPieces(position('e2e4 f7f6 d1h5'))).toEqual(['h7']);
  });
});
