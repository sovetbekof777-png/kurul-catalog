import { loadCity, loadExtras, city, toXY, onMap, nameAt, withTown } from './geo.js';
import { CityMap } from './map.js';
import * as store from './store.js';
import { seed, step, dayKey, isActive } from './sim.js';
import { setLang, lang, t, pick } from './i18n.js';
import { mount, ic, toast, untoast } from './ui.js';
import passenger, { current } from './passenger.js';
import driver from './driver.js';
import dispatcher from './dispatcher.js';
import menu from './menu.js';
import account, { user } from './account.js';

const $ = id => document.getElementById(id), app = $('app'), panel = $('panel'), sheet = $('sheet'), float = $('float'), side = $('side'), pin = $('pin'), host = $('stack');
const modes = { passenger, driver, dispatcher }, pages = { ...menu, ...account, ...passenger.pages, ...driver.pages, ...dispatcher.pages };
const wide = matchMedia('(min-width: 900px)'), hover = matchMedia('(hover: hover) and (pointer: fine)'), night = matchMedia('(prefers-color-scheme: dark)'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const EASE = 'cubic-bezier(.32,.72,0,1)', stack = [];
const root = document.documentElement, HIST = self === top;
// Три приложения на одном коде. Какое открыто, написано на странице: index.html, driver/index.html, dispatcher/index.html.
const APPS = { passenger: './', driver: 'driver/', dispatcher: 'dispatcher/' };
let map, mode = modes[root.dataset.app] || passenger, lastKey = '', ready = false;
// Пока человек не выбрал язык сам, берём язык телефона.
setLang(store.ui.get().lang ?? (/^ky/i.test(navigator.language || '') ? 1 : 0));
if (mode !== passenger) $('spname').textContent = t(mode.name);

const move = (el, frames, ms = 380) => el.animate(frames, { duration: calm.matches ? 0 : ms, easing: EASE });
const A = {
  get map() { return map; }, get mode() { return mode.name; }, wide: () => wide.matches, depth: () => stack.length, canLocate: HIST && 'geolocation' in navigator,
  refresh() {
    if (!ready) return; const s = store.get(), k = mode.name + mode.key(s), fresh = k !== lastKey, was = fresh && lastKey ? sheet.offsetHeight : 0; lastKey = k;
    app.dataset.mode = mode.name; app.dataset.full = mode.full?.() ? '1' : ''; if (fresh) app.dataset.fold = mode.folded?.(s) ? '1' : '';
    mount(panel, mode.view(s)); mount(float, mode.float(s)); mount(side, sideView(s)); mode.live?.(panel, s, Date.now());
    if (fresh) { panel.scrollTop = 0; const d = sheet.offsetHeight - was; if (was && !wide.matches && Math.abs(d) > 4) move(sheet, [{ transform: `translateY(${d}px)` }, { transform: 'none' }]); if (was) move(panel, [{ opacity: 0 }, { opacity: 1 }], 260); }
    $('grab').setAttribute('aria-label', t('sheetToggle')); const on = mode.pinOn?.(); pin.hidden = !on; if (on) { pin.className = mode.pinKind(); const b = pin.querySelector('.bub'), x = mode.pinText(); if (b.firstChild.textContent !== x) b.firstChild.textContent = x; }
    stack.forEach((p, i) => i === stack.length - 1 && draw(p)); this.layout(); sync();
  },
  // Сообщаем карте, какая её часть закрыта панелью.
  layout() {
    if (!map) return; const w = wide.matches, h = sheet.offsetHeight; app.dataset.low = !w && innerHeight - h < 250 ? '1' : ''; if (app.dataset.full !== '1' || w) map.setPad(w ? { l: sheet.offsetWidth + 16, t: 0, r: 0, b: 0 } : { l: 0, r: 0, t: mode === dispatcher ? 112 : 60, b: Math.max(0, h - 20) });
    const [x, y] = map.mid(); pin.style.transform = `translate(${x}px,${y}px)`; app.style.setProperty('--sheet', (w ? 0 : h) + 'px');
  },
  open(name, arg) {
    const p = pages[name], el = document.createElement('section'); el.className = p.modal ? 'modal' : p.bare ? 'page bare' : 'page'; el.dataset.page = name; el.tabIndex = -1;
    el.innerHTML = p.modal ? `<div class="scrim" data-act="back"></div><div class="card" role="dialog" aria-modal="true"><div class="grab"></div><div class="body" data-scroll="body"></div></div>` : `<header><button type="button" class="ib" data-act="back" aria-label="${t('back')}">${ic(p.bare ? 'x' : 'back')}</button><h1></h1></header><div class="body" data-scroll="body"></div>`;
    const it = { name, arg, p, el, body: el.querySelector('.body') }, under = stack.at(-1); stack.push(it); host.append(el); draw(it); inert(); p.enter?.(it.body, arg);
    if (p.modal) { move(el.children[0], [{ opacity: 0 }, { opacity: 1 }], 260); move(el.children[1], [{ transform: 'translateY(100%)' }, { transform: 'none' }]); }
    else { const side = name === 'menu' ? '-100%' : '100%'; move(el, [{ transform: `translateX(${side})` }, { transform: 'none' }]); if (under && !under.p.modal) move(under.el, [{ transform: 'none' }, { transform: 'translateX(-24%)' }]); }
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true }); sync();
  },
  close() {
    const it = stack.pop(); if (!it) return; const { el, p } = it, under = stack.at(-1); el.style.pointerEvents = 'none'; el.inert = true; let a;
    if (p.modal) { move(el.children[0], [{ opacity: 1 }, { opacity: 0 }], 240).onfinish = null; el.children[0].style.opacity = 0; a = move(el.children[1], [{ transform: 'none' }, { transform: 'translateY(100%)' }], 280); el.children[1].style.transform = 'translateY(100%)'; }
    else { const to = `translateX(${it.name === 'menu' ? '-100%' : '100%'})`; a = move(el, [{ transform: 'none' }, { transform: to }], 340); el.style.transform = to; if (under && !under.p.modal) move(under.el, [{ transform: 'translateX(-24%)' }, { transform: 'none' }], 340); }
    a.onfinish = a.oncancel = () => el.remove(); inert(); p.closed?.(it.arg); under && draw(under);
  },
  closeTo(n) { while (stack.length > n) this.close(); }, closeAll() { this.closeTo(0); },
  back() { if (HIST && hist > 0 && !busy) history.back(); else if (undo()) this.refresh(); },
  // Вопрос с двумя кнопками. Возвращает true, если согласились.
  ask(o) { return new Promise(done => this.open('ask', { ...o, done })); },
  // На сайте у каждого приложения свой адрес. Внутри закрытой рамки перейти нельзя, поэтому там экран меняется на месте.
  openApp(name) { if (HIST) { location.href = new URL(APPS[name], document.baseURI); return; } this.closeAll(); mode = modes[name]; untoast(); this.refresh(); mode.enter(); },
  theme() { const p = store.ui.get().theme || 'light', dark = p === 'dark' || (p === 'auto' && night.matches); document.documentElement.dataset.theme = dark ? 'dark' : 'light'; tint(); map?.use(dark ? 'dark' : 'light', lang()); },
  lang(l) { setLang(l); store.ui.set({ lang: l }); this.theme(); stack.forEach(p => { p.body._html = null; draw(p); }); this.refresh(); },
  buzz(p) { if (store.ui.get().vib !== false) try { navigator.vibrate?.(p); } catch {} },
  // Где человек. quiet: спросили сами при запуске, поэтому об отказе молчим.
  find(quiet) {
    navigator.geolocation.getCurrentPosition(p => { const q = toXY(p.coords.latitude, p.coords.longitude); if (!onMap(q.x, q.y)) return quiet || toast(t('geoFar')); mode.here?.(q, quiet); this.refresh(); }, () => quiet || toast(t('geoFail')), { enableHighAccuracy: true, timeout: 9000 });
  },
  // Город не спрашиваем: первый раз просим показать место, а дальше определяем сами, если это разрешили.
  autoFind() { if (!this.canLocate || !mode.here) return; if (!store.ui.get().geo) { store.ui.set({ geo: 1 }); return this.find(true); } navigator.permissions?.query({ name: 'geolocation' }).then(p => { if (p.state === 'granted') this.find(true); }).catch(() => {}); },
  // Имя из профиля получает и тестовый водитель, за которого играет человек.
  synced() { store.commit(meName); this.refresh(); },
  reset() { store.dropPhotos(); store.ui.set({ user: null, name: '', prefs: null, geo: null, draft: null, recent: null, addr: null }); store.replace(meName(seed())); location.replace(location.pathname); },
  async share(text) { try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(text); toast(t('copied')); } catch { toast(t('noShare')); } },
};
const sideView = s => (hover.matches ? `<div class="zoom"><button type="button" data-act="zin" aria-label="${t('zoomIn')}">${ic('plus')}</button><button type="button" data-act="zout" aria-label="${t('zoomOut')}">${ic('minus')}</button></div>` : '') + (mode.locate?.(s) ? `<button type="button" class="fab" data-act="locate" aria-label="${t('myPlace')}">${ic('here')}</button>` : '');
function draw(it) { const { p, el, body, arg } = it, s = store.get(), h = el.querySelector('header h1'); if (h) { const x = typeof p.title === 'function' ? p.title(arg, s) : p.title ? t(p.title) : ''; if (h.textContent !== x) h.textContent = x; } if (mount(body, p.view(arg, s))) p.after?.(body, arg, s); p.live?.(body, s, Date.now(), arg); }
// Полоса телефона над страницей повторяет цвет того, что под ней.
function tint() { const dark = document.documentElement.dataset.theme === 'dark', top = stack.at(-1)?.name; document.querySelector('meta[name=theme-color]').content = ['menu', 'drive', 'login'].includes(top) ? (dark ? '#0B0A08' : '#17150F') : top ? (dark ? '#1E1D1A' : '#FFFFFF') : dark ? '#23221E' : '#F6F4F0'; }
function inert() { tint(); $('main').inert = !!stack.length && !wide.matches; sheet.inert = float.inert = !!stack.length; stack.forEach((p, i) => { p.el.inert = i < stack.length - 1; }); app.dataset.open = stack.length ? '1' : ''; }

for (const id of ['app', 'main', 'stack']) $(id).addEventListener('scroll', e => { if (e.target.id === id) e.target.scrollTop = e.target.scrollLeft = 0; });

// Кнопка «Назад» на телефоне закрывает экраны приложения по одному.
let hist = 0, busy = false;
const level = () => stack.length + (mode.level?.(store.get()) || 0);
function undo() { if (stack.length) A.close(); else if (mode.level?.(store.get())) mode.back(); else return false; return true; }
function sync() {
  if (!HIST || busy || !ready) return; const l = level();
  try { if (l < hist) { busy = true; const n = l - hist; hist = l; history.go(n); setTimeout(() => { busy = false; }, 400); } else { while (hist < l) history.pushState({ d: ++hist }, ''); } } catch {}
}
addEventListener('popstate', e => { const d = e.state?.d || 0; if (busy) { busy = false; hist = d; sync(); return; } hist = d; let n = 0; while (level() > d && n++ < 9) if (!undo()) break; A.refresh(); });

document.addEventListener('click', e => {
  untoast(); const el = e.target.closest('[data-act]'); if (!el || el.disabled || !ready) return; const { act: a, id, arg } = el.dataset, it = stack.at(-1);
  if (a === 'back') return A.back(); if (a === 'open') return A.open(id, arg); if (a === 'menu') return A.open('menu'); if (a === 'app') return A.openApp(id); if (a === 'login') return A.login();
  if (a === 'zin' || a === 'zout') { mode.lift(); return map.zoomTo(a === 'zin' ? 1.6 : 1 / 1.6); }
  if (it && it.el.contains(el)) it.p.act?.(a, el, it.arg); else mode.act(a, el);
});
document.addEventListener('input', e => { const it = stack.at(-1); (it?.el.contains(e.target) ? it.p : mode).input?.(e.target.id, e.target.value, it?.arg); });
document.addEventListener('change', e => { if (e.target.type === 'file') stack.at(-1)?.p.file?.(e.target); });
document.addEventListener('keydown', e => { const it = stack.at(-1); if (e.key === 'Escape' && level()) { e.preventDefault(); return A.back(); } if (it) it.p.key?.(e, it.arg); else mode.press?.(e); });
// Список под клавиатурой: прокрутка прячет её.
panel.addEventListener('touchmove', e => { if (document.activeElement?.id === 'q' && !e.target.closest('input')) document.activeElement.blur(); }, { passive: true });

// Нижняя панель: потянуть вниз, чтобы свернуть, вверх, чтобы раскрыть.
{ const g = $('grab'); let y0 = null, dy = 0, ft; const fold = v => { app.dataset.fold = v ? '1' : ''; clearTimeout(ft); ft = setTimeout(() => { A.layout(); mode.refit?.(); }, 360); };
  g.addEventListener('pointerdown', e => { y0 = e.clientY; dy = 0; g.setPointerCapture(e.pointerId); sheet.getAnimations().forEach(a => a.cancel()); });
  g.addEventListener('pointermove', e => { if (y0 == null) return; dy = e.clientY - y0; sheet.style.transform = `translateY(${dy > 0 ? Math.min(dy, sheet.offsetHeight * 0.6) : dy * 0.15}px)`; });
  const end = () => { if (y0 == null) return; y0 = null; const s = sheet.style.transform; sheet.style.transform = ''; if (s) move(sheet, [{ transform: s }, { transform: 'none' }], 300); if (mode.full?.()) { if (dy > 90) A.back(); } else if (dy > 36) fold(true); else if (dy < -36) app.dataset.fold ? fold(false) : mode.pull?.(); };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end); g.addEventListener('click', () => { if (Math.abs(dy) < 6 && !mode.full?.()) fold(!app.dataset.fold); }); }

const meName = s => { const n = user()?.name, me = s.drivers.me; me.n = n ? [n, n] : ['Азамат', 'Азамат']; return s; };
// Карта готова: убираем заставку.
function cover() { $('splash').classList.add('off'); setTimeout(() => { $('splash').hidden = true; }, 450); }
// Прежде у каждой области была своя карта. Один раз переносим оттуда поездки, адреса и страховку в общие координаты.
const WAS = { bishkek: [42.8746, 74.6036], osh: [40.5283, 72.7985], manas: [40.9333, 72.995], ik: [42.4907, 78.3936] };
function carry() {
  const u = store.ui.get(), ui = { one: 1 }; if (u.one) return {}; const old = { no: 0, orders: [], me: null }, addr = {}, more = [], recent = []; let from = null;
  for (const [id, [la, lo]] of Object.entries(WAS)) {
    const k = id === 'bishkek' ? '' : '.' + id, s = store.old('baram.v1' + k), here = id === (u.region || 'bishkek'), a = u['addr' + k] || {};
    const at = p => { if (!p) return p; const q = toXY(la - p.y / 111132, lo + p.x / (111320 * Math.cos(la * Math.PI / 180))), x = Math.round(q.x), y = Math.round(q.y); return { ...p, x, y, n: p.n && withTown(p.n, x, y) }; };
    for (const o of s?.orders || []) if (o.src === 'me' && !isActive(o)) old.orders.push({ ...o, id: 'o' + k + o.no, closed: true, from: at(o.from), to: at(o.to) });
    if (s) { old.no = Math.max(old.no, s.no); if (here || !old.me) old.me = s.drivers.me; }
    for (const f of ['home', 'work']) if (a[f] && (here || !addr[f])) addr[f] = at(a[f]);
    more.push(...(a.more || []).map(at)); recent.push(...(u['recent' + k] || []).map(at)); if (here) { from = at(u['draft' + k]?.from); if (!from && k) { const c = at({ x: 0, y: 0 }); from = { ...c, n: nameAt(c.x, c.y) }; } }
    if (k) ui['addr' + k] = ui['recent' + k] = ui['draft' + k] = undefined;
  }
  if (more.length) addr.more = more.slice(0, 12); old.orders.sort((a, b) => a.t.created - b.t.created);
  Object.assign(ui, { region: undefined, town: undefined, addr, recent: recent.slice(0, 6), draft: from ? { screen: 'home', from } : null });
  return { ui, from, old: old.me && { ...old, drivers: { me: old.me } } };
}
// Улицы страны, водители и заказы.
async function openMap() {
  const prog = document.querySelector('.load i'), size = 42e3; prog.style.width = '4%'; await loadCity(n => { prog.style.width = Math.min(96, 4 + n / size) + '%'; }); prog.style.width = '100%';
  const was = carry(); let s = store.load(); if (!s || s.v !== 2) s = seed(was.old, was.from || store.ui.get().draft?.from); else if (s.src !== city.src || s.day !== dayKey()) s = seed(s, s.drivers.me);
  store.replace(meName(s)); if (was.ui) { store.ui.set(was.ui); store.drop(Object.keys(WAS).map(id => 'baram.v1' + (id === 'bishkek' ? '' : '.' + id))); }
  // Чтобы приложение открывалось без интернета, карту откладывает service worker.
  if (HIST) navigator.serviceWorker?.ready.then(r => r.active?.postMessage({ keep: 'map' })).catch(() => {});
}
const extras = () => loadExtras().then(() => { map.dirty = true; mode.named?.(); A.refresh(); }).catch(() => {});

async function boot() {
  const bar = $('sptext');
  try { await openMap(); await Promise.all([document.fonts?.load('500 13px "Golos Text"', 'Жңөү'), document.fonts?.load('600 13px "Golos Text"', 'Жң1')]).catch(() => {}); }
  catch (err) { console.error(err); bar.textContent = t('loadFail'); const b = $('spbtn'); b.hidden = false; b.textContent = t('reload'); b.onclick = () => location.reload(); return; }
  map = new CityMap($('map')); A.theme(); night.addEventListener('change', () => A.theme());
  map.onDrag = () => { mode.lift(); if (mode.pinOn?.()) pin.classList.add('up'); }; map.onRest = u => { pin.classList.remove('up'); mode.rest?.(u); };
  map.onTap = (h, w) => mode.tap ? mode.tap(h) : mode.pinOn?.() && (mode.lift(), map.go(w.x, w.y), setTimeout(() => mode.rest(true), 650)); map.scene = n => mode.scene(n);
  for (const m of Object.values(modes)) m.init(map, A); for (const p of Object.values(pages)) p.init?.(A);
  try { if (HIST) history.replaceState({ d: 0 }, ''); } catch {}
  ready = true;
  store.subscribe(() => A.refresh()); wide.addEventListener('change', () => { inert(); A.refresh(); mode.enter(); }); new ResizeObserver(() => A.layout()).observe(sheet);
  A.refresh(); map.settle = () => A.layout(); mode.enter(true); cover(); extras(); A.autoFind();
  let was = current(store.get())?.st; setInterval(() => {
    store.commit(s => step(s), true); const s = store.get(), now = Date.now(), it = stack.at(-1), st = current(s)?.st; mode.live?.(panel, s, now); it?.p.live?.(it.body, s, now, it.arg);
    if (st !== was) { was = st; if (mode !== passenger) return; if (st === 'waiting') { A.buzz([180, 90, 180]); if (stack.length) toast(t('waiting')); } if (st === 'going') A.buzz(60); }
  }, 400);
}
// Старые ссылки baram/#driver и baram/#dispatcher ведут в отдельные приложения.
const old = mode === passenger && HIST && APPS[location.hash.slice(1)];
if (old) location.replace(new URL(old, document.baseURI)); else boot();
// Вернулись кнопкой «Назад» из другого приложения: язык и тему могли поменять там.
addEventListener('pageshow', e => { if (e.persisted && ready) A.lang(store.ui.get().lang ?? 0); });
if ('serviceWorker' in navigator && self === top && /^(https:|http:\/\/(localhost|127\.))/.test(location.href)) {
  // Новая версия включается сама, если человек ещё ничего не нажал. Иначе при следующем открытии.
  const old = navigator.serviceWorker.controller; let used = false; addEventListener('pointerdown', () => { used = true; }, { once: true, capture: true });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (old && !used) location.reload(); });
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
