import { describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  made: [] as { stops: number; games: number; terminated: boolean }[],
}));
vi.mock('@/engine/stockfish.worker', () => ({
  StockfishClient: class {
    stops = 0;
    terminated = false;
    constructor() {
      h.made.push(this);
    }
    on() {}
    init = async () => ({ engineName: 'Fake', mode: 'single' });
    games = 0;
    newGame = async () => void this.games++;
    analyze = async ({ depth }: { depth: number }) => {
      await new Promise((r) => setTimeout(r, 5));
      return { best: 'e2e4', lines: [{ multipv: 1, depth, pv: ['e2e4'] }], stopped: false };
    };
    stop() {
      this.stops++;
    }
    terminate() {
      this.terminated = true;
    }
  },
}));

import { budgetProfileFor } from '@/engine/budget';
import { createEnginePool, getEngineClient } from '@/hooks/useEngine';

describe('the analysis pool', () => {
  it('works with the engine that is already loaded instead of leaving it idle', async () => {
    vi.stubGlobal('navigator', { hardwareConcurrency: 4, deviceMemory: 8, userAgent: '' });
    const shared = await getEngineClient();
    const pool = createEnginePool('single')!;
    const requests = Array.from({ length: 9 }, (_, index) => ({
      index,
      fen: `f${index}`,
      multiPv: 1,
      profile: budgetProfileFor('standard'),
    }));
    let done = 0;
    await pool.analyzeAll(requests, { cancelled: false }, async () => void done++);
    expect(done).toBe(9);
    expect(h.made).toHaveLength(3); // three searches at a time, three engines in memory
    pool.terminate();
    // The page goes on using its engine; the others are gone.
    expect(h.made.map((c) => c.terminated)).toEqual([false, true, true]);
    expect(h.made[0]).toBe(shared);
    expect(h.made[0].stops).toBeGreaterThan(0);
    // What it searched before must not change this game's results.
    expect(h.made[0].games).toBe(1);
    vi.unstubAllGlobals();
  });
});
