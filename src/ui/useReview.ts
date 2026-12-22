import { useEffect, useState } from 'react';
import { type Moment, reviewGame } from '../coach';
import type { Color, GameResult } from '../game';

export type Review =
  | { kind: 'looking'; percent: number }
  | { kind: 'done'; moments: readonly Moment[] }
  | { kind: 'failed' };

/** Goes through a finished game while the player already looks at it. */
export function useReview(
  moves: readonly string[],
  result: GameResult,
  early: boolean,
  colors: readonly Color[],
) {
  const [review, setReview] = useState<Review>({ kind: 'looking', percent: 0 });
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt must look again
  useEffect(() => {
    const cancel = new AbortController();
    setReview({ kind: 'looking', percent: 0 });
    reviewGame(
      { moves, result, early, colors },
      (done) => setReview({ kind: 'looking', percent: Math.floor(done * 100) }),
      cancel.signal,
    )
      .then((moments) => setReview({ kind: 'done', moments }))
      .catch(() => {
        if (!cancel.signal.aborted) setReview({ kind: 'failed' });
      });
    return () => cancel.abort();
  }, [moves, result, early, colors, attempt]);

  return { review, retry: () => setAttempt((value) => value + 1) };
}
