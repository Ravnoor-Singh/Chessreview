import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, useSettingsStore } from '@/store/settingsStore';
import { useGameStore } from '@/store/gameStore';
import { buildReview } from './fixture';
import type { GameReview } from '@/lib/types';

// The finished review: one switch between summary and moves, one set of
// navigation buttons, technical details folded away.

const reviewHolder = vi.hoisted(() => ({ review: null as GameReview | null }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));
vi.mock('@/hooks/useEngine', () => ({
  useEngine: () => ({ ready: true, error: null, loadProgress: null }),
  getEngineClient: vi.fn(async () => {
    throw new Error('engine not available in component test');
  }),
  createEnginePool: () => null,
  stopEngine: vi.fn(),
}));
vi.mock('@/engine/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/engine/cache')>()),
  getReview: vi.fn(async () => reviewHolder.review ?? undefined),
  saveReview: vi.fn(async () => undefined),
}));

import ReviewPage from '@/app/review/page';

const button = (name: string | RegExp) => screen.getByRole('button', { name });

beforeEach(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as typeof ResizeObserver;
  useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS } });
  reviewHolder.review = buildReview(['e4', 'e5', 'Nf3', 'Nc6']);
  sessionStorage.setItem(
    'chess-review:pending',
    JSON.stringify({ reviewId: reviewHolder.review.id }),
  );
  render(<ReviewPage />);
  await screen.findByRole('button', { name: 'Start Review' }, { timeout: 10_000 });
});
afterEach(() => {
  useGameStore.getState().reset();
  sessionStorage.clear();
});

describe('review page', () => {
  it('switches between summary and moves, keeping the current move', () => {
    const view = within(screen.getByRole('group', { name: 'Summary or moves' }));
    expect(view.getByRole('button', { name: 'Summary' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(button('Next move'));
    fireEvent.click(view.getByRole('button', { name: 'Moves' }));
    expect(screen.getByRole('listbox', { name: 'Moves' })).toBeInTheDocument();
    expect(useGameStore.getState().currentPly).toBe(1);
    fireEvent.click(view.getByRole('button', { name: 'Summary' }));
    expect(button('Start Review')).toBeInTheDocument();
  });

  it('has one set of navigation buttons, in both views', () => {
    fireEvent.click(button('Start Review'));
    for (const name of ['First move', 'Previous move', 'Next move', 'Last move', 'Flip board'])
      expect(screen.getAllByRole('button', { name })).toHaveLength(1);
  });

  it('names a better move only when it is not the move played', () => {
    const { plies } = reviewHolder.review!;
    Object.assign(plies[1], { classification: 'brilliant', bestMoveSan: 'e4' });
    Object.assign(plies[2], { classification: 'mistake', bestMoveSan: 'c5' });
    fireEvent.click(button('Start Review'));
    expect(screen.getAllByText(/e4 is a brilliant move/i)).not.toHaveLength(0);
    expect(screen.queryByText(/^Best was/)).toBeNull();
    fireEvent.click(button('Next move'));
    expect(screen.getByText(/^Best was/)).toHaveTextContent('Best was c5');
  });

  it('folds the engine details away without losing them', () => {
    const details = screen.getByText('Analysis details').closest('details')!;
    expect(details.open).toBe(false);
    expect(details).toHaveTextContent(/Stockfish/);
    expect(details).toHaveTextContent(/Adaptive presets stop early/);
  });

  it('marks the current move in the points-lost chart', () => {
    fireEvent.click(button('Last move'));
    const chart = within(screen.getByRole('group', { name: 'EPL bars' }));
    const bars = chart.getAllByRole('button');
    expect(bars.map((b) => b.getAttribute('aria-current'))).toEqual([null, null, null, 'true']);
    expect(screen.getByText(/A taller bar is a bigger mistake/)).toBeInTheDocument();
  });

  it('offers a way back while trying own moves', () => {
    fireEvent.click(button('Next move'));
    expect(screen.queryByText('You are trying your own moves.')).toBeNull();
    fireEvent.click(button('Start Review'));
    // act: a move that was not played in the game
    useGameStore.getState().playUserMove('c7c5');
    return screen.findByText('You are trying your own moves.').then(() => {
      expect(button('Promote variation starting with c5')).toBeVisible();
      expect(screen.queryByText('Starting position')).toBeNull();
      fireEvent.click(button('Back to game'));
      expect(screen.queryByText('You are trying your own moves.')).toBeNull();
    });
  });
});
