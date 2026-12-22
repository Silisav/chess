# Chess

An offline-first chess app for families, built with web technologies and installable as a PWA.
It is made for a young child who is learning, with a calm Classic look for everyone else.

**Live:** <https://skaki.silisav.workers.dev>

**Status:** phase 0 (project setup). The site is a placeholder page.

## Run it

Needs Node 24 or later.

| Command                                  | What it does                                                     |
| ---------------------------------------- | ---------------------------------------------------------------- |
| `npm ci`                                 | Install the exact locked dependencies                            |
| `npm run dev`                            | Development server                                               |
| `npm run check`                          | Lint, type check, unit tests and production build                |
| `npx playwright install chromium webkit` | Download the test browsers (once)                                |
| `npm run test:e2e`                       | Browser tests at four screen sizes, against the build in `dist/` |
| `npm run format`                         | Fix formatting and import order                                  |

## Languages

Greek (`src/i18n/el.json`) and Italian (`src/i18n/it.json`) are the two main languages.
English (`src/i18n/en.json`) is a third option.
Text shown to users belongs in these files, never in components.
A key missing from any file fails the checks.

A new visitor gets Greek or Italian to match the device, and Greek otherwise.
The language buttons switch at any time, and the choice is remembered on the device.

## Deployment

The app is a static site on Cloudflare Workers static assets, configured in `wrangler.jsonc`.
Cloudflare builds and deploys each push to `main` with:

- Build command: `npm run check`
- Deploy command: `npx wrangler deploy`

A failed check stops the deploy. Browser tests run separately in GitHub Actions.

## Dependencies and licences

Versions as of December 2026. `package-lock.json` has the exact ones.

| Package                                     | Version                 | Licence           | Used for                 |
| ------------------------------------------- | ----------------------- | ----------------- | ------------------------ |
| react, react-dom                            | 19.3.1                  | MIT               | User interface (shipped) |
| typescript                                  | 7.1.2                   | Apache-2.0        | Type checking            |
| vite                                        | 8.4.5                   | MIT               | Build                    |
| @vitejs/plugin-react                        | 6.3.1                   | MIT               | Build                    |
| vitest                                      | 5.1.2                   | MIT               | Unit tests               |
| @playwright/test                            | 1.66.1                  | Apache-2.0        | Browser tests            |
| @biomejs/biome                              | 2.6.11                  | MIT OR Apache-2.0 | Lint and formatting      |
| wrangler                                    | 4.176.2                 | MIT OR Apache-2.0 | Deployment               |
| @types/node, @types/react, @types/react-dom | 24.19.5, 19.3.4, 19.3.0 | MIT               | Type definitions         |

## Licence

GPL-3.0-or-later. See [LICENSE](LICENSE).
