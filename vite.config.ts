import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import el from './src/i18n/el.json';
import en from './src/i18n/en.json';
import it from './src/i18n/it.json';

/** Puts the repair of an incomplete copy into the page, before everything it may have to repair. */
const repair = () => ({
  name: 'repair',
  transformIndexHtml() {
    const messages = Object.fromEntries(
      Object.entries({ el, it, en }).map(([locale, texts]) => [
        locale,
        [texts['error.title'], texts['error.incomplete'], texts['error.again']],
      ]),
    );
    const code = readFileSync('src/pwa/repair.js', 'utf8');
    const children = code.replace('= MESSAGES;', () => `= ${JSON.stringify(messages)};`);
    return [{ tag: 'script', children, injectTo: 'head-prepend' as const }];
  },
});

/** Adds what the service worker is made of, which the list of the app itself leaves out. */
const workerLicences = () => ({
  name: 'worker-licences',
  writeBundle() {
    const { version } = JSON.parse(readFileSync('node_modules/workbox-core/package.json', 'utf8'));
    const text = readFileSync('node_modules/workbox-core/LICENSE', 'utf8');
    appendFileSync('dist/licences.txt', `\n## workbox - ${version} (MIT)\n\n${text}`);
  },
});

/** What a stored file has to contain. The browser refuses any other content. */
const fingerprint = (url: string) =>
  `sha256-${createHash('sha256')
    .update(readFileSync(`dist/${url}`))
    .digest('base64')}`;

export default defineConfig({
  plugins: [
    react(),
    repair(),
    workerLicences(),
    VitePWA({
      // The app registers it, and decides when a new version may take over.
      injectRegister: null,
      // They are among the files below.
      includeManifestIcons: false,
      strategies: 'injectManifest',
      srcDir: 'src/pwa/worker',
      filename: 'sw.ts',
      injectManifest: {
        // Everything the app needs is stored on the first visit. Nothing is fetched later.
        globPatterns: ['**/*.{html,js,css,svg,png,txt,wasm,woff2}'],
        manifestTransforms: [
          (entries) => ({
            manifest: entries
              // They are stored one by one. The page comes last, so that a download that was
              // interrupted never looks like a copy with missing files.
              .sort((a, b) => Number(a.url === 'index.html') - Number(b.url === 'index.html'))
              // Not the engine: Safari then starts it seconds later. Its version is in its name.
              .map((entry) =>
                entry.url.startsWith('engine/')
                  ? entry
                  : { ...entry, integrity: fingerprint(entry.url) },
              ),
          }),
        ],
      },
      manifest: {
        id: '/',
        name: 'Skaki · Σκάκι · Scacchi',
        short_name: 'Skaki',
        lang: 'el',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#fff6e5',
        theme_color: '#fff6e5',
        categories: ['games', 'education', 'kids'],
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  // While developing, `npm run preview` answers for the server.
  server: { proxy: { '/api': { target: 'http://localhost:4173', ws: true } } },
  build: {
    // The licences of everything shipped, linked from the settings screen.
    license: { fileName: 'licences.txt' },
  },
  test: {
    include: ['{src,worker}/**/*.test.ts'],
  },
});
