import {
  type PackedPuzzle,
  PUZZLE_THEMES,
  type Puzzle,
  type PuzzleSet,
  type PuzzleTheme,
  unpack,
} from './puzzle';

export { nextPuzzle } from './choose';
export {
  PUZZLE_SETS,
  PUZZLE_THEMES,
  type Puzzle,
  type PuzzleSet,
  type PuzzleTheme,
} from './puzzle';
export { puzzleRating, ratingHistory } from './rating';
export { PuzzleSolver } from './solver';

/** Each pack is a file of its own, stored for offline use but only read when it is needed. */
const packs = import.meta.glob<readonly PackedPuzzle[]>('./packs/*.json', { import: 'default' });

async function loadPack(theme: PuzzleTheme): Promise<Puzzle[]> {
  const load = packs[`./packs/${theme}.json`];
  if (!load) throw new Error(`There is no pack for ${theme}`);
  return (await load()).map((packed) => unpack(theme, packed));
}

export async function loadPuzzles(set: PuzzleSet): Promise<Puzzle[]> {
  const themes = set === 'mix' ? PUZZLE_THEMES : [set];
  return (await Promise.all(themes.map(loadPack))).flat();
}
