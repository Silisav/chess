import { createHash } from 'node:crypto';
import { cp, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import {
  addPlayer,
  button,
  expectBoardInSync,
  expectPhase,
  moveCount,
  openApp,
  openSettings,
  playMoves,
  saveComputerGame,
  solvePuzzle,
  square,
  startComputerGame,
  startGame,
  startPuzzles,
  tapMove,
  whenSaved,
} from './helpers';

const TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
};

/** A copy of the site on its own server, which a test can change or switch off. */
async function serveCopy() {
  const folder = await mkdtemp(join(tmpdir(), 'chess-site-'));
  await cp('dist', folder, { recursive: true });
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const file = pathname === '/' ? '/index.html' : pathname;
    try {
      const body = old.get(file) ?? (await readFile(join(folder, file)));
      response.setHeader('content-type', TYPES[extname(file)] ?? 'text/plain');
      response.setHeader('cache-control', 'no-store');
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((done) => server.listen(0, 'localhost', done));
  let running = true;
  /** Files that are still of the old version in the middle of a release. */
  const old = new Map<string, Buffer>();
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://localhost:${port}`,
    async switchOn() {
      await new Promise<void>((done) => server.listen(port, 'localhost', done));
      running = true;
    },
    async switchOff() {
      if (!running) return;
      running = false;
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
    },
    /**
     * Publishes a new version, marked so that a test can recognise it. When it is not finished,
     * the server still sends the old page.
     */
    async publishUpdate({ finished = true } = {}) {
      if (finished && old.size > 0) return old.clear();
      const page = join(folder, 'index.html');
      const html = await readFile(page, 'utf8');
      if (!finished) old.set('/index.html', Buffer.from(html));
      const script = /assets\/index-[\w-]+\.js/.exec(html)?.[0] ?? '';
      const newScript = script.replace('.js', '2.js');
      await rename(join(folder, script), join(folder, newScript));
      const changedHtml = html
        .replace('<html ', '<html data-version="2" ')
        .replace(script, newScript);
      await writeFile(page, changedHtml);
      const worker = join(folder, 'sw.js');
      const code = await readFile(worker, 'utf8');
      const sha = createHash('sha256').update(changedHtml).digest('base64');
      const changed = code
        .replace(script, newScript)
        .replace(/\{[^{}]*"index\.html"[^{}]*\}/, (entry) =>
          entry
            .replace(/("?revision"?:")\w+/, '$1version2')
            .replace(/("?integrity"?:")[^"]+/, `$1sha256-${sha}`),
        );
      if (changed === code) throw new Error('index.html was not found in sw.js');
      await writeFile(worker, changed);
    },
    remove: () => rm(folder, { recursive: true, force: true }),
  };
}

type Site = Awaited<ReturnType<typeof serveCopy>>;
let site: Site;

test.beforeEach(async () => {
  site = await serveCopy();
});

test.afterEach(async () => {
  await site.switchOff();
  await site.remove();
});

async function expectReadyOffline(page: Page) {
  await openSettings(page, 'Parents');
  await expect(page.getByText('Works without internet')).toBeVisible();
  await page.keyboard.press('Escape');
}

test('opens, plays and saves after a restart with no connection', async ({
  playwright,
  browserName,
  viewport,
}, testInfo) => {
  // A real profile folder, so the browser itself can be closed and opened again.
  const folder = testInfo.outputPath('browser');
  const open = () =>
    playwright[browserName].launchPersistentContext(folder, {
      baseURL: site.url,
      viewport,
      hasTouch: true,
    });

  let context = await open();
  let page = await context.newPage();
  await openApp(page);
  await addPlayer(page, 'Anna');
  await startGame(page);
  await playMoves(page, 'e2e4 e7e5', tapMove);
  await button(page, 'Back').click();
  await expectReadyOffline(page);
  await context.close();
  await site.switchOff();

  context = await open();
  page = await context.newPage();
  const failed: string[] = [];
  page.on('requestfailed', (request) => {
    // The browser looks for a new version by itself, which cannot work offline.
    if (!request.url().endsWith('/sw.js')) failed.push(request.url());
  });
  await page.goto('/');
  await expectReadyOffline(page);
  await button(page, 'Continue Anna – Guest').click();
  await expect(square(page, 'e5')).toHaveAccessibleName('e5, pawn, Black');
  await expectBoardInSync(page);
  await playMoves(page, 'g1f3 b8c6', tapMove);

  // Both sets of pieces must be stored, not only the one in use.
  for (const theme of ['Classic', 'Playful']) {
    await openSettings(page, 'Board');
    await page.getByRole('button', { name: theme }).click();
    await page.keyboard.press('Escape');
    const loaded = await page.locator('cg-board piece').evaluateAll((pieces) =>
      Promise.all(
        pieces.map(async (piece) => {
          const url = /url\("(.+?)"\)/.exec(getComputedStyle(piece).backgroundImage)?.[1];
          const image = new Image();
          image.src = url ?? '';
          await image.decode();
          return image.naturalWidth > 0;
        }),
      ),
    );
    expect(loaded).toHaveLength(32);
    expect(loaded.every(Boolean)).toBe(true);
  }

  await page.reload();
  await expect(square(page, 'c6')).toHaveAccessibleName('c6, knight, Black');
  expect(failed).toEqual([]);
  await context.close();
});

test('plays the computer after losing the connection on the very first visit', async ({ page }) => {
  await openApp(page, { unlocking: 'off' }, site.url);
  await addPlayer(page, 'Anna');
  await expectReadyOffline(page);
  await site.switchOff();
  await startComputerGame(page, 'Drago, level 8', 'Black');
  await expect.poll(() => moveCount(page)).toBe(1);
  await playMoves(page, 'a7a6', tapMove);
  await expect.poll(() => moveCount(page)).toBe(3);
});

test('solves puzzles after losing the connection on the very first visit', async ({ page }) => {
  await openApp(page, {}, site.url);
  await addPlayer(page, 'Anna');
  await expectReadyOffline(page);
  await site.switchOff();
  // No theme has been opened yet, so every pack has to come from the device.
  for (const theme of [
    'Mate in 1',
    'Mate in 2',
    'Back-rank mate',
    'Fork',
    'Hanging piece',
    'Pin',
    'Skewer',
  ]) {
    await startPuzzles(page, theme);
    await page.goBack();
    await page.goBack();
  }
  await startPuzzles(page, 'A bit of everything');
  await solvePuzzle(page, tapMove);
  await button(page, 'Next puzzle').click();
  await expectPhase(page, 'play');
});

test('coaches after losing the connection on the very first visit', async ({ page }) => {
  await openApp(page, {}, site.url);
  await addPlayer(page, 'Anna');
  await expectReadyOffline(page);
  await site.switchOff();
  await saveComputerGame(page, '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Nc3 b6');
  await button(page, 'Continue Anna – Pio').click();
  await button(page, 'Hint').click();
  await expect(page.getByTestId('announcement')).toHaveText('Move: queen, h5');
  await tapMove(page, 'h5', 'f7');
  await button(page, 'Review the game').click();
  await button(page, 'Move 4').click();
  await tapMove(page, 'h5', 'f7');
  await expectPhase(page, 'solved');
  await page.goBack();
  await button(page, 'Back').click();
  await page.getByRole('button', { name: 'Progress' }).click();
  await expect(page.getByRole('heading', { name: 'Progress' })).toBeVisible();
});

test('offers an update between games, never during one', async ({ page }) => {
  await openApp(page, {}, site.url);
  await addPlayer(page, 'Anna');
  await expectReadyOffline(page);
  await startGame(page);
  await playMoves(page, 'e2e4', tapMove);
  await whenSaved(page);

  await site.publishUpdate();
  await page.reload();
  await page.waitForFunction(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return Boolean(registration?.waiting);
  });
  await playMoves(page, 'e7e5', tapMove);
  await expect(page.getByText('Update available')).toBeHidden();
  await expect(page.locator('html')).not.toHaveAttribute('data-version', '2');

  await button(page, 'Back').click();
  await expect(page.getByText('Update available')).toBeVisible();
  await button(page, 'Update').click();
  await expect(page.locator('html')).toHaveAttribute('data-version', '2');
  await expect(page.getByText('Update available')).toBeHidden();
  await button(page, 'Continue Anna – Guest').click();
  await expect(square(page, 'e5')).toHaveAccessibleName('e5, pawn, Black');
});

const version2 = (page: Page) => expect(page.locator('html')).toHaveAttribute('data-version', '2');

/** Looks for a new version, as the browser does when the app is opened again. */
const lookForUpdate = (page: Page) =>
  page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration?.update().catch(() => {});
  });

test('updates every open tab, but not one in a game', async ({ page, context }) => {
  await openApp(page, {}, site.url);
  await addPlayer(page, 'Anna');
  await expectReadyOffline(page);
  const other = await context.newPage();
  await openApp(other, {}, site.url);
  await startGame(other);
  await playMoves(other, 'e2e4', tapMove);

  await site.publishUpdate();
  await lookForUpdate(page);
  await button(page, 'Update').click();
  await version2(page);
  await playMoves(other, 'e7e5', tapMove);
  await expect(other.locator('html')).not.toHaveAttribute('data-version', '2');
  await button(other, 'Back').click();
  await version2(other);
});

test('uses a waiting update the next time it is opened', async ({ page }) => {
  await openApp(page, {}, site.url);
  await addPlayer(page, 'Anna');
  await expectReadyOffline(page);
  await site.publishUpdate();
  await lookForUpdate(page);
  await expect(page.getByText('Update available')).toBeVisible();
  await page.reload();
  await version2(page);
  await expect(page.getByRole('heading', { name: 'Anna' })).toBeVisible();
});

test('never stores files of two versions', async ({ page }) => {
  await openApp(page, {}, site.url);
  await addPlayer(page, 'Anna');
  await expectReadyOffline(page);
  await site.publishUpdate({ finished: false });
  await lookForUpdate(page);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Anna' })).toBeVisible();
  await expect(page.getByText('Update available')).toBeHidden();
  await site.publishUpdate();
  await lookForUpdate(page);
  await button(page, 'Update').click();
  await version2(page);
});

test('repairs itself when files are missing, and keeps the players', async ({ page }) => {
  await openApp(page, {}, site.url);
  await addPlayer(page, 'Anna');
  await expectReadyOffline(page);
  const lose = () =>
    page.evaluate(async () => {
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const request of await cache.keys()) {
          if (request.url.includes('/assets/index-')) await cache.delete(request);
        }
      }
    });
  await lose();
  await site.switchOff();
  await page.reload();
  await expect(page.getByText('Connect to the internet and tap')).toBeVisible();

  await site.switchOn();
  await page.evaluate(() => sessionStorage.clear());
  await button(page, 'Open again').click();
  await expect(page.getByRole('heading', { name: 'Anna' })).toBeVisible();
  await expectReadyOffline(page);
  await site.switchOff();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Anna' })).toBeVisible();
});

test('can be installed', async ({ page, request }) => {
  await openApp(page);
  const link = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await request.get(link ?? '')).json();
  expect(manifest).toMatchObject({ display: 'standalone', start_url: '/', short_name: 'Skaki' });
  for (const { src, sizes } of manifest.icons) {
    const size = await page.evaluate(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return `${image.naturalWidth}x${image.naturalHeight}`;
    }, src);
    expect(size).toBe(sizes);
  }
});

test.describe('on an iPad', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
  });
  test('explains how to install', async ({ page }) => {
    // An iPad says it is a Mac, but reports five touch points. Simulated browsers report one.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
    });
    await openApp(page);
    await expect(page.getByText('Do this first, before adding players.')).toBeVisible();
    await button(page, 'Install on this device').click();
    await expect(page.getByRole('dialog')).toContainText('Add to Home Screen');
  });
});
