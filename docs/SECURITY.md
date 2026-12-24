# Security policy and notes

## Reporting

This is a personal open-source project; report issues via the GitHub
repository's issue tracker. It is public, so do not describe there how to
use a hole: say that you found one and ask for a private contact. There is
no bug bounty.

## Security headers

`next.config.js` is the single source of truth for the security header
set (CSP, `Permissions-Policy`, `Referrer-Policy`,
`X-Content-Type-Options`, COOP/COEP/CORP, `frame-ancestors`).
`vercel.json`, `netlify.toml`, `public/_headers` and the service
worker's injected response headers (`src/lib/swCore.mjs`) mirror it;
`tests/unit/security-headers.test.ts` imports the config and fails CI
if any surface drifts.

## Why script-src keeps 'unsafe-inline' (nonce evaluation, Round 2 Prompt 9)

Prompt 9 re-evaluated replacing the scoped `'unsafe-inline'` in
`script-src` with per-request nonces via Next.js middleware. **Not
adopted — it is not feasible for this app's delivery model**, for
reasons that are structural rather than configurational:

1. **Nonces require dynamic rendering.** Next.js applies a middleware
   nonce to a page's inline/Flight scripts only when the page is
   rendered per request. This app is statically generated and served
   from CDN/SW caches; switching every page to dynamic rendering to
   carry nonces would remove static generation entirely.
2. **The service worker serves a cached shell.** Offline loads (a core
   feature — the PWA works without network) are answered by the SW from
   its precache with the CSP in `src/lib/swCore.mjs`. A nonce minted by
   middleware on the original response is meaningless for SW-served
   documents, and client-side Flight scripts would still need it.
3. **The hash alternative was already tried and reverted** (Round 1):
   per the CSP spec, browsers ignore `'unsafe-inline'` when a hash or
   nonce is present, so hashing only the hand-written theme bootstrap
   blocked every Next.js Flight script and the app never rendered —
   caught by the Playwright suite at the time.
   `tests/unit/security-headers.test.ts` pins script-src to contain no
   `sha256-` for exactly this reason.

**Residual risk, stated plainly:** `'unsafe-inline'` in script-src
means an attacker who can already inject markup into a page could add
an inline script. The app's mitigations are that React escapes all
interpolated content by default, the codebase's only
`dangerouslySetInnerHTML` is a compile-time-constant theme bootstrap in
`src/app/layout.tsx`, no user content is rendered as HTML, and
`frame-ancestors 'none'`, COOP/COEP and the rest of the header set are
unaffected. The evaluation should be revisited if the app ever moves
off static generation.

**Re-checked 2026-12-24 on Next.js 15.5.31: decision unchanged.** `/`,
`/review`, `/settings` and `/privacy` are still prerendered as static files, so there
is still no per-request response to carry a nonce, and the offline shell
is still served from the service worker's cache. The exposure is limited
further by `connect-src`, which allows only this site, `blob:`,
lichess.org and api.chess.com. `blob:` reaches no network: it lets the
engine workers read the WASM file that the page has already downloaded and
checked against its SHA-256, so a worker never starts from other bytes.

## Dependency audit policy

CI runs `npm audit --omit=dev` (production dependencies) on every push.

- **Critical / high** findings in production dependencies: fix before
  the next release — upgrade, replace, or (if no fix exists) document
  the exposure here with a review date.
- **Moderate** findings: triage within a week; fix if a patched version
  exists without a breaking change, otherwise document here.
- **Low** findings and dev-only findings: informational; Dependabot's
  weekly grouped PRs are the routine update channel.

### Audit state (2026-12-24)

- **Production** (`npm audit --omit=dev`): 0 findings. `next` moved from
  15.5.28 to 15.5.31, which contains the fixes for the December 2026
  Next.js advisories (5 high, 3 medium; affected `<=15.5.29`) and the
  November ones. `semver` (via `sharp`) moved to 7.8.6.
- **Development only** (`npm audit`): 7 findings, all from Vitest 3 — see
  the exception below. None of these packages is in the client bundle or
  loaded by `next start`.

| Exception                                                                                                                   | Severity | Why it is accepted for now                                                                                                                                                                                             | Review by  |
| --------------------------------------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `vitest`, `@vitest/mocker`, `tinypool` (GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr, GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8) | critical | Only fixed in a new Vitest major. They run on developer machines and in CI, on this repository's own tests. Do not expose a Vitest server to a network, and do not run the tests of an untrusted pull request locally. | 2027-01-31 |
| `@vitest/coverage-v8` → `test-exclude` → `glob`, `minimatch`                                                                | moderate | Same upgrade. Patterns come from this repository's own config.                                                                                                                                                         | 2027-01-31 |

## Rate limiting and abuse

What the server logs: [PRIVACY.md](PRIVACY.md).

Every request to `/api/chesscom` and `/api/lichess` costs one token before
validation or cache lookup. A client has a burst of 10 tokens, refilled at
one every 2 seconds (30 per minute). Both routes share the bucket.

**Cost per token.** Most requests make at most two or three upstream calls.
The exception is `op=searchArchives` without a month, which reads up to 13
URLs one after another. It is bounded by the 12-month cap, stops at the
first match, and reuses cached months; the app itself searches one month
per request.

**Production needs a shared store.** Without `KV_REST_API_URL` and
`KV_REST_API_TOKEN` each serverless instance counts on its own, so the
real limit is 30 per minute _times the number of warm instances_. Set the
variables on any deployment that scales out.

**If the store is down**, requests are not refused and not unlimited: each
instance falls back to its own in-memory bucket and logs
`[rate-limit] KV store unavailable`. Alert on that line. The import cache
treats an unreachable store as a miss, so expect more upstream traffic
until it recovers.

**Error reports.** `/api/problems` has a limit of its own, 10 at once and
then one every 10 seconds, counted per instance. It accepts at most 1,000
characters and only the fields and patterns in `src/lib/problems.ts`, and
it answers without a body. Anyone can send well-formed reports, so the log
lines are hints, not evidence.

**Client IP.** The bucket key is taken from `x-forwarded-for`, counted from
the right, because proxies append and everything to the left can be typed
by the client. An IPv6 address counts as its /64 network, because one
customer usually has all of it.

| Deployment                                      | Setting                                                                                                                              |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Vercel                                          | Nothing. It [overwrites the header](https://vercel.com/docs/headers/request-headers#x-forwarded-for) with the client's IP.           |
| One proxy that appends or sets the header       | Nothing (`TRUSTED_PROXY_HOPS` defaults to 1).                                                                                        |
| Several proxies (for example a CDN, then nginx) | Set `TRUSTED_PROXY_HOPS` to their number. Too low and all visitors behind the CDN share a bucket; too high and the IP can be forged. |
| Port exposed directly, as in docker-compose     | The header can be forged, so the limit is only a courtesy. Put a proxy in front before exposing it to the internet.                  |

**Upstream requests** go only to `api.chess.com`, `www.chess.com` and
`lichess.org`, over HTTPS, and every redirect is checked again. No route
accepts a URL from the client. Each attempt has one 8-second deadline that
covers redirects, headers and the body, plus a size cap per operation.
