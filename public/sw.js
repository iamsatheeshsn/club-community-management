// CommunityOS member app service worker:
//  - caches static assets (JS/CSS/icons) only; pages, API responses and uploads are never cached (member data)
//  - shows Web Push notifications and opens the linked page when one is tapped
const CACHE = "communityos-v2";
const DEV = self.location.hostname === "localhost" || self.location.hostname === "127.0.0.1";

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
  if (DEV || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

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

/* ───────── Web Push ───────── */

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { body: e.data ? e.data.text() : "" };
  }
  // an open app updates its unread counts straight away
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => wins.forEach((w) => w.postMessage({ type: "new-content" }))));
  e.waitUntil(
    self.registration.showNotification(d.title || "CommunityOS", {
      body: d.body || "",
      icon: "/push-icon.png",
      badge: "/push-badge.png",
      tag: d.tag || undefined,
      renotify: !!d.tag,
      data: { url: d.url || "/" },
      vibrate: [80, 40, 80],
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (wins) => {
      const win = wins.find((w) => w.url.startsWith(self.location.origin));
      if (win) {
        try {
          await win.focus();
          await win.navigate(url);
          return;
        } catch {}
      }
      await self.clients.openWindow(url);
    }),
  );
});
