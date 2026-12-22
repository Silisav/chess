import { type Browser, expect, type Page } from '@playwright/test';
import { button, moveCount, openApp, openSettings, passParentCheck, tapMove } from './helpers';

/** Another device: a browser that shares nothing with the first one. */
export async function otherDevice(browser: Browser) {
  const page = await (await browser.newContext()).newPage();
  await openApp(page);
  return page;
}

export async function openFamily(page: Page) {
  await openSettings(page, 'Parents');
  await passParentCheck(page);
}

/** An invitation on the screen behind has a button with the same name. */
export const closeSettings = (page: Page) =>
  page.locator('.dialog-title').getByRole('button', { name: 'Close' }).click();
export const inSync = (page: Page) =>
  expect(page.getByText('Everything is up to date')).toBeVisible();

/** Creates a family for the player who is at home, and returns its code. */
export async function createFamily(page: Page) {
  await openFamily(page);
  await button(page, 'Create a family').click();
  await inSync(page);
  const code = await page.locator('.family-code strong').innerText();
  await closeSettings(page);
  return code;
}

export async function typeCode(page: Page, code: string) {
  await button(page, 'I have a family code').click();
  await page.getByRole('textbox', { name: 'Family code' }).fill(code);
  await button(page, 'Join').click();
}

/** What the app does by itself every minute, and when it is opened again. */
export const look = (page: Page) => page.evaluate(() => dispatchEvent(new Event('online')));

/** A parent of the first family invites, and a parent of the second one accepts. */
export async function linkFamilies(first: Page, second: Page) {
  await createFamily(first);
  await createFamily(second);
  await openFamily(first);
  await button(first, 'Invite a family').click();
  const code = await first.locator('.family-code strong').nth(1).innerText();
  await closeSettings(first);
  await openFamily(second);
  await button(second, 'I have an invitation code').click();
  await second.getByRole('textbox', { name: 'Invitation code' }).fill(code);
  await button(second, 'Connect').click();
  await expect(second.getByRole('button', { name: /^Remove: / })).toBeVisible();
  await expect(second.locator('.code-input')).toBeHidden();
  await closeSettings(second);
}

/** Invites the only other player to a game, as White. */
export async function invite(page: Page) {
  await page.getByRole('button', { name: 'Play online' }).click();
  await button(page, 'Invite').click();
}

/** Plays a move in a game with another device, and waits until the server has it. */
export async function send(page: Page, move: string) {
  const [from, to] = [move.slice(0, 2), move.slice(2, 4)];
  const count = await moveCount(page);
  const sure = button(page, 'Send it');
  // The turn may have come just now, a moment before the board knows.
  await expect(async () => {
    await tapMove(page, from, to);
    await expect(sure).toBeVisible({ timeout: 1000 });
  }).toPass();
  await sure.click();
  await expect.poll(() => moveCount(page), move).toBe(count + 1);
}
