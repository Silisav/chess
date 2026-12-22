import { DurableObject } from 'cloudflare:workers';
import {
  type Change,
  type Data,
  type Household,
  type Kind,
  LIVE_PROTOCOL,
  type Match,
  NEWS,
  type Person,
  type SyncRequest,
  type SyncResponse,
  type Version,
} from '../src/remote/protocol';
import type { Env } from './env';
import { fingerprint } from './fingerprint';
import { equal, resolve } from './resolve';
import { totals } from './totals';

/** More than a family will ever need, so that nobody can fill the storage. */
const MAX_DEVICES = 30;
const MAX_RECORDS = 50_000;
const PAGE = 200;
const MAX_HOUSEHOLDS = 20;
/** More than the app allows. It keeps a family from sending another one a whole book. */
const MAX_NAME = 40;
/** What the server itself changes, as opposed to a device. */
const SERVER = 0;

type Row = { kind: Kind; id: string; seq: number; device: number; data: string | null };

const toVersion = ({ kind, id, seq, data }: Row): Version => ({
  kind,
  id,
  seq,
  data: data === null ? null : (JSON.parse(data) as Data),
});

function sendNews(socket: WebSocket) {
  try {
    socket.send(NEWS);
  } catch {
    // It is closing already. The device asks again when it connects.
  }
}

/**
 * Everything one family shares, in a database of its own. No request can reach the data
 * of another family, because no database holds more than one.
 */
export class Family extends DurableObject<Env> {
  private readonly sql = this.ctx.storage.sql;
  /** The day this family was last counted, so that it is not counted with every request. */
  private counted = '';

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Families from before households could be linked do not have the table yet.
    if (this.exists()) this.addLinks();
  }

  private addLinks() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS links (id TEXT PRIMARY KEY, family TEXT NOT NULL)');
  }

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
    this.addLinks();
    this.sql.exec('INSERT INTO family (code, seq) VALUES (?, 0)', code);
    this.count();
    return this.addDevice();
  }

  /** Adds this family to the totals of the day. Nothing may ever fail because of that. */
  private count() {
    const day = new Date().toISOString().slice(0, 10);
    const { name } = this.ctx.id;
    if (this.counted === day || !name) return;
    this.counted = day;
    const seen = async () => totals(this.env).seen(await fingerprint(name));
    this.ctx.waitUntil(seen().catch(() => {}));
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
  async sync(token: string, request: SyncRequest): Promise<SyncResponse | null> {
    const device = await this.device(token);
    if (device === null) return null;
    this.count();
    const { cursor, changes, matches = false } = request;
    const before = this.seq();
    const response = this.ctx.storage.transactionSync((): SyncResponse => {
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
        if (!matches && (row.kind === 'match' || row.kind === 'household')) continue;
        if (!known.has(row.seq)) versions.set(`${row.kind}:${row.id}`, toVersion(row));
      }
      return {
        cursor: rows.at(-1)?.seq ?? cursor,
        more: rows.length === PAGE,
        accepted,
        changes: [...versions.values()],
      };
    });
    if (this.seq() > before) this.tell(device);
    if (changes.some(({ kind }) => kind === 'profile')) {
      this.ctx.waitUntil(this.afterPlayersChanged(changes));
    }
    return response;
  }

  private seq(): number {
    return this.sql.exec<{ seq: number }>('SELECT seq FROM family').one().seq;
  }

  /** Lets every open device know that there is something new, except the one it came from. */
  private tell(except: number = SERVER) {
    for (const socket of this.ctx.getWebSockets()) {
      if (socket.deserializeAttachment() === except) continue;
      sendNews(socket);
    }
  }

  /** Opens the live connection of a device. It only ever carries the word that there is news. */
  override async fetch(request: Request): Promise<Response> {
    const device = await this.device(request.headers.get('x-token') ?? '');
    if (device === null) return new Response(null, { status: 401 });
    const { 0: client, 1: server } = new WebSocketPair();
    // Answered without waking the server up.
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(device);
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { 'sec-websocket-protocol': LIVE_PROTOCOL },
    });
  }

  /** Ends live connections of devices that do not belong here any more. */
  private hangUp(leaves: (device: number) => boolean) {
    for (const socket of this.ctx.getWebSockets()) {
      if (!leaves(socket.deserializeAttachment() as number)) continue;
      // Closing can take a while to arrive. Asking for the news shows that it is over.
      sendNews(socket);
      socket.close(4001);
    }
  }

  async isMember(token: string): Promise<boolean> {
    return (await this.device(token)) !== null;
  }

  /** The names and pictures of this family, which is all that a linked one can see. */
  players(): Person[] {
    if (!this.exists()) return [];
    return this.sql
      .exec<{ data: string }>(
        "SELECT data FROM records WHERE kind = 'profile' AND data IS NOT NULL",
      )
      .toArray()
      .map(({ data }) => JSON.parse(data) as Person & { createdAt: number })
      .sort((a, b) => a.createdAt - b.createdAt)
      .map(({ id, name, avatar }) => ({ id, name: name.slice(0, MAX_NAME), avatar }));
  }

  /** Stores something that the server decided. */
  private put(kind: 'match' | 'household', id: string, data: Match | Household | null) {
    this.sql.exec(
      'INSERT OR REPLACE INTO records (kind, id, seq, device, data) VALUES (?, ?, ?, ?, ?)',
      kind,
      id,
      this.nextSeq(),
      SERVER,
      data && JSON.stringify(data),
    );
    this.tell();
  }

  private read<Item>(kind: Kind, id: string): Item | null {
    const [row] = this.sql
      .exec<{ data: string | null }>('SELECT data FROM records WHERE kind = ? AND id = ?', kind, id)
      .toArray();
    return row?.data ? (JSON.parse(row.data) as Item) : null;
  }

  /** Games that are not over. */
  private openMatches(): Match[] {
    return this.sql
      .exec<{ data: string }>(
        `SELECT data FROM records WHERE kind = 'match'
         AND json_extract(data, '$.state') IN ('invited', 'playing')`,
      )
      .toArray()
      .map(({ data }) => JSON.parse(data) as Match);
  }

  /**
   * Who would play whom, if a player of this family may invite the other one. Two people
   * have one game at a time, so an open one is returned instead of a second.
   */
  prepareMatch(
    profile: string,
    household: string | null,
    opponent: string,
  ): { open: string } | { us: Person; them: Person; family: string | null } | null {
    const us = this.players().find(({ id }) => id === profile);
    const others = household
      ? this.read<Household>('household', household)?.players
      : this.players();
    const them = others?.find(({ id }) => id === opponent);
    if (!us || !them || us.id === them.id) return null;
    const open = this.openMatches().find(({ white, black }) =>
      [white.id, black.id].every((id) => id === us.id || id === them.id),
    );
    if (open) return { open: open.id };
    const [link] = this.sql
      .exec<{ family: string }>('SELECT family FROM links WHERE id = ?', household)
      .toArray();
    if (household && !link) return null;
    return { us, them, family: link?.family ?? null };
  }

  /** Whether a device may act for this player, as the answer it gets over the web. */
  async may(token: string, profile: string): Promise<200 | 401 | 403> {
    if ((await this.device(token)) === null) return 401;
    return this.read('profile', profile) ? 200 : 403;
  }

  /** Receives how a game stands now. Null when it was taken back. */
  deliver(id: string, match: Match | null) {
    if (!this.exists()) return;
    const known = this.read<Match>('match', id);
    if (match ? (known?.version ?? 0) >= match.version : !known) return;
    this.put('match', id, match);
  }

  /** Remembers a linked household. False when there are too many. */
  link(id: string, family: string, players: Person[]): boolean {
    if (!this.exists()) return false;
    const { count } = this.sql.exec<{ count: number }>('SELECT count(*) count FROM links').one();
    if (count >= MAX_HOUSEHOLDS) return false;
    this.sql.exec('INSERT INTO links (id, family) VALUES (?, ?)', id, family);
    this.put('household', id, { id, players });
    return true;
  }

  isLinked(family: string): boolean {
    if (!this.exists()) return false;
    return this.sql.exec('SELECT 1 FROM links WHERE family = ?', family).toArray().length > 0;
  }

  updateHousehold(id: string, players: Person[]) {
    if (!this.exists()) return;
    const known = this.read<Household>('household', id);
    // Most changes to a player, such as a hint switched off, are nobody else's business.
    if (!known || JSON.stringify(known.players) === JSON.stringify(players)) return;
    this.put('household', id, { id, players });
  }

  /** Forgets a household and gives up the games with it. Returns the family it was. */
  async unlink(id: string): Promise<string | null> {
    if (!this.exists()) return null;
    const [link] = this.sql
      .exec<{ family: string }>('DELETE FROM links WHERE id = ? RETURNING family', id)
      .toArray();
    if (!link) return null;
    const matches = this.openMatches().filter(({ household }) => household === id);
    this.put('household', id, null);
    await this.giveUp(matches.map((match) => match.id));
    return link.family;
  }

  /** Nobody should wait for a move that will never come. */
  private async giveUp(matches: readonly string[], profile?: string) {
    const name = this.ctx.id.name;
    if (!name) return;
    await Promise.allSettled(
      matches.map((id) =>
        this.env.REMOTE_GAME.get(this.env.REMOTE_GAME.idFromName(id)).leave(name, profile),
      ),
    );
  }

  /** Gives up open games, and deletes finished ones too. Another family keeps its own copy. */
  private async forgetMatches() {
    const { name } = this.ctx.id;
    if (!name) return;
    const matches = this.sql
      .exec<{ id: string }>("SELECT id FROM records WHERE kind = 'match' AND data IS NOT NULL")
      .toArray();
    await Promise.allSettled(
      matches.map(({ id }) =>
        this.env.REMOTE_GAME.get(this.env.REMOTE_GAME.idFromName(id)).forget(name),
      ),
    );
  }

  /** Tells linked households about new names, and ends the games of players who are gone. */
  private async afterPlayersChanged(changes: readonly Change[]) {
    const links = this.sql.exec<{ id: string; family: string }>('SELECT * FROM links').toArray();
    const players = this.players();
    await Promise.allSettled(
      links.map(({ id, family }) =>
        this.env.FAMILY.get(this.env.FAMILY.idFromName(family)).updateHousehold(id, players),
      ),
    );
    const gone = changes.filter(({ kind, id }) => {
      return kind === 'profile' && !players.some((player) => player.id === id);
    });
    for (const { id } of gone) {
      const matches = this.openMatches().filter(({ white, black }) =>
        [white, black].some((player) => player.ours && player.id === id),
      );
      await this.giveUp(
        matches.map((match) => match.id),
        id,
      );
    }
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
    const seq = this.nextSeq();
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

  private nextSeq(): number {
    return this.sql.exec<{ seq: number }>('UPDATE family SET seq = seq + 1 RETURNING seq').one()
      .seq;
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
    this.hangUp((other) => other !== device);
    return old;
  }

  async leave(token: string): Promise<boolean> {
    const device = await this.device(token);
    if (device === null) return false;
    this.sql.exec('DELETE FROM devices WHERE id = ?', device);
    this.hangUp((other) => other === device);
    return true;
  }

  /** Deletes everything the family has on the server. Returns the code and households it had. */
  async remove(
    token: string,
  ): Promise<{ code: string; links: { id: string; family: string }[] } | null> {
    const code = this.code();
    if (code === null || (await this.device(token)) === null) return null;
    const links = this.sql.exec<{ id: string; family: string }>('SELECT * FROM links').toArray();
    await this.forgetMatches();
    this.hangUp(() => true);
    await this.ctx.storage.deleteAll();
    const { name } = this.ctx.id;
    if (name)
      await totals(this.env)
        .gone(await fingerprint(name))
        .catch(() => {});
    return { code, links };
  }
}

/** Leads from a code to its family. Named by the code itself. */
export class FamilyCode extends DurableObject<Env> {
  /** False when another family already has this code. It ends at `until`, if given. */
  async claim(family: string, until?: number): Promise<boolean> {
    if (this.family()) return false;
    this.ctx.storage.kv.put('family', family);
    if (until) await this.ctx.storage.setAlarm(until);
    return true;
  }

  family(): string | undefined {
    return this.ctx.storage.kv.get<string>('family');
  }

  async release() {
    await this.ctx.storage.deleteAll();
  }

  /**
   * The family behind a code that works only once. Someone who tries their own code gets
   * nothing, and it still works for the others.
   */
  async take(by: string): Promise<string | undefined> {
    const family = this.family();
    if (!family || family === by) return undefined;
    this.ctx.storage.kv.delete('family');
    await this.release();
    return family;
  }

  override alarm() {
    return this.release();
  }
}
