import { GameSession } from '../src/game/session';
import { type Color, opposite } from '../src/game/types';
import {
  type Match,
  type MatchAction,
  mayOfferDraw,
  type Person,
  turnOf,
} from '../src/remote/protocol';

/** A player, and the family that may move for them. */
export interface Seat extends Person {
  family: string;
}

/** The game itself. Each family only ever gets its own view of it. */
export interface Table extends Omit<Match, 'white' | 'black'> {
  white: Seat;
  black: Seat;
}

/** `gone` when the game no longer exists, `stale` when it has moved on. */
export type Outcome = Table | 'gone' | 'stale' | 'refused';

export function viewFor(table: Table, family: string): Match {
  const show = ({ family: owner, id, name, avatar }: Seat) => ({
    id,
    name,
    avatar,
    ours: owner === family,
  });
  return { ...table, white: show(table.white), black: show(table.black) };
}

/** Which side someone plays, or null when they are not in this game. */
export function sideOf(table: Table, family: string, profile: string): Color | null {
  const sits = (color: Color) => table[color].family === family && table[color].id === profile;
  return sits('white') ? 'white' : sits('black') ? 'black' : null;
}

function playMove(
  table: Table,
  side: Color,
  { move, number }: Extract<MatchAction, { type: 'move' }>,
  now: number,
): Outcome {
  // Sent twice, because the first answer got lost.
  if (table.moves[number] === move && number === table.moves.length - 1 && turnOf(table) !== side) {
    return table;
  }
  if (table.state !== 'playing' || number !== table.moves.length) return 'stale';
  if (turnOf(table) !== side) return 'refused';
  const session = GameSession.fromUci(table.moves);
  if (typeof move !== 'string' || !session.moveUci(move)) return 'refused';
  const { result, status } = session.getState();
  return {
    ...table,
    moves: [...table.moves, move],
    times: [...table.times, now],
    // Playing on is an answer to an offer. An own offer stays until the other side moves.
    drawOffer: table.drawOffer === side ? side : null,
    ...(status.kind !== 'playing' && {
      state: 'over',
      drawOffer: null,
      result,
      reason: status.kind === 'draw' ? status.reason : 'checkmate',
    }),
  };
}

const end = (table: Table, result: Match['result'], reason: Match['reason']): Table => ({
  ...table,
  state: 'over',
  result,
  reason,
  drawOffer: null,
});

/** Whoever leaves a game loses it. */
export const resign = (table: Table, side: Color): Table =>
  end(table, side === 'white' ? '0-1' : '1-0', 'resigned');

/** What becomes of a game when one side does something. Nothing changes if it may not. */
export function act(table: Table, side: Color, action: MatchAction, now: number): Outcome {
  const { state } = table;
  const other = opposite(side);
  switch (action.type) {
    case 'move':
      return playMove(table, side, action, now);
    case 'accept':
      if (state === 'playing') return table;
      if (state !== 'invited') return 'stale';
      return table.invitedBy === side ? 'refused' : { ...table, state: 'playing' };
    case 'decline':
      if (state !== 'invited') return 'stale';
      return table.invitedBy === side ? 'refused' : { ...table, state: 'declined' };
    case 'cancel':
      if (state === 'playing' || state === 'over') return 'stale';
      return table.invitedBy === side ? 'gone' : 'refused';
    case 'resign':
      return state === 'playing' ? resign(table, side) : 'stale';
    case 'offerDraw':
      if (state !== 'playing') return 'stale';
      if (table.drawOffer === other) return end(table, '1/2-1/2', 'agreed');
      if (!mayOfferDraw(table, side)) return 'refused';
      return {
        ...table,
        drawOffer: side,
        offered: { ...table.offered, [side]: table.moves.length },
      };
    case 'acceptDraw':
      if (state !== 'playing' || table.drawOffer !== other) return 'stale';
      return end(table, '1/2-1/2', 'agreed');
    case 'declineDraw':
      if (state !== 'playing' || table.drawOffer !== other) return 'stale';
      return { ...table, drawOffer: null };
    case 'react':
      if (state !== 'playing' && state !== 'over') return 'stale';
      return {
        ...table,
        reactions: {
          ...table.reactions,
          [side]: { emoji: action.emoji, ply: table.moves.length },
        },
      };
  }
}
