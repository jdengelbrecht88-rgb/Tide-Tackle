/*
 * Tide & Tackle service worker: makes the app open and work offline.
 *
 * Built by the `serviceWorker` plugin in vite.config.ts, which fills in the
 * build version and the list of every file in the build. Don't edit the
 * generated dist/sw.js.
 *
 * - App files: precached on install, served cache-first (they're hashed).
 * - Pages: network first, falling back to the cached app when offline.
 * - Map tiles: cached as you view them (up to MAX_TILES), so maps you've
 *   looked at still show offline. Nothing is downloaded in bulk.
 * - Weather, tides and place lookups are NOT cached here; the app keeps
 *   its own copy of the last forecast for each spot.
 */
const VERSION = __VERSION__;
const PRECACHE = __PRECACHE__;
const APP_CACHE = `tt-app-${VERSION}`;
const TILE_CACHE = 'tt-tiles-v1';
const MAX_TILES = 600;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(APP_CACHE).then((c) => c.addAll(PRECACHE)));
  // Don't skipWaiting here: the page shows "Update ready" and asks first.
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('tt-app-') && k !== APP_CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

async function trimTiles() {
  const cache = await caches.open(TILE_CACHE);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Map tiles: cache-first, refreshed in the background when online.
  if (url.hostname.endsWith('tile.openstreetmap.org')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(TILE_CACHE);
        const hit = await cache.match(req);
        const network = fetch(req)
          .then(async (res) => {
            if (res.ok) {
              await cache.put(req, res.clone());
              trimTiles();
            }
            return res;
          })
          .catch(() => null);
        if (hit) {
          event.waitUntil(network);
          return hit;
        }
        return (await network) || Response.error();
      })(),
    );
    return;
  }

  if (url.origin !== self.location.origin) return; // APIs go straight to the network

  // Page loads: try the network for the latest app, fall back to the cached one.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(async () => (await caches.match('./index.html', { ignoreSearch: true })) || (await caches.match('./')) || Response.error()),
    );
    return;
  }

  // App files: cache-first.
  event.respondWith(
    (async () => {
      const hit = await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && url.pathname.includes('/assets/')) {
        const cache = await caches.open(APP_CACHE);
        cache.put(req, res.clone());
      }
      return res;
    })(),
  );
});

/* ---------- Notifications (new family posts) ---------- */

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'Tide & Tackle';
  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, {
        body: data.body || '',
        icon: './icons/icon-192.png',
        badge: './icons/icon-192.png',
        tag: data.tag || undefined,
        data: { url: data.url || '#/family' },
      });
      // If the app is open, let it pull in the new post.
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      open.forEach((c) => c.postMessage('tt-feed-changed'));
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(`./${(event.notification.data && event.notification.data.url) || '#/family'}`, self.registration.scope).href;
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of open) {
        if ('focus' in c) {
          await c.focus();
          if ('navigate' in c) await c.navigate(target).catch(() => undefined);
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
