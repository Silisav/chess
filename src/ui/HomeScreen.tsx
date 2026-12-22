import { useState } from 'react';
import { PieceIcon } from '../board';
import { DATE_LOCALES, useI18n } from '../i18n';
import { countStars, countStreak } from '../progress';
import { useOnline } from '../remote';
import {
  deleteGame,
  type Profile,
  type SavedGame,
  useAttempts,
  useGames,
  useMatches,
} from '../store';
import { Avatar } from './Avatar';
import { ChallengeDialog } from './ChallengeDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { FamilyPicture } from './FamilyPicture';
import { Icon } from './Icon';
import { MatchList } from './MatchList';
import { NewGameDialog } from './NewGameDialog';
import { Notices } from './Notices';
import { goBack, goTo } from './navigation';
import { OpponentDialog } from './OpponentDialog';
import { OpponentPicture } from './OpponentPicture';
import { findPlayers } from './players';
import { RobotPicture } from './RobotPicture';
import { Screen } from './Screen';
import { ThemePicture } from './ThemePicture';
import { TopBar } from './TopBar';
import { UnfinishedDialog } from './UnfinishedDialog';
import { Waiting } from './Waiting';

/** Older games are still stored, but a longer list would only be in the way. */
const GAMES_SHOWN = 20;

type Mode = SavedGame['mode'];

/** How a game ended, in a few words. */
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
  const matches = useMatches();
  const online = useOnline();
  /** Starting a game, after a question if another one of that kind is not over. */
  const [starting, setStarting] = useState<{ mode: Mode; unfinished?: SavedGame | undefined }>();
  const [deleting, setDeleting] = useState<SavedGame>();
  const [inviting, setInviting] = useState(false);
  const close = () => setStarting(undefined);
  const resultText = useResultText();
  // Buttons that appear a moment later would push the others away from under a finger.
  if (!games || !attempts || !matches) {
    return <Waiting profile={profile} onBack={() => goBack({})} />;
  }
  const streak = countStreak(games, attempts);

  const openGame = (gameId: string) => goTo({ profileId: profile.id, gameId });
  const versus = (game: SavedGame) => {
    const { white, black } = findPlayers(game, profiles, t);
    return t('player.versus', { white: white.name, black: black.name });
  };
  const start = (mode: Mode) =>
    setStarting({
      mode,
      unfinished: games.find((game) => game.mode === mode && game.result === '*'),
    });
  // Those with people on other devices have a place of their own until they are over.
  const listed = games.filter(({ match }) => match?.state !== 'playing');
  const unfinished = listed.find(({ result }) => result === '*');
  const others = listed.filter((game) => game !== unfinished).slice(0, GAMES_SHOWN);
  const date = new Intl.DateTimeFormat(DATE_LOCALES[locale], { day: 'numeric', month: 'short' });

  const deleteButton = (game: SavedGame) => (
    <button
      type="button"
      className="icon-button"
      aria-label={t('home.delete', { game: versus(game) })}
      onClick={() => setDeleting(game)}
    >
      <Icon name="trash" />
    </button>
  );

  function rival(game: SavedGame) {
    const { white, black } = findPlayers(game, profiles, t);
    const { level, avatar } = game.whiteProfileId === profile.id ? black : white;
    return level ? <OpponentPicture level={level} /> : <Avatar name={avatar} />;
  }

  return (
    <Screen className="page home">
      <TopBar profile={profile} onBack={() => goBack({})} backLabel={t('home.switch')} />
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
        <Icon name="forward" />
      </button>
      <Notices />
      <MatchList profile={profile} matches={matches} onOpen={openGame} />
      {unfinished && (
        <div className="game-row">
          <button
            type="button"
            className="button-primary home-continue"
            onClick={() => openGame(unfinished.id)}
          >
            {rival(unfinished)}
            <span>
              <strong>{t('home.continue')}</strong>
              <small>{versus(unfinished)}</small>
            </span>
          </button>
          {deleteButton(unfinished)}
        </div>
      )}
      <div className="home-choices">
        <button type="button" onClick={() => start('computer')}>
          <RobotPicture />
          {t('home.computer')}
        </button>
        <button type="button" onClick={() => start('local')}>
          <span className="home-kings" aria-hidden="true">
            <PieceIcon color="white" piece="king" />
            <PieceIcon color="black" piece="king" />
          </span>
          {t('home.together')}
        </button>
        <button type="button" disabled={!online} onClick={() => setInviting(true)}>
          <FamilyPicture />
          <span>
            {t('home.family')}
            {!online && <small>{t('match.needsInternet')}</small>}
          </span>
        </button>
        <button type="button" onClick={() => goTo({ profileId: profile.id, puzzles: 'themes' })}>
          <ThemePicture set="fork" />
          {t('puzzles.title')}
        </button>
      </div>
      {others.length > 0 && (
        <section className="saved-games" aria-label={t('home.games')}>
          <h2>{t('home.games')}</h2>
          <ul>
            {others.map((game) => (
              <li key={game.id} className="game-row">
                <button type="button" className="saved-game" onClick={() => openGame(game.id)}>
                  <span className="player-name">{versus(game)}</span>
                  <small>
                    {resultText(game)} · {date.format(game.updatedAt)}
                  </small>
                </button>
                {/* Finished games count for stars and open opponents, so they stay. */}
                {game.result === '*' && deleteButton(game)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {starting?.unfinished && (
        <UnfinishedDialog
          versus={versus(starting.unfinished)}
          onContinue={() => starting.unfinished && openGame(starting.unfinished.id)}
          onNewGame={() => setStarting({ mode: starting.mode })}
          onClose={close}
        />
      )}
      {starting?.mode === 'computer' && !starting.unfinished && (
        <OpponentDialog profileId={profile.id} games={games} onStart={openGame} onClose={close} />
      )}
      {starting?.mode === 'local' && !starting.unfinished && (
        <NewGameDialog profile={profile} profiles={profiles} onStart={openGame} onClose={close} />
      )}
      {inviting && (
        <ChallengeDialog
          profile={profile}
          profiles={profiles}
          onSent={(id) => {
            setInviting(false);
            // The two may have a game already. A new one waits here for an answer.
            if (matches.some((match) => match.id === id && match.state === 'playing')) openGame(id);
          }}
          onClose={() => setInviting(false)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={t('home.deleteQuestion')}
          onNo={() => setDeleting(undefined)}
          onYes={() => {
            deleteGame(deleting.id);
            setDeleting(undefined);
          }}
        >
          {versus(deleting)}
        </ConfirmDialog>
      )}
    </Screen>
  );
}
