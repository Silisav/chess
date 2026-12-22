import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import {
  addPlayer,
  button,
  openApp,
  openSettings,
  passParentCheck,
  saveComputerGame,
  settingsButton,
  square,
  startGame,
  startPuzzles,
} from './helpers';

// The rules are the same on every screen size, so the smallest one is enough.
test.skip(({ viewport }) => (viewport?.width ?? 0) > 480);

/** Contrast, names, roles and structure, by the rules of WCAG 2.2 AA. */
async function expectAccessible(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  const found = violations.flatMap(({ id, nodes }) =>
    nodes.map(({ target, failureSummary }) => `${id}: ${target} ${failureSummary}`),
  );
  expect.soft(found, screen).toEqual([]);
}

/** Lost by the player, so there are mistakes to look back at. */
const LOST_GAME = '1. f3 e5 2. g4 Qh4#';

for (const theme of ['playful', 'classic']) {
  test(`has no barriers on any screen, ${theme}`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'The rules do not depend on the browser');
    test.slow();
    await openApp(page, { theme });
    await expectAccessible(page, 'welcome');
    await button(page, 'Add player').click();
    await expectAccessible(page, 'add player');
    await page.keyboard.press('Escape');
    // The saved game goes to the only player.
    await addPlayer(page, 'Anna');
    await expectAccessible(page, 'home, new player');

    for (const section of ['Player', 'Help', 'Board', 'Parents'] as const) {
      await openSettings(page, section);
      await expectAccessible(page, `settings, ${section}`);
      if (section === 'Parents') {
        await passParentCheck(page);
        await page.locator('.dialog details summary').click();
        await expectAccessible(page, 'settings, parents, open');
      }
      await page.keyboard.press('Escape');
    }
    for (const name of ['Play the computer', 'Two players', 'Play the family']) {
      await page.getByRole('button', { name }).click();
      await expectAccessible(page, name);
      await page.keyboard.press('Escape');
    }

    await startGame(page);
    await expectAccessible(page, 'game');
    await button(page, 'Back').click();
    await saveComputerGame(page, LOST_GAME);
    await expectAccessible(page, 'home with games');

    await page.locator('.saved-game').first().click();
    await expectAccessible(page, 'finished game');
    await button(page, 'Review').click();
    await expect(page.getByRole('main')).toHaveAttribute('data-review', 'done', {
      timeout: 60_000,
    });
    await expectAccessible(page, 'review');
    await button(page, 'Back').click();
    await button(page, 'Back').click();

    await button(page, 'Puzzles').click();
    await expectAccessible(page, 'puzzle themes');
    await button(page, 'Back').click();
    await startPuzzles(page, 'Mate in 1');
    await button(page, 'Show me the solution').click();
    await expect(button(page, 'Next puzzle')).toBeVisible();
    await expectAccessible(page, 'puzzle');
    await button(page, 'Back').click();
    await button(page, 'Back').click();
    await page.locator('.home-progress').click();
    await page.locator('.progress-more summary').click();
    await expectAccessible(page, 'progress');
    await expect(settingsButton(page)).toBeVisible();
  });
}

test('plays a game in the classic look with only a keyboard', async ({ page, browserName }) => {
  await openApp(page, { theme: 'classic' });
  // Safari only stops at buttons with Option held down, unless it is set up otherwise.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const focused = page.locator(':focus');
  const reach = async (name: string) => {
    // The last one, because a window that is open comes after the screen behind it.
    const target = page.getByRole('button', { name, exact: true }).last();
    for (let i = 0; i < 40; i++) {
      if (await target.evaluate((one) => one === document.activeElement)) return;
      await page.keyboard.press(tab);
    }
    throw new Error(`The keyboard does not reach "${name}"`);
  };
  const press = async (name: string) => {
    await reach(name);
    await page.keyboard.press('Enter');
  };
  const spoken = page.locator('[aria-live="polite"]').first();

  await press('Add player');
  await page.getByLabel('Name').press('A');
  await press('fox');
  await press('Done');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await press('Two players');
  await press('Start!');
  await expect(page.getByRole('main')).toHaveClass('game');

  // The board is one stop. The arrows move around in it.
  for (let i = 0; i < 40 && !(await focused.getAttribute('data-square')); i++) {
    await page.keyboard.press(tab);
  }
  const goTo = async (target: string) => {
    const at = (await focused.getAttribute('data-square')) ?? '';
    const across = target.charCodeAt(0) - at.charCodeAt(0);
    const up = Number(target[1]) - Number(at[1]);
    for (let i = 0; i < Math.abs(across); i++) {
      await page.keyboard.press(across > 0 ? 'ArrowRight' : 'ArrowLeft');
    }
    for (let i = 0; i < Math.abs(up); i++) {
      await page.keyboard.press(up > 0 ? 'ArrowUp' : 'ArrowDown');
    }
    await expect(square(page, target)).toBeFocused();
    await page.keyboard.press('Enter');
  };
  for (const [from, to] of [
    ['f2', 'f3'],
    ['e7', 'e5'],
    ['g2', 'g4'],
    ['d8', 'h4'],
  ] as const) {
    await goTo(from);
    await goTo(to);
    // What was played is read out.
    await expect(spoken).toContainText(to);
  }
  await expect(page.getByRole('dialog', { name: 'Guest wins!' })).toBeVisible();
  await press('New game');
  await expect(page.getByRole('dialog', { name: 'Two players' })).toBeVisible();
});
