// Приложение целиком лежит в кеше и открывается без интернета. При изменении файлов поднимите номер версии.
const V = 'baram-4', names = (dir, ext, list) => list.split(' ').map(n => `${dir}/${n}.${ext}`);
const FILES = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', ...names('data', 'json', 'map places addr'), 'icons/icon.svg', 'icons/logo.svg', 'icons/logo-yellow.svg', ...['driver', 'dispatcher'].flatMap(a => [`${a}/`, `${a}/index.html`, `${a}/manifest.webmanifest`, `icons/${a}.svg`, `icons/${a}-180.png`, `icons/${a}-192.png`, `icons/${a}-512.png`]), 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  ...names('fonts', 'woff2', 'golos-latin golos-cyrillic golos-cyrillic-ext'), ...names('js', 'js', 'app menu geo map i18n icons store sim ui passenger driver dispatcher'), ...names('cars', 'webp', 'hatch-blue hatch-gray hatch-red hatch-silver hatch-white hatch-yellow hero sedan-black sedan-gray sedan-white top-hatch-blue top-hatch-gray top-hatch-red top-hatch-silver top-hatch-white top-hatch-yellow top-sedan-black top-sedan-gray top-sedan-white top-van-black top-van-gray top-van-silver top-van-white van-black van-gray van-silver van-white')];
// Дома в центре города: без интернета карта остаётся подробной. Остальные плитки попадают в кеш, когда их смотрят.
const CENTER = [-3, -2, -1, 0, 1, 2].flatMap(x => [-2, -1, 0, 1].map(y => `data/b/${x}_${y}.json`));
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(async c => { const fresh = f => new Request(f, { cache: 'reload' }); await c.addAll(FILES.map(fresh)); await Promise.allSettled(CENTER.map(f => c.add(fresh(f)))); await self.skipWaiting(); })));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('baram-') && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    // Файлы меняются только вместе с номером версии, поэтому старые и новые части не смешиваются.
    if (hit) return hit;
    const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r;
  }));
});
