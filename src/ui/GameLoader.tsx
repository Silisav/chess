import { useEffect, useState } from 'react';
import { GameSession } from '../game';
import type { Match } from '../remote';
import { watchReplacedGames } from '../remote';
import { getGame, openMatch, type Profile, type SavedGame, toGame, useMatch } from '../store';
import { GameScreen } from './GameScreen';
import { goBack, goTo, replaceWith } from './navigation';
import { RemoteGameScreen } from './RemoteGameScreen';
import { ReviewScreen } from './ReviewScreen';
import { Waiting } from './Waiting';

interface GameLoaderProps {
  id: string;
  /** Look back at the game, once it is finished. */
  review: boolean;
  profile: Profile;
  profiles: readonly Profile[];
}

/** Opens a game with someone on another device, once it has started. */
function RemoteGame({ match, review, profile, profiles }: GameLoaderProps & { match: Match }) {
  const home = { profileId: profile.id };
  const { profileId } = home;
  const { id } = match;
  const started = match.state === 'playing' || match.state === 'over';
  useEffect(() => {
    if (!started) goBack({ profileId });
  }, [started, profileId]);
  if (!started) return null;
  if (review && match.state === 'over') {
    return (
      <ReviewScreen
        game={toGame(match)}
        session={openMatch(match)}
        profile={profile}
        profiles={profiles}
        onClose={() => goBack({ ...home, gameId: id })}
      />
    );
  }
  return (
    <RemoteGameScreen
      match={match}
      profile={profile}
      profiles={profiles}
      onHome={() => goBack(home)}
      onReview={() => goTo({ ...home, gameId: id, review: true })}
      // The invitation waits on the home screen, like every other one.
      onInvited={() => goBack(home)}
    />
  );
}

/** Opens a game, wherever it is played. */
export function GameLoader(props: GameLoaderProps) {
  const match = useMatch(props.id);
  if (match === undefined) {
    const { profile } = props;
    return <Waiting profile={profile} onBack={() => goBack({ profileId: profile.id })} />;
  }
  return match ? <RemoteGame {...props} match={match} /> : <LocalGame {...props} />;
}

/** Opens a game saved on this device, or goes home if it is no longer there. */
function LocalGame({ id, review, profile, profiles }: GameLoaderProps) {
  const [loaded, setLoaded] = useState<{
    game: SavedGame;
    session: GameSession;
    version: number;
  }>();
  const home = { profileId: profile.id };
  const { profileId } = home;
  /** Goes up when another device has continued the game. */
  const [version, setVersion] = useState(0);

  useEffect(
    () =>
      watchReplacedGames((ids) => {
        if (ids.includes(id)) setVersion((value) => value + 1);
      }),
    [id],
  );

  useEffect(() => {
    let current = true;
    getGame(id)
      .then((game) => {
        if (!current) return;
        if (game) setLoaded({ game, session: GameSession.fromPgn(game.pgn), version });
        else goBack({ profileId });
      })
      .catch(() => {
        if (current) goBack({ profileId });
      });
    return () => {
      current = false;
    };
  }, [id, profileId, version]);

  if (!loaded) return <Waiting profile={profile} onBack={() => goBack(home)} />;
  const { game, session } = loaded;
  if (review && session.getState().status.kind !== 'playing') {
    return (
      <ReviewScreen
        key={loaded.version}
        game={game}
        session={session}
        profile={profile}
        profiles={profiles}
        onClose={() => goBack({ ...home, gameId: id })}
      />
    );
  }
  return (
    <GameScreen
      key={loaded.version}
      game={game}
      session={session}
      profile={profile}
      profiles={profiles}
      onHome={() => goBack(home)}
      onReview={() => goTo({ ...home, gameId: id, review: true })}
      onNewGame={(gameId) => replaceWith({ ...home, gameId })}
    />
  );
}
