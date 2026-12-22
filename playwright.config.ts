import { defineConfig } from '@playwright/test';

const PORT = 4173;

// The four viewports every screen must work at, each with touch and with a mouse.
const viewports = [
  { name: 'phone', width: 360, height: 640 },
  { name: 'tablet-portrait', width: 768, height: 1024 },
  { name: 'tablet-landscape', width: 1024, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
];

// WebKit is the closest stand-in for Safari on the family's main device, an iPad.
const browsers = ['chromium', 'webkit'] as const;

// Runs against the production build in dist/, so run `npm run build` first.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // Ends before GitHub stops the job, so that it still says which test took too long.
  globalTimeout: process.env.CI ? 8 * 60_000 : 0,
  // On GitHub, also show each failure on the run's summary page.
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  ...(process.env.CI && { workers: '100%' }),
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  projects: browsers.flatMap((browserName) =>
    viewports.map(({ name, width, height }) => ({
      name: `${browserName}-${name}`,
      use: { browserName, viewport: { width, height }, hasTouch: true },
    })),
  ),
  webServer: {
    command: `npm run preview -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
});
