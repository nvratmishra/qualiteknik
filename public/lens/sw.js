/* News Lens service worker: keeps the app, the last edition and the last two-hourly update on the phone, and shows push alerts.
   Bump VERSION when the caching rules change; app files have hashed names, so normal releases need no bump. */
const VERSION = "1";
const SHELL = "lens-shell-" + VERSION, DATA = "lens-data", FONTS = "lens-fonts";

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(["/lens", "/lens/manifest.webmanifest", "/lens/icons/icon-192.png", "/lens/icons/badge-96.png"])).catch(() => undefined));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("lens-shell-") && k !== SHELL).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function networkFirst(req, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(fallbackUrl || req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(fallbackUrl || req);
    if (hit) return hit;
    throw err;
  }
}
async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (url.pathname.startsWith("/lens/assets/") || url.pathname.startsWith("/lens/icons/")) { event.respondWith(cacheFirst(req, SHELL)); return; }
    if (req.mode === "navigate" && (url.pathname === "/lens" || url.pathname.startsWith("/lens/"))) { event.respondWith(networkFirst(req, SHELL, "/lens")); return; }
    if (url.pathname === "/news/index.html" || url.pathname === "/news/edition.json" || url.pathname === "/news/live.json") { event.respondWith(networkFirst(req, DATA)); return; }
    return;
  }
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") event.respondWith(cacheFirst(req, FONTS));
});

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { body: event.data ? event.data.text() : "" }; }
  event.waitUntil(self.registration.showNotification(d.title || "News Lens", {
    body: d.body || "",
    icon: "/lens/icons/icon-192.png",
    badge: "/lens/icons/badge-96.png",
    tag: d.tag || "lens",
    data: { url: d.url || "/lens" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/lens", location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.includes("/lens")) { await w.focus(); if ("navigate" in w) await w.navigate(target); return; }
    }
    await self.clients.openWindow(target);
  })());
});
