const CACHE_NAME = 'hamterm-static-v20';
const CACHE_PREFIX = 'hamterm-static-';
const CORE_ASSETS = [
  './','./index.html','./styles.css','./tokens.css','./companion.css',
  './app.js?v=20','./cloud-client.js?v=20','./companion.js?v=20','./workspace.js?v=20','./workspace.css','./phase1.css?v=20','./phase1.js?v=20','./product-v2.css?v=20','./product-v2.js?v=20','./manifest.webmanifest',
  './assets/icon.svg','./assets/hamterm-mascot.svg','./assets/mascot-idle.svg','./assets/mascot-thinking.svg',
  './assets/mascot-wink.svg','./assets/mascot-calm.svg','./assets/mascot-surprise.svg',
  './assets/mascot-sad.svg',
  './assets/mascot-face-idle.svg','./assets/mascot-face-thinking.svg','./assets/mascot-face-calm.svg',
  './assets/mascot-face-sad.svg','./assets/mascot-face-surprise.svg','./assets/mascot-face-wink.svg'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const refreshable = request.mode === 'navigate'
    || request.destination === 'script'
    || request.destination === 'style'
    || /\.(?:js|css|html)$/i.test(url.pathname);
  if (refreshable) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request, { cache: 'no-store' });
        if (response && response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        return await cache.match(request)
          || await cache.match('./index.html')
          || await cache.match('./')
          || Response.error();
      }
    })());
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response && response.ok) await cache.put(request, response.clone());
      return response;
    } catch { return Response.error(); }
  })());
});
