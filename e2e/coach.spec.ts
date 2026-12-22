import { expect, type Page, test } from '@playwright/test';
import {
  addPlayer,
  button,
  dragMove,
  expectBoardInSync,
  expectPhase,
  moveCount,
  openApp,
  openSettings,
  passParentCheck,
  playMoves,
  saveComputerGame,
  solvePuzzle,
  square,
  startGame,
  tapMove,
} from './helpers';

const said = (page: Page) => page.getByTestId('announcement');
const arrows = (page: Page) => page.locator('svg.cg-shapes line');
/** The board hides old marks and uses them again later. */
const marks = (page: Page, kind: string) =>
  page.locator(`cg-board square.${kind}`).filter({ visible: true });
const aid = (page: Page, name: string) => page.getByRole('switch', { name });

/** Continues a game of Anna against Pio from a given position. */
async function openPosition(page: Page, pgn: string, settings: Record<string, string> = {}) {
  await openApp(page, settings);
  await addPlayer(page, 'Anna');
  await saveComputerGame(page, pgn);
  await button(page, 'Continue Anna – Pio').click();
  await expectBoardInSync(page);
}

test('hints at the piece first, and then at its square', async ({ page }) => {
  await openPosition(page, '1. e4 e5 2. Qh5 Nc6 3. Bc4 a6');
  await button(page, 'Hint').click();
  await expect(said(page)).toHaveText('Move: queen, h5');
  await expect(marks(page, 'hint')).toHaveCount(1);
  await expect(arrows(page)).toHaveCount(0);
  await button(page, 'Hint').click();
  await expect(said(page)).toHaveText('Move: queen, h5 – f7');
  await expect(arrows(page)).toHaveCount(1);
  // Another move makes the hint out of date.
  await playMoves(page, 'a2a3', tapMove);
  await expect(marks(page, 'hint')).toHaveCount(0);
  await expect(arrows(page)).toHaveCount(0);
});

test('asks before a move that loses a piece', async ({ page }) => {
  await openPosition(page, '1. e4 e5 2. Qh5 Nc6');
  await tapMove(page, 'h5', 'f7');
  await expect(page.getByText('Sure? You lose a piece!').first()).toBeVisible();
  await expect(square(page, 'f7')).toHaveAccessibleName('f7, queen, White');
  await expect(arrows(page)).toHaveCount(1);
  await expectBoardInSync(page);

  await button(page, 'Change my move').click();
  await expect(square(page, 'h5')).toHaveAccessibleName('h5, queen, White');
  await expect(arrows(page)).toHaveCount(0);
  await expectBoardInSync(page);
  expect(await moveCount(page)).toBe(4);

  await dragMove(page, 'h5', 'f7');
  await button(page, 'Play it anyway').click();
  await expect.poll(() => moveCount(page)).toBe(6);
  await expectBoardInSync(page);
});

test('asks before a move that allows mate', async ({ page }) => {
  await openPosition(page, '1. f3 e5');
  await tapMove(page, 'g2', 'g4');
  await expect(page.getByText('Sure? Then you get checkmated!').first()).toBeVisible();
  // Only this move is in question, so earlier ones cannot be taken back now.
  await expect(button(page, 'Undo')).toBeHidden();
  await button(page, 'Change my move').click();
  await expect(square(page, 'f3')).toHaveAccessibleName('f3, pawn, White');
  await expect(square(page, 'g2')).toHaveAccessibleName('g2, pawn, White');
  await expectBoardInSync(page);
});

test('switches each aid on and off for one player', async ({ page }) => {
  await openPosition(page, '1. e4 d5 2. Qh5 a6');
  await expect(square(page, 'e4')).toHaveAccessibleName('e4, pawn, White');
  await openSettings(page, 'Help');
  await aid(page, 'Show my pieces under attack').click();
  await aid(page, 'Hints').click();
  await aid(page, 'Warning before a mistake').click();
  await expect(aid(page, 'Hints')).not.toBeChecked();
  await page.keyboard.press('Escape');

  await expect(square(page, 'e4')).toHaveAccessibleName('e4, pawn, White, under attack');
  await expect(marks(page, 'attacked')).toHaveCount(1);
  await expect(button(page, 'Hint')).toBeHidden();
  await expect(button(page, 'New game')).toBeVisible();
  // The queen is lost, and nobody asks.
  await playMoves(page, 'h5h7', tapMove);

  await button(page, 'Back').click();
  await button(page, 'Switch player').click();
  await addPlayer(page, 'Nikos', 'owl');
  await openSettings(page, 'Help');
  await expect(aid(page, 'Hints')).toBeChecked();
  await expect(aid(page, 'Show my pieces under attack')).not.toBeChecked();
  await aid(page, 'Review mistakes after a game').click();
  await button(page, 'Parents').click();
  await expect(aid(page, 'Beat an opponent to unlock the next')).toBeHidden();
  await passParentCheck(page);
  await aid(page, 'Beat an opponent to unlock the next').click();
  await page.keyboard.press('Escape');
  await button(page, 'Play the computer').click();
  await expect(page.getByRole('button', { name: 'Drago, level 8' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await startGame(page);
  await playMoves(page, 'f2f3 e7e5 g2g4 d8h4', tapMove);
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(button(page, 'Review the game')).toBeHidden();

  await button(page, 'Close').click();
  await button(page, 'Back').click();
  await button(page, 'Switch player').click();
  await button(page, 'Anna').click();
  await openSettings(page, 'Help');
  await expect(aid(page, 'Hints')).not.toBeChecked();
  await expect(aid(page, 'Show my pieces under attack')).toBeChecked();
  await button(page, 'Parents').click();
  await passParentCheck(page);
  await expect(aid(page, 'Beat an opponent to unlock the next')).toBeChecked();
});

test('opens the next opponent after a win, and gives stars', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await button(page, 'Play the computer').click();
  await expect(page.getByRole('button', { name: 'Mina, level 2: locked' })).toBeDisabled();
  await page.keyboard.press('Escape');

  await saveComputerGame(page, '1. e4 e5 2. Qh5 Nc6 3. Bc4 a6');
  await button(page, 'Continue Anna – Pio').click();
  await playMoves(page, 'h5f7', tapMove);
  const result = page.getByRole('dialog', { name: 'Anna wins!' });
  await expect(result).toContainText('Stars: +3');
  await expect(result).toContainText('New opponent: Mina!');
  await result.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByRole('button', { name: 'Mina, level 2' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Rosa, level 3: locked' })).toBeDisabled();
});

test('finds the mistake in a game, and lets the player do better', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  // White could have mated on move 4.
  await saveComputerGame(page, '1. e4 e5 2. Qh5 Nc6 3. Bc4 a6 4. Nc3 h6');
  await button(page, 'Continue Anna – Pio').click();
  await playMoves(page, 'h5f7', tapMove);
  await button(page, 'Review the game').click();
  await expect(page.locator('.moments button')).toHaveText(['Move 4']);

  // Step through the game.
  await button(page, 'Next').click();
  await expect(square(page, 'e4')).toHaveAccessibleName('e4, pawn, White');
  await button(page, 'Previous').click();
  await expect(square(page, 'e2')).toHaveAccessibleName('e2, pawn, White');
  await expect(button(page, 'Previous')).toBeDisabled();

  await button(page, 'Move 4').click();
  await expectPhase(page, 'play');
  await expect(said(page)).toContainText('Played: White: knight, b1 – c3');
  await expect(arrows(page)).toHaveCount(1);
  await tapMove(page, 'a2', 'a3');
  await expectPhase(page, 'wrong');
  await button(page, 'Try again').click();
  await expectPhase(page, 'play');
  await expectBoardInSync(page);
  await tapMove(page, 'h5', 'f7');
  await expectPhase(page, 'solved');
  await button(page, 'Next').click();
  await expect(button(page, 'Move 4: found')).toBeVisible();
  await button(page, 'Back').click();
  await expect(button(page, 'Review')).toBeVisible();
});

test('reviews a game between two people for the player on this profile', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await startGame(page);
  await expect(button(page, 'Hint')).toBeHidden();
  // Two people help each other, so nobody is asked about a mistake.
  await playMoves(page, 'f2f3 e7e5 g2g4 d8h4', tapMove);
  await button(page, 'Review the game').click();
  // The engine looks at every move, which takes longer on a busy computer.
  await expect(page.locator('.moments button')).toHaveText(['Move 2'], { timeout: 20_000 });
  await button(page, 'Move 2').click();
  await button(page, 'Show me the solution').click();
  await expectPhase(page, 'shown');
  await expectBoardInSync(page);
});

test('says so when there was no big mistake', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await saveComputerGame(page, '1. f3 e5 2. g4', { color: 'black' });
  await button(page, 'Continue Pio – Anna').click();
  await playMoves(page, 'd8h4', tapMove);
  await button(page, 'Review the game').click();
  await expect(page.getByText('No big mistakes!')).toBeVisible();
});

test('shows stars, days in a row and progress', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await button(page, 'Stars: 0 Progress').click();
  await expect(page.locator('.totals')).toHaveText('Stars★ 0Days in a row 0');
  await expect(page.getByText('Solve a puzzle: 1 star.')).toBeVisible();
  // Nothing to tell yet.
  await expect(page.getByText('More details')).toBeHidden();
  await button(page, 'Practise Mate in 1').click();
  await solvePuzzle(page, tapMove);
  await expect(page.locator('.message')).toContainText('Stars: +1');
  await page.goBack();
  await page.goBack();
  await saveComputerGame(page, '1. e4 e5 2. Qh5 Nc6 3. Bc4 a6 4. Qxf7#');
  await button(page, 'Stars: 4 Days in a row: 1 Progress').click();
  await expect(page.locator('.totals').first()).toHaveText('Stars★ 4Days in a row 1');
  await expect(button(page, 'Practise Mate in 2')).toBeVisible();
  await expect(page.locator('.totals').last()).toBeHidden();
  await page.getByText('More details').click();
  await expect(page.locator('.totals').nth(1)).toHaveText('Games1Puzzles solved1');
  await expect(page.locator('.totals').last()).toHaveText('Won1Drawn0Lost0');
  await expect(page.getByRole('img', { name: 'From 600 to' })).toBeVisible();
  await expect(page.getByRole('listitem')).toContainText(['Mate in 1100% of 1']);
});
