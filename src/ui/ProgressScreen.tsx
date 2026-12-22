import { DATE_LOCALES, useI18n } from '../i18n';
import {
  countResults,
  countStars,
  countStreak,
  extremes,
  STARS_FOR_A_PUZZLE,
  STARS_FOR_A_WIN,
  suggestTheme,
  themeProgress,
} from '../progress';
import { ratingHistory } from '../puzzles';
import { type Profile, useAttempts, useGames } from '../store';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { goBack, goTo } from './navigation';
import { RatingChart } from './RatingChart';
import { Screen } from './Screen';
import { ThemePicture } from './ThemePicture';
import { TopBar } from './TopBar';
import { Waiting } from './Waiting';
import './progress.css';

/** How a player is doing: what matters to a child first, the rest for whoever wants it. */
export function ProgressScreen({ profile }: { profile: Profile }) {
  const { locale, t } = useI18n();
  const games = useGames(profile.id);
  const attempts = useAttempts(profile.id);
  if (!games || !attempts) {
    return <Waiting profile={profile} onBack={() => goBack({ profileId: profile.id })} />;
  }

  const results = countResults(games);
  const themes = themeProgress(attempts);
  const { strongest, weakest } = extremes(themes);
  const [first, last] = [attempts[0], attempts.at(-1)];
  const date = new Intl.DateTimeFormat(DATE_LOCALES[locale], { day: 'numeric', month: 'short' });
  const suggested = suggestTheme(themes);
  // A row of zeros would tell a new player nothing.
  const totals = [
    { name: 'games', value: games.filter(({ finishedAt }) => finishedAt !== null).length },
    { name: 'solved', value: attempts.filter(({ solved }) => solved).length },
  ] as const;
  const counted = totals.filter(({ value }) => value > 0);
  const playedComputer = results.won + results.drawn + results.lost > 0;

  return (
    <Screen className="page">
      <TopBar profile={profile} onBack={() => goBack({ profileId: profile.id })}>
        <h1>
          <Avatar name={profile.avatar} /> {t('progress.title')}
        </h1>
      </TopBar>
      <dl className="totals totals-main">
        <div>
          <dt>{t('progress.stars')}</dt>
          <dd>★ {countStars(games, attempts)}</dd>
        </div>
        <div>
          <dt>{t('progress.streak')}</dt>
          <dd>
            <Icon name="streak" /> {countStreak(games, attempts)}
          </dd>
        </div>
      </dl>
      <p className="star-rules">
        {t('progress.starRules', { win: STARS_FOR_A_WIN, puzzle: STARS_FOR_A_PUZZLE })}
      </p>
      <button
        type="button"
        className="suggestion"
        onClick={() => goTo({ profileId: profile.id, puzzles: suggested })}
      >
        <ThemePicture set={suggested} />
        <span className="suggestion-text">
          {t('progress.practise')}
          <strong>{t(`puzzles.${suggested}`)}</strong>
        </span>
        <Icon name="forward" />
      </button>
      {(counted.length > 0 || playedComputer || attempts.length > 0) && (
        <details className="progress-more">
          <summary>{t('progress.more')}</summary>
          {counted.length > 0 && (
            <dl className="totals">
              {counted.map(({ name, value }) => (
                <div key={name}>
                  <dt>{t(`progress.${name}`)}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {playedComputer && (
            <section className="progress-section">
              <h2>{t('progress.computer')}</h2>
              <dl className="totals totals-small">
                {(['won', 'drawn', 'lost'] as const).map((name) => (
                  <div key={name}>
                    <dt>{t(`progress.${name}`)}</dt>
                    <dd>{results[name]}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {first && last && (
            <section className="progress-section">
              <h2>{t('progress.rating')}</h2>
              <RatingChart
                history={ratingHistory(attempts)}
                dates={[date.format(first.attemptedAt), date.format(last.attemptedAt)]}
              />
            </section>
          )}
          {themes.length > 0 && (
            <section className="progress-section">
              <h2>{t('progress.themes')}</h2>
              <ul className="theme-bars">
                {themes.map(({ theme, tries, share }) => {
                  const percent = Math.round(share * 100);
                  return (
                    <li key={theme}>
                      <span>
                        {t(`puzzles.${theme}`)}
                        {theme === strongest && <strong>{t('progress.strongest')}</strong>}
                        {theme === weakest && <strong>{t('progress.weakest')}</strong>}
                      </span>
                      <span>{t('progress.share', { percent, count: tries })}</span>
                      <span className="theme-bar" aria-hidden="true">
                        <span style={{ width: `${percent}%` }} />
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </details>
      )}
    </Screen>
  );
}
