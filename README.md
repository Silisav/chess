# Chess

An offline-first chess app for families, built with web technologies and installable as a PWA.
It is made for a young child who is learning, with a calm Classic look for everyone else.

**Live:** <https://skaki.silisav.workers.dev>

**Status:** phase 2. Two people can play a full game on one device, by touch, mouse or keyboard.
The app installs and works offline, and keeps players and their games on the device.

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
The language can be changed at any time. Each player keeps their own.

## Offline use, saving and updates

- The first visit stores the whole app on the device. Settings show when it is ready.
- Every move is saved at once. Nothing leaves the device.
- Saved data belongs to the web address, so the address must not change.
- On iPhone and iPad, the installed app and Safari keep separate data. Install before adding players.
- A new version waits until someone accepts it on a screen outside a game.
- Never change a database version in `src/store/database.ts` that has shipped. Add a new one.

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
| chess.js                                    | 1.4.0                   | BSD-2-Clause      | Rules (shipped)          |
| @lichess-org/chessground                    | 10.5.0                  | GPL-3.0-or-later  | Board (shipped)          |
| dexie                                       | 4.4.7                   | Apache-2.0        | Device storage (shipped) |
| dexie-react-hooks                           | 4.4.0                   | Apache-2.0        | Device storage (shipped) |
| workbox-window                              | 7.4.1                   | MIT               | Offline use (shipped)    |
| vite-plugin-pwa                             | 2.0.0                   | MIT               | Offline use, install     |
| fake-indexeddb                              | 6.2.9                   | Apache-2.0        | Unit tests of storage    |
| typescript                                  | 7.1.2                   | Apache-2.0        | Type checking            |
| vite                                        | 8.4.5                   | MIT               | Build                    |
| @vitejs/plugin-react                        | 6.3.1                   | MIT               | Build                    |
| vitest                                      | 5.1.2                   | MIT               | Unit tests               |
| @playwright/test                            | 1.66.1                  | Apache-2.0        | Browser tests            |
| @biomejs/biome                              | 2.6.11                  | MIT OR Apache-2.0 | Lint and formatting      |
| wrangler                                    | 4.176.2                 | MIT OR Apache-2.0 | Deployment               |
| @types/node, @types/react, @types/react-dom | 24.19.5, 19.3.4, 19.3.0 | MIT               | Type definitions         |

The build writes the full licence text of everything shipped to `/licences.txt`, linked from the
settings screen. The piece sets are listed in
[src/board/pieces/LICENCES.md](src/board/pieces/LICENCES.md).

## Code layout

| Folder          | What it does                                                                     |
| --------------- | -------------------------------------------------------------------------------- |
| `src/game/`     | The rules. Wraps `chess.js`; nothing else imports it                             |
| `src/board/`    | The board and pieces. Wraps Chessground and adds keyboard and screen-reader play |
| `src/i18n/`     | Languages, and moves and positions described in words                            |
| `src/settings/` | Choices remembered on the device                                                 |
| `src/profiles/` | The pictures players choose from                                                 |
| `src/store/`    | Players and games, kept in IndexedDB on the device                               |
| `src/pwa/`      | Offline status, updates and installing                                           |
| `scripts/`      | Draws the app icons: `node scripts/icons.ts`                                     |
| `src/ui/`       | Screens, dialogs and the two themes                                              |

## Licence

GPL-3.0-or-later. See [LICENSE](LICENSE).
