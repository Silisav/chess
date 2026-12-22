import type { GameState, MoveRecord, Piece, Square } from '../game';
import type { Translate } from './index';

/** Says in words what is on a square, for screen readers. */
export function describeSquare(
  t: Translate,
  square: Square,
  piece: Piece | undefined,
  canMoveHere: boolean,
  attacked: boolean,
): string {
  let contents = piece
    ? t('board.piece', { square, piece: t(`role.${piece.role}`), color: t(`color.${piece.color}`) })
    : t('board.empty', { square });
  if (attacked) contents = t('board.attacked', { square: contents });
  return canMoveHere ? t('board.canMoveHere', { square: contents }) : contents;
}

/** Says a move in words, because notation such as "Nxf3+" differs between languages. */
export function describeMove(t: Translate, move: MoveRecord): string {
  const color = t(`color.${move.color}`);
  if (move.castle) {
    return t(move.castle === 'short' ? 'move.castleShort' : 'move.castleLong', { color });
  }
  let text = t('move.normal', {
    color,
    piece: t(`role.${move.role}`),
    from: move.from,
    to: move.to,
  });
  if (move.captured) {
    text = t('move.capture', { move: text, piece: t(`role.${move.captured}`) });
  }
  if (move.promotion) {
    text = t('move.promotion', { move: text, piece: t(`role.${move.promotion}`) });
  }
  return text;
}

/** Says how the game stands: whose turn, check, or the result and why. */
export function describeStatus(t: Translate, { status, turn, check }: GameState): string {
  switch (status.kind) {
    case 'checkmate':
      return `${t(`result.${status.winner}`)} ${t('result.checkmate')}.`;
    case 'resigned':
      return `${t(`result.${status.winner}`)} ${t('result.resigned')}.`;
    case 'draw':
      return `${t('result.draw')} ${t(`result.${status.reason}`)}.`;
    case 'playing':
      return check ? `${t('turn.check')} ${t(`turn.${turn}`)}.` : `${t(`turn.${turn}`)}.`;
  }
}
