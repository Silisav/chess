import { type Color, GameSession, opposite, type PromotionRole, type Square } from '../game';
import type { Puzzle } from './puzzle';

/** `right` means there is more to find, and `solved` that this was the last move. */
export type Answer = 'illegal' | 'wrong' | 'right' | 'solved';

/** One puzzle being solved. It knows the moves; the screen decides when they are played. */
export class PuzzleSolver {
  readonly session: GameSession;
  /** The side the player has. */
  readonly color: Color;
  readonly #moves: readonly string[];
  /** How many moves of the solution are on the board. */
  #played = 0;

  constructor({ fen, moves }: Puzzle) {
    this.session = new GameSession(fen);
    this.color = opposite(this.session.getState().turn);
    this.#moves = moves;
  }

  /** Plays the next move of the solution, for either side. Returns false after the last one. */
  advance(): boolean {
    const move = this.#moves[this.#played];
    if (!move) return false;
    if (!this.session.moveUci(move)) throw new Error(`${move} is not legal in this puzzle`);
    this.#played += 1;
    return true;
  }

  get finished(): boolean {
    return this.#played === this.#moves.length;
  }

  /** Plays the player's move. A wrong one stays on the board until `takeBack`. */
  answer(from: Square, to: Square, promotion?: PromotionRole): Answer {
    if (!this.session.move(from, to, promotion)) return 'illegal';
    // There can be more than one checkmate, and every one of them is right.
    if (this.session.getState().status.kind === 'checkmate') {
      this.#played = this.#moves.length;
      return 'solved';
    }
    if (this.session.toUci().at(-1) !== this.#moves[this.#played]) return 'wrong';
    this.#played += 1;
    return this.finished ? 'solved' : 'right';
  }

  /** Removes a wrong move, and the reply to it, so the player can try again. */
  takeBack() {
    while (this.session.getState().moves.length > this.#played) this.session.undo();
  }
}
