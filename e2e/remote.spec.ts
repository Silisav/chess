import { type Browser, expect, type Page, test } from '@playwright/test';
import {
  createFamily,
  invite,
  linkFamilies,
  openFamily,
  otherDevice,
  send,
  typeCode,
} from './families';
import {
  addPlayer,
  button,
  expectBoardInSync,
  moveCount,
  openApp,
  square,
  tapMove,
  tapSquare,
} from './helpers';

const turn = (page: Page) => page.getByRole('button', { name: 'Your turn!' });
const accept = (page: Page) => button(page, 'Play!').click();

/** Anna has White here and Leo has Black on another device, in one family or in two. */
async function startMatch(page: Page, browser: Browser, { families = 1 } = {}) {
  await openApp(page);
  await addPlayer(page, 'Anna');
  const tablet = await otherDevice(browser);
  if (families === 1) {
    await typeCode(tablet, await createFamily(page));
    await expect(button(tablet, 'Anna')).toBeVisible();
    await addPlayer(tablet, 'Leo', 'lion');
  } else {
    await addPlayer(tablet, 'Leo', 'lion');
    await linkFamilies(page, tablet);
  }
  await page.getByRole('button', { name: 'Play the family' }).click();
  // The list fills up by itself when a player is added on another device.
  await button(page, 'Leo').click();
  await button(page, 'Invite').click();
  await expect(page.getByText('Leo has not answered yet')).toBeVisible();
  await accept(tablet);
  await turn(page).click();
  return tablet;
}

test('two devices complete a game, move by move', async ({ page, browser }) => {
  // The review at the end takes a while on a busy machine.
  test.setTimeout(90_000);
  const tablet = await startMatch(page, browser);
  // Everyone sees their own pieces at the bottom.
  await expect(page.locator('.board ~ [data-testid=player-white]')).toContainText('Anna');
  await expect(tablet.locator('.board ~ [data-testid=player-black]')).toContainText('Leo');

  await send(page, 'f2f3');
  await expect.poll(() => moveCount(tablet)).toBe(1);
  await send(tablet, 'e7e5');
  await expect.poll(() => moveCount(page)).toBe(2);
  await send(page, 'g2g4');
  await send(tablet, 'd8h4');
  for (const device of [page, tablet]) {
    await expect(device.getByRole('heading', { name: 'Leo wins!' })).toBeVisible();
    await expectBoardInSync(device);
  }
  await button(page, 'Close').click();
  await button(page, 'Back').click();
  await expect(turn(page)).toBeHidden();
  await page.getByRole('button', { name: /^Anna – Leo/ }).click();
  await button(page, 'Review').click();
  await expect(page.getByRole('main')).toHaveAttribute('data-review', 'done', { timeout: 60_000 });
  await tablet.context().close();
});

test('only plays a move once the player is sure, and only in turn', async ({ page, browser }) => {
  const tablet = await startMatch(page, browser);
  await tapMove(tablet, 'e7', 'e5');
  await expect(button(tablet, 'Play it')).toBeHidden();
  await tapMove(page, 'e2', 'e4');
  await expect(page.getByTestId('player-black')).toHaveAttribute('data-active', 'false');
  await button(page, 'Change my move').click();
  await expectBoardInSync(page);
  await expect.poll(() => moveCount(page)).toBe(0);
  await send(page, 'd2d4');
  await expect(page.getByTestId('player-black')).toContainText('Black to move');
  await expect.poll(() => moveCount(tablet)).toBe(1);
  // There is no way back once it is sent.
  await expect(button(page, 'Undo')).toHaveCount(0);
  await tablet.context().close();
});

test('sends a move with a second tap on the piece, but not with a double tap', async ({
  page,
  browser,
}) => {
  const tablet = await startMatch(page, browser);
  const sure = button(page, 'Play it');
  await tapMove(page, 'e2', 'e4');
  await tapSquare(page, 'e4');
  await expect(sure).toBeVisible();
  // Another piece instead, which can then move at once.
  await page.waitForTimeout(500);
  await tapSquare(page, 'd2');
  await expect(sure).toBeHidden();
  await expect(square(page, 'd2')).toHaveAttribute('aria-pressed', 'true');
  await tapSquare(page, 'd4');
  await expect(sure).toBeVisible();
  await page.waitForTimeout(500);
  await tapSquare(page, 'd4');
  await expect.poll(() => moveCount(tablet)).toBe(1);
  await expect(square(tablet, 'd4')).toHaveAccessibleName('d4, pawn, White');

  // The same with the keyboard.
  await square(tablet, 'd7').press('Enter');
  await square(tablet, 'd5').press('Enter');
  await expect(button(tablet, 'Play it')).toBeVisible();
  await tablet.waitForTimeout(500);
  await square(tablet, 'd5').press('Enter');
  await expect.poll(() => moveCount(page)).toBe(2);
  await tablet.context().close();
});

test('catches up by itself after losing the connection', async ({ page, browser }) => {
  const tablet = await startMatch(page, browser);
  await send(page, 'e2e4');
  await expect.poll(() => moveCount(tablet)).toBe(1);
  await page.context().setOffline(true);
  await expect(page.locator('.message')).toHaveText('No internet. You can only look.');
  await send(tablet, 'c7c5');
  // Without internet, the last known position can still be looked at.
  await button(page, 'Back').click();
  await page.getByRole('button', { name: 'Waiting for Leo' }).click();
  await expect.poll(() => moveCount(page)).toBe(1);
  await button(page, 'Back').click();
  await expect(page.getByRole('button', { name: 'Play the family' })).toBeDisabled();
  await page.context().setOffline(false);
  await turn(page).click();
  await expect.poll(() => moveCount(page)).toBe(2);
  await expectBoardInSync(page);
  await send(page, 'g1f3');
  await expect.poll(() => moveCount(tablet)).toBe(3);
  await expectBoardInSync(tablet);
  await tablet.context().close();
});

test('goes on days later, also when the app was closed', async ({ page, browser }) => {
  const tablet = await startMatch(page, browser);
  const url = tablet.url();
  await button(tablet, 'Back').click();
  await button(tablet, 'Switch player').click();
  await tablet.goto('about:blank');
  await send(page, 'e2e4');
  await button(page, 'Back').click();
  await expect(page.getByRole('button', { name: 'Waiting for Leo' })).toBeVisible();
  await tablet.goto(url);
  await button(tablet, 'Leo your turn').click();
  await turn(tablet).click();
  await expect.poll(() => moveCount(tablet)).toBe(1);
  await tablet.context().close();
});

test('shows on the first screen whose turn it is', async ({ page, browser }) => {
  const tablet = await startMatch(page, browser);
  await send(page, 'e2e4');
  await button(tablet, 'Back').click();
  await button(tablet, 'Switch player').click();
  await expect(tablet.getByRole('button', { name: 'Leo your turn' })).toBeVisible();
  await expect(button(tablet, 'Anna')).toBeVisible();
  await tablet.context().close();
});

test('ends by resigning or by agreeing on a draw', async ({ page, browser }) => {
  const tablet = await startMatch(page, browser);
  await button(page, 'Draw?').click();
  await button(page, 'Yes').click();
  await expect(page.getByText('You offered a draw')).toBeVisible();
  await expect(tablet.locator('.message')).toHaveText('Anna offers a draw');
  await button(tablet, 'No').click();
  await expect(page.getByText('You offered a draw')).toBeHidden();
  await expect(button(page, 'Draw?')).toBeDisabled();

  await button(tablet, 'Resign').click();
  await button(tablet, 'Yes').click();
  for (const device of [page, tablet]) {
    await expect(device.getByRole('heading', { name: 'Anna wins!' })).toBeVisible();
    await expect(device.getByText('By resignation')).toBeVisible();
  }

  // Again, with the colours the other way round.
  await page.getByRole('dialog').getByRole('button', { name: 'New game' }).click();
  await expect(button(page, 'Black')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Invite').click();
  await button(tablet, 'Close').click();
  await button(tablet, 'Back').click();
  await accept(tablet);
  await button(tablet, 'Draw?').click();
  await button(tablet, 'Yes').click();
  await turn(page).click();
  await button(page, 'Yes').click();
  for (const device of [page, tablet]) {
    await expect(device.getByRole('heading', { name: 'Draw!' })).toBeVisible();
    await expect(device.getByText('You both agreed')).toBeVisible();
  }
  await tablet.context().close();
});

test('linked families play and react, until one removes the other', async ({ page, browser }) => {
  const tablet = await startMatch(page, browser, { families: 2 });
  await button(tablet, 'React').click();
  await button(tablet, '👏').click();
  await expect(page.getByTestId('reaction-black')).toHaveText('👏');
  await expect(page.getByTestId('announcement')).toContainText('Leo: 👏');

  await button(page, 'Back').click();
  await openFamily(page);
  await button(page, 'Remove: Leo').click();
  await button(page, 'Yes').click();
  await expect(button(page, 'Remove: Leo')).toBeHidden();
  await expect(tablet.getByRole('heading', { name: 'Leo wins!' })).toBeVisible();
  await button(tablet, 'Close').click();
  await button(tablet, 'Back').click();
  await tablet.getByRole('button', { name: 'Play the family' }).click();
  await expect(tablet.getByText('There is nobody else yet.')).toBeVisible();
  await tablet.context().close();
});

test('an invitation can be declined or taken back', async ({ page, browser }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  const tablet = await otherDevice(browser);
  await addPlayer(tablet, 'Leo', 'lion');
  await linkFamilies(page, tablet);

  await invite(page);
  await button(tablet, 'Not now').click();
  await expect(page.getByText("Leo can't play now")).toBeVisible();
  await button(page, 'Close').click();
  await expect(page.getByText("Leo can't play now")).toBeHidden();

  await invite(page);
  await expect(button(tablet, 'Play!')).toBeVisible();
  await button(page, 'Take back the invitation: Leo').click();
  await expect(button(tablet, 'Play!')).toBeHidden();
  await tablet.context().close();
});

test('says what is wrong with an invitation code, and who has to help', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await page.getByRole('button', { name: 'Play the family' }).click();
  await expect(page.getByText('First a parent creates a family')).toBeVisible();
  await button(page, 'Close').click();
  await createFamily(page);
  await openFamily(page);
  await button(page, 'I have an invitation').click();
  await page.getByRole('textbox', { name: 'Invitation code' }).fill('0000 0000 0000');
  await button(page, 'Connect').click();
  await expect(page.getByText('This invitation does not work.')).toBeVisible();
});

test.describe('with a server that cannot be reached', () => {
  // Requests can only be broken on purpose when they do not pass through the service worker.
  test.use({ serviceWorkers: 'block' });

  test('a move counts once when the answer to it gets lost', async ({ page, browser }) => {
    const tablet = await startMatch(page, browser);
    // The server gets the move, but this device never hears about it.
    await page.route('**/api/match/*', async (route) => {
      await route.fetch();
      await route.abort();
    });
    await send(page, 'e2e4');
    await expect.poll(() => moveCount(tablet)).toBe(1);
    await page.unroute('**/api/match/*');

    // And one that never arrives can be sent again.
    await tablet.route('**/api/match/*', (route) => route.abort());
    await tapMove(tablet, 'e7', 'e5');
    await button(tablet, 'Play it').click();
    await expect(tablet.locator('.message')).toContainText('It did not arrive. Try again!');
    await tablet.unroute('**/api/match/*');
    await button(tablet, 'Play it').click();
    await expect.poll(() => moveCount(page)).toBe(2);
    await tablet.context().close();
  });
});
