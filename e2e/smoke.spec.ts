import { expect, test } from '@playwright/test';

const languages = [
  { code: 'el', name: 'Ελληνικά', title: 'Σκάκι' },
  { code: 'it', name: 'Italiano', title: 'Scacchi' },
  { code: 'en', name: 'English', title: 'Chess' },
];

test('switches language, fits the screen in each one, and remembers it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'el');

  for (const { code, name, title } of languages) {
    const button = page.getByRole('button', { name, exact: true });
    await button.click();

    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveTitle(title);
    await expect(page.locator('html')).toHaveAttribute('lang', code);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeInViewport({ ratio: 1 });

    for (const other of await page.getByRole('button').all()) {
      await expect(other).toBeInViewport({ ratio: 1 });
      const size = await other.boundingBox();
      expect(size?.width).toBeGreaterThanOrEqual(48);
      expect(size?.height).toBeGreaterThanOrEqual(48);
    }

    const board = page.getByTestId('board');
    await expect(board).toBeInViewport({ ratio: 1 });
    const box = await board.boundingBox();
    if (!box) throw new Error('The board is not rendered');
    expect(Math.abs(box.width - box.height)).toBeLessThan(1);

    const overflow = await page.evaluate(() => {
      const { scrollWidth, clientWidth, scrollHeight, clientHeight } = document.documentElement;
      return { x: scrollWidth - clientWidth, y: scrollHeight - clientHeight };
    });
    expect(overflow).toEqual({ x: 0, y: 0 });

    await page.reload();
    await expect(page).toHaveTitle(title);
  }

  expect(errors).toEqual([]);
});

test.describe('on a device set to Italian', () => {
  test.use({ locale: 'it-IT' });

  test('starts in Italian', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Scacchi' })).toBeVisible();
  });
});
