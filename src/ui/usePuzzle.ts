import { useEffect, useState, useSyncExternalStore } from 'react';
import type { PromotionRole, Square } from '../game';
import { type Puzzle, PuzzleSolver } from '../puzzles';
import { createAttempt, saveAttempt } from '../store';
import type { ExercisePhase } from './ExerciseScreen';
import { BEFORE_MOVE_MS, useOpponentReply, wait } from './useOpponentReply';

/** Leads a player through one puzzle and keeps the result. */
export function usePuzzle(puzzle: Puzzle, profileId: string) {
  const [solver] = useState(() => new PuzzleSolver(puzzle));
  const { session, color } = solver;
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const [phase, setPhase] = useState<ExercisePhase>('watch');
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

  const theirTurn = state.turn !== color;
  useOpponentReply(session, state, phase === 'wrong' && theirTurn);

  // biome-ignore lint/correctness/useExhaustiveDependencies: every new position is a new step
  useEffect(() => {
    if (phase === 'watch' ? !theirTurn : phase !== 'shown' || solver.finished) return;
    let current = true;
    void wait(BEFORE_MOVE_MS).then(() => {
      if (!current) return;
      solver.advance();
      if (phase === 'watch') setPhase('play');
    });
    return () => {
      current = false;
    };
  }, [solver, theirTurn, state, phase]);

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
