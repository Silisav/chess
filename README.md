# Chess

An offline-first chess app for families, built with web technologies and installable as a PWA.
It is made for a young child who is learning, with a calm Classic look for everyone else.

**Live:** <https://skaki.silisav.workers.dev>

**Status:** all planned phases are done. Play against eight computer opponents or two people on one device, and solve
2,800 puzzles that adapt to each player, by touch, mouse or keyboard. Hints, warnings and a review
after each game help a learner, with stars and a progress page. The app installs and works offline,
and keeps players, games and results on the device. A family can also share them between its devices,
and play each other from different devices or different homes. Sounds and small celebrations can be
switched off for each player.

## Run it

Needs Node 24 or later.

| Command                                  | What it does                                                     |
| ---------------------------------------- | ---------------------------------------------------------------- |
| `npm ci`                                 | Install the exact locked dependencies                            |
| `npm run dev`                            | Development server                                               |
| `npm run preview`                        | The build in `dist/` with its server, on port 4173               |
| `npm run check`                          | Lint, type check, unit tests and production build                |
| `npx playwright install chromium webkit` | Download the test browsers (once)                                |
| `npm run test:e2e`                       | Browser tests at four screen sizes, against the build in `dist/` |
| `npm run ladder`                         | Play the computer levels against each other, about a minute      |
| `npm run puzzles`                        | Make the puzzle packs again from the Lichess database            |
| `npm run format`                         | Fix formatting and import order                                  |

## Languages

Greek (`src/i18n/el.json`) and Italian (`src/i18n/it.json`) are the two main languages.
English (`src/i18n/en.json`) is a third option.
Text shown to users belongs in these files, never in components.
A key missing from any file fails the checks.

A new visitor gets Greek or Italian to match the device, and Greek otherwise.
The language can be changed at any time, and applies to the whole device.

## Offline use, saving and updates

- The first visit stores the whole app on the device. The settings show when it is ready, under Parents.
- Every move is saved on the device at once. Nothing leaves it unless a parent sets up a family.
- Saved data belongs to the web address, so the address must not change.
- On iPhone and iPad, the installed app and Safari keep separate data. Install before adding players.
- A new version never interrupts a game. It takes over when the app is opened, left, or when someone
  accepts it, and every open tab follows once it is not in a game.
- The offline copy (`src/pwa/worker/`) only accepts files that belong to its own version. If files
  are missing anyway, the next version, or a small script in the page itself (`src/pwa/repair.js`),
  stores everything again. Players and games are kept elsewhere and are not touched.
- What is changed shows at once. When saving takes long, usually because another open copy of the app
  is holding it up, the app says so.
- Never change a database version in `src/store/database.ts` that has shipped. Add a new one.

## Families and syncing

A parent creates a family in the settings, under Parents (also reached from "Who is playing?"), and
types its 12-digit code on each other device. There are no accounts, email addresses or passwords.
Without a family, no request is sent.

- **What is stored:** names, animals, choices, games and puzzle results, on Cloudflare. A parent can
  delete it all from the settings. Each device keeps its own copy, and so does another family of
  the games they played together.
- **Offline first:** everything is written to the device, which also notes what still has to be sent
  (`src/store/unsent.ts`). Sending happens after a change, when the connection returns, when the app
  is opened or left, and every minute.
- **Conflicts** are decided by the server (`worker/resolve.ts`). Each choice of a player keeps its
  latest value. A finished game is never replaced by an older unfinished copy. A deleted player stays
  deleted.
- **Access:** each family has a Durable Object with its own database, so no query can reach another
  family. Every device has its own random key, of which the server keeps only a fingerprint. Making a
  new code signs out all other devices. Trying many codes is slowed down, but only roughly. What
  protects a family is that there are a trillion possible codes.
- **Losing every device** means the code is the only way back in. There is no other recovery.

`npm run dev` needs `npm run preview` running next to it for families to work.

## Playing from different devices

"Play the family" invites another player of the same family, or of a family this one is connected to.
The invitation shows on their first screen. A game can be played at once or over many days, and two
people have one open game at a time.

- **The server decides** (`worker/rules.ts`). It checks every move with the same rules as the app, and
  refuses one that is illegal, out of turn or for a position that has passed. A move sent twice counts
  once. There is no undo, so the app always asks before it sends a move.
- **Each game** has its own Durable Object (`worker/remoteGame.ts`), which gives every new position to
  the families of both players. They receive it like any other change, so a device that was away
  always ends up with the right position.
- **Live:** a device that is open keeps a connection (`src/remote/live.ts`) that only says that there is
  something new. The device then asks for it. A broken connection is noticed and made again.
- **Offline**, the last known position can be looked at, but not played.
- **Ending:** checkmate, a draw by the rules, resigning, or a draw both agree to.
- **Reactions** are six fixed pictures. There is no text, and no way to meet strangers.
- **Connecting two families:** a parent makes an invitation code, which works once and for 7 days, and
  a parent of the other family types it. Each family then sees only the names and animals of the
  other. Either one can end it at any time, which also ends their open games.

## Computer opponents

Stockfish runs in a background worker, so the board never waits for it. Its own weakest setting is
too strong for a beginner. So the app asks it to score every legal move and then picks one itself:
sometimes any move at random, otherwise one that looks good to a player who misjudges positions.
The eight levels in `src/engine/levels.ts` differ in how often and how badly that goes wrong.

After changing a level, run `npm run ladder`. It fails if a level does not win most of its games
against the one below. `npm run ladder -- 100` plays more games per pair and is more precise.
`npm run ladder -- 40 elo` compares the top levels with Stockfish's own rated settings.
These are games between computers, so they do not say how strong a level feels to a person.

To update the engine, copy the "lite single" files from the `stockfish` npm package into
`public/engine/`, then update the names in `src/engine/index.ts` and `scripts/stockfish.ts`, and
the version and checksums in `public/engine/NOTICE.txt`. It is not an npm dependency, because the
package is over 200 MB.

## Puzzles

`npm run puzzles` reads part of the [Lichess puzzle database](https://database.lichess.org/#puzzles)
(CC0, about 150 MB downloaded, none of it kept) and writes seven packs of 400 to `src/puzzles/packs/`.
It keeps well-liked puzzles of one or two moves with a single clear idea, spread evenly over ratings
from 400 to 1600. The packs are in the repository, so this is only needed to change the selection.

- Everyone starts at a rating of 600. It rises when a puzzle is solved without a wrong move, and falls
  otherwise. Only the attempts are stored, and the rating is worked out from them.
- The next puzzle is slightly easier than the player's rating. None repeats until all the others in
  that theme have been tried.
- After a wrong move, Stockfish shows a reply, and then the player can try again.

## Coaching

Each player can switch every aid on or off in the settings, under Help. The last one is under
Parents, behind a multiplication. Deleting a player is under Player and asks one too.

| Aid                  | At first | What it does                                                             |
| -------------------- | -------- | ------------------------------------------------------------------------ |
| Hints                | On       | The first tap shows which piece to move, the second one where            |
| Warning              | On       | Asks before a move that loses a piece or allows mate in one              |
| Pieces under attack  | Off      | Marks the player's pieces that could be taken                            |
| Review               | On       | Finds up to three big mistakes in a finished game, to solve like puzzles |
| Opponents one by one | On       | Beating an opponent opens the next one                                   |

- The first three only work against the computer. Two people at one board can help each other.
- A warning needs two opinions. Counting pieces finds the threat to show, and then Stockfish has to
  agree that the move is a mistake. So a good sacrifice is not questioned.
- The review looks for the moves that cost the most chances of winning, only on the player's own
  side. It takes a second or two and is not stored.
- The progress page suggests a theme to practise: the weakest one, or a new one until that is clear.
- A win against the computer gives three stars and a puzzle one. Stars, days in a row, open opponents
  and the progress page are all worked out from the stored games and attempts.

## Sounds and celebrations

- Every sound is made in code (`src/sound/`), so there are no recordings to download or license. Each
  player can switch them off in the settings, under Board. On an iPhone the silent switch should mute
  them too.
- A sound is only played for a move that is made, not when one is taken back or a game is opened.
- The Playful look adds notes for a win and a solved puzzle, confetti and small bounces. The Classic
  look only has quiet sounds for moves, captures, checks and the end of a game.
- Nothing moves for someone who has asked their device for less motion.

## Accessibility

Everything works with a keyboard. On the board, the arrows move between the squares, and Enter picks
up and puts down a piece. Moves, checks and results are read out. A new screen starts at its title,
and when a button goes away the focus moves on to what comes next.

`e2e/accessibility.spec.ts` checks every screen in both looks with axe-core (WCAG 2.2 AA), and plays a
game with only a keyboard. That does not replace trying it with a real screen reader.

## When something goes wrong

An error anywhere shows a page with a button to open the app again, instead of an empty screen
(`src/ui/Problem.tsx`). The same page appears when the device cannot open what is saved. When it cannot
save a new player or game, such as when it is full, the window says so and stays open.

## Deployment

The app is static files on Cloudflare Workers static assets, with a small server in `worker/` for
`/api`, both configured in `wrangler.jsonc`. Families, their codes and remote games are Durable Objects declared
there and in `e2e/wrangler.jsonc`. Removing or renaming one deletes its data. It fits in the free plan, which refuses requests over its
daily limits rather than charging for them.
Cloudflare builds and deploys each push to `main` with:

- Build command: `npm run check`
- Deploy command: `npx wrangler deploy`

`/api/stats` shows the owner how many families and games between devices there are
(`worker/totals.ts`). It counts without names. The page only exists once the Worker has a secret
called `STATS_KEY`, which is its password. Any user name will do.

A failed check stops the deploy. Browser tests run separately in GitHub Actions.

## Dependencies and licences

Versions as of December 2026. `package-lock.json` has the exact ones.

| Package                                     | Version                 | Licence           | Used for                 |
| ------------------------------------------- | ----------------------- | ----------------- | ------------------------ |
| react, react-dom                            | 19.3.1                  | MIT               | User interface (shipped) |
| chess.js                                    | 1.4.0                   | BSD-2-Clause      | Rules (shipped)          |
| @lichess-org/chessground                    | 10.5.0                  | GPL-3.0-or-later  | Board (shipped)          |
| Stockfish.js, in `public/engine/`           | 19.0.2                  | GPL-3.0           | Opponents (shipped)      |
| dexie                                       | 4.4.7                   | Apache-2.0        | Device storage (shipped) |
| dexie-react-hooks                           | 4.4.0                   | Apache-2.0        | Device storage (shipped) |
| workbox-precaching, workbox-routing         | 7.4.1                   | MIT               | Offline use (shipped)    |
| vite-plugin-pwa                             | 2.0.0                   | MIT               | Offline use, install     |
| fake-indexeddb                              | 6.2.9                   | Apache-2.0        | Unit tests of storage    |
| typescript                                  | 7.1.2                   | Apache-2.0        | Type checking            |
| vite                                        | 8.4.5                   | MIT               | Build                    |
| @vitejs/plugin-react                        | 6.3.1                   | MIT               | Build                    |
| vitest                                      | 5.1.2                   | MIT               | Unit tests               |
| @playwright/test                            | 1.66.1                  | Apache-2.0        | Browser tests            |
| @axe-core/playwright                        | 4.14.1                  | MPL-2.0           | Accessibility tests      |
| @biomejs/biome                              | 2.6.11                  | MIT OR Apache-2.0 | Lint and formatting      |
| wrangler                                    | 4.176.2                 | MIT OR Apache-2.0 | Deployment               |
| @types/node, @types/react, @types/react-dom | 24.19.5, 19.3.4, 19.3.0 | MIT               | Type definitions         |

The app downloads about 2.7 MB in total, of which the engine is 1.9 MB and the puzzles 0.3 MB.
The puzzles come from the Lichess puzzle database, which is in the public domain (CC0).

The build writes the full licence text of everything shipped to `/licences.txt`, linked from the
settings screen, which also links to the engine's licence and source. The opponents are original
drawings made for this app. The piece sets are listed in
[src/board/pieces/LICENCES.md](src/board/pieces/LICENCES.md).

## Code layout

| Folder           | What it does                                                                       |
| ---------------- | ---------------------------------------------------------------------------------- |
| `src/game/`      | The rules. Wraps `chess.js`; nothing else imports it                               |
| `src/board/`     | The board and pieces. Wraps Chessground and adds keyboard and screen-reader play   |
| `src/engine/`    | Runs Stockfish and chooses a move for each level                                   |
| `src/opponents/` | The eight opponents: names and drawings                                            |
| `public/engine/` | The Stockfish files, unchanged                                                     |
| `src/coach/`     | Reviews games and judges mistakes with the engine                                  |
| `src/progress/`  | Stars, days in a row, open opponents and strong or weak themes                     |
| `src/puzzles/`   | The puzzle packs, solving, ratings and choosing the next puzzle                    |
| `src/i18n/`      | Languages, and moves and positions described in words                              |
| `src/settings/`  | Choices remembered on the device                                                   |
| `src/sound/`     | Makes the sounds, and decides which moves are heard                                |
| `src/profiles/`  | The pictures players choose from                                                   |
| `src/store/`     | Players, games and puzzle results, kept in IndexedDB                               |
| `src/pwa/`       | Offline status, updates and installing                                             |
| `src/remote/`    | Families, syncing and remote games. Nothing else talks to the server               |
| `worker/`        | The server: families, access, conflicts and remote games                           |
| `scripts/`       | Draws the app icons (`node scripts/icons.ts`), measures levels, makes puzzle packs |
| `src/ui/`        | Screens, dialogs and the two themes                                                |

## Licence

GPL-3.0-or-later. See [LICENSE](LICENSE).
