/**
 * service-worker.js — MY RULE BOOK Progressive Web App Service Worker
 * Provides offline legal reference access, precaching of core JSON datasets
 * and app shell, and transparent offline-cache signaling.
 */

// `vite build` replaces CACHE_VERSION and PRECACHE_STATIC_URLS in dist/ with a
// content hash and the real (hashed) file names. The values below apply when the
// source files are served directly; bump the version when changing them.
const CACHE_VERSION = 'mrb-v1.8.0';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const DATA_CACHE = `${CACHE_VERSION}-data`;

const PRECACHE_STATIC_URLS = [
  './',
  './index.html',
  './manifest.json',
  './css/fonts.css',
  './css/fonts/newsreader-latin-wght-normal.woff2',
  './css/fonts/newsreader-latin-wght-italic.woff2',
  './css/fonts/newsreader-latin-ext-wght-normal.woff2',
  './css/fonts/libre-franklin-latin-wght-normal.woff2',
  './css/fonts/libre-franklin-latin-ext-wght-normal.woff2',
  './css/fonts/noto-sans-devanagari-devanagari-wght-normal.woff2',
  './css/fonts/noto-serif-devanagari-devanagari-wght-normal.woff2',
  './css/themes.css',
  './css/style.css',
  './css/responsive.css',
  './js/app.js',
  './js/bookmarks.js',
  './js/categories.js',
  './js/guides.js',
  './js/i18n.js',
  './js/legal-updates.js',
  './js/letters.js',
  './js/navigation.js',
  './js/report.js',
  './js/rules.js',
  './js/search.js',
  './js/share.js',
  './js/storage.js',
  './assets/icons/icon.svg',
  './assets/icons/favicon.svg',
  './assets/icons/favicon.ico',
  './assets/icons/pwa-192x192.png',
  './assets/icons/pwa-512x512.png',
  './assets/icons/pwa-maskable-512x512.png',
  './assets/icons/apple-touch-icon.png',
  './src/assets/images/editorial_law_engraving_1796445096950.webp',
];

const PRECACHE_DATA_URLS = [
  './data/categories.json',
  './data/legislation.json',
  './data/rules.json',
  './data/updates.json',
  './data/articles.json',
  './data/guides.json',
  './data/letters.json',
  './data/search-words.json',
  './data/i18n/hi.json',
  './data/i18n/mr.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(STATIC_CACHE).then((cache) =>
        Promise.allSettled(PRECACHE_STATIC_URLS.map((url) => cache.add(url)))
      ),
      caches.open(DATA_CACHE).then((cache) =>
        Promise.allSettled(PRECACHE_DATA_URLS.map((url) => cache.add(url)))
      ),
    ]).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== STATIC_CACHE && k !== DATA_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Hosts may send `Vary: Origin`, which would stop module scripts from matching
// their precached copies.
const MATCH_OPTIONS = { ignoreVary: true };

function cloneWithOfflineHeader(cachedResponse) {
  const headers = new Headers(cachedResponse.headers);
  headers.set('X-MRB-Cache', 'offline-cache');
  return new Response(cachedResponse.body, {
    status: cachedResponse.status,
    statusText: cachedResponse.statusText,
    headers,
  });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const indexFallbackUrl = new URL('./index.html', self.registration.scope).href;

  // 1. Legal JSON Datasets: Network-First so users receive latest verified legal updates,
  // falling back to cached datasets tagged with X-MRB-Cache header when offline.
  if (
    url.origin === self.location.origin &&
    url.pathname.includes('/data/') &&
    url.pathname.endsWith('.json')
  ) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const copy = networkResponse.clone();
            caches.open(DATA_CACHE).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(async () => {
          const cached = await caches.match(request, MATCH_OPTIONS);
          if (cached) return cloneWithOfflineHeader(cached);
          return new Response(JSON.stringify({ error: 'Offline and not cached' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          });
        })
    );
    return;
  }

  // 2. Ready-made pages in read/ are not cached. Offline, the app shows the same entry.
  const page = url.pathname.match(/\/read\/\w+\/(?:(rule|guide|letter)\/([^/]+)\.html)?/);
  if (request.mode === 'navigate' && page) {
    const appUrl = new URL(page[1] ? `./#${page[1]}/${page[2]}` : './', self.registration.scope).href;
    event.respondWith(fetch(request).catch(() => Response.redirect(appUrl)));
    return;
  }

  // 3. HTML Navigation Requests: Network-First with cached index.html fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const copy = networkResponse.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(indexFallbackUrl, copy));
          }
          return networkResponse;
        })
        .catch(async () => {
          const cached = await caches.match(indexFallbackUrl);
          if (cached) return cached;
          return new Response(
            '<!doctype html><html><body style="font-family:Georgia,serif;padding:2rem;background:#F5F4F0;color:#14161F;"><h1>MY RULE BOOK — Offline</h1><p>This page is not cached yet. Reconnect once to cache the full edition for offline use.</p></body></html>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        })
    );
    return;
  }

  // 4. Static assets, fonts included: serve from cache, refresh in the background
  const isSameOriginAsset = url.origin === self.location.origin;
  if (isSameOriginAsset) {
    event.respondWith(
      caches.match(request, MATCH_OPTIONS).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && (response.ok || response.type === 'opaque')) {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
  }
});
