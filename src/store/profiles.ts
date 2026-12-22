import { type Database, database, type Preferences, type Profile } from './database';

export type ProfileDetails = Pick<Profile, 'name' | 'avatar'> & Preferences;

export async function createProfile(details: ProfileDetails, db: Database = database) {
  const now = Date.now();
  const profile: Profile = { ...details, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
  await db.profiles.add(profile);
  return profile;
}

export async function updateProfile(
  id: string,
  changes: Partial<ProfileDetails>,
  db: Database = database,
) {
  await db.profiles.update(id, { ...changes, updatedAt: Date.now() });
}

export const listProfiles = (db: Database = database) => db.profiles.orderBy('createdAt').toArray();

/**
 * Removes a player. Games they shared with another player stay in that player's list,
 * with a guest in the empty place. Games nobody else was part of are removed too,
 * and so are the player's puzzle attempts.
 */
export async function deleteProfile(id: string, db: Database = database) {
  await db.transaction('rw', db.profiles, db.games, db.puzzleAttempts, async () => {
    await db.profiles.delete(id);
    await db.puzzleAttempts.where('profileId').equals(id).delete();
    const games = await db.games.where('profileIds').equals(id).toArray();
    for (const game of games) {
      const profileIds = game.profileIds.filter((other) => other !== id);
      if (profileIds.length === 0) {
        await db.games.delete(game.id);
      } else {
        await db.games.put({
          ...game,
          profileIds,
          whiteProfileId: game.whiteProfileId === id ? null : game.whiteProfileId,
          blackProfileId: game.blackProfileId === id ? null : game.blackProfileId,
        });
      }
    }
  });
}
