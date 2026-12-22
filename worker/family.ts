import { DurableObject } from 'cloudflare:workers';
import type {
  Change,
  Data,
  Kind,
  SyncRequest,
  SyncResponse,
  Version,
} from '../src/remote/protocol';
import { equal, resolve } from './resolve';

/** More than a family will ever need, so that nobody can fill the storage. */
const MAX_DEVICES = 30;
const MAX_RECORDS = 50_000;
const PAGE = 200;

type Row = { kind: Kind; id: string; seq: number; device: number; data: string | null };

const toVersion = ({ kind, id, seq, data }: Row): Version => ({
  kind,
  id,
  seq,
  data: data === null ? null : (JSON.parse(data) as Data),
});

/** Tokens are long and random, so a plain fingerprint cannot be reversed. */
async function fingerprint(token: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Everything one family shares, in a database of its own. No request can reach the data
 * of another family, because no database holds more than one.
 */
export class Family extends DurableObject {
  private readonly sql = this.ctx.storage.sql;

  /** Nothing is stored until a family is made, so wrong guesses leave no trace. */
  private exists() {
    return this.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'family'").toArray().length > 0;
  }

  code(): string | null {
    if (!this.exists()) return null;
    return this.sql.exec<{ code: string }>('SELECT code FROM family').one().code;
  }

  async create(code: string): Promise<string> {
    if (this.exists()) throw new Error('This family exists already');
    this.sql.exec(`
      CREATE TABLE family (code TEXT NOT NULL, seq INTEGER NOT NULL);
      CREATE TABLE devices (id INTEGER PRIMARY KEY AUTOINCREMENT, token TEXT NOT NULL UNIQUE);
      CREATE TABLE records (
        kind TEXT NOT NULL,
        id TEXT NOT NULL,
        seq INTEGER NOT NULL,
        device INTEGER NOT NULL,
        data TEXT,
        PRIMARY KEY (kind, id)
      ) WITHOUT ROWID;
      CREATE INDEX records_by_seq ON records (seq);
    `);
    this.sql.exec('INSERT INTO family (code, seq) VALUES (?, 0)', code);
    return this.addDevice();
  }

  private async addDevice(): Promise<string> {
    const token = crypto.randomUUID() + crypto.randomUUID();
    this.sql.exec('INSERT INTO devices (token) VALUES (?)', await fingerprint(token));
    return token;
  }

  /** A key for a new device, or null when the code is not (or no longer) the right one. */
  async join(code: string): Promise<string | null> {
    if (this.code() !== code) return null;
    const { count } = this.sql.exec<{ count: number }>('SELECT count(*) count FROM devices').one();
    if (count >= MAX_DEVICES) {
      this.sql.exec('DELETE FROM devices WHERE id = (SELECT min(id) FROM devices)');
    }
    return this.addDevice();
  }

  private async device(token: string): Promise<number | null> {
    const print = await fingerprint(token);
    if (!this.exists()) return null;
    const [device] = this.sql
      .exec<{ id: number }>('SELECT id FROM devices WHERE token = ?', print)
      .toArray();
    return device?.id ?? null;
  }

  /** Stores what changed on a device and returns what changed elsewhere. */
  async sync(token: string, { cursor, changes }: SyncRequest): Promise<SyncResponse | null> {
    const device = await this.device(token);
    if (device === null) return null;
    return this.ctx.storage.transactionSync(() => {
      const accepted: SyncResponse['accepted'] = [];
      const corrected = new Map<string, Version>();
      for (const change of changes) {
        const { stored, version } = this.store(change, device);
        if (stored) accepted.push({ kind: change.kind, id: change.id, seq: version.seq });
        else corrected.set(`${change.kind}:${change.id}`, version);
      }

      const rows = this.sql
        .exec<Row>('SELECT * FROM records WHERE seq > ? ORDER BY seq LIMIT ?', cursor, PAGE)
        .toArray();
      const known = new Set(accepted.map(({ seq }) => seq));
      const versions = new Map(corrected);
      for (const row of rows) {
        if (!known.has(row.seq)) versions.set(`${row.kind}:${row.id}`, toVersion(row));
      }
      return {
        cursor: rows.at(-1)?.seq ?? cursor,
        more: rows.length === PAGE,
        accepted,
        changes: [...versions.values()],
      };
    });
  }

  private store(change: Change, device: number): { stored: boolean; version: Version } {
    const { kind, id, base, data } = change;
    const [row] = this.sql
      .exec<Row>('SELECT * FROM records WHERE kind = ? AND id = ?', kind, id)
      .toArray();
    const current = row && toVersion(row);
    const kept = resolve(
      kind,
      // A device has also seen its own last change, even if the answer to it was lost.
      row && current && { data: current.data, seen: row.seq === base || row.device === device },
      data,
      Date.now(),
    );
    if (current && equal(kept, current.data)) {
      return { stored: equal(kept, data), version: current };
    }
    // The device keeps the change and tries again later.
    if (!current && this.full()) throw new Error('This family is full');
    const { seq } = this.sql
      .exec<{ seq: number }>('UPDATE family SET seq = seq + 1 RETURNING seq')
      .one();
    this.sql.exec(
      'INSERT OR REPLACE INTO records (kind, id, seq, device, data) VALUES (?, ?, ?, ?, ?)',
      kind,
      id,
      seq,
      device,
      kept && JSON.stringify(kept),
    );
    return { stored: equal(kept, data), version: { kind, id, seq, data: kept } };
  }

  private full() {
    const [row] = this.sql.exec<{ seq: number }>('SELECT seq FROM family').toArray();
    // Counting every record each time would be slow, and there are never more than changes.
    if ((row?.seq ?? 0) < MAX_RECORDS) return false;
    const { count } = this.sql.exec<{ count: number }>('SELECT count(*) count FROM records').one();
    return count >= MAX_RECORDS;
  }

  /** Replaces the code and signs every other device out. Returns the old code. */
  async renew(token: string, code: string): Promise<string | null> {
    const device = await this.device(token);
    const old = this.code();
    if (device === null || old === null) return null;
    this.sql.exec('UPDATE family SET code = ?', code);
    this.sql.exec('DELETE FROM devices WHERE id <> ?', device);
    return old;
  }

  async leave(token: string): Promise<boolean> {
    const device = await this.device(token);
    if (device === null) return false;
    this.sql.exec('DELETE FROM devices WHERE id = ?', device);
    return true;
  }

  /** Deletes everything the family has on the server. Returns the code it had. */
  async remove(token: string): Promise<string | null> {
    const code = this.code();
    if (code === null || (await this.device(token)) === null) return null;
    await this.ctx.storage.deleteAll();
    return code;
  }
}

/** Leads from a code to its family. Named by the code itself. */
export class FamilyCode extends DurableObject {
  /** False when another family already has this code. */
  claim(family: string): boolean {
    if (this.family()) return false;
    this.ctx.storage.kv.put('family', family);
    return true;
  }

  family(): string | undefined {
    return this.ctx.storage.kv.get<string>('family');
  }

  async release() {
    await this.ctx.storage.deleteAll();
  }
}
