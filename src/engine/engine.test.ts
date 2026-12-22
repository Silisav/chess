import { describe, expect, it } from 'vitest';
import { chooseMove, LEVELS } from './levels';
import { type Candidate, Engine, parseCandidate } from './uci';

describe('parseCandidate', () => {
  it('reads scores and moves', () => {
    expect(
      parseCandidate('info depth 4 seldepth 9 multipv 2 score cp -62 nodes 1 time 16 pv g1h3 e7e5'),
    ).toEqual({ move: 'g1h3', score: -62 });
    expect(parseCandidate('info depth 1 multipv 1 score cp 900 nodes 1 pv e7e8q')).toEqual({
      move: 'e7e8q',
      score: 900,
    });
  });

  it('ranks a quick mate above a slow one, and both above material', () => {
    const score = (text: string) => parseCandidate(`info depth 1 score ${text} pv a1a2`)?.score;
    const ranked = ['mate 1', 'mate 3', 'cp 5000', 'cp -5000', 'mate -3', 'mate -1'].map(score);
    expect(ranked).toEqual([...ranked].sort((a = 0, b = 0) => b - a));
  });

  it('ignores everything else', () => {
    expect(parseCandidate('info string NNUE evaluation enabled')).toBeNull();
    expect(parseCandidate('info depth 5 score cp 13 lowerbound nodes 1 pv e2e4')).toBeNull();
    expect(parseCandidate('bestmove e2e4')).toBeNull();
  });
});

describe('chooseMove', () => {
  const candidates: Candidate[] = [
    { move: 'good', score: 50 },
    { move: 'fair', score: -50 },
    { move: 'awful', score: -900 },
  ];
  /** Evenly spread numbers, so the shares are exact and the test never varies. */
  const share = (move: string, strength: Parameters<typeof chooseMove>[1]) => {
    let count = 0;
    for (let i = 0; i < 1000; i++) {
      // The first number decides whether to look, and the second one what to play.
      const numbers = [((i * 7) % 10) / 10, (i + 0.5) / 1000];
      if (chooseMove(candidates, strength, () => numbers.shift() ?? 0) === move) count++;
    }
    return count / 1000;
  };

  it('plays anything when careless', () => {
    const careless = { depth: 1, carelessness: 1, misjudgement: 1 };
    expect(share('awful', careless)).toBeCloseTo(1 / 3, 1);
  });

  it('prefers better moves, more strictly when it misjudges less', () => {
    const vague = { depth: 1, carelessness: 0, misjudgement: 100 };
    const sharp = { depth: 1, carelessness: 0, misjudgement: 10 };
    expect(share('good', vague)).toBeCloseTo(0.73, 1);
    expect(share('good', sharp)).toBeGreaterThan(0.99);
  });

  it('copes with forced mates and with no moves', () => {
    const mate = [...candidates, { move: 'mate', score: 99_999 }];
    for (const level of LEVELS) {
      const numbers = [0.999, 0.5];
      expect(chooseMove(mate, level, () => numbers.shift() ?? 0)).toBe('mate');
    }
    expect(chooseMove([], { depth: 1, carelessness: 0, misjudgement: 50 })).toBeUndefined();
  });

  it('has eight levels, each more careful than the last', () => {
    expect(LEVELS).toHaveLength(8);
    LEVELS.slice(1).forEach((level, index) => {
      const below = LEVELS[index];
      if (!below) throw new Error('No level below');
      expect(level.depth).toBeGreaterThanOrEqual(below.depth);
      expect(level.carelessness).toBeLessThan(below.carelessness);
      expect(level.misjudgement).toBeLessThan(below.misjudgement);
    });
  });
});

describe('Engine', () => {
  function setUp() {
    const sent: string[] = [];
    let reply = (_line: string) => {};
    const engine = new Engine({
      send: (command) => {
        sent.push(command);
        if (command === 'uci') queueMicrotask(() => reply('uciok'));
        if (command === 'isready') queueMicrotask(() => reply('readyok'));
      },
      onLine: (listener) => {
        reply = listener;
      },
    });
    return { engine, sent, reply: (line: string) => reply(line) };
  }

  it('keeps the deepest opinion of every move', async () => {
    const { engine, sent, reply } = setUp();
    await engine.ready();
    const answer = engine.candidates({ moves: ['e2e4'] }, { depth: 2 });
    await Promise.resolve();
    expect(sent).toContain('position startpos moves e2e4');
    reply('info depth 1 multipv 1 score cp 10 pv e7e5');
    reply('info depth 1 multipv 2 score cp 5 pv a7a6');
    reply('info depth 2 multipv 1 score cp 20 pv a7a6');
    reply('bestmove a7a6');
    expect(await answer).toEqual([
      { move: 'e7e5', score: 10 },
      { move: 'a7a6', score: 20 },
    ]);
  });

  it('gives only the last opinion when asked for the best move', async () => {
    const { engine, sent, reply } = setUp();
    await engine.ready();
    const answer = engine.candidates({}, { depth: 2, bestOnly: true });
    await Promise.resolve();
    expect(sent).toContain('setoption name MultiPV value 1');
    reply('info depth 1 multipv 1 score cp 90 pv e2e4');
    reply('info depth 2 multipv 1 score cp 20 pv d2d4');
    reply('bestmove d2d4');
    expect(await answer).toEqual([{ move: 'd2d4', score: 20 }]);
  });

  it('can start from any position', async () => {
    const { engine, sent, reply } = setUp();
    await engine.ready();
    const fen = '7k/8/8/8/8/8/8/R5K1 w - - 0 1';
    const answer = engine.candidates({ fen }, { depth: 2 });
    await Promise.resolve();
    expect(sent).toContain(`position fen ${fen}`);
    reply('bestmove a1a8');
    await answer;
  });

  it('asks one question at a time and skips a cancelled one', async () => {
    const { engine, sent, reply } = setUp();
    await engine.ready();
    const cancel = new AbortController();
    const first = engine.candidates({}, { depth: 1 }, cancel.signal);
    const second = engine.candidates({ moves: ['d2d4'] }, { depth: 1 }, cancel.signal);
    await Promise.resolve();
    cancel.abort();
    expect(sent.at(-1)).toBe('stop');
    reply('bestmove e2e4');
    await first;
    expect(await second).toEqual([]);
    expect(sent.filter((command) => command.startsWith('go'))).toHaveLength(1);
  });
});
