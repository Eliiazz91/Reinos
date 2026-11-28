const scope = self.registration.scope;
const prefix = 'cronicas-assets-' + scope + '-';
const cacheName = prefix + 'fase-1-renovada-v1';
const shell = [
  './', 'index.html', 'manifest.webmanifest', 'style.css', 'game.mjs', 'runtime.mjs',
  'skin.mjs', 'explorer.mjs', 'enhancements.mjs', 'game-data.json', 'vendor/phaser.min.js',
  'vendor/fonts/cinzel.woff2', 'icons/cronicas-192.png', 'icons/cronicas-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(shell);
    const response = await cache.match(new URL('game-data.json', scope));
    const data = await response.json();
    const intro = data.scenes.Inicio.flatMap(actor => [...actor.looks, ...actor.sounds]);
    await cache.addAll([...new Set(intro)].map(file => 'assets/' + file));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const path = request.url.slice(scope.length);
  if (path.startsWith('assets/')) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      const hit = await cache.match(request);
      if (hit) return hit;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })());
  } else if (request.mode === 'navigate' && ['', '?', 'index.html'].includes(path.split('?')[0])) {
    event.respondWith(fetch(request).catch(() => caches.match(new URL('index.html', scope))));
  } else if (shell.includes(path)) {
    event.respondWith(fetch(request).catch(() => caches.match(request)));
  }
});
