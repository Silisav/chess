import { useEffect } from 'react';
import { findBestMove, startEngine } from '../engine';
import type { GameSession, GameState } from '../game';

/** Leaves time to look at the position before the opponent moves. */
export const BEFORE_MOVE_MS = 900;

export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Shows what the opponent would answer to a wrong move, while `waiting` is true. */
export function useOpponentReply(session: GameSession, state: GameState, waiting: boolean) {
  // Load it now, so that the reply does not have to wait.
  useEffect(() => void startEngine(), []);

  const needed = waiting && state.status.kind === 'playing';
  useEffect(() => {
    if (!needed) return;
    const cancel = new AbortController();
    const { signal } = cancel;
    const pause = wait(BEFORE_MOVE_MS);
    findBestMove(state.fen, signal)
      .then(async (move) => {
        await pause;
        if (move && !signal.aborted) session.moveUci(move);
      })
      // Without a reply, the player still sees that the move was wrong and can try again.
      .catch(() => {});
    return () => cancel.abort();
  }, [session, state, needed]);
}
