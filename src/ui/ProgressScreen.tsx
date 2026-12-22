import { DATE_LOCALES, useI18n } from '../i18n';
import { countResults, countStars, countStreak, extremes, themeProgress } from '../progress';
import { ratingHistory } from '../puzzles';
import { type Profile, useAttempts, useGames } from '../store';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { goBack } from './navigation';
import { RatingChart } from './RatingChart';
import './progress.css';

/** How a player is doing, simple enough for a parent to read at a glance. */
export function ProgressScreen({ profile }: { profile: Profile }) {
  const { locale, t } = useI18n();
  const games = useGames(profile.id);
  const attempts = useAttempts(profile.id);
  if (!games || !attempts) return null;

  const results = countResults(games);
  const themes = themeProgress(attempts);
  const { strongest, weakest } = extremes(themes);
  const [first, last] = [attempts[0], attempts.at(-1)];
  const date = new Intl.DateTimeFormat(DATE_LOCALES[locale], { day: 'numeric', month: 'short' });
  const totals = [
    { name: 'stars', value: `★ ${countStars(games, attempts)}` },
    { name: 'streak', value: countStreak(games, attempts) },
    { name: 'games', value: games.filter(({ finishedAt }) => finishedAt !== null).length },
    { name: 'solved', value: attempts.filter(({ solved }) => solved).length },
  ] as const;

  return (
    <main className="page">
      <h1 className="home-title">
        <Avatar name={profile.avatar} />
        {t('progress.title')}
      </h1>
      <dl className="totals">
        {totals.map(({ name, value }) => (
          <div key={name}>
            <dt>{t(`progress.${name}`)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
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
      <section className="progress-section">
        <h2>{t('progress.rating')}</h2>
        {first && last ? (
          <RatingChart
            history={ratingHistory(attempts)}
            dates={[date.format(first.attemptedAt), date.format(last.attemptedAt)]}
          />
        ) : (
          <p>{t('progress.empty')}</p>
        )}
      </section>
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
      <div className="actions">
        <button type="button" onClick={() => goBack({ profileId: profile.id })}>
          <Icon name="home" />
          {t('action.home')}
        </button>
      </div>
    </main>
  );
}
