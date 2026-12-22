import { useEffect, useState } from 'react';
import { findComputerMove, startEngine } from '../engine';
import type { Color, GameSession, GameState } from '../game';

/** Moves that appear at once are hard to follow, so the opponent takes a moment. */
const SHORTEST_THINK_MS = 700;
const EXTRA_THINK_MS = 700;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Computer {
  color: Color | null;
  level: number;
}

/** Plays the computer's moves. Taking a move back or leaving the game cancels its thinking. */
export function useComputerPlayer(
  session: GameSession,
  state: GameState,
  { color, level }: Computer,
): { failed: boolean; retry: () => void } {
  const [failedAt, setFailedAt] = useState<GameState>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Load it while the player is thinking about their first move.
    if (color) startEngine();
  }, [color]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt must ask again
  useEffect(() => {
    if (state.status.kind !== 'playing' || state.turn !== color) return;
    const cancel = new AbortController();
    const { signal } = cancel;
    const pause = wait(SHORTEST_THINK_MS + Math.random() * EXTRA_THINK_MS);
    findComputerMove(session.toUci(), level, signal)
      .then(async (move) => {
        await pause;
        if (signal.aborted) return;
        if (!move || !session.moveUci(move)) throw new Error('The engine gave no legal move');
      })
      .catch(() => {
        if (!signal.aborted) setFailedAt(state);
      });
    return () => cancel.abort();
  }, [session, state, color, level, attempt]);

  return {
    failed: failedAt === state,
    retry: () => {
      setFailedAt(undefined);
      setAttempt((value) => value + 1);
    },
  };
}
