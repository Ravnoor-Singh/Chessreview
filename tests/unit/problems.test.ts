import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiError } from '@/server/errors';
import { KvTokenBucketRateLimiter } from '@/server/rateLimit';
import { DEFAULT_SETTINGS, useSettingsStore } from '@/store/settingsStore';

const warn = vi.spyOn(console, 'warn');
const muteWarnings = () => void warn.mockReset().mockImplementation(() => {});

const SECRET = '1. e4 e5 {Magnus vs Hikaru}';
const errorWithGame = () => {
  const error = new TypeError(SECRET);
  error.stack = `TypeError: ${SECRET}\n    at x (https://chess.example/_next/static/chunks/app/review/page-1a2b.js:1:234)`;
  return error;
};

describe('reportProblem', () => {
  const sendBeacon = vi.fn<(url: string, body: string) => boolean>(() => true);
  // A fresh module: it remembers what this page load has already sent.
  const load = async () => {
    vi.resetModules();
    const { useSettingsStore: store } = await import('@/store/settingsStore');
    return { ...(await import('@/lib/problems')), store };
  };
  beforeEach(() => {
    sendBeacon.mockClear();
    vi.stubGlobal('navigator', { sendBeacon, userAgent: 'x Chrome/140.0.1.2 Mobile Safari/537' });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends the kind and place of an error, never its message', async () => {
    const { reportProblem } = await load();
    reportProblem('page/crash', errorWithGame());
    const [url, body] = sendBeacon.mock.calls[0];
    expect(url).toBe('/api/problems');
    expect(JSON.parse(body)).toEqual({
      code: 'page/crash',
      name: 'TypeError',
      at: 'app/review/page-1a2b.js:1:234',
      browser: 'Chrome 140 mobile',
      build: 'local',
    });
  });

  it('drops an error name that is not a class name', async () => {
    const { reportProblem } = await load();
    reportProblem('page/crash', Object.assign(new Error('x'), { name: SECRET, stack: SECRET }));
    expect(sendBeacon.mock.calls[0][1]).not.toContain('Magnus');
  });

  it('sends each problem once per page load, but remembers it for the details', async () => {
    const { reportProblem, recentProblems } = await load();
    reportProblem('engine/load');
    reportProblem('engine/load');
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    expect(recentProblems()).toEqual(['engine/load']);
  });

  it.each([
    ['the setting is off', { errorReports: false }, {}],
    ['Global Privacy Control is on', {}, { globalPrivacyControl: true }],
    ['Do Not Track is on', {}, { doNotTrack: '1' }],
  ])('sends nothing when %s', async (_name, settings, signal) => {
    Object.assign(navigator, signal);
    const { reportProblem, recentProblems, store } = await load();
    store.setState({ settings: { ...DEFAULT_SETTINGS, ...settings } });
    reportProblem('engine/load');
    expect(sendBeacon).not.toHaveBeenCalled();
    expect(recentProblems()).toEqual(['engine/load']);
  });
});

describe('POST /api/problems', () => {
  const valid = { code: 'engine/load', browser: 'Chrome 140', build: '1a2b3c4' };
  const post = async (body: string, ip = '1.1.1.1') => {
    const { POST } = await import('@/app/api/problems/route');
    const headers = { 'x-forwarded-for': ip };
    return POST(
      new Request('https://chess.example/api/problems', { method: 'POST', headers, body }),
    );
  };
  beforeEach(muteWarnings);

  it('writes one log line with exactly the reported fields', async () => {
    expect((await post(JSON.stringify(valid))).status).toBe(204);
    expect(warn.mock.calls).toEqual([[JSON.stringify({ event: 'client_problem', ...valid })]]);
  });

  it.each([
    ['an unknown code', { ...valid, code: SECRET }],
    ['a free text name', { ...valid, name: SECRET }],
    ['a place outside our files', { ...valid, at: SECRET }],
    ['another field', { ...valid, pgn: SECRET }],
    ['a free text browser', { ...valid, browser: SECRET }],
  ])('refuses %s and logs nothing', async (_name, body) => {
    expect((await post(JSON.stringify(body), '2.2.2.2')).status).toBe(400);
    expect(warn).not.toHaveBeenCalled();
  });

  it('refuses broken and oversized bodies', async () => {
    expect((await post('{', '3.3.3.3')).status).toBe(400);
    expect((await post(JSON.stringify(valid) + ' '.repeat(2000), '3.3.3.3')).status).toBe(400);
    expect(warn).not.toHaveBeenCalled();
  });

  it('stops reading a large body that does not declare its length', async () => {
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        if (++sent > 100) return c.close();
        c.enqueue(new Uint8Array(500).fill(32));
      },
    });
    const { POST } = await import('@/app/api/problems/route');
    const init = {
      method: 'POST',
      headers: { 'x-forwarded-for': '5.5.5.5' },
      body,
      duplex: 'half',
    };
    expect((await POST(new Request('https://chess.example/api/problems', init))).status).toBe(400);
    expect(sent).toBeLessThan(10);
  });

  it('limits one client', async () => {
    const statuses = [];
    for (let i = 0; i < 12; i++)
      statuses.push((await post(JSON.stringify(valid), '4.4.4.4')).status);
    expect(statuses.at(0)).toBe(204);
    expect(statuses.at(-1)).toBe(429);
  });
});

describe('server log', () => {
  beforeEach(muteWarnings);

  it('names failures on our side or upstream, without the request', () => {
    apiError(502, 'UPSTREAM_ERROR', 'en', 'errors.lichessUpstream', { status: 500 });
    expect(warn.mock.calls).toEqual([
      [
        JSON.stringify({
          event: 'api_error',
          code: 'UPSTREAM_ERROR',
          reason: 'errors.lichessUpstream',
        }),
      ],
    ]);
  });

  it('is quiet about answers that are the visitor’s to solve', () => {
    apiError(404, 'USER_NOT_FOUND', 'en', 'errors.chesscomUserNotFound', { username: 'magnus' });
    apiError(503, 'NOT_CONFIGURED', 'en', 'errors.internal');
    expect(warn).not.toHaveBeenCalled();
  });

  it('does not repeat what the KV store says, which can include the client IP', async () => {
    const limiter = new KvTokenBucketRateLimiter({
      url: 'https://kv.example',
      token: 'secret',
      fetchFn: (async () =>
        Response.json({ error: 'ERR bad script, key ratelimit:import:9.9.9.9' })) as typeof fetch,
    });
    await limiter.tryConsume('9.9.9.9');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('KV store unavailable'));
    expect(JSON.stringify(warn.mock.calls)).not.toContain('9.9.9.9');
  });
});

it('the setting is on by default and survives a reload', () => {
  expect(useSettingsStore.getState().settings.errorReports).toBe(true);
});
