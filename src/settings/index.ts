import { createSetting, type Setting, useSetting } from './setting';

export { type Setting, useSetting } from './setting';

export const THEMES = ['playful', 'classic'] as const;
export type Theme = (typeof THEMES)[number];
export const themeSetting = createSetting<Theme>('theme', THEMES, () => 'playful');

/**
 * How two people share one screen: white always at the bottom, the board turning to
 * whoever moves next, or the top player's pieces upside down for sitting face to face.
 */
export const BOARD_VIEWS = ['fixed', 'turning', 'facing'] as const;
export type BoardView = (typeof BOARD_VIEWS)[number];
export const boardViewSetting = createSetting<BoardView>('boardView', BOARD_VIEWS, () => 'fixed');

/**
 * Help that each player can switch off: a hint on request, a warning before a mistake,
 * marks on attacked pieces, a review after the game, and opponents that open one by one.
 */
export const AIDS = ['hints', 'warnings', 'attacks', 'review', 'unlocking'] as const;
export type Aid = (typeof AIDS)[number];
export type Switch = 'on' | 'off';
/** Marks on the board all the time would distract, so those have to be asked for. */
export const AID_DEFAULTS: Record<Aid, Switch> = {
  hints: 'on',
  warnings: 'on',
  attacks: 'off',
  review: 'on',
  unlocking: 'on',
};
const aidSetting = (aid: Aid) => createSetting<Switch>(aid, ['on', 'off'], () => AID_DEFAULTS[aid]);
export const aidSettings: Record<Aid, Setting<Switch>> = {
  hints: aidSetting('hints'),
  warnings: aidSetting('warnings'),
  attacks: aidSetting('attacks'),
  review: aidSetting('review'),
  unlocking: aidSetting('unlocking'),
};
export const useAid = (aid: Aid) => useSetting(aidSettings[aid]) === 'on';

/** Moves, results and right answers can be heard. The Classic look has fewer and quieter sounds. */
export const soundSetting = createSetting<Switch>('sound', ['on', 'off'], () => 'on');

/** Call once before the first render. */
export function initTheme() {
  const bar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const apply = () => {
    document.documentElement.dataset.theme = themeSetting.get();
    // Colours the strip around the app on phones and tablets to match.
    if (bar) bar.content = getComputedStyle(document.body).backgroundColor;
  };
  apply();
  themeSetting.subscribe(apply);
}
