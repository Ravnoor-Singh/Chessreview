// Browser-side engine payload loading: manifest fetch, streaming WASM
// download with progress, SHA-256 integrity verification and Cache API
// storage.
//
// The packaged Stockfish builds are worker scripts that fetch their own
// .wasm from the URL in their location hash. This module downloads and
// verifies the bytes and hands them over as a blob: URL, so every worker
// starts from exactly the verified bytes and nothing is downloaded twice.
// (Browsers do not keep a ~95 MB file in their HTTP cache: before this, each
// worker downloaded it again wherever no service worker was in control.)
// An integrity mismatch is a hard error.
//
// Prompt 9 cache reconciliation: same-origin, the SERVICE WORKER already
// caches /engine/* in its dedicated versioned cache, so this loader no
// longer keeps a second Cache API copy of the ~95 MB WASM (that was double
// storage for the same bytes). The loader's own Cache API copy is kept ONLY
// for a cross-origin (CDN) engine base, which the same-origin SW cannot
// intercept — there it is the only offline copy. `fetchWasmBytes` still
// supports a `cacheName` for that path, and its behavior contract
// (streaming progress, cache hit → fromCache) is unchanged.

import { t, detectBrowserLocale } from '@/i18n';
import { reportProblem } from '@/lib/problems';
import type { EngineMode } from '@/lib/types';
import {
  availableModes,
  EngineIntegrityError,
  engineCacheName,
  engineManifestUrl,
  findManifestFile,
  manifestFingerprint,
  isCrossOriginEngineBase,
  parseEngineManifest,
  resolveEngineUrls,
  verifyWasmIntegrity,
  type EngineManifest,
} from './engineManifest';

/** Percent 0–100 (null when the total is unknown) and the total in bytes. */
export type LoadProgressFn = (percent: number | null, totalBytes: number | null) => void;

/**
 * Thrown when the deployment's manifest does not list a build's complete
 * file pair — the build was not shipped under the active ENGINE_BUNDLE
 * profile (Round 2, Prompt 7). Raised BEFORE any network request for the
 * build's files, so the loader never requests a file that was not
 * deployed. Callers treat it like any other per-build failure and move to
 * the next build in the (manifest-filtered) fallback order.
 */
export class EngineBuildNotShippedError extends Error {
  readonly mode: EngineMode;
  constructor(mode: EngineMode) {
    super(`Engine build "${mode}" is not shipped in this deployment`);
    this.name = 'EngineBuildNotShippedError';
    this.mode = mode;
  }
}

/** Fetch + validate the engine manifest; null when unavailable/malformed. */
export async function loadEngineManifest(baseUrl: string): Promise<EngineManifest | null> {
  try {
    const res = await fetch(engineManifestUrl(baseUrl));
    if (!res.ok) return null;
    return parseEngineManifest((await res.json()) as unknown);
  } catch {
    return null;
  }
}

export interface FetchedWasm {
  bytes: ArrayBuffer;
  fromCache: boolean;
}

/**
 * Fetch a WASM file, streaming progress through `onProgress` (percent 0–100,
 * or null when the total is unknown). A Cache API copy (when available) is
 * served without network and also populated after a network fetch.
 */
export async function fetchWasmBytes(
  url: string,
  opts: {
    expectedSize?: number;
    cacheName?: string;
    onProgress?: LoadProgressFn;
    signal?: AbortSignal | null;
  } = {},
): Promise<FetchedWasm> {
  const cacheApi = typeof caches !== 'undefined' ? caches : null;

  if (cacheApi && opts.cacheName) {
    try {
      const cache = await cacheApi.open(opts.cacheName);
      const hit = await cache.match(url);
      if (hit) {
        const bytes = await hit.arrayBuffer();
        opts.onProgress?.(100, bytes.byteLength);
        return { bytes, fromCache: true };
      }
    } catch {
      // Cache API unavailable (e.g. insecure context) — fall through to network.
    }
  }

  // no-cache: ask the server first. The names stay the same from one engine to
  // the next, so an old copy in the HTTP cache would fail the checksum.
  const res = await fetch(url, { signal: opts.signal, cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(
      t(detectBrowserLocale(), 'errors.engineLoadFailed', { status: res.status, url }),
    );
  }

  let bytes: ArrayBuffer;
  // Content-Length counts compressed bytes; the manifest has the real size.
  const total = opts.expectedSize || Number(res.headers.get('Content-Length')) || 0;

  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        opts.onProgress?.(
          total > 0 ? Math.min(99, Math.round((loaded / total) * 100)) : null,
          total || null,
        );
      }
    }
    const merged = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    bytes = merged.buffer;
  } else {
    bytes = await res.arrayBuffer();
  }
  opts.onProgress?.(100, bytes.byteLength);

  if (cacheApi && opts.cacheName) {
    try {
      const cache = await cacheApi.open(opts.cacheName);
      await cache.put(
        url,
        new Response(bytes.slice(0), { headers: { 'Content-Type': 'application/wasm' } }),
      );
    } catch {
      // Best effort only; the HTTP cache still covers repeat visits.
    }
  }

  return { bytes, fromCache: false };
}

export interface PreparedEngine {
  manifest: EngineManifest | null;
  /** Engine package version from the manifest, e.g. "19.0.1". */
  version: string | null;
  wasmFile: string;
  wasmSize: number;
  fromCache: boolean;
  /** blob: URL of the verified bytes; lives as long as the page. */
  wasmUrl: string;
}

/** Remove a file from every Cache API cache, so the next load downloads it. */
async function dropFromCaches(url: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    for (const name of await caches.keys()) {
      await (await caches.open(name)).delete(url, { ignoreSearch: true });
    }
  } catch {
    // Best effort: the integrity error is reported either way.
  }
}

/**
 * Download + verify the WASM for one build. Throws on HTTP failure (caller
 * may fall back to the next build) and with `EngineIntegrityError` on a
 * manifest hash mismatch (caller must NOT fall back silently — see header).
 * When no manifest (or no entry for this file) exists, our own files are
 * used unverified and reported; files from another host are refused.
 */
export async function prepareEngineBuild(
  baseUrl: string,
  mode: EngineMode,
  onProgress?: LoadProgressFn,
  knownManifest?: EngineManifest | null,
  signal?: AbortSignal | null,
): Promise<PreparedEngine> {
  const manifest = knownManifest !== undefined ? knownManifest : await loadEngineManifest(baseUrl);
  const urls = resolveEngineUrls(baseUrl, mode, manifest);
  // Prompt 7: a manifest that does not list this build's complete pair
  // means the deployment did not ship it — fail before any request for
  // its files. (A null manifest means availability is unknown; the fetch
  // below then discovers it the old way.)
  if (manifest && !availableModes(manifest).includes(mode)) {
    throw new EngineBuildNotShippedError(mode);
  }
  const entry = manifest ? findManifestFile(manifest, urls.wasmFile) : undefined;
  if (!entry?.sha256) {
    // Another host's code never runs unchecked; for our own host it is worth a report.
    const missing = new Error(`No checksum for ${urls.wasmFile}: the engine manifest did not load`);
    if (isCrossOriginEngineBase(baseUrl)) throw missing;
    reportProblem('engine/integrity', missing);
  }
  const { bytes, fromCache } = await fetchWasmBytes(urls.wasmUrl, {
    expectedSize: entry?.size,
    // Same-origin: the service worker owns the persistent engine copy.
    // Cross-origin (CDN): no SW coverage, so keep the loader's Cache API copy.
    cacheName: isCrossOriginEngineBase(baseUrl)
      ? engineCacheName(
          manifest?.version ?? 'unknown',
          manifest ? manifestFingerprint(manifest) : undefined,
        )
      : undefined,
    onProgress,
    signal,
  });
  if (entry?.sha256) {
    const result = await verifyWasmIntegrity(new Uint8Array(bytes), entry.sha256);
    if (!result.ok) {
      await dropFromCaches(urls.wasmUrl);
      // Structured error: the English message is composed from the
      // catalogue as a fallback; the UI recomposes it in the active
      // locale from these fields via formatEngineError (engineErrors.ts).
      throw new EngineIntegrityError(
        t('en', 'errors.engineIntegrityFailed', {
          file: urls.wasmFile,
          expected: result.expected,
          actual: result.actual,
        }),
        { file: urls.wasmFile, expected: result.expected, actual: result.actual },
      );
    }
  }
  return {
    manifest,
    version: manifest?.version ?? null,
    wasmFile: urls.wasmFile,
    wasmSize: bytes.byteLength,
    fromCache,
    wasmUrl: URL.createObjectURL(new Blob([bytes], { type: 'application/wasm' })),
  };
}
