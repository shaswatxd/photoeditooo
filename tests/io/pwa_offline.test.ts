import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PRECACHE_MAX_BYTES, SHELL_FILES, buildId, precacheList, renderServiceWorker } from '../../src/pwa/precache';

const template = fs.readFileSync(path.resolve(process.cwd(), 'src/pwa/sw.template.js'), 'utf8');

describe('Offline file list', () => {
  const built = [
    { fileName: 'assets/index-abc.js', size: 200_000 },
    { fileName: 'assets/index-abc.css', size: 40_000 },
    { fileName: 'assets/ort-wasm-xyz.wasm', size: PRECACHE_MAX_BYTES + 1 },
    { fileName: 'assets/index-abc.js.map', size: 10 },
    { fileName: 'sitemap.xml', size: 500 },
  ];

  it('keeps the shell and small built files, but not huge ones, maps or non-assets', () => {
    const list = precacheList(built, ['/templates/camera.jpg']);
    for (const file of SHELL_FILES) expect(list).toContain(file);
    expect(list).toContain('/assets/index-abc.js');
    expect(list).toContain('/assets/index-abc.css');
    expect(list).toContain('/templates/camera.jpg');
    expect(list).not.toContain('/assets/ort-wasm-xyz.wasm');
    expect(list).not.toContain('/assets/index-abc.js.map');
    expect(list).not.toContain('/sitemap.xml');
  });

  it('gives a new build id only when the files change', () => {
    expect(buildId(['/a.js', '/b.js'])).toBe(buildId(['/b.js', '/a.js']));
    expect(buildId(['/a.js', '/b.js'])).not.toBe(buildId(['/a.js', '/c.js']));
  });

  it('writes a service worker that runs and lists the files', () => {
    const source = renderServiceWorker(template, 'test1', ['/', '/assets/a.js'], ['/assets/a.js']);
    expect(source).not.toMatch(/= __PRECACHE__|new Set\(__ALL_ASSETS__\)|'__BUILD_ID__'/);

    const listeners: Record<string, unknown> = {};
    const sandbox = {
      self: { addEventListener: (type: string, fn: unknown) => (listeners[type] = fn) },
      URL,
      Request: class {},
      caches: {},
      fetch: () => undefined,
    };
    vm.runInNewContext(`${source}\nthis.__out = { BUILD_ID, PRECACHE, ALL_ASSETS };`, sandbox);
    const out = (sandbox as unknown as { __out: { BUILD_ID: string; PRECACHE: string[]; ALL_ASSETS: Set<string> } }).__out;
    expect(out.BUILD_ID).toBe('test1');
    expect(out.PRECACHE).toEqual(['/', '/assets/a.js']);
    expect(out.ALL_ASSETS.has('/assets/a.js')).toBe(true);
    expect(Object.keys(listeners).sort()).toEqual(['activate', 'fetch', 'install', 'message']);
  });
});

describe('Service worker client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  function fakeWorker() {
    const handlers: (() => void)[] = [];
    return {
      state: 'installing' as string,
      postMessage: vi.fn(),
      addEventListener: (_type: string, fn: () => void) => handlers.push(fn),
      fire(state: string) {
        this.state = state;
        handlers.forEach((fn) => fn());
      },
    };
  }

  it('says once when the first install is ready for offline use', async () => {
    const worker = fakeWorker();
    const registration = { installing: worker, waiting: null, addEventListener: vi.fn() };
    vi.stubGlobal('navigator', {
      serviceWorker: { controller: null, register: vi.fn(async () => registration), addEventListener: vi.fn() },
    });
    const { registerServiceWorker, isUpdateWaiting } = await import('../../src/pwa/serviceWorkerClient');
    const onReady = vi.fn();
    registerServiceWorker(onReady);
    await Promise.resolve();
    await Promise.resolve();
    worker.fire('installed');
    worker.fire('activated');
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(isUpdateWaiting()).toBe(false);
  });

  it('reports a waiting update and switches to it on request', async () => {
    const worker = fakeWorker();
    const registration = { installing: worker, waiting: null, addEventListener: vi.fn() };
    const containerListeners = vi.fn();
    vi.stubGlobal('navigator', {
      serviceWorker: { controller: {}, register: vi.fn(async () => registration), addEventListener: containerListeners },
    });
    const { registerServiceWorker, isUpdateWaiting, applyUpdate } = await import('../../src/pwa/serviceWorkerClient');
    const onReady = vi.fn();
    registerServiceWorker(onReady);
    await Promise.resolve();
    await Promise.resolve();
    worker.fire('installed');
    expect(isUpdateWaiting()).toBe(true);
    expect(onReady).not.toHaveBeenCalled();

    expect(applyUpdate()).toBe(true);
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(containerListeners).toHaveBeenCalledWith('controllerchange', expect.any(Function), { once: true });
  });
});

describe('Install prompt', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('keeps the browser install prompt even if it fires before any screen mounts', async () => {
    const handlers: Record<string, (e: Event) => void> = {};
    vi.stubGlobal('window', {
      addEventListener: (type: string, fn: (e: Event) => void) => (handlers[type] = fn),
      matchMedia: () => ({ matches: false }),
      navigator: {},
    });
    vi.stubGlobal('navigator', { onLine: true, userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130' });
    const { promptPwaInstall } = await import('../../src/hooks/usePwaInstall');

    expect(await promptPwaInstall()).toBe('unavailable');
    const prompt = vi.fn(async () => undefined);
    handlers.beforeinstallprompt({
      preventDefault: vi.fn(),
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted', platform: 'web' }),
    } as unknown as Event);

    expect(await promptPwaInstall()).toBe('accepted');
    expect(prompt).toHaveBeenCalledTimes(1);
    // A prompt can be shown only once.
    expect(await promptPwaInstall()).toBe('unavailable');
  });
});
