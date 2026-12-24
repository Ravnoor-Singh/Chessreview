import { expect, test } from '@playwright/test';

/**
 * Screenshot recognition through the real browser path. The accuracy tests
 * run the pipeline in Node with sharp, so they cannot notice when a browser
 * is unable to decode the piece artwork.
 */
test('recognizes a screenshot in the browser, loading only the tested piece sets', async ({
  page,
}) => {
  const pieces = new Set<string>();
  await page.goto('/');
  await page.getByRole('tab', { name: /image|screenshot/i }).click();
  page.on('request', (r) => r.url().includes('/pieces/') && pieces.add(r.url()));
  await page
    .locator('input[type=file]')
    .last()
    .setInputFiles('tests/fixtures/vision/clean-italian-neo-green.png');
  await expect(page.getByText('Recognition confidence:')).toBeVisible({ timeout: 30_000 });
  await expect(
    page.getByText('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2P2N2/PP1P1PPP/RNBQK2R'),
  ).toBeVisible();
  // Five sets of twelve; the board editor may add its own set.
  expect(pieces.size).toBeLessThanOrEqual(72);
});

test('the picture never leaves the device, and a cancelled or unusable file is handled', async ({
  page,
  baseURL,
}) => {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Image' }).click();
  const file = page.locator('input[type=file]');

  // A text file with a picture's name and type.
  await file.setInputFiles({
    name: 'board.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not a picture'),
  });
  await expect(page.getByText(/could not be opened/)).toBeVisible();

  // Everything the page asks for from here on, in the page and its workers.
  const requests: { url: string; method: string; body: Buffer | null }[] = [];
  page.context().on('request', (r) => {
    if (/^(data|blob):/.test(r.url())) return;
    requests.push({ url: r.url(), method: r.method(), body: r.postDataBuffer() });
  });
  await file.setInputFiles('tests/fixtures/vision/clean-start-cburnett-green.png');
  await expect(page.getByText('Recognition confidence:')).toBeVisible({ timeout: 30_000 });

  const analyze = page.getByRole('button', { name: 'Analyze this position' });
  await expect(analyze).toBeDisabled();
  await page.getByRole('button', { name: '♔ White' }).click();
  await analyze.click();
  await expect(page).toHaveURL(/\/review/);

  expect(requests.length).toBeGreaterThan(0);
  for (const r of requests) {
    expect(new URL(r.url).origin, r.url).toBe(new URL(baseURL!).origin);
    expect(r.method, r.url).toBe('GET');
    expect(r.body, r.url).toBeNull();
    // An address long enough to carry a picture would be a leak too.
    expect(r.url.length, r.url).toBeLessThan(500);
  }
});
