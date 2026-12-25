# Privacy

What the code does with a visitor's data, for operators and developers. The
text for visitors is the `/privacy` page (`src/i18n/privacy.ts`). **A change
to storage, logging, imports or error reports must change both.**

There are no accounts, cookies, advertising or visitor statistics.

## On the device only

| Data                                       | Where                                                                    | Kept until                                            |
| ------------------------------------------ | ------------------------------------------------------------------------ | ----------------------------------------------------- |
| Pasted PGN and FEN, analysis               | Memory; `sessionStorage`, so that a reload keeps the game                | The tab closes                                        |
| Screenshots                                | Memory. Decoded and recognised in a Web Worker                           | The import ends                                       |
| Saved reviews                              | IndexedDB `chess-review` / `reviews`                                     | Deleted on the home page, or with everything          |
| Position cache                             | IndexedDB `chess-review` / `positions` (50,000 at most)                  | Cleared in the settings, or with everything           |
| Own background picture                     | IndexedDB `chess-review-themes`                                          | Removed in the settings, or with everything           |
| Settings, "install" notice closed          | `localStorage` `chess-review-settings`, `chess-review:install-dismissed` | Deleted with everything                               |
| Last Chess.com username that led to a game | `localStorage` `chess-review:chesscom-username`                          | Deleted with everything                               |
| App and engine files                       | Cache Storage `chess-review-*`                                           | Replaced by updates, cleared in the settings (engine) |

"Delete everything on this device" (`deleteEverything` in
`src/lib/storage.ts`) empties all of these and removes the service worker.
Browsers may also evict them on their own unless persistent storage was
granted.

`tests/e2e/privacy.spec.ts` analyses a game and fails if any request leaves
the app's own origin. `tests/unit/vision-privacy.test.ts` fails if the
screenshot code gains a way to use the network.

## Through the server: imports

| Step          | What happens                                                                                                                                                                                                          |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request       | The username or game ID goes to `/api/chesscom` or `/api/lichess` in the address.                                                                                                                                     |
| Upstream      | The server asks `api.chess.com`, `www.chess.com` or `lichess.org`. They see the server's IP address, not the visitor's.                                                                                               |
| Fallback      | If the server cannot get a Lichess game, the browser asks `lichess.org` itself. Lichess then sees the visitor's IP address.                                                                                           |
| Server cache  | Answers are kept with the username or game ID: 5 minutes (current month), 1 hour (archive list, Lichess game), 24 hours (Chess.com game), 7 days (past months). In memory, or in the KV store when one is configured. |
| CDN cache     | `Cache-Control` allows a shared cache to use an answer for up to 24 hours, and a stale one for up to 7 more days.                                                                                                     |
| Rate limiting | The IP address is the key of a counter, in memory or in the KV store. It is not logged.                                                                                                                               |

These are public games, but which username somebody looks up is not public.

**Share links** hold the game after the `#`. Browsers do not send that part.

## Error reports

`src/lib/problems.ts` sends one `POST /api/problems` for each distinct
problem, at most ten per page load. A report has these fields and no others:

| Field     | Example                         | Rule                                          |
| --------- | ------------------------------- | --------------------------------------------- |
| `code`    | `engine/load`                   | One of a fixed list                           |
| `name`    | `TypeError`                     | Letters only; left out if it is anything else |
| `at`      | `app/review/page-1a2b.js:1:234` | A place in our own published script           |
| `browser` | `Chrome 140 mobile`             | Name and major version                        |
| `build`   | `1a2b3c4d5e6f`                  | The release                                   |

Error **messages are never sent**, because they can quote a game or a name.
The server checks the same rules again with a strict schema and answers 400
to anything else, so nothing a person typed can reach the log.

Reports are **on by default**. They are off when the visitor switches them
off on `/privacy`, or when the browser sends Global Privacy Control or Do Not
Track. Nothing is stored except the log line.

"Report a problem" on `/privacy` and on the error page is separate: it shows
technical details, which the visitor can copy and post on GitHub. The link
carries none of them.

## Server log

The app writes only these lines, as JSON except the last:

| Line                                  | Content                                   | Meaning                                  |
| ------------------------------------- | ----------------------------------------- | ---------------------------------------- |
| `client_problem`                      | The report above                          | Something broke in a browser             |
| `api_error`                           | Error code and message key                | An import failed on our side or upstream |
| `api_exception`                       | Error name and up to three code positions | An unexpected error in a route           |
| `[rate-limit] KV store unavailable …` | The kind of failure                       | The shared limit fell back to memory     |

No username, game, IP address or request address is in them. **The hosting
provider's access log is a different matter**: it can hold the IP address and
the full address of every request, including the username in an import. The
operator has to choose its retention time.
