# Troubleshooting

For visitors: "Report a problem" on `/privacy` shows technical details that
can be copied. They contain no games or names.

| Symptom                                                   | Reason and remedy                                                                                                                                                                |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Could not load the Stockfish engine"                     | In development: run `node scripts/copy-engine.mjs`, `public/engine` is missing. On another host: headers or Content-Security-Policy, see [DEPLOYMENT.md](DEPLOYMENT.md).         |
| "Engine integrity check failed"                           | The file does not match `engine-manifest.json`: a broken download, a proxy that changes files, or files of another version. Reload, then clear the engine files in the settings. |
| Analysis is slow, details say `Cross-origin isolated: no` | The COOP and COEP headers are missing or a proxy removes them, or the page is not on HTTPS or localhost.                                                                         |
| Analysis needs much memory                                | Choose the lite engine in the settings.                                                                                                                                          |
| Import says "too many requests"                           | 10 at once, then one every 2 seconds. If it hits everyone, `TRUSTED_PROXY_HOPS` is wrong ([SECURITY.md](SECURITY.md)).                                                           |
| A Chess.com game link does not import                     | Search by username, or paste the PGN. The unofficial address is off by default.                                                                                                  |
| Changes do not appear after a release                     | Open tabs keep the old version until "Reload". If the notice never comes, `BUILD_ID` was the same in both builds.                                                                |
| Development shows old files                               | The service worker of an earlier production build: browser tools → Application → Service workers → Unregister.                                                                   |
| `next dev` or `tsc` reports types from `.next-noiso`      | `next-env.d.ts` was changed by a special build. Run `npm run build` again.                                                                                                       |
| Screenshot tests fail on another system                   | The reference pictures belong to one operating system. Check the difference, then use `npx playwright test --update-snapshots` there.                                            |
| A screenshot is read wrongly                              | See the limits in [ANALYSIS.md](ANALYSIS.md). Correct it in the editor.                                                                                                          |
