import { expect, test } from '@playwright/test';
import {
  addPlayer,
  button,
  expectBoardInSync,
  openApp,
  openGame,
  openSettings,
  passParentCheck,
  playMoves,
  square,
  startGame,
  tapMove,
  whenSaved,
} from './helpers';

test('gives each player their own look', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await openSettings(page, 'Board');
  await button(page, 'Classic').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'classic');

  await button(page, 'Switch player').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'playful');
  await button(page, 'Anna').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'classic');
});

test('keeps one language on every screen and for every player', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await button(page, 'Switch player').click();
  await addPlayer(page, 'Nikos', 'owl');
  // Players made by an older version have a language of their own, which no longer counts.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('chess');
        open.onerror = reject;
        open.onsuccess = () => {
          const change = open.result.transaction('profiles', 'readwrite');
          const store = change.objectStore('profiles');
          store.getAll().onsuccess = (event) => {
            const all = (event.target as IDBRequest<{ id: string }[]>).result;
            for (const profile of all) store.put({ ...profile, locale: 'el' });
          };
          change.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
  );
  await page.reload();
  await button(page, 'Switch player').click();

  // Chosen before a player is.
  await button(page, 'Italiano').click();
  const back = page.locator('.top-bar > button').first();
  for (const name of ['Anna', 'Nikos']) {
    await button(page, name).click();
    await expect(button(page, 'Giocate in due')).toBeVisible();
    await button(page, 'Problemi').click();
    await expect(page.getByRole('heading', { name: 'Problemi' })).toBeVisible();
    await back.click();
    await page.locator('.home-progress').click();
    await expect(page.getByRole('heading', { name: 'Progressi' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Progressi' })).toBeVisible();
    await back.click();
    await back.click();
    await expect(page.getByRole('heading', { name: 'Chi gioca?' })).toBeVisible();
  }

  // Chosen by one player, for everyone.
  await button(page, 'Nikos').click();
  await button(page, 'Opzioni').click();
  await button(page, 'Ελληνικά').click();
  await page.keyboard.press('Escape');
  await button(page, 'Αλλαγή παίκτη').click();
  await expect(page.getByRole('heading', { name: 'Ποιος παίζει;' })).toBeVisible();
  await button(page, 'Anna').click();
  await expect(button(page, 'Παίξτε δύο μαζί')).toBeVisible();
  await expect(page).toHaveTitle('Σκάκι');
});

test('saves after every move and continues after the app is closed', async ({ page }) => {
  await openGame(page);
  await playMoves(page, 'e2e4 e7e5 g1f3', tapMove);
  await whenSaved(page);
  await page.close();

  const again = await page.context().newPage();
  await again.goto('/');
  // The only player on the device goes straight to their home screen.
  await button(again, 'Continue Anna – Guest').click();
  await expect(square(again, 'f3')).toHaveAccessibleName('f3, knight, White');
  await expectBoardInSync(again);
  await playMoves(again, 'b8c6', tapMove);
  await button(again, 'Undo').click();
  await button(again, 'Undo').click();
  await expect(square(again, 'g1')).toHaveAccessibleName('g1, knight, White');
});

test('lists a shared game for both players, with its result', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await button(page, 'Switch player').click();
  await addPlayer(page, 'Nikos', 'owl');
  await startGame(page);
  await expect(page.getByTestId('player-white')).toContainText('Nikos');
  await playMoves(page, 'f2f3 e7e5 g2g4 d8h4', tapMove);
  await page.getByRole('dialog', { name: 'Anna wins!' }).press('Escape');
  await button(page, 'Back').click();
  await button(page, 'Switch player').click();
  await button(page, 'Anna').click();
  // A finished game counts for progress, so it has no button to delete it.
  const game = page.getByRole('region', { name: 'Games' }).getByRole('button');
  await expect(game).toContainText('Nikos – Anna');
  await expect(game).toContainText('Black wins!');

  // A finished game opens without announcing the result again.
  await game.click();
  await expectBoardInSync(page);
  await page.waitForTimeout(1000);
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('changes a player, and asks before deleting one', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await openSettings(page, 'Player');
  await page.getByLabel('Name').fill('Άννα');
  await button(page, 'panda').click();
  // A player always has a name.
  await page.getByLabel('Name').fill('');
  await button(page, 'Close').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('🐼Άννα');

  await openSettings(page, 'Player');
  await button(page, 'Delete player').click();
  await expect(button(page, 'Yes')).toBeHidden();
  await page.getByLabel('For parents').fill('1');
  await button(page, 'Continue').click();
  await expect(page.getByText('That is not right. Try again.')).toBeVisible();
  await expect(button(page, 'Yes')).toBeHidden();
  await passParentCheck(page);
  await button(page, 'No').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Άννα');
  await button(page, 'Delete player').click();
  await passParentCheck(page);
  await button(page, 'Yes').click();
  await expect(page.getByRole('heading', { name: 'Welcome!' })).toBeVisible();
  await expect(button(page, 'Άννα')).toBeHidden();
});

test('follows the Back button, and stays in the game after a reload', async ({ page }) => {
  await openGame(page);
  await playMoves(page, 'e2e4', tapMove);
  await whenSaved(page);
  await page.reload();
  await expect(square(page, 'e4')).toHaveAccessibleName('e4, pawn, White');
  await page.goBack();
  await expect(button(page, 'Continue Anna – Guest')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Who is playing?' })).toBeVisible();
});

test('shows the home screen only once its games are loaded', async ({ page }) => {
  await openGame(page);
  await playMoves(page, 'e2e4', tapMove);
  await whenSaved(page);
  // Record every home screen that is drawn, however briefly.
  await page.evaluate(() => {
    const first: (string | null)[] = [];
    new MutationObserver(() => {
      const home = document.querySelector('.home');
      if (home) first.push(home.textContent);
    }).observe(document.body, { childList: true, subtree: true });
    Object.assign(window, { first });
  });
  await button(page, 'Back').click();
  await expect(button(page, 'Continue Anna – Guest')).toBeVisible();
  const first = await page.evaluate(() => (window as unknown as { first: string[] }).first);
  expect(first[0]).toContain('Continue');
});
