import { liveQuery } from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { database } from './database';
import { listGames } from './games';
import { listProfiles } from './profiles';
import { listAttempts } from './puzzles';
import { getFamily } from './sharing';

export type { FamilyLink, Preferences, Profile, PuzzleAttempt, SavedGame } from './database';
export { computerColor, countWins, createGame, deleteGame, getGame, saveGame } from './games';
export {
  combineProfiles,
  createProfile,
  deleteProfile,
  listProfiles,
  type ProfileDetails,
  updateProfile,
} from './profiles';
export { createAttempt, listAttempts, saveAttempt } from './puzzles';
export {
  enterFamily,
  exitFamily,
  getFamily,
  nextBatch,
  receive,
  updateFamily,
} from './sharing';

/** Every player on this device, oldest first. Undefined while loading. */
export const useProfiles = () => useLiveQuery(() => listProfiles());

/** The family of this device, or null when it is not in one. Undefined while loading. */
export const useFamilyLink = () => useLiveQuery(async () => (await getFamily()) ?? null);

/** How many changes still have to reach the family. */
export const useUnsentCount = () => useLiveQuery(() => database.unsent.count()) ?? 0;

/** Calls back at the start and whenever something is waiting to be sent. */
export const watchUnsent = (listener: (count: number) => void) =>
  liveQuery(() => database.unsent.toArray()).subscribe((unsent) => listener(unsent.length));

/** One player's games, latest first. Undefined while loading. */
export const useGames = (profileId: string) =>
  useLiveQuery(() => listGames(profileId), [profileId]);

/** One player's attempts at puzzles, oldest first. Undefined while loading. */
export const useAttempts = (profileId: string) =>
  useLiveQuery(() => listAttempts(profileId), [profileId]);

/** Asks the browser not to clear saved games when the device runs low on space. */
export async function keepStorage() {
  try {
    await navigator.storage?.persist?.();
  } catch {
    // Only a request. Everything works without it.
  }
}
