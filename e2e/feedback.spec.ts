import { expect, type Page, test } from '@playwright/test';
import {
  addPlayer,
  button,
  expectPhase,
  openApp,
  openGame,
  openSettings,
  playMoves,
  saveComputerGame,
  solvePuzzle,
  startPuzzles,
  tapMove,
  whenSaved,
} from './helpers';

/** Counts the sounds that start, because a test has no ears. */
async function listen(page: Page) {
  await page.addInitScript(() => {
    const counter = window as unknown as { sounds: number };
    counter.sounds = 0;
    const { start } = AudioScheduledSourceNode.prototype;
    AudioScheduledSourceNode.prototype.start = function (when) {
      counter.sounds++;
      start.call(this, when);
    };
  });
  return () => page.evaluate(() => (window as unknown as { sounds: number }).sounds);
}

/** For sounds that should not come. */
const listenLonger = (page: Page) => page.waitForTimeout(500);

test('lets a move be heard, but not taking it back', async ({ page }) => {
  const heard = await listen(page);
  await openGame(page, { sound: 'on' });
  await listenLonger(page);
  expect(await heard()).toBe(0);
  await playMoves(page, 'e2e4', tapMove);
  await expect.poll(heard).toBeGreaterThan(0);
  const before = await heard();
  await button(page, 'Undo').click();
  await listenLonger(page);
  expect(await heard()).toBe(before);
});

test('remembers for each player whether they want sounds', async ({ page }) => {
  const heard = await listen(page);
  await openGame(page, { sound: 'on' });
  await openSettings(page, 'Board');
  const sounds = page.getByRole('switch', { name: 'Sounds' });
  await expect(sounds).toBeChecked();
  await sounds.click();
  await expect(sounds).not.toBeChecked();
  await page.keyboard.press('Escape');
  await whenSaved(page);
  await page.reload();
  await playMoves(page, 'e2e4', tapMove);
  await listenLonger(page);
  expect(await heard()).toBe(0);

  // Switching them on is heard at once.
  await openSettings(page, 'Board');
  await sounds.click();
  await expect.poll(heard).toBeGreaterThan(0);
});

const confetti = (page: Page) => page.locator('.confetti');

for (const { theme, motion, falls } of [
  { theme: 'playful', motion: 'no-preference', falls: true },
  { theme: 'playful', motion: 'reduce', falls: false },
  { theme: 'classic', motion: 'no-preference', falls: false },
] as const) {
  test(`celebrates a win: ${theme}, motion ${motion}, ${falls}`, async ({ page }) => {
    await openGame(page, { theme });
    await page.emulateMedia({ reducedMotion: motion });
    await playMoves(page, 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7', tapMove);
    await expect(page.getByRole('dialog', { name: 'Anna wins!' })).toBeVisible();
    if (falls) {
      await expect(confetti(page)).toBeVisible();
      // It must not get in the way, and goes by itself.
      await page.getByRole('dialog').getByRole('button', { name: 'New game' }).click();
      await expect(page.getByRole('dialog', { name: 'Two players' })).toBeVisible();
    }
    await expect(confetti(page)).toBeHidden();
  });
}

test('celebrates a win against the computer, but not a loss', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await saveComputerGame(page, '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('.home-continue').click();
  await tapMove(page, 'h5', 'f7');
  await expect(page.getByRole('dialog', { name: 'Anna wins!' })).toBeVisible();
  await expect(confetti(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await button(page, 'Back').click();

  await saveComputerGame(page, '1. f3 e5', { level: 8 });
  // Even the strongest opponent is careless now and then, but not with these dice.
  await page.evaluate(() => {
    Math.random = () => 0.5;
  });
  await page.locator('.home-continue').click();
  await tapMove(page, 'g2', 'g4');
  const warning = button(page, 'Play it anyway');
  const lost = page.getByRole('dialog');
  await expect(warning.or(lost)).toBeVisible();
  if (await warning.isVisible()) await warning.click();
  await expect(lost).toBeVisible({ timeout: 20_000 });
  await expect(lost).not.toContainText('Anna wins!');
  await expect(confetti(page)).toHaveCount(0);
});

test('celebrates a solved puzzle, but not one that was shown', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await startPuzzles(page, 'Mate in 1');
  await expectPhase(page, 'play');
  await button(page, 'Show me the solution').click();
  await expectPhase(page, 'shown');
  await expect(confetti(page)).toHaveCount(0);
  await button(page, 'Next puzzle').click();
  await expectPhase(page, 'play');
  await solvePuzzle(page, tapMove);
  await expect(confetti(page)).toBeVisible();
  // It covers the button, but does not catch the tap.
  await button(page, 'Next puzzle').click();
  await expectPhase(page, 'play');
  await expect(confetti(page)).toHaveCount(0);
});

test('starts a new screen at its title for the keyboard and screen readers', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await button(page, 'Puzzles').press('Enter');
  await expect(page.getByRole('heading', { name: 'Puzzles' })).toBeFocused();
  await button(page, 'Mate in 1').press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expectPhase(page, 'play');

  // A button that goes away hands over to the one that comes next.
  await button(page, 'Show me the solution').press('Enter');
  await expect(button(page, 'Next puzzle')).toBeFocused();
});

test('says so when what is saved cannot be opened', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('works')) return;
    sessionStorage.setItem('works', 'next time');
    IDBFactory.prototype.open = () => {
      throw new DOMException('Broken', 'UnknownError');
    };
  });
  await openApp(page);
  // It keeps trying for a few seconds first.
  await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeVisible({
    timeout: 12_000,
  });
  await expect(page.getByRole('alert')).toContainText("can't read what it has saved");
  await button(page, 'Open again').click();
  await expect(page.getByRole('heading', { name: 'Welcome!' })).toBeVisible();
});

test('says so when a new game cannot be saved, and can try again', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await page.evaluate(() => {
    const { add, put } = IDBObjectStore.prototype;
    const full = () => {
      throw new DOMException('Full', 'QuotaExceededError');
    };
    Object.assign(IDBObjectStore.prototype, { add: full, put: full });
    Object.assign(window, {
      makeRoom: () => Object.assign(IDBObjectStore.prototype, { add, put }),
    });
  });
  await button(page, 'Two players').click();
  const dialog = page.getByRole('dialog');
  await button(page, 'Start!').click();
  await expect(dialog.getByRole('alert')).toHaveText('It was not saved. The device may be full.');
  await page.evaluate(() => (window as unknown as { makeRoom: () => void }).makeRoom());
  await button(page, 'Start!').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('main')).toHaveClass('game');
});

/** Another open copy of the app that is busy saving, until the returned function is called. */
async function holdStorage(page: Page) {
  const other = await page.context().newPage();
  await other.goto(new URL('/icon.svg', page.url()).href);
  await other.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('chess');
        open.onsuccess = () => {
          const database = open.result;
          const all = database.transaction([...database.objectStoreNames], 'readwrite');
          const store = all.objectStore('profiles');
          const busy = () => {
            if (!(window as unknown as { free?: boolean }).free) store.count().onsuccess = busy;
          };
          busy();
          resolve();
        };
      }),
  );
  return () =>
    other.evaluate(() => {
      (window as unknown as { free?: boolean }).free = true;
    });
}

test('shows changes at once, and says when saving takes long', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await saveComputerGame(page, '1. e4 e5');
  const goOn = page.locator('.home-continue');
  await expect(goOn).toBeVisible();
  const free = await holdStorage(page);

  await openSettings(page, 'Player');
  const fox = page.getByRole('button', { name: 'Fox' });
  await fox.click();
  await expect(fox).toHaveAttribute('aria-pressed', 'true', { timeout: 1000 });
  await expect(page.getByText('Still saving…')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Delete/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Yes' }).click();
  await expect(goOn).toBeHidden({ timeout: 1000 });

  // A screen that needs something saved says so, instead of staying empty.
  await page.getByRole('button', { name: 'Progress' }).click();
  await expect(page.getByText('One moment…')).toBeVisible();
  await free();
  await expect(page.getByRole('heading', { name: 'Progress' })).toBeVisible();
  await expect(page.getByText('Still saving…')).toBeHidden();
  await button(page, 'Back').click();
  await expect(goOn).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Anna' })).toBeVisible();
  await expect(goOn).toBeHidden();
  await openSettings(page, 'Player');
  await expect(fox).toHaveAttribute('aria-pressed', 'true');
});
