// Template: vite.config.ts fills in the placeholders and writes dist/sw.js.
/* global self, caches, fetch, URL, Request, __PRECACHE__, __ALL_ASSETS__ */
const BUILD_ID = '__BUILD_ID__';
/** The app shell and every built file small enough to fetch up front. */
const PRECACHE = __PRECACHE__;
/** Every file under /assets/ in this build, used to drop files from older builds. */
const ALL_ASSETS = new Set(__ALL_ASSETS__);

const PRECACHE_CACHE = `photoeditooo-precache-${BUILD_ID}`;
const RUNTIME_CACHE = 'photoeditooo-runtime-v1';
const MODEL_CACHE = 'photoeditooo-models-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(PRECACHE_CACHE).then((cache) =>
      // One file that fails to load must not stop the rest from being kept.
      // Low priority: what the open page asks for comes first.
      Promise.allSettled(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload', priority: 'low' }))))
    )
  );
  // Do not force-activate over an active editing session; the page asks for it
  // (see SKIP_WAITING below) only when no project is open.
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const allowed = new Set([PRECACHE_CACHE, RUNTIME_CACHE, MODEL_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !allowed.has(k)).map((k) => caches.delete(k))))
      .then(() => caches.open(RUNTIME_CACHE))
      .then(async (cache) => {
        // Hashed files from older builds are never requested again.
        for (const request of await cache.keys()) {
          const path = new URL(request.url).pathname;
          if (path.startsWith('/assets/') && !ALL_ASSETS.has(path)) await cache.delete(request);
        }
      })
      .then(() => caches.open(MODEL_CACHE))
      .then(async (cache) => {
        // An engine without a version in its address may be older than the code that uses it.
        for (const request of await cache.keys()) {
          const url = new URL(request.url);
          if (url.pathname.startsWith('/mediapipe/') && !url.search) await cache.delete(request);
        }
      })
      .catch(() => undefined)
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  // Vercel Web Analytics (script and page-view beacons) always go to the network.
  if (url.pathname.startsWith('/_vercel/')) return;

  // Cache-first for immutable hashed bundles, AI models, MediaPipe WASM, PDF.js data and static data.
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/models/') ||
    url.pathname.startsWith('/mediapipe/') ||
    url.pathname.startsWith('/data/') ||
    url.pathname.startsWith('/templates/') ||
    url.pathname.startsWith('/pdfjs/')
  ) {
    const cacheName =
      url.pathname.startsWith('/models/') || url.pathname.startsWith('/mediapipe/')
        ? MODEL_CACHE
        : RUNTIME_CACHE;

    event.respondWith(
      caches.match(request, { cacheName: PRECACHE_CACHE }).then(async (precached) => {
        if (precached) return precached;
        const cache = await caches.open(cacheName);
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        // Never store an HTML page under a script/model URL: an SPA fallback for a
        // missing file would otherwise be served from cache for that URL forever.
        const isHtml = (response.headers.get('content-type') || '').includes('text/html');
        if (response.ok && !isHtml) {
          cache.put(request, response.clone()).catch(() => undefined);
        }
        return response;
      })
    );
    return;
  }

  // Network-first with cache fallback for HTML navigation requests.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && url.pathname === '/') {
            const copy = response.clone();
            caches.open(PRECACHE_CACHE).then((c) => c.put('/', copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() =>
          caches
            .match(request, { cacheName: PRECACHE_CACHE })
            .then((r) => r || caches.match('/index.html', { cacheName: PRECACHE_CACHE }))
            .then((r) => r || caches.match('/'))
        )
    );
  }
});
