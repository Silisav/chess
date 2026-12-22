import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameSession } from '../game';
import type { Puzzle } from '../puzzles';
import { AID_DEFAULTS } from '../settings';
import { Database } from './database';
import {
  computerColor,
  countWins,
  createGame,
  deleteGame,
  getGame,
  listGames,
  saveGame,
} from './games';
import { createProfile, deleteProfile, listProfiles, updateProfile } from './profiles';
import { createAttempt, listAttempts, saveAttempt } from './puzzles';

let db: Database;
let now: number;

beforeEach(() => {
  db = new Database(`test-${crypto.randomUUID()}`);
  now = 1000;
  vi.spyOn(Date, 'now').mockImplementation(() => now++);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await db.delete();
});

const player = (name: string) =>
  createProfile(
    { name, avatar: 'fox', theme: 'playful', boardView: 'fixed', sound: 'on', ...AID_DEFAULTS },
    db,
  );

async function playedGame(startedBy: string, white: string | null, black: string | null) {
  const game = await createGame({ startedBy, whiteProfileId: white, blackProfileId: black }, db);
  const session = new GameSession();
  session.move('e2', 'e4');
  await saveGame(game.id, session, db);
  return game.id;
}

describe('profiles', () => {
  it('are listed in the order they were made and can be changed', async () => {
    const anna = await player('Anna');
    await player('Nikos');
    await updateProfile(anna.id, { theme: 'classic', name: 'Άννα' }, db);
    const profiles = await listProfiles(db);
    expect(profiles.map(({ name }) => name)).toEqual(['Άννα', 'Nikos']);
    expect(profiles[0]).toMatchObject({ theme: 'classic', boardView: 'fixed' });
    expect(profiles[0]?.updatedAt).toBeGreaterThan(anna.updatedAt);
  });

  it('take only their own games with them when deleted', async () => {
    const [anna, nikos] = [await player('Anna'), await player('Nikos')];
    const alone = await playedGame(anna.id, anna.id, null);
    const shared = await playedGame(anna.id, anna.id, nikos.id);
    await deleteProfile(anna.id, db);
    expect(await getGame(alone, db)).toBeUndefined();
    expect(await listGames(nikos.id, db)).toMatchObject([
      { id: shared, whiteProfileId: null, blackProfileId: nikos.id, profileIds: [nikos.id] },
    ]);
  });
});

describe('games', () => {
  it('can be deleted one at a time', async () => {
    const anna = await player('Anna');
    const [first, second] = [
      await playedGame(anna.id, anna.id, null),
      await playedGame(anna.id, anna.id, null),
    ];
    await deleteGame(first, db);
    expect((await listGames(anna.id, db)).map(({ id }) => id)).toEqual([second]);
  });

  it('can be continued after closing the app', async () => {
    const anna = await player('Anna');
    const id = await playedGame(anna.id, anna.id, null);
    db.close();
    db = new Database(db.name);
    const saved = await getGame(id, db);
    const session = GameSession.fromPgn(saved?.pgn ?? '');
    expect(session.getState().turn).toBe('black');
    expect(session.move('e7', 'e5')).toBe(true);
  });

  it('record when they finish, and that they reopen if the last move is taken back', async () => {
    const anna = await player('Anna');
    const id = await playedGame(anna.id, anna.id, null);
    const session = new GameSession();
    session.move('f2', 'f3');
    session.move('e7', 'e5');
    session.move('g2', 'g4');
    session.move('d8', 'h4');
    await saveGame(id, session, db);
    expect(await getGame(id, db)).toMatchObject({ result: '0-1', moveCount: 4 });
    expect((await getGame(id, db))?.finishedAt).not.toBeNull();
    session.undo();
    await saveGame(id, session, db);
    expect(await getGame(id, db)).toMatchObject({ result: '*', finishedAt: null });
  });

  it('are listed for both players and whoever started them, latest first', async () => {
    const [anna, nikos, leo] = [await player('Anna'), await player('Nikos'), await player('Leo')];
    const first = await playedGame(anna.id, nikos.id, leo.id);
    const second = await playedGame(nikos.id, nikos.id, null);
    const ids = async (id: string) => (await listGames(id, db)).map((game) => game.id);
    expect(await ids(anna.id)).toEqual([first]);
    expect(await ids(nikos.id)).toEqual([second, first]);
    expect(await ids(leo.id)).toEqual([first]);
  });

  it('do not fill the list when they were never played', async () => {
    const anna = await player('Anna');
    const start = () =>
      createGame({ startedBy: anna.id, whiteProfileId: anna.id, blackProfileId: null }, db);
    await start();
    await start();
    expect(await listGames(anna.id, db)).toEqual([]);
    expect(await db.games.count()).toBe(1);
  });

  it('against the computer count as wins only when the player won', async () => {
    const anna = await player('Anna');
    const finish = async (color: 'white' | 'black', level: number, moves: string) => {
      const game = await createGame(
        {
          startedBy: anna.id,
          whiteProfileId: color === 'white' ? anna.id : null,
          blackProfileId: color === 'black' ? anna.id : null,
          opponentLevel: level,
        },
        db,
      );
      const session = new GameSession();
      for (const move of moves.split(' ')) session.moveUci(move);
      await saveGame(game.id, session, db);
      return getGame(game.id, db);
    };
    const blackWins = 'f2f3 e7e5 g2g4 d8h4';
    const won = await finish('black', 1, blackWins);
    await finish('black', 1, blackWins);
    await finish('white', 2, blackWins);
    await finish('white', 3, 'e2e4');
    expect(won).toMatchObject({ mode: 'computer', opponentLevel: 1, result: '0-1' });
    expect(won && computerColor(won)).toBe('white');
    expect([...countWins(await listGames(anna.id, db))]).toEqual([[1, 2]]);
  });

  it('report an error rather than losing moves silently', async () => {
    await expect(saveGame('missing', new GameSession(), db)).rejects.toThrow();
  });
});

describe('puzzle attempts', () => {
  const puzzle: Puzzle = { id: 'abc', theme: 'fork', fen: '', moves: [], rating: 700 };

  it('are listed for their own player, oldest first', async () => {
    const [anna, leo] = [await player('Anna'), await player('Leo')];
    const later = { ...createAttempt(anna.id, puzzle), attemptedAt: 2 };
    const earlier = { ...createAttempt(anna.id, puzzle), attemptedAt: 1 };
    for (const attempt of [later, earlier, createAttempt(leo.id, puzzle)]) {
      await saveAttempt(attempt, db);
    }
    expect(await listAttempts(anna.id, db)).toEqual([earlier, later]);
  });

  it('are updated, not repeated, when a puzzle is solved after a mistake', async () => {
    const attempt = { ...createAttempt('anna', puzzle), mistakes: 1 };
    await saveAttempt(attempt, db);
    await saveAttempt({ ...attempt, solved: true }, db);
    expect(await listAttempts('anna', db)).toEqual([{ ...attempt, solved: true }]);
  });

  it('go when their player is deleted', async () => {
    const [anna, leo] = [await player('Anna'), await player('Leo')];
    await saveAttempt(createAttempt(anna.id, puzzle), db);
    await saveAttempt(createAttempt(leo.id, puzzle), db);
    await deleteProfile(anna.id, db);
    expect(await listAttempts(anna.id, db)).toEqual([]);
    expect(await listAttempts(leo.id, db)).toHaveLength(1);
  });
});

it('keeps players and games when the app is updated from before puzzles', async () => {
  const name = crypto.randomUUID();
  const old = new Dexie(name);
  old.version(1).stores({ profiles: 'id, createdAt', games: 'id, *profileIds' });
  await old.table('profiles').add({ id: 'anna', name: 'Anna', createdAt: 1 });
  await old.table('games').add({ id: 'game', profileIds: ['anna'], moveCount: 3, updatedAt: 1 });
  old.close();

  const updated = new Database(name);
  // Help that did not exist yet starts with its usual choice.
  expect(await listProfiles(updated)).toMatchObject([{ name: 'Anna', ...AID_DEFAULTS }]);
  expect(await listGames('anna', updated)).toMatchObject([{ id: 'game', moveCount: 3 }]);
  await saveAttempt(
    createAttempt('anna', { id: 'a', theme: 'pin', fen: '', moves: [], rating: 1 }),
    updated,
  );
  expect(await listAttempts('anna', updated)).toHaveLength(1);
  await updated.delete();
});
