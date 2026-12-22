/** Every pack of puzzles, in the order shown. The names are the ones Lichess uses. */
export const PUZZLE_THEMES = [
  'mateIn1',
  'mateIn2',
  'backRankMate',
  'fork',
  'hangingPiece',
  'pin',
  'skewer',
] as const;
export type PuzzleTheme = (typeof PUZZLE_THEMES)[number];

/** A theme, or puzzles from all of them, where you have to spot the idea yourself. */
export const PUZZLE_SETS = [...PUZZLE_THEMES, 'mix'] as const;
export type PuzzleSet = (typeof PUZZLE_SETS)[number];

export interface Puzzle {
  id: string;
  theme: PuzzleTheme;
  /** The position before the opponent's move that makes the puzzle possible. */
  fen: string;
  /** The opponent's move first, then the player's and the opponent's in turn. */
  moves: readonly string[];
  rating: number;
}

/** How a puzzle is written in a pack: short, because there are thousands. */
export type PackedPuzzle = readonly [id: string, fen: string, moves: string, rating: number];

export function unpack(theme: PuzzleTheme, [id, fen, moves, rating]: PackedPuzzle): Puzzle {
  return { id, theme, fen, moves: moves.split(' '), rating };
}
