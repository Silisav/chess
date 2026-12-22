import { Chess, type Square as ChessSquare, type Move, type PieceSymbol } from 'chess.js';
import { PROMOTION_SYMBOLS, type PromotionRole, type Square } from './types';

/** The usual worth of the pieces, in pawns. */
const VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Losing less than this, such as a pawn or a knight for a bishop, is not worth a warning. */
const SERIOUS_LOSS = 2;

/** What the opponent could do after a move: give mate at once, or win material. */
export interface Danger {
  kind: 'mate' | 'loss';
  from: Square;
  to: Square;
}

const gain = ({ captured, promotion }: Move) =>
  (captured ? VALUES[captured] : 0) + (promotion ? VALUES[promotion] - VALUES.p : 0);

const capturesOf = (chess: Chess) => chess.moves({ verbose: true }).filter((move) => move.captured);

/** What the side to move wins by taking on a square, if both sides go on taking there. */
function exchange(chess: Chess, square: ChessSquare): number {
  const [cheapest] = capturesOf(chess)
    .filter(({ to }) => to === square)
    .sort((a, b) => VALUES[a.piece] - VALUES[b.piece]);
  if (!cheapest) return 0;
  chess.move(cheapest);
  const won = gain(cheapest) - exchange(chess, square);
  chess.undo();
  // Nobody has to take.
  return Math.max(0, won);
}

/** The most that the side to move can win with one capture and what follows on its square. */
function bestCapture(chess: Chess): { won: number; move?: Move } {
  let best: { won: number; move?: Move } = { won: 0 };
  for (const move of capturesOf(chess)) {
    if (gain(move) <= best.won) continue;
    chess.move(move);
    const won = gain(move) - exchange(chess, move.to);
    chess.undo();
    if (won > best.won) best = { won, move };
  }
  return best;
}

/**
 * What the opponent could do after a legal move. It only counts pieces, so it does not
 * notice a clever sacrifice, or that every other move is just as bad.
 */
export function findDanger(
  fen: string,
  from: Square,
  to: Square,
  promotion?: PromotionRole,
): Danger | null {
  const chess = new Chess(fen);
  const move = chess.move({
    from,
    to,
    ...(promotion && { promotion: PROMOTION_SYMBOLS[promotion] }),
  });
  const mate = chess.moves({ verbose: true }).find(({ san }) => san.endsWith('#'));
  if (mate) return { kind: 'mate', from: mate.from, to: mate.to };
  const capture = bestCapture(chess);
  if (!capture.move || capture.won - gain(move) < SERIOUS_LOSS) return null;
  return { kind: 'loss', from: capture.move.from, to: capture.move.to };
}

/** The pieces of the side to move that the opponent attacks. Check shows the king already. */
export function attackedPieces(fen: string): Square[] {
  const chess = new Chess(fen);
  const mine = chess.turn();
  return chess
    .board()
    .flat()
    .filter((piece) => piece !== null)
    .filter(({ color, type }) => color === mine && type !== 'k')
    .map(({ square }) => square)
    .filter((square) => chess.isAttacked(square, mine === 'w' ? 'b' : 'w'));
}
