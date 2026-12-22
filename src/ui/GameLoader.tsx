import { useEffect, useState } from 'react';
import { GameSession } from '../game';
import { watchReplacedGames } from '../remote';
import { getGame, type Profile, type SavedGame } from '../store';
import { GameScreen } from './GameScreen';
import { goBack, goTo, replaceWith } from './navigation';
import { ReviewScreen } from './ReviewScreen';

interface GameLoaderProps {
  id: string;
  /** Look back at the game, once it is finished. */
  review: boolean;
  profile: Profile;
  profiles: readonly Profile[];
}

/** Opens a saved game, or goes home if it is no longer there. */
export function GameLoader({ id, review, profile, profiles }: GameLoaderProps) {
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

  if (!loaded) return null;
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
