/* Service Worker – wird beim Build von vite.config.ts mit Versions- und Precache-Liste gefüllt. */
const VERSION = '__VERSION__';
const PRECACHE = __PRECACHE__;
const SHELL_CACHE = `mtg-shell-${VERSION}`;
const IMAGE_CACHE = 'mtg-images-v1';
/* ~75 KB pro "normal"-Bild → ca. 1300 Einträge ≈ 100 MB */
const IMAGE_LIMIT = 1300;
const IMAGE_HOSTS = ['cards.scryfall.io', 'svgs.scryfall.io'];
const scope = self.registration.scope;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((c) => c.addAll(PRECACHE.map((p) => new URL(p, scope).href))).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mtg-shell-') && k !== SHELL_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - IMAGE_LIMIT; i++) await cache.delete(keys[i]);
}

async function image(request) {
  const cache = await caches.open(IMAGE_CACHE);
  const hit = await cache.match(request.url);
  if (hit) return hit;
  let res;
  try {
    // CORS-Anfrage vermeidet "opaque" Antworten (die im Speicherkontingent stark aufgebläht gezählt werden).
    res = await fetch(request.url, { mode: 'cors', credentials: 'omit' });
  } catch {
    res = await fetch(request); // Fallback: ggf. opaque
  }
  if (res.ok || res.type === 'opaque') {
    await cache.put(request.url, res.clone());
    trim(cache);
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (IMAGE_HOSTS.includes(url.hostname)) {
    event.respondWith(image(req).catch(() => Response.error()));
    return;
  }
  if (url.origin !== self.location.origin) return; // API-Cache übernimmt die App selbst

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match(new URL('./', scope).href).then((r) => r || Response.error())),
    );
    return;
  }
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
