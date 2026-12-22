import { ask } from '../engine';
import type { Look } from './look';
import { isSerious } from './mistake';
import { findMoments, type Moment, type ReviewedGame } from './review';

export type { Moment } from './review';

/** Rejects when it is cancelled, or if the engine fails. */
const lookUntil =
  (signal: AbortSignal): Look =>
  async (position, search) => {
    const candidates = await ask(position, search, signal);
    signal.throwIfAborted();
    return candidates;
  };

/** Goes through a finished game with the engine. */
export const reviewGame = (
  game: ReviewedGame,
  onProgress: (done: number) => void,
  signal: AbortSignal,
): Promise<Moment[]> => findMoments(game, lookUntil(signal), onProgress);

/** Asks the engine whether a move that looks dangerous really is a mistake. */
export const isMistake = (fen: string, move: string, signal: AbortSignal): Promise<boolean> =>
  isSerious(fen, move, lookUntil(signal));
