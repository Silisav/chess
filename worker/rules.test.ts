import { describe, expect, it } from 'vitest';
import type { MatchAction } from '../src/remote/protocol';
import { act, sideOf, type Table, viewFor } from './rules';

const seat = (id: string, family: string) => ({ id, name: id, avatar: 'fox' as const, family });

const table = (changes: Partial<Table> = {}): Table => ({
  id: 'game',
  version: 1,
  white: seat('anna', 'north'),
  black: seat('leo', 'south'),
  household: 'link',
  invitedBy: 'white',
  state: 'playing',
  moves: [],
  times: [],
  result: '*',
  reason: null,
  drawOffer: null,
  offered: {},
  reactions: {},
  createdAt: 0,
  updatedAt: 0,
  ...changes,
});

/** Plays on, each side in turn. Fails when a move is not allowed. */
function play(start: Table, moves: string): Table {
  let now = start;
  for (const move of moves.split(' ')) {
    const number = now.moves.length;
    const next = act(now, number % 2 === 0 ? 'white' : 'black', { type: 'move', move, number }, 1);
    if (typeof next === 'string') throw new Error(`${move}: ${next}`);
    now = next;
  }
  return now;
}

const move = (text: string, number: number): MatchAction => ({ type: 'move', move: text, number });

describe('a move', () => {
  it('is only accepted in turn, in order and when legal', () => {
    const start = table();
    expect(act(start, 'black', move('e7e5', 0), 1)).toBe('refused');
    expect(act(start, 'white', move('e2e5', 0), 1)).toBe('refused');
    expect(act(start, 'white', move('e2e4', 1), 1)).toBe('stale');
    expect(act(start, 'white', move('rubbish', 0), 1)).toBe('refused');
    const next = play(start, 'e2e4');
    expect(next).toMatchObject({ moves: ['e2e4'], times: [1], state: 'playing' });
    expect(act(next, 'white', move('d2d4', 1), 1)).toBe('refused');
    // Legal, but it is the other player's to make.
    expect(act(next, 'white', move('e7e5', 1), 1)).toBe('refused');
    expect(act(next, 'white', move('d2d4', 0), 1)).toBe('stale');
  });

  it('changes nothing when it arrives twice', () => {
    const next = play(table(), 'e2e4');
    expect(act(next, 'white', move('e2e4', 0), 2)).toBe(next);
  });

  it('needs a piece for a pawn that reaches the end', () => {
    const start = play(table(), 'a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6');
    expect(act(start, 'white', move('b7a8', 8), 1)).toBe('refused');
    expect(play(start, 'b7a8q').moves).toHaveLength(9);
  });

  it('is not possible before the game starts or after it ends', () => {
    expect(act(table({ state: 'invited' }), 'white', move('e2e4', 0), 1)).toBe('stale');
    const over = play(table(), 'f2f3 e7e5 g2g4 d8h4');
    expect(over).toMatchObject({ state: 'over', result: '0-1', reason: 'checkmate' });
    expect(act(over, 'white', move('a2a3', 4), 1)).toBe('stale');
  });

  it('ends the game in a draw after the same position three times', () => {
    const back = 'g1f3 g8f6 f3g1 f6g8';
    expect(play(table(), `${back} ${back}`)).toMatchObject({
      state: 'over',
      result: '1/2-1/2',
      reason: 'threefold',
    });
  });
});

describe('an invitation', () => {
  const invited = table({ state: 'invited' });

  it('is answered by the other player', () => {
    expect(act(invited, 'white', { type: 'accept' }, 1)).toBe('refused');
    expect(act(invited, 'white', { type: 'decline' }, 1)).toBe('refused');
    expect(act(invited, 'black', { type: 'accept' }, 1)).toMatchObject({ state: 'playing' });
    expect(act(invited, 'black', { type: 'decline' }, 1)).toMatchObject({ state: 'declined' });
  });

  it('can be taken back by whoever sent it, until it is accepted', () => {
    expect(act(invited, 'black', { type: 'cancel' }, 1)).toBe('refused');
    expect(act(invited, 'white', { type: 'cancel' }, 1)).toBe('gone');
    expect(act(table({ state: 'declined' }), 'white', { type: 'cancel' }, 1)).toBe('gone');
    expect(act(table(), 'white', { type: 'cancel' }, 1)).toBe('stale');
  });
});

describe('the end by agreement', () => {
  it('gives the win to the other side when someone resigns, in anyone’s turn', () => {
    expect(act(table(), 'black', { type: 'resign' }, 1)).toMatchObject({
      state: 'over',
      result: '1-0',
      reason: 'resigned',
    });
  });

  it('needs both sides for a draw', () => {
    const offered = act(table(), 'white', { type: 'offerDraw' }, 1) as Table;
    expect(offered).toMatchObject({ state: 'playing', drawOffer: 'white' });
    expect(act(offered, 'white', { type: 'acceptDraw' }, 1)).toBe('stale');
    expect(act(offered, 'black', { type: 'declineDraw' }, 1)).toMatchObject({ drawOffer: null });
    for (const type of ['acceptDraw', 'offerDraw'] as const) {
      expect(act(offered, 'black', { type }, 1)).toMatchObject({
        state: 'over',
        result: '1/2-1/2',
        reason: 'agreed',
      });
    }
  });

  it('takes a move as a no, and does not let anyone keep asking', () => {
    const offered = act(table(), 'white', { type: 'offerDraw' }, 1) as Table;
    const waiting = play(offered, 'e2e4');
    expect(waiting.drawOffer).toBe('white');
    const refused = play(waiting, 'e7e5');
    expect(refused.drawOffer).toBeNull();
    const again = act(offered, 'black', { type: 'declineDraw' }, 1) as Table;
    expect(act(again, 'white', { type: 'offerDraw' }, 1)).toBe('refused');
    expect(act(refused, 'white', { type: 'offerDraw' }, 1)).toMatchObject({ drawOffer: 'white' });
  });
});

it('shows each family its own player, and never the name of the other family', () => {
  const view = viewFor(table(), 'south');
  expect([view.white.ours, view.black.ours]).toEqual([false, true]);
  expect(JSON.stringify(view)).not.toMatch(/north|south/);
});

it('knows which side someone plays, and that a name is not enough', () => {
  expect(sideOf(table(), 'south', 'leo')).toBe('black');
  expect(sideOf(table(), 'north', 'leo')).toBeNull();
});
