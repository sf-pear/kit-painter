// Kit Painter offline: the app's own files are kept as they are fetched, and served from that copy when there is
// no network. The network is always tried first, so a new version shows as soon as it is published. Kits and
// pictures live in IndexedDB, not here.
const CACHE = "kit-painter-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // The page is kept under one name whatever follows the "?" (a ?kit= link opens the same page).
    const key = e.request.mode === "navigate" ? new Request(url.origin + url.pathname) : e.request;
    try {
      const fresh = await fetch(e.request);
      if (fresh.ok) void cache.put(key, fresh.clone());
      return fresh;
    } catch (err) {
      const kept = await cache.match(key);
      if (kept) return kept;
      throw err;
    }
  })());
});
