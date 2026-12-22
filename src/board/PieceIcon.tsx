import type { Color, Role } from '../game';

/** A small picture of a piece in the current theme. Always pair it with text for screen readers. */
export function PieceIcon({ color, piece }: { color: Color; piece: Role }) {
  return <span className={`piece-icon ${color} ${piece}`} aria-hidden="true" />;
}
