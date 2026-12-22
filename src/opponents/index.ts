import type { Translate } from '../i18n';
import bear from './art/bear.svg';
import cat from './art/cat.svg';
import chick from './art/chick.svg';
import dragon from './art/dragon.svg';
import mouse from './art/mouse.svg';
import penguin from './art/penguin.svg';
import pig from './art/pig.svg';
import wolf from './art/wolf.svg';

/** The computer opponents, weakest first. How each one plays is in `src/engine/levels.ts`. */
export const OPPONENT_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export type OpponentLevel = (typeof OPPONENT_LEVELS)[number];

/** Drawn for this app. */
export const OPPONENT_PICTURES: Record<OpponentLevel, string> = {
  1: chick,
  2: mouse,
  3: pig,
  4: cat,
  5: penguin,
  6: bear,
  7: wolf,
  8: dragon,
};

export const opponentName = (t: Translate, level: OpponentLevel) => t(`opponent.name${level}`);
