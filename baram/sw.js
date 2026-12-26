// Приложение целиком лежит в кеше и открывается без интернета. При изменении файлов поднимите номер версии.
const V = 'baram-1', FILES = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'data/map.json', 'icons/icon.svg', 'icons/logo.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  ...['latin', 'cyrillic', 'cyrillic-ext'].map(n => `fonts/rubik-${n}-wght-normal.woff2`), ...['app', 'geo', 'map', 'i18n', 'store', 'sim', 'ui', 'passenger', 'driver', 'dispatcher'].map(n => `js/${n}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('baram-') && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; } return net;
  }));
});
