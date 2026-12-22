import {
  type Change,
  type Data,
  type Household,
  MAX_CHANGES,
  type Match,
  type Membership,
  type SentKind,
  type SyncResponse,
} from '../remote/protocol';
import {
  type Database,
  database,
  type FamilyLink,
  type Profile,
  type PuzzleAttempt,
  type SavedGame,
  type Unsent,
} from './database';
import { deleteProfile } from './profiles';
import { keyOf, note } from './unsent';

/** Well below what the server accepts in one request. */
const MAX_SIZE = 500_000;

const everything = (db: Database) => [
  db.profiles,
  db.games,
  db.puzzleAttempts,
  db.family,
  db.unsent,
  db.revisions,
  db.matches,
  db.households,
];

/** Finished games stay, like all the others. What needs the family goes. */
async function forgetFamily(db: Database) {
  await db.revisions.clear();
  await db.unsent.clear();
  await db.households.clear();
  await db.matches.filter(({ state }) => state !== 'over').delete();
}

export const getFamily = (db: Database = database) => db.family.get('family');

/** Puts this device in a family. Everything already on it will be shared. */
export async function enterFamily(membership: Membership, db: Database = database) {
  await db.transaction('rw', everything(db), async () => {
    // What this device knew about another family says nothing about this one.
    await forgetFamily(db);
    await db.family.put({ ...membership, id: 'family', cursor: 0, syncedAt: null });
    await note(db, 'profile', await db.profiles.toCollection().primaryKeys());
    await note(db, 'game', await db.games.toCollection().primaryKeys());
    await note(db, 'attempt', await db.puzzleAttempts.toCollection().primaryKeys());
  });
}

/** Stops sharing. Everything stays on this device. */
export async function exitFamily(db: Database = database) {
  await db.transaction('rw', everything(db), async () => {
    await db.family.clear();
    await forgetFamily(db);
  });
}

/** Changes the link of one device key, unless the device has another one by now. */
export async function updateFamily(
  token: string,
  changes: Partial<Pick<FamilyLink, 'code' | 'removed'>>,
  db: Database = database,
) {
  await db.family
    .where('id')
    .equals('family')
    .and((link) => link.token === token)
    .modify(changes);
}

const read = (db: Database, kind: SentKind, id: string) =>
  ({ profile: db.profiles, game: db.games, attempt: db.puzzleAttempts })[kind].get(id);

export interface Batch {
  sent: Unsent[];
  changes: Change[];
}

/** The next changes to send. */
export async function nextBatch(db: Database = database): Promise<Batch> {
  return db.transaction('r', everything(db), async () => {
    const batch: Batch = { sent: [], changes: [] };
    let size = 0;
    for (const entry of await db.unsent.limit(MAX_CHANGES).toArray()) {
      const { kind, id, key } = entry;
      const data = await read(db, kind, id);
      const base = (await db.revisions.get(key))?.seq ?? 0;
      size += JSON.stringify(data ?? null).length;
      if (size > MAX_SIZE && batch.sent.length > 0) break;
      batch.sent.push(entry);
      // Nobody else needs to hear of a game without moves, or of one that came and went.
      const empty = !data || ('moveCount' in data && data.moveCount === 0);
      if (empty && base === 0) continue;
      batch.changes.push({ kind, id, base, data: (data as Data | undefined) ?? null });
    }
    return batch;
  });
}

/**
 * Stores the server's answer. Something changed here since it was sent is left alone: it
 * goes out next time, and the server then decides. Returns the games that are now
 * different from what this device had, or null if the device has left the family.
 */
export async function receive(
  token: string,
  { sent }: Batch,
  response: SyncResponse,
  db: Database = database,
): Promise<string[] | null> {
  return db.transaction('rw', everything(db), async () => {
    if ((await db.family.get('family'))?.token !== token) return null;
    for (const { key, stamp } of sent) {
      if ((await db.unsent.get(key))?.stamp === stamp) await db.unsent.delete(key);
    }
    await db.revisions.bulkPut(
      response.accepted.map(({ kind, id, seq }) => ({ key: keyOf(kind, id), seq })),
    );
    const replaced: string[] = [];
    for (const { kind, id, seq, data } of response.changes) {
      // The server alone decides about these, so there is nothing to compare.
      if (kind === 'match') {
        if (data) await db.matches.put(data as unknown as Match);
        else await db.matches.delete(id);
        continue;
      }
      if (kind === 'household') {
        if (data) await db.households.put(data as unknown as Household);
        else await db.households.delete(id);
        continue;
      }
      const key = keyOf(kind, id);
      if (await db.unsent.get(key)) continue;
      if (kind === 'profile') {
        if (data) await db.profiles.put(data as unknown as Profile);
        // Games played here by someone deleted elsewhere have to go as well.
        else if (await db.profiles.get(id)) await deleteProfile(id, db);
        await db.unsent.delete(key);
      } else if (kind === 'game') {
        const before = await db.games.get(id);
        if (data) await db.games.put(data as unknown as SavedGame);
        else await db.games.delete(id);
        if (before && before.pgn !== data?.pgn) replaced.push(id);
      } else if (data) await db.puzzleAttempts.put(data as unknown as PuzzleAttempt);
      else await db.puzzleAttempts.delete(id);
      await db.revisions.put({ key, seq });
    }
    const done = !response.more && (await db.unsent.count()) === 0;
    await db.family.update('family', {
      cursor: response.cursor,
      ...(done && { syncedAt: Date.now() }),
    });
    return replaced;
  });
}
