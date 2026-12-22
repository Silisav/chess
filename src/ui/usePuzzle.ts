import { useEffect, useState, useSyncExternalStore } from 'react';
import { findBestMove, startEngine } from '../engine';
import type { PromotionRole, Square } from '../game';
import { type Puzzle, PuzzleSolver } from '../puzzles';
import { createAttempt, saveAttempt } from '../store';

/** Leaves time to look at the position before the opponent moves. */
const BEFORE_MOVE_MS = 900;

/**
 * `watch`: the opponent is about to move. `play`: the player's turn. `wrong`: their move
 * and the reply to it are on the board. `solved` or `shown`: the puzzle is over.
 */
export type PuzzlePhase = 'watch' | 'play' | 'wrong' | 'solved' | 'shown';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Leads a player through one puzzle and keeps the result. */
export function usePuzzle(puzzle: Puzzle, profileId: string) {
  const [solver] = useState(() => new PuzzleSolver(puzzle));
  const { session, color } = solver;
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const [phase, setPhase] = useState<PuzzlePhase>('watch');
  const [attempt, setAttempt] = useState(() => createAttempt(profileId, puzzle));
  const [saveFailed, setSaveFailed] = useState(false);

  function record(changes: { solved?: boolean; mistakes?: number }) {
    const changed = { ...attempt, ...changes };
    setAttempt(changed);
    saveAttempt(changed).then(
      () => setSaveFailed(false),
      () => setSaveFailed(true),
    );
  }

  // Load it now, so that the reply to a wrong move does not have to wait.
  useEffect(() => void startEngine(), []);

  useEffect(() => {
    const theirTurn = state.turn !== color;
    const cancel = new AbortController();
    const { signal } = cancel;
    const pause = wait(BEFORE_MOVE_MS);

    if ((phase === 'watch' && theirTurn) || (phase === 'shown' && !solver.finished)) {
      void pause.then(() => {
        if (signal.aborted) return;
        solver.advance();
        if (phase === 'watch') setPhase('play');
      });
    } else if (phase === 'wrong' && theirTurn && state.status.kind === 'playing') {
      findBestMove(state.fen, signal)
        .then(async (move) => {
          await pause;
          if (move && !signal.aborted) session.moveUci(move);
        })
        // Without a reply, the player still sees that the move was wrong and can try again.
        .catch(() => {});
    }
    return () => cancel.abort();
  }, [solver, session, color, state, phase]);

  return {
    color,
    session,
    state,
    phase,
    attempt,
    saveFailed,
    /** Plays the player's move. Returns false if it is not legal. */
    answer(from: Square, to: Square, promotion?: PromotionRole): boolean {
      const answer = solver.answer(from, to, promotion);
      if (answer === 'illegal') return false;
      if (answer === 'right') setPhase('watch');
      if (answer === 'wrong') {
        setPhase('wrong');
        record({ mistakes: attempt.mistakes + 1 });
      }
      if (answer === 'solved') {
        setPhase('solved');
        record({ solved: true });
      }
      return true;
    },
    tryAgain() {
      solver.takeBack();
      setPhase('play');
    },
    /** Plays the rest of the solution. The puzzle then counts as not solved. */
    showSolution() {
      record({});
      setPhase('shown');
    },
  };
}
