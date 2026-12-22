import { useLiveQuery } from 'dexie-react-hooks';
import { listGames } from './games';
import { listProfiles } from './profiles';

export type { Preferences, Profile, SavedGame } from './database';
export { computerColor, countWins, createGame, getGame, saveGame } from './games';
export { createProfile, deleteProfile, type ProfileDetails, updateProfile } from './profiles';

/** Every player on this device, oldest first. Undefined while loading. */
export const useProfiles = () => useLiveQuery(() => listProfiles());

/** One player's games, latest first. Undefined while loading. */
export const useGames = (profileId: string) =>
  useLiveQuery(() => listGames(profileId), [profileId]);

/** Asks the browser not to clear saved games when the device runs low on space. */
export async function keepStorage() {
  try {
    await navigator.storage?.persist?.();
  } catch {
    // Only a request. Everything works without it.
  }
}
