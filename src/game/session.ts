import { Chess, type Move, type PieceSymbol } from 'chess.js';
import {
  type Color,
  type GameResult,
  type GameState,
  type GameStatus,
  type MoveRecord,
  type Piece,
  PROMOTION_ROLES,
  PROMOTION_SYMBOLS,
  type PromotionRole,
  type Role,
  type Square,
} from './types';

const ROLES: Record<PieceSymbol, Role> = {
  k: 'king',
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
  p: 'pawn',
};

const toColor = (color: 'w' | 'b'): Color => (color === 'w' ? 'white' : 'black');

function toRecord(move: Move): MoveRecord {
  return {
    color: toColor(move.color),
    role: ROLES[move.piece],
    from: move.from,
    to: move.to,
    san: move.san,
    ...(move.captured && { captured: ROLES[move.captured] }),
    ...(move.promotion && { promotion: ROLES[move.promotion] }),
    ...(move.isKingsideCastle() && { castle: 'short' as const }),
    ...(move.isQueensideCastle() && { castle: 'long' as const }),
  };
}

function resultOf(status: GameStatus): GameResult {
  if (status.kind === 'playing') return '*';
  if (status.kind === 'draw') return '1/2-1/2';
  return status.winner === 'white' ? '1-0' : '0-1';
}

function readStatus(chess: Chess): GameStatus {
  if (chess.isCheckmate()) {
    return { kind: 'checkmate', winner: toColor(chess.turn() === 'w' ? 'b' : 'w') };
  }
  if (chess.isStalemate()) return { kind: 'draw', reason: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { kind: 'draw', reason: 'insufficient' };
  if (chess.isThreefoldRepetition()) return { kind: 'draw', reason: 'threefold' };
  if (chess.isDrawByFiftyMoves()) return { kind: 'draw', reason: 'fifty' };
  return { kind: 'playing' };
}

function readState(chess: Chess, conclusion?: Conclusion): GameState {
  const status = conclusion ?? readStatus(chess);

  const pieces = new Map<Square, Piece>();
  for (const square of chess.board().flat()) {
    if (square) {
      pieces.set(square.square, { color: toColor(square.color), role: ROLES[square.type] });
    }
  }

  const destinations = new Map<Square, Square[]>();
  if (status.kind === 'playing') {
    for (const { from, to } of chess.moves({ verbose: true })) {
      const squares = destinations.get(from) ?? [];
      // A promotion is listed once per piece, but it is a single destination.
      if (!squares.includes(to)) squares.push(to);
      destinations.set(from, squares);
    }
  }

  return {
    fen: chess.fen(),
    result: resultOf(status),
    turn: toColor(chess.turn()),
    check: chess.isCheck(),
    status,
    pieces,
    destinations,
    moves: chess.history({ verbose: true }).map(toRecord),
  };
}

/** How a game can end without a last move. */
export type Conclusion = Extract<GameStatus, { kind: 'resigned' | 'draw' }>;

/**
 * One game of chess. Every mode uses it: only where the moves come from differs
 * (a person at the board, the engine, or another device).
 */
export class GameSession {
  readonly #chess: Chess;
  readonly #listeners = new Set<() => void>();
  #state: GameState;
  /** Moves that were taken back, the next one to play again last. */
  #undone: string[] = [];

  constructor(fen?: string) {
    this.#chess = new Chess(fen);
    this.#state = readState(this.#chess);
  }

  readonly getState = (): GameState => this.#state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  /** Continues a game saved with `toPgn`. Throws if the text is not a legal game. */
  static fromPgn(pgn: string): GameSession {
    const session = new GameSession();
    session.#chess.loadPgn(pgn);
    session.#state = readState(session.#chess);
    return session;
  }

  /** A game that starts with these moves, in the engine's notation, and how it ended. */
  static fromUci(moves: readonly string[], conclusion?: Conclusion): GameSession {
    const session = new GameSession();
    for (const move of moves) session.#chess.move(move);
    session.#state = readState(session.#chess, conclusion);
    return session;
  }

  /** The whole game in standard notation, which any chess program can read. */
  toPgn(): string {
    this.#chess.setHeader('Result', resultOf(this.#state.status));
    return this.#chess.pgn();
  }

  /** Whether this legal move needs a piece to promote to. */
  needsPromotion(from: Square, to: Square): boolean {
    return (
      this.#state.pieces.get(from)?.role === 'pawn' &&
      (to.endsWith('8') || to.endsWith('1')) &&
      this.#isLegal(from, to)
    );
  }

  /** Plays a move. Returns false, changing nothing, if it is illegal or lacks a promotion piece. */
  move(from: Square, to: Square, promotion?: PromotionRole): boolean {
    if (!this.#isLegal(from, to)) return false;
    if (this.needsPromotion(from, to)) {
      if (!promotion) return false;
      this.#chess.move({ from, to, promotion: PROMOTION_SYMBOLS[promotion] });
    } else {
      this.#chess.move({ from, to });
    }
    // The game goes another way now.
    this.#undone = [];
    this.#update();
    return true;
  }

  /** Every move so far in the engine's notation, such as `e2e4` or `e7e8q`. */
  toUci(): string[] {
    return this.#chess.history({ verbose: true }).map(({ lan }) => lan);
  }

  /** Plays a move in the engine's notation. Returns false if it is not legal. */
  moveUci(text: string): boolean {
    const [, from, to, symbol] = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(text) ?? [];
    const promotion = PROMOTION_ROLES.find((role) => PROMOTION_SYMBOLS[role] === symbol);
    return this.move(from as Square, to as Square, promotion);
  }

  /** Takes back the last move, even after the game has ended. */
  undo(): boolean {
    const move = this.#chess.undo();
    if (!move) return false;
    this.#undone.push(move.lan);
    this.#update();
    return true;
  }

  get canRedo(): boolean {
    return this.#undone.length > 0;
  }

  /** Plays the last move that was taken back again, until a different one is played. */
  redo(): boolean {
    const move = this.#undone.pop();
    if (!move) return false;
    this.#chess.move(move);
    this.#update();
    return true;
  }

  #isLegal(from: Square, to: Square): boolean {
    return this.#state.destinations.get(from)?.includes(to) ?? false;
  }

  #update() {
    this.#state = readState(this.#chess);
    for (const listener of this.#listeners) listener();
  }
}
