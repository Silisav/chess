/**
 * Makes the puzzle packs in `src/puzzles/packs/` from the Lichess puzzle database, which
 * is in the public domain (CC0): https://database.lichess.org/#puzzles
 *
 *   npm run puzzles
 *
 * The database holds millions of puzzles in random order, so the first part of it is a
 * fair sample. Reading stops there, after about 150 MB, and only the packs are stored.
 */
import { writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import type { ReadableStream } from 'node:stream/web';
import { createZstdDecompress } from 'node:zlib';
import { Chess } from 'chess.js';
import { type PackedPuzzle, PUZZLE_THEMES, type PuzzleTheme } from '../src/puzzles/puzzle.ts';

const SOURCE = 'https://database.lichess.org/lichess_db_puzzle.csv.zst';
const HEADER = 'PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,';
const PUZZLES_READ = 3_000_000;

const PACK_SIZE = 400;
/** Every band gets the same share, so there is always something near a player's rating. */
const EASIEST = 400;
const HARDEST = 1600;
const BAND = 100;

/** Well liked, and played often enough for the rating to be right. */
const LOWEST_POPULARITY = 90;
const FEWEST_PLAYS = 500;
const LARGEST_DEVIATION = 90;
const MOST_PLAYER_MOVES = 2;

/** Promoting to anything but a queen is confusing, even where it works just as well. */
const UNDERPROMOTION = /[18][rbn]\b/;

const isMate = (theme: string) => theme === 'mateIn1' || theme === 'mateIn2';

/** The one pack a puzzle belongs in, or undefined if it does not show a single clear idea. */
function themeOf(tags: readonly string[]): PuzzleTheme | undefined {
  const themes = PUZZLE_THEMES.filter((theme) => tags.includes(theme));
  // A back-rank mate is also a mate in one or two. The other packs keep to one idea.
  const ideas = themes.includes('backRankMate') ? themes.filter((theme) => !isMate(theme)) : themes;
  const [theme] = ideas;
  if (ideas.length !== 1 || !theme) return;
  // Otherwise a mate would turn up in a pack about winning pieces.
  if (tags.includes('mate') && theme !== 'backRankMate' && !isMate(theme)) return;
  return theme;
}

/** Plays the solution, to be sure that every move is legal and every mate is one. */
function isSound(theme: PuzzleTheme, [, fen, moves]: PackedPuzzle): boolean {
  const chess = new Chess(fen);
  try {
    for (const move of moves.split(' ')) chess.move(move);
  } catch {
    return false;
  }
  return chess.isCheckmate() === (theme === 'backRankMate' || isMate(theme));
}

type Bands = Map<number, PackedPuzzle[]>;

async function readDatabase() {
  const found = new Map<PuzzleTheme, Bands>(PUZZLE_THEMES.map((theme) => [theme, new Map()]));
  const response = await fetch(SOURCE);
  if (!response.ok || !response.body) throw new Error(`Lichess answered ${response.status}`);
  const lines = createInterface({
    input: Readable.fromWeb(response.body as ReadableStream).pipe(createZstdDecompress()),
  });
  let count = -1;
  for await (const line of lines) {
    count += 1;
    if (count === 0) {
      if (!line.startsWith(HEADER)) throw new Error(`The format has changed: ${line}`);
      continue;
    }
    if (count > PUZZLES_READ) break;
    const [id = '', fen = '', moves = '', rating, deviation, popularity, plays, tags = ''] =
      line.split(',');
    if (
      Number(rating) < EASIEST ||
      Number(rating) >= HARDEST ||
      Number(deviation) > LARGEST_DEVIATION ||
      Number(popularity) < LOWEST_POPULARITY ||
      Number(plays) < FEWEST_PLAYS ||
      moves.split(' ').length > MOST_PLAYER_MOVES * 2 ||
      UNDERPROMOTION.test(moves)
    ) {
      continue;
    }
    const theme = themeOf(tags.split(' '));
    if (!theme) continue;
    const bands = found.get(theme);
    const band = Math.floor(Number(rating) / BAND);
    bands?.set(band, [...(bands.get(band) ?? []), [id, fen, moves, Number(rating)]]);
  }
  return found;
}

/** Takes from every band in turn, so a band with few puzzles leaves room for the others. */
function choose(theme: PuzzleTheme, bands: Bands): PackedPuzzle[] {
  const queues = [...bands.values()].map((puzzles) => puzzles.values());
  const chosen: PackedPuzzle[] = [];
  while (chosen.length < PACK_SIZE) {
    const before = chosen.length;
    for (const queue of queues) {
      const puzzle = queue.find((candidate) => isSound(theme, candidate));
      if (puzzle && chosen.length < PACK_SIZE) chosen.push(puzzle);
    }
    if (chosen.length === before) throw new Error(`Only ${before} good puzzles for ${theme}`);
  }
  return chosen.sort((a, b) => a[3] - b[3] || a[0].localeCompare(b[0]));
}

const found = await readDatabase();
for (const [theme, bands] of found) {
  const pack = choose(theme, bands);
  const lines = pack.map((puzzle) => JSON.stringify(puzzle)).join(',\n');
  writeFileSync(`src/puzzles/packs/${theme}.json`, `[\n${lines}\n]\n`);
  const spread = Map.groupBy(pack, ([, , , rating]) => Math.floor(rating / BAND) * BAND);
  console.log(theme, [...spread].map(([band, { length }]) => `${band}: ${length}`).join(', '));
}
// The rest of the download is not needed, and waiting for it would keep the script open.
process.exit();
