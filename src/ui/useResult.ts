import { useEffect, useState } from 'react';
import type { GameState } from '../game';

/** Leaves time to see the move before the board turns or the result covers it. */
export const AFTER_MOVE_MS = 700;

/**
 * True shortly after the game ends, until dismissed or the position changes. Opening a
 * game that had already finished does not announce it again.
 */
export function useResult(state: GameState): [visible: boolean, dismiss: () => void] {
  const [opened] = useState(state);
  const [shownFor, setShownFor] = useState<GameState>();
  useEffect(() => {
    if (state.status.kind === 'playing' || state === opened) return;
    const timer = setTimeout(() => setShownFor(state), AFTER_MOVE_MS);
    return () => clearTimeout(timer);
  }, [state, opened]);
  return [shownFor === state, () => setShownFor(undefined)];
}
