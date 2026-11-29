/* eslint-disable no-restricted-globals */
// Pothole Detector service worker. Scope: /pothole (the host serves the app at
// /pothole without a trailing slash, so the scope must cover it; the host sends
// Service-Worker-Allowed: /pothole to permit that).
//
// Install: cache the page and every build asset it references, so the app
// works offline from the first visit (the main bundle loads before a new
// worker takes control, so runtime caching alone would miss it).
// Pages: network first, cached copy when offline. Built assets: cache first
// (their file names are content-hashed, so a cached copy is never stale).
const CACHE = 'pothole-v4';
const SHELL = ['/pothole', '/pothole/manifest.webmanifest', '/pothole/icon-192.png', '/pothole/icon-512.png'];

async function precache() {
  const c = await caches.open(CACHE);
  await c.addAll(SHELL);
  const page = await c.match('/pothole');
  const html = page ? await page.text() : '';
  const assets = [...new Set([...html.matchAll(/\/pothole\/assets\/[\w.-]+/g)].map((m) => m[0]))];
  await c.addAll(assets);
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('pothole-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !(url.pathname === '/pothole' || url.pathname.startsWith('/pothole/'))) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('/pothole', copy)); return res; })
        .catch(() => caches.match('/pothole'))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});
