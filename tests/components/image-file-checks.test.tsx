import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { recognizeScreenshot } from '@/vision/client';

// A chosen file is checked before the browser decodes it: a small file can
// unpack to several gigabytes.

const h = vi.hoisted(() => ({ width: 0, height: 0, broken: false }));
const decode = vi.fn(() => Promise.reject(new Error('decoded')));

const image = (type = 'image/png', size?: number) => {
  const file = new File(['x'], 'board', { type });
  if (size) Object.defineProperty(file, 'size', { value: size });
  return file;
};

beforeEach(() => {
  Object.assign(h, { width: 800, height: 800, broken: false });
  decode.mockClear();
  URL.createObjectURL = vi.fn(() => 'blob:check');
  URL.revokeObjectURL = vi.fn();
  vi.stubGlobal('createImageBitmap', decode);
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise(() => {})),
  );
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = h.width;
      naturalHeight = h.height;
      onload?: () => void;
      onerror?: () => void;
      set src(_url: string) {
        queueMicrotask(() => (h.broken ? this.onerror?.() : this.onload?.()));
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('screenshot file checks', () => {
  it.each([
    ['an SVG', () => image('image/svg+xml'), /type is not supported/],
    ['a file without a type', () => image(''), /type is not supported/],
    ['a huge file', () => image('image/png', 20 * 1024 * 1024 + 1), /limit is 20 MB/],
  ])('refuses %s without opening it', async (_name, file, message) => {
    await expect(recognizeScreenshot(file(), { locale: 'en' })).rejects.toThrow(message);
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('refuses too many pixels before decoding', async () => {
    Object.assign(h, { width: 30_000, height: 30_000 });
    await expect(recognizeScreenshot(image(), { locale: 'en' })).rejects.toThrow(/megapixels/);
    expect(decode).not.toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:check');
  });

  it('explains a damaged image, and one that fails to decode, in the chosen language', async () => {
    h.broken = true;
    await expect(recognizeScreenshot(image(), { locale: 'hi' })).rejects.toThrow(/छवि खोली नहीं/);
    h.broken = false;
    await expect(recognizeScreenshot(image(), { locale: 'en' })).rejects.toThrow(/may be damaged/);
    expect(decode).toHaveBeenCalledTimes(1);
  });

  it('starts nothing after a cancel', async () => {
    const controller = new AbortController();
    const run = recognizeScreenshot(image(), { locale: 'en', signal: controller.signal });
    controller.abort();
    await expect(run).rejects.toBe(controller.signal.reason);
    expect(decode).not.toHaveBeenCalled();
  });
});
