/** A legal move, such as `e2e4` or `e7e8q`, with the engine's opinion of it. */
export interface Candidate {
  move: string;
  /** In hundredths of a pawn, for the side to move. Higher is better. */
  score: number;
}

/** A position: the moves played, from the usual start or from another one. */
export interface EnginePosition {
  fen?: string;
  moves?: readonly string[];
}

export interface Search {
  /** How many moves ahead to look. */
  depth: number;
  bestOnly?: boolean;
}

/** Anything that takes the engine's text commands and gives back its lines. */
export interface EnginePort {
  send: (command: string) => void;
  onLine: (listener: (line: string) => void) => void;
}

/** A forced mate is worth more than any material, and a quick one more than a slow one. */
const MATE = 100_000;

/** More than any position has. The engine accepts no more than this. */
const EVERY_MOVE = 256;

/** A safety net for very slow devices. Normally the depth is reached long before. */
const LONGEST_SEARCH_MS = 3000;

/** Reads `info … multipv 2 score cp -13 … pv e2e4 e7e5`. */
export function parseCandidate(line: string): Candidate | null {
  const match = /^info .*\bscore (cp|mate) (-?\d+) (?!lowerbound|upperbound).*\bpv (\S+)/.exec(
    line,
  );
  if (!match) return null;
  const [, unit, digits, move = ''] = match;
  const value = Number(digits);
  if (unit === 'cp') return { move, score: value };
  return { move, score: value > 0 ? MATE - value : -MATE - value };
}

/** Speaks UCI, the text protocol of chess engines. It answers one question at a time. */
export class Engine {
  readonly #port: EnginePort;
  #onLine: ((line: string) => void) | undefined;
  #queue: Promise<unknown>;

  constructor(port: EnginePort) {
    this.#port = port;
    port.onLine((line) => this.#onLine?.(line));
    this.#queue = this.#ask(['uci'], 'uciok').then(() => this.#ask(['isready'], 'readyok'));
  }

  /** Resolves when the engine has loaded. */
  ready(): Promise<unknown> {
    return this.#queue;
  }

  /**
   * Scores every legal move in a position, or with `bestOnly` just the best one, which is
   * many times faster. Cancelling frees the engine for the next question and gives
   * whatever it had found.
   */
  candidates(
    { fen, moves = [] }: EnginePosition,
    { depth, bestOnly = false }: Search,
    signal?: AbortSignal,
  ): Promise<Candidate[]> {
    const answer = this.#queue.then(async () => {
      if (signal?.aborted) return [];
      const found = new Map<string, Candidate>();
      const stop = () => this.#port.send('stop');
      signal?.addEventListener('abort', stop);
      const start = fen ? `fen ${fen}` : 'startpos';
      const position = moves.length > 0 ? `${start} moves ${moves.join(' ')}` : start;
      await this.#ask(
        [
          `setoption name MultiPV value ${bestOnly ? 1 : EVERY_MOVE}`,
          `position ${position}`,
          `go depth ${depth} movetime ${LONGEST_SEARCH_MS}`,
        ],
        'bestmove',
        (line) => {
          const candidate = parseCandidate(line);
          if (!candidate) return;
          // Deeper opinions arrive later and replace the earlier ones.
          if (bestOnly) found.clear();
          found.set(candidate.move, candidate);
        },
      );
      signal?.removeEventListener('abort', stop);
      return [...found.values()];
    });
    this.#queue = answer;
    return answer;
  }

  #ask(commands: string[], ending: string, onLine?: (line: string) => void): Promise<void> {
    return new Promise((resolve) => {
      this.#onLine = (line) => {
        onLine?.(line);
        if (line.startsWith(ending)) resolve();
      };
      for (const command of commands) this.#port.send(command);
    });
  }
}
