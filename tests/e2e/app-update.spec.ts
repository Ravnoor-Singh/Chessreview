import { expect, test, type Page } from '@playwright/test';
import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

/**
 * A new release of the app, seen by someone who already has the old one.
 *
 * A small proxy in front of the production server plays the deploys: it
 * stamps `release` into /sw.js, and with `broken` set it fails the pages the
 * new service worker asks for, like a deploy that is not reachable yet.
 */
let server: Server;
let release = 'one';
let broken = false;
let origin = '';

test.beforeEach(async ({ baseURL }) => {
  release = 'one';
  broken = false;
  server = createServer((req, res) => {
    if (broken && req.url === '/review' && req.headers['sec-fetch-dest'] === 'empty') {
      res.writeHead(503).end();
      return;
    }
    const target = new URL(req.url ?? '/', baseURL);
    const headers = { ...req.headers, host: target.host, 'accept-encoding': 'identity' };
    const upstream = httpRequest(target, { method: req.method, headers }, (up) => {
      if (req.url !== '/sw.js') {
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.pipe(res);
        return;
      }
      const chunks: Buffer[] = [];
      up.on('data', (chunk: Buffer) => chunks.push(chunk));
      up.on('end', () => {
        const script = Buffer.concat(chunks).toString();
        const stamped = script.replace(/const BUILD_ID = '[^']*'/, `const BUILD_ID = '${release}'`);
        expect(stamped).toContain(`'${release}'`);
        res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-cache' });
        res.end(stamped);
      });
    });
    upstream.on('error', () => res.destroy());
    req.pipe(upstream);
  });
  await new Promise<void>((done) => server.listen(0, () => done()));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});

test.afterEach(() => {
  server.closeAllConnections();
  server.close();
});

const cacheNames = (page: Page) => page.evaluate(() => caches.keys());
const hasRelease = async (page: Page, id: string) =>
  (await cacheNames(page)).includes(`chess-review-runtime-v1-${id}`);

test('a release that cannot be fetched keeps the old version, a good one is offered', async ({
  page,
  context,
}) => {
  await page.goto(origin);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  expect(await hasRelease(page, 'one')).toBe(true);
  const fonts = await page.evaluate(async () => {
    const cache = await caches.open('chess-review-runtime-v1-one');
    return (await cache.keys()).filter((r) => r.url.endsWith('.woff2')).length;
  });
  expect(fonts).toBeGreaterThan(0);
  const banner = page.getByText('A new version is available');

  // A failed update: nothing is offered, and the old version works offline.
  release = 'two';
  broken = true;
  const failed = page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return new Promise<string>((resolve) => {
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing!;
        worker.addEventListener('statechange', () => resolve(worker.state));
      });
      void reg.update();
    });
  });
  expect(await failed).toBe('redundant');
  await expect(banner).toBeHidden();
  await context.setOffline(true);
  for (const path of ['/', '/review', '/settings']) {
    await page.goto(origin + path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  await context.setOffline(false);

  // The next check finds the deploy complete.
  broken = false;
  await page.goto(origin);
  await expect(banner).toBeVisible();
  await page.evaluate(() => caches.open('chess-review-runtime-v1-older'));
  await Promise.all([
    page.waitForEvent('load'),
    page.getByRole('button', { name: 'Reload', exact: true }).click(),
  ]);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(banner).toBeHidden();
  expect(await hasRelease(page, 'two')).toBe(true);
  // Only one earlier release stays (here the one created last).
  await expect.poll(() => hasRelease(page, 'one')).toBe(false);
});
