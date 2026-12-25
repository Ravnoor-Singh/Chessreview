// The IndexedDB-backed half of src/engine/cache.ts, exercised against
// fake-indexeddb (installed before the cache module loads). In plain Node
// these functions all fall into their catch branches (that behavior is
// covered incidentally by the analyzer suites); here the real storage
// paths run: put/get round trips, the depth-reuse scan, review storage.
import 'fake-indexeddb/auto';
import { deleteDB, openDB } from 'idb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EngineLine, GameReview } from '@/lib/types';
import { ANALYSIS_VERSION } from '@/lib/constants';
import {
  canReuseReview,
  clearPositionCache,
  deleteReview,
  getCacheStats,
  getCachedPosition,
  getCachedPositionForRequest,
  getReview,
  getReviewStats,
  listReviews,
  positionKeyV2,
  putCachedPosition,
  saveReview,
} from '@/engine/cache';
import { analyzeGame } from '@/engine/analyzer';
import { EnginePool } from '@/engine/pool';
import type { StockfishClient } from '@/engine/stockfish.worker';
import { parsePgn } from '@/parsers/pgn';

const FEN_A = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const FEN_B = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';

function line(depth: number, scoreCp = 25): EngineLine {
  return { multipv: 1, depth, scoreCp, pv: ['e7e5'] };
}

function fakeReview(id: string, createdAt: number): GameReview {
  return {
    id,
    pgn: '1. e4 e5 *',
    headers: { White: 'Alice', Black: 'Bob', Result: '*', Date: '2026.11.01' },
    createdAt,
  } as unknown as GameReview;
}

beforeEach(async () => {
  await clearPositionCache();
  for (const r of await listReviews()) await deleteReview(r.id);
});

describe('position cache (real IndexedDB)', () => {
  it('round-trips a stored position entry', async () => {
    const key = positionKeyV2(FEN_A, 18, 3, 'sf19', 'standard');
    await putCachedPosition(key, [line(18)], 18, 'Stockfish 19');
    const got = await getCachedPosition(key);
    expect(got?.depth).toBe(18);
    expect(got?.lines[0]?.pv).toEqual(['e7e5']);
    expect(got?.engine).toBe('Stockfish 19');
    expect(await getCachedPosition('v2|missing|d18')).toBeUndefined();
  });

  it('serves the shallowest sufficient depth for a request, per profile/engine', async () => {
    await putCachedPosition(positionKeyV2(FEN_A, 12, 3, 'sf19', 'standard'), [line(12)], 12, 'sf');
    await putCachedPosition(positionKeyV2(FEN_A, 18, 3, 'sf19', 'standard'), [line(18)], 18, 'sf');
    await putCachedPosition(positionKeyV2(FEN_A, 22, 3, 'sf19', 'standard'), [line(22)], 22, 'sf');

    // Requested 14 -> the depth-18 entry is the shallowest that serves.
    const served = await getCachedPositionForRequest(FEN_A, 3, 'sf19', 'standard', 14);
    expect(served?.depth).toBe(18);
    // Requested 23 -> nothing is deep enough.
    expect(await getCachedPositionForRequest(FEN_A, 3, 'sf19', 'standard', 23)).toBeUndefined();
    // Different profile or engine version must not hit.
    expect(await getCachedPositionForRequest(FEN_A, 3, 'sf19', 'deep', 10)).toBeUndefined();
    expect(await getCachedPositionForRequest(FEN_A, 3, 'sf18', 'standard', 10)).toBeUndefined();
    // Unknown position -> undefined, not an error.
    expect(await getCachedPositionForRequest(FEN_B, 3, 'sf19', 'standard', 10)).toBeUndefined();
  });

  it('keeps repetition-tagged entries separate from untagged ones', async () => {
    await putCachedPosition(
      positionKeyV2(FEN_A, 18, 3, 'sf19', 'standard', '2'),
      [line(18, 0)],
      18,
      'sf',
    );
    // The untagged request must not see the rep-tagged entry, and vice versa.
    expect(await getCachedPositionForRequest(FEN_A, 3, 'sf19', 'standard', 10)).toBeUndefined();
    const tagged = await getCachedPositionForRequest(FEN_A, 3, 'sf19', 'standard', 10, '2');
    expect(tagged?.lines[0]?.scoreCp).toBe(0);
  });

  it('evicts the oldest entries once the cache exceeds CACHE_MAX_ENTRIES', async () => {
    // Seed CACHE_MAX_ENTRIES + 5 entries directly (bypassing the
    // one-by-one put path), oldest first, then one real put must evict
    // the overflow, oldest first.
    const { CACHE_MAX_ENTRIES } = await import('@/lib/constants');
    const db = await openDB('chess-review', 2);
    const tx = db.transaction('positions', 'readwrite');
    for (let i = 0; i < CACHE_MAX_ENTRIES + 5; i++) {
      void tx.store.put({
        key: `seed-${String(i).padStart(6, '0')}`,
        lines: [line(10)],
        depth: 10,
        engine: 'seed',
        ts: i,
      });
    }
    await tx.done;
    db.close();

    await putCachedPosition(positionKeyV2(FEN_A, 18, 3, 'sf19', 'standard'), [line(18)], 18, 'sf');
    const stats = await getCacheStats();
    // A tenth more than needed: the next few hundred writes need no cleaning.
    expect(stats.count).toBe(CACHE_MAX_ENTRIES * 0.9);
    expect(await getCachedPosition('seed-000000')).toBeUndefined();
    expect(await getCachedPosition('seed-005005')).toBeUndefined();
    expect(await getCachedPosition('seed-005006')).toBeDefined();
  }, 120_000);

  it('reports cache stats and clears on demand', async () => {
    await putCachedPosition(positionKeyV2(FEN_A, 18, 3, 'sf19', 'standard'), [line(18)], 18, 'sf');
    await putCachedPosition(positionKeyV2(FEN_B, 18, 3, 'sf19', 'standard'), [line(18)], 18, 'sf');
    const stats = await getCacheStats();
    expect(stats.count).toBe(2);
    expect(stats.approxBytes).toBeGreaterThan(0);
    await clearPositionCache();
    expect((await getCacheStats()).count).toBe(0);
  });
});

describe('review storage (real IndexedDB)', () => {
  it('saves, reads, lists (newest first) and deletes reviews', async () => {
    await saveReview(fakeReview('rev-old', 1000));
    await saveReview(fakeReview('rev-new', 2000));

    const got = await getReview('rev-old');
    expect(got?.headers.White).toBe('Alice');
    expect(await getReview('rev-missing')).toBeUndefined();

    const list = await listReviews();
    expect(list.map((r) => r.id)).toEqual(['rev-new', 'rev-old']);
    expect(list[0]).toMatchObject({
      white: 'Alice',
      black: 'Bob',
      result: '*',
      date: '2026.11.01',
    });

    const stats = await getReviewStats();
    expect(stats.count).toBe(2);
    expect(stats.approxBytes).toBeGreaterThan(0);

    await deleteReview('rev-old');
    expect((await listReviews()).map((r) => r.id)).toEqual(['rev-new']);
  });

  it('applies header defaults in summaries when headers are sparse', async () => {
    const sparse = fakeReview('rev-sparse', 500);
    (sparse as { headers: Record<string, string> }).headers = {};
    await saveReview(sparse);
    const list = await listReviews();
    expect(list[0]).toMatchObject({ white: 'White', black: 'Black', result: '*', date: '' });
  });
});

describe('canReuseReview', () => {
  const game = { pgn: '1. e4 e5 *', fens: ['a', 'b', 'c'] };
  const wanted = { depth: 18, multiPv: 3, profile: 'balanced' };
  const engine = { depth: 18, multiPv: 3, profile: 'balanced', version: ANALYSIS_VERSION };
  const saved = (over: object = {}, made: object = {}) =>
    ({ pgn: game.pgn, plies: [1, 2, 3], engine: { ...engine, ...made }, ...over }) as never;

  it('accepts the same request, or a review that is deeper or has more lines', () => {
    expect(canReuseReview(saved(), game, wanted)).toBe(true);
    expect(canReuseReview(saved({}, { depth: 22, multiPv: 5 }), game, wanted)).toBe(true);
  });

  it.each([
    ['a shallower one', {}, { depth: 14 }],
    ['fewer lines', {}, { multiPv: 1 }],
    ['other label rules', {}, { profile: 'strict' }],
    ['an older analysis', {}, { version: undefined }],
    ['only the first moves', { plies: [1, 2] }, {}],
    ['another game with the same hash', { pgn: '1. d4 *' }, {}],
    ['a damaged entry', { engine: undefined }, {}],
  ])('refuses %s', (_what, over, made) => {
    expect(canReuseReview(saved(over, made), game, wanted)).toBe(false);
  });
});

describe('recovery', () => {
  it('one damaged review does not hide the others, and can be deleted', async () => {
    await saveReview(fakeReview('good', 2));
    await saveReview({ id: 'damaged', createdAt: 1 } as unknown as GameReview);
    expect((await listReviews()).map((r) => r.id)).toEqual(['good', 'damaged']);
    await deleteReview('damaged');
    expect((await listReviews()).map((r) => r.id)).toEqual(['good']);
  });

  it('opens the database again after an earlier failure', async () => {
    vi.resetModules();
    const fresh = await import('@/engine/cache');
    const realOpen = indexedDB.open.bind(indexedDB);
    // Asking for an older version makes a real open request fail.
    const open = vi.spyOn(indexedDB, 'open').mockImplementationOnce((name) => realOpen(name, 1));
    await expect(fresh.getReview('x')).rejects.toThrow();
    open.mockRestore();
    await fresh.saveReview(fakeReview('x', 1));
    expect((await fresh.getReview('x'))?.id).toBe('x');
    await fresh.deleteReview('x');
  });
});

describe('upgrade from the first database version', () => {
  it('drops its positions and keeps the reviews', async () => {
    // Deleting asks the open connection to close, as another tab would.
    await deleteDB('chess-review');
    const v1 = await openDB('chess-review', 1, {
      upgrade(d) {
        d.createObjectStore('positions', { keyPath: 'key' });
        d.createObjectStore('reviews', { keyPath: 'id' });
      },
    });
    await v1.put('positions', { key: 'old', lines: [], depth: 10, engine: 'sf', ts: 1 });
    await v1.put('reviews', fakeReview('kept', 1));
    v1.close();

    expect(await getCachedPosition('old')).toBeUndefined();
    expect((await listReviews()).map((r) => r.id)).toEqual(['kept']);
  });
});

describe('stored positions in a pool analysis', () => {
  const game = parsePgn('1. e4 e5 *')[0];

  /** Every position is stored at depth 14; returns what was searched anyway. */
  async function analyzeStored(scores: number[]) {
    for (const [i, fen] of game.fens.entries())
      await putCachedPosition(
        positionKeyV2(fen, 14, 3, 'sf19/full', 'standard'),
        [line(14, scores[i])],
        14,
        'sf',
      );
    const searched: { fen: string; depth: number }[] = [];
    const client = {
      newGame: async () => {},
      stop: () => {},
      analyze: async (req: { fen: string; depth: number }) => {
        searched.push({ fen: req.fen, depth: req.depth });
        const lines = [line(req.depth, scores[game.fens.indexOf(req.fen)])];
        return { best: 'e7e5', lines, stopped: false };
      },
    };
    const review = await analyzeGame(
      client as unknown as StockfishClient,
      game,
      { name: 'sf', mode: 'single' },
      {
        depth: 18,
        movetimeMs: 1500,
        multiPv: 3,
        openingIndex: null,
        presetName: 'standard',
        engineVersion: 'sf19',
        token: { cancelled: false },
        pool: new EnginePool({ size: 1, createClient: async () => client }),
      },
    );
    return { searched, depths: review!.plies.map((p) => p.depth) };
  }

  it('uses them without a search when the game is calm', async () => {
    expect(await analyzeStored([20, -25, 30])).toEqual({ searched: [], depths: [14, 14, 14] });
  });

  it('searches a big swing again at full depth, and the next move to match', async () => {
    const { searched, depths } = await analyzeStored([20, -900, 850]);
    expect(searched).toEqual([
      { fen: game.fens[1], depth: 18 },
      { fen: game.fens[2], depth: 18 },
    ]);
    expect(depths).toEqual([14, 18, 18]);
  });
});
