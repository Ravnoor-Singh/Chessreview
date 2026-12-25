# Performance

Budgets, measurements, and the work behind them. Engine-runtime numbers
(adaptive budgets, preset agreement) live in PERFORMANCE_BASELINE.md;
this file covers the web platform side: bundle size, Lighthouse, and
runtime behavior. Last updated: 2026-12-24.

## Bundle budgets (enforced)

`scripts/check-bundle.mjs` runs as part of `npm run build` (and therefore
in CI) and fails the build if a route's First Load JS — the gzip sum of
the route's chunks from `.next/app-build-manifest.json` — exceeds its
budget.

| Route     | Budget (gzip) | Before Prompt 6 | After Prompt 6 |
| --------- | ------------- | --------------- | -------------- |
| `/`       | ≤ 170 KB      | 229.1 KB        | 147.3 KB       |
| `/review` | ≤ 220 KB      | 261.9 KB        | 183.9 KB       |

(Next's own build table, which reports uncompressed sizes, moved from
234/268 kB to 151/188 kB on the same change.)

Where the weight went:

1. **Lazy locale dictionaries (−37 KB gzip on every page).** The full
   four-locale catalogue (564 keys × 4) was statically bundled into the
   layout chunk. Now only English ships in First Load; hi/es/pa load on
   demand via `ensureDictionary()` in `src/i18n/index.ts` the first time
   the locale is active, with `t()` falling back to English until the
   chunk arrives (LocaleSync starts the load at startup; `useMessages`
   subscribers re-render when it lands). The static set remains in
   `src/i18n/dictionaries.ts` for tests/tooling. Trade-off, stated
   plainly: a returning hi/es/pa user can see English for the moments it
   takes the locale chunk to arrive on a cold cache; the service worker
   caches the chunk after the first visit.
2. **Settings drawer out of First Load (−45 KB gzip on /).** The drawer
   was statically imported by both pages, dragging framer-motion (used
   nowhere else) into the shared chunk. It is now a `next/dynamic`
   import that mounts on first open and stays mounted; its slide
   animation is unchanged after that first open.

`@next/bundle-analyzer` is wired as `ANALYZE=true npm run build`.

## Lighthouse (mobile, median of 3 runs)

Configuration: `lighthouserc.cjs` — Lighthouse defaults (Moto G Power
class device, slow-4G throttling), production build served locally,
median of 3 runs per URL, run 2026-11-01 on this 4-core VM.

| URL       | Perf | A11y | Best Practices | SEO  | LCP (median) | TBT (median) | CLS |
| --------- | ---- | ---- | -------------- | ---- | ------------ | ------------ | --- |
| `/`       | 0.71 | 1.00 | 1.00           | 1.00 | 3,224 ms     | 1,027 ms     | 0   |
| `/review` | 0.57 | 1.00 | 1.00           | 1.00 | 3,920 ms     | 8,625 ms     | 0   |

Re-measured on 2026-12-24 (Lighthouse 13.9, installed Chrome 159, Windows 11,
Ryzen 7 155, same configuration, median of 3). "Before" is the same machine
and tools on the same day, so this pair can be compared; the table above
comes from a slower VM and cannot.

| URL       | Perf before | Perf after | LCP after | TBT before | TBT after | CLS  |
| --------- | ----------- | ---------- | --------- | ---------- | --------- | ---- |
| `/`       | 0.93        | 0.94       | 782 ms    | 303 ms     | 263 ms    | 0.08 |
| `/review` | 0.77        | 0.88       | 3,506 ms  | 564 ms     | 178 ms    | 0    |

Single runs after: 0.96 / 0.93 / 0.94 (`/`) and 0.89 / 0.84 / 0.88
(`/review`). The `/review` target of 0.90 is not reached yet.

After the redesign (Phase 4, same machine, tools and day): `/` 0.97 (runs
0.96 / 0.97 / 0.98), LCP 936 ms, TBT 196 ms, CLS 0.005; `/review` 0.85 (runs
0.84 / 0.85 / 0.88), LCP 3,787 ms, TBT 202 ms, CLS 0. First Load is 165.2 KB
and 205.2 KB. The `/review` runs overlap with the ones before.

The older figures: performance runs were 0.71 / 0.72 / 0.67 (`/`) and 0.57 / 0.53 / 0.58
(`/review`); two earlier sessions the same day measured the same
picture (perf medians 0.75 → 0.71 on `/`, 0.55 → 0.58 on `/review`, with
`/review` TBT varying 6.2–8.6 s between sessions — it is the noisiest
figure here).

The targets were performance ≥ 0.95 (`/`) / ≥ 0.90 (`/review`) with
accessibility, best-practices ≥ 0.95 and SEO ≥ 0.90. Accessibility,
best-practices and SEO **meet or exceed their targets on both routes**
and are asserted as errors in CI. **Performance does not reach its
target on this machine** — the medians above are the real numbers from
this shared 4-core VM under 4× CPU throttling, where the dominant costs
are framework hydration and (on `/review`) compiling the Stockfish WASM.
Performance is therefore asserted as a `warn` in `lighthouserc.cjs` with
the reason recorded in the config; it should be tightened to `error`
once a dedicated runner shows stable numbers. No score in this table is
estimated or rounded up.

Measured again on 2026-12-25 on the same computer, before and after the second
font was no longer loaded on every page: `/review` 0.89 → 0.93 (LCP 3,816 →
3,254 ms, TBT 24 ms); `/` stays at 1.00 (LCP 925 ms). First Load is 166.9 KB
(`/`) and 210.8 KB (`/review`).

## Review page cost

Production build, installed Chrome, 4× CPU slowdown, 412×823, median of 3
runs, Windows 11, Ryzen 7 155 (2026-12-24). TBT here is all blocking time
after the first paint until the page is quiet, so it is not the Lighthouse
number. "Step" is the delay after pressing the arrow key, over 12 moves.

| Page                   | Measure                     | Before    | After    |
| ---------------------- | --------------------------- | --------- | -------- |
| `/review`, no game     | Engine download             | 75 MB     | none     |
| Saved review, 17 moves | TBT                         | 12,051 ms | 720 ms   |
| Saved review, 17 moves | Longest task                | 11,469 ms | 577 ms   |
| Saved review, 86 moves | TBT                         | 9,678 ms  | 1,084 ms |
| Saved review, 86 moves | Longest task                | 9,148 ms  | 875 ms   |
| Saved review, 86 moves | Step, median                | 128 ms    | 104 ms   |
| Saved review, 86 moves | Blocking time over 12 steps | 2,064 ms  | 233 ms   |
| Single-thread analysis | Peak page memory, computer  | 2,286 MB  | 2,267 MB |
| Single-thread analysis | Peak page memory, phone     | 2,286 MB  | 1,556 MB |
| Screenshot recognition | Time to result              | failed    | 1.0 s    |

What is left of the long task is one React render of the finished review
(about 150 ms without the slowdown) plus its first layout. The phone
"before" value is the four-engine run that phones used.

These costs are guarded by tests that count work instead of milliseconds:
no chess.js replay for shipped openings (`openings.test.ts`), no engine
load without a need and no engines left after a run
(`review-engine-load.test.tsx`), one download per build
(`engine-client.test.ts`), two cells redrawn per step
(`move-list-memo.test.tsx`), and recognition in a real browser
(`tests/e2e/vision.spec.ts`).

## Runtime behavior

- **The engine loads only when it is needed.** An analysis run, a move
  played off the game, or a custom position starts the download
  (`getEngineClient()`, `useEngine(needed)`). Opening a saved review, or
  `/review` without a game, no longer downloads anything. The status line
  shows the size and percentage, the download can be cancelled, and a
  failed or cancelled load offers "Try again".
- **One download per page.** The verified WASM bytes are kept as a
  `blob:` URL and every engine worker starts from it. Before, each worker
  fetched the ~95 MB file itself, so without a service worker in control a
  single-thread analysis downloaded it three or four times.
- **Engines live as long as their run.** The single-thread pool belongs to
  one analysis and is closed when it ends or is cancelled. Phones and
  devices reporting 4 GB or less use at most 2 pool engines instead of 4,
  because each full-size engine takes about 430 MB. This makes a review on
  such a device slower in exchange for not running out of memory; the time
  per position, and so the quality, is unchanged.
- **The opening book is prepared at build time.** `public/openings/*.tsv`
  carry the position after each line (`scripts/stamp-openings.mjs`).
  Replaying 3,864 lines with chess.js used to freeze every review for about
  2 s (11 s on a slow phone). The files grew from 53 KB to 89 KB (gzip).
- **Moves redraw only when they change.** Move list cells are memoized, so
  stepping through a game redraws two cells instead of all of them.
- **Screenshot recognition** loads the five template piece sets, twelve
  files at a time, instead of all 36 sets one file at a time.
- **INP instrumentation (development only).** `src/lib/inp.ts` installs
  a `PerformanceObserver` over `event` entries in dev builds and logs
  the worst interaction latency to the console. Nothing is sent to any
  third party; production builds never install it.
- **Evaluation graph decimation.** On long games the graph previously
  mounted one SVG circle per classified ply. Dots are now decimated to
  at most one per pixel column, keeping the most severe classification
  in each column (`decimateDots` in `src/components/eval/EvalGraph.tsx`)
  — visually identical at any width, bounded DOM cost.
- **Images & service worker.** Piece images are same-origin SVGs under
  `/pieces/`, cached for one day; six of the 37 sets are stored on the
  first visit (72 files, before 444), the others when first shown. The
  hand-written service worker (cross-origin-isolation preserving) and
  its cache versioning are covered in the README's PWA section and the
  `pwa` unit tests.
