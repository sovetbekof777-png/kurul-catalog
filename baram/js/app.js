import { loadCity, loadExtras, city, toXY, setHub, hubAt, regionAt } from './geo.js';
import { REGIONS } from './regions.js';
import { CityMap } from './map.js';
import * as store from './store.js';
import { seed, step, dayKey, gather, moveMe, orderOf } from './sim.js';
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
let map, mode = modes[root.dataset.app] || passenger, lastKey = '', ready = false, going = false;
setLang(store.ui.get().lang ?? 0);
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
    if (!map) return; const w = wide.matches, h = sheet.offsetHeight; app.dataset.low = !w && innerHeight - h < 250 ? '1' : ''; if (app.dataset.full !== '1' || w) map.setPad(w ? { l: sheet.offsetWidth + 16, t: 0, r: 0, b: 0 } : { l: 0, r: 0, t: 60, b: Math.max(0, h - 20) });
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
  // Где человек: если это другая область, открываем её карту.
  find(quiet) {
    navigator.geolocation.getCurrentPosition(async p => { const { latitude: a, longitude: b } = p.coords, r = regionAt(a, b); if (!r) return quiet || toast(t('geoFar')); if (quiet ? r.id !== city.id : (r.id !== city.id || city.hubs[r.town] !== city.hub) && !await this.goCity(r.id, r.town, true)) return; const q = toXY(a, b); setHub(r.town); store.ui.set({ town: r.town }); this.closeAll(); mode.here?.(q); this.refresh(); if (!quiet) toast(t('movedTo').replace('{n}', pick(city.hub.n))); }, () => quiet || toast(t('geoFail')), { enableHighAccuracy: true, timeout: 9000 });
  },
  // Другой город. В своей области карта просто переезжает, для другой загружаются её улицы.
  async goCity(id, town, still) {
    if (going) return false; const s = store.get(), far = id !== city.id;
    if ((mode === passenger && current(s)) || (mode === driver && orderOf(s, 'me'))) { toast(t(mode === passenger ? 'hasOrder' : 'endFirst')); return false; }
    if (far) {
      going = true; const me = s.drivers.me; if (s.me.online) store.commit(s => { s.me.online = false; });
      cover(true, `${t('opening')}: ${pick(REGIONS.find(r => r.id === id).towns[town])}`);
      try { await openCity(id, town, { ins: me.ins, rating: me.rating, votes: me.votes }); } catch (e) { console.error(e); going = false; cover(false); toast(t('noMap')); return false; }
      map.renew(); going = false;
    } else setHub(town);
    store.ui.set({ region: id, town }); store.commit(s => { gather(s, city.hub); if (mode === driver) moveMe(s); });
    for (const m of Object.values(modes)) m.moved?.(far); lastKey = ''; this.closeAll(); this.refresh(); mode.enter(far); if (far) { cover(false); extras(); } else if (!still && mode !== passenger) toast(pick(city.hub.n)); return true;
  },
  // Имя из профиля получает и тестовый водитель, за которого играет человек.
  synced() { store.commit(meName); this.refresh(); },
  reset() { store.dropPhotos(); store.forget(REGIONS.map(r => r.id)); store.ui.set({ user: null, name: '', prefs: null, ...Object.fromEntries(REGIONS.flatMap(r => ['draft', 'recent', 'addr'].map(k => [r.id === 'bishkek' ? k : k + '.' + r.id, null]))) }); store.replace(meName(seed())); location.replace(location.pathname); },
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
// Заставка: логотип, полоса загрузки и подпись.
function cover(on, text = '') { $('sptext').textContent = text; if (on) $('splash').hidden = false; $('splash').classList.toggle('off', !on); if (!on) setTimeout(() => { if ($('splash').classList.contains('off')) $('splash').hidden = true; }, 450); }
// Улицы области, её водители и заказы.
async function openCity(id, town = 0, me) {
  const prog = document.querySelector('.load i'), size = REGIONS.find(r => r.id === id).kb * 11; prog.style.width = '4%'; await loadCity(id, n => { prog.style.width = Math.min(96, 4 + n / size) + '%'; }); prog.style.width = '100%';
  setHub(town); let s = store.load(id); const fresh = !s || s.v !== 1; if (fresh) s = seed(); else if (s.src !== city.src || s.day !== dayKey()) s = seed(s); if (me) Object.assign(s.drivers.me, me); store.replace(meName(s));
  // Чтобы область открывалась без интернета, её файлы откладывает service worker.
  if (HIST) navigator.serviceWorker?.ready.then(r => r.active?.postMessage({ keep: id })).catch(() => {});
}
const extras = () => loadExtras().then(() => { map.dirty = true; mode.named?.(); A.refresh(); }).catch(() => {});
// Первый запуск: язык и город. Карту грузим только выбранной области.
function hello() {
  return new Promise(done => {
    const box = document.createElement('div'); box.id = 'hello'; $('splash').classList.add('ask'); $('splash').append(box);
    const draw = () => { if (mode !== passenger) $('spname').textContent = t(mode.name); box.innerHTML = `<div class="hl" role="radiogroup" aria-label="${t('language')}">${['Русский', 'Кыргызча'].map((n, i) => `<button type="button" role="radio" aria-checked="${lang() === i}" data-l="${i}">${n}</button>`).join('')}</div><h1>${t({ passenger: 'cityT', driver: 'cityDrv', dispatcher: 'cityDisp' }[mode.name])}</h1><div class="hc">${REGIONS.map(r => `<button type="button" data-r="${r.id}"><span><b>${pick(r.n)}</b><small>${pick(r.sub)}</small></span>${ic('go')}</button>`).join('')}</div>${A.canLocate ? `<button type="button" class="hg" data-g>${ic('here')}${t('geoAuto')}</button>` : ''}`; };
    const end = (id, town = 0) => { box.remove(); $('splash').classList.remove('ask'); store.ui.set({ region: id, town, lang: lang() }); done([id, town]); };
    box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.l) { setLang(+b.dataset.l); draw(); } else if (b.dataset.r) end(b.dataset.r); else navigator.geolocation.getCurrentPosition(p => { const r = regionAt(p.coords.latitude, p.coords.longitude); r ? end(r.id, r.town) : toast(t('geoFar')); }, () => toast(t('geoFail')), { timeout: 9000 }); }); draw();
  });
}

async function boot() {
  const bar = $('sptext'), u = store.ui.get(); let id = REGIONS.some(r => r.id === u.region) ? u.region : store.peek('bishkek') ? 'bishkek' : null, town = u.town || 0;
  if (!id) [id, town] = await hello();
  try { await openCity(id, town); await Promise.all([document.fonts?.load('500 13px "Golos Text"', 'Жңөү'), document.fonts?.load('600 13px "Golos Text"', 'Жң1')]).catch(() => {}); }
  catch (err) { console.error(err); bar.textContent = t('loadFail'); const b = $('spbtn'); b.hidden = false; b.textContent = t('reload'); b.onclick = () => location.reload(); return; }
  map = new CityMap($('map')); A.theme(); night.addEventListener('change', () => A.theme());
  map.onDrag = () => { mode.lift(); if (mode.pinOn?.()) pin.classList.add('up'); }; map.onRest = u => { pin.classList.remove('up'); mode.rest?.(u); };
  map.onTap = (h, w) => mode.tap ? mode.tap(h) : mode.pinOn?.() && (mode.lift(), map.go(w.x, w.y), setTimeout(() => mode.rest(true), 650)); map.scene = n => mode.scene(n);
  for (const m of Object.values(modes)) m.init(map, A); for (const p of Object.values(pages)) p.init?.(A);
  try { if (HIST) history.replaceState({ d: 0 }, ''); } catch {}
  ready = true;
  store.subscribe(() => A.refresh()); wide.addEventListener('change', () => { inert(); A.refresh(); mode.enter(); }); new ResizeObserver(() => A.layout()).observe(sheet);
  A.refresh(); map.settle = () => A.layout(); mode.enter(true); cover(false); extras();
  let was = current(store.get())?.st; setInterval(() => {
    if (going) return; store.commit(s => step(s)); const s = store.get(), now = Date.now(), it = stack.at(-1), st = current(s)?.st; mode.live?.(panel, s, now); it?.p.live?.(it.body, s, now, it.arg);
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
