import { useState } from 'react';
import { DATE_LOCALES, useI18n } from '../i18n';
import { countStars, countStreak } from '../progress';
import {
  deleteProfile,
  type Profile,
  type SavedGame,
  updateProfile,
  useAttempts,
  useGames,
} from '../store';
import { Avatar } from './Avatar';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { NewGameDialog } from './NewGameDialog';
import { Notices } from './Notices';
import { goBack, goTo, replaceWith } from './navigation';
import { OpponentDialog } from './OpponentDialog';
import { ProfileDialog } from './ProfileDialog';
import { findPlayers } from './players';
import { SettingsDialog } from './SettingsDialog';

/** Older games are still stored, but a longer list would only be in the way. */
const GAMES_SHOWN = 20;

function useResultText() {
  const { t } = useI18n();
  return ({ result }: SavedGame) => {
    if (result === '1-0') return t('result.white');
    if (result === '0-1') return t('result.black');
    if (result === '1/2-1/2') return t('result.draw');
    return t('home.unfinished');
  };
}

export function HomeScreen({ profile, profiles }: { profile: Profile; profiles: Profile[] }) {
  const { locale, t } = useI18n();
  const games = useGames(profile.id);
  const attempts = useAttempts(profile.id);
  const [open, setOpen] = useState<'computer' | 'together' | 'edit' | 'delete' | 'settings'>();
  const close = () => setOpen(undefined);
  const resultText = useResultText();
  // Buttons that appear a moment later would push the others away from under a finger.
  if (!games || !attempts) return null;
  const streak = countStreak(games, attempts);

  const openGame = (gameId: string) => goTo({ profileId: profile.id, gameId });
  const versus = (game: SavedGame) => {
    const { white, black } = findPlayers(game, profiles, t);
    return t('player.versus', { white: white.name, black: black.name });
  };
  const unfinished = games.find(({ result }) => result === '*');
  const others = games.filter((game) => game !== unfinished).slice(0, GAMES_SHOWN);
  const date = new Intl.DateTimeFormat(DATE_LOCALES[locale], { day: 'numeric', month: 'short' });

  return (
    <main className="page">
      <h1 className="home-title">
        <Avatar name={profile.avatar} />
        <span className="player-name">{profile.name}</span>
      </h1>
      <button
        type="button"
        className="home-progress"
        onClick={() => goTo({ profileId: profile.id, progress: true })}
      >
        <span aria-hidden="true">★</span>
        <span className="visually-hidden">{t('progress.stars')}:</span>
        <strong>{countStars(games, attempts)}</strong>
        {streak > 0 && (
          <>
            <Icon name="streak" />
            <span className="visually-hidden">{t('progress.streak')}:</span>
            <strong>{streak}</strong>
          </>
        )}
        <span>{t('progress.title')}</span>
      </button>
      <Notices />
      {unfinished && (
        <button
          type="button"
          className="button-primary button-large"
          onClick={() => openGame(unfinished.id)}
        >
          <strong>{t('home.continue')}</strong>
          <span>{versus(unfinished)}</span>
        </button>
      )}
      <button
        type="button"
        className={unfinished ? 'button-large' : 'button-primary button-large'}
        onClick={() => setOpen('computer')}
      >
        <strong>{t('home.computer')}</strong>
      </button>
      <button type="button" className="button-large" onClick={() => setOpen('together')}>
        <strong>{t('home.together')}</strong>
      </button>
      <button
        type="button"
        className="button-large"
        onClick={() => goTo({ profileId: profile.id, puzzles: 'themes' })}
      >
        <strong>{t('puzzles.title')}</strong>
      </button>
      {others.length > 0 && (
        <section className="saved-games" aria-label={t('home.games')}>
          <h2>{t('home.games')}</h2>
          <ul>
            {others.map((game) => (
              <li key={game.id}>
                <button type="button" onClick={() => openGame(game.id)}>
                  <span className="player-name">{versus(game)}</span>
                  <small>
                    {resultText(game)} · {date.format(game.updatedAt)}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="actions">
        <button type="button" onClick={() => goBack({})}>
          <Icon name="players" />
          {t('home.switch')}
        </button>
        <button type="button" onClick={() => setOpen('edit')}>
          <Icon name="edit" />
          {t('profile.edit')}
        </button>
        <button type="button" onClick={() => setOpen('settings')}>
          <Icon name="settings" />
          {t('action.settings')}
        </button>
      </div>

      {open === 'computer' && (
        <OpponentDialog profileId={profile.id} games={games} onStart={openGame} onClose={close} />
      )}
      {open === 'together' && (
        <NewGameDialog profile={profile} profiles={profiles} onStart={openGame} onClose={close} />
      )}
      {open === 'edit' && (
        <ProfileDialog
          title={t('profile.edit')}
          initial={profile}
          onSave={(details) => {
            void updateProfile(profile.id, details);
            close();
          }}
          onDelete={() => setOpen('delete')}
          onClose={close}
        />
      )}
      {open === 'delete' && (
        <Dialog title={t('profile.deleteQuestion', { name: profile.name })} onClose={close}>
          <p>{t('profile.deleteWarning')}</p>
          <div className="dialog-buttons">
            <button type="button" className="button-primary" onClick={close}>
              {t('dialog.no')}
            </button>
            <button
              type="button"
              onClick={() => {
                replaceWith({});
                void deleteProfile(profile.id);
              }}
            >
              {t('dialog.yes')}
            </button>
          </div>
        </Dialog>
      )}
      {open === 'settings' && <SettingsDialog onClose={close} />}
    </main>
  );
}
