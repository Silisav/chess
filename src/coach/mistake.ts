import type { Look } from './look';

const DEPTH = 10;

/** In hundredths of a pawn: a pawn and a half worse than the best move. */
const SERIOUS = 150;

/** Whether the engine agrees that a move is much worse than the best one. */
export async function isSerious(fen: string, move: string, look: Look): Promise<boolean> {
  const search = { depth: DEPTH, bestOnly: true };
  const [best] = await look({ fen }, search);
  if (!best || best.move === move) return false;
  const [reply] = await look({ fen, moves: [move] }, search);
  return best.score + (reply?.score ?? 0) >= SERIOUS;
}
