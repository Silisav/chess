import { expect, type Page, test } from '@playwright/test';
import {
  addPlayer,
  button,
  expectBoardInSync,
  openApp,
  openGame,
  openSettings,
  passParentCheck,
  playMoves,
  saveComputerGame,
  square,
  startPuzzles,
  tapMove,
} from './helpers';

const dialog = (page: Page) => page.getByRole('dialog');
const home = (page: Page) => page.locator('.home');

test('closes only the window with Back', async ({ page }) => {
  await openGame(page);
  await playMoves(page, 'e2e4', tapMove);
  await button(page, 'Settings').click();
  // The button to close it comes first, but does not have the focus.
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeFocused();
  await page.goBack();
  await expect(dialog(page)).toBeHidden();
  await expect(square(page, 'e4')).toHaveAccessibleName('e4, pawn, White');

  // However many windows were closed in another way, one more Back leaves the game.
  await button(page, 'Settings').click();
  await button(page, 'Close').click();
  await button(page, 'New game').click();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await page.goBack();
  await expect(home(page)).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Who is playing?' })).toBeVisible();
});

test('closes one window at a time when one is on top of another', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await openSettings(page, 'Parents');
  await passParentCheck(page);
  await button(page, 'Delete player').click();
  await expect(button(page, 'Yes')).toBeVisible();
  await page.goBack();
  await expect(button(page, 'Yes')).toBeHidden();
  await expect(button(page, 'Delete player')).toBeVisible();
  await page.goBack();
  await expect(dialog(page)).toBeHidden();
  await expect(home(page)).toBeVisible();
});

test('returns to the right screen after starting a game from a window', async ({ page }) => {
  await openGame(page);
  await playMoves(page, 'e2e4', tapMove);
  await button(page, 'New game').click();
  await dialog(page).getByRole('button', { name: 'New game' }).click();
  await button(page, 'Start!').click();
  await expect(dialog(page)).toBeHidden();
  await expect(square(page, 'e2')).toHaveAccessibleName('e2, pawn, White');
  await page.goBack();
  await expect(home(page)).toBeVisible();
  await button(page, 'Continue Anna – Guest').click();
  await expectBoardInSync(page);
  await button(page, 'Settings').click();
  await button(page, 'Close').click();
  await button(page, 'Back').click();
  await expect(home(page)).toBeVisible();
  await button(page, 'Switch player').click();
  await expect(page.getByRole('heading', { name: 'Who is playing?' })).toBeVisible();
});

test('has a button to close every window', async ({ page }) => {
  await openApp(page);
  const close = async () => {
    await button(page, 'Close').click();
    await expect(dialog(page)).toBeHidden();
  };
  await button(page, 'Add player').click();
  await close();
  await addPlayer(page, 'Anna');
  for (const name of ['Play the computer', 'Two players', 'Settings']) {
    await button(page, name).click();
    await close();
  }
  await saveComputerGame(page, '1. e4 e5');
  await button(page, 'Play the computer').click();
  await close();
  await button(page, 'Delete game: Anna – Pio').click();
  await close();
});

test('always shows the way back, without scrolling', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  const expectWayBack = async (name: string) => {
    for (const end of [0, 100_000]) {
      await page.evaluate((top) => scrollTo(0, top), end);
      for (const control of [button(page, name), button(page, 'Settings')]) {
        await expect(control).toBeInViewport({ ratio: 1 });
        expect((await control.boundingBox())?.y).toBeLessThan(30);
      }
    }
  };
  for (let game = 0; game < 6; game++) await saveComputerGame(page, '1. e4 e5');
  await expect(home(page)).toBeVisible();
  await expectWayBack('Switch player');
  await button(page, 'Stars: 0 Days in a row: 1 Progress').click();
  await expectWayBack('Back');
  await button(page, 'Back').click();
  await button(page, 'Puzzles').click();
  await expectWayBack('Back');
  await button(page, 'Back').click();
  await startPuzzles(page, 'Fork');
  await expectWayBack('Back');
  await button(page, 'Back').click();
  await expect(page.getByRole('heading', { name: 'Puzzles' })).toBeVisible();
  await button(page, 'Back').click();
  await expect(home(page)).toBeVisible();
});

test('keeps the buttons of a game in their places', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await saveComputerGame(page, '1. e4 e5 2. Qh5 Nc6 3. Bc4 a6');
  await button(page, 'Continue Anna – Pio').click();
  const actions = page.locator('.actions button');
  await expect(actions).toHaveText(['Undo', 'Hint', 'New game']);
  await playMoves(page, 'h5f7', tapMove);
  await button(page, 'Close').click();
  await expect(actions).toHaveText(['Undo', 'Review', 'New game']);
});

test('asks before a new game leaves another one unfinished', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await saveComputerGame(page, '1. e4 e5');
  await button(page, 'Play the computer').click();
  await expect(dialog(page)).toContainText('You have a game in progress');
  await dialog(page).getByRole('button', { name: 'Continue' }).click();
  await expect(square(page, 'e4')).toHaveAccessibleName('e4, pawn, White');
  await button(page, 'Back').click();

  // A game of another kind is not in the way.
  await button(page, 'Two players').click();
  await expect(button(page, 'Start!')).toBeVisible();
  await button(page, 'Close').click();

  await button(page, 'Play the computer').click();
  await dialog(page).getByRole('button', { name: 'New game' }).click();
  await button(page, 'Start!').click();
  await expect(square(page, 'e2')).toHaveAccessibleName('e2, pawn, White');
});

test('deletes an unfinished game, after a question', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await saveComputerGame(page, '1. e4 e5 2. Qh5 Nc6 3. Bc4 a6 4. Qxf7#');
  await saveComputerGame(page, '1. e4 e5');
  const remove = button(page, 'Delete game: Anna – Pio');
  await expect(remove).toHaveCount(1);
  await remove.click();
  await button(page, 'No').click();
  await expect(remove).toHaveCount(1);
  await remove.click();
  await button(page, 'Yes').click();
  await expect(remove).toHaveCount(0);
  await expect(button(page, 'Continue Anna – Pio')).toBeHidden();
  // The finished one stays, with its stars.
  await expect(page.locator('.saved-game')).toHaveCount(1);
  await expect(page.locator('.home-progress')).toContainText('3');
});
