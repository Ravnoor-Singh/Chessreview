// Round 2, Prompt 2: client helpers for the archive-search flow.

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getChesscomArchiveMonths,
  ImportApiError,
  searchChesscomArchiveMonth,
  searchChesscomArchives,
} from '@/lib/importApi';

function jsonFetch(body: unknown, status = 200, capture?: (url: string) => void): typeof fetch {
  return (async (url: string) => {
    capture?.(url);
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
}

describe('month search against our own rate limit', () => {
  // A 12-month walk costs 13 requests and the server's burst is 10, so a
  // fast (cached) walk always meets the limiter once or twice.
  const limited = (code: string) =>
    new Response(JSON.stringify({ error: { code, message: 'slow down', retryable: true } }), {
      status: 429,
      headers: { 'Content-Type': 'application/json', 'Retry-After': '2' },
    });
  const search = (fetchFn: typeof fetch, signal?: AbortSignal) =>
    searchChesscomArchiveMonth('hikaru', '1', 'live', 2026, 5, 'en', fetchFn, signal);

  afterEach(() => {
    vi.useRealTimers();
  });

  it('waits Retry-After and tries the month once more', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const result = search((async () => {
      calls += 1;
      return calls === 1 ? limited('RATE_LIMITED') : new Response('{"found":true,"pgn":"PGN"}');
    }) as typeof fetch);
    await vi.advanceTimersByTimeAsync(1999);
    expect(calls).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await result).toEqual({ found: true, pgn: 'PGN' });
  });

  it('gives up after the second 429, and never retries around chess.com’s own limit', async () => {
    vi.useFakeTimers();
    for (const [code, expectedCalls] of [
      ['RATE_LIMITED', 2],
      ['UPSTREAM_RATE_LIMITED', 1],
    ] as const) {
      let calls = 0;
      const result = search((async () => {
        calls += 1;
        return limited(code);
      }) as typeof fetch);
      const rejected = expect(result).rejects.toMatchObject({ code });
      await vi.advanceTimersByTimeAsync(10_000);
      await rejected;
      expect(calls).toBe(expectedCalls);
    }
  });

  it('cancel during the wait stops immediately', async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    let calls = 0;
    const result = search(
      (async () => {
        calls += 1;
        return limited('RATE_LIMITED');
      }) as typeof fetch,
      controller.signal,
    );
    const rejected = expect(result).rejects.toMatchObject({ name: 'AbortError' });
    await vi.advanceTimersByTimeAsync(500);
    controller.abort();
    await rejected;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(calls).toBe(1);
  });
});

describe('archive-search client helpers', () => {
  it('getChesscomArchiveMonths builds the archiveMonths URL', async () => {
    let url = '';
    const months = await getChesscomArchiveMonths(
      'hikaru',
      'en',
      jsonFetch({ months: [{ year: 2026, month: 10 }] }, 200, (u) => (url = u)),
    );
    expect(months).toEqual([{ year: 2026, month: 10 }]);
    expect(url).toContain('op=archiveMonths');
    expect(url).toContain('user=hikaru');
  });

  it('searchChesscomArchiveMonth passes year/month and returns found + pgn', async () => {
    let url = '';
    const out = await searchChesscomArchiveMonth(
      'hikaru',
      '123456789',
      'daily',
      2026,
      5,
      'en',
      jsonFetch({ found: true, pgn: 'PGN', month: '2026-05' }, 200, (u) => (url = u)),
    );
    expect(out).toEqual({ found: true, pgn: 'PGN' });
    expect(url).toContain('op=searchArchives');
    expect(url).toContain('type=daily');
    expect(url).toContain('year=2026&month=5');
  });

  it('searchChesscomArchiveMonth miss is a value, not a throw', async () => {
    const out = await searchChesscomArchiveMonth(
      'hikaru',
      '1',
      'live',
      2026,
      5,
      'en',
      jsonFetch({ found: false, month: '2026-05' }),
    );
    expect(out.found).toBe(false);
  });

  it('searchChesscomArchives returns the PGN and throws taxonomy errors', async () => {
    const ok = await searchChesscomArchives(
      'hikaru',
      '1',
      'live',
      'en',
      jsonFetch({ found: true, pgn: 'PGN' }),
    );
    expect(ok.pgn).toBe('PGN');
    await expect(
      searchChesscomArchives(
        'hikaru',
        '1',
        'live',
        'en',
        jsonFetch({ error: { code: 'GAME_NOT_FOUND', message: 'nope', retryable: false } }, 404),
      ),
    ).rejects.toBeInstanceOf(ImportApiError);
  });
});
