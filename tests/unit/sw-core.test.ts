import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  APP_CACHE,
  DOCUMENT_URLS,
  ENGINE_FILE_NAMES,
  ENGINE_VERSION,
  RUNTIME_CACHE,
  cachesToDelete,
  classifyRequest,
  currentCacheNames,
  engineEntriesToPurge,
  engineEntryFileName,
  engineSwCacheName,
  engineSwCurrentCacheName,
  injectIsolationHeaders,
  isEngineCacheName,
  precacheUrls,
  SW_CONTENT_SECURITY_POLICY,
  withIsolationHeaders,
} from '@/lib/swCore.mjs';

// The SW is generated from swCore.mjs (scripts/build-sw.mjs inlines it into
// public/sw.js), so these tests exercise the exact shipped logic.

const ORIGIN = 'https://chess.example';

describe('sw cache names', () => {
  it('versions the dedicated engine cache by the engine version', () => {
    expect(engineSwCacheName('19.0.1')).toBe('chess-review-sw-engine-v19.0.1');
    expect(engineSwCacheName('19.0.1 beta!')).toBe('chess-review-sw-engine-v19.0.1beta');
    expect(engineSwCacheName('')).toBe('chess-review-sw-engine-vunknown');
  });

  it('ENGINE_VERSION matches the generated engine manifest (bump both together)', () => {
    const manifest = JSON.parse(
      readFileSync(join(__dirname, '..', '..', 'public', 'engine', 'engine-manifest.json'), 'utf8'),
    ) as { version: string };
    expect(ENGINE_VERSION).toBe(manifest.version);
  });

  it('recognizes both SW and loader engine caches', () => {
    expect(isEngineCacheName('chess-review-sw-engine-v19.0.1')).toBe(true);
    expect(isEngineCacheName('chess-review-engine-v19.0.1')).toBe(true);
    expect(isEngineCacheName(APP_CACHE)).toBe(false);
    expect(isEngineCacheName('other-app-cache')).toBe(false);
  });

  it('activate deletes stale app caches and old engine versions, keeps current + loader caches', () => {
    const existing = [
      APP_CACHE,
      RUNTIME_CACHE,
      engineSwCurrentCacheName(),
      'chess-review-app-v0',
      'chess-review-runtime-v0',
      'chess-review-runtime-v1',
      'chess-review-sw-engine-v18.0.0',
      'chess-review-engine-v19.0.1', // loader-owned: SW must not delete it
      'someone-elses-cache',
    ];
    expect(cachesToDelete(existing).sort()).toEqual(
      ['chess-review-app-v0', 'chess-review-runtime-v0', 'chess-review-sw-engine-v18.0.0'].sort(),
    );
    expect(currentCacheNames()).toContain(APP_CACHE);
  });

  it('keeps the page files of one previous release: lazily loaded ones arrived there', () => {
    const releases = ['a', 'b', 'c'].map((id) => `chess-review-runtime-v1-${id}`);
    expect(cachesToDelete([...releases, RUNTIME_CACHE])).toEqual(releases.slice(0, 2));
  });

  it('the generated worker names its file cache after the content of the files', () => {
    const sw = readFileSync(join(process.cwd(), 'public', 'sw.js'), 'utf8');
    expect(sw).toMatch(/const ASSETS_FINGERPRINT = '[0-9a-f]{16}';/);
    expect(sw).toMatch(/const BUILD_ID = '[\w.-]+';/);
  });

  it('the current engine cache name carries the payload fingerprint (Prompt 7)', () => {
    // Raw swCore carries the 'dev' placeholder; build-sw stamps the real
    // manifest fingerprint into the generated worker (asserted below).
    expect(engineSwCurrentCacheName()).toBe('chess-review-sw-engine-v19.0.1-fdev');
    expect(currentCacheNames()).toContain(engineSwCurrentCacheName());
    // The un-fingerprinted name (a previous build's cache) is stale and
    // must be deleted on activate — that is the mismatch guard working.
    expect(cachesToDelete([engineSwCacheName(ENGINE_VERSION)])).toEqual([
      engineSwCacheName(ENGINE_VERSION),
    ]);
  });

  it('the GENERATED public/sw.js carries a real manifest fingerprint, not the placeholder', () => {
    let sw: string;
    try {
      sw = readFileSync(join(process.cwd(), 'public', 'sw.js'), 'utf8');
    } catch {
      return; // sw.js is a build artifact; nothing to assert pre-build.
    }
    const match = sw.match(/const ENGINE_FINGERPRINT = '([^']+)'/);
    expect(match).not.toBeNull();
    expect(match![1]).not.toBe('dev');
    expect(match![1]).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('engine cache purge on activate (Prompt 2)', () => {
  const CURRENT = [
    'stockfish-19.js',
    'stockfish-19.wasm',
    'stockfish-19-single.js',
    'stockfish-19-single.wasm',
    'stockfish-19-lite-single.js',
    'stockfish-19-lite-single.wasm',
  ];
  const at = (path: string) => `${ORIGIN}${path}`;

  it('keeps every entry the current manifest lists, plus the manifest itself', () => {
    const cached = [...CURRENT.map((f) => at(`/engine/${f}`)), at('/engine/engine-manifest.json')];
    expect(engineEntriesToPurge(cached, CURRENT)).toEqual([]);
  });

  it('purges payload files the current manifest no longer lists (stale engine bytes)', () => {
    const cached = [
      at('/engine/stockfish-19.wasm'),
      at('/engine/stockfish-18.wasm'), // previous engine generation
      at('/engine/stockfish-19-asm.js'), // optional build no longer shipped
      at('/engine/engine-manifest.json'),
    ];
    expect(engineEntriesToPurge(cached, CURRENT).sort()).toEqual(
      [at('/engine/stockfish-18.wasm'), at('/engine/stockfish-19-asm.js')].sort(),
    );
  });

  it('purges non-engine and nested entries that cannot be current payload', () => {
    const cached = [
      at('/pieces/neo/wP.svg'),
      at('/engine/nested/stockfish-19.wasm'),
      at('/engine/stockfish-19.wasm'),
    ];
    expect(engineEntriesToPurge(cached, CURRENT).sort()).toEqual(
      [at('/pieces/neo/wP.svg'), at('/engine/nested/stockfish-19.wasm')].sort(),
    );
  });

  it('purges nothing when the current file list is empty or unknown (no basis to call an entry stale)', () => {
    const cached = [at('/engine/stockfish-18.wasm')];
    expect(engineEntriesToPurge(cached, [])).toEqual([]);
    expect(engineEntriesToPurge(cached, undefined as unknown as string[])).toEqual([]);
    expect(engineEntriesToPurge([], CURRENT)).toEqual([]);
  });

  it('handles relative URLs, query strings and duplicates', () => {
    expect(engineEntryFileName('/engine/stockfish-19.wasm')).toBe('stockfish-19.wasm');
    expect(engineEntryFileName(`${ORIGIN}/engine/stockfish-19.wasm?v=2`)).toBe('stockfish-19.wasm');
    expect(engineEntryFileName('/pieces/neo/wP.svg')).toBeNull();
    const stale = at('/engine/stockfish-18.wasm');
    expect(engineEntriesToPurge([stale, stale], CURRENT)).toEqual([stale]);
  });

  it('keeps one copy when a file was stored both with and without its version', () => {
    const plain = at('/engine/stockfish-19.wasm');
    expect(engineEntriesToPurge([plain, `${plain}?v=0a1b2c3d`], CURRENT)).toEqual([
      `${plain}?v=0a1b2c3d`,
    ]);
  });

  it('answers an engine file from the cache only in the version this worker belongs to', () => {
    const versions = { 'stockfish-19.js': '0a1b2c3d' };
    const kind = (url: string) =>
      classifyRequest(url, { origin: ORIGIN, engineVersions: versions });
    expect(kind(at('/engine/stockfish-19.js?v=0a1b2c3d'))).toBe('engine');
    expect(kind(at('/engine/stockfish-19.js'))).toBe('engine');
    // A page of the next release, while this worker still waits to be replaced.
    expect(kind(at('/engine/stockfish-19.js?v=ffffffff'))).toBe('passthrough');
  });

  it('the generated worker knows the version of every engine file', () => {
    const sw = readFileSync(join(process.cwd(), 'public', 'sw.js'), 'utf8');
    const versions = JSON.parse(sw.match(/const ENGINE_FILE_VERSIONS = (\{[^}]*\});/)![1]);
    expect(Object.keys(versions).sort()).toEqual([...CURRENT].sort());
    for (const v of Object.values(versions)) expect(v).toMatch(/^[0-9a-f]{8}$/);
  });

  it('raw swCore ships an empty ENGINE_FILE_NAMES placeholder; the generated sw.js carries the real list', () => {
    expect(ENGINE_FILE_NAMES).toEqual([]);
    let sw: string;
    try {
      sw = readFileSync(join(process.cwd(), 'public', 'sw.js'), 'utf8');
    } catch {
      return; // sw.js is a build artifact; nothing to assert pre-build.
    }
    const match = sw.match(/const ENGINE_FILE_NAMES = \[([^\]]*)\];/);
    expect(match).not.toBeNull();
    for (const f of CURRENT) expect(match![1]).toContain(`"${f}"`);
    // The generated worker must actually run the purge + the
    // network-first manifest route (guards against generator drift).
    expect(sw).toContain('engineEntriesToPurge(urls, ENGINE_FILE_NAMES)');
    expect(sw).toContain('networkFirstEngineManifest');
  });
});

describe('precache list', () => {
  const urls = precacheUrls();

  it('covers the app shell, manifest, icons, the quick piece sets, openings and sounds', () => {
    expect(urls).toContain('/');
    expect(urls).toContain('/review');
    expect(urls).toContain('/manifest.webmanifest');
    expect(urls).toContain('/icons/icon-192.png');
    expect(urls).toContain('/icons/icon-512.png');
    expect(urls).toContain('/icons/icon-maskable-512.png');
    for (const set of ['studio', 'cburnett', 'neo', 'staunton-wood', 'minimal', 'high-contrast']) {
      for (const code of ['wP', 'wN', 'wB', 'wR', 'wQ', 'wK', 'bP', 'bN', 'bB', 'bR', 'bQ', 'bK']) {
        expect(urls).toContain(`/pieces/${set}/${code}.svg`);
      }
    }
    for (const f of ['a.tsv', 'b.tsv', 'c.tsv', 'c2.tsv', 'd.tsv', 'e.tsv']) {
      expect(urls).toContain(`/openings/${f}`);
    }
    for (const f of [
      'move.wav',
      'capture.wav',
      'check.wav',
      'castle.wav',
      'promote.wav',
      'end.wav',
    ]) {
      expect(urls).toContain(`/sounds/${f}`);
    }
  });

  it('leaves the other piece sets to the first time they are shown', () => {
    expect(urls.filter((u) => u.startsWith('/pieces/'))).toHaveLength(6 * 12);
    expect(classifyRequest(`${ORIGIN}/pieces/gothic/wK.svg`, { origin: ORIGIN })).toBe('runtime');
  });

  it('does NOT precache hashed chunks or the engine payload (runtime-cached instead)', () => {
    expect(urls.some((u) => u.includes('_next'))).toBe(false);
    expect(urls.some((u) => u.startsWith('/engine/'))).toBe(false);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('every precache URL exists under public/ (except the document routes)', () => {
    for (const url of urls) {
      if (DOCUMENT_URLS.includes(url)) continue;
      const onDisk = readFileSync(join(__dirname, '..', '..', 'public', url));
      expect(onDisk.length).toBeGreaterThan(0);
    }
  });
});

describe('classifyRequest', () => {
  const at = (path: string, opts: Record<string, unknown> = {}) =>
    classifyRequest(`${ORIGIN}${path}`, { origin: ORIGIN, ...opts });

  it('never caches API routes or non-GET requests', () => {
    expect(at('/api/chesscom?user=x')).toBe('network-only');
    expect(at('/api/lichess?id=1')).toBe('network-only');
    expect(at('/pieces/cburnett/wN.svg', { method: 'POST' })).toBe('network-only');
  });

  it('routes engine files to the dedicated cache', () => {
    expect(at('/engine/stockfish-19.wasm')).toBe('engine');
    expect(at('/engine/stockfish-19.js')).toBe('engine');
    expect(at('/engine/stockfish-19-lite-single.wasm')).toBe('engine');
  });

  it('routes the engine manifest network-first, never cache-first (Prompt 2)', () => {
    // The manifest URL never changes: cache-first would serve a stale
    // manifest (and its stale SHA-256 expectations) forever.
    expect(at('/engine/engine-manifest.json')).toBe('engine-manifest');
  });

  it('routes hashed static chunks to the runtime cache', () => {
    expect(at('/_next/static/chunks/main-abc123.js')).toBe('static');
    expect(at('/_next/static/css/def456.css')).toBe('static');
  });

  it('classifies navigations and generic same-origin assets', () => {
    expect(at('/', { mode: 'navigate' })).toBe('navigation');
    expect(at('/review', { mode: 'navigate' })).toBe('navigation');
    expect(at('/pieces/neo/bQ.svg')).toBe('runtime');
    expect(at('/openings/c2.tsv')).toBe('runtime');
    expect(at('/manifest.webmanifest')).toBe('runtime');
  });

  it('passes cross-origin requests through untouched', () => {
    expect(classifyRequest('https://cdn.example.com/engine/x.wasm', { origin: ORIGIN })).toBe(
      'passthrough',
    );
  });
});

describe('isolation header injection', () => {
  it('sets COOP/COEP/CORP without mutating the input headers', () => {
    const input = new Headers({ 'Content-Type': 'text/html' });
    const out = withIsolationHeaders(input);
    expect(out.get('Cross-Origin-Opener-Policy')).toBe('same-origin');
    expect(out.get('Cross-Origin-Embedder-Policy')).toBe('require-corp');
    expect(out.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
    expect(out.get('Content-Type')).toBe('text/html');
    expect(input.get('Cross-Origin-Opener-Policy')).toBeNull();
  });

  it('injects into a real Response, preserving status and body', async () => {
    const res = new Response('hello', { status: 200, headers: { 'X-Test': '1' } });
    const injected = injectIsolationHeaders(res);
    expect(injected).not.toBe(res);
    expect(injected.headers.get('Cross-Origin-Opener-Policy')).toBe('same-origin');
    expect(injected.headers.get('Cross-Origin-Embedder-Policy')).toBe('require-corp');
    expect(injected.headers.get('X-Test')).toBe('1');
    await expect(injected.text()).resolves.toBe('hello');
  });

  it('returns opaque / status-0 responses untouched', () => {
    const fake = { type: 'opaque', status: 0 } as unknown as Response;
    expect(injectIsolationHeaders(fake)).toBe(fake);
  });

  it('also injects the Prompt 11 security headers (CSP, nosniff, frame, referrer)', () => {
    const out = withIsolationHeaders(new Headers());
    expect(out.get('Content-Security-Policy')).toBe(SW_CONTENT_SECURITY_POLICY);
    expect(out.get('X-Content-Type-Options')).toBe('nosniff');
    expect(out.get('X-Frame-Options')).toBe('DENY');
    expect(out.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(out.get('Permissions-Policy')).toContain('camera=()');
  });

  it('keeps the policy the server sent, which can name an engine CDN', () => {
    const csp = "default-src 'self'; connect-src 'self' https://cdn.example";
    const out = withIsolationHeaders(new Headers({ 'Content-Security-Policy': csp }));
    expect(out.get('Content-Security-Policy')).toBe(csp);
    expect(out.get('X-Frame-Options')).toBe('DENY');
  });

  it('SW CSP connect-src is exactly self + blob: + the two named importer hosts', () => {
    // CSP tightening: no bare https:, no loopback — the SW must never be
    // able to widen the production policy for cached responses.
    const connect = SW_CONTENT_SECURITY_POLICY.split(';')
      .map((d) => d.trim())
      .find((d) => d.startsWith('connect-src'));
    expect(connect).toBe("connect-src 'self' blob: https://lichess.org https://api.chess.com");
  });

  it('SW CSP is byte-identical to the next.config.js CSP (single source)', async () => {
    // Compare against the PRODUCTION rendering of next.config.js: dev
    // builds additionally allow loopback connect-src, which the shipped
    // SW policy must never carry (see swCore.mjs).
    Object.assign(process.env, { NODE_ENV: 'production' });
    const { createRequire } = await import('node:module');
    const require = createRequire(join(__dirname, '..', '..', 'package.json'));
    const config = require(join(__dirname, '..', '..', 'next.config.js')) as {
      headers: () => Promise<{ headers: { key: string; value: string }[] }[]>;
    };
    const rules = await config.headers();
    const csp = rules[0].headers.find((h) => h.key === 'Content-Security-Policy');
    expect(csp?.value).toBe(SW_CONTENT_SECURITY_POLICY);
  });
});
