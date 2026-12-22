import { useI18n } from '../i18n';
import { PUZZLE_SETS, type PuzzleSet, puzzleRating } from '../puzzles';
import { type Profile, useAttempts } from '../store';
import { goBack, goTo } from './navigation';
import { Screen } from './Screen';
import { ThemePicture } from './ThemePicture';
import { TopBar } from './TopBar';

/** Choosing what kind of puzzle to solve. */
export function PuzzleThemesScreen({ profile }: { profile: Profile }) {
  const { t } = useI18n();
  const attempts = useAttempts(profile.id);
  const solved = (set: PuzzleSet) =>
    attempts?.filter((attempt) => attempt.solved && attempt.theme === set).length ?? 0;

  return (
    <Screen className="page">
      <TopBar profile={profile} onBack={() => goBack({ profileId: profile.id })}>
        <h1>{t('puzzles.title')}</h1>
      </TopBar>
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
    </Screen>
  );
}
