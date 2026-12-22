import { chooseMove, LEVELS } from './levels';
import { Engine } from './uci';

/** Its `.wasm` file must be next to it. See `public/engine/NOTICE.txt`. */
const ENGINE_URL = '/engine/stockfish-19-lite-single.js';

/** Far longer than loading and thinking ever take, so by then something is wrong. */
const GIVE_UP_MS = 20_000;

interface Running {
  engine: Engine;
  failure: Promise<never>;
  stop: () => void;
}

let running: Running | undefined;

/**
 * Starts loading the engine, if it is not running already. It works in its own thread, so
 * the app stays quick while it thinks.
 */
export function startEngine(): Running {
  if (running) return running;
  const worker = new Worker(ENGINE_URL);
  const failure = new Promise<never>((_, reject) => {
    worker.addEventListener('error', () => reject(new Error('The engine stopped working')));
  });
  // Whoever is waiting for a move handles this. If nobody is, it is not an error yet.
  failure.catch(() => {});
  const engine = new Engine({
    send: (command) => worker.postMessage(command),
    onLine: (listener) => {
      worker.addEventListener('message', ({ data }) => listener(String(data)));
    },
  });
  running = { engine, failure, stop: () => worker.terminate() };
  return running;
}

/**
 * The move that a computer opponent plays after `moves`. Undefined when cancelled. If the
 * engine fails, the next call starts a new one.
 */
export async function findComputerMove(
  moves: readonly string[],
  level: number,
  signal: AbortSignal,
): Promise<string | undefined> {
  const strength = LEVELS[level - 1];
  if (!strength) throw new Error(`There is no level ${level}`);
  const current = startEngine();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('The engine did not answer')), GIVE_UP_MS);
  });
  try {
    const candidates = await Promise.race([
      current.engine.candidates(moves, strength.depth, signal),
      current.failure,
      tooLong,
    ]);
    return signal.aborted ? undefined : chooseMove(candidates, strength);
  } catch (error) {
    current.stop();
    if (running === current) running = undefined;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
