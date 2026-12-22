import 'fake-indexeddb/auto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameSession } from '../src/game';
import type { Puzzle } from '../src/puzzles';
import { AID_DEFAULTS } from '../src/settings';
import { Database } from '../src/store/database';
import { createGame, deleteGame, getGame, listGames, saveGame } from '../src/store/games';
import {
  combineProfiles,
  createProfile,
  deleteProfile,
  listProfiles,
  updateProfile,
} from '../src/store/profiles';
import { createAttempt, listAttempts, saveAttempt } from '../src/store/puzzles';
import { enterFamily, exitFamily, getFamily, nextBatch, receive } from '../src/store/sharing';
import { type Server, startServer } from './testServer';

/** The app's own storage and the real server, with several devices. */
let server: Server;
beforeAll(async () => {
  server = await startServer();
}, 30_000);
afterAll(() => server.stop());

let now = Date.now() - 10_000_000;
beforeEach(() => {
  vi.spyOn(Date, 'now').mockImplementation(() => now++);
});

const device = () => new Database(`device-${crypto.randomUUID()}`);

/** What the app does when it is online. */
async function sync(db: Database, { loseAnswer = false } = {}) {
  for (;;) {
    const link = await getFamily(db);
    if (!link) return;
    const batch = await nextBatch(db);
    const answer = await server.sync(link, { cursor: link.cursor, changes: batch.changes });
    if (loseAnswer) return;
    await receive(link.token, batch, answer, db);
    if (!answer.more && (await db.unsent.count()) === 0) return;
  }
}

async function family(size = 2) {
  const devices = Array.from({ length: size }, device);
  const [first, ...others] = devices as [Database, Database, Database];
  const link = await server.create();
  await enterFamily(link, first);
  for (const db of others) await enterFamily(await server.join(link.code), db);
  return { devices, first, second: others[0], third: others[1] };
}

const player = (db: Database, name: string) =>
  createProfile(
    { name, avatar: 'fox', theme: 'playful', boardView: 'fixed', sound: 'on', ...AID_DEFAULTS },
    db,
  );

async function play(db: Database, id: string, moves: string) {
  const session = GameSession.fromPgn((await getGame(id, db))?.pgn ?? '');
  for (const move of moves.split(' ')) session.moveUci(move);
  await saveGame(id, session, db);
}

async function newGame(db: Database, white: string, black: string | null = null) {
  const game = await createGame(
    { startedBy: white, whiteProfileId: white, blackProfileId: black },
    db,
  );
  return game.id;
}

const puzzle: Puzzle = { id: 'abc', theme: 'fork', fen: '', moves: [], rating: 700 };

const contents = async (db: Database) => ({
  profiles: await db.profiles.orderBy('id').toArray(),
  games: (await db.games.orderBy('id').toArray()).filter(({ moveCount }) => moveCount > 0),
  attempts: await db.puzzleAttempts.orderBy('id').toArray(),
});

describe('two devices', () => {
  it('share what was on them before, and what is done later without internet', async () => {
    const [first, second] = [device(), device()];
    const anna = await player(first, 'Anna');
    const game = await newGame(first, anna.id);
    await play(first, game, 'e2e4 e7e5');
    const leo = await player(second, 'Leo');
    const link = await server.create();
    await enterFamily(link, first);
    await sync(first);
    await enterFamily(await server.join(link.code), second);
    await sync(second);
    await sync(first);
    expect((await listProfiles(first)).map(({ name }) => name)).toEqual(['Anna', 'Leo']);
    expect(await contents(second)).toEqual(await contents(first));

    // Both are offline for a while.
    await saveAttempt({ ...createAttempt(leo.id, puzzle), solved: true }, second);
    await play(second, game, 'g1f3');
    await updateProfile(anna.id, { name: 'Άννα' }, first);
    await updateProfile(anna.id, { theme: 'classic' }, second);
    await sync(first);
    await sync(second);
    await sync(first);
    expect((await getGame(game, first))?.moveCount).toBe(3);
    expect(await listAttempts(leo.id, first)).toHaveLength(1);
    expect((await listProfiles(first))[0]).toMatchObject({ name: 'Άννα', theme: 'classic' });
    expect(await contents(second)).toEqual(await contents(first));
    expect((await getFamily(first))?.syncedAt).not.toBeNull();
  });

  it('do not send again what they have just received', async () => {
    const { first, second } = await family();
    await player(first, 'Anna');
    await sync(first);
    await sync(second);
    expect((await nextBatch(second)).sent).toEqual([]);
    const cursor = (await getFamily(second))?.cursor;
    await sync(first);
    await sync(second);
    expect((await getFamily(second))?.cursor).toBe(cursor);
  });

  it('keep a result when the other plays on from an older copy', async () => {
    const { first, second } = await family();
    const anna = await player(first, 'Anna');
    const game = await newGame(first, anna.id);
    await play(first, game, 'f2f3 e7e5');
    await sync(first);
    await sync(second);
    await play(first, game, 'g2g4 d8h4');
    await play(second, game, 'a2a3');
    await sync(first);
    await sync(second);
    expect(await getGame(game, second)).toMatchObject({ result: '0-1', moveCount: 4 });
    // Then taking back the last move is a choice again, not a conflict.
    const session = GameSession.fromPgn((await getGame(game, second))?.pgn ?? '');
    session.undo();
    await saveGame(game, session, second);
    await sync(second);
    await sync(first);
    expect(await getGame(game, first)).toMatchObject({ result: '*', moveCount: 3 });
  });

  it('delete everywhere, with what others did for that player in the meantime', async () => {
    const { first, second } = await family();
    const [anna, leo] = [await player(first, 'Anna'), await player(first, 'Leo')];
    const alone = await newGame(first, anna.id);
    await play(first, alone, 'e2e4');
    const shared = await newGame(first, anna.id, leo.id);
    await play(first, shared, 'e2e4');
    await sync(first);
    await sync(second);
    await deleteProfile(anna.id, first);
    await saveAttempt(createAttempt(anna.id, puzzle), second);
    await play(second, await newGame(second, anna.id), 'd2d4');
    await sync(first);
    await sync(second);
    await sync(first);
    expect((await listProfiles(second)).map(({ name }) => name)).toEqual(['Leo']);
    expect(await listGames(leo.id, second)).toMatchObject([{ id: shared, whiteProfileId: null }]);
    expect(await second.puzzleAttempts.count()).toBe(0);
    expect(await second.games.count()).toBe(1);
    expect(await contents(second)).toEqual(await contents(first));
    await deleteGame(shared, second);
    await sync(second);
    await sync(first);
    expect(await getGame(shared, first)).toBeUndefined();
  });

  it('never share games without moves', async () => {
    const { first, second } = await family();
    const anna = await player(first, 'Anna');
    const game = await newGame(first, anna.id);
    await saveGame(game, new GameSession(), first);
    await sync(first);
    await sync(second);
    expect(await second.games.count()).toBe(0);
  });

  it('keep what changes while it is being sent', async () => {
    const { first, second } = await family();
    const anna = await player(first, 'Anna');
    const link = await getFamily(first);
    if (!link) throw new Error('No family');
    const batch = await nextBatch(first);
    const answer = await server.sync(link, { cursor: 0, changes: batch.changes });
    await updateProfile(anna.id, { name: 'Later' }, first);
    await receive(link.token, batch, answer, first);
    expect((await listProfiles(first))[0]?.name).toBe('Later');
    await sync(first);
    await sync(second);
    expect((await listProfiles(second))[0]?.name).toBe('Later');
  });

  it('keep a change made here while an older one from elsewhere arrives', async () => {
    const { first, second } = await family();
    const anna = await player(first, 'Anna');
    await sync(first);
    await sync(second);
    await updateProfile(anna.id, { name: 'Άννα' }, first);
    await sync(first);
    const link = await getFamily(second);
    if (!link) throw new Error('No family');
    const batch = await nextBatch(second);
    const answer = await server.sync(link, { cursor: link.cursor, changes: batch.changes });
    await updateProfile(anna.id, { theme: 'classic' }, second);
    await receive(link.token, batch, answer, second);
    expect((await listProfiles(second))[0]?.theme).toBe('classic');
    await sync(second);
    expect((await listProfiles(second))[0]).toMatchObject({ name: 'Άννα', theme: 'classic' });
  });

  it('carry on when the connection breaks before the answer arrives', async () => {
    const { first, second } = await family();
    const anna = await player(first, 'Anna');
    const game = await newGame(first, anna.id);
    await play(first, game, 'f2f3 e7e5 g2g4 d8h4');
    await sync(first, { loseAnswer: true });
    const session = GameSession.fromPgn((await getGame(game, first))?.pgn ?? '');
    session.undo();
    await saveGame(game, session, first);
    await sync(first);
    await sync(second);
    for (const db of [first, second]) {
      expect(await getGame(game, db)).toMatchObject({ result: '*', moveCount: 3 });
    }
  });

  it('put two entries for one person together', async () => {
    const [first, second] = [device(), device()];
    const link = await server.create();
    const [here, there] = [await player(first, 'Leo'), await player(second, 'Λέο')];
    await saveAttempt(createAttempt(here.id, puzzle), first);
    await saveAttempt(createAttempt(there.id, puzzle), second);
    await play(second, await newGame(second, there.id), 'e2e4');
    await enterFamily(link, first);
    await sync(first);
    await enterFamily(await server.join(link.code), second);
    await sync(second);
    await sync(first);
    await combineProfiles(there.id, here.id, second);
    await sync(second);
    await sync(first);
    expect(await listProfiles(first)).toMatchObject([{ id: here.id, name: 'Leo' }]);
    expect(await listAttempts(here.id, first)).toHaveLength(2);
    expect(await listGames(here.id, first)).toHaveLength(1);
    expect(await contents(second)).toEqual(await contents(first));
  });

  it('keep everything when a device leaves, and nothing more is sent', async () => {
    const { first, second } = await family();
    const anna = await player(first, 'Anna');
    await sync(first);
    await sync(second);
    await exitFamily(second);
    await updateProfile(anna.id, { name: 'Private' }, second);
    expect(await second.unsent.count()).toBe(0);
    expect(await listProfiles(second)).toHaveLength(1);
    await sync(first);
    expect((await listProfiles(first))[0]?.name).toBe('Anna');
  });
});

/** The same "random" numbers every time, so that a failure can be repeated. */
function randomFrom(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) & 0x7fffffff;
    return (state >> 8) % below;
  };
}

it.each([1, 2, 3, 4, 5, 6])(
  'three devices end up the same after anything (%i)',
  async (seed) => {
    const { devices, first } = await family(3);
    const random = randomFrom(seed);
    const pick = <Item>(items: readonly Item[]) => items[random(items.length)] as Item;
    await player(first, 'Anna');
    await player(first, 'Leo');
    for (const db of devices) await sync(db);
    const solved = new Set<string>();
    for (let step = 0; step < 80; step++) {
      const db = pick(devices);
      const profiles = await listProfiles(db);
      const profile = pick(profiles);
      const games = await db.games.toArray();
      const choice = random(12);
      if (choice < 3) await sync(db);
      else if (choice === 3) await sync(db, { loseAnswer: true });
      else if (choice < 6) {
        const attempt = { ...createAttempt(profile.id, puzzle), solved: true };
        await saveAttempt(attempt, db);
        solved.add(attempt.id);
      } else if (choice === 6) await updateProfile(profile.id, { name: `N${step}` }, db);
      else if (choice === 7)
        await updateProfile(profile.id, { theme: pick(['playful', 'classic']) }, db);
      else if (choice < 10 && games.length > 0) {
        const session = GameSession.fromPgn(pick(games).pgn);
        const { id } = pick(games);
        if (random(4) === 0) session.undo();
        else session.moveUci(pick(['e2e4', 'e7e5', 'd2d4', 'd7d5', 'g1f3', 'g8f6']));
        await saveGame(id, session, db);
      } else if (choice === 10 && games.length > 3) await deleteGame(pick(games).id, db);
      else await play(db, await newGame(db, profile.id), pick(['e2e4', 'd2d4']));
    }
    for (let round = 0; round < 2; round++) for (const db of devices) await sync(db);
    const [one, two, three] = await Promise.all(devices.map(contents));
    expect(two).toEqual(one);
    expect(three).toEqual(one);
    // Results are never lost, however the devices took turns.
    expect(new Set(one?.attempts.map(({ id }) => id))).toEqual(solved);
  },
  30_000,
);
