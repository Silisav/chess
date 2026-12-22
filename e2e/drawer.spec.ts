import { expect, type Page, test } from '@playwright/test';
import {
  addPlayer,
  button,
  openApp,
  openGame,
  playMoves,
  settingsButton,
  tapMove,
} from './helpers';

// Only phones have drawers. On larger screens a window opens in the middle.
test.skip(({ viewport }) => (viewport?.width ?? 0) > 480);

const drawer = (page: Page) => page.getByRole('dialog');

/** As wide as the screen, down to its edge, with nothing cut off at the side. */
async function expectDrawer(page: Page) {
  // It slides in first.
  await expect
    .poll(() =>
      drawer(page).evaluate((element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return {
          left,
          right: innerWidth - right,
          bottom: Math.round(innerHeight - bottom),
          startsOnScreen: top > 0,
          sticksOut: element.scrollWidth > element.clientWidth,
        };
      }),
    )
    .toEqual({ left: 0, right: 0, bottom: 0, startsOnScreen: true, sticksOut: false });
}

for (const [width, height] of [
  [320, 568],
  [360, 640],
] as const) {
  test(`always shows the main button, ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openApp(page);
    await page.getByRole('button', { name: 'Add player' }).click();
    await expectDrawer(page);
    await expect(button(page, 'Done')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    for (const name of ['Alexandra', 'Leonardo', 'Nonna Maria', 'Anna']) {
      await addPlayer(page, name);
      await button(page, 'Switch player').click();
    }
    await button(page, 'Anna').click();
    for (const choice of [0, 1]) {
      await page.locator('.home-choices button').nth(choice).click();
      await expectDrawer(page);
      await expect(drawer(page).locator('.button-primary')).toBeInViewport({ ratio: 1 });
      await button(page, 'Close').click();
    }
    await settingsButton(page).click();
    await expectDrawer(page);
  });
}

test('stays above the keyboard', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Add player' }).click();
  await expectDrawer(page);
  // What an iPhone reports: it also moves the page up, and makes `innerHeight` smaller.
  await page.evaluate(() => {
    const report = (target: object, name: string, value: number) =>
      Object.defineProperty(target, name, { configurable: true, value });
    if (!visualViewport) throw new Error('no visual viewport');
    report(visualViewport, 'height', 330);
    report(visualViewport, 'offsetTop', 170);
    report(window, 'innerHeight', 500);
    visualViewport.dispatchEvent(new Event('resize'));
  });
  await expect
    .poll(async () => {
      const box = await drawer(page).boundingBox();
      return box && { bottom: Math.round(box.y + box.height), belowTop: box.y >= 170 };
    })
    .toEqual({ bottom: 500, belowTop: true });
  await expect(button(page, 'Done')).toBeVisible();
});

test('is pulled away by its title', async ({ page }) => {
  await openGame(page);
  const pull = async (distance: number) => {
    await button(page, 'New game').click();
    await expectDrawer(page);
    const box = await page.locator('.dialog-title h2').boundingBox();
    if (!box) throw new Error('no title');
    const [x, y] = [box.x + 20, box.y + 10];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + distance, { steps: 5 });
    // Slowly, so that it is not a flick.
    await page.waitForTimeout(200);
    await page.mouse.up();
  };
  await pull(40);
  await expectDrawer(page);
  await button(page, 'Close').click();
  await pull(120);
  await expect(drawer(page)).toBeHidden();
});

test('leaves the board in view while choosing a piece', async ({ page }) => {
  await openGame(page);
  await playMoves(page, 'a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6', tapMove);
  await tapMove(page, 'b7', 'a8');
  await expectDrawer(page);
  const covered = await page.evaluate(() => {
    const board = document.querySelector('.board')?.getBoundingClientRect();
    const top = document.querySelector('dialog')?.getBoundingClientRect().top;
    return board && top ? Math.max(0, board.bottom - top) / board.height : 1;
  });
  expect(covered).toBeLessThan(0.1);
  await button(page, 'queen').click();
  await expect(drawer(page)).toBeHidden();
});
