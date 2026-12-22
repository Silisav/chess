import { useEffect, useState } from 'react';
import type { BoardArrow } from '../board';
import { isMistake } from '../coach';
import { findBestMove } from '../engine';
import {
  attackedPieces,
  type Danger,
  findDanger,
  GameSession,
  type GameState,
  type PromotionRole,
  type Square,
} from '../game';
import { useAid } from '../settings';

interface Hint {
  /** The position it is for. Any move makes it out of date. */
  state: GameState;
  move: string;
  from: Square;
  to: Square;
  /** The first tap shows which piece to move, and the second one where. */
  showTo: boolean;
}

/** A move that is on the board but not played yet. */
interface Proposal {
  state: GameState;
  move: string;
  preview: GameState;
  danger: Danger;
  play: () => void;
  /** The engine agrees that it is a mistake, so the player is asked. */
  confirmed: boolean;
}

/** Helps while someone plays the computer. `active` is false when it is not their turn. */
export function useCoach(session: GameSession, state: GameState, active: boolean) {
  const [hintsOn, warningsOn, attacksOn] = [useAid('hints'), useAid('warnings'), useAid('attacks')];
  const [askedFor, setAskedFor] = useState<GameState>();
  const [anyHint, setHint] = useState<Hint>();
  const [anyProposal, setProposal] = useState<Proposal>();
  const hint = active && hintsOn && anyHint?.state === state ? anyHint : undefined;
  const proposal = active && anyProposal?.state === state ? anyProposal : undefined;
  const thinking = active && askedFor === state && !hint;

  useEffect(() => {
    if (!thinking) return;
    const cancel = new AbortController();
    findBestMove(state.fen, cancel.signal)
      .then((move) => {
        if (!move || cancel.signal.aborted) return;
        const [from, to] = [move.slice(0, 2) as Square, move.slice(2, 4) as Square];
        setHint({ state, move, from, to, showTo: false });
      })
      // The button can be used again.
      .catch(() => setAskedFor(undefined));
    return () => cancel.abort();
  }, [thinking, state]);

  useEffect(() => {
    if (!proposal || proposal.confirmed) return;
    const cancel = new AbortController();
    isMistake(state.fen, proposal.move, cancel.signal)
      // Without the engine, a needless question is better than a lost queen.
      .catch(() => true)
      .then((mistake) => {
        if (cancel.signal.aborted) return;
        if (mistake) setProposal({ ...proposal, confirmed: true });
        else proposal.play();
      });
    return () => cancel.abort();
  }, [proposal, state]);

  const warning = proposal?.confirmed ? proposal : undefined;
  const arrow: BoardArrow | undefined = warning
    ? { ...warning.danger, kind: 'danger' }
    : hint?.showTo && !proposal
      ? { from: hint.from, to: hint.to, kind: 'hint' }
      : undefined;

  return {
    /** What to show on the board: the game, or the move that is being considered. */
    shown: proposal?.preview ?? state,
    considering: proposal !== undefined,
    warning,
    hint,
    thinking,
    arrow,
    marked: hint && !proposal ? hint.from : undefined,
    attacked: active && attacksOn && !proposal ? attackedPieces(state.fen) : undefined,
    askHint: () => (hint ? setHint({ ...hint, showTo: true }) : setAskedFor(state)),
    takeBack: () => setProposal(undefined),
    /** Plays a move, or asks first if it looks like a mistake. False if it is not legal. */
    play(from: Square, to: Square, promotion?: PromotionRole): boolean {
      const play = () => session.move(from, to, promotion);
      if (!active || !warningsOn) return play();
      const next = new GameSession(state.fen);
      if (!next.move(from, to, promotion)) return false;
      const danger = findDanger(state.fen, from, to, promotion);
      const move = next.toUci().at(-1) ?? '';
      if (!danger || move === hint?.move) return play();
      setProposal({ state, move, preview: next.getState(), danger, play, confirmed: false });
      return true;
    },
  };
}
