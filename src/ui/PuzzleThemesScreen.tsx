import { useState } from 'react';
import { useI18n } from '../i18n';
import { PUZZLE_SETS, type PuzzleSet, puzzleRating } from '../puzzles';
import { type Profile, useAttempts } from '../store';
import { Icon } from './Icon';
import { goBack, goTo } from './navigation';
import { SettingsDialog } from './SettingsDialog';
import { ThemePicture } from './ThemePicture';

/** Choosing what kind of puzzle to solve. */
export function PuzzleThemesScreen({ profile }: { profile: Profile }) {
  const { t } = useI18n();
  const attempts = useAttempts(profile.id);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const solved = (set: PuzzleSet) =>
    attempts?.filter((attempt) => attempt.solved && attempt.theme === set).length ?? 0;

  return (
    <main className="page">
      <h1>{t('puzzles.title')}</h1>
      <p className="puzzle-rating">
        {attempts && t('puzzles.rating', { rating: puzzleRating(attempts) })}
      </p>
      <div className="themes">
        {PUZZLE_SETS.map((set) => {
          const count = solved(set);
          return (
            <button
              key={set}
              type="button"
              onClick={() => goTo({ profileId: profile.id, puzzles: set })}
            >
              <ThemePicture set={set} />
              <span>{t(`puzzles.${set}`)}</span>
              {count > 0 && <small>{t('puzzles.solvedCount', { count })}</small>}
            </button>
          );
        })}
      </div>
      <div className="actions">
        <button type="button" onClick={() => goBack({ profileId: profile.id })}>
          <Icon name="home" />
          {t('action.home')}
        </button>
        <button type="button" onClick={() => setSettingsOpen(true)}>
          <Icon name="settings" />
          {t('action.settings')}
        </button>
      </div>
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
    </main>
  );
}
