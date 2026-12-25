'use client';

import { useEffect } from 'react';
import { StockfishClient } from '@/engine/stockfish.worker';
import { isMobileUserAgent } from '@/engine/engineManifest';
import { EnginePool, POOL_HASH_MB, poolSizeForHardware } from '@/engine/pool';
import type { EngineMode } from '@/lib/types';
import { useAnalysisStore } from '@/store/analysisStore';
import { useSettingsStore } from '@/store/settingsStore';
import { EngineIntegrityError, formatEngineError } from '@/engine/engineErrors';
import { reportProblem, type ProblemCode } from '@/lib/problems';

let sharedClient: StockfishClient | null = null;
let initPromise: Promise<StockfishClient> | null = null;
let loadAbort: AbortController | null = null;

/**
 * Test-only introspection (Round 2, Prompt 4): the engine configuration the
 * app ACTUALLY negotiated at runtime — build mode, build file, thread count
 * and hash of the primary client, and the fallback pool's size once a pool
 * exists. Exposed as `window.__engineDebug()` so the Playwright pool spec
 * can assert that cross-origin isolation selects the multi-threaded build
 * and that a non-isolated page really falls back to the single-thread pool
 * — the fallback path unit tests could previously only simulate with fake
 * engines (known issue K5). Read-only snapshot; inert in normal use.
 */
export interface EngineDebugInfo {
  /** Negotiated mode / build file / threads / hash of the primary client. */
  mode: EngineMode | null;
  buildFile: string | null;
  threads: number | null;
  hashMb: number | null;
  /** Latest run's pool and how many clients it started; null without one (multi). */
  poolSize: number | null;
  poolClientCount: number | null;
  poolThreads: number | null;
  poolHashMb: number | null;
}

const engineDebugState: EngineDebugInfo = {
  mode: null,
  buildFile: null,
  threads: null,
  hashMb: null,
  poolSize: null,
  poolClientCount: null,
  poolThreads: null,
  poolHashMb: null,
};

if (typeof window !== 'undefined') {
  const w = window as unknown as { __engineDebug?: () => EngineDebugInfo };
  w.__engineDebug = () => ({ ...engineDebugState });
}

export function getEngineClient(): Promise<StockfishClient> {
  if (!initPromise) {
    sharedClient = new StockfishClient();
    const client = sharedClient;
    try {
      const { settings } = useSettingsStore.getState();
      if (settings.threads > 0) client.threadOverride = settings.threads;
      if (settings.hashMb > 0) client.hashOverride = settings.hashMb;
      client.buildPreference = settings.engineBuild ?? 'auto';
    } catch {
      // settings unavailable; auto values apply
    }
    client.onLoadProgress = (percent, totalBytes) => {
      useAnalysisStore.getState().setEngineLoadProgress(percent, totalBytes);
    };
    loadAbort = new AbortController();
    client.loadSignal = loadAbort.signal;
    useAnalysisStore.getState().setEngineError(null);
    const forget = (e: unknown, problem: ProblemCode): void => {
      if (!client.loadSignal?.aborted) reportProblem(problem, e);
      // Allow a later call to retry with a fresh client.
      initPromise = null;
      sharedClient = null;
      useAnalysisStore.getState().setEngineLoadProgress(null);
      useAnalysisStore.getState().setEngineError(e);
    };
    client.on((r) => {
      if (r.type === 'error') forget(new Error(r.message), 'engine/crash');
    });
    initPromise = client
      .init()
      .then((info) => {
        engineDebugState.mode = info.mode;
        engineDebugState.buildFile = info.buildFile || null;
        engineDebugState.threads = client.threads;
        engineDebugState.hashMb = client.hashMb;
        const store = useAnalysisStore.getState();
        store.setEngine(info.engineName, info.mode);
        store.setEngineDetails({
          buildFile: info.buildFile || null,
          wasmSize: info.wasmSize,
          version: info.engineVersion,
        });
        store.setEngineLoadProgress(null);
        return client;
      })
      .catch((e: unknown) => {
        forget(e, e instanceof EngineIntegrityError ? 'engine/integrity' : 'engine/load');
        throw e;
      });
  }
  return initPromise;
}

/** Cancel the engine download, if one is running. */
export function cancelEngineLoad(): void {
  loadAbort?.abort();
}

/** Stop the shared engine's search. Unlike getEngineClient(), never loads one. */
export function stopEngine(): void {
  sharedClient?.stop();
}

/**
 * A parallel pool for one single-thread / lite analysis run: the shared engine
 * (with its own Hash) and more single-thread clients, Hash 32 MB each, analyzing
 * different positions concurrently (results still arrive in ply order — see pool.ts). The run that creates it
 * must terminate() it: idle engines would keep hundreds of MB. Returns null in
 * multi-thread mode, where exactly one multi-threaded client is used.
 */
export function createEnginePool(mode: EngineMode): EnginePool | null {
  if (mode === 'multi') return null;
  const { hardwareConcurrency, deviceMemory, userAgent } = navigator as Navigator & {
    deviceMemory?: number;
  };
  const tightMemory =
    mode === 'single' && (isMobileUserAgent(userAgent) || (deviceMemory ?? 8) <= 4);
  const size = poolSizeForHardware(hardwareConcurrency, tightMemory);
  engineDebugState.poolSize = size;
  engineDebugState.poolThreads = 1; // pool clients are created with threadOverride = 1 below
  engineDebugState.poolHashMb = POOL_HASH_MB; // …and hashOverride = POOL_HASH_MB
  engineDebugState.poolClientCount = 0;
  let shared = sharedClient;
  return new EnginePool({
    size,
    createClient: async () => {
      if (shared) {
        // Up to 430 MB that would otherwise sit idle. The page still needs it later.
        const client = shared;
        shared = null;
        client.stop();
        // The other engines start empty too; old searches would change the results.
        await client.newGame();
        engineDebugState.poolClientCount!++;
        return {
          analyze: (req, onInfo) => client.analyze(req, onInfo),
          stop: () => client.stop(),
          terminate: () => client.stop(),
        };
      }
      const client = new StockfishClient();
      client.buildPreference = mode;
      client.threadOverride = 1;
      client.hashOverride = POOL_HASH_MB;
      await client.init();
      engineDebugState.poolClientCount!++;
      return client;
    },
  });
}

/**
 * React hook exposing the shared engine's state. The engine is a ~95 MB
 * download that then compiles, so it loads only while `needed`; an analysis
 * run calls getEngineClient() itself. After a failure or a cancelled download
 * nothing restarts on its own: call getEngineClient() again.
 */
export function useEngine(needed: boolean): {
  ready: boolean;
  error: string | null;
  cancelled: boolean;
  loadProgress: number | null;
  loadBytes: number | null;
} {
  const ready = useAnalysisStore((s) => s.engineReady);
  // The RAW thrown value: the sentence is composed in the active locale at
  // render time (see engineErrors.ts), so it follows a language switch.
  const rawError = useAnalysisStore((s) => s.engineError);
  const loadProgress = useAnalysisStore((s) => s.engineLoadProgress);
  const loadBytes = useAnalysisStore((s) => s.engineLoadBytes);
  const locale = useSettingsStore((s) => s.settings.locale) ?? 'en';

  useEffect(() => {
    // The outcome, failures included, reaches the UI through the store.
    if (needed && !ready && rawError === null) getEngineClient().catch(() => {});
  }, [needed, ready, rawError]);

  const cancelled = rawError instanceof DOMException && rawError.name === 'AbortError';
  const error = rawError !== null && !cancelled ? formatEngineError(locale, rawError) : null;
  return { ready, error, cancelled, loadProgress, loadBytes };
}
