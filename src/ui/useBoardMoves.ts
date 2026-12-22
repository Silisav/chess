import { useState } from 'react';
import type { GameSession, PromotionRole, Square } from '../game';

/** Plays a move, or returns false if it is not legal. */
type Play = (from: Square, to: Square, promotion?: PromotionRole) => boolean;

/** Turns moves made on the board into moves of the game, asking first what a pawn becomes. */
export function useBoardMoves(session: GameSession, play: Play) {
  const [promotion, setPromotion] = useState<{ from: Square; to: Square }>();
  const [revision, setRevision] = useState(0);
  const putBack = () => setRevision((value) => value + 1);
  return {
    /** Changes when the board has to put the pieces back. */
    revision,
    /** Whether the player has to choose a piece. */
    promoting: promotion !== undefined,
    onMove: (from: Square, to: Square) => {
      if (session.needsPromotion(from, to)) setPromotion({ from, to });
      else if (!play(from, to)) putBack();
    },
    finishPromotion: (role?: PromotionRole) => {
      if (promotion && role) play(promotion.from, promotion.to, role);
      else putBack();
      setPromotion(undefined);
    },
  };
}
