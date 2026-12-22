import type { Color, GameSession } from '../game';
import { type Database, database, type SavedGame } from './database';
import { sideOf, toGame } from './matches';
import { note, noting } from './unsent';

interface NewGame {
  startedBy: string;
  whiteProfileId: string | null;
  blackProfileId: string | null;
  /** Makes this a game against the computer. */
  opponentLevel?: number;
}

export async function createGame(
  { startedBy, whiteProfileId, blackProfileId, opponentLevel }: NewGame,
  db: Database = database,
): Promise<SavedGame> {
  const now = Date.now();
  const players = [startedBy, whiteProfileId, blackProfileId].filter((id) => id !== null);
  const game: SavedGame = {
    id: crypto.randomUUID(),
    ...(opponentLevel ? { mode: 'computer', opponentLevel } : { mode: 'local' }),
    whiteProfileId,
    blackProfileId,
    profileIds: [...new Set(players)],
    pgn: '',
    moveCount: 0,
    result: '*',
    startedAt: now,
    updatedAt: now,
    finishedAt: null,
  };
  await db.transaction('rw', [db.games, ...noting(db)], async () => {
    // Games that were opened but never played would only clutter the list.
    const unplayed = await db.games
      .where('profileIds')
      .equals(startedBy)
      .filter(({ moveCount }) => moveCount === 0)
      .primaryKeys();
    await db.games.bulkDelete(unplayed);
    await note(db, 'game', unplayed);
    await db.games.add(game);
  });
  return game;
}

export const getGame = (id: string, db: Database = database) => db.games.get(id);

/** Saves the position after every move, so closing the app never loses a game. */
export async function saveGame(id: string, session: GameSession, db: Database = database) {
  const { moves, result } = session.getState();
  const now = Date.now();
  const changes = {
    pgn: session.toPgn(),
    moveCount: moves.length,
    result,
    updatedAt: now,
    finishedAt: result === '*' ? null : now,
  };
  await db.transaction('rw', [db.games, ...noting(db)], async () => {
    const updated = await db.games.update(id, changes);
    if (!updated) throw new Error('The game is no longer on this device');
    await note(db, 'game', [id]);
  });
}

/** Only for games that are not over. Finished ones count for stars and open opponents. */
export async function deleteGame(id: string, db: Database = database) {
  await db.transaction('rw', [db.games, ...noting(db)], async () => {
    await db.games.delete(id);
    await note(db, 'game', [id]);
  });
}

/** A player's games that have at least one move, most recently played first. Remote ones too. */
export async function listGames(profileId: string, db: Database = database) {
  const matches = await db.matches.filter((match) => sideOf(match, profileId) !== null).toArray();
  const games = [
    ...(await db.games.where('profileIds').equals(profileId).toArray()),
    ...matches.map(toGame),
  ];
  return games.filter(({ moveCount }) => moveCount > 0).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Which colour the computer plays, or null when two people are playing. */
export function computerColor({ mode, whiteProfileId }: SavedGame): Color | null {
  if (mode !== 'computer') return null;
  return whiteProfileId === null ? 'white' : 'black';
}

/** How often a player has beaten each computer opponent, counted from their games. */
export function countWins(games: readonly SavedGame[]): ReadonlyMap<number, number> {
  const wins = new Map<number, number>();
  for (const game of games) {
    const won = computerColor(game) === 'white' ? '0-1' : '1-0';
    if (game.opponentLevel && game.result === won) {
      wins.set(game.opponentLevel, (wins.get(game.opponentLevel) ?? 0) + 1);
    }
  }
  return wins;
}
