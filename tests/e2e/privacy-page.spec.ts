import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('privacy page: reachable from home, accessible, own title', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Privacy and error reports' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy');
  await expect(page).toHaveTitle('Privacy and error reports — Chess Review');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('delete everything leaves nothing of the visitor behind', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.evaluate(async () => {
    localStorage.setItem('chess-review:chesscom-username', 'someone');
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('chess-review');
      open.onerror = () => reject(open.error);
      open.onupgradeneeded = () => {
        for (const store of ['positions', 'reviews']) {
          if (!open.result.objectStoreNames.contains(store)) {
            open.result.createObjectStore(store, { keyPath: store === 'reviews' ? 'id' : 'key' });
          }
        }
      };
      open.onsuccess = () => {
        const tx = open.result.transaction('reviews', 'readwrite');
        tx.objectStore('reviews').put({ id: 'x', createdAt: 1, headers: {}, pgn: '1. e4' });
        tx.oncomplete = () => {
          open.result.close();
          resolve();
        };
      };
    });
  });
  await page.goto('/privacy');
  // An empty page in place of the home page, which would store things again.
  await page.route('**/', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>empty</title>' }),
  );
  await page.getByRole('button', { name: 'Delete everything on this device' }).click();
  await page.getByRole('button', { name: 'Click again to delete everything' }).click();
  await expect(page).toHaveTitle('empty');
  expect(
    await page.evaluate(async () => {
      const reviews = await new Promise<number>((resolve) => {
        const open = indexedDB.open('chess-review');
        open.onsuccess = () => {
          const count = open.result.transaction('reviews').objectStore('reviews').count();
          count.onsuccess = () => {
            open.result.close();
            resolve(count.result);
          };
        };
      });
      return {
        reviews,
        username: localStorage.getItem('chess-review:chesscom-username'),
        caches: (await caches.keys()).length,
        workers: (await navigator.serviceWorker.getRegistrations()).length,
      };
    }),
  ).toEqual({ reviews: 0, username: null, caches: 0, workers: 0 });
});

test('an uncaught error is reported without its message', async ({ page }) => {
  const reports: string[] = [];
  await page.route('**/api/problems', async (route) => {
    reports.push(route.request().postData() ?? '');
    await route.fulfill({ status: 204 });
  });
  await page.goto('/privacy');
  await expect(page.getByLabel('Technical details')).toContainText('Browser: Chrome');
  // The stack has to name one of the page's own files, as a real one does.
  await page.evaluate(() => {
    const file = performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .find((name) => name.includes('/_next/static/chunks/'));
    const error = new TypeError('1. e4 e5 private game');
    error.stack = `TypeError: 1. e4 e5 private game\n    at f (${file}:1:2)`;
    window.dispatchEvent(new ErrorEvent('error', { error }));
    window.dispatchEvent(new ErrorEvent('error', { error: new Error('of an extension') }));
  });
  await expect.poll(() => reports.length).toBe(1);
  expect(JSON.parse(reports[0])).toMatchObject({ code: 'page/error', name: 'TypeError' });
  expect(reports[0]).not.toContain('private game');
});
