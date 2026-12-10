// Keeps the attendee pages (app, passport, ballot) available without signal.
// Always tries the network first, so a new deploy shows up right away; the saved
// copy is used only when the network fails. Database calls are never cached.
const CACHE = "omag50-pages-v3";
const PAGES = [
  "./", "index.html", "passport.html", "vote.html", "manifest.webmanifest",
  "css/styles.css", "config.js", "js/api.js", "js/card.js", "js/agenda-seed.js", "js/offline.js", "js/ics.js", "js/scan.js",
  "assets/omag50-logo-light.webp", "assets/icons/icon-192.png", "assets/icons/apple-touch-icon.png",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0",
  "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(PAGES.map((u) => c.add(new Request(u, { cache: "reload" })).catch(() => {}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("omag50-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  if (/supabase\.co$/.test(url.hostname)) return;                       // live data: never from a saved copy
  const ours = url.origin === self.location.origin;
  const cdn = /^(cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(url.hostname);
  if (!ours && !cdn) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req);
      if (res.ok && (res.type === "basic" || res.type === "cors")) cache.put(req, res.clone()).catch(() => {});
      return res;
    } catch (err) {
      // a scan opens passport.html?b=CODE: any saved copy of the page will do
      const hit = (await cache.match(req)) || (await cache.match(req, { ignoreSearch: true }));
      if (hit) return hit;
      if (req.mode === "navigate") return (await cache.match("index.html")) || Response.error();
      return Response.error();
    }
  })());
});
