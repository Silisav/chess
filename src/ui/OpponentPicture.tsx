import { OPPONENT_PICTURES, type OpponentLevel } from '../opponents';
import { themeSetting, useSetting } from '../settings';

/** A character in the Playful look and a plain number in the Classic one. Decorative. */
export function OpponentPicture({ level }: { level: OpponentLevel }) {
  if (useSetting(themeSetting) === 'classic') {
    return (
      // Drawn by the styles, so that it does not become part of a button's text.
      <span className="opponent-number" data-level={level} aria-hidden="true" />
    );
  }
  return <img className="opponent-picture" src={OPPONENT_PICTURES[level]} alt="" />;
}
