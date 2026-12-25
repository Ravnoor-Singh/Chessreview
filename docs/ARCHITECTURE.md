# Architecture

A Next.js 15 app (App Router, React 19, TypeScript strict). All pages are
static; the review runs in the browser. The server only fetches games for
imports and receives error reports.

```text
PGN / FEN / screenshot / link ──► parsers, vision ──► review page
                                                         │
          Stockfish WASM (Web Workers) ◄── analyzer ◄────┤
                      │                                  │
                      └── lines ──► classify, accuracy ──┴──► board, moves, summary
                                                              │
                                           IndexedDB (reviews, positions)
```

## Where things are

| Folder           | Contents                                                                                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| `src/app`        | Pages (`/`, `/review`, `/settings`, `/privacy`) and API routes. `/theme-gallery` is a 404 in production. |
| `src/components` | UI, grouped by area                                                                                      |
| `src/engine`     | Loading and checking Stockfish, UCI, worker pool, time budget, position cache                            |
| `src/analysis`   | Classification, accuracy, openings, endings. Pure functions                                              |
| `src/parsers`    | PGN, FEN, and links                                                                                      |
| `src/vision`     | Screenshot recognition, in a worker                                                                      |
| `src/server`     | Validation, upstream requests, cache, rate limit, errors                                                 |
| `src/store`      | Zustand stores: game, analysis, settings (saved, with migrations)                                        |
| `src/i18n`       | Four languages. English is the source; a missing key does not compile                                    |
| `src/themes`     | Boards, pieces, backgrounds, sounds, presets                                                             |
| `src/lib`        | Shared helpers. `constants.ts` holds every analysis threshold                                            |
| `scripts`        | Build steps, checks, fixtures, benchmarks                                                                |
| `tests`          | `unit`, `components`, `integration` (real Stockfish), `e2e` (Playwright)                                 |

## One review

1. The home page parses the input and hands it over in `sessionStorage`. It
   stays there until the next game, so a reload finds the game again.
2. `src/hooks/useEngine.ts` loads one Stockfish build. `engineLoader.ts`
   checks its SHA-256 against `engine-manifest.json` before it runs, and
   tries the next smaller build when one fails.
3. `analyzer.ts` evaluates every position within the budget of
   `budgetRules.mjs`. Without multi-threading, `pool.ts` spreads positions
   over up to four single-threaded workers (two on phones and with little
   memory). The engine that is already loaded is one of them.
4. `src/analysis` turns the lines into labels and accuracy
   ([ANALYSIS.md](ANALYSIS.md)).
5. The review is saved in IndexedDB.

## Multi-threading

The multi-threaded engine needs `SharedArrayBuffer`, which browsers only give
to a cross-origin isolated page: HTTPS or localhost, plus the COOP and COEP
headers from `next.config.js`. Without them the app works, but slower.

## Offline and updates

`scripts/build-sw.mjs` generates `public/sw.js` from `src/lib/swCore.mjs`
before each build. Three caches, each with its own reason to change:

| Cache                      | Name changes when        | Holds                                     |
| -------------------------- | ------------------------ | ----------------------------------------- |
| `chess-review-app-…`       | A precached file changes | Quick piece sets, openings, sounds, icons |
| `chess-review-runtime-…`   | `BUILD_ID` changes       | Pages, scripts, styles, fonts             |
| `chess-review-sw-engine-…` | An engine file changes   | The engine build the device uses          |

- A new worker first loads all pages. If one fails, the update is dropped and
  the old version keeps working, also offline.
- It then waits. The visitor sees "A new version is available" and decides
  when to reload.
- On activation, outdated caches are deleted. The page cache of the previous
  release stays, for tabs that are still open.
- The server keeps the scripts and styles of the last 10 releases
  (`scripts/keep-old-files.mjs`), for pages fetched just before a release and
  open tabs without a stored copy.

The engine is not part of the first download. It is stored when it is first
used, so the first analysis needs a connection. The app asks for each engine
file with the start of its checksum (`?v=…`), so a page never gets an earlier
engine that a cache kept under the same name. The server still sends the files
with `no-cache`.

The six piece sets of the quick settings are part of the first download. The
other 31 are stored when they are first shown.

`BUILD_ID` must differ between releases ([DEPLOYMENT.md](DEPLOYMENT.md)).
Tests: `offline`, `engine-update` and `app-update` in `tests/e2e`.
