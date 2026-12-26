import { loadCity, city, toXY } from './geo.js';
import { CityMap } from './map.js';
import * as store from './store.js';
import { seed, step, dayKey } from './sim.js';
import { setLang, lang, t, esc } from './i18n.js';
import { mount, ic, btn, toast } from './ui.js';
import passenger from './passenger.js';
import driver from './driver.js';
import dispatcher, { samplePol } from './dispatcher.js';

const $ = id => document.getElementById(id), roles = { passenger, driver, dispatcher };
const app = $('app'), panel = $('panel'), float = $('float'), pin = $('pin'), wide = matchMedia('(min-width: 900px)');
let map, role = null, installEvent = null;
setLang(store.ui.get().lang ?? 0);

function chrome() {
  $('roles').innerHTML = Object.keys(roles).map(k => `<a href="#${k}" ${roles[k] === role ? 'aria-current="page"' : ''}>${t(k)}</a>`).join('');
  $('lang').innerHTML = `<span ${lang() ? '' : 'class="on"'}>Рус</span><span ${lang() ? 'class="on"' : ''}>Кыр</span>`; $('lang').setAttribute('aria-label', lang() ? 'Русский язык' : 'Кыргыз тили');
  $('zin').setAttribute('aria-label', t('zoomIn')); $('zout').setAttribute('aria-label', t('zoomOut'));
}
const A = {
  refresh() {
    if (!role) return; const s = store.get();
    app.dataset.full = role.full() ? '1' : ''; app.dataset.tone = role.tone();
    mount(panel, role.view(s)); mount(float, role.float(s) + install()); role.live?.(panel, s, Date.now());
    pin.hidden = !role.pinOn(); pin.className = role.pinKind?.() || 'a'; this.layout();
  },
  // Сообщаем карте, какая её часть закрыта панелью.
  layout() {
    if (!map) return; const f = app.dataset.full && !wide.matches, w = wide.matches; const p = w ? { l: panel.offsetWidth + (role.dock ? 0 : 16), t: 0, r: 0, b: 0 } : { l: 0, r: 0, t: role === driver ? 76 : role.dock ? 84 : 56, b: f ? 0 : panel.offsetHeight - (role.dock ? 0 : 16) };
    map.setPad(p); const [x, y] = map.mid(); pin.style.left = x + 'px'; pin.style.top = y + 'px'; app.style.setProperty('--sheet', (w ? 0 : panel.offsetHeight) + 'px'); app.style.setProperty('--left', p.l + 'px');
  },
  focus(id) { requestAnimationFrame(() => $(id)?.focus()); },
  located(p, done) { const q = toXY(p.coords.latitude, p.coords.longitude); Math.hypot(q.x, q.y) > 16000 ? toast(t('geoFar')) : done(q); },
  photo(id) { const box = $('viewer'), d = store.get().drivers[id], src = !d.ins.sample && store.photo(id); $('viewpic').innerHTML = src ? `<img src="${src}" alt="${t('insTitle')}">` : samplePol(); $('viewx').textContent = t('close'); box.showModal(); },
  reset() { store.dropPhotos(); store.ui.set({ draft: null, recent: [] }); store.replace(seed()); location.reload(); },
};
function show() {
  const k = location.hash.slice(1), r = roles[k] || roles[store.ui.get().role] || passenger; if (r === role) return;
  role = r; store.ui.set({ role: r.name }); app.dataset.role = r.name; map.scene = n => role.scene(n); map.use(r.theme, lang()); panel._html = null; float._html = null; panel.innerHTML = ''; chrome(); A.refresh(); r.enter(); document.title = 'BARAM, ' + t(r.name).toLowerCase();
}
// Установка на телефон: работает, когда приложение открыто по своему адресу, а не внутри чужой страницы.
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone, ios = /iphone|ipad/i.test(navigator.userAgent);
const install = () => self === top && !standalone && role === passenger && (installEvent || ios) && role.float(store.get()) && !store.ui.get().noInstall ? `<button type="button" class="round wide inst" data-act="install">${ic('phone')}<span>${t('install')}</span></button>` : '';
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; A.refresh(); });
addEventListener('appinstalled', () => { installEvent = null; store.ui.set({ noInstall: 1 }); A.refresh(); });

document.addEventListener('click', e => {
  $('toast').classList.remove('on'); const el = e.target.closest('[data-act]'); if (!el || el.disabled || !role) return; const a = el.dataset.act;
  if (a === 'install') { if (installEvent) installEvent.prompt(); else toast(t('iosInstall')); return; }
  role.act(a, el);
});
document.addEventListener('input', e => role?.input?.(e.target.id, e.target.value));
document.addEventListener('change', e => { if (e.target.type === 'file') role?.file?.(e.target); });
document.addEventListener('keydown', e => { if (!$('viewer').open) role?.key?.(e); });
$('lang').onclick = () => { setLang(lang() ? 0 : 1); store.ui.set({ lang: lang() }); map?.use(role.theme, lang()); chrome(); A.refresh(); };
$('viewx').onclick = () => $('viewer').close(); $('viewer').onclick = e => { if (e.target === $('viewer')) $('viewer').close(); };

async function boot() {
  const bar = $('sptext'); bar.textContent = t('loading');
  try { await loadCity(n => { bar.textContent = `${t('loading')}, ${Math.round(n / 1024)} КБ`; }); await document.fonts?.load('500 13px Rubik', 'Жңөү').catch(() => {}); }
  catch (err) { console.error(err); bar.textContent = t('loadFail'); const b = $('spbtn'); b.hidden = false; b.textContent = t('reload'); b.onclick = () => location.reload(); return; }
  const old = store.load(); if (!old || old.v !== 1 || old.src !== city.src) store.replace(seed()); else if (old.day !== dayKey()) store.replace(seed(old));
  map = new CityMap($('map')); map.settle = () => A.layout();
  map.onDrag = () => { role.lift(); if (role.pinOn()) pin.classList.add('up'); }; map.onRest = u => { pin.classList.remove('up'); role.rest(u); }; map.onTap = (h, w) => role.tap ? role.tap(h) : role.pinOn() && (role.lift(), map.go(w.x, w.y), setTimeout(() => role.rest(true), 600));
  $('zin').onclick = () => { role.lift(); map.zoom(1.5); }; $('zout').onclick = () => { role.lift(); map.zoom(1 / 1.5); };
  for (const r of Object.values(roles)) r.init(map, A);
  store.subscribe(() => A.refresh()); addEventListener('hashchange', show); wide.addEventListener('change', () => { A.refresh(); role.enter(); }); new ResizeObserver(() => A.layout()).observe(panel);
  show(); $('splash').classList.add('off'); setTimeout(() => $('splash').remove(), 500);
  setInterval(() => { store.commit(s => step(s)); role.live?.(panel, store.get(), Date.now()); }, 400);
}
boot();
if ('serviceWorker' in navigator && self === top && /^(https:|http:\/\/(localhost|127\.))/.test(location.href)) navigator.serviceWorker.register('sw.js').catch(() => {});
