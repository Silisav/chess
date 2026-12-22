import { useState } from 'react';
import { Board, PieceIcon } from '../board';
import type { MessageKey } from '../i18n';
import { useI18n } from '../i18n';
import { describeMove } from '../i18n/describe';
import { type Puzzle, type PuzzleSet, puzzleRating } from '../puzzles';
import { type Profile, useAttempts } from '../store';
import { Icon } from './Icon';
import { goBack } from './navigation';
import { PromotionDialog } from './PromotionDialog';
import { SettingsDialog } from './SettingsDialog';
import { ThemePicture } from './ThemePicture';
import { useBoardMoves } from './useBoardMoves';
import { type PuzzlePhase, usePuzzle } from './usePuzzle';

const MESSAGES: Record<PuzzlePhase, MessageKey> = {
  watch: 'puzzles.watch',
  play: 'puzzles.find',
  wrong: 'puzzles.wrong',
  solved: 'puzzles.solved',
  shown: 'puzzles.shown',
};

/** Shapes as well as colours tell a right move from a wrong one. */
const MARKS: Partial<Record<PuzzlePhase, string>> = { wrong: '✗', solved: '✓' };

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
  const moves = useBoardMoves(session, actions.answer);
  const attempts = useAttempts(profile.id);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const rating = attempts && puzzleRating(attempts);
  const before = attempts && puzzleRating(attempts.filter(({ id }) => id !== attempt.id));
  // Only good news is announced. After a mistake the new rating simply appears.
  const gain = phase === 'solved' && rating && before ? rating - before : 0;

  const last = state.moves.at(-1);
  // After the first right move of a longer solution, say that it was right.
  const halfway = state.moves.length > 1 && (phase === 'play' || phase === 'watch');
  const message = t(halfway ? 'puzzles.more' : MESSAGES[phase]);

  return (
    <main className="game puzzle" data-puzzle={puzzle.id} data-phase={phase}>
      <h1 className="visually-hidden">{t('puzzles.title')}</h1>
      <div className="player">
        <ThemePicture set={set} />
        <span className="player-name">{t(`puzzles.${set}`)}</span>
        <span className="player-status">
          {rating && t('puzzles.rating', { rating })}
          {gain > 0 && <strong className="puzzle-gain"> +{gain}</strong>}
        </span>
      </div>
      <Board
        state={state}
        orientation={color}
        facing={false}
        locked={phase !== 'play'}
        revision={moves.revision}
        onMove={moves.onMove}
      />
      <div className="player puzzle-message">
        <PieceIcon color={color} piece="king" />
        <span>{message}</span>
        {MARKS[phase] && <strong aria-hidden="true">{MARKS[phase]}</strong>}
      </div>
      <div className="puzzle-next">
        {(phase === 'watch' || phase === 'play') && (
          <button type="button" disabled={phase === 'watch'} onClick={actions.showSolution}>
            {t('puzzles.showSolution')}
          </button>
        )}
        {phase === 'wrong' && (
          <button type="button" className="button-primary" onClick={actions.tryAgain}>
            {t('puzzles.tryAgain')}
          </button>
        )}
        {(phase === 'solved' || phase === 'shown') && (
          <button type="button" className="button-primary" onClick={onNext}>
            {t('puzzles.next')}
          </button>
        )}
      </div>
      <div className="actions">
        <button type="button" onClick={() => goBack({ profileId: profile.id, puzzles: 'themes' })}>
          <Icon name="themes" />
          {t('puzzles.themes')}
        </button>
        <button type="button" onClick={() => setSettingsOpen(true)}>
          <Icon name="settings" />
          {t('action.settings')}
        </button>
      </div>
      <p className="visually-hidden" aria-live="polite" data-testid="announcement">
        {last && `${describeMove(t, last)}. `}
        {message}
      </p>

      {saveFailed && (
        <p className="game-problem" role="alert">
          {t('puzzles.notSaved')}
        </p>
      )}
      {moves.promoting && (
        <PromotionDialog
          color={color}
          upsideDown={false}
          onChoose={moves.finishPromotion}
          onCancel={() => moves.finishPromotion()}
        />
      )}
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
    </main>
  );
}
