/**
 * Checks the computer opponents by having each level play the one below it.
 *
 *   npm run ladder                 40 games for each pair
 *   npm run ladder -- 100          more games, for a surer answer
 *   npm run ladder -- 40 elo       the top levels against Stockfish at a known rating
 */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { createInterface } from 'node:readline';
import { Chess } from 'chess.js';
import { chooseMove, LEVELS } from '../src/engine/levels.ts';
import { Engine, type EnginePort } from '../src/engine/uci.ts';

const [games = '40', mode] = process.argv.slice(2);
const GAMES = Number(games);
/** Weak players can shuffle for ever, so very long games count as draws. */
const LONGEST_GAME = 400;

function startProcess() {
  const child = spawn(process.execPath, ['public/engine/stockfish-19-lite-single.js'], {
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  child.on('exit', (code) => {
    if (code) throw new Error(`The engine stopped with code ${code}`);
  });
  const lines = createInterface({ input: child.stdout });
  const port: EnginePort = {
    send: (command) => child.stdin.write(`${command}\n`),
    onLine: (listener) => lines.on('line', listener),
  };
  return { port, stop: () => child.kill() };
}

type Player = (moves: readonly string[]) => Promise<string | undefined>;

const levelPlayer = (engine: Engine, level: number): Player => {
  const strength = LEVELS[level - 1];
  if (!strength) throw new Error(`No level ${level}`);
  return async (moves) => chooseMove(await engine.candidates({ moves }, strength.depth), strength);
};

/** Stockfish limited to a rating. It needs its own process, as it cannot score every move. */
function ratedPlayer(port: EnginePort, elo: number): Player {
  let answer: (move: string | undefined) => void = () => {};
  port.onLine((line) => {
    if (line.startsWith('bestmove')) answer(line.split(' ')[1]);
  });
  port.send(`setoption name UCI_LimitStrength value true\nsetoption name UCI_Elo value ${elo}`);
  return (moves) =>
    new Promise((resolve) => {
      answer = resolve;
      port.send(`position startpos moves ${moves.join(' ')}\ngo movetime 50`);
    });
}

/** What White scored: 1, a half or 0. */
async function play(white: Player, black: Player) {
  const chess = new Chess();
  const moves: string[] = [];
  while (!chess.isGameOver() && moves.length < LONGEST_GAME) {
    const move = await (chess.turn() === 'w' ? white : black)(moves);
    if (!move) throw new Error(`No move in ${chess.fen()}`);
    chess.move(move);
    moves.push(move);
  }
  if (!chess.isCheckmate()) return 0.5;
  return chess.turn() === 'w' ? 0 : 1;
}

interface Match {
  name: string;
  level: number;
  against: { level: number } | { elo: number };
  scores: number[];
}

const matches: Match[] =
  mode === 'elo'
    ? [6, 7, 8].flatMap((level) =>
        [1320, 1600, 1900].map((elo) => ({
          name: `Level ${level} against rating ${elo}`,
          level,
          against: { elo },
          scores: [],
        })),
      )
    : LEVELS.slice(1).map((_, index) => ({
        name: `Level ${index + 2} against level ${index + 1}`,
        level: index + 2,
        against: { level: index + 1 },
        scores: [],
      }));

const waiting = Array.from({ length: GAMES }, (_, game) =>
  matches.map((match) => ({ match, asWhite: game % 2 === 0 })),
).flat();

async function work() {
  const main = startProcess();
  const engine = new Engine(main.port);
  for (let next = waiting.pop(); next; next = waiting.pop()) {
    const { match, asWhite } = next;
    const player = levelPlayer(engine, match.level);
    const rated = 'elo' in match.against ? startProcess() : undefined;
    const other =
      rated && 'elo' in match.against
        ? ratedPlayer(rated.port, match.against.elo)
        : levelPlayer(engine, 'level' in match.against ? match.against.level : 1);
    const white = asWhite ? await play(player, other) : await play(other, player);
    match.scores.push(asWhite ? white : 1 - white);
    rated?.stop();
  }
  main.stop();
}

const started = Date.now();
// Leave some of the computer free for whatever else it is doing.
await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 2) }, work));

let failed = false;
for (const { name, scores } of matches) {
  const count = (score: number) => scores.filter((value) => value === score).length;
  const share = scores.reduce((sum, score) => sum + score, 0) / scores.length;
  const good = mode === 'elo' || count(1) > scores.length / 2;
  failed ||= !good;
  console.log(
    `${name}: ${Math.round(share * 100)}% (won ${count(1)}, drew ${count(0.5)}, lost ${count(0)})${good ? '' : '  TOO CLOSE'}`,
  );
}
console.log(`${Math.round((Date.now() - started) / 1000)} s`);
if (failed) process.exitCode = 1;
