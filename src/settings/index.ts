import { createSetting } from './setting';

export { useSetting } from './setting';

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
