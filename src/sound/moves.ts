import type { GameState } from '../game';

/**
 * What to hear when the board changes from one position to the next. Only a move that was
 * played makes a sound: not taking one back, opening a game or jumping to another place.
 */
export function moveSound(
  before: GameState,
  after: GameState,
): 'move' | 'capture' | 'check' | undefined {
  const last = after.moves.at(-1);
  if (!last || before.turn !== last.color || after.turn === before.turn) return undefined;
  if (before.pieces.get(last.from)?.role !== last.role) return undefined;
  if (!before.destinations.get(last.from)?.includes(last.to)) return undefined;
  if (after.check) return 'check';
  return last.captured ? 'capture' : 'move';
}
