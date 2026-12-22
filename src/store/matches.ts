import type { Conclusion } from '../game';
import { type Color, GameSession, opposite } from '../game';
import { type Match, turnOf } from '../remote/protocol';
import { type Database, database, type SavedGame } from './database';

/** Which side a player of this family has, or null if they are not in this game. */
export function sideOf({ white, black }: Match, profileId: string): Color | null {
  if (white.ours && white.id === profileId) return 'white';
  return black.ours && black.id === profileId ? 'black' : null;
}

export const listMatches = (db: Database = database) => db.matches.toArray();

/** Whether the other player is waiting for this one: for an answer or for a move. */
export function isWaitingFor(match: Match, profileId: string): boolean {
  const side = sideOf(match, profileId);
  if (!side) return false;
  if (match.state === 'invited') return match.invitedBy !== side;
  if (match.state !== 'playing') return false;
  return turnOf(match) === side || match.drawOffer === opposite(side);
}

function conclusionOf({ reason, result }: Match): Conclusion | undefined {
  if (reason === 'agreed') return { kind: 'draw', reason };
  if (reason !== 'resigned') return undefined;
  return { kind: 'resigned', winner: result === '1-0' ? 'white' : 'black' };
}

export const openMatch = (match: Match) => GameSession.fromUci(match.moves, conclusionOf(match));

/** Shows a remote game among the others. It is never stored in this form. */
export function toGame(match: Match): SavedGame {
  const { white, black } = match;
  return {
    id: match.id,
    mode: 'remote',
    match,
    whiteProfileId: white.ours ? white.id : null,
    blackProfileId: black.ours ? black.id : null,
    profileIds: [white, black].filter(({ ours }) => ours).map(({ id }) => id),
    pgn: '',
    moveCount: match.moves.length,
    result: match.result,
    startedAt: match.times[0] ?? match.createdAt,
    // When the player last did something, and not when someone resigned days later.
    updatedAt: match.times.at(-1) ?? match.updatedAt,
    finishedAt: match.state === 'over' ? match.updatedAt : null,
  };
}
