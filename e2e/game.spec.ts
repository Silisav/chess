import { expect, test } from '@playwright/test';
import {
  button,
  clickMove,
  dragMove,
  expectBoardInSync,
  type Mover,
  nextFrame,
  openGame,
  openSettings,
  playMoves,
  square,
  tapMove,
} from './helpers';

// Has castling, en passant, captures, a promotion and checkmate.
const FULL_GAME =
  'e2e4 a7a6 e4e5 d7d5 e5d6 g8f6 g1f3 b8c6 f1c4 c8g4 e1g1 g4f3 d6c7 f3g2 c7d8=queen a8d8 d1f3 f6d7 c4f7';

const FOOLS_MATE = 'f2f3 e7e5 g2g4 d8h4';

const ways: [name: string, mover: Mover][] = [
  ['tapping', tapMove],
  ['clicking', clickMove],
  ['dragging with the mouse', dragMove],
];

for (const [name, mover] of ways) {
  test(`plays a complete game by ${name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    await openGame(page);
    await playMoves(page, FULL_GAME, mover);

    const result = page.getByRole('dialog', { name: 'Anna wins!' });
    await expect(result).toContainText('Checkmate. White wins!');
    await result.getByRole('button', { name: 'Close' }).click();
    await expectBoardInSync(page);
    await expect(page.getByRole('region', { name: 'Moves' }).getByRole('listitem')).toHaveCount(10);
    expect(errors).toEqual([]);
  });
}

test('drags with a finger', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can simulate a finger moving');
  await openGame(page);
  const client = await page.context().newCDPSession(page);
  const drag: Mover = async (_, from, to) => {
    const [a, b] = await Promise.all([from, to].map((name) => square(page, name).boundingBox()));
    if (!a || !b) throw new Error('Not on screen');
    const at = (part: number) => ({
      x: a.x + a.width / 2 + (b.x - a.x) * part,
      y: a.y + a.height / 2 + (b.y - a.y) * part,
    });
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(0)] });
    for (const part of [0.3, 0.7, 1]) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(part)] });
    }
    await nextFrame(page);
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await playMoves(page, 'e2e4 e7e5 g1f3', drag);
  await expectBoardInSync(page);
});

test('refuses illegal moves and shows where a piece can go', async ({ page }) => {
  await openGame(page);
  await tapMove(page, 'e2', 'e5');
  await dragMove(page, 'e7', 'e5');
  await expect(page.getByTestId('announcement')).toBeEmpty();
  await expectBoardInSync(page);

  const box = await square(page, 'g1').boundingBox();
  if (!box) throw new Error('g1 is not on screen');
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('cg-board square.move-dest')).toHaveCount(2);
  await expect(square(page, 'f3')).toHaveAccessibleName('f3, empty, can move here');
});

test('plays a complete game from the keyboard', async ({ page }) => {
  await openGame(page);
  let at = 'e2';
  await square(page, at).focus();

  const goTo = async (target: string) => {
    const across = target.charCodeAt(0) - at.charCodeAt(0);
    const up = Number(target[1]) - Number(at[1]);
    for (let i = 0; i < Math.abs(across); i++) {
      await page.keyboard.press(across > 0 ? 'ArrowRight' : 'ArrowLeft');
    }
    for (let i = 0; i < Math.abs(up); i++) {
      await page.keyboard.press(up > 0 ? 'ArrowUp' : 'ArrowDown');
    }
    at = target;
    await expect(square(page, at)).toBeFocused();
    await page.keyboard.press('Enter');
  };

  await playMoves(page, FOOLS_MATE, async (_, from, to) => {
    await goTo(from);
    await expect(square(page, from)).toHaveAttribute('aria-pressed', 'true');
    await goTo(to);
  });
  await expect(page.getByRole('dialog', { name: 'Guest wins!' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(square(page, 'h4')).toBeFocused();
});

test('puts the pawn back when a promotion is cancelled, then allows another piece', async ({
  page,
}) => {
  await openGame(page);
  await playMoves(page, 'h2h4 g7g5 h4g5 a7a6 g5g6 a6a5 g6h7 a5a4', clickMove);
  await clickMove(page, 'h7', 'g8');
  await page.getByRole('dialog', { name: 'Choose a piece' }).press('Escape');
  await expect(square(page, 'h7')).toHaveAccessibleName('h7, pawn, White');
  await expectBoardInSync(page);

  await playMoves(page, 'h7g8=knight', clickMove);
  await expect(square(page, 'g8')).toHaveAccessibleName('g8, knight, White');
  await expectBoardInSync(page);
});

test('takes moves back, and swaps colours in the next game', async ({ page }) => {
  await openGame(page);
  const undo = button(page, 'Undo');
  await expect(undo).toBeDisabled();
  await playMoves(page, 'e2e4 d7d5 e4d5', tapMove);
  await undo.click();
  await expect(square(page, 'd5')).toHaveAccessibleName('d5, pawn, Black');
  await expectBoardInSync(page);

  // Three taps too many cost nothing.
  const redo = button(page, 'Redo');
  await undo.click();
  await undo.click();
  await expect(undo).toBeDisabled();
  for (let move = 0; move < 3; move++) await redo.click();
  await expect(redo).toBeDisabled();
  await expect(square(page, 'd5')).toHaveAccessibleName('d5, pawn, White');
  await undo.click();
  await expectBoardInSync(page);

  await button(page, 'New game').click();
  await button(page, 'Continue').click();
  await expect(square(page, 'e4')).toHaveAccessibleName('e4, pawn, White');
  await button(page, 'New game').click();
  await page.getByRole('dialog').getByRole('button', { name: 'New game' }).click();
  await button(page, 'Start!').click();
  await expectBoardInSync(page);
  await expect(square(page, 'e2')).toHaveAccessibleName('e2, pawn, White');
  await expect(undo).toBeDisabled();
  await expect(page.getByTestId('player-black')).toContainText('Anna');

  await button(page, 'Back').click();
  await expect(button(page, 'Continue Anna – Guest')).toBeVisible();
});

test('turns the board to whoever moves next', async ({ page }) => {
  await openGame(page, { boardView: 'turning' });
  const board = page.getByTestId('board');
  await playMoves(page, 'e2e4', tapMove);
  await expect(board).toHaveAttribute('data-orientation', 'black');
  await expectBoardInSync(page);
  await playMoves(page, 'e7e5', dragMove);
  await expect(board).toHaveAttribute('data-orientation', 'white');
  await expectBoardInSync(page);
});

test('keeps keyboard focus on the same square when the board turns', async ({ page }) => {
  await openGame(page, { boardView: 'turning' });
  await square(page, 'e2').focus();
  for (const key of ['Enter', 'ArrowUp', 'ArrowUp', 'Enter']) await page.keyboard.press(key);
  await expect(page.getByTestId('board')).toHaveAttribute('data-orientation', 'black');
  await expect(square(page, 'e4')).toBeFocused();
  // Black sees the board from the other side, so up now goes towards rank 1.
  await page.keyboard.press('ArrowUp');
  await expect(square(page, 'e3')).toBeFocused();
});

test('turns the top player upside down for playing face to face', async ({ page }) => {
  await openGame(page);
  await openSettings(page, 'Board');
  await page.getByRole('button', { name: 'Face to face' }).click();
  await page.getByRole('button', { name: 'Close' }).click();

  await playMoves(page, 'e2e4 e7e5', tapMove);
  await expect(page.getByTestId('board')).toHaveAttribute('data-orientation', 'white');
  const turned = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((piece) => getComputedStyle(piece, '::before').transform);
  expect(await turned('piece.black')).toBe('matrix(-1, 0, 0, -1, 0, 0)');
  expect(await turned('piece.white')).toBe('none');
  await expect(page.getByTestId('player-black')).toHaveCSS('rotate', '180deg');
  await expectBoardInSync(page);
});
