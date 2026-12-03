// Cache only this product's public application files. User records stay in the workspace's existing device storage.
const name = 'bonuspips-skill-proof-device-v1';
const prefix = 'bonuspips-skill-proof-device-';
const root = new URL('./', self.location.href);
const shell = new URL('./index.html', root).href;
const paths = [
  shell, './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-touch.png',
  '/assets/favicon.svg', '/assets/brand.css', '/assets/common.js', '/assets/device-offline.js', '/assets/tasky-demo.js'
].map(path => new URL(path, root).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(name);
    await cache.addAll(paths.map(path => new Request(path, { credentials: 'omit', cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== name) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const address = url.href === root.href && request.mode === 'navigate' ? shell : url.href;
  if (!paths.includes(address)) return;
  event.respondWith((async () => {
    const cache = await caches.open(name);
    try {
      const response = await fetch(address, { credentials: 'omit', cache: 'no-cache' });
      if (response.ok && !response.redirected) {
        try { await cache.put(address, response.clone()); } catch { /* Online use still works when storage is full. */ }
      }
      if (response.status < 500) return response;
      return await cache.match(address) || response;
    } catch {
      return await cache.match(address) || Response.error();
    }
  })());
});
