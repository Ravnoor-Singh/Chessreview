/**
 * Browser-side glue for screenshot recognition (used by ImageInput):
 * decode the chosen file to pixels, rasterize the app's five piece sets
 * to template planes, and run the pure pipeline in a Web Worker.
 *
 * Privacy: the file is decoded locally via createImageBitmap/canvas, the
 * piece SVGs are same-origin app assets, and the worker is same-origin.
 * No network request carries the user's image anywhere — "Images never
 * leave your device" is literally true.
 */

import { t, type Locale } from '@/i18n';
import { PIECE_KEYS, pieceSrc } from '@/lib/pieces';
import type { PipelineOutcome } from './pipeline';
import { TEMPLATE_SET_IDS } from './templates';
import type { PieceRaster, PieceRasterMap, RgbaImage } from './types';
import type { VisionWorkerRequest, VisionWorkerResponse } from './vision.worker';

/** Recognition itself broke, as opposed to a file that cannot be used. */
export class VisionWorkerError extends Error {
  override readonly name = 'VisionWorkerError';
}

/** Cap on the decoded image's long side (recognition needs far less). */
const MAX_DIMENSION = 1600;
/** Resolution at which piece glyphs are rasterized for templates. */
const RASTER_SIZE = 96;

/** SVG is left out: createImageBitmap cannot decode it. */
export const IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif';
const MAX_FILE_MB = 20;
/** Enough for a 50-megapixel phone photo; decoding takes 4 bytes per pixel. */
const MAX_MEGAPIXELS = 60;

/**
 * Refuse a file that is not a usable picture BEFORE its pixels are decoded.
 * The size comes from an <img>, which loads without decoding.
 */
async function checkImageFile(file: File, locale: Locale): Promise<void> {
  if (!IMAGE_TYPES.split(',').includes(file.type)) {
    throw new Error(t(locale, 'vision.unsupportedType'));
  }
  if (file.size > MAX_FILE_MB * 1024 * 1024) {
    throw new Error(t(locale, 'vision.fileTooLarge', { size: MAX_FILE_MB }));
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(t(locale, 'vision.unreadableImage')));
      img.src = url;
    });
    if (img.naturalWidth * img.naturalHeight > MAX_MEGAPIXELS * 1_000_000) {
      throw new Error(t(locale, 'vision.tooManyPixels', { size: MAX_MEGAPIXELS }));
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function decodeImageFile(file: File, locale: Locale): Promise<RgbaImage> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(t(locale, 'vision.unreadableImage'));
  });
  try {
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error(t(locale, 'vision.canvasUnavailable'));
    ctx.drawImage(bitmap, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    return { data: new Uint8ClampedArray(imageData.data), width, height };
  } finally {
    bitmap.close();
  }
}

async function rasterizePiece(set: string, key: string, locale: Locale): Promise<PieceRaster> {
  const res = await fetch(pieceSrc(set, key)).catch(() => null);
  if (!res?.ok) throw new Error(t(locale, 'vision.couldNotLoadArtwork', { set, key }));
  // createImageBitmap cannot decode SVG files, so this goes through an <img>.
  // Most sets have no width/height, which some browsers need to draw them.
  const svg = new DOMParser().parseFromString(await res.text(), 'image/svg+xml').documentElement;
  svg.setAttribute('width', String(RASTER_SIZE));
  svg.setAttribute('height', String(RASTER_SIZE));
  const url = URL.createObjectURL(new Blob([svg.outerHTML], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = RASTER_SIZE;
    canvas.height = RASTER_SIZE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error(t(locale, 'vision.canvasUnavailable'));
    ctx.drawImage(img, 0, 0, RASTER_SIZE, RASTER_SIZE);
    const { data } = ctx.getImageData(0, 0, RASTER_SIZE, RASTER_SIZE);
    const n = RASTER_SIZE * RASTER_SIZE;
    const gray = new Float32Array(n);
    const alpha = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
      alpha[i] = data[i * 4 + 3];
    }
    return { gray, alpha, width: RASTER_SIZE, height: RASTER_SIZE };
  } finally {
    URL.revokeObjectURL(url);
  }
}

let rastersPromise: Promise<PieceRasterMap[]> | null = null;

/** Rasterize the template piece sets once (cached for the session). */
function loadPieceRasters(locale: Locale): Promise<PieceRasterMap[]> {
  if (!rastersPromise) {
    rastersPromise = (async () => {
      const sets: PieceRasterMap[] = [];
      // One set at a time keeps this at twelve requests in flight.
      for (const set of TEMPLATE_SET_IDS) {
        const rasters = await Promise.all(
          PIECE_KEYS.map((key) => rasterizePiece(set, key, locale)),
        );
        sets.push(Object.fromEntries(PIECE_KEYS.map((key, i) => [key, rasters[i]])));
      }
      return sets;
    })();
    // A failed load (e.g. offline mid-session) must not poison the cache.
    rastersPromise.catch(() => {
      rastersPromise = null;
    });
  }
  return rastersPromise;
}

export interface VisionRunResult {
  outcome: PipelineOutcome;
  /** Wall time of the worker round trip, milliseconds. */
  totalMs: number;
}

let nextRequestId = 1;

export interface VisionRunOptions {
  locale: Locale;
  /** 'loading-pieces' means that the file passed its checks and may be
   * shown; 'detecting'/'recognizing' come from the worker. */
  onProgress?: (stage: 'loading-pieces' | 'detecting' | 'recognizing') => void;
  /** Aborting stops the worker and rejects with the signal's reason. */
  signal?: AbortSignal;
}

/** Run recognition for an image file in the vision worker. */
export async function recognizeScreenshot(
  file: File,
  { locale, onProgress, signal }: VisionRunOptions,
): Promise<VisionRunResult> {
  await checkImageFile(file, locale);
  signal?.throwIfAborted();
  onProgress?.('loading-pieces');
  const [image, sets] = await Promise.all([
    decodeImageFile(file, locale),
    loadPieceRasters(locale),
  ]);
  signal?.throwIfAborted();

  const id = nextRequestId++;
  const started = performance.now();
  return new Promise<VisionRunResult>((resolve, reject) => {
    const worker = new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module' });
    const onAbort = () => {
      worker.terminate();
      reject(signal?.reason as Error);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    const cleanup = () => {
      worker.terminate();
      signal?.removeEventListener('abort', onAbort);
    };
    worker.onmessage = (event: MessageEvent<VisionWorkerResponse>) => {
      const msg = event.data;
      if (!msg || msg.id !== id) return;
      if (msg.type === 'progress') {
        onProgress?.(msg.stage);
      } else if (msg.type === 'result') {
        cleanup();
        resolve({ outcome: msg.outcome, totalMs: performance.now() - started });
      } else {
        cleanup();
        reject(new VisionWorkerError(msg.message));
      }
    };
    worker.onerror = (event) => {
      cleanup();
      reject(new VisionWorkerError(event.message || t(locale, 'vision.workerFailed')));
    };
    const request: VisionWorkerRequest = { type: 'recognize', id, image, sets };
    // Transfer the image buffer (it is a fresh decode, safe to give away);
    // the piece rasters are shared session state, so they are cloned.
    worker.postMessage(request, [image.data.buffer]);
  });
}
