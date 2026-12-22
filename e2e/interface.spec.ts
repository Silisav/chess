import { expect, type Page, test } from '@playwright/test';
import { invite, linkFamilies, otherDevice, send } from './families';
import {
  addPlayer,
  button,
  expectPhase,
  moveCount,
  openApp,
  openGame,
  openSettings,
  passParentCheck,
  playMoves,
  saveComputerGame,
  settingsButton,
  startGame,
  tapMove,
  whenSaved,
} from './helpers';

/** White misses a mate, loses a pawn and then the queen, and is mated. */
const LOST_GAME = `1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qg5 h6 5. Qg3 d6 6. Nf3 Nxe4 7. Qg6 fxg6
  8. Bf7+ Kxf7 9. d3 Nf6 10. Ng5+ hxg5 11. Bxg5 Bg4 12. f3 Rxh2 13. Rxh2 Nd4 14. fxg4 Nxc2+
  15. Kf1 Ng8 16. Bh6 Rc8 17. b4 Qh4 18. Bf4 Qe1#`;

const languages = [
  { code: 'el', name: 'Ελληνικά', title: 'Σκάκι', undo: 'Αναίρεση' },
  { code: 'it', name: 'Italiano', title: 'Scacchi', undo: 'Annulla' },
  { code: 'en', name: 'English', title: 'Chess', undo: 'Undo' },
];

/**
 * Everything is on screen, nothing overlaps, and the buttons can be tapped and read.
 * `middle` is what stands between the board and the buttons at the bottom, if there are any.
 */
async function expectGoodFit(page: Page, middle = '.history') {
  const problems = await page.evaluate((middlePart) => {
    const found: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth || root.scrollHeight > root.clientHeight) {
      found.push('the page scrolls');
    }
    const parts = [
      ...document.querySelectorAll(
        `.top-bar, .board, .board ~ .player, main > ${middlePart}, .actions`,
      ),
    ].map((element) => ({ name: element.className, box: element.getBoundingClientRect() }));
    const expected = document.querySelector('main[data-puzzle]') ? 4 : 5;
    if (parts.length !== expected) found.push(`found ${parts.length} parts`);
    for (const [index, { name, box }] of parts.entries()) {
      if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) {
        found.push(`${name} is off screen`);
      }
      for (const { name: other, box: o } of parts.slice(index + 1)) {
        const apart =
          box.right <= o.left || o.right <= box.left || box.bottom <= o.top || o.bottom <= box.top;
        if (!apart) found.push(`${name} overlaps ${other}`);
      }
    }
    for (const item of document.querySelectorAll<HTMLElement>(
      '.top-bar > *, .actions button, .history button, .next-step button, .confirm button, .moments button, .message, .player-name',
    )) {
      const text = item.textContent ?? '';
      const box = item.getBoundingClientRect();
      if (item.matches('button') && (box.width < 48 || box.height < 48)) {
        found.push(`${text} is too small`);
      }
      if (item.scrollWidth > item.clientWidth || item.scrollHeight > item.clientHeight) {
        found.push(`${text} is cut off`);
      }
    }
    // A word that does not fit is broken in two, which looks wrong but is not cut off.
    const texts = document.createTreeWalker(document.querySelector('.actions') ?? root, 4);
    while (texts.nextNode()) {
      const text = texts.currentNode as Text;
      for (const word of text.data.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(text, word.index);
        range.setEnd(text, word.index + word[0].length);
        if (range.getClientRects().length > 1) found.push(`${word[0]} is broken in two`);
      }
    }
    const board = document.querySelector('.board')?.getBoundingClientRect();
    if (!board || board.width !== board.height || board.width % 8 !== 0) {
      found.push('the board is not a square of whole-pixel squares');
    }
    return found;
  }, middle);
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

/** No single line of text is wider than the place it has. */
async function expectNoCutText(page: Page, inside: string) {
  const cut = await page.evaluate(
    (selector) =>
      [...document.querySelectorAll<HTMLElement>(`${selector} :is(button, dt, dd, li, h2, h3, p)`)]
        .filter((item) => item.scrollWidth > item.clientWidth + 1)
        .map((item) => item.textContent),
    inside,
  );
  expect(cut).toEqual([]);
}

test('switches language in two taps, fits in each one, and remembers it', async ({ page }) => {
  await openGame(page);
  for (const { code, name, title, undo } of languages) {
    await settingsButton(page).tap();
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
  await openApp(page, { unlocking: 'off' });
  for (const { name } of languages) {
    await button(page, name).tap();
    await expectPageFits(page);
  }
  await addPlayer(page, 'Μαξιμιλιανός Αλ');
  await page.locator('.top-bar > button').first().tap();
  for (const { name } of languages) {
    await button(page, name).tap();
    await expectPageFits(page);
  }
  await page.locator('.players button').first().tap();
  await startGame(page);
  await playMoves(page, 'e2e4', tapMove);
  await button(page, 'Back').click();
  for (const { name } of languages) {
    await settingsButton(page).tap();
    await button(page, name).tap();
    await page.keyboard.press('Escape');
    await expectPageFits(page);
    await page.locator('.home-choices button').first().tap();
    // The chosen opponent is bold with a thicker border, so each needs its own check.
    for (const opponent of await page.locator('.opponents button').all()) {
      await opponent.tap();
      await expectPageFits(page);
    }
    await page.keyboard.press('Escape');
  }
});

test('fits the family windows in every language', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  for (const { name } of languages) {
    await settingsButton(page).tap();
    await button(page, name).tap();
    await page.locator('.sections button').last().tap();
    await passParentCheck(page);
    const actions = page.locator('.family-buttons button');
    await expect(actions).toHaveCount(2);
    await expectNoCutText(page, 'dialog');
    await actions.last().tap();
    await page.locator('.code-input').fill('0000 0000 0000');
    await page.locator('.profile-form .button-primary').tap();
    await expect(page.locator('.profile-form .form-problem')).not.toBeEmpty();
    await expectNoCutText(page, 'dialog[open]:last-of-type');
    await page.keyboard.press('Escape');

    await actions.first().tap();
    // Three for the family, and two for other ones.
    await expect(actions).toHaveCount(5);
    await actions.nth(3).tap();
    await expect(page.locator('.family-code')).toHaveCount(2);
    await expect(page.locator('.family .offline')).toHaveAttribute('data-ready', 'true');
    await expectNoCutText(page, 'dialog');
    // Leaves the family again, for the next language.
    await actions.nth(1).tap();
    await page.locator('.dialog-buttons button').last().tap();
    await expect(actions).toHaveCount(2);
    await page.keyboard.press('Escape');
  }
});

test('fits the screens for playing with another device in every language', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  const longest = 'Μαξιμιλιανός Αλ';
  await openApp(page);
  await addPlayer(page, longest);
  const other = await otherDevice(browser);
  await addPlayer(other, `${longest.slice(0, 14)}ω`);
  await linkFamilies(page, other);
  /** The last language is English, so that the test can go on. */
  const inEach = async (check: () => Promise<void>) => {
    for (const { code } of languages) {
      await page.evaluate((locale) => localStorage.setItem('chess.locale', locale), code);
      await page.reload();
      await check();
    }
  };

  await inEach(async () => {
    await page.locator('.home-choices button').nth(2).tap();
    await expect(page.locator('.people button')).toBeVisible();
    await expectNoCutText(page, 'dialog');
  });
  await button(page, 'Invite').click();
  await expect(page.locator('.invitation')).toBeVisible();
  await inEach(async () => {
    await expect(page.locator('.invitation')).toBeVisible();
    await expectPageFits(page);
  });
  await button(other, 'Not now').click();
  await expect(page.getByText("can't play now")).toBeVisible();
  await inEach(async () => {
    await expect(page.locator('.invitation')).toBeVisible();
    await expectPageFits(page);
  });
  await button(page, 'Close').click();
  await expect(page.locator('.invitation')).toBeHidden();

  await invite(other);
  await expect(page.locator('.invitation')).toBeVisible();
  await inEach(async () => {
    await expect(page.locator('.invitation[data-waiting]')).toBeVisible();
    await expectPageFits(page);
  });
  await button(page, 'Play!').click();
  await expect(page.locator('.board')).toBeVisible();
  await other.getByRole('button', { name: 'Your turn!' }).click();
  await inEach(async () => {
    await expect(page.locator('.board')).toBeVisible();
    await expectGoodFit(page, '.moves');
  });
  await send(other, 'e2e4');
  await expect.poll(() => moveCount(page)).toBe(1);
  await button(other, 'React').click();
  await button(other, '👏').click();
  await inEach(async () => {
    await expect(page.getByTestId('reaction-white')).toBeVisible();
    await expectGoodFit(page, '.moves');
    await tapMove(page, 'e7', 'e5');
    await expect(page.locator('.confirm')).toBeVisible();
    await expectGoodFit(page, '.moves');
  });
  await button(page, 'Change my move').click();
  await button(other, 'Draw?').click();
  await button(other, 'Yes').click();
  await inEach(async () => {
    await expect(page.locator('.next-step')).toBeVisible();
    await expectGoodFit(page, '.next-step');
  });
  await button(page, 'Yes').click();
  await expect(page.locator('.result')).toBeVisible();
  await inEach(async () => {
    await expect(page.locator('.actions button')).toHaveCount(3);
    await expectGoodFit(page, '.moves');
  });
  await other.context().close();
});

test('fits the puzzle screens in every language and look', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await button(page, 'Puzzles').click();
  for (const { name } of languages) {
    await settingsButton(page).tap();
    await button(page, name).tap();
    await page.keyboard.press('Escape');
    await expectPageFits(page);
    // The longest names.
    for (const theme of [2, 4]) {
      await page.locator('.themes button').nth(theme).tap();
      await expectPhase(page, 'play');
      await expectGoodFit(page, '.next-step');
      await page.goBack();
    }
  }
});

for (const theme of ['playful', 'classic']) {
  test(`fits the coaching screens in every language, ${theme}`, async ({ page }) => {
    // Reviewing a whole game takes several seconds on GitHub's machines.
    test.setTimeout(120_000);
    await openApp(page, { theme });
    await addPlayer(page, 'Anna');
    await saveComputerGame(page, LOST_GAME);
    await saveComputerGame(page, '1. e4 e5 2. Qh5 Nc6');
    for (const { name } of languages) {
      const lower = page.locator('.actions button');
      const back = page.locator('.home-progress');
      await expect(back).toBeVisible();
      await settingsButton(page).tap();
      await button(page, name).tap();
      for (const section of await page.locator('.sections button').all()) {
        await section.tap();
        await expectNoCutText(page, 'dialog');
      }
      await page.keyboard.press('Escape');
      await expectPageFits(page);

      // Opponents that are still locked.
      await page.locator('.home-choices button').first().tap();
      await expectNoCutText(page, 'dialog');
      await page.keyboard.press('Escape');

      await back.tap();
      await page.locator('.progress-more summary').tap();
      await expect(page.locator('.totals')).toHaveCount(3);
      await expectPageFits(page);
      await expectNoCutText(page, '.page');
      await page.goBack();

      // A game that is going on, with a question about a move.
      await page.locator('.home-continue').tap();
      await expect(lower).toHaveCount(2);
      await expectGoodFit(page);
      await tapMove(page, 'h5', 'f7');
      await expect(page.locator('.next-step button')).toHaveCount(2);
      await expectGoodFit(page, '.next-step');
      await page.goBack();

      // A finished game and its review.
      await page.locator('.saved-games button').first().tap();
      await expect(lower).toHaveCount(2);
      await expectGoodFit(page);
      await lower.first().tap();
      await expect(page.locator('.moments button')).toHaveCount(3, { timeout: 30_000 });
      await expectGoodFit(page, '.review-panel');
      await page.locator('.moments button').last().tap();
      await expectPhase(page, 'play');
      await expectGoodFit(page, '.next-step');
      await page.goBack();
      await page.goBack();
    }
  });
}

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

  await openSettings(page, 'Board');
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
  await openSettings(page, 'Parents');
  await page.getByText('About this app').click();
  await expect(page.getByRole('dialog')).toContainText('Chessground');
  await expect(page.getByRole('link', { name: 'All licences' })).toBeVisible();
  const licences = await request.get('/licences.txt');
  expect(await licences.text()).toContain('chess.js');
});
