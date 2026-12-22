import { expect, type Page, test } from '@playwright/test';
import {
  addPlayer,
  button,
  expectPhase,
  openApp,
  openGame,
  playMoves,
  startGame,
  tapMove,
  whenSaved,
} from './helpers';

const languages = [
  { code: 'el', name: 'Ελληνικά', title: 'Σκάκι', undo: 'Πίσω' },
  { code: 'it', name: 'Italiano', title: 'Scacchi', undo: 'Indietro' },
  { code: 'en', name: 'English', title: 'Chess', undo: 'Undo' },
];

/** Everything is on screen, nothing overlaps, and the buttons are big enough to tap. */
async function expectGoodFit(page: Page) {
  const problems = await page.evaluate(() => {
    const found: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth || root.scrollHeight > root.clientHeight) {
      found.push('the page scrolls');
    }
    const parts = [...document.querySelectorAll('.player, .board, .moves, .actions')].map(
      (element) => ({ name: element.className, box: element.getBoundingClientRect() }),
    );
    if (parts.length !== 5) found.push(`expected 5 parts, found ${parts.length}`);
    for (const { name, box } of parts) {
      if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) {
        found.push(`${name} is off screen`);
      }
      for (const other of parts) {
        const o = other.box;
        const apart =
          box.right <= o.left || o.right <= box.left || box.bottom <= o.top || o.bottom <= box.top;
        if (other.name !== name && !apart) found.push(`${name} overlaps ${other.name}`);
      }
    }
    for (const button of document.querySelectorAll<HTMLElement>('.actions button')) {
      const box = button.getBoundingClientRect();
      if (box.width < 48 || box.height < 48) found.push(`${button.textContent} is too small`);
      if (button.scrollWidth > button.clientWidth || button.scrollHeight > button.clientHeight) {
        found.push(`${button.textContent} is cut off`);
      }
    }
    const board = document.querySelector('.board')?.getBoundingClientRect();
    if (!board || board.width !== board.height || board.width % 8 !== 0) {
      found.push('the board is not a square of whole-pixel squares');
    }
    return found;
  });
  expect(problems).toEqual([]);
}

/** Nothing sticks out at the side, and every button can be tapped and read. */
async function expectPageFits(page: Page) {
  const problems = await page.evaluate(() => {
    const found: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth) found.push('the page scrolls sideways');
    for (const item of document.querySelectorAll<HTMLElement>('.page button')) {
      const box = item.getBoundingClientRect();
      if (box.width < 48 || box.height < 48) found.push(`${item.textContent} is too small`);
      if (item.scrollWidth > item.clientWidth) found.push(`${item.textContent} is cut off`);
    }
    return found;
  });
  expect(problems).toEqual([]);
}

test('switches language in two taps, fits in each one, and remembers it', async ({ page }) => {
  await openGame(page);
  for (const { code, name, title, undo } of languages) {
    await page.locator('.actions button').nth(3).tap();
    await page.getByRole('dialog').getByRole('button', { name, exact: true }).tap();
    await page.keyboard.press('Escape');
    await expect(page).toHaveTitle(title);
    await expect(page.locator('html')).toHaveAttribute('lang', code);
    await expect(page.getByRole('button', { name: undo, exact: true })).toBeVisible();
    await expectGoodFit(page);
    await whenSaved(page);
    await page.reload();
    await expect(page).toHaveTitle(title);
    // The title is ready a moment before the saved game is.
    await expect(page.getByRole('button', { name: undo, exact: true })).toBeVisible();
    await expectGoodFit(page);
  }
});

test('fits the player and home screens in every language', async ({ page }) => {
  await openApp(page);
  for (const { name } of languages) {
    await button(page, name).tap();
    await expectPageFits(page);
  }
  await addPlayer(page, 'Μαξιμιλιανός Αλ');
  await startGame(page);
  await playMoves(page, 'e2e4', tapMove);
  await button(page, 'Home').click();
  for (const { name } of languages) {
    await page.locator('.actions button').nth(2).tap();
    await button(page, name).tap();
    await page.keyboard.press('Escape');
    await expectPageFits(page);
    await page.locator('.page > .button-large').nth(1).tap();
    // The chosen opponent is bold with a thicker border, so each needs its own check.
    for (const opponent of await page.locator('.opponents button').all()) {
      await opponent.tap();
      await expectPageFits(page);
    }
    await page.keyboard.press('Escape');
  }
});

test('fits the puzzle screens in every language and look', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await button(page, 'Puzzles').click();
  for (const { name } of languages) {
    await page.locator('.actions button').nth(1).tap();
    await button(page, name).tap();
    await page.keyboard.press('Escape');
    await expectPageFits(page);
    // The longest names.
    for (const theme of [2, 4]) {
      await page.locator('.themes button').nth(theme).tap();
      await expectPhase(page, 'play');
      const problems = await page.evaluate(() => {
        const found: string[] = [];
        const root = document.documentElement;
        if (root.scrollWidth > root.clientWidth || root.scrollHeight > root.clientHeight) {
          found.push('the page scrolls');
        }
        const parts = [...document.querySelectorAll('.player, .board, .puzzle-next, .actions')].map(
          (element) => ({ name: element.className, box: element.getBoundingClientRect() }),
        );
        if (parts.length !== 5) found.push(`expected 5 parts, found ${parts.length}`);
        for (const [index, { name, box }] of parts.entries()) {
          if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) {
            found.push(`${name} is off screen`);
          }
          for (const { name: other, box: o } of parts.slice(index + 1)) {
            const apart =
              box.right <= o.left ||
              o.right <= box.left ||
              box.bottom <= o.top ||
              o.bottom <= box.top;
            if (!apart) found.push(`${name} overlaps ${other}`);
          }
        }
        for (const item of document.querySelectorAll<HTMLElement>(
          '.puzzle-next button, .puzzle-message',
        )) {
          if (item.scrollWidth > item.clientWidth) found.push(`${item.textContent} is cut off`);
        }
        return found;
      });
      expect(problems).toEqual([]);
      await page.goBack();
    }
  }
});

test.describe('first visit', () => {
  test('starts in Greek with the Playful look on an English device', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Σκάκι');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'playful');
  });

  test.describe('on an Italian device', () => {
    test.use({ locale: 'it-IT' });
    test('starts in Italian', async ({ page }) => {
      await page.goto('/');
      await expect(page).toHaveTitle('Scacchi');
    });
  });
});

test('changes the look, keeps the game going, and remembers the choice', async ({ page }) => {
  await openGame(page);
  await playMoves(page, 'e2e4 e7e5', tapMove);
  const king = page.locator('cg-board piece.white.king');
  const picture = () => king.evaluate((piece) => getComputedStyle(piece).backgroundImage);
  const playful = await picture();
  expect(playful).toContain('url(');

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Classic' }).click();
  await page.getByRole('button', { name: 'Close' }).click();
  expect(await picture()).toContain('url(');
  expect(await picture()).not.toBe(playful);
  await expect(page.getByTestId('announcement')).toContainText('e7 – e5');
  await expectGoodFit(page);

  await whenSaved(page);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'classic');
});

test('credits the board, the pieces and every licence', async ({ page, request }) => {
  await openGame(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByText('About this app').click();
  await expect(page.getByRole('dialog')).toContainText('Chessground');
  await expect(page.getByRole('link', { name: 'All licences' })).toBeVisible();
  const licences = await request.get('/licences.txt');
  expect(await licences.text()).toContain('chess.js');
});
