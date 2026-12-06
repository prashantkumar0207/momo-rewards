/* Service worker: makes the customer card installable and lets it open offline.
   Network first for everything (so updates show up immediately); the cache is only
   a fallback when there is no internet. API calls are never cached. */
const CACHE = 'momo-card-v6';
const SHELL = ['/', '/assets/base.css', '/assets/app.css', '/assets/common.js', '/assets/app.js',
  '/assets/logo-96.png', '/assets/logo-512.png', '/assets/icon-192.png',
  '/assets/fonts/fraunces-latin-600-normal.woff2', '/assets/fonts/fraunces-latin-900-normal.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin') || url.pathname === '/poster') return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/')));
    return;
  }
  if (SHELL.includes(url.pathname)) {
    e.respondWith(
      fetch(e.request, { cache: 'no-cache' }).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(url.pathname, copy)); }
        return res;
      }).catch(() => caches.match(url.pathname))
    );
  }
});
