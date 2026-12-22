import { expect, type Page, test } from '@playwright/test';
import {
  addPlayer,
  button,
  expectBoardInSync,
  moveCount,
  openApp,
  playMoves,
  square,
  startComputerGame,
  tapMove,
  whenSaved,
} from './helpers';

const turn = (page: Page, color: 'white' | 'black') => page.getByTestId(`player-${color}`);

/** Swaps the moves of the only saved game, to reach a position without playing up to it. */
async function rewriteGame(page: Page, pgn: string, moveCount: number) {
  await page.evaluate(
    ([text, count]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('chess');
        open.onsuccess = () => {
          const database = open.result;
          const store = database.transaction('games', 'readwrite').objectStore('games');
          store.getAll().onsuccess = ({ target }) => {
            const [game] = (target as IDBRequest).result;
            store.put({ ...game, pgn: text, moveCount: count });
          };
          store.transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          store.transaction.onerror = reject;
        };
      }),
    [pgn, moveCount] as const,
  );
}

test('answers each move, and takes back its reply together with yours', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await startComputerGame(page, 'Pio, level 1');
  await expect(turn(page, 'black')).toContainText('Pio');
  await playMoves(page, 'e2e4', tapMove);
  await expect(turn(page, 'black')).toContainText('Thinking');
  // It is not your turn, so the board does not react.
  await tapMove(page, 'e7', 'e5');
  await tapMove(page, 'd2', 'd4');
  await expect.poll(() => moveCount(page)).toBe(2);
  await expect(turn(page, 'white')).toContainText('White to move');
  await expect(square(page, 'd2')).toHaveAccessibleName('d2, pawn, White');
  await expectBoardInSync(page);

  await button(page, 'Undo').click();
  await expect(square(page, 'e2')).toHaveAccessibleName('e2, pawn, White');
  await expect(button(page, 'Undo')).toBeDisabled();

  // Taking a move back while it thinks cancels the thinking.
  await playMoves(page, 'd2d4', tapMove);
  await button(page, 'Undo').click();
  await page.waitForTimeout(1800);
  expect(await moveCount(page)).toBe(0);
  await expectBoardInSync(page);
});

test('moves first when you play Black, seen from your side', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await startComputerGame(page, 'Bruno, level 6', 'Black');
  await expect(page.getByTestId('board')).toHaveAttribute('data-orientation', 'black');
  await expect.poll(() => moveCount(page)).toBe(1);
  await expect(button(page, 'Undo')).toBeDisabled();
  await playMoves(page, 'g8f6', tapMove);
  await expect.poll(() => moveCount(page)).toBe(3);
  await expectBoardInSync(page);
});

test('continues after a restart, even in the middle of thinking', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await startComputerGame(page, 'Luna, level 7');
  await playMoves(page, 'e2e4', tapMove);
  await page.waitForTimeout(100);
  await whenSaved(page);
  await page.reload();
  await expect.poll(() => moveCount(page)).toBe(2);
});

test('counts a win and shows it beside the opponent', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await startComputerGame(page, 'Mina, level 2', 'Black');
  await expect.poll(() => moveCount(page)).toBe(1);
  await button(page, 'Home').click();
  await rewriteGame(page, '1. f3 e5 2. g4 *', 3);
  await whenSaved(page);
  await page.reload();
  await button(page, 'Continue Mina – Anna').click();
  await playMoves(page, 'd8h4', tapMove);
  const result = page.getByRole('dialog', { name: 'Anna wins!' });
  await result.getByRole('button', { name: 'New game' }).click();

  // The same opponent is offered again, with the colours swapped.
  const mina = page.getByRole('button', { name: 'Mina, level 2, wins: 1' });
  await expect(mina).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'White')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Start!').click();
  await expect(turn(page, 'white')).toContainText('Anna');
});

test('stays quick while the strongest opponent thinks', async ({ page }) => {
  await openApp(page);
  await addPlayer(page, 'Anna');
  await startComputerGame(page, 'Drago, level 8');
  await playMoves(page, 'e2e4', tapMove);
  await expect.poll(() => moveCount(page)).toBe(2);
  await page.evaluate(() => {
    const gaps: number[] = [];
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      gaps.push(now - last);
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    Object.assign(window, { gaps });
  });
  await playMoves(page, 'd2d4', tapMove);
  await expect.poll(() => moveCount(page)).toBe(4);
  const gaps = await page.evaluate(() => (window as unknown as { gaps: number[] }).gaps);
  expect(gaps.length).toBeGreaterThan(10);
  expect(Math.max(...gaps)).toBeLessThan(250);
});

test('shows numbers in place of characters in the Classic look', async ({ page }) => {
  await openApp(page, { theme: 'classic' });
  await addPlayer(page, 'Anna');
  await button(page, 'Play the computer').click();
  await expect(page.locator('.opponents img')).toHaveCount(0);
  await expect(page.locator('.opponents .opponent-number')).toHaveCount(8);
});

test.describe('when the engine cannot start', () => {
  test.use({ serviceWorkers: 'block' });
  test('says so, and works after trying again', async ({ page }) => {
    await page.route('**/engine/*.js', (route) => route.abort());
    await openApp(page);
    await addPlayer(page, 'Anna');
    await startComputerGame(page, 'Pio, level 1');
    await playMoves(page, 'e2e4', tapMove);
    await expect(page.getByRole('alert')).toContainText('The opponent is not answering');
    await page.unroute('**/engine/*.js');
    await button(page, 'Try again').click();
    await expect.poll(() => moveCount(page)).toBe(2);
    await expect(page.getByRole('alert')).toBeHidden();
  });
});
