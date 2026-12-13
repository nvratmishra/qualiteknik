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
const CACHE = 'pothole-v29';
// The camera model and its WebAssembly runtime are ~27 MB together, so they
// live in their own cache that survives app updates instead of being fetched
// again every time the interface changes. Bump MODELS when the model changes.
const MODELS = 'pothole-models-v2';
const heavy = (path) => path.startsWith('/pothole/models/') || path.startsWith('/pothole/layers/') || path.endsWith('.wasm');
const SHELL = ['/pothole', '/pothole/manifest.webmanifest', '/pothole/icon-192.png', '/pothole/icon-512.png'];

async function precache() {
  const c = await caches.open(CACHE);
  await c.addAll(SHELL);
  const page = await c.match('/pothole');
  const html = page ? await page.text() : '';
  const assets = [...new Set([...html.matchAll(/\/pothole\/assets\/[\w.-]+/g)].map((m) => m[0]))];
  await c.addAll(assets);
  // The fonts are named in the stylesheet, not the page: cache them too, so
  // the app keeps its typefaces offline from the first visit.
  const fonts = new Set();
  for (const a of assets.filter((u) => u.endsWith('.css'))) {
    const res = await c.match(a);
    const css = res ? await res.text() : '';
    for (const m of css.matchAll(/\/pothole\/assets\/[\w.-]+\.woff2/g)) fonts.add(m[0]);
  }
  if (fonts.size) await c.addAll([...fonts]);
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

async function cleanUp() {
  const keys = await caches.keys();
  const old = keys.filter((k) => k.startsWith('pothole-') && k !== CACHE && k !== MODELS);
  // Carry the model files over from older app caches before deleting them.
  const keep = await caches.open(MODELS);
  for (const k of old.filter((n) => !n.startsWith('pothole-models-'))) {
    const c = await caches.open(k);
    for (const req of await c.keys()) {
      if (!heavy(new URL(req.url).pathname) || (await keep.match(req))) continue;
      const res = await c.match(req);
      if (res) await keep.put(req, res);
    }
  }
  await Promise.all(old.map((k) => caches.delete(k)));
}

self.addEventListener('activate', (event) => {
  event.waitUntil(cleanUp().catch(() => {}).then(() => self.clients.claim()));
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

  const store = heavy(url.pathname) ? MODELS : CACHE;
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(store).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});
