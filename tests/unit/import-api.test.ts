// Prompt 11: client import helpers — taxonomy reading + Lichess direct
// fallback (engages on retryable proxy failure, never on 400/404).

import { describe, expect, it, vi } from 'vitest';
import {
  ImportApiError,
  importChesscomGame,
  importChesscomUserGames,
  importLichessGame,
  readApiError,
} from '@/lib/importApi';
import { SAMPLE_PGN } from './api-test-helpers';

function taxonomyResponse(status: number, code: string, retryable: boolean): Response {
  return new Response(JSON.stringify({ error: { code, message: `msg-${code}`, retryable } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('readApiError', () => {
  it('reads the taxonomy shape', async () => {
    const info = await readApiError(taxonomyResponse(502, 'UPSTREAM_ERROR', true));
    expect(info).toEqual({
      code: 'UPSTREAM_ERROR',
      message: 'msg-UPSTREAM_ERROR',
      retryable: true,
      status: 502,
    });
  });

  it('survives a non-JSON body', async () => {
    const info = await readApiError(new Response('<html>', { status: 500 }));
    expect(info.code).toBe('INTERNAL');
    expect(info.retryable).toBe(true);
  });
});

describe('importLichessGame fallback', () => {
  it('falls back DIRECTLY to lichess.org on a retryable proxy 502', async () => {
    const urls: string[] = [];
    const fetchFn = (async (url: string) => {
      urls.push(String(url));
      if (String(url).startsWith('/api/lichess')) {
        return taxonomyResponse(502, 'UPSTREAM_ERROR', true);
      }
      return new Response(SAMPLE_PGN, { status: 200 });
    }) as typeof fetch;
    const out = await importLichessGame('AbCdEfGh', 'en', fetchFn);
    expect(out.pgn).toBe(SAMPLE_PGN);
    expect(urls).toHaveLength(2);
    expect(urls[0]).toContain('/api/lichess');
    expect(urls[1]).toContain('https://lichess.org/game/export/AbCdEfGh');
  });

  it('falls back on proxy 429 (UPSTREAM_RATE_LIMITED, retryable)', async () => {
    const fetchFn = (async (url: string) => {
      if (String(url).startsWith('/api/lichess')) {
        return taxonomyResponse(429, 'UPSTREAM_RATE_LIMITED', true);
      }
      return new Response(SAMPLE_PGN, { status: 200 });
    }) as typeof fetch;
    const out = await importLichessGame('AbCdEfGh', 'en', fetchFn);
    expect(out.pgn).toBe(SAMPLE_PGN);
  });

  it('does NOT fall back on a proxy 400 (INVALID_INPUT)', async () => {
    const fetchFn = vi.fn(async (url: string) => {
      if (String(url).startsWith('/api/lichess')) {
        return taxonomyResponse(400, 'INVALID_INPUT', false);
      }
      return new Response(SAMPLE_PGN, { status: 200 });
    }) as unknown as typeof fetch;
    await expect(importLichessGame('bad', 'en', fetchFn)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    expect(vi.mocked(fetchFn).mock.calls).toHaveLength(1);
  });

  it('does NOT fall back on a proxy 404 (GAME_NOT_FOUND)', async () => {
    let calls = 0;
    const fetchFn = (async (url: string) => {
      calls += 1;
      if (String(url).startsWith('/api/lichess')) {
        return taxonomyResponse(404, 'GAME_NOT_FOUND', false);
      }
      return new Response(SAMPLE_PGN, { status: 200 });
    }) as typeof fetch;
    await expect(importLichessGame('AbCdEfGh', 'en', fetchFn)).rejects.toMatchObject({
      code: 'GAME_NOT_FOUND',
    });
    expect(calls).toBe(1);
  });

  it('proxy success → no direct call', async () => {
    let calls = 0;
    const fetchFn = (async () => {
      calls += 1;
      return new Response(JSON.stringify({ pgn: SAMPLE_PGN }), { status: 200 });
    }) as typeof fetch;
    const out = await importLichessGame('AbCdEfGh', 'en', fetchFn);
    expect(out.pgn).toBe(SAMPLE_PGN);
    expect(calls).toBe(1);
  });
});

describe('importChesscomGame', () => {
  it('returns the PGN on success', async () => {
    const fetchFn = (async () =>
      new Response(JSON.stringify({ pgn: SAMPLE_PGN }), { status: 200 })) as typeof fetch;
    const out = await importChesscomGame('123', 'live', 'en', fetchFn);
    expect(out.pgn).toBe(SAMPLE_PGN);
  });

  it('throws ImportApiError carrying the taxonomy code (NOT_CONFIGURED)', async () => {
    const fetchFn = (async () => taxonomyResponse(503, 'NOT_CONFIGURED', false)) as typeof fetch;
    const err = await importChesscomGame('123', 'live', 'en', fetchFn).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ImportApiError);
    expect((err as ImportApiError).code).toBe('NOT_CONFIGURED');
    expect((err as ImportApiError).retryable).toBe(false);
  });
});

describe('recovery and cancel', () => {
  const PGN = '[Event "x"]\n\n1. e4 e5 2. Nf3 *';
  const failure = (status: number, code: string, headers?: HeadersInit) =>
    new Response(JSON.stringify({ error: { code, message: 'from server', retryable: true } }), {
      status,
      headers,
    });

  it('waits out our own rate limit once for a username import', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(failure(429, 'RATE_LIMITED', { 'Retry-After': '0.01' }))
      .mockResolvedValueOnce(new Response('{"games":[]}'));
    await expect(importChesscomUserGames('bob', 'en', fetchFn)).resolves.toEqual([]);
  });

  it('gives a readable, localized error when the network is down or the answer is not JSON', async () => {
    const down = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const html = vi.fn().mockResolvedValue(new Response('<html>'));
    for (const fetchFn of [down, html]) {
      const e = await importChesscomUserGames('bob', 'hi', fetchFn).catch((x: unknown) => x);
      expect(e).toBeInstanceOf(ImportApiError);
      expect((e as Error).message).toMatch(/[\u0900-\u097f]/);
    }
  });

  it('Lichess: tries the site directly when the proxy cannot be reached', async () => {
    const fetchFn = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(new Response(PGN));
    expect((await importLichessGame('AbCdEfGh', 'en', fetchFn)).pgn).toContain('1. e4');
  });

  it('Lichess: when both ways fail, shows the localized proxy message', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(failure(502, 'UPSTREAM_ERROR'))
      .mockResolvedValueOnce(new Response('', { status: 503 }));
    await expect(importLichessGame('AbCdEfGh', 'en', fetchFn)).rejects.toThrow('from server');
  });

  it('a cancelled Lichess import does not go on to the direct call', async () => {
    const controller = new AbortController();
    const fetchFn = vi.fn((_url: unknown, init?: RequestInit) => {
      controller.abort();
      return Promise.reject(init?.signal?.reason as Error);
    });
    await expect(
      importLichessGame('AbCdEfGh', 'en', fetchFn as typeof fetch, controller.signal),
    ).rejects.toBeTruthy();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
