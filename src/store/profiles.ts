import { type Database, database, type Preferences, type Profile } from './database';
import { note, noting } from './unsent';

export type ProfileDetails = Pick<Profile, 'name' | 'avatar'> & Preferences;

export async function createProfile(details: ProfileDetails, db: Database = database) {
  const now = Date.now();
  const profile: Profile = { ...details, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
  await db.transaction('rw', [db.profiles, ...noting(db)], async () => {
    await db.profiles.add(profile);
    await note(db, 'profile', [profile.id]);
  });
  return profile;
}

export async function updateProfile(
  id: string,
  changes: Partial<ProfileDetails>,
  db: Database = database,
) {
  const now = Date.now();
  await db.transaction('rw', [db.profiles, ...noting(db)], async () => {
    const profile = await db.profiles.get(id);
    if (!profile) return;
    const times = Object.fromEntries(Object.keys(changes).map((name) => [name, now]));
    const changedAt = { ...profile.changedAt, ...times };
    await db.profiles.put({ ...profile, ...changes, changedAt, updatedAt: now });
    await note(db, 'profile', [id]);
  });
}

export const listProfiles = (db: Database = database) => db.profiles.orderBy('createdAt').toArray();

/**
 * Removes a player. Games they shared with another player stay in that player's list,
 * with a guest in the empty place. Games nobody else was part of are removed too,
 * and so are the player's puzzle attempts.
 */
export async function deleteProfile(id: string, db: Database = database) {
  const tables = [db.profiles, db.games, db.puzzleAttempts, ...noting(db)];
  await db.transaction('rw', tables, async () => {
    await db.profiles.delete(id);
    await note(db, 'profile', [id]);
    const attempts = await db.puzzleAttempts.where('profileId').equals(id).primaryKeys();
    await db.puzzleAttempts.bulkDelete(attempts);
    await note(db, 'attempt', attempts);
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
    await note(
      db,
      'game',
      games.map((game) => game.id),
    );
  });
}

/**
 * Joins two entries for the same person, such as one made on each device before they were
 * in a family. All games and attempts go to the one that stays.
 */
export async function combineProfiles(from: string, into: string, db: Database = database) {
  const tables = [db.profiles, db.games, db.puzzleAttempts, db.matches, ...noting(db)];
  const renamed = (id: string | null) => (id === from ? into : id);
  await db.transaction('rw', tables, async () => {
    if (from === into || !(await db.profiles.get(into))) return;
    const games = await db.games.where('profileIds').equals(from).toArray();
    await db.games.bulkPut(
      games.map((game) => ({
        ...game,
        profileIds: [...new Set(game.profileIds.map((id) => (id === from ? into : id)))],
        whiteProfileId: renamed(game.whiteProfileId),
        blackProfileId: renamed(game.blackProfileId),
      })),
    );
    await note(
      db,
      'game',
      games.map(({ id }) => id),
    );
    // Remote games from an earlier family. Those of this one belong to the server.
    await db.matches
      .filter(({ state }) => state === 'over')
      .modify(({ white, black }) => {
        for (const player of [white, black]) if (player.ours) player.id = renamed(player.id) ?? '';
      });
    const attempts = await db.puzzleAttempts.where('profileId').equals(from).toArray();
    await db.puzzleAttempts.bulkPut(attempts.map((one) => ({ ...one, profileId: into })));
    await note(
      db,
      'attempt',
      attempts.map(({ id }) => id),
    );
    await db.profiles.delete(from);
    await note(db, 'profile', [from]);
  });
}
