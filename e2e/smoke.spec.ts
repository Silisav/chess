import { expect, test } from '@playwright/test';

test('shows the Greek placeholder page without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/');

  await expect(page).toHaveTitle('Σκάκι');
  await expect(page.locator('html')).toHaveAttribute('lang', 'el');
  await expect(page.getByRole('heading', { level: 1, name: 'Σκάκι' })).toBeInViewport({ ratio: 1 });
  expect(errors).toEqual([]);
});

test('fits the viewport with a square board', async ({ page }) => {
  await page.goto('/');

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
});
