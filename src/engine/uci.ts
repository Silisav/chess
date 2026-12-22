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

/** Anything that takes the engine's text commands and gives back its lines. */
export interface EnginePort {
  send: (command: string) => void;
  onLine: (listener: (line: string) => void) => void;
}

/** A forced mate is worth more than any material, and a quick one more than a slow one. */
const MATE = 100_000;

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
    this.#queue = this.#ask(['uci'], 'uciok').then(() =>
      // Scoring every legal move is what lets weak opponents choose a believable bad one.
      this.#ask(['setoption name MultiPV value 256', 'isready'], 'readyok'),
    );
  }

  /** Resolves when the engine has loaded. */
  ready(): Promise<unknown> {
    return this.#queue;
  }

  /**
   * Scores every legal move in a position. Cancelling frees the engine for the next
   * question and gives whatever it had found.
   */
  candidates(
    { fen, moves = [] }: EnginePosition,
    depth: number,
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
        [`position ${position}`, `go depth ${depth} movetime ${LONGEST_SEARCH_MS}`],
        'bestmove',
        (line) => {
          const candidate = parseCandidate(line);
          // Deeper opinions arrive later and replace the earlier ones.
          if (candidate) found.set(candidate.move, candidate);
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
