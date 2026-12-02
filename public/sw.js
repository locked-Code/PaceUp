/* PaceUp service worker — installability, offline fallback and synced page cache.
   Pages are cached only after the user visits them or runs “Sync from cloud”.
   Cached authenticated HTML is stored unencrypted for the device profile. */
const SHELL_CACHE = "paceup-shell-v3";
const PAGES_CACHE = "paceup-pages-v1";
const SHELL = ["/offline.html", "/brand/paceup-icon-192.png", "/brand/paceup-icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== SHELL_CACHE && key !== PAGES_CACHE).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

async function cachePage(request, response) {
  const type = response.headers.get("content-type") || "";
  if (!response.ok || !type.includes("text/html")) return;
  const cache = await caches.open(PAGES_CACHE);
  await cache.put(request, response.clone());
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          await cachePage(request, response);
          return response;
        } catch {
          const cached = await caches.match(request, { ignoreSearch: false });
          if (cached) return cached;
          const looser = await caches.match(request, { ignoreSearch: true });
          if (looser) return looser;
          return (await caches.match("/offline.html")) || new Response("Offline", { status: 503 });
        }
      })()
    );
    return;
  }

  const destination = request.destination;
  if (destination === "script" || destination === "style" || destination === "font" || destination === "image") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response.ok) await cache.put(request, response.clone());
          return response;
        } catch {
          return cached || Response.error();
        }
      })()
    );
  }
});
