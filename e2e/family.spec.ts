import { type Browser, expect, type Page, test } from '@playwright/test';
import {
  addPlayer,
  button,
  moveCount,
  openApp,
  openSettings,
  passParentCheck,
  playMoves,
  startComputerGame,
  startGame,
  tapMove,
} from './helpers';

/** Another device: a browser that shares nothing with the first one. */
async function otherDevice(browser: Browser) {
  const page = await (await browser.newContext()).newPage();
  await openApp(page);
  return page;
}

async function openFamily(page: Page) {
  await openSettings(page, 'Parents');
  await passParentCheck(page);
}

const closeSettings = (page: Page) => button(page, 'Close').click();
const inSync = (page: Page) => expect(page.getByText('Everything is up to date')).toBeVisible();

/** Creates a family for the player who is at home, and returns its code. */
async function createFamily(page: Page) {
  await openFamily(page);
  await button(page, 'Create a family').click();
  await inSync(page);
  const code = await page.locator('.family-code strong').innerText();
  await closeSettings(page);
  return code;
}

async function typeCode(page: Page, code: string) {
  await button(page, 'I have a family code').click();
  await page.getByRole('textbox', { name: 'Family code' }).fill(code);
  await button(page, 'Join').click();
}

/** What the app does by itself every minute, and when it is opened again. */
const look = (page: Page) => page.evaluate(() => dispatchEvent(new Event('online')));

test('shares players and games, also those played without internet', async ({ page, browser }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  const code = await createFamily(page);
  expect(code).toMatch(/^\d{4} \d{4} \d{4}$/);

  // The code can be found without choosing a player first.
  await button(page, 'Switch player').click();
  await button(page, 'Parents').click();
  await expect(page.locator('.family-code')).toBeHidden();
  await passParentCheck(page);
  await expect(page.locator('.family-code strong')).toHaveText(code);
  await closeSettings(page);
  await button(page, 'Anna').click();

  const tablet = await otherDevice(browser);
  await typeCode(tablet, code);
  await button(tablet, 'Anna').click();

  await page.context().setOffline(true);
  await startGame(page);
  await playMoves(page, 'e2e4 e7e5', tapMove);
  await button(page, 'Back').click();
  await openFamily(page);
  await expect(page.getByText('Will update when there is internet')).toBeVisible();
  await page.context().setOffline(false);
  await inSync(page);

  await look(tablet);
  await tablet.getByRole('button', { name: 'Continue' }).click();
  await expect.poll(() => moveCount(tablet)).toBe(2);
  await tablet.context().close();
});

test('shows a game that another device has continued', async ({ page, browser }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await startGame(page);
  await playMoves(page, 'e2e4', tapMove);
  await button(page, 'Back').click();
  const code = await createFamily(page);
  await page.getByRole('button', { name: 'Continue' }).click();

  const tablet = await otherDevice(browser);
  await typeCode(tablet, code);
  await button(tablet, 'Anna').click();
  await tablet.getByRole('button', { name: 'Continue' }).click();
  await playMoves(tablet, 'e7e5', tapMove);
  await expect(async () => {
    await look(page);
    await expect.poll(() => moveCount(page), { timeout: 1000 }).toBe(2);
  }).toPass();
  await playMoves(page, 'g1f3', tapMove);
  await expect.poll(() => moveCount(page)).toBe(3);
  await tablet.context().close();
});

test('asks whether two players with one name are the same', async ({ page, browser }) => {
  await openApp(page);
  await addPlayer(page, 'Leo', 'lion');
  const code = await createFamily(page);

  const tablet = await otherDevice(browser);
  await addPlayer(tablet, 'Leo', 'frog');
  await startGame(tablet);
  await playMoves(tablet, 'd2d4', tapMove);
  await button(tablet, 'Back').click();
  await openFamily(tablet);
  await typeCode(tablet, code);
  await expect(tablet.getByRole('heading', { name: 'Is this the same player?' })).toBeVisible();
  await button(tablet, 'Yes').click();
  await inSync(tablet);
  await closeSettings(tablet);
  // The player goes on as the one in the family, with the game from this device.
  await expect(tablet.getByRole('button', { name: 'Continue' })).toBeVisible();
  await button(tablet, 'Switch player').click();
  await expect(button(tablet, 'Leo')).toHaveCount(1);
  await tablet.context().close();
});

test('says what is wrong when joining or creating does not work', async ({ page }) => {
  await openApp(page);
  await button(page, 'I have a family code').click();
  await expect(button(page, 'Join')).toBeDisabled();
  await page.getByRole('textbox', { name: 'Family code' }).fill('0000 0000 0000');
  await button(page, 'Join').click();
  await expect(page.getByText('No family has this code.')).toBeVisible();
  await page.context().setOffline(true);
  await button(page, 'Join').click();
  await expect(page.getByText('No connection.')).toBeVisible();
  await button(page, 'Close').click();
  await addPlayer(page, 'Anna');
  await openFamily(page);
  await button(page, 'Create a family').click();
  await expect(page.getByText('No connection.')).toBeVisible();
});

test('a new code signs out the other devices, which keep their players', async ({
  page,
  browser,
}) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  const code = await createFamily(page);
  const lost = await otherDevice(browser);
  await typeCode(lost, code);
  await expect(button(lost, 'Anna')).toBeVisible();

  await openFamily(page);
  await button(page, 'New code').click();
  await button(page, 'Yes').click();
  const shown = page.locator('.family-code strong');
  await expect(shown).not.toHaveText(code);
  await look(lost);
  await expect(lost.getByText('This device is no longer in the family.')).toBeVisible();
  await expect(button(lost, 'Anna')).toBeVisible();
  await typeCode(lost, code);
  await expect(lost.getByText('No family has this code.')).toBeVisible();
  await lost.getByRole('textbox', { name: 'Family code' }).fill(await shown.innerText());
  await button(lost, 'Join').click();
  await expect(lost.getByText('This device is no longer in the family.')).toBeHidden();
  await lost.context().close();
});

test('can be left or deleted without losing players', async ({ page, browser }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  const code = await createFamily(page);
  await openFamily(page);
  await button(page, 'Stop sharing on this device').click();
  await button(page, 'Yes').click();
  await expect(button(page, 'Create a family')).toBeVisible();
  await typeCode(page, code);
  await inSync(page);
  await button(page, 'Delete the family').click();
  await button(page, 'Yes').click();
  await expect(button(page, 'Create a family')).toBeVisible();
  await closeSettings(page);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Anna');

  const late = await otherDevice(browser);
  await typeCode(late, code);
  await expect(late.getByText('No family has this code.')).toBeVisible();
  await late.context().close();
});

test('sends nothing without a family', async ({ page }) => {
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) sent.push(request.url());
  });
  await openApp(page);
  await addPlayer(page, 'Anna');
  await startComputerGame(page, 'Pio, level 1');
  await playMoves(page, 'e2e4', tapMove);
  await look(page);
  // Longer than the app waits before it sends a change.
  await page.waitForTimeout(2000);
  expect(sent).toEqual([]);
});
