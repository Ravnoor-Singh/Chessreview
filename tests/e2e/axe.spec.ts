import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Accessibility gate (Round 2, Prompt 5): axe-core over the three primary
 * surfaces — the home/import page, the home page with the settings drawer
 * open, and a completed review (seeded exactly like visual.spec.ts, no
 * engine run). The bar is ZERO axe violations; any new violation fails
 * this spec and must be fixed in the app or consciously scoped out here
 * with a written reason.
 */

const reviewFixture = JSON.parse(
  readFileSync(join(__dirname, '..', 'fixtures', 'visual-review.json'), 'utf8'),
) as { id: string };

async function expectNoViolations(
  page: Page,
  label: string,
  opts?: { disableRules?: string[] },
): Promise<void> {
  // Colors fade for a moment after the theme settles; audit the end state.
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => !(a instanceof CSSTransition)),
  );
  // target-size (24 px, WCAG 2.2) is off by default in axe.
  const rules: Record<string, { enabled: boolean }> = { 'target-size': { enabled: true } };
  for (const id of opts?.disableRules ?? []) rules[id] = { enabled: false };
  const results = await new AxeBuilder({ page }).options({ rules }).analyze();
  const summary = results.violations.map(
    (v) => `${v.id} (${v.impact}) on ${v.nodes.length} node(s): ${v.nodes[0]?.target}`,
  );
  expect(summary, `axe violations on ${label}`).toEqual([]);
}

/**
 * The summary also has the loss chart: one bar per move, so a long game makes
 * bars narrower than 24 px. Every bar's move is in the move list at full size,
 * and the chart is one Tab stop with arrow keys (WCAG 2.5.8, "equivalent").
 */
const SUMMARY_EXCEPTIONS = ['label-content-name-mismatch', 'target-size'];

async function seedReview(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(async (review) => {
    await new Promise<void>((resolve, reject) => {
      const req = window.indexedDB.open('chess-review', 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('positions'))
          db.createObjectStore('positions', { keyPath: 'key' });
        if (!db.objectStoreNames.contains('reviews'))
          db.createObjectStore('reviews', { keyPath: 'id' });
      };
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction('reviews', 'readwrite');
        tx.objectStore('reviews').put(review);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
    });
    window.sessionStorage.setItem(
      'chess-review:pending',
      JSON.stringify({ reviewId: (review as { id: string }).id }),
    );
  }, reviewFixture);
  await page.goto('/review');
  await expect(page.getByRole('heading', { name: 'Game Review' })).toBeVisible();
  await expect(page.getByRole('button', { name: /start review/i })).toBeVisible({
    timeout: 30_000,
  });
}

test.describe('axe accessibility gate', () => {
  test('home / import page has zero violations', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /grandmaster/i }).first()).toBeVisible();
    await expectNoViolations(page, 'home');
  });

  test('home with settings drawer open has zero violations', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('button', { name: /settings/i })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectNoViolations(page, 'home + settings drawer');
  });

  test('completed review summary has zero violations', async ({ page }) => {
    await seedReview(page);
    // Scoped exception (documented, Round 2 Prompt 5): axe's
    // label-content-name-mismatch fires on the 8 board squares that carry
    // a coordinate glyph ("8", "a", …) — the glyph is the square's own
    // name rendered decoratively (aria-hidden) inside the square button,
    // and the accessible name already LEADS with that square ("a8, black
    // rook"). The rule's voice-control intent is met by the name itself;
    // every other rule stays at zero tolerance, and the board's full
    // keyboard/ARIA model (Prompt 6) re-audits this surface.
    await expectNoViolations(page, 'review summary', { disableRules: SUMMARY_EXCEPTIONS });
  });

  test('settings page has no axe violations', async ({ page }) => {
    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await expectNoViolations(page, 'settings page');
  });
});

for (const width of [360, 1280]) {
  test(`import errors, dialogs and the empty review are axe clean at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    const review = page.getByRole('button', { name: /^review$/i });
    const tab = (name: string) => page.getByRole('tab', { name }).click();

    await page.getByLabel('PGN text').fill('hello world');
    await review.click();
    await expect(page.getByLabel('PGN text')).toHaveAccessibleDescription(/Failed to parse PGN/);
    await expectNoViolations(page, 'PGN error');

    await tab('FEN');
    await page.getByLabel('FEN position').fill('bad fen');
    await expectNoViolations(page, 'FEN error');
    await page.getByRole('button', { name: /open board editor/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectNoViolations(page, 'board editor', {
      disableRules: ['label-content-name-mismatch'], // coordinate letters, as on the board
    });
    await page.keyboard.press('Escape');

    await tab('Link / Username');
    await page.getByLabel('Game link or username').fill('https://www.chess.com/game/live/1');
    await review.click();
    await expect(page.getByTestId('chesscom-username-prompt')).toBeVisible();
    await expectNoViolations(page, 'username prompt');

    await tab('Image');
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
    await expect(page.locator('main').getByRole('alert')).toBeVisible();
    await expectNoViolations(page, 'image error');

    await page.goto('/review');
    await expect(page.getByText('Could not start the review')).toBeVisible();
    await expectNoViolations(page, 'review without a game');
  });
}

test('nothing in the review panel is cut off at 200% text size on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await seedReview(page);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  const cut = () =>
    page.evaluate(() => {
      const right = document.querySelector('aside')!.getBoundingClientRect().right;
      return [...document.querySelectorAll('aside button:not([role="option"])')]
        .filter((b) => b.getBoundingClientRect().right > right + 1)
        .map((b) => b.textContent);
    });
  expect(await cut()).toEqual([]);
  await page.getByRole('button', { name: /start review/i }).click();
  const moves = page.getByRole('listbox', { name: 'Moves' });
  await expect(moves).toBeVisible();
  expect(await cut()).toEqual([]);
  // The two move columns scroll sideways inside the list; Black's are reachable.
  const blackMove = moves.getByRole('option').nth(1);
  await blackMove.evaluate((el) => el.scrollIntoView({ inline: 'end', block: 'nearest' }));
  await expect(blackMove).toBeInViewport({ ratio: 0.99 });
});

test('the main journey works with the keyboard alone', async ({ page }) => {
  const focused = page.locator(':focus');
  const tabTo = async (name: string | RegExp, role: 'button' | 'listbox' = 'button') => {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      if (await page.getByRole(role, { name }).and(focused).count()) return;
    }
    throw new Error(`Tab never reached ${name}`);
  };

  // Settings open, keep the focus inside, close with Escape and give it back.
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /grandmaster/i })).toBeVisible();
  await tabTo('Settings');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    await expect(page.getByRole('dialog').locator(':focus')).toHaveCount(1);
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused();

  // Summary → moves → a move, read out by the live region.
  await seedReview(page);
  await tabTo(/start review/i);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Moves' })).toBeFocused();
  await tabTo('Moves', 'listbox');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(focused).toHaveAttribute('aria-activedescendant', 'move-3');
  await expect(page.locator('div.sr-only[aria-live="polite"]').last()).toContainText(/Move \d+/);
});

/** Both themes, on a phone and on a wide screen, including the Moves view. */
for (const theme of ['light', 'dark'] as const) {
  for (const width of [360, 1280]) {
    test(`home, review and not-found are axe clean in ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.addInitScript((t) => {
        window.localStorage.setItem(
          'chess-review-settings',
          JSON.stringify({ state: { settings: { theme: t } }, version: 0 }),
        );
      }, theme);
      await seedReview(page);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const board = { disableRules: ['label-content-name-mismatch'] };
      await expectNoViolations(page, `summary ${theme}`, { disableRules: SUMMARY_EXCEPTIONS });
      await page.getByRole('button', { name: /start review/i }).click();
      await expect(page.getByRole('listbox', { name: 'Moves' })).toBeVisible();
      await page.getByRole('button', { name: 'Next move' }).click();
      await expectNoViolations(page, `moves ${theme}`, board);
      await page.goto('/');
      await expect(page.getByRole('heading', { name: /grandmaster/i })).toBeVisible();
      await expectNoViolations(page, `home ${theme}`);
      await page.goto('/no-such-page');
      await expectNoViolations(page, `not found ${theme}`);
    });
  }
}

/**
 * Stage C extension: axe over /settings in ALL FOUR locales, walking
 * every Board & Pieces tab and the Sounds/Accessibility sections, so a
 * localized label can never reintroduce a violation unnoticed (the
 * Stage A pass only covered the English landing view). Navigation is
 * by role + index, so the test itself is locale-independent.
 */
test.describe('settings page — all locales', () => {
  async function seedLocale(page: Page, locale: string): Promise<void> {
    await page.addInitScript((l) => {
      window.localStorage.setItem(
        'chess-review-settings',
        JSON.stringify({ state: { settings: { locale: l } }, version: 0 }),
      );
    }, locale);
  }

  for (const locale of ['en', 'hi', 'es', 'pa'] as const) {
    test(`axe clean in ${locale} across tabs and sections`, async ({ page }) => {
      await seedLocale(page, locale);
      await page.goto('/settings');
      const tabs = page.getByRole('tab');
      await expect(tabs).toHaveCount(4);
      // Boards tab (default view).
      await expectNoViolations(page, `settings boards (${locale})`);
      // Pieces, then Background tabs.
      await tabs.nth(1).click();
      await expectNoViolations(page, `settings pieces (${locale})`);
      await tabs.nth(2).click();
      await expectNoViolations(page, `settings background (${locale})`);
      // Presets tab. Scoped exception (documented in Stage B): the
      // preset cards' MiniPreview renders aria-hidden coordinate
      // glyphs that axe counts as visible text inside the card's
      // accessible name; the name itself is the visible preset name,
      // so the rule's intent is met — same class as the review-board
      // exception above.
      await tabs.nth(3).click();
      await expectNoViolations(page, `settings presets (${locale})`, {
        disableRules: ['label-content-name-mismatch'],
      });
      // Sections: Sounds (index 3) and Accessibility (index 4).
      const navButtons = page.locator('nav').getByRole('button');
      await navButtons.nth(3).click();
      await expectNoViolations(page, `settings sounds (${locale})`);
      await navButtons.nth(4).click();
      await expectNoViolations(page, `settings accessibility (${locale})`);
    });
  }
});
