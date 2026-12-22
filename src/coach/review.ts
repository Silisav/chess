import type { Color, GameResult } from '../game';
import type { Look } from './look';

/** A move that made winning much less likely, to be found again as a small puzzle. */
export interface Moment {
  /** How many moves had been played before it. */
  ply: number;
  color: Color;
  /** The mistake, in the engine's notation. */
  played: string;
  best: string;
  /** Every move that is about as good as the best one. */
  accepted: readonly string[];
}

/** More would tire a child. */
const MOST_MOMENTS = 3;
/** The quick look can be wrong, so a few more are looked at closely. */
const CLOSER_LOOKS = 6;
const DEPTH = 10;

/** How much less likely winning became, from 0 to 1. Below this it was not a big mistake. */
const BIG_MISTAKE = 0.1;
/** Moves this close to the best one count as right too. */
const ABOUT_AS_GOOD = 0.04;

/**
 * The chance of winning at a score in hundredths of a pawn, from 0 to 1. Losing a rook
 * matters most in an even game. The formula is the one Lichess uses.
 */
export const winningChance = (score: number) => 1 / (1 + Math.exp(-0.00368208 * score));

export interface ReviewedGame {
  moves: readonly string[];
  result: GameResult;
  /** It ended by agreement or because someone resigned, not on the board. */
  early?: boolean;
  /** Whose moves to look at. */
  colors: readonly Color[];
}

/**
 * Finds the few moves that cost a player the most, in the order they were played.
 * `onProgress` gets numbers from 0 up to 1.
 */
export async function findMoments(
  { moves, result, early = false, colors }: ReviewedGame,
  look: Look,
  onProgress: (done: number) => void = () => {},
): Promise<Moment[]> {
  const steps = moves.length + CLOSER_LOOKS;

  // A quick look at every position: the chance of winning for whoever is about to move.
  const chances: number[] = [];
  for (let ply = 0; ply < moves.length + (early ? 1 : 0); ply++) {
    const [best] = await look({ moves: moves.slice(0, ply) }, { depth: DEPTH, bestOnly: true });
    chances.push(best ? winningChance(best.score) : 0.5);
    onProgress(Math.min(ply + 1, moves.length) / steps);
  }
  // Whoever is to move in the last position has been mated, or the game is a draw.
  if (!early) chances.push(result === '1/2-1/2' ? 0.5 : 0);

  const suspects = moves
    .map((played, ply) => ({
      played,
      ply,
      color: (ply % 2 === 0 ? 'white' : 'black') as Color,
      lost: (chances[ply] ?? 0) - (1 - (chances[ply + 1] ?? 0)),
    }))
    .filter(({ color, lost }) => colors.includes(color) && lost >= BIG_MISTAKE)
    .sort((a, b) => b.lost - a.lost)
    .slice(0, CLOSER_LOOKS);

  // A closer look compares the move with every other one in the same position.
  const found: (Moment & { lost: number })[] = [];
  for (const [index, { played, ply, color }] of suspects.entries()) {
    const candidates = (await look({ moves: moves.slice(0, ply) }, { depth: DEPTH }))
      .map(({ move, score }) => ({ move, chance: winningChance(score) }))
      .sort((a, b) => b.chance - a.chance);
    const [best] = candidates;
    const chosen = candidates.find(({ move }) => move === played);
    if (best && chosen && best.chance - chosen.chance >= BIG_MISTAKE) {
      found.push({
        ply,
        color,
        played,
        best: best.move,
        accepted: candidates
          .filter(({ chance }) => best.chance - chance <= ABOUT_AS_GOOD)
          .map(({ move }) => move),
        lost: best.chance - chosen.chance,
      });
    }
    onProgress((moves.length + index + 1) / steps);
  }
  onProgress(1);

  return (
    found
      .sort((a, b) => b.lost - a.lost)
      // Missing the same move turn after turn is one lesson, not three.
      .filter(({ best }, index, all) => all.findIndex((other) => other.best === best) === index)
      .slice(0, MOST_MOMENTS)
      .sort((a, b) => a.ply - b.ply)
      .map(({ lost: _, ...moment }) => moment)
  );
}
