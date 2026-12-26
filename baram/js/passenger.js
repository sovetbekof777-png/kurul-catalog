import { t, pick, esc, som, dist, mins, hm, lang, tripsWord } from './i18n.js';
import { city, route, nameAt, search, snap, along } from './geo.js';
import * as store from './store.js';
import { price, eta, makeOrder, cancel, isActive, posOf, progress, isFree, SPEED, offerFor, dayKey } from './sim.js';
import { ic, star, drop, carArt, plate, btn, leg, live, toast } from './ui.js';

const TFS = ['econom', 'comfort', 'minivan'], GOOD = ['tagClean', 'tagPolite', 'tagCalm'], BAD = ['tagLate', 'tagFast', 'tagDirty'];
const d = { screen: 'home', field: 'to', from: null, to: null, tf: 'econom', q: '', stars: 0, tags: [], ...(store.ui.get().draft || {}) };
let map, app, plan = null, lastFit = 0, touched = 0, etas = {}, etaAt = 0;
const save = () => store.ui.set({ draft: { screen: ['home', 'tariff'].includes(d.screen) ? d.screen : 'home', from: d.from, to: d.to, tf: d.tf } });
const go = s => { d.screen = s; save(); app.refresh(); camera(true); };
export const current = s => [...s.orders].reverse().find(o => o.src === 'me' && !o.closed && (isActive(o) || o.st === 'done' || (o.st === 'cancelled' && o.by === 'dispatcher')));
const spot = p => { const s = snap(p.x, p.y); return s && s.d < 150 ? { x: Math.round(s.x), y: Math.round(s.y) } : { x: Math.round(p.x), y: Math.round(p.y) }; };
function makePlan() { plan = d.from && d.to ? route(d.from, d.to) : null; if (plan && plan.len < 250) plan = null; etaAt = 0; }
const canLocate = self === top && 'geolocation' in navigator;

export default {
  theme: 'light', name: 'passenger',
  init(m, a) { map = m; app = a; if (!d.from) { const p = city.places.find(p => /ЦУМ/.test(p.n[0])) || city.places[0]; d.from = { x: p.x, y: p.y, n: p.n }; } if (d.screen === 'tariff') { makePlan(); if (!plan) d.screen = 'home'; } },
  enter() { camera(true); },
  lift: () => { touched = performance.now(); },
  rest(user) {
    if (!user) return; const cur = current(store.get()); if (cur || !['home', 'pick'].includes(d.screen)) return;
    const w = map.world(...map.mid()), p = spot(w); p.n = nameAt(w.x, w.y); if (d.screen === 'home') d.from = p; else d.draft = p; save(); app.refresh();
  },
  pinOn: () => !current(store.get()) && ['home', 'pick'].includes(d.screen), pinKind: () => d.screen === 'pick' && d.field === 'to' ? 'b' : 'a',
  full: () => !current(store.get()) && ['search', 'trips'].includes(d.screen),
  tone() { const o = current(store.get()); return o ? (o.st === 'search' || o.st === 'waiting' ? 'yellow' : '') : d.screen === 'home' ? 'yellow' : ''; },
  float() { return !current(store.get()) && d.screen === 'home' ? `<button type="button" class="round wide" data-act="trips">${ic('clock')}<span>${t('trips')}</span></button>${canLocate ? `<button type="button" class="round" data-act="locate" aria-label="${t('myPlace')}">${ic('here')}</button>` : ''}` : ''; },

  view(s) {
    const o = current(s); if (o) return orderView(s, o);
    if (d.screen === 'search') return searchView(s);
    if (d.screen === 'pick') { const p = d.draft || d[d.field]; return `<h1>${t(d.field)}</h1><p class="addr">${drop(d.field === 'to' ? 'b' : 'a')}<span>${esc(pick(p?.n))}</span></p><p class="mut">${t('dragMap')}</p><div class="two">${btn('search-back', t('back'), 'ghost')}${btn('pick-ok', t('done'), 'main')}</div>`; }
    if (d.screen === 'trips') return tripsView(s);
    if (d.screen === 'tariff' && plan) return tariffView(s);
    const pop = city.places.slice(0, 8);
    return `<h1>${t('whereTo')}</h1><div class="fields"><button type="button" data-act="edit" data-id="from">${drop('a')}<span><small>${t('pickupHere')}</small>${esc(pick(d.from.n))}</span></button><button type="button" data-act="edit" data-id="to">${drop('b')}<span class="ph">${t('searchPh')}</span>${ic('search')}</button></div>
    <div class="chips" data-scroll="pop">${pop.map((p, i) => `<button type="button" data-act="place" data-id="${i}">${esc(pick(p.n))}</button>`).join('')}</div><p class="fine">${t('demo')}</p>`;
  },
  live(root, s, now) {
    const o = current(s); if (!o) { if (d.screen === 'tariff' && now - etaAt > 8000) { etaAt = now; const f = {}; TFS.forEach(k => { f[k] = eta(s, d.from, k); }); etas = f; app.refresh(); } return; }
    const f = progress(o, now); if (o.st === 'going') live(root, { eta: mins(o.approach.sec * (1 - f)), left: dist(o.approach.len * (1 - f)) }); if (o.st === 'trip') { live(root, { eta: mins(o.sec * (1 - f)), left: dist(o.len * (1 - f)) }); const b = root.querySelector('.track i'); if (b) b.style.width = f * 100 + '%'; }
    if (performance.now() - lastFit > 3500 && performance.now() - touched > 7000) camera(false);
  },
  scene(now) {
    const s = store.get(), T = Date.now(), o = current(s), car = (x, kind, big) => { const p = posOf(s, x, T); return { ...p, kind, big }; };
    if (o && o.driver && o.st !== 'done') { const p = posOf(s, s.drivers[o.driver], T), trip = o.st === 'trip'; return { routes: o.st === 'waiting' ? [{ pts: o.route.pts }] : [{ pts: trip ? o.route.pts : o.approach.pts, at: p }], pins: trip ? [{ ...o.to, kind: 'b' }] : [{ ...o.from, kind: 'a' }, ...(o.st === 'waiting' ? [{ ...o.to, kind: 'b' }] : [])], cars: [{ ...p, kind: 'free', big: true }] }; }
    const free = Object.values(s.drivers).filter(x => isFree(s, x)).map(x => car(x, 'free'));
    if (o && o.st === 'search') return { cars: free, pulse: o.from, pins: [{ ...o.from, kind: 'a' }] };
    if (!o && d.screen === 'tariff' && plan) return { cars: free, routes: [{ pts: plan.pts }], pins: [{ ...d.from, kind: 'a' }, { ...d.to, kind: 'b' }] };
    if (o) return { pins: [{ ...o.to, kind: 'b' }], cars: o.driver ? [{ ...posOf(s, s.drivers[o.driver], T), kind: 'free', big: true }] : free };
    return { cars: free, pins: d.screen === 'pick' ? [{ ...d[d.field === 'to' ? 'from' : 'to'], kind: d.field === 'to' ? 'a' : 'b' }].filter(p => p.x != null) : [] };
  },
  act(a, el) {
    const s = store.get(), id = el.dataset.id;
    if (a === 'edit') { d.field = id; d.q = ''; go('search'); app.focus('q'); }
    else if (a === 'search-back') { d.draft = null; go(d.back === 'tariff' && plan ? 'tariff' : 'home'); d.back = null; }
    else if (a === 'place') choose(city.places[+id]);
    else if (a === 'hit') choose(d.hits[+id]);
    else if (a === 'on-map') { d.draft = d[d.field] || d.from; go('pick'); }
    else if (a === 'pick-ok') { const p = d.draft; d.draft = null; choose(p); }
    else if (a === 'trips') go('trips');
    else if (a === 'home') { d.to = null; plan = null; go('home'); }
    else if (a === 'tf') { d.tf = id; save(); app.refresh(); }
    else if (a === 'fromedit' || a === 'toedit') { d.back = 'tariff'; d.field = a === 'toedit' ? 'to' : 'from'; d.q = ''; go('search'); app.focus('q'); }
    else if (a === 'order') { const note = document.getElementById('note')?.value.trim().slice(0, 140); store.commit(s => { const o = makeOrder(s, { tf: d.tf, from: d.from, to: d.to, note, rider: ['Вы', 'Сиз'] }); if (!o) return false; s.orders.push(o); }); d.recent = 1; app.refresh(); camera(true); }
    else if (a === 'cancel') { store.commit(s => { const o = current(s); if (!o) return false; if (o.st === 'trip') return false; cancel(s, o, 'me'); o.closed = true; }); go(plan ? 'tariff' : 'home'); }
    else if (a === 'star') { d.stars = +id; d.tags = d.tags.filter(k => (d.stars > 3 ? GOOD : BAD).includes(k)); app.refresh(); }
    else if (a === 'tag') { d.tags = d.tags.includes(id) ? d.tags.filter(k => k !== id) : [...d.tags, id]; app.refresh(); }
    else if (a === 'rate' || a === 'norate') { const note = document.getElementById('ratenote')?.value.trim().slice(0, 200), n = a === 'rate' ? d.stars : 0; store.commit(s => { const o = current(s); if (!o) return false; o.closed = true; if (n) { o.rate = n; o.tags = d.tags; o.review = note; const v = s.drivers[o.driver]; v.rating = (v.rating * v.votes + n) / (v.votes + 1); v.votes++; } }); if (n) toast(t('thanks')); d.stars = 0; d.tags = []; d.from = d.to || d.from; d.to = null; plan = null; go('home'); }
    else if (a === 'ack') { store.commit(s => { const o = current(s); if (!o) return false; o.closed = true; }); go(plan ? 'tariff' : 'home'); }
    else if (a === 'repeat') { const o = s.orders.find(o => o.id === id); d.from = o.from; d.to = o.to; d.tf = o.tf; makePlan(); go(plan ? 'tariff' : 'home'); }
    else if (a === 'go-driver') location.hash = 'driver';
    else if (a === 'locate') navigator.geolocation.getCurrentPosition(p => app.located(p, q => { d.from = { ...spot(q), n: nameAt(q.x, q.y) }; app.refresh(); map.go(q.x, q.y, 0.25); }), () => toast(t('geoFail')), { enableHighAccuracy: true, timeout: 9000 });
  },
  input(id, v, root) { if (id === 'q') { d.q = v; app.refresh(); } },
  key(e) { if (e.target.id === 'q' && e.key === 'Enter' && d.hits?.length) { e.preventDefault(); choose(d.hits[0]); } if (e.key === 'Escape' && ['search', 'pick', 'trips'].includes(d.screen)) go(plan && d.back ? 'tariff' : 'home'); },
};

function choose(p) {
  if (!p) return; d[d.field] = { ...spot(p), n: p.n }; const rec = [p, ...(store.ui.get().recent || [])].filter((x, i, a) => a.findIndex(y => y.n[0] === x.n[0]) === i).slice(0, 5); store.ui.set({ recent: rec.map(r => ({ x: r.x, y: r.y, n: r.n, kind: r.kind })) });
  d.back = null; if (d.to) { makePlan(); if (!plan) { toast(t('tooClose')); d.to = null; d.field = 'to'; return go('home'); } go('tariff'); } else { go('home'); }
}
function camera(first) {
  if (!map) return; lastFit = performance.now(); const s = store.get(), o = current(s); map.settle();
  if (o) { if (o.st === 'search') { if (first) map.go(o.from.x, o.from.y, 0.075); } else if (o.driver && isActive(o)) { const p = posOf(s, s.drivers[o.driver]); map.fit([p, o.st === 'trip' ? o.to : o.from, ...(o.st === 'waiting' ? [o.to] : [])], 900, 0.3); } else if (first) map.go(o.to.x, o.to.y, 0.2); return; }
  if (!first) return;
  if (d.screen === 'home') map.go(d.from.x, d.from.y, Math.max(0.11, Math.min(0.3, map.v.k))); else if (d.screen === 'pick') { const p = d.draft || d.from; map.go(p.x, p.y, Math.max(0.14, map.v.k)); } else if (d.screen === 'tariff' && plan) { const b = []; for (let i = 0; i < plan.pts.length; i += 2) b.push({ x: plan.pts[i], y: plan.pts[i + 1] }); map.fit(b); }
}
const row = (p, i, act) => `<li><button type="button" data-act="${act}" data-id="${i}">${p.kind === 'corner' ? ic('plus') : drop('b')}<span>${esc(pick(p.n))}</span></button></li>`;
function searchView() {
  const q = d.q.trim(), rec = store.ui.get().recent || []; d.hits = q ? search(q, lang()) : [...rec, ...city.places.filter(p => !rec.some(r => r.n[0] === p.n[0]))].slice(0, 24);
  const list = !q && rec.length ? `<h2>${t('recent')}</h2><ul class="list">${rec.map((p, i) => row(p, i, 'hit')).join('')}</ul><h2>${t('popular')}</h2><ul class="list">${d.hits.slice(rec.length).map((p, i) => row(p, i + rec.length, 'hit')).join('')}</ul>` : d.hits.length ? `${q ? '' : `<h2>${t('popular')}</h2>`}<ul class="list">${d.hits.map((p, i) => row(p, i, 'hit')).join('')}</ul>` : `<p class="empty">${t('nothing')}</p>`;
  return `<div class="top"><button type="button" class="round flat" data-act="search-back" aria-label="${t('back')}">${ic('back')}</button><h1>${t(d.field)}</h1></div><label class="inp">${ic('search')}<input id="q" type="search" autocomplete="off" enterkeyhint="search" placeholder="${t('searchPh')}" aria-label="${t(d.field)}"></label>
  <button type="button" class="onmap" data-act="on-map">${ic('map')}<span>${t('onMap')}</span>${ic('go')}</button><div class="grow" data-scroll="hits">${list}<p class="fine">${t('searchHint')}</p></div>`;
}
function tariffView() {
  const none = etaAt && etas[d.tf] === null;
  return `<div class="top"><button type="button" class="round flat" data-act="home" aria-label="${t('back')}">${ic('back')}</button><div class="ab"><button type="button" data-act="fromedit" aria-label="${t('from')}: ${esc(pick(d.from.n))}">${drop('a')}<span>${esc(pick(d.from.n))}</span></button><button type="button" data-act="toedit" aria-label="${t('to')}: ${esc(pick(d.to.n))}">${drop('b')}<span>${esc(pick(d.to.n))}</span></button></div></div>
  <div class="tfs" role="radiogroup" aria-label="Тариф">${TFS.map(k => `<button type="button" role="radio" aria-checked="${k === d.tf}" data-act="tf" data-id="${k}" ${etas[k] === null ? 'disabled' : ''}>${carArt(k)}<b>${t(k)}</b><strong>${som(price(k, plan))}</strong><small>${etas[k] === null ? t('noCars') : etas[k] ? mins(etas[k]) : '…'}</small><small>${t(k === 'minivan' ? 'seats7' : 'seats4')}</small></button>`).join('')}</div>
  <label class="inp">${ic('note')}<input id="note" maxlength="140" autocomplete="off" placeholder="${t('commentPh')}" aria-label="${t('comment')}"></label>
  <p class="meta"><span>${ic('cash')}${t('cash')}</span><span>${dist(plan.len)}, ${mins(plan.sec)}</span></p>${btn('order', `${t('order')}<span>${som(price(d.tf, plan))}</span>`, 'main split', none ? 'disabled' : '')}`;
}
const who = (v, o) => `<div class="who">${carArt(v.tf)}<div><b>${esc(pick(v.n))}</b><small>${star(true)}${v.rating.toFixed(1).replace('.', ',')}</small></div><div class="r">${plate(v.plate)}<small>${esc(v.car)}, ${esc(pick(v.col))}</small></div></div>`;
function orderView(s, o) {
  if (o.st === 'search') return `<h1>${t('searching')}</h1><p>${t('searchingSub')}</p>${leg(o)}${offerFor(s, 'me')?.id === o.id ? `<div class="hint"><p>${t('offeredYou')}</p>${btn('go-driver', t('openDriver'), 'dark')}</div>` : ''}${btn('cancel', t('cancelOrder'), 'line')}`;
  if (o.st === 'cancelled') return `<h1>${t('cancelledBy')}</h1>${leg(o)}${btn('ack', t('orderAgain'), 'main')}`;
  const v = s.drivers[o.driver], me = o.driver === 'me' ? btn('go-driver', t('openDriver'), 'line') : '';
  if (o.st === 'going') return `<h1>${t('going')}</h1><p class="big"><b data-live="eta"></b><span data-live="left"></span></p>${who(v)}${leg(o)}<p class="meta"><span>${ic('cash')}${t('cash')}</span><b>${som(o.price)}</b></p><div class="${me ? 'two' : ''}">${btn('cancel', t('cancelOrder'), 'line')}${me}</div>`;
  if (o.st === 'waiting') return `<h1>${t('waiting')}</h1><p>${t('waitingSub')}</p>${who(v)}<div class="${me ? 'two' : ''}">${btn('cancel', t('cancelOrder'), 'line')}${me}</div>`;
  if (o.st === 'trip') return `<h1>${t('trip')}: ${esc(pick(o.to.n))}</h1><p class="big"><b data-live="eta"></b><span data-live="left"></span></p><div class="track"><i></i></div>${who(v)}<p class="meta"><span>${ic('cash')}${t('cash')}</span><b>${som(o.price)}</b></p>${me}`;
  return `<h1>${t('finish')}</h1><p class="big"><b>${som(o.price)}</b><span>${t('payDriver')}</span></p><h2>${t('rate')}</h2><div class="stars" role="radiogroup" aria-label="${t('rate')}">${[1, 2, 3, 4, 5].map(n => `<button type="button" role="radio" aria-checked="${n === d.stars}" aria-label="${t('star')} ${n}" data-act="star" data-id="${n}">${star(n <= d.stars)}</button>`).join('')}</div>
  ${d.stars ? `<div class="tags">${(d.stars > 3 ? GOOD : BAD).map(k => `<button type="button" aria-pressed="${d.tags.includes(k)}" data-act="tag" data-id="${k}">${t(k)}</button>`).join('')}</div><label class="inp">${ic('note')}<input id="ratenote" maxlength="200" autocomplete="off" placeholder="${t('ratePh')}" aria-label="${t('ratePh')}"></label>` : ''}<div class="two">${btn('norate', t('skip'), 'ghost')}${btn('rate', t('send'), 'main', d.stars ? '' : 'disabled')}</div>`;
}
function tripsView(s) {
  const list = s.orders.filter(o => o.src === 'me' && !isActive(o)).sort((a, b) => b.t.done - a.t.done), td = dayKey();
  return `<div class="top"><button type="button" class="round flat" data-act="home" aria-label="${t('back')}">${ic('back')}</button><h1>${t('trips')}</h1></div><div class="grow" data-scroll="trips">${list.length ? list.map(o => { const dt = new Date(o.t.done), day = dayKey(o.t.done) === td ? t('today') : dayKey(o.t.done).split('-').reverse().join('.'); return `<article class="tripc"><header><span>${day}, ${hm(dt)}</span><b>${o.st === 'done' ? som(o.price) : t('cancelled')}</b></header>${leg(o)}<footer><span>${t(o.tf)}${o.rate ? ` · ${star(true)}${o.rate}` : ''}</span>${btn('repeat', t('repeat'), 'small', `data-id="${o.id}"`)}</footer></article>`; }).join('') : `<p class="empty">${t('noTrips')}</p>`}</div>`;
}
