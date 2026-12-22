import { useEffect, useState } from 'react';
import { loadPuzzles, nextPuzzle, type Puzzle, type PuzzleSet } from '../puzzles';
import { listAttempts, type Profile } from '../store';
import { goBack } from './navigation';
import { PuzzleScreen } from './PuzzleScreen';
import { Waiting } from './Waiting';

interface PuzzleLoaderProps {
  set: PuzzleSet;
  profile: Profile;
}

/** Offers one puzzle after another from the chosen theme. */
export function PuzzleLoader({ set, profile }: PuzzleLoaderProps) {
  const [puzzle, setPuzzle] = useState<Puzzle>();
  const [round, setRound] = useState(0);
  const { id } = profile;

  // biome-ignore lint/correctness/useExhaustiveDependencies: every round needs a new puzzle
  useEffect(() => {
    let current = true;
    Promise.all([loadPuzzles(set), listAttempts(id)])
      .then(([puzzles, attempts]) => {
        if (current) setPuzzle(nextPuzzle(puzzles, attempts, id));
      })
      .catch(() => {
        if (current) goBack({ profileId: id, puzzles: 'themes' });
      });
    return () => {
      current = false;
    };
  }, [set, id, round]);

  if (!puzzle) {
    return (
      <Waiting profile={profile} onBack={() => goBack({ profileId: id, puzzles: 'themes' })} />
    );
  }
  return (
    <PuzzleScreen
      key={puzzle.id}
      puzzle={puzzle}
      set={set}
      profile={profile}
      onNext={() => setRound((value) => value + 1)}
    />
  );
}
