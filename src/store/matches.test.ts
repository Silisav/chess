import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import type { Data, Match, SyncResponse } from '../remote/protocol';
import { Database } from './database';
import { listGames } from './games';
import { isWaitingFor, listMatches, openMatch, sideOf, toGame } from './matches';
import { enterFamily, exitFamily, getFamily, receive } from './sharing';

const membership = { family: 'f', token: 't', code: '1' };

const match = (changes: Partial<Match> = {}): Match => ({
  id: 'm',
  version: 1,
  white: { id: 'anna', name: 'Anna', avatar: 'fox', ours: true },
  black: { id: 'leo', name: 'Leo', avatar: 'lion', ours: false },
  household: 'h',
  invitedBy: 'white',
  state: 'playing',
  moves: [],
  times: [],
  result: '*',
  reason: null,
  drawOffer: null,
  offered: {},
  reactions: {},
  createdAt: 1,
  updatedAt: 1,
  ...changes,
});

const answer = (kind: 'match' | 'household', id: string, data: unknown): SyncResponse => ({
  cursor: 5,
  more: false,
  accepted: [],
  changes: [{ kind, id, seq: 5, data: data as Data | null }],
});

async function member() {
  const db = new Database(`matches-${crypto.randomUUID()}`);
  await enterFamily(membership, db);
  const get = (response: SyncResponse) => receive('t', { sent: [], changes: [] }, response, db);
  return { db, get };
}

describe('whose turn it is', () => {
  it('waits for an answer, a move, or a word about a draw', () => {
    const invited = match({ state: 'invited' });
    expect(isWaitingFor(invited, 'anna')).toBe(false);
    const invitedUs = match({ state: 'invited', invitedBy: 'black' });
    expect(isWaitingFor(invitedUs, 'anna')).toBe(true);
    expect(isWaitingFor(match(), 'anna')).toBe(true);
    expect(isWaitingFor(match({ moves: ['e2e4'] }), 'anna')).toBe(false);
    expect(isWaitingFor(match({ moves: ['e2e4'], drawOffer: 'black' }), 'anna')).toBe(true);
    expect(isWaitingFor(match({ state: 'over' }), 'anna')).toBe(false);
  });

  it('never concerns someone of the other family', () => {
    expect(sideOf(match(), 'leo')).toBeNull();
    expect(isWaitingFor(match({ moves: ['e2e4'] }), 'leo')).toBe(false);
  });
});

describe('a finished game', () => {
  it('knows how it ended without a last move', () => {
    const over = { state: 'over' as const, moves: ['e2e4'] };
    const resigned = match({ ...over, result: '0-1', reason: 'resigned' });
    expect(openMatch(resigned).getState()).toMatchObject({
      result: '0-1',
      status: { kind: 'resigned', winner: 'black' },
    });
    expect(openMatch(resigned).getState().destinations.size).toBe(0);
    const agreed = match({ ...over, result: '1/2-1/2', reason: 'agreed' });
    expect(openMatch(agreed).getState()).toMatchObject({
      result: '1/2-1/2',
      status: { kind: 'draw', reason: 'agreed' },
    });
  });

  it('is listed with the player’s other games', async () => {
    const { db, get } = await member();
    await get(answer('match', 'm', match({ state: 'over', moves: ['e2e4'], times: [7] })));
    const [game] = await listGames('anna', db);
    expect(game).toMatchObject({ id: 'm', mode: 'remote', updatedAt: 7, moveCount: 1 });
    expect(await listGames('leo', db)).toEqual([]);
    expect(toGame(match()).blackProfileId).toBeNull();
  });
});

describe('what the server sends', () => {
  it('is stored, replaced and removed', async () => {
    const { db, get } = await member();
    await get(answer('match', 'm', match()));
    await get(answer('match', 'm', match({ moves: ['e2e4'] })));
    expect(await listMatches(db)).toMatchObject([{ moves: ['e2e4'] }]);
    await get(answer('match', 'm', null));
    await get(answer('household', 'h', { id: 'h', players: [] }));
    expect(await listMatches(db)).toEqual([]);
    expect(await db.households.count()).toBe(1);
    await get(answer('household', 'h', null));
    expect(await db.households.count()).toBe(0);
  });

  it('goes when the device leaves the family, except for finished games', async () => {
    const { db, get } = await member();
    await get(answer('match', 'open', match({ id: 'open' })));
    await get(answer('match', 'done', match({ id: 'done', state: 'over' })));
    await get(answer('household', 'h', { id: 'h', players: [] }));
    await exitFamily(db);
    expect((await listMatches(db)).map(({ id }) => id)).toEqual(['done']);
    expect(await db.households.count()).toBe(0);
  });
});

it('asks for everything again after an update from a version without remote games', async () => {
  const name = `old-${crypto.randomUUID()}`;
  const old = new Dexie(name);
  old.version(4).stores({
    profiles: 'id, createdAt',
    games: 'id, *profileIds',
    puzzleAttempts: 'id, profileId',
    family: 'id',
    unsent: 'key',
    revisions: 'key',
  });
  await old.table('family').put({ ...membership, id: 'family', cursor: 42, syncedAt: 1 });
  await old.table('profiles').put({ id: 'anna', name: 'Anna', createdAt: 1 });
  old.close();
  const db = new Database(name);
  expect(await getFamily(db)).toMatchObject({ token: 't', cursor: 0 });
  expect(await db.profiles.count()).toBe(1);
});
