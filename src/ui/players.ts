import type { Translate } from '../i18n';
import { type OpponentLevel, opponentName } from '../opponents';
import type { AvatarName } from '../profiles/avatars';
import { computerColor, type Profile, type SavedGame } from '../store';

export interface Player {
  name: string;
  /** Null for a guest. */
  avatar: AvatarName | null;
  /** Set when this is a computer opponent. */
  level?: OpponentLevel;
}

/** Who to show for each colour: a player, a guest without a profile, or the computer. */
export function findPlayers(
  game: SavedGame,
  profiles: readonly Profile[],
  t: Translate,
): { white: Player; black: Player } {
  // Someone in another family has no profile here.
  if (game.match) return game.match;
  const computer = computerColor(game);
  const find = (color: 'white' | 'black', id: string | null): Player => {
    if (color === computer) {
      const level = game.opponentLevel as OpponentLevel;
      return { name: opponentName(t, level), avatar: null, level };
    }
    const profile = profiles.find((candidate) => candidate.id === id);
    return { name: profile?.name ?? t('player.guest'), avatar: profile?.avatar ?? null };
  };
  return { white: find('white', game.whiteProfileId), black: find('black', game.blackProfileId) };
}
