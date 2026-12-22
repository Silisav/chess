import { expect, test } from '@playwright/test';
import {
  addPlayer,
  button,
  expectBoardInSync,
  openApp,
  openGame,
  playMoves,
  square,
  startGame,
  tapMove,
  whenSaved,
} from './helpers';

test('gives each player their own language and look', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await button(page, 'Settings').click();
  await button(page, 'Italiano').click();
  await page.getByRole('button', { name: 'Classico' }).click();
  await page.keyboard.press('Escape');
  await expect(page).toHaveTitle('Scacchi');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'classic');

  // The device keeps its own choice for the screen everyone shares.
  await button(page, 'Cambia giocatore').click();
  await expect(page.getByRole('heading', { name: 'Who is playing?' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'playful');
  await addPlayer(page, 'Nikos', 'owl');
  await expect(page).toHaveTitle('Chess');

  await button(page, 'Switch player').click();
  await button(page, 'Anna').click();
  await expect(page).toHaveTitle('Scacchi');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'classic');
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
  await button(page, 'Home').click();
  await button(page, 'Switch player').click();
  await button(page, 'Anna').click();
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
  await button(page, 'Edit player').click();
  await page.getByLabel('Name').fill('Άννα');
  await button(page, 'panda').click();
  await button(page, 'Done').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('🐼Άννα');

  await button(page, 'Edit player').click();
  await button(page, 'Delete player').click();
  await button(page, 'No').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Άννα');
  await button(page, 'Edit player').click();
  await button(page, 'Delete player').click();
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
  // Record the first big button of every home screen that is drawn, however briefly.
  await page.evaluate(() => {
    const first: (string | null)[] = [];
    new MutationObserver(() => {
      const large = document.querySelector('.page > .button-large');
      if (large) first.push(large.textContent);
    }).observe(document.body, { childList: true, subtree: true });
    Object.assign(window, { first });
  });
  await button(page, 'Home').click();
  await expect(button(page, 'Continue Anna – Guest')).toBeVisible();
  const first = await page.evaluate(() => (window as unknown as { first: string[] }).first);
  expect(first[0]).toContain('Continue');
});
