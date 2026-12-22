import Dexie, { liveQuery } from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import type { GameSession } from '../game';
import { database, type FamilyLink, type Profile, type PuzzleAttempt } from './database';
import * as games from './games';
import { isWaitingFor, listMatches } from './matches';
import { showWhile, usePending } from './pending';
import * as profiles from './profiles';
import * as puzzles from './puzzles';
import { watched } from './saving';
import { getFamily } from './sharing';

export type { FamilyLink, Preferences, Profile, PuzzleAttempt, SavedGame } from './database';
export { computerColor, countWins, getGame } from './games';
export { isWaitingFor, openMatch, sideOf, toGame } from './matches';
export { combineProfiles, listProfiles, type ProfileDetails } from './profiles';
export { createAttempt, listAttempts } from './puzzles';
export { useSaving } from './saving';
export {
  enterFamily,
  exitFamily,
  getFamily,
  nextBatch,
  receive,
  updateFamily,
} from './sharing';

// These are for the screens. They keep an eye on saving, which another open copy can hold up.

export const createProfile = (details: profiles.ProfileDetails) =>
  watched(profiles.createProfile(details));

export const createGame = (game: Parameters<typeof games.createGame>[0]) =>
  watched(games.createGame(game));

export const saveGame = (id: string, session: GameSession) => watched(games.saveGame(id, session));

export const saveAttempt = (attempt: PuzzleAttempt) => watched(puzzles.saveAttempt(attempt));

/** Shown at once, like the two below. The app says so if one of them could not be saved. */
export const updateProfile = (id: string, details: Partial<profiles.ProfileDetails>) =>
  showWhile({ kind: 'changed', id, details }, profiles.updateProfile(id, details));

export const deleteProfile = (id: string) =>
  showWhile({ kind: 'deleted', id }, profiles.deleteProfile(id));

export const deleteGame = (id: string) => showWhile({ kind: 'deleted', id }, games.deleteGame(id));

/** Every player on this device, oldest first. Undefined while loading. */
export const useProfiles = () => usePending(useLiveQuery(() => profiles.listProfiles()));

/** The family of this device, or null when it is not in one. Undefined while loading. */
export const useFamilyLink = () => useLiveQuery(async () => (await getFamily()) ?? null);

/** Calls back at the start and whenever this device joins or leaves a family. */
export const watchFamily = (listener: (link: FamilyLink | undefined) => void) =>
  liveQuery(() => getFamily()).subscribe(listener);

/** Remote games of everyone in the family, also those not started yet. */
export const useMatches = () => useLiveQuery(() => listMatches());

/** One remote game, or null when there is none with this id. Undefined while loading. */
export const useMatch = (id: string) =>
  useLiveQuery(async () => (await database.matches.get(id)) ?? null, [id]);

/** The families that are linked to this one. */
export const useHouseholds = () => useLiveQuery(() => database.households.toArray());

/** Players that someone on another device is waiting for. */
export function useAwaited(players: readonly Profile[]): ReadonlySet<string> {
  const matches = useMatches() ?? [];
  return new Set(
    players
      .filter(({ id }) => matches.some((match) => isWaitingFor(match, id)))
      .map(({ id }) => id),
  );
}

/** How many changes still have to reach the family. */
export const useUnsentCount = () => useLiveQuery(() => database.unsent.count()) ?? 0;

/** Calls back at the start and whenever something is waiting to be sent. */
export const watchUnsent = (listener: (count: number) => void) =>
  liveQuery(() => database.unsent.toArray()).subscribe((unsent) => listener(unsent.length));

/** One player's games, latest first. Undefined while loading. */
export const useGames = (profileId: string) =>
  usePending(useLiveQuery(() => games.listGames(profileId), [profileId]));

/** One player's attempts at puzzles, oldest first. Undefined while loading. */
export const useAttempts = (profileId: string) =>
  useLiveQuery(() => puzzles.listAttempts(profileId), [profileId]);

/** Whether something went wrong with what is saved, and not in the app itself. */
export const isStorageError = (error: unknown) => error instanceof Dexie.DexieError;

/** Asks the browser not to clear saved games when the device runs low on space. */
export async function keepStorage() {
  try {
    await navigator.storage?.persist?.();
  } catch {
    // Only a request. Everything works without it.
  }
}
