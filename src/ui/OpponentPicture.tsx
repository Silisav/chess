import { OPPONENT_PICTURES, type OpponentLevel } from '../opponents';
import { themeSetting, useSetting } from '../settings';

/** A character in the Playful look and a plain number in the Classic one. Decorative. */
export function OpponentPicture({ level }: { level: OpponentLevel }) {
  if (useSetting(themeSetting) === 'classic') {
    return (
      <span className="opponent-number" aria-hidden="true">
        {level}
      </span>
    );
  }
  return <img className="opponent-picture" src={OPPONENT_PICTURES[level]} alt="" />;
}
