/* Zenqonix Bots service worker — network-first with offline resilience.
   Mobile users on flaky data must never get a dead browser error page:
   navigations fall back to a cached copy, and to the offline shell when
   nothing is cached. Authenticated HTML (dashboard etc.) is NEVER cached —
   it contains per-user money data and would leak across accounts on a
   shared device. Only public pages + static assets are stored. */

const CACHE = "zenqonix-shell-v1";
const OFFLINE_PAGE = "/offline.html";

/* Public, per-user-agnostic shell pages. NOT "/" — that HTML depends on the
   session and must never be served from cache to another user. */
const SHELL = ["/welcome", "/download", OFFLINE_PAGE, "/manifest.webmanifest", "/brand/icon-192.png", "/brand/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // CoinGecko etc. untouched
  if (url.pathname.startsWith("/api/")) return; // money/auth endpoints: never cached
  if (url.pathname === "/sw.js") return; // SW update checks must always hit the network

  // Hashed, immutable build assets: cache-first.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
            return res;
          }),
      ),
    );
    return;
  }

  // Page navigations: network-first, cached copy when offline, offline shell
  // as the last resort (kept fresh by the fetch that just succeeded).
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && (url.pathname === "/welcome" || url.pathname === "/download")) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((hit) => hit || caches.match(OFFLINE_PAGE) || Response.error()),
        ),
    );
    return;
  }

  // Other same-origin GETs (brand images, manifest, icons): stale-while-revalidate.
  event.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || network;
    }),
  );
});
