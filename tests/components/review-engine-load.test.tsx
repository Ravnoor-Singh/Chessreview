import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAnalysisStore } from '@/store/analysisStore';
import { useGameStore } from '@/store/gameStore';
import { ANALYSIS_VERSION } from '@/lib/constants';
import { buildReview } from './fixture';
import type { GameReview } from '@/lib/types';

// When the review page loads the engine, and what the user can do about it.

const h = vi.hoisted(() => ({
  review: null as unknown,
  clients: [] as {
    loadSignal: AbortSignal | null;
    onLoadProgress: ((pct: number | null, total: number | null) => void) | null;
    fail: (e: Error) => void;
    ready: (mode?: string) => void;
    terminated: boolean;
    crash: (r: object) => void;
  }[],
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));
vi.mock('@/engine/stockfish.worker', () => ({
  StockfishClient: class {
    loadSignal: AbortSignal | null = null;
    onLoadProgress = null;
    fail!: (e: Error) => void;
    ready!: (mode?: string) => void;
    terminated = false;
    terminate() {
      this.terminated = true;
    }
    constructor() {
      h.clients.push(this as never);
    }
    crash: (r: object) => void = () => {};
    on(cb: (r: object) => void) {
      this.crash = cb;
    }
    stop() {}
    newGame = async () => {};
    analyze = () => new Promise(() => {}); // searches never finish here
    init() {
      return new Promise((resolve, reject) => {
        this.ready = (mode = 'multi') => resolve({ engineName: 'Fake', mode });
        this.fail = reject;
        this.loadSignal?.addEventListener('abort', () => reject(this.loadSignal!.reason));
      });
    }
  },
}));
vi.mock('@/engine/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/engine/cache')>()),
  getReview: vi.fn(async () => (h.review as GameReview) ?? undefined),
}));

import ReviewPage from '@/app/review/page';

const open = (pending: object) => {
  window.sessionStorage.setItem('chess-review:pending', JSON.stringify(pending));
  return render(<ReviewPage />);
};

beforeEach(() => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as typeof ResizeObserver;
  h.review = null;
  h.clients.length = 0;
});
afterEach(async () => {
  // Fail pending loads and crash ready engines, so the next test starts without an engine.
  await act(async () =>
    h.clients.forEach((c) => {
      c.fail(new Error('test over'));
      c.crash({ type: 'error', message: 'test over' });
    }),
  );
  useGameStore.getState().reset();
  useAnalysisStore.setState({ engineError: null, engineLoadProgress: null });
  window.sessionStorage.clear();
});

describe('review page engine loading', () => {
  it('does not download the engine to show a saved review', async () => {
    h.review = buildReview(['e4', 'e5', 'Nf3']);
    open({ reviewId: 'saved' });
    await screen.findByRole('button', { name: /start review/i });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.pointerDown(window);
    expect(h.clients).toHaveLength(0);
    // Leaving the game's own moves needs live analysis.
    act(() => void useGameStore.getState().playUserMove('a7a6'));
    await waitFor(() => expect(h.clients).toHaveLength(1));
  });

  it('shows the real problem, not an engine failure left from an earlier page', async () => {
    useAnalysisStore.setState({ engineError: new Error('old failure') });
    render(<ReviewPage />);
    await screen.findByText('Could not start the review');
    expect(screen.queryByText(/old failure/)).toBeNull();
  });

  it('does not download the engine when there is no game', async () => {
    render(<ReviewPage />);
    await screen.findByText('Could not start the review');
    fireEvent.pointerDown(window);
    expect(h.clients).toHaveLength(0);
  });

  it('shows the download size, stops it on request, and can start over', async () => {
    open({ pgn: '1. e4 e5 2. Nf3 *' });
    await waitFor(() => expect(h.clients).toHaveLength(1));
    act(() => h.clients[0].onLoadProgress!(40, 99_000_000));
    expect(screen.getByText(/Downloading the chess engine/).textContent).toMatch(/MB\): 40%/);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel analysis' }));
    expect(h.clients[0].loadSignal!.aborted).toBe(true);
    await screen.findByText('Analysis stopped.');
    expect(h.clients).toHaveLength(1); // cancelling must not start another load

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(h.clients).toHaveLength(2));
    expect(h.clients[1].loadSignal!.aborted).toBe(false);
  });

  it('offers another try when the engine fails to load', async () => {
    open({ pgn: '1. e4 e5 2. Nf3 *' });
    await waitFor(() => expect(h.clients).toHaveLength(1));
    await act(async () => h.clients[0].fail(new Error('offline')));
    await screen.findByText('Could not start the review');
    expect(screen.getAllByText(/offline/)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(h.clients).toHaveLength(2));
    expect(screen.queryByText('Could not start the review')).toBeNull();
  });

  it('closes the extra engines when the analysis ends', async () => {
    open({ pgn: '1. e4 e5 *' });
    await waitFor(() => expect(h.clients).toHaveLength(1));
    await act(async () => h.clients[0].ready('single'));
    // One shared engine plus at least one pool engine.
    await waitFor(() => expect(h.clients.length).toBeGreaterThan(1));
    const extra = h.clients.slice(1);
    await act(async () => extra.forEach((c) => c.ready('single')));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel analysis' }));
    await waitFor(() => expect(extra.every((c) => c.terminated)).toBe(true));
    expect(h.clients[0].terminated).toBe(false);
  });

  it('starting twice leaves only one run’s engines alive', async () => {
    open({ pgn: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *' });
    await waitFor(() => expect(h.clients).toHaveLength(1));
    await act(async () => h.clients[0].ready('single'));
    await waitFor(() => expect(h.clients.length).toBeGreaterThan(1));
    const onePool = h.clients.length - 1;
    await act(async () => h.clients.slice(1).forEach((c) => c.ready('single')));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel analysis' }));
    const again = await screen.findByRole('button', { name: 'Try again' });
    fireEvent.click(again);
    fireEvent.click(again);
    await waitFor(() => expect(h.clients.length).toBeGreaterThan(1 + onePool));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
      h.clients.slice(1).forEach((c) => c.ready('single'));
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(h.clients.slice(1).filter((c) => !c.terminated)).toHaveLength(onePool);
  });

  it('switching to a saved review ends a running analysis', async () => {
    open({ pgn: '1. e4 e5 *' });
    await waitFor(() => expect(useGameStore.getState().analyzing).toBe(true));
    const saved = buildReview(['e4', 'e5']);
    h.review = {
      ...saved,
      pgn: useGameStore.getState().parsed!.pgn,
      engine: {
        ...saved.engine,
        multiPv: 5,
        depth: 22,
        profile: 'balanced',
        version: ANALYSIS_VERSION,
      },
    };
    fireEvent.click(screen.getByRole('button', { name: 'Cancel analysis' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    useGameStore.getState().setAnalyzing(true); // still running when the saved one opens
    await waitFor(() => expect(useGameStore.getState().review).not.toBeNull());
    expect(useGameStore.getState().analyzing).toBe(false);
  });

  it('a run left behind does not end the next page’s analysis', async () => {
    const first = open({ pgn: '1. e4 e5 *' });
    await waitFor(() => expect(h.clients).toHaveLength(1));
    first.unmount();
    open({ pgn: '1. d4 d5 *' });
    await waitFor(() => expect(useGameStore.getState().analyzing).toBe(true));
    const states: boolean[] = [];
    const off = useGameStore.subscribe((s) => states.push(s.analyzing));
    await act(async () => {
      h.clients[0].ready();
      await new Promise((r) => setTimeout(r, 50));
    });
    off();
    expect(useGameStore.getState().analyzing).toBe(true);
    expect(states).not.toContain(false);
  });
});
