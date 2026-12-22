import { useState } from 'react';
import { type MessageKey, useI18n } from '../i18n';
import { describeMove } from '../i18n/describe';
import { STARS_FOR_A_PUZZLE } from '../progress';
import { type Puzzle, type PuzzleSet, puzzleRating } from '../puzzles';
import { type Profile, useAttempts } from '../store';
import { type ExercisePhase, ExerciseScreen } from './ExerciseScreen';
import { Icon } from './Icon';
import { goBack } from './navigation';
import { SettingsDialog } from './SettingsDialog';
import { ThemePicture } from './ThemePicture';
import { usePuzzle } from './usePuzzle';

const MESSAGES: Record<ExercisePhase, MessageKey> = {
  watch: 'puzzles.watch',
  play: 'puzzles.find',
  wrong: 'puzzles.wrong',
  solved: 'puzzles.solved',
  shown: 'puzzles.shown',
};

interface PuzzleScreenProps {
  puzzle: Puzzle;
  set: PuzzleSet;
  profile: Profile;
  onNext: () => void;
}

export function PuzzleScreen({ puzzle, set, profile, onNext }: PuzzleScreenProps) {
  const { t } = useI18n();
  const { color, session, state, phase, attempt, saveFailed, ...actions } = usePuzzle(
    puzzle,
    profile.id,
  );
  const attempts = useAttempts(profile.id);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const rating = attempts && puzzleRating(attempts);
  const before = attempts && puzzleRating(attempts.filter(({ id }) => id !== attempt.id));
  // Only good news is announced. After a mistake the new rating simply appears.
  const gain = phase === 'solved' && rating && before ? rating - before : 0;

  const last = state.moves.at(-1);
  // After the first right move of a longer solution, say that it was right.
  const halfway = state.moves.length > 1 && (phase === 'play' || phase === 'watch');

  return (
    <ExerciseScreen
      id={puzzle.id}
      title={t('puzzles.title')}
      picture={<ThemePicture set={set} />}
      name={t(`puzzles.${set}`)}
      status={
        <>
          {rating && t('puzzles.rating', { rating })}
          {gain > 0 && <strong className="puzzle-gain"> +{gain}</strong>}
        </>
      }
      session={session}
      state={state}
      color={color}
      phase={phase}
      message={t(halfway ? 'puzzles.more' : MESSAGES[phase])}
      spoken={last && describeMove(t, last)}
      stars={phase === 'solved' ? STARS_FOR_A_PUZZLE : 0}
      nextLabel={t('puzzles.next')}
      onAnswer={actions.answer}
      onShow={actions.showSolution}
      onTryAgain={actions.tryAgain}
      onNext={onNext}
      actions={
        <>
          <button
            type="button"
            onClick={() => goBack({ profileId: profile.id, puzzles: 'themes' })}
          >
            <Icon name="themes" />
            {t('puzzles.themes')}
          </button>
          <button type="button" onClick={() => setSettingsOpen(true)}>
            <Icon name="settings" />
            {t('action.settings')}
          </button>
        </>
      }
    >
      {saveFailed && (
        <p className="game-problem" role="alert">
          {t('puzzles.notSaved')}
        </p>
      )}
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
    </ExerciseScreen>
  );
}
