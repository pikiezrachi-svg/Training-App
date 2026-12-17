// Network-first service worker: always tries to load the newest version from
// GitHub, and falls back to the saved copy only when there is no internet.
const CACHE_NAME = "training-picker-2026-12-17-2";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        const cached =
          (await caches.match(request)) || (await caches.match(request, { ignoreSearch: true }));
        if (cached) {
          return cached;
        }
        if (request.mode === "navigate") {
          const page = await caches.match("./index.html", { ignoreSearch: true });
          if (page) {
            return page;
          }
        }
        return Response.error();
      })
  );
});
