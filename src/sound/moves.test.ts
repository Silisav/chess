import { expect, it } from 'vitest';
import { GameSession, type GameState } from '../game';
import { moveSound } from './moves';
import { SCORES } from './scores';

/** The positions of a game, from the start to after the last move. */
function positions(...moves: string[]): GameState[] {
  return [[], ...moves.map((_, index) => moves.slice(0, index + 1))].map((played) =>
    GameSession.fromUci(played).getState(),
  );
}

const sounds = (states: GameState[]) =>
  states.slice(1).map((state, index) => moveSound(states[index] as GameState, state));

it('tells moves, captures and checks apart', () => {
  expect(sounds(positions('e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5e5'))).toEqual([
    'move',
    'move',
    'capture',
    'capture',
    'move',
    'check',
  ]);
});

it('is silent when moves are taken back or nothing changes', () => {
  const states = positions('e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5e5');
  expect(sounds(states.toReversed())).toEqual(Array(6).fill(undefined));
  expect(sounds(positions().concat(positions()))).toEqual([undefined]);
});

it('is silent when more than one move changes at once', () => {
  const [first, , third] = positions('e2e4', 'e7e5') as [GameState, GameState, GameState];
  expect(moveSound(first, third)).toBeUndefined();
  expect(moveSound(third, first)).toBeUndefined();
});

it('plays a move once when it is first shown and then really played', () => {
  const [before, played] = positions('e2e4') as [GameState, GameState];
  const session = new GameSession(before.fen);
  session.move('e2', 'e4');
  const preview = session.getState();
  expect(moveSound(before, preview)).toBe('move');
  expect(moveSound(preview, played)).toBeUndefined();
  expect(moveSound(preview, before)).toBeUndefined();
});

it('keeps every sound short and not too loud', () => {
  for (const score of Object.values(SCORES).flatMap((sounds) => Object.values(sounds))) {
    for (const { at, length, volume } of score) {
      expect(at + length).toBeLessThan(1.5);
      expect(volume).toBeLessThanOrEqual(0.5);
    }
  }
});

it('celebrates and judges only in the playful look', () => {
  expect(SCORES.classic.right).toEqual([]);
  expect(SCORES.classic.wrong).toEqual([]);
  expect(SCORES.classic.win).toEqual(SCORES.classic.end);
  expect(SCORES.playful.win).not.toEqual(SCORES.playful.end);
});
