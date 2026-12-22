import type { Translate } from '../i18n';
import type { Profile, SavedGame } from '../store';

/** The names to show for a game, using "guest" for anyone without a profile. */
export function findPlayers(game: SavedGame, profiles: readonly Profile[], t: Translate) {
  const find = (id: string | null) => {
    const profile = profiles.find((candidate) => candidate.id === id);
    return { name: profile?.name ?? t('player.guest'), avatar: profile?.avatar ?? null };
  };
  return { white: find(game.whiteProfileId), black: find(game.blackProfileId) };
}

export type Player = ReturnType<typeof findPlayers>['white'];
