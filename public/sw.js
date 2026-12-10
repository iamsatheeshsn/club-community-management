// CommunityOS member app service worker: caches static assets (JS/CSS/icons) only.
// Pages, API responses and uploaded files are never cached (they contain member data).
const CACHE = "communityos-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/") || /\.(svg|png|ico|woff2?)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
            return res;
          }),
      ),
    );
    return;
  }

  // Pages hold personal data, so they are never cached: network only, with an offline notice.
  if (req.mode === "navigate" && /^\/o\/[^/]+\/app(\/|$)/.test(url.pathname)) {
    e.respondWith(
      fetch(req).catch(
        () =>
          new Response("<!doctype html><meta name=viewport content='width=device-width'><body style='font-family:system-ui;padding:2rem;text-align:center;color:#0b1f4d'><h2>You are offline</h2><p>Reconnect to the internet and try again.</p></body>", {
            status: 503,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          }),
      ),
    );
  }
});
