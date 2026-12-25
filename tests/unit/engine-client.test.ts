import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StockfishClient } from '@/engine/stockfish.worker';
import { recentProblems } from '@/lib/problems';

// The real client against a scripted Worker and a stubbed network.

const WASM = 'wasm-bytes';
const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const file = (name: string, text = WASM) => ({
  name,
  size: text.length,
  sha256: createHash('sha256').update(text).digest('hex'),
});
const MANIFEST = {
  version: '19.0.1',
  generatedAt: '2026-12-24T00:00:00.000Z',
  files: ['single', 'lite-single'].flatMap((b) => [
    file(`stockfish-19-${b}.js`),
    file(`stockfish-19-${b}.wasm`),
  ]),
};

class FakeWorker {
  static all: FakeWorker[] = [];
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: ((e: { message: string }) => void) | null = null;
  sent: string[] = [];
  terminated = false;
  constructor(readonly url: string) {
    FakeWorker.all.push(this);
  }
  postMessage(cmd: string): void {
    this.sent.push(cmd);
    if (cmd === 'uci') this.say('uciok');
    if (cmd === 'isready') this.say('readyok');
    if (cmd === 'stop') this.say('bestmove e2e4');
  }
  say(line: string): void {
    queueMicrotask(() => this.onmessage?.({ data: line }));
  }
  terminate(): void {
    this.terminated = true;
  }
}

let wasmRequests: string[] = [];
let baseSeq = 0;

/** Each client set gets its own base URL: verified builds are remembered per URL. */
function newClient(baseUrl: string): StockfishClient {
  const client = new StockfishClient();
  client.baseUrl = baseUrl;
  client.buildPreference = 'single';
  return client;
}
const freshBase = () => `/engine-${++baseSeq}`;

beforeEach(() => {
  FakeWorker.all = [];
  wasmRequests = [];
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.endsWith('.json')) return Response.json(MANIFEST);
    wasmRequests.push(url);
    if (init?.signal?.aborted) throw init.signal.reason;
    return new Response(WASM);
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('StockfishClient loading', () => {
  it('downloads a build once and starts every client from those verified bytes', async () => {
    const base = freshBase();
    await newClient(base).init();
    await newClient(base).init();
    expect(wasmRequests).toHaveLength(1);
    expect(FakeWorker.all).toHaveLength(2);
    for (const { url } of FakeWorker.all) {
      const [script, hash] = url.split('#');
      expect(script).toEqual(expect.stringMatching(/stockfish-19-single\.js\?v=[0-9a-f]{8}$/));
      const blobUrl = decodeURIComponent(hash);
      expect(blobUrl).toMatch(/^blob:/);
    }
  });

  it('reports a build that fails, even when the next one works', async () => {
    const stub = fetch;
    vi.stubGlobal('fetch', async (url: string) =>
      url.includes('single.wasm') && !url.includes('lite')
        ? new Response(null, { status: 503 })
        : stub(url),
    );
    expect((await newClient(freshBase()).init()).mode).toBe('lite');
    expect(recentProblems()).toEqual([expect.stringMatching(/^engine\/fallback/)]);
  });

  it('stops at a cancelled download instead of trying the next build', async () => {
    const abort = new AbortController();
    const client = newClient(freshBase());
    client.loadSignal = abort.signal;
    client.onLoadProgress = () => abort.abort();
    await expect(client.init()).rejects.toMatchObject({ name: 'AbortError' });
    expect(wasmRequests).toHaveLength(1);
    expect(FakeWorker.all).toHaveLength(0);
  });
});

describe('StockfishClient searches', () => {
  it('rejects the running search when the engine crashes', async () => {
    const client = newClient(freshBase());
    await client.init();
    const errors: string[] = [];
    client.on((r) => r.type === 'error' && errors.push(r.message));
    const search = client.analyze({ fen: FEN, depth: 10, multiPv: 3 });
    FakeWorker.all[0].onerror?.({ message: 'out of memory' });
    await expect(search).rejects.toThrow('out of memory');
    expect(errors).toEqual(['out of memory']);
    expect(FakeWorker.all[0].terminated).toBe(true);
    await expect(client.analyze({ fen: FEN, depth: 10, multiPv: 3 })).rejects.toThrow();
  });

  it('never runs two searches at once, however many callers arrive together', async () => {
    const client = newClient(freshBase());
    await client.init();
    const worker = FakeWorker.all[0];
    const first = client.analyze({ fen: FEN, depth: 10, multiPv: 3 });
    const second = client.analyze({ fen: FEN, depth: 11, multiPv: 3 });
    const third = client.analyze({ fen: FEN, depth: 12, multiPv: 3 });
    await Promise.all([first, second]);
    client.stop();
    await third;
    const order = worker.sent.filter((c) => c === 'stop' || c.startsWith('go')).map((c) => c[0]);
    expect(order).toEqual(['g', 's', 'g', 's', 'g', 's']);
  });

  it('gives up on an engine that stopped answering', async () => {
    const client = newClient(freshBase());
    await client.init();
    vi.useFakeTimers();
    try {
      const worker = FakeWorker.all.at(-1)!;
      worker.say = () => {}; // it hangs
      const search = client.analyze({ fen: FEN, depth: 10, movetimeMs: 1000, multiPv: 1 });
      const failed = expect(search).rejects.toThrow(/stopped answering/);
      await vi.advanceTimersByTimeAsync(16_000);
      expect(worker.sent.at(-1)).toBe('stop'); // a slow device gets another chance
      expect(worker.terminated).toBe(false);
      await vi.advanceTimersByTimeAsync(15_000);
      await failed;
      expect(worker.terminated).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
