import { Chess, type Move, type PieceSymbol } from 'chess.js';
import type {
  Color,
  GameState,
  GameStatus,
  MoveRecord,
  Piece,
  PromotionRole,
  Role,
  Square,
} from './types';

const ROLES: Record<PieceSymbol, Role> = {
  k: 'king',
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
  p: 'pawn',
};

const PROMOTION_SYMBOLS: Record<PromotionRole, PieceSymbol> = {
  queen: 'q',
  rook: 'r',
  bishop: 'b',
  knight: 'n',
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

function readState(chess: Chess): GameState {
  const status = readStatus(chess);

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
    turn: toColor(chess.turn()),
    check: chess.isCheck(),
    status,
    pieces,
    destinations,
    moves: chess.history({ verbose: true }).map(toRecord),
  };
}

/**
 * One game of chess. Every mode uses it: only where the moves come from differs
 * (a person at the board, the engine, or another device).
 */
export class GameSession {
  readonly #chess: Chess;
  readonly #listeners = new Set<() => void>();
  #state: GameState;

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
    this.#update();
    return true;
  }

  /** Takes back the last move, even after the game has ended. */
  undo(): boolean {
    if (!this.#chess.undo()) return false;
    this.#update();
    return true;
  }

  /** Starts again from the normal starting position. */
  restart() {
    this.#chess.reset();
    this.#update();
  }

  #isLegal(from: Square, to: Square): boolean {
    return this.#state.destinations.get(from)?.includes(to) ?? false;
  }

  #update() {
    this.#state = readState(this.#chess);
    for (const listener of this.#listeners) listener();
  }
}
