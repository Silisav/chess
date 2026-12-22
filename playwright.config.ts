import { defineConfig } from '@playwright/test';

const PORT = 4173;

// The four viewports every screen must work at.
const viewports = [
  { name: 'phone', width: 360, height: 640, hasTouch: true },
  { name: 'tablet-portrait', width: 768, height: 1024, hasTouch: true },
  { name: 'tablet-landscape', width: 1024, height: 768, hasTouch: true },
  { name: 'desktop', width: 1440, height: 900, hasTouch: false },
];

// WebKit is the closest stand-in for Safari on the family's main device, an iPad.
const browsers = ['chromium', 'webkit'] as const;

// Runs against the production build in dist/, so run `npm run build` first.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  projects: browsers.flatMap((browserName) =>
    viewports.map(({ name, width, height, hasTouch }) => ({
      name: `${browserName}-${name}`,
      use: { browserName, viewport: { width, height }, hasTouch },
    })),
  ),
  webServer: {
    command: `npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
});
