// Einfacher Service Worker: Netzwerk zuerst, Cache als Offline-Fallback für die App selbst.
// v1.5.0: Daten werden nie zwischengespeichert – weder /api/ noch der NAS-Server (/nas/, dort liegen Datensätze und PDFs).
// Nur erfolgreiche Antworten kommen in den Cache; der Fallback auf die Startseite gilt nur für Seitenaufrufe (nicht für fehlende Skripte).
const CACHE = "findocu-v2";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/", "/manifest.webmanifest"])));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/nas/")) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE).then(async (c) => {
            await c.put(e.request, copy);
            // alte Programmdateien früherer Versionen entfernen (sonst wächst der Cache mit jedem Update)
            if (url.pathname === "/" || url.pathname.endsWith("/index.html")) {
              const html = await res.clone().text().catch(() => ""), keep = new Set((html.match(/\/assets\/[^"'\s)]+/g) || []));
              if (keep.size) for (const req of await c.keys()) { const p = new URL(req.url).pathname; if (p.startsWith("/assets/") && /index-[\w-]+\.(js|css)$/.test(p) && !keep.has(p)) await c.delete(req); }
            }
          });
        }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || (e.request.mode === "navigate" ? caches.match("/") : Response.error())))
  );
});
