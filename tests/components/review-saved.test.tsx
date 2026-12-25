import 'fake-indexeddb/auto';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EngineLine, GameReview } from '@/lib/types';
import type { ParsedGameWithPgn } from '@/store/gameStore';

// Which saved review the page reuses, which one it keeps, and what survives a reload.

const h = vi.hoisted(() => ({
  runs: [] as { pgn: string; maxPlies?: number }[],
  /** The live searches: each can be answered by calling it. */
  live: [] as ((lines: EngineLine[]) => void)[],
  deeper: { lines: [] as EngineLine[], stopped: false },
  duringRun: () => {},
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));
vi.mock('@/hooks/useEngine', () => ({
  getEngineClient: vi.fn(async () => ({ analyze: async () => h.deeper })),
  createEnginePool: () => null,
  cancelEngineLoad: vi.fn(),
  stopEngine: vi.fn(),
  useEngine: () => ({ ready: true, error: null, cancelled: false }),
}));
vi.mock('@/analysis/openings', async (original) => ({
  ...(await original<typeof import('@/analysis/openings')>()),
  loadOpeningIndex: vi.fn(async () => new Map()),
}));
vi.mock('@/engine/analyzer', async (original) => ({
  ...(await original<typeof import('@/engine/analyzer')>()),
  LiveSession: class {
    start = (_fen: string, _multiPv: number, onUpdate: (l: EngineLine[], d: number) => void) => {
      h.live.push((lines) => onUpdate(lines, lines[0].depth));
      return new Promise(() => {});
    };
    stop() {}
  },
  analyzeGame: vi.fn(
    async (
      _client: unknown,
      game: ParsedGameWithPgn,
      _meta: unknown,
      opts: { depth: number; multiPv: number; classificationProfile: string; maxPlies?: number },
    ): Promise<GameReview> => {
      h.runs.push({ pgn: game.pgn, maxPlies: opts.maxPlies });
      h.duringRun();
      const { hashString } = await import('@/lib/format');
      const { buildReview } = await import('./fixture');
      const { ANALYSIS_VERSION } = await import('@/lib/constants');
      const review = buildReview(game.moves.slice(0, opts.maxPlies));
      return {
        ...review,
        id: hashString(game.pgn),
        pgn: game.pgn,
        engine: {
          ...review.engine,
          depth: opts.depth,
          multiPv: opts.multiPv,
          profile: opts.classificationProfile,
          version: ANALYSIS_VERSION,
        },
      };
    },
  ),
}));

import { buildReview } from './fixture';
import ReviewPage from '@/app/review/page';
import * as cache from '@/engine/cache';
import { setPendingReview } from '@/lib/startReview';
import { shareUrlForPgn } from '@/lib/export';
import { parsePgn } from '@/parsers/pgn';
import { useAnalysisStore } from '@/store/analysisStore';
import { useGameStore } from '@/store/gameStore';
import { useSettingsStore } from '@/store/settingsStore';

const PGN = '[White "Ann"]\n[Black "Ben"]\n\n1. e4 e5 2. Nf3 Nc6 *';
const LONG = `1. ${Array.from({ length: 52 }, () => 'Nf3 Nf6 Ng1 Ng8').join(' ')} *`;

const open = (pgn: string) => {
  setPendingReview({ pgn });
  return render(<ReviewPage />);
};
const finished = () => screen.findByRole('button', { name: /start review/i });

beforeEach(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as typeof ResizeObserver;
  h.runs.length = 0;
  h.live.length = 0;
  await cache.clearReviews();
  useSettingsStore.getState().update({ depth: 'quick', multiPv: 3, classification: 'balanced' });
});
afterEach(() => {
  vi.restoreAllMocks();
  useGameStore.getState().reset();
  sessionStorage.clear();
  window.location.hash = '';
});

describe('saved reviews', () => {
  it('reopens a saved review made with the same settings, without a new analysis', async () => {
    const first = open(PGN);
    await finished();
    first.unmount();
    open(PGN);
    await finished();
    expect(h.runs).toHaveLength(1);
  });

  it.each([
    ['a greater depth', { depth: 'deep' }],
    ['more engine lines', { multiPv: 5 }],
    ['other label rules', { classification: 'strict' }],
  ] as const)('analyses again when the visitor asks for %s', async (_what, change) => {
    const first = open(PGN);
    await finished();
    first.unmount();
    useSettingsStore.getState().update(change);
    open(PGN);
    await waitFor(() => expect(h.runs).toHaveLength(2));
  });

  /** White is a pawn up until 2. Nf3, which gives 4 pawns away. */
  const saveWithLoss = async (engine: object) => {
    const review = buildReview(['e4', 'e5', 'Nf3', 'Nc6']);
    [100, 100, 100, -300, -300].forEach((cp, i) => (review.plies[i].evalWhiteCp = cp));
    const beginner = { band: 'beginner', label: 'Beginner-level play' } as const;
    const saved: GameReview = {
      ...review,
      id: 'old',
      pgn: PGN,
      accuracy: { white: 90, black: 95 },
      acpl: { white: 300, black: 400 },
      performance: { white: beginner, black: beginner },
      engine: { ...review.engine, ...engine },
    };
    await cache.saveReview(saved);
    setPendingReview({ reviewId: 'old' });
    render(<ReviewPage />);
    await finished();
    return saved;
  };

  it('shows the right average loss and performance for a review of an old version', async () => {
    const saved = await saveWithLoss({});
    const shown = useGameStore.getState().review;
    expect(shown?.acpl).toEqual({ white: 200, black: 0 });
    expect(shown?.performance?.white?.band).toBe('beginner');
    expect(shown?.performance?.black?.band).toBe('master');
    expect(await cache.getReview('old')).toEqual(saved);
  });

  it('leaves the numbers of a current review alone', async () => {
    await saveWithLoss({ version: 2 });
    expect(useGameStore.getState().review?.acpl).toEqual({ white: 300, black: 400 });
  });

  it('a run over the first moves never replaces the review of the whole game', async () => {
    open(LONG);
    await finished();
    fireEvent.change(screen.getByRole('combobox', { name: /analyze/i }), {
      target: { value: '200' },
    });
    await waitFor(() => expect(useGameStore.getState().review?.plies).toHaveLength(201));
    const [saved] = await cache.listReviews();
    expect((await cache.getReview(saved.id))?.plies).toHaveLength(209);
    fireEvent.change(screen.getByRole('combobox', { name: /analyze/i }), {
      target: { value: 'full' },
    });
    await waitFor(() => expect(useGameStore.getState().review?.plies).toHaveLength(209));
  });

  it('says so when the review could not be saved', async () => {
    vi.spyOn(cache, 'saveReview').mockRejectedValue(new Error('quota'));
    open(PGN);
    await finished();
    expect(await screen.findByText(/could not save this review/i)).toBeTruthy();
  });
});

describe('the game in the review page', () => {
  it('is still there after a reload or a return to the page', async () => {
    const first = open(PGN);
    await finished();
    first.unmount();
    useGameStore.getState().reset();
    render(<ReviewPage />);
    await finished();
    expect(useGameStore.getState().parsed?.moves).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
  });

  it('is the shared one when a link is opened after another review', async () => {
    const first = open(PGN);
    await finished();
    first.unmount();
    window.location.hash = new URL(shareUrlForPgn('1. d4 d5 *', 'http://localhost')).hash;
    render(<ReviewPage />);
    await waitFor(() => expect(useGameStore.getState().parsed?.moves).toEqual(['d4', 'd5']));
  });

  it('becomes the promoted variation, which is analysed under its own PGN', async () => {
    open(PGN);
    await finished();
    act(() => {
      useGameStore.getState().goToPly(2);
      useGameStore.getState().playUserMove('f1c4');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Moves' }));
    fireEvent.click(await screen.findByRole('button', { name: /promote variation.*Bc4/i }));
    await waitFor(() => expect(h.runs).toHaveLength(2));
    await waitFor(() => expect(useGameStore.getState().review?.plies).toHaveLength(4));
    expect(h.runs[1].pgn).toMatch(/1\. e4 e5 2\. Bc4 \*/);
    expect(h.runs[1].pgn).toContain('[White "Ann"]');
    expect(await cache.listReviews()).toHaveLength(2);
  });
});

describe('the engine panel', () => {
  const line = (pv: string[], scoreCp = 30, depth = 12): EngineLine => ({
    multipv: 1,
    depth,
    scoreCp,
    pv,
  });
  const panel = () => within(screen.getByRole('region', { name: 'Engine lines' }));
  const showMoves = async (pgn: string) => {
    open(pgn);
    await finished();
    act(() => {
      const { review, setReview } = useGameStore.getState();
      const plies = review!.plies.map((p) => ({ ...p, depth: 12, lines: [line(['g1f3'])] }));
      setReview({ ...review!, plies });
    });
    fireEvent.click(await finished());
    fireEvent.click(await screen.findByRole('button', { name: 'Explain' }));
  };

  it('keeps its lines while one of them is previewed on the board', async () => {
    await showMoves('1. e4 e5 *');
    act(() => useGameStore.getState().goToPly(2));
    fireEvent.click(await panel().findByRole('button', { name: 'Nf3' }));
    expect(useGameStore.getState().previewUci).toEqual(['g1f3']);
    expect(panel().getByRole('button', { name: 'Nf3' })).toBeInTheDocument();
  });

  it('never shows the lines of the position before', async () => {
    await showMoves('1. e4 e5 *');
    act(() => useGameStore.getState().goToPly(2));
    act(() => void useGameStore.getState().playUserMove('g1f3'));
    await waitFor(() => expect(h.live).toHaveLength(1));
    act(() => h.live[0]([line(['b8c6'])]));
    expect(panel().getByRole('button', { name: 'Nc6' })).toBeInTheDocument();
    act(() => void useGameStore.getState().playUserMove('b8c6'));
    expect(panel().queryAllByRole('button')).toHaveLength(0);
  });

  it('redraws a few times a second, not with every line of the engine', async () => {
    await showMoves('1. e4 e5 *');
    act(() => useGameStore.getState().goToPly(2));
    act(() => void useGameStore.getState().playUserMove('g1f3'));
    await waitFor(() => expect(h.live).toHaveLength(1));
    let changes = 0;
    const off = useAnalysisStore.subscribe(() => changes++);
    act(() => {
      for (let depth = 1; depth <= 50; depth++) h.live[0]([line(['b8c6'], 20, depth)]);
    });
    off();
    expect(changes).toBeGreaterThan(0);
    expect(changes).toBeLessThan(5);
  });

  it('gives the result of a mate on the board, not 0.0', async () => {
    await showMoves('1. f3 e5 2. g4 a6 *');
    act(() => useGameStore.getState().goToPly(3));
    act(() => void useGameStore.getState().playUserMove('d8h4'));
    expect((await screen.findAllByText('0-1')).length).toBeGreaterThan(0);
  });

  it('ignores a deeper look that was cut short', async () => {
    await showMoves('1. e4 e5 *');
    act(() => useGameStore.getState().goToPly(2));
    for (const [depth, stopped, shown] of [
      [20, true, 'Nf3'],
      [9, false, 'Nf3'],
      [24, false, 'Bc4'],
    ] as const) {
      h.deeper = { lines: [line(['f1c4'], 40, depth)], stopped };
      await act(async () => fireEvent.click(screen.getByRole('button', { name: /deeper/i })));
      expect(panel().getByRole('button', { name: shown })).toBeInTheDocument();
    }
  });
});

describe('retrying a move', () => {
  const store = () => useGameStore.getState();

  it('ends when the visitor goes to another move, and then the board plays moves again', () => {
    store().loadParsed(parsePgn(PGN)[0]);
    store().goToPly(2);
    store().setRetry({ basePly: 2, verdict: 'waiting' });
    store().goToPly(2);
    expect(store().retry).not.toBeNull();
    store().step(1);
    expect(store().retry).toBeNull();
  });

  it('ends when the visitor opens a variation', () => {
    store().loadParsed(parsePgn(PGN)[0]);
    store().goToPly(2);
    store().playUserMove('g1f3');
    const { id } = store().variations[0];
    store().goToPly(2);
    store().setRetry({ basePly: 2, verdict: 'waiting' });
    store().selectVariationNode(id);
    expect(store().explore).toEqual({ basePly: 2, chain: [id] });
    expect(store().retry).toBeNull();
    store().deleteVariation(id);
    expect(store().variations).toEqual([]);
  });
});

describe('an engine that crashed while others finished the game', () => {
  it('is loaded again, so the engine panel works', async () => {
    const { getEngineClient } = await import('@/hooks/useEngine');
    h.duringRun = () => useAnalysisStore.getState().setEngineError(new Error('out of memory'));
    vi.mocked(getEngineClient).mockClear();
    open(PGN);
    await finished();
    expect(getEngineClient).toHaveBeenCalledTimes(2);
    h.duringRun = () => {};
    useAnalysisStore.getState().setEngineError(null);
  });
});

describe('leaving the page', () => {
  it('stops the engine', async () => {
    const { stopEngine } = await import('@/hooks/useEngine');
    const page = open(PGN);
    await finished();
    vi.mocked(stopEngine).mockClear();
    page.unmount();
    expect(stopEngine).toHaveBeenCalled();
  });
});

describe('the move filter', () => {
  it('can be removed next to the moves it dims', async () => {
    open(PGN);
    fireEvent.click(await finished());
    act(() => useGameStore.getState().setFilterClass('blunder'));
    fireEvent.click(screen.getByRole('button', { name: 'Show all moves' }));
    expect(useGameStore.getState().filterClass).toBeNull();
  });
});
