import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // A new version waits until someone accepts it, so it can never interrupt a game.
      registerType: 'prompt',
      injectRegister: null,
      workbox: {
        // Everything the app needs is stored on the first visit. Nothing is fetched later.
        globPatterns: ['**/*.{html,js,css,svg,png,txt,wasm,woff2}'],
        // Without this, the first visit would only be ready offline after a reload.
        clientsClaim: true,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/\.txt$/, /^\/api\//],
        cleanupOutdatedCaches: true,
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
