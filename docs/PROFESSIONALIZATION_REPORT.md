# Professionalization report

Work of 2026-12-24 on top of commit `691c1c4`, in eight phases (0 to 7).
At the owner's request it was committed, pushed to GitHub (`main`, `da1c3f7`)
and released through Vercel. [PROFESSIONALIZATION_AUDIT.md](PROFESSIONALIZATION_AUDIT.md) has every
finding with its final status and evidence.

## In short

- 66 findings of the brief and 35 found on the way were worked through. One
  High finding is still open: **move classes differ from a depth-18 analysis
  in about a quarter of the moves** (A24). The other High findings are fixed,
  except A02, which only needs a pull request to be closed.
- All functional checks pass, on this computer in a clean copy and on GitHub's
  Linux machines. **CI is still red** because of 8 screenshot comparisons
  whose reference pictures show the old design.
- The new version is live since 2026-12-24. The smoke test on the live site
  passed.

## What changed

**Security and imports.** Next.js 15.5.31 closes the December 2026
advisories. The rate limiter can no longer be switched off by a store outage
or dodged with a forged address, and an IPv6 customer counts once. One
8-second deadline covers a whole upstream request. Incomplete Chess.com
months are no longer cached as complete. CI measures coverage again, and a
failing nightly job now fails.

**Engine.** It loads only when it is needed, shows its size, and can be
cancelled and retried. Workers start from the bytes that were verified. A
crash ends in an error instead of an invented 0.0 review. Phones run two
engines instead of four. Opening a saved review no longer blocks the page
for about ten seconds on a slow phone.

**Correct results.** The average centipawn loss had a wrong sign for one
side. Illegal positions and other chess variants are refused instead of
crashing the engine or being judged as standard chess. Screenshot
recognition works in Chrome at all, and asks for what a picture cannot show:
the side to move, castling and en passant.

**Interface.** One set of buttons, dialogs, icons and colours; a new order
on the home and review pages; layouts from 320 to 1440 pixels; error pages
with a way back; full keyboard use; corrected texts in Hindi, Spanish and
Punjabi.

**Privacy and operation.** `/privacy` says in four languages what is stored
and sent, and deletes everything on the device. Error reports carry codes,
never messages or games. Updates reach visitors completely, and a failed
update keeps the old version. Seven new documents cover architecture,
analysis, privacy, deployment, release and troubleshooting.

## What was already correct

- Security headers on every page, on the live site too (A08, A64)
- No secrets in the code or in the history (A09)
- Size limits, host allowlist, HTTPS only and redirect checks for imports
  (A11, A12, A16)
- Errors shown to visitors without internals (A15)
- Screenshots never leave the device; now proven by a test (A38)
- Accuracy formula against Lichess: see "Test results"
- Bundle limits (A29), which were left as they are

## What remains unresolved

State of 2026-12-24. Closed since then: move classes (A24), development packages
(N9), the storage message (N35), the reference pictures and the average loss in
older saved reviews (N26). CI also tests Firefox, WebKit and the Docker image.
Details: the [audit](PROFESSIONALIZATION_AUDIT.md).

| What                                                                  | Severity | State and risk                                                                                                                                                                        |
| --------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Move classes against depth 18 (A24)                                   | High     | 26.1 % (Standard) and 28.7 % (Deep) differ; targets 8 % and 4 %. A single label can be too kind or too strict. The page shows the depth reached and offers a deeper analysis per move |
| Screenshot comparison in CI                                           | Medium   | 8 reference pictures are outdated, so the heavy job fails on every push and could hide a new failure                                                                                  |
| Analysis time (A23)                                                   | Medium   | 248 s for 41 moves at Standard here; the target was 60 s                                                                                                                              |
| `/review` performance (A18)                                           | Medium   | Lighthouse 0.86 on a simulated slow phone, goal 0.90. The largest paint takes 3.8 s                                                                                                   |
| No screen reader, no real phone (A55)                                 | Medium   | Only automatic checks and keyboard tests                                                                                                                                              |
| Development packages (N9)                                             | Medium   | 7 findings through Vitest 3, 2 of them critical. They are not in the published app. To be reviewed by 2027-01-31                                                                      |
| `unsafe-inline` for scripts (A05)                                     | Medium   | Accepted; reasons in [SECURITY.md](SECURITY.md)                                                                                                                                       |
| Benchmark of the 86-move game, single-thread and lite (A25)           | Medium   | Not measured                                                                                                                                                                          |
| Docker image (N7)                                                     | Low      | Not built                                                                                                                                                                             |
| "Keep storage persistent" says nothing when the browser refuses (N35) | Low      | The state stays "Off" without a reason                                                                                                                                                |
| Reviews saved before this version                                     | Low      | They keep the old, wrong average centipawn loss until they are analyzed again                                                                                                         |

## Test results and exact commands

Clean copy of commit `c2752f1`, `npm ci`, Windows 11, Node 26.15, installed
Chrome 159. GitHub ran the same commit on Linux with Node 22 and 24.

| Check                                | Command                                                                | Here                                                 | GitHub                                                         |
| ------------------------------------ | ---------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------- |
| Install                              | `npm ci`                                                               | passed                                               | passed                                                         |
| Build and bundle limits              | `npm run build`                                                        | passed: 167.0 of 170 KB, 209.4 of 220 KB             | passed                                                         |
| Types, lint, format                  | `npm run typecheck`, `lint`, `format:check`                            | passed, 1 old warning                                | passed                                                         |
| Texts, glossary, themes, unused      | `npm run i18n:check`, `glossary:check`, `themes:check`, `check:unused` | passed                                               | passed                                                         |
| Unit and component tests             | `npm test`                                                             | 1315 of 1315 (project folder)                        | passed                                                         |
| Coverage                             | `npm run test:coverage`                                                | 85.06 / 84.06 / 76.19 % (lines, branches, functions) | passed                                                         |
| Real engine                          | `npm run test:integration`                                             | 16 of 16                                             | passed                                                         |
| Engine profiles                      | `npm run test:profiles`                                                | passed                                               | passed                                                         |
| Browser, light (with axe)            | `npm run test:e2e:light`                                               | 62 of 62                                             | passed                                                         |
| Browser, heavy and without isolation | `npm run test:e2e:heavy`                                               | 19 of 19, pictures not compared                      | **8 failed**: only the picture comparisons in `visual.spec.ts` |
| Engine on another host               | `npm run test:e2e:cdn`                                                 | 1 of 1                                               | passed                                                         |
| Lite engine                          | `npm run test:e2e:lite`                                                | failed, then 1 of 1 after the test was corrected     | failed before the correction                                   |
| Lighthouse                           | `npm run lhci`                                                         | passed, see below                                    | passed                                                         |
| Repository hygiene                   | `node scripts/check-repo-hygiene.mjs`                                  | passed, 2 old warnings                               | passed                                                         |
| Accuracy against Lichess             | `node scripts/validate-accuracy.mjs`                                   | 36 of 36 within limits, mean difference 0.35         | not run                                                        |
| Class frequencies                    | `node scripts/calibrate.mjs`                                           | targets met                                          | not run                                                        |

The lite test had looked for the engine choice at its old place since the
redesign. Nobody saw it, because the CI skipped that step after the picture
comparisons had failed. The step now always runs, and failed tests are named
on the page of the run.

**Every control pressed.** A script opened 19 screens, pressed each of 563
visible controls on a fresh page and looked for an effect. Without one were:
choices that were already chosen, "First" and "Previous" at the start of a
game, "Cancel" and "Reset" without changes, the sound "Test"
(it can only be heard), the page behind an open dialog
(correctly blocked), and N35. No console errors and no failed requests except
the intended 404 page and the limiter answering the script's own flood.

**Real imports.** A Lichess game was imported and fully analyzed, and a public
Chess.com account listed its games, both without errors.

**Live site after the release:** pages, 404s, headers, a quick review with the
full engine, a Lichess link, a board picture, Hindi, and opening it offline.

Not run: a Docker build, a real phone, a screen reader, other browsers than
Chrome and Chromium, updating a visitor from the very old version.

## Speed and Lighthouse

Lighthouse 13.9, mobile, simulated slow phone, median of 3, same computer:

| Page      | Performance | Accessibility, best practices, SEO | Largest paint | Blocking time |
| --------- | ----------- | ---------------------------------- | ------------- | ------------- |
| `/`       | 0.99        | 1.00, 1.00, 1.00                   | 0.9 s         | 137 ms        |
| `/review` | 0.86        | 1.00, 1.00, 1.00                   | 3.8 s         | 193 ms        |

At the start of this work, with Lighthouse 12.6: 0.92 and 0.80. The versions
differ, so this is not an exact comparison.

Engine, multi-thread, 41-move game: 58 s Quick, 248 s Standard, 430 s Deep.
Details and the comparison with depth 18 are in
[PERFORMANCE_BASELINE.md](../PERFORMANCE_BASELINE.md).

## Security and dependency audit

- `npm audit --omit=dev`: 0 findings (2 before).
- `npm audit`: 7, only in development packages (35 before). See N9.
- Headers: present on every page of the live site. Old and unknown addresses
  answer 404; source maps are not published.
- Secrets: none in the changed lines, none in the history.
- Not looked at: the values of the environment variables in Vercel.

## Checks the owner must do

These need the accounts, a device or a person, so no test here covers them.

1. Done on 2026-12-25: the 10 outdated Linux reference pictures were replaced
   with those of CI run 51661048319, after comparing each with the old one.
2. In Vercel: check that `KV_REST_API_URL` and `KV_REST_API_TOKEN` are set for
   production (without them each instance counts requests alone), choose Node
   22 or 24 (it uses 26, which CI does not test), and decide whether preview
   deployments should stay public.
3. Decide whether search engines may list the site. It sends
   `X-Robots-Tag: noindex`, which is not set in this repository (N4).
4. Close Dependabot pull request 15 (A02). Requests 1 to 3 are covered by
   this change.
5. Decide whether error reports stay on by default. They are off with one
   switch on `/privacy`, and with "Do Not Track" or Global Privacy Control.
6. Build and start the Docker image if it is used. It now runs as the user
   `node`, and Docker was not available here (N7).
7. Use the app on a real phone, and with a screen reader such as NVDA or
   VoiceOver (A55).
8. Let native speakers read the Hindi, Spanish and Punjabi texts:
   `i18n/review/*.csv`.

## Recommended next steps

1. Renew the reference pictures, so that CI is green and means something.
2. A24: compare Standard at depth 18 without a time limit on fast computers,
   and decide whether to analyze longer or to show close classes as uncertain.
3. A message for N35.
4. Vitest 4 before 2027-01-31.
5. Next.js 16 as a project of its own, once a patched version has settled.
