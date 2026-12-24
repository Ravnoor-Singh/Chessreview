# Release

## Before

- [ ] CI is green for the exact commit, including the heavy browser tests
- [ ] `npm audit --omit=dev` shows nothing critical or high
- [ ] The build is within the bundle limits (`npm run build` checks this)
- [ ] Changes to storage, logging or imports are in
      [PRIVACY.md](PRIVACY.md) and on `/privacy`
- [ ] New settings have a default and survive an old saved state
- [ ] New environment variables are in `.env.example` and set on the host
- [ ] A changed Stockfish version has new file names and a new
      `ENGINE_VERSION`
- [ ] The preview deployment passes the smoke test below
- [ ] You know which deployment to go back to

## Smoke test after the release

About five minutes, in a private window.

1. Home opens, "Load sample game" → Review (Quick) finishes and shows an
   accuracy for both sides.
2. The technical details on `/privacy` show the new version and
   `Cross-origin isolated: yes`.
3. Import by a Chess.com username, and a Lichess game link.
4. A screenshot of a board opens in the editor.
5. Go offline and reload: home and the saved review still open.
6. In a tab that was open before the release, "A new version is available"
   appears and "Reload" works.
7. On a phone: open a review, step through the moves.
8. Headers, with the address of the site:

   ```bash
   curl -sI https://example.com/ | grep -iE "content-security|cross-origin|strict-transport"
   curl -s -o /dev/null -w "%{http_code}\n" https://example.com/theme-gallery   # 404
   ```

## Watch for the first day

Filter the server log for these lines. [PRIVACY.md](PRIVACY.md) explains the
fields.

| Line                                              | Act when                                                                      |
| ------------------------------------------------- | ----------------------------------------------------------------------------- |
| `client_problem` `page/crash`                     | It appears with the new `build`                                               |
| `client_problem` `engine/integrity`               | It appears more than once: the published engine files may be wrong            |
| `client_problem` `engine/load`, `engine/fallback` | It becomes more frequent: headers, Content-Security-Policy or the engine host |
| `api_exception`                                   | It appears                                                                    |
| `api_error` `UPSTREAM_…`                          | It lasts: Chess.com or Lichess is down, or blocks the server                  |
| `[rate-limit] KV store unavailable`               | It appears: the limit no longer covers all instances                          |

Anyone can send a well-formed `client_problem`, so treat a sudden flood of
them with doubt.

## Going back

1. **Vercel:** Deployments → the last good one → Instant Rollback. Going
   back turns off automatic promotion of new deployments; turn it on again
   afterwards. **Docker:** start the previous image.
2. Visitors with the bad version get the old one like any update: they see
   the notice and reload. Nothing has to be deleted.
3. Settings and reviews stay. Settings that the old version does not know are
   ignored.
4. **The bad version breaks the update notice itself:** publish a fixed
   version instead of going back. Browsers look for a new `sw.js` at each
   visit, and it is served with `no-cache`.
5. Run the smoke test again and write down what happened.

Do not go back to a version whose IndexedDB version (`DB_VERSION` in
`src/engine/cache.ts`) is lower: the old code cannot open the newer database
and shows no saved reviews. Publish a fix instead.
