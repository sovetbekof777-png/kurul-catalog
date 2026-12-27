// Приложение лежит в кеше и открывается без интернета. При изменении файлов поднимите номер V, при пересборке карт номер D.
const V = 'baram-7', D = 'baram-data-3', names = (dir, ext, list) => list.split(' ').map(n => `${dir}/${n}.${ext}`);
const FILES = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/logo.svg', 'icons/logo-yellow.svg', 'icons/ornament.svg', ...['driver', 'dispatcher'].flatMap(a => [`${a}/`, `${a}/index.html`, `${a}/manifest.webmanifest`, `icons/${a}.svg`, `icons/${a}-180.png`, `icons/${a}-192.png`, `icons/${a}-512.png`]), 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  ...names('fonts', 'woff2', 'golos-latin golos-cyrillic golos-cyrillic-ext'), ...names('js', 'js', 'app menu account geo map i18n icons store sim ui passenger driver dispatcher'), ...names('cars', 'webp', 'hatch-blue hatch-gray hatch-red hatch-silver hatch-white hatch-yellow hero sedan-black sedan-gray sedan-white top-hatch-blue top-hatch-gray top-hatch-red top-hatch-silver top-hatch-white top-hatch-yellow top-sedan-black top-sedan-gray top-sedan-white top-van-black top-van-gray top-van-silver top-van-white van-black van-gray van-silver van-white')];
// Карта страны откладывается целиком, а дома попадают в кеш, когда их смотрят.
const AREA = names('data/kg', 'json', 'map places addr');
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('baram-') && n !== V && n !== D).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data?.keep) e.waitUntil(caches.open(D).then(c => Promise.allSettled(AREA.map(async f => await c.match(f) || c.add(new Request(f, { cache: 'no-cache' })))))); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const map = u.pathname.includes('/data/');
  e.respondWith(caches.open(map ? D : V).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    // Файлы меняются только вместе с номером версии, поэтому старые и новые части не смешиваются.
    if (hit) return hit;
    const r = await fetch(map ? new Request(e.request, { cache: 'no-cache' }) : e.request); if (r.ok) c.put(e.request, r.clone()); return r;
  }));
});
