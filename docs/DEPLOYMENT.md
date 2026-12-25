# Deployment

The app needs a Node.js server (22 or newer) for imports and error reports.
Before and after a release: [RELEASE.md](RELEASE.md).

## Environment variables

None is required.

| Variable                               | Read at | Meaning                                                                                                                                                                                      |
| -------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BUILD_ID`                             | Build   | Name of the release, such as the commit. On Vercel the commit is used by itself. **Elsewhere set a new one each time**, or open tabs are not told about releases that change only the pages. |
| `ENGINE_BUNDLE`                        | Install | Which engine builds are shipped, see below                                                                                                                                                   |
| `NEXT_PUBLIC_ENGINE_BASE_URL`          | Build   | Address of the engine files when they are on another host. Visible to everyone                                                                                                               |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Run     | Shared store for the import cache and rate limit. `UPSTASH_REDIS_REST_URL` and `_TOKEN` work too. **The token is secret**                                                                    |
| `TRUSTED_PROXY_HOPS`                   | Run     | Number of your own proxies in front of the app, default 1 ([SECURITY.md](SECURITY.md))                                                                                                       |
| `CHESSCOM_CALLBACK_ENABLED`            | Run     | `1` allows Chess.com game links through an unofficial address. Off by default                                                                                                                |

Never give a secret a name that begins with `NEXT_PUBLIC_`: those values are
part of the published scripts. Changing a "Build" value needs a new build.

Without a KV store every server instance has its own cache and its own rate
limit, so the real limit grows with the number of instances.

## Engine builds

| `ENGINE_BUNDLE` | Ships               | Size      | Consequence                                                |
| --------------- | ------------------- | --------- | ---------------------------------------------------------- |
| `all` (default) | multi, single, lite | 190.9 MiB | Every device gets its best build                           |
| `multi+lite`    | multi, lite         | 96.3 MiB  | Browsers without multi-threading use the weaker lite build |
| `lite-only`     | lite                | 1.8 MiB   | All analysis is weaker                                     |
| `external`      | the file list only  | –         | The files must be on another host, see below               |

A visitor downloads only one of them. The app chooses lite with 2 GB of
memory or less, multi on desktops that allow multi-threading, and single
otherwise. Visitors can choose another one in the settings.

`npm run engine:report` prints the sizes, `npm run test:profiles` checks the
profiles.

## Vercel

Import the repository; no settings are needed. `vercel.json` repeats the
headers of `next.config.js`, and a test keeps them equal.

State of the project behind chess-review-ravnoor.vercel.app, checked on
2026-12-24 without changing anything:

- Headers, HSTS, the redirect to HTTPS and cache times are as intended.
- `/theme-gallery` and source maps are not reachable.
- No errors were recorded in the last 7 days.
- Vercel builds with Node 26, CI tests 22 and 24. Choose one that is tested.

Each build takes over the scripts and styles of the last releases from
Vercel's build cache, so pages of an earlier release keep working. A
redeployment without "Use existing Build Cache" starts from nothing: pages
that are open at that moment may need a reload. Docker images are built
without this cache and contain only their own files.

**The owner has to check these**, because they were not looked at or need a
decision:

- [ ] Is a KV store connected? Only whether the variables exist matters here.
- [ ] Set the Node.js version to 22 or 24.
- [ ] Let releases wait for the tests: Settings → Build and Deployment →
      Deployment Checks → Add Checks → GitHub, then select the CI jobs. Without
      this, Vercel publishes `main` even when a test fails.
- [ ] Who may open preview deployments? They are public now.
- [ ] How long are access logs kept? They contain IP addresses and the
      usernames in imports.
- [ ] Set up an alert for the log lines in [RELEASE.md](RELEASE.md).

## Docker

```bash
BUILD_ID=$(git rev-parse HEAD) docker compose up --build
```

The app listens on port 3000 of this computer only, as the user `node`, not as root. For the public
internet, put a proxy with HTTPS in front. It must pass on the COOP and COEP
headers and set `x-forwarded-for`.

## Netlify and other hosts

`netlify.toml` and `public/_headers` contain the same headers. The host must
run Next.js route handlers, or imports and error reports do not work; pasted
games still do. Cloudflare Pages accepts files up to 25 MiB, so it needs
`lite-only` or `external`.

## Engine files on another host

1. Build with
   `ENGINE_BUNDLE=external NEXT_PUBLIC_ENGINE_BASE_URL=https://cdn.example.com/engine`.
2. Upload with `npm run engine:upload`. `scripts/upload-engine.mjs` lists the
   variables it reads. Without them it prints the files and headers for
   uploading by hand.
3. The host must send:

   ```text
   Access-Control-Allow-Origin: *
   Cross-Origin-Resource-Policy: cross-origin
   Cache-Control: no-cache
   ```

4. The Content-Security-Policy needs the address in `script-src`,
   `worker-src`, `child-src` and `connect-src`. `next.config.js` does this
   itself. **For header files (`vercel.json`, `netlify.toml`, `_headers`) add
   it by hand**, otherwise the engine does not start.

`npm run test:e2e:cdn` tests this in Chromium. Firefox and Safari were not
tested. After an offline start, the engine from another host can be blocked,
because the service worker does not know its address.
