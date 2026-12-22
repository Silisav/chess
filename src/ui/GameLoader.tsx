import { useEffect, useState } from 'react';
import { GameSession } from '../game';
import { getGame, type Profile, type SavedGame } from '../store';
import { GameScreen } from './GameScreen';
import { goBack, replaceWith } from './navigation';

interface GameLoaderProps {
  id: string;
  profile: Profile;
  profiles: readonly Profile[];
}

/** Opens a saved game, or goes home if it is no longer there. */
export function GameLoader({ id, profile, profiles }: GameLoaderProps) {
  const [loaded, setLoaded] = useState<{ game: SavedGame; session: GameSession }>();
  const home = { profileId: profile.id };
  const { profileId } = home;

  useEffect(() => {
    let current = true;
    getGame(id)
      .then((game) => {
        if (!current) return;
        if (game) setLoaded({ game, session: GameSession.fromPgn(game.pgn) });
        else goBack({ profileId });
      })
      .catch(() => {
        if (current) goBack({ profileId });
      });
    return () => {
      current = false;
    };
  }, [id, profileId]);

  if (!loaded) return null;
  return (
    <GameScreen
      {...loaded}
      profile={profile}
      profiles={profiles}
      onHome={() => goBack(home)}
      onNewGame={(gameId) => replaceWith({ ...home, gameId })}
    />
  );
}
