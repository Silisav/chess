export type Color = 'white' | 'black';
export type Role = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn';
export type PromotionRole = 'queen' | 'rook' | 'bishop' | 'knight';

type File = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h';
type Rank = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8';
export type Square = `${File}${Rank}`;

export interface Piece {
  color: Color;
  role: Role;
}

export interface MoveRecord {
  color: Color;
  role: Role;
  from: Square;
  to: Square;
  /** Standard algebraic notation, with English piece letters. */
  san: string;
  captured?: Role;
  promotion?: Role;
  castle?: 'short' | 'long';
}

/** `agreed` and `resigned` are only for games between devices. */
export type DrawReason = 'stalemate' | 'insufficient' | 'threefold' | 'fifty' | 'agreed';

export type GameStatus =
  | { kind: 'playing' }
  | { kind: 'checkmate'; winner: Color }
  | { kind: 'resigned'; winner: Color }
  | { kind: 'draw'; reason: DrawReason };

/** Standard notation: white wins, black wins, a draw, or not finished. */
export type GameResult = '1-0' | '0-1' | '1/2-1/2' | '*';

/** An immutable picture of the game. A new object is made after every change. */
export interface GameState {
  fen: string;
  turn: Color;
  check: boolean;
  status: GameStatus;
  result: GameResult;
  pieces: ReadonlyMap<Square, Piece>;
  /** Legal destinations for each piece that can move. Empty once the game is over. */
  destinations: ReadonlyMap<Square, readonly Square[]>;
  moves: readonly MoveRecord[];
}

export const PROMOTION_ROLES: readonly PromotionRole[] = ['queen', 'rook', 'bishop', 'knight'];

/** How chess notation writes them. */
export const PROMOTION_SYMBOLS = { queen: 'q', rook: 'r', bishop: 'b', knight: 'n' } as const;

export function opposite(color: Color): Color {
  return color === 'white' ? 'black' : 'white';
}
