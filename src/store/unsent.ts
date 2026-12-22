import type { Kind, SentKind } from '../remote/protocol';
import type { Database } from './database';

export const keyOf = (kind: Kind, id: string) => `${kind}:${id}`;

/** The tables a transaction needs besides its own, to note what it changes. */
export const noting = (db: Database) => [db.family, db.unsent];

/**
 * Notes that something has to be sent to the family. Call it in the same transaction as
 * the change itself, so that neither can happen without the other.
 */
export async function note(db: Database, kind: SentKind, ids: readonly string[]) {
  if (ids.length === 0 || !(await db.family.get('family'))) return;
  await db.unsent.bulkPut(
    ids.map((id) => ({ key: keyOf(kind, id), kind, id, stamp: crypto.randomUUID() })),
  );
}
