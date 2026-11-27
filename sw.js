const CACHE_NAME = 'holo-archive-v5-pwa-v3';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './app.bundle.js',
  './style.css',
  './gallery-config.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

async function cacheCardAssets() {
  const cache = await caches.open(CACHE_NAME);
  const config = await fetch('./gallery-config.json', {cache: 'reload'}).then(response => response.json());
  const assets = [...new Set([
    config.backAssets.base,
    config.backAssets.frame,
    config.backAssets.badge,
    config.backAssets.frameGoldMask,
    config.backAssets.badgeGoldMask,
    ...config.cards.flatMap(card => Object.values(card.assets)),
  ])];
  let cursor = 0;
  async function worker() {
    while (cursor < assets.length) {
      const url = assets[cursor++];
      try {
        await cache.add(url);
      } catch {}
    }
  }
  await Promise.all(Array.from({length: 3}, worker));
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_ASSETS);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith('holo-archive-') && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'CACHE_CARD_ASSETS') {
    event.waitUntil(cacheCardAssets().catch(() => {}));
  }
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const network = fetch(request);
      event.waitUntil(network.then(async response => {
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put('./index.html', response.clone());
        }
      }).catch(() => {}));
      try {
        return await network;
      } catch {
        return await caches.match('./index.html') || await caches.match('./');
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    const network = fetch(request);
    event.waitUntil(network.then(async response => {
      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
    }).catch(() => {}));
    try {
      return await network;
    } catch {
      return new Response('', {status: 504, statusText: 'Offline'});
    }
  })());
});
