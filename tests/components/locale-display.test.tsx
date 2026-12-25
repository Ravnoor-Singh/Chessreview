// What a person sees in another language, including while its dictionary is
// still on the way.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildReview } from './fixture';
import type { GameReview, ImportedGameSummary } from '@/lib/types';

const saved = vi.hoisted(() => ({ review: null as GameReview | null }));
let pathname = '/review';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => pathname,
}));
vi.mock('@/hooks/useEngine', () => ({
  useEngine: () => ({ ready: true, error: null, loadProgress: null }),
  getEngineClient: vi.fn(async () => {
    throw new Error('worker died');
  }),
  cancelEngineLoad: vi.fn(),
  createEnginePool: () => null,
  stopEngine: vi.fn(),
}));
vi.mock('@/engine/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/engine/cache')>()),
  getReview: vi.fn(async () => saved.review ?? undefined),
}));

/** Fresh modules: only English is loaded, as on a first visit. */
async function open(locale: 'hi' | 'es', pending?: object) {
  sessionStorage.clear();
  if (pending) sessionStorage.setItem('chess-review:pending', JSON.stringify(pending));
  const { DEFAULT_SETTINGS, useSettingsStore } = await import('@/store/settingsStore');
  useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS, locale } });
  return (await import('@/app/review/page')).default;
}

beforeEach(() => {
  vi.resetModules();
  saved.review = null;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});

describe('review page in Hindi', () => {
  it('says in Hindi why nothing can be shown', async () => {
    const ReviewPage = await open('hi');
    render(<ReviewPage />);
    expect(await screen.findByText(/^कोई गेम नहीं/, {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it('explains a crash in Hindi and keeps the technical detail', async () => {
    const ReviewPage = await open('hi', { pgn: '1. e4 e5 *' });
    render(<ReviewPage />);
    expect(await screen.findByText(/[\u0900-\u097f].*\(worker died\)/)).toBeInTheDocument();
  });

  it('shows a review that was analyzed in English in Hindi', async () => {
    saved.review = buildReview(['e4', 'e5'], [{ classification: 'best' }]);
    saved.review.accuracy.white = 95;
    saved.review.performance = {
      white: { band: 'master', label: 'Master-level play' },
      black: null,
    };
    const ReviewPage = await open('hi', { reviewId: saved.review.id });
    render(<ReviewPage />);
    expect(await screen.findByText(/^मास्टर/)).toBeInTheDocument();
    expect(screen.queryByText('Master-level play')).toBeNull();
    const start = screen.getByRole('button', { name: 'समीक्षा शुरू करें' });
    start.focus();
    fireEvent.click(start);
    // The button that had the focus is gone; the view switch takes it.
    expect(screen.getByRole('button', { name: 'चालें' })).toHaveFocus();
    expect(screen.getAllByText(/e4.*[\u0900-\u097f]/).length).toBeGreaterThan(1);
    expect(document.body).not.toHaveTextContent(/best move/i);
  });
});

it('<html lang> names the language that is on the page, not the one still loading', async () => {
  await open('hi');
  const { default: LocaleSync } = await import('@/i18n/LocaleSync');
  document.documentElement.lang = 'en';
  render(<LocaleSync />);
  expect(document.documentElement.lang).toBe('en');
  await waitFor(() => expect(document.documentElement.lang).toBe('hi'));
});

it.each([
  ['/', 'Revisión de Partidas'],
  ['/settings', 'Ajustes — Chess Review'],
  ['/privacy', 'Privacidad e informes de errores — Chess Review'],
])('gives %s its own title in the chosen language', async (path, title) => {
  pathname = path;
  await open('es');
  const { default: LocaleSync } = await import('@/i18n/LocaleSync');
  render(<LocaleSync />);
  await waitFor(() => expect(document.title).toContain(title));
});

it('names the time class of a recent game', async () => {
  await open('es');
  const { default: RecentGamesPicker } = await import('@/components/input/RecentGamesPicker');
  const game = { id: '1', white: 'A', black: 'B', result: '1-0', date: '2026-01-02', pgn: '' };
  const games = ['rapid', 'daily', 'odds'].map((timeClass, i) => ({
    ...game,
    id: `${i}`,
    timeClass,
  }));
  await act(async () => {
    render(<RecentGamesPicker games={games as ImportedGameSummary[]} onPick={vi.fn()} />);
  });
  const select = within(await screen.findByLabelText('Control de tiempo'));
  expect(select.getByRole('option', { name: 'Rápida' })).toBeInTheDocument();
  expect(select.getByRole('option', { name: 'Diaria' })).toBeInTheDocument();
  expect(select.getByRole('option', { name: 'odds' })).toBeInTheDocument();
});
