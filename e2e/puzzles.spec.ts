import { expect, type Page, test } from '@playwright/test';
import {
  addPlayer,
  button,
  clickMove,
  currentPuzzle,
  dragMove,
  expectBoardInSync,
  expectPhase,
  openApp,
  puzzleId,
  solvePuzzle,
  startPuzzles,
  tapMove,
  whenSaved,
} from './helpers';

/** Waits for the rating to settle, because it follows the saved results. */
async function rating(page: Page) {
  await whenSaved(page);
  await page.waitForTimeout(100);
  const text = await page.getByText(/^Rating: \d+/).innerText();
  return Number(/\d+/.exec(text)?.[0]);
}

test('solves puzzles one after another, and the rating rises', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await startPuzzles(page, 'Fork');
  expect(await rating(page)).toBe(600);
  const seen = new Set<string>();
  for (const move of [tapMove, clickMove, dragMove]) {
    const before = await rating(page);
    seen.add(await puzzleId(page));
    await solvePuzzle(page, move);
    await expect(page.getByTestId('announcement')).toContainText('Well done!');
    await expectBoardInSync(page);
    const after = await rating(page);
    expect(after).toBeGreaterThan(before);
    await expect(page.getByText(`+${after - before}`)).toBeVisible();
    await button(page, 'Next puzzle').click();
    await expectPhase(page, 'play');
  }
  seen.add(await puzzleId(page));
  expect(seen.size).toBe(4);
  await button(page, 'Themes').click();
  await expect(page.getByRole('button', { name: 'Fork' })).toContainText('Solved: 3');
});

test('shows the reply to a wrong move, then lets the player try again', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await startPuzzles(page, 'Hanging piece');
  const { wrong } = await currentPuzzle(page);
  const squares = () =>
    page.locator('[data-square]').evaluateAll((all) => all.map((b) => b.ariaLabel));
  const position = await squares();
  await tapMove(page, wrong.slice(0, 2), wrong.slice(2, 4));
  await expectPhase(page, 'wrong');
  const afterMistake = await squares();
  // The opponent answers, and the player's move is still on the board.
  await expect.poll(squares).not.toEqual(afterMistake);
  await expectBoardInSync(page);
  const lowered = await rating(page);
  expect(lowered).toBeLessThan(600);

  await button(page, 'Try again').click();
  expect(await squares()).toEqual(position);
  await solvePuzzle(page, tapMove);
  // Finding it in the end is praised, but it does not undo the mistake.
  await expect(page.getByTestId('announcement')).toContainText('Well done!');
  expect(await rating(page)).toBe(lowered);
});

test('does not wait for the reply when the player is quicker', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await startPuzzles(page, 'Pin');
  const { wrong } = await currentPuzzle(page);
  await tapMove(page, wrong.slice(0, 2), wrong.slice(2, 4));
  await button(page, 'Try again').click();
  await page.waitForTimeout(1500);
  await expectPhase(page, 'play');
  await expectBoardInSync(page);
  await solvePuzzle(page, tapMove);
});

test('plays the solution on request, which counts as not solved', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await startPuzzles(page, 'Mate in 2');
  await button(page, 'Show me the solution').click();
  await expectPhase(page, 'shown');
  await expect(page.locator('cg-board square.check')).toBeVisible();
  expect(await rating(page)).toBeLessThan(600);
  const shown = await puzzleId(page);
  await button(page, 'Next puzzle').click();
  await expectPhase(page, 'play');
  expect(await puzzleId(page)).not.toBe(shown);
  await button(page, 'Themes').click();
  await expect(page.getByRole('button', { name: 'Mate in 2' })).not.toContainText('Solved');
});

test('keeps an untried puzzle, but not one with a mistake', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await startPuzzles(page, 'A bit of everything');
  const first = await puzzleId(page);
  await page.reload();
  await expectPhase(page, 'play');
  expect(await puzzleId(page)).toBe(first);
  await button(page, 'Themes').click();
  await page.getByRole('button', { name: 'A bit of everything' }).click();
  await expectPhase(page, 'play');
  expect(await puzzleId(page)).toBe(first);

  const { wrong } = await currentPuzzle(page);
  await tapMove(page, wrong.slice(0, 2), wrong.slice(2, 4));
  await expectPhase(page, 'wrong');
  await whenSaved(page);
  await page.reload();
  await expectPhase(page, 'play');
  expect(await puzzleId(page)).not.toBe(first);
});

test('keeps a rating for each player', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await startPuzzles(page, 'Mate in 1');
  await solvePuzzle(page, tapMove);
  expect(await rating(page)).toBeGreaterThan(600);
  await page.goBack();
  await page.goBack();
  await button(page, 'Switch player').click();
  await addPlayer(page, 'Leo');
  await button(page, 'Puzzles').click();
  expect(await rating(page)).toBe(600);
});

test('still lets the player try again when the engine cannot start', async ({ page }) => {
  await page.route('**/engine/*.js', (route) => route.abort());
  await openApp(page);
  await addPlayer(page, 'Anna');
  await startPuzzles(page, 'Skewer');
  const { wrong } = await currentPuzzle(page);
  await tapMove(page, wrong.slice(0, 2), wrong.slice(2, 4));
  await expectPhase(page, 'wrong');
  await page.waitForTimeout(1200);
  await button(page, 'Try again').click();
  await solvePuzzle(page, tapMove);
});
