import { expect, type Page } from '@playwright/test';

/** Opens the app with choices already saved on the device. English keeps the tests readable. */
export async function openGame(page: Page, settings: Record<string, string> = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(
    (saved) => {
      for (const [name, value] of Object.entries(saved)) {
        const key = `chess.${name}`;
        if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
      }
    },
    { locale: 'en', ...settings },
  );
  await page.goto('/');
  await expectBoardInSync(page);
}

export const square = (page: Page, name: string) => page.locator(`[data-square="${name}"]`);

async function center(page: Page, name: string) {
  const box = await square(page, name).boundingBox();
  if (!box) throw new Error(`${name} is not on screen`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** The board notices a drag on the next frame, so a drag must last at least that long. */
export const nextFrame = (page: Page) =>
  page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );

export type Mover = (page: Page, from: string, to: string) => Promise<void>;

export const tapMove: Mover = async (page, from, to) => {
  for (const name of [from, to]) {
    const { x, y } = await center(page, name);
    await page.touchscreen.tap(x, y);
  }
};

export const clickMove: Mover = async (page, from, to) => {
  for (const name of [from, to]) {
    const { x, y } = await center(page, name);
    await page.mouse.click(x, y);
  }
};

export const dragMove: Mover = async (page, from, to) => {
  const start = await center(page, from);
  const end = await center(page, to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move((start.x + end.x) / 2, (start.y + end.y) / 2, { steps: 3 });
  await page.mouse.move(end.x, end.y, { steps: 3 });
  await nextFrame(page);
  await page.mouse.up();
};

/** Plays moves such as `e2e4` or `c7d8=queen`, checking after each that it was accepted. */
export async function playMoves(page: Page, moves: string, move: Mover) {
  for (const text of moves.split(' ')) {
    const [squares = '', promotion] = text.split('=');
    const [from, to] = [squares.slice(0, 2), squares.slice(2, 4)];
    await move(page, from, to);
    if (promotion) await page.getByRole('button', { name: promotion, exact: true }).click();
    await expect(page.getByTestId('announcement'), text).toContainText(
      `${from} – ${to}`.replace('e1 – g1', 'castles short'),
    );
  }
}

/**
 * The picture of the board and the labels for screen readers come from different places,
 * so check that they agree about every piece.
 */
export async function expectBoardInSync(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const labels = new Map<string, string>();
        const buttons = [...document.querySelectorAll<HTMLElement>('[data-square]')];
        for (const button of buttons) {
          const [name = '', piece, color] = (button.ariaLabel ?? '').split(', ');
          if (color) labels.set(name, `${color.toLowerCase()} ${piece}`);
        }
        const drawn = new Map<string, string>();
        for (const piece of document.querySelectorAll('cg-board piece')) {
          const box = piece.getBoundingClientRect();
          const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
          const under = buttons.find((button) => {
            const b = button.getBoundingClientRect();
            return x > b.left && x < b.right && y > b.top && y < b.bottom;
          });
          drawn.set(under?.dataset.square ?? 'off the board', piece.className.trim());
        }
        const sorted = (map: Map<string, string>) => JSON.stringify([...map].sort());
        return drawn.size > 0 && sorted(drawn) === sorted(labels)
          ? 'in sync'
          : { drawn: sorted(drawn), labels: sorted(labels) };
      }),
    )
    .toBe('in sync');
}
