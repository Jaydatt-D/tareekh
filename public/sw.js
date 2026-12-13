// Tareekh's offline helper: the last case pages a person opened, readable with
// no network (the next date, where, what to bring). Pages always come from the
// network first; the kept copy is used only when the network fails. The page
// itself says it is offline and that this is the copy from the last visit.
//
// Only a person's own pages are kept (My cases and case pages), never the
// console or the lawyer pages; signing out clears them.

const PAGES = "tareekh-pages-v1";
const ASSETS = "tareekh-assets-v1";
const KEEP_PAGES = 20;
// Old builds' files pile up after each release: only the newest are kept.
const KEEP_ASSETS = 300;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name !== PAGES && name !== ASSETS) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  // Signing out or in: the kept pages were someone else's.
  if (event.data === "forget-pages") event.waitUntil(caches.delete(PAGES));
});

const isPage = (url) => url.pathname === "/cases" || url.pathname.startsWith("/case/");
const isAsset = (url) => url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/fonts/");

async function trim(cache, keep) {
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - keep))) await cache.delete(old);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate" && isPage(url)) {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          // Kept in the background: the page still streams in as it comes.
          if (res.ok && res.type === "basic") {
            const copy = res.clone();
            event.waitUntil(
              (async () => {
                const cache = await caches.open(PAGES);
                await cache.put(req, copy);
                await trim(cache, KEEP_PAGES);
              })().catch(() => undefined),
            );
          }
          return res;
        } catch (err) {
          const cache = await caches.open(PAGES);
          const kept = (await cache.match(req)) ?? (await cache.match(req, { ignoreSearch: true }));
          if (kept) return kept;
          throw err;
        }
      })(),
    );
    return;
  }

  // Built files never change under the same name: kept once, served from the copy.
  if (isAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSETS);
        const kept = await cache.match(req);
        if (kept) return kept;
        const res = await fetch(req);
        if (res.ok) {
          const copy = res.clone();
          event.waitUntil(cache.put(req, copy).then(() => trim(cache, KEEP_ASSETS)).catch(() => undefined));
        }
        return res;
      })(),
    );
  }
});
