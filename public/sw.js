// Shows a friendly page that keeps trying when the site cannot be reached. Nothing personal is stored.
const PAGE = "/offline.html", CACHE = "connectoo-2";
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request(PAGE, { cache: "reload" })))); });
self.addEventListener("activate", (e) => e.waitUntil(Promise.all([self.clients.claim(), caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))])));
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate" || e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).then((r) => ([502, 503, 504].includes(r.status) ? caches.match(PAGE).then((p) => p ?? r) : r)).catch(async (err) => { const p = await caches.match(PAGE); if (p) return p; throw err; }));
});
