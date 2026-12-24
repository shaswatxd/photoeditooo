import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleStaleChunk, installStaleBuildRecovery, isChunkLoadError, loadAhead, type StaleBuildEnv } from '../../src/utils/staleBuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../..');

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

function env(overrides: Partial<StaleBuildEnv> = {}): StaleBuildEnv {
  return {
    hasUnsavedWork: () => false,
    reload: vi.fn(),
    storage: memoryStorage(),
    now: () => 1_000_000,
    ...overrides,
  };
}

describe('code loaded ahead', () => {
  const reload = vi.fn();
  let win: EventTarget;

  /** An import that fails the way Vite's does: the event first, then the same error. */
  const failing = () => async () => {
    const error = new TypeError('Failed to fetch dynamically imported module: https://x/assets/A-1.js');
    win.dispatchEvent(Object.assign(new Event('vite:preloadError'), { payload: error }));
    throw error;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    reload.mockClear();
    win = Object.assign(new EventTarget(), { location: { reload }, sessionStorage: memoryStorage(), name: '' });
    vi.stubGlobal('window', win);
    installStaleBuildRecovery(() => false);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is asked for once more after a failure, without a reload or an error', async () => {
    const load = vi.fn(failing());
    const done = loadAhead(load);
    await vi.advanceTimersByTimeAsync(10_000);
    await done;
    expect(load).toHaveBeenCalledTimes(2);
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not change what happens to code that is needed now', async () => {
    void loadAhead(failing());
    await failing()().catch(() => undefined);
    await vi.advanceTimersByTimeAsync(10);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('does not reload while the page is being left, but does if the user stays', async () => {
    win.dispatchEvent(new Event('beforeunload'));
    await failing()().catch(() => undefined);
    await vi.advanceTimersByTimeAsync(10);
    expect(reload).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(5000);
    await failing()().catch(() => undefined);
    await vi.advanceTimersByTimeAsync(10);
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe('stale build recovery', () => {
  it('recognises chunk load failures from every major browser', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/A-1.js'))).toBe(true);
    expect(isChunkLoadError(new TypeError('error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/a.css'))).toBe(true);
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });

  it('reloads an empty editor onto the new build', () => {
    const e = env();
    expect(handleStaleChunk(e)).toBe(true);
    expect(e.reload).toHaveBeenCalledOnce();
  });

  it('never reloads automatically while a document is open', () => {
    const e = env({ hasUnsavedWork: () => true });
    expect(handleStaleChunk(e)).toBe(false);
    expect(e.reload).not.toHaveBeenCalled();
  });

  it('does not loop when the chunk is still missing right after a reload', () => {
    const storage = memoryStorage();
    let now = 1_000_000;
    const first = env({ storage, now: () => now });
    expect(handleStaleChunk(first)).toBe(true);

    now += 5_000;
    const second = env({ storage, now: () => now });
    expect(handleStaleChunk(second)).toBe(false);
    expect(second.reload).not.toHaveBeenCalled();

    now += 60_000;
    const later = env({ storage, now: () => now });
    expect(handleStaleChunk(later)).toBe(true);
  });

  it('still works when session storage is unavailable', () => {
    const throwing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    const e = env({ storage: throwing });
    expect(handleStaleChunk(e)).toBe(true);
    expect(e.reload).toHaveBeenCalledOnce();
  });

  it('vercel.json lets missing static files 404 instead of serving index.html', () => {
    const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')) as {
      rewrites: Array<{ source: string; destination: string }>;
    };
    const spa = config.rewrites.find((r) => r.destination === '/index.html');
    expect(spa).toBeDefined();
    const pattern = new RegExp(`^${spa!.source}$`);

    for (const missing of ['/assets/Old-abc123.js', '/models/x.tflite', '/mediapipe/x.wasm', '/api/proxy']) {
      expect(pattern.test(missing), missing).toBe(false);
    }
    for (const route of ['/', '/editor', '/some/deep/link']) {
      expect(pattern.test(route), route).toBe(true);
    }
  });

  it('service worker refuses to cache HTML under an asset URL', () => {
    const sw = fs.readFileSync(path.join(root, 'src/pwa/sw.template.js'), 'utf8');
    expect(sw).toMatch(/content-type[\s\S]*text\/html/);
    expect(sw).toContain('response.ok && !isHtml');
  });
});
