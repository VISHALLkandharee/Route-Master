// Shows offline.html when a dashboard page is opened without signal. It keeps
// nothing else, so the app itself always comes from the network.
// Raise the number when offline.html changes, or devices keep the old one.
const CACHE = "routemaster-offline-1";
const PAGE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(PAGE, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith("routemaster-offline-") && name !== CACHE)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(async (error) => {
      const page = await caches.match(PAGE);
      if (page) return page;
      throw error;
    }),
  );
});
