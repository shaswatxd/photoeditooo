const SHELL_CACHE = 'photoeditooo-shell-v1';
const RUNTIME_CACHE = 'photoeditooo-runtime-v1';
const MODEL_CACHE = 'photoeditooo-models-v1';

const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => undefined)
  );
  // Do not force-activate over an active editing session; let the new worker
  // activate on the next navigation so unsaved work is never disrupted.
});

self.addEventListener('activate', (event) => {
  const allowed = new Set([SHELL_CACHE, RUNTIME_CACHE, MODEL_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !allowed.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Cache-first for immutable hashed bundles, AI models, MediaPipe WASM, and static data.
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/models/') ||
    url.pathname.startsWith('/mediapipe/') ||
    url.pathname.startsWith('/data/') ||
    url.pathname.startsWith('/templates/')
  ) {
    const cacheName =
      url.pathname.startsWith('/models/') || url.pathname.startsWith('/mediapipe/')
        ? MODEL_CACHE
        : RUNTIME_CACHE;

    event.respondWith(
      caches.open(cacheName).then(async (cache) => {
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
          if (response.ok) {
            caches.open(SHELL_CACHE).then((c) => c.put(request, response.clone())).catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match('/index.html').then((r) => r || caches.match('/')))
    );
  }
});
