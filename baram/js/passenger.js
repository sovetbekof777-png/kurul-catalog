import { t, pick, esc, som, dist, mins, hm, lang, tripsWord } from './i18n.js';
import { city, route, nameAt, houseAt, search, snap, loadExtras, hubAt, setHub, townAt, withTown } from './geo.js';
import { REGIONS } from './regions.js';
import * as store from './store.js';
import { price, eta, makeOrder, cancel, isActive, posOf, progress, isFree, offerFor, dayKey, gather } from './sim.js';
import { ic, star, rate, btn, chip, round, line, group, toggle, way, avatar, plate, look, carPic, carName, TF_CAR, live, toast } from './ui.js';
import { user } from './account.js';

const TFS = ['econom', 'comfort', 'minivan'], GOOD = ['tagClean', 'tagPolite', 'tagCalm'], BAD = ['tagLate', 'tagFast', 'tagDirty'];
const U = () => store.ui.get(), H = () => store.ui.here(), prefs = () => U().prefs || {}, FAV = ['home', 'work', 'more'], $ = id => document.getElementById(id);
const d = { stars: 0, tags: [] };
let map, app, plan = null, lastFit = 0, touched = -1e9, etas = {}, etaAt = 0, here = null;
const save = () => store.ui.setHere({ draft: { screen: d.screen === 'tariff' ? 'tariff' : 'home', from: d.from, to: d.to, tf: d.tf } });
const go = s => { d.screen = s; save(); app.refresh(); camera(true); };
export const current = s => [...s.orders].reverse().find(o => o.src === 'me' && !o.closed && (isActive(o) || o.st === 'done' || (o.st === 'cancelled' && o.by === 'dispatcher')));
const spot = p => { const s = snap(p.x, p.y); return s && s.d < 150 ? { x: Math.round(s.x), y: Math.round(s.y) } : { x: Math.round(p.x), y: Math.round(p.y) }; };
function makePlan() { plan = d.from && d.to ? route(d.from, d.to) : null; d.why = plan ? 'tooClose' : 'noRoad'; if (plan && plan.len < 250) plan = null; etaAt = 0; etas = {}; }
const focusQ = () => $('q')?.focus({ preventScroll: true });
const shareText = s => { const o = current(s), v = o?.driver && s.drivers[o.driver]; return v && o.st !== 'done' ? t('shareMsg').replace('{car}', `${pick(v.col)} ${v.car}, ${v.plate}`).replace('{who}', pick(v.n)).replace('{to}', pick(o.to.n)) : null; };
const prefText = o => [o.opts?.nocall && t('nocall'), o.opts?.child && t('child'), o.opts?.pet && t('pet'), o.opts?.bag && t('bag'), o.note].filter(Boolean).map(esc).join('. ');
// Начало в центре выбранного города: у известного места, а если его нет, у ближайшей дороги.
const start = () => { const h = city.hub, p = city.places.filter(p => Math.hypot(p.x - h.x, p.y - h.y) < h.rad * 0.6)[0] || h; return { ...spot(p), n: p === h ? nameAt(h.x, h.y) : withTown(p.n, p.x, p.y) }; };
function begin(fresh) { Object.assign(d, { screen: 'home', field: 'to', from: null, to: null, tf: 'econom', q: '', stars: 0, tags: [], ...(fresh ? {} : H().draft || {}), back: null, draft: null, hits: [] }); plan = null; etas = {}; if (!d.from) d.from = start(); if (d.screen === 'tariff') { makePlan(); if (!plan) d.screen = 'home'; } }
// Метка у сообщений горит, пока их не прочитали.
const seen = {}, unread = (o, side) => { const l = o.chat || [], m = l.at(-1); return !!m && m.by !== side && l.length > (seen[side + o.id] || 0); };
export { prefText, unread };
const day = ts => { const k = dayKey(ts); return k === dayKey() ? t('today') : k === dayKey(Date.now() - 864e5) ? t('yesterday') : k.split('-').reverse().join('.'); };

export default {
  name: 'passenger',
  init(m, a) {
    map = m; app = a; begin();
    a.shareText = shareText; a.pickPlace = k => { a.closeAll(); d.field = k; d.q = ''; d.back = null; go('search'); setTimeout(focusQ, 60); }; a.rideTo = p => { a.closeAll(); d.field = 'to'; choose(p); };
  },
  enter(first) { camera(true, first); if (first && app.canLocate) navigator.permissions?.query({ name: 'geolocation' }).then(p => { if (p.state === 'granted' && d.screen === 'home' && !current(store.get())) app.find(true); }).catch(() => {}); },
  // Открыли другой город: начинаем оттуда.
  moved(far) { here = null; begin(!far); if (!far) save(); },
  here(q) { here = q; if (d.screen === 'home' && !current(store.get())) { d.from = { ...spot(q), n: nameAt(q.x, q.y) }; save(); } map.go(q.x, q.y, Math.max(0.5, map.v.k)); },
  lift: () => { touched = performance.now(); },
  named() { if (!H().draft?.from) { d.from.n = nameAt(d.from.x, d.from.y); } },
  rest(user) {
    if (!user || current(store.get()) || !['home', 'pick'].includes(d.screen)) return;
    const w = map.world(...map.mid()), p = spot(w); p.n = nameAt(w.x, w.y); const h = hubAt(p.x, p.y); if (h && h !== city.hub) { const i = city.hubs.indexOf(h); setHub(i); store.ui.set({ town: i }); } if (d.screen === 'home') d.from = p; else d.draft = p; save(); app.refresh();
  },
  pinOn: () => !current(store.get()) && ['home', 'pick'].includes(d.screen), pinKind: () => d.screen === 'pick' && d.field !== 'from' ? 'b' : 'a',
  pinText: () => pick((d.screen === 'pick' ? d.draft || d[d.field] || d.from : d.from).n),
  // Enter в поиске выбирает первую подсказку.
  press(e) { if (e.key === 'Enter' && e.target.id === 'q' && d.q.trim() && d.hits[0]) { e.preventDefault(); this.act('hit', { dataset: { id: '0' } }); } },
  key(s) { const o = current(s); return o ? o.id + o.st : d.screen + (d.screen === 'search' ? d.field : ''); },
  full: () => !current(store.get()) && d.screen === 'search',
  refit() { touched = -1e9; if (d.screen !== 'home' && d.screen !== 'pick') camera(true); else if (current(store.get())) camera(true); },
  folded: s => ['going', 'waiting', 'trip'].includes(current(s)?.st),
  level(s) { if (current(s)) return 0; const b = d.back === 'tariff' ? 2 : 1; return { home: 0, search: b, pick: b + 1, tariff: 1 }[d.screen]; },
  back() { if (d.screen === 'pick') { d.draft = null; go('search'); } else if (d.screen === 'search') { const b = d.back === 'tariff' && plan ? 'tariff' : 'home'; d.back = null; go(b); } else { d.to = null; plan = null; go('home'); } },
  pull() { const s = store.get(); if (!current(s) && d.screen === 'home') { d.field = 'to'; d.q = ''; go('search'); } },
  locate: s => app.canLocate || !!current(s)?.driver,
  float(s) { return !current(s) && d.screen !== 'home' ? `<button type="button" class="fab" data-act="back" aria-label="${t('back')}">${ic('back')}</button>` : `<button type="button" class="fab" data-act="menu" aria-label="${t('menu')}">${ic('menu')}</button>${current(s) ? '' : chip()}`; },

  view(s) {
    const o = current(s); if (o) return orderView(s, o);
    if (d.screen === 'search') return searchView();
    if (d.screen === 'pick') { const p = d.draft || d[d.field] || d.from; return `<h1>${esc(pick(p.n))}</h1><p class="mut">${t('dragMap')}</p>${btn('pick-ok', t('done'), 'main')}`; }
    if (d.screen === 'tariff' && plan) return tariffView();
    const f = H().addr || {}, rec = (H().recent || []).slice(0, 3), sug = [...rec.map(p => ({ ...p, icon: 'clock' })), ...local().filter(p => !rec.some(r => r.n[0] === p.n[0]))].filter(p => Math.hypot(p.x - d.from.x, p.y - d.from.y) > 350).slice(0, 3); d.sug = sug;
    const q = (k, icon, name) => `<button type="button" data-act="fav" data-id="${k}">${ic(icon)}<span><b>${name}</b><small>${f[k] ? esc(pick(f[k].n)) : t('addAddress')}</small></span></button>`;
    return `<button type="button" class="where" data-act="edit" data-id="to">${ic('search')}<b>${t('whereTo')}</b></button><div class="fold"><div><div class="quick">${q('home', 'house', t('toHome'))}${q('work', 'work', t('toWork'))}</div><div class="list">${sug.map((p, i) => row(p, i, 'sug')).join('')}</div></div></div>`;
  },
  live(root, s, now) {
    const o = current(s); if (!o) { if (d.screen === 'tariff' && now - etaAt > 8000) { etaAt = now; const f = {}; TFS.forEach(k => { f[k] = eta(s, d.from, k); }); etas = f; app.refresh(); } return; }
    const f = progress(o, now); if (o.st === 'going') live(root, { eta: mins(o.approach.sec * (1 - f)), left: dist(o.approach.len * (1 - f)) }); if (o.st === 'trip') { live(root, { eta: mins(o.sec * (1 - f)), left: dist(o.len * (1 - f)) }); const b = root.querySelector('.track i'); if (b) b.style.transform = `scaleX(${f})`; }
    if (app.mode === 'passenger' && performance.now() - lastFit > 3500 && performance.now() - touched > 7000) camera(false);
  },
  scene() {
    const s = store.get(), T = Date.now(), o = current(s), car = x => ({ ...posOf(s, x, T), img: look(x) }), me = here;
    if (o && o.driver && o.st !== 'done') { const v = s.drivers[o.driver], p = posOf(s, v, T), trip = o.st === 'trip', f = progress(o, T); return { me, routes: o.st === 'waiting' ? [{ pts: o.route.pts }] : [{ pts: trip ? o.route.pts : o.approach.pts, at: p }], pins: trip ? [{ ...o.to, kind: 'b' }] : [{ ...o.from, kind: 'a', label: o.st === 'going' ? mins(o.approach.sec * (1 - f)) : null }, ...(o.st === 'waiting' ? [{ ...o.to, kind: 'b' }] : [])], cars: [{ ...p, img: look(v), big: true }] }; }
    const free = Object.values(s.drivers).filter(x => isFree(s, x) && (d.screen !== 'tariff' || x.tf === d.tf || o)).map(car);
    if (o && o.st === 'search') return { cars: free, pulse: o.from, pins: [{ ...o.from, kind: 'a' }] };
    if (!o && d.screen === 'tariff' && plan) return { me, cars: free, routes: [{ pts: plan.pts }], pins: [{ ...d.from, kind: 'a', label: etas[d.tf] ? mins(etas[d.tf]) : null }, { ...d.to, kind: 'b', label: mins(plan.sec) }] };
    if (o) return { pins: [{ ...o.to, kind: 'b' }], cars: o.driver ? [{ ...car(s.drivers[o.driver]), big: true }] : free };
    return { me, cars: free };
  },
  async act(a, el) {
    const s = store.get(), id = el.dataset.id;
    if (a === 'edit') { if (d.screen === 'tariff') d.back = 'tariff'; d.field = id; d.q = ''; go('search'); focusQ(); }
    else if (a === 'fav') { const p = H().addr?.[id]; if (p) { d.field = 'to'; choose(p); } else { d.field = id; d.q = ''; go('search'); focusQ(); } }
    else if (a === 'sug') { d.field = 'to'; choose(d.sug[+id]); }
    else if (a === 'hit') { const p = d.hits[+id]; if (p.kind === 'street') { d.q = pick(p.n) + ', '; const q = $('q'); q.value = d.q; app.refresh(); focusQ(); } else choose(p); }
    else if (a === 'clear') { d.q = ''; $('q').value = ''; app.refresh(); focusQ(); }
    else if (a === 'on-map') { document.activeElement?.blur(); d.draft = d[d.field] || d.from; go('pick'); }
    else if (a === 'pick-ok') { const p = d.draft || d[d.field] || d.from; d.draft = null; choose(p); }
    else if (a === 'tf') { d.tf = id; save(); app.refresh(); }
    else if (a === 'order') { if (!user()) return app.login(() => plan && d.screen === 'tariff' && !current(store.get()) && this.act('order', el)); const f = prefs(), note = d.note || ''; store.commit(s => { const o = makeOrder(s, { tf: d.tf, from: d.from, to: d.to, note, rider: user().name ? [user().name, user().name] : ['Гость', 'Конок'] }); if (!o) return false; o.opts = { nocall: f.nocall, child: d.child, pet: d.pet, bag: d.bag }; s.orders.push(o); }); d.note = ''; d.child = d.pet = d.bag = false; app.refresh(); camera(true); }
    else if (a === 'cancel') { const o = current(s); if (!o || o.st === 'trip' || !await app.ask({ title: t('cancelAsk'), text: o.driver ? t('cancelText') : '', yes: t('cancelOrder'), no: t('keep'), kind: 'dark' })) return; store.commit(s => { const o = current(s); if (!o || o.st === 'trip') return false; cancel(s, o, 'me'); o.closed = true; }); if (!plan) { d.from = o.from; d.to = o.to; makePlan(); } go(plan ? 'tariff' : 'home'); }
    else if (a === 'star') { d.stars = +id; d.tags = d.tags.filter(k => (d.stars > 3 ? GOOD : BAD).includes(k)); app.refresh(); }
    else if (a === 'tag') { d.tags = d.tags.includes(id) ? d.tags.filter(k => k !== id) : [...d.tags, id]; app.refresh(); }
    else if (a === 'rate' || a === 'norate') { const note = $('ratenote')?.value.trim().slice(0, 200), n = a === 'rate' ? d.stars : 0; let end; store.commit(s => { const o = current(s); if (!o) return false; end = o.to; o.closed = true; if (n) { o.rate = n; o.tags = d.tags; o.review = note; const v = s.drivers[o.driver]; v.rating = (v.rating * v.votes + n) / (v.votes + 1); v.votes++; } }); if (n) toast(t('thanks')); d.stars = 0; d.tags = []; d.from = end || d.from; d.to = null; plan = null; go('home'); }
    else if (a === 'ack') { store.commit(s => { const o = current(s); if (!o) return false; o.closed = true; }); go(plan ? 'tariff' : 'home'); }
    else if (a === 'share') app.share(shareText(s));
    else if (a === 'locate') current(s) ? (touched = -1e9, camera(true)) : app.find();
  },
  input(id, v) { if (id === 'q') { d.q = v; app.refresh(); } },
  pages: {
    prefs: { modal: true, view: () => `<h2>${t('prefs')}</h2><label class="fld"><textarea id="note" maxlength="140" rows="2" placeholder="${t('commentPh')}" aria-label="${t('comment')}">${esc(d.note || '')}</textarea></label>${group(toggle('nocall', prefs().nocall, t('nocall'), '', 'nocall'), toggle('child', d.child, t('child'), '', 'child'), toggle('pet', d.pet, t('pet'), '', 'pet'), toggle('bag', d.bag, t('bag'), '', 'bag'))}${btn('back', t('done'), 'main')}`,
      act(a, el) { if (a !== 'toggle') return; const k = el.dataset.id; if (k === 'nocall') store.ui.set({ prefs: { ...prefs(), nocall: !prefs().nocall } }); else d[k] = !d[k]; app.refresh(); }, input(id, v) { if (id === 'note') d.note = v.trim().slice(0, 140); }, closed: () => app.refresh() },
    trips: { title: 'myTrips', view(_, s) {
        const mine = s.orders.filter(o => o.src === 'me').sort((a, b) => b.t.created - a.t.created), cur = mine.filter(isActive), old = mine.filter(o => !isActive(o)); if (!mine.length) return `<div class="none">${carPic('hatch-yellow')}<h2>${t('noTripsT')}</h2><p class="mut">${t('noTrips')}</p>${btn('tohome', t('toOrder'), 'main')}</div>${elsewhere()}`;
        const card = o => { const v = s.drivers[o.driver || o.was]; return `<button type="button" class="tripc" data-act="see" data-id="${o.id}">${carPic(v ? look(v) : TF_CAR[o.tf])}<span class="tx"><b>${esc(pick(o.to.n))}</b><small>${esc(pick(o.from.n))}</small><small>${isActive(o) ? `<mark>${t('s_' + o.st)}</mark>` : `${day(o.t.done)}, ${hm(o.t.created)}${o.rate ? ` · ${star(true)}${o.rate}` : ''}`}</small></span><strong>${o.st === 'cancelled' ? `<small>${t('cancelled')}</small>` : som(o.price)}</strong></button>`; };
        return `${cur.length ? `<h2 class="lead">${t('nowOn')}</h2><div class="grp">${cur.map(card).join('')}</div>` : ''}${old.length ? `<h2 class="lead">${t('done_')}</h2><div class="grp">${old.map(card).join('')}</div>` : ''}${elsewhere()}`; },
      act(a, el) { if (a === 'tohome') { app.closeAll(); return app.refresh(); } if (a === 'region') return app.goCity(el.dataset.id, 0).then(ok => ok && setTimeout(() => app.open('trips'), 450)); if (a !== 'see') return; const o = store.get().orders.find(o => o.id === el.dataset.id); if (o && isActive(o)) app.closeAll(), app.refresh(); else app.open('trip', el.dataset.id); } },
    trip: { title: (id, s) => { const o = s.orders.find(o => o.id === id); return o ? `${day(o.t.created)}, ${hm(o.t.created)}` : ''; },
      view(id, s) { const o = s.orders.find(o => o.id === id); if (!o) return ''; const v = s.drivers[o.driver || o.was], kv = (k, x) => `<div><dt>${k}</dt><dd>${x}</dd></div>`; return `<div class="shot" data-shot></div>${way(o)}${v ? `<div class="drv">${carPic(look(v))}<span class="tx"><b>${esc(pick(v.n))}</b><small>${carName(v)}</small></span>${plate(v.plate)}</div>` : ''}
        <dl class="kv">${kv(t('tariff'), t(o.tf))}${kv(t('roadLen'), dist(o.len))}${kv(t('roadSec'), mins(o.sec))}${kv(t('payBy'), t('cash'))}${kv(`<b>${t('total')}</b>`, `<b>${o.st === 'cancelled' ? t('cancelled') : som(o.price)}</b>`)}${o.rate ? kv(t('yourRate'), `${star(true)}${o.rate}`) : ''}</dl>${o.issue ? `<p class="noteb">${ic('warn')}<span>${t('issueSent')}: ${t(o.issue.k)}${o.issue.text ? `. ${esc(o.issue.text)}` : ''}</span></p>` : ''}
        <div class="col">${btn('repeat', t('repeat'), 'main')}${btn('reverse', ic('swap') + t('reverse'), 'soft')}${o.issue || !v ? '' : btn('open', t('trouble'), 'soft', `data-id="issue" data-arg="${o.id}"`)}</div>`; },
      after(el, id, s) { const o = s.orders.find(o => o.id === id), b = el.querySelector('[data-shot]'); if (!o || !b) return; const r = route(o.from, o.to); if (r) b.append(map.shot(b.clientWidth || 360, 200, r.pts, o.from, o.to)); },
      act(a, el, id) { const o = store.get().orders.find(o => o.id === id); if (!['repeat', 'reverse'].includes(a)) return; const r = a === 'reverse'; app.closeAll(); if (current(store.get())) { toast(t('hasOrder')); return app.refresh(); } d.from = r ? o.to : o.from; d.to = r ? o.from : o.to; d.tf = o.tf; d.back = null; makePlan(); go(plan ? 'tariff' : 'home'); } },
    issue: { modal: true, view: () => `<h2>${t('trouble')}</h2><div class="grp" role="radiogroup">${['is_driver', 'is_price', 'is_lost', 'is_other'].map(k => `<button type="button" class="ln" role="radio" aria-checked="${d.issue === k}" data-act="kind" data-id="${k}"><span class="tx"><b>${t(k)}</b></span><em class="rad">${ic('check')}</em></button>`).join('')}</div><label class="fld"><textarea id="itext" rows="3" maxlength="300" placeholder="${t('issuePh')}" aria-label="${t('issuePh')}"></textarea></label>${btn('sendi', t('sendDisp'), 'main', d.issue ? '' : 'disabled')}`,
      act(a, el, id) { if (a === 'kind') { d.issue = el.dataset.id; app.refresh(); } else if (a === 'sendi') { const text = $('itext').value.trim(); store.commit(s => { const o = s.orders.find(o => o.id === id); if (!o) return false; o.issue = { k: d.issue, text, at: Date.now() }; }); d.issue = null; toast(t('issueOk')); app.back(); } }, closed: () => { d.issue = null; } },
    chat: { title: (id, s) => { const o = s.orders.find(o => o.id === id); return o ? pick(app.mode === 'driver' ? o.rider : s.drivers[o.driver]?.n) || t('chat') : t('chat'); },
      view(id, s) { const o = s.orders.find(o => o.id === id), my = app.mode === 'driver' ? 'drv' : 'me'; if (!o) return ''; seen[my + id] = (o.chat || []).length; const on = ['going', 'waiting', 'trip'].includes(o.st); return `<div class="msgs">${(o.chat || []).map(m => `<p class="${m.by === my ? 'my' : ''}">${esc(m.x)}<time>${hm(m.at)}</time></p>`).join('') || `<p class="hint">${t('chatHint')}</p>`}</div>${on ? `<div class="say"><div class="chips" data-scroll="chips">${(my === 'me' ? ['say1', 'say2', 'say3', 'say4'] : ['drv1', 'drv2', 'drv3']).map(k => `<button type="button" data-act="quick" data-id="${k}">${t(k)}</button>`).join('')}</div><form><input id="msg" maxlength="200" autocomplete="off" enterkeyhint="send" placeholder="${t('msgPh')}" aria-label="${t('msgPh')}"><button type="button" class="ib y" data-act="say" aria-label="${t('sendMsg')}">${ic('send')}</button></form></div>` : ''}`; },
      after(el) { el.scrollTop = el.scrollHeight; },
      act(a, el, id) { const i = $('msg'), x = a === 'quick' ? t(el.dataset.id) : a === 'say' ? i.value.trim() : ''; if (!x) return; if (a === 'say') i.value = ''; store.commit(s => { const o = s.orders.find(o => o.id === id); if (!o) return false; (o.chat ||= []).push({ by: app.mode === 'driver' ? 'drv' : 'me', x, at: Date.now() }); }); app.refresh(); },
      key(e, id) { if (e.target.id === 'msg' && e.key === 'Enter') { e.preventDefault(); this.act('say', null, id); } } },
  },
};

// Известные места рядом с точкой подачи, ближние первыми.
const local = () => { const f = d.from || city.hub, g = p => Math.hypot(p.x - f.x, p.y - f.y), l = city.places.filter(p => g(p) < 25000); return city.id === 'bishkek' ? l : l.sort((a, b) => g(a) - g(b)); };
// Поездки, сделанные в других областях: там своя карта, поэтому сначала открываем её.
const elsewhere = () => { const l = REGIONS.filter(r => r.id !== city.id).map(r => [r, (store.peek(r.id)?.orders || []).filter(o => o.src === 'me' && !isActive(o)).length]).filter(x => x[1]); return l.length ? `<h2 class="lead">${t('otherReg')}</h2>${group(...l.map(([r, n]) => line({ act: 'region', id: r.id, title: pick(r.n), sub: tripsWord(n) })))}` : ''; };
function choose(p) {
  if (!p) return; const road = snap(p.x, p.y); if (!road || road.d > 1500) return toast(t('noRoad')); const at = { ...spot(p), n: withTown(p.n, p.x, p.y) };
  if (FAV.includes(d.field)) { const f = { ...(H().addr || {}) }; if (d.field === 'more') f.more = [at, ...(f.more || []).filter(x => x.n[0] !== at.n[0])].slice(0, 12); else f[d.field] = at; store.ui.setHere({ addr: f }); toast(t('addrSaved')); d.field = 'to'; d.back = null; return go('home'); }
  d[d.field] = at; const rec = [p, ...(H().recent || [])].filter((x, i, a) => a.findIndex(y => y.n[0] === x.n[0]) === i).slice(0, 6); store.ui.setHere({ recent: rec.map(r => ({ x: r.x, y: r.y, n: r.n, kind: r.kind })) });
  d.back = null; if (!d.to) return go('home'); makePlan(); if (!plan) { toast(t(d.why)); d.to = null; d.field = 'to'; if (d.screen !== 'search') return go('home'); d.q = ''; $('q').value = ''; app.refresh(); return focusQ(); } store.commit(s => gather(s, d.from)); go('tariff');
}
function camera(first, now) {
  if (!map || app.mode !== 'passenger') return; lastFit = performance.now(); const s = store.get(), o = current(s); app.layout();
  if (o) { if (o.st === 'search') { if (first) map.go(o.from.x, o.from.y, 0.16); } else if (o.driver && isActive(o)) { const p = posOf(s, s.drivers[o.driver]); map.fit([p, o.st === 'trip' ? o.to : o.from, ...(o.st === 'waiting' ? [o.to] : [])], first ? 700 : 1400, 0.55); } else if (first) map.go(o.to.x, o.to.y, 0.4); return; }
  if (!first) return; const ms = now ? 0 : undefined;
  if (d.screen === 'home') map.go(d.from.x, d.from.y, Math.max(0.42, Math.min(0.75, map.v.k)), ms); else if (d.screen === 'pick') { const p = d.draft || d.from; map.go(p.x, p.y, Math.max(0.5, map.v.k)); } else if (d.screen === 'tariff' && plan) { const b = []; for (let i = 0; i < plan.pts.length; i += 2) b.push({ x: plan.pts[i], y: plan.pts[i + 1] }); map.fit(b, now ? 0 : 750); }
}
const KINDS = { town: 'k_town', mall: 'k_mall', shop: 'k_shop', market: 'k_market', uni: 'k_uni', school: 'k_school', med: 'k_med', pharm: 'k_pharm', hotel: 'k_hotel', culture: 'k_culture', sight: 'k_sight', park: 'k_park', gov: 'k_gov', office: 'k_office', bank: 'k_bank', sport: 'k_sport', fuel: 'k_fuel', food: 'k_food', beauty: 'k_beauty', auto: 'k_auto', faith: 'k_faith', air: 'k_air', bus: 'k_bus' };
function row(p, i, act) {
  const near = d.from && p.kind !== 'street' ? dist(Math.hypot(p.x - d.from.x, p.y - d.from.y)) : '', w = townAt(p.x, p.y), where = w && w.n[0] !== city.hub.n[0] && !p.n[0].includes(w.n[0]) ? pick(w.n) : '', h = ['addr', 'corner', 'town', 'street'].includes(p.kind) ? '' : houseAt(p.x, p.y, 70);
  const sub = [p.kind === 'corner' ? t('corner') : p.kind === 'street' ? t('needHouse') : KINDS[p.kind] && t(KINDS[p.kind]), h && pick(h), where].filter(Boolean).slice(0, 2).map(esc).join(', ');
  return line({ act, id: i, icon: p.icon || (p.kind === 'town' ? 'town' : p.kind) || 'pin', title: esc(pick(p.n)), sub, end: near, go: false });
}
function searchView() {
  loadExtras().catch(() => {}); const q = d.q.trim(), u = H(), f = u.addr || {}, fav = FAV.includes(d.field), rec = (u.recent || []).map(p => ({ ...p, icon: 'clock' }));
  const own = q || fav ? [] : [f.home && { ...f.home, n: f.home.n, icon: 'house' }, f.work && { ...f.work, icon: 'work' }, ...(f.more || []).slice(0, 3).map(p => ({ ...p, icon: 'heart' }))].filter(Boolean), used = new Set(own.map(p => p.n[0]));
  d.hits = q ? search(q, lang(), d.from) : [...own, ...rec.filter(p => !used.has(p.n[0])), ...local().filter(p => !(d.field === 'to' && d.from && Math.hypot(p.x - d.from.x, p.y - d.from.y) < 350) && !used.has(p.n[0]) && !rec.some(r => r.n[0] === p.n[0]))].slice(0, 26);
  const inp = `<input id="q" type="text" inputmode="search" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" placeholder="${t(fav ? 'searchPh' : d.field === 'from' ? 'from' : 'whereTo')}" aria-label="${t(fav ? 'fav_' + d.field : d.field)}">${q ? `<button type="button" class="ib" data-act="clear" aria-label="${t('clear')}">${ic('x')}</button>` : ''}`;
  const cell = k => d.field === k ? `<label class="on"><i class="${k}"></i>${inp}</label>` : `<button type="button" data-act="edit" data-id="${k}" aria-label="${t(k)}"><i class="${k}"></i><span class="${d[k] ? '' : 'ph'}">${d[k] ? esc(pick(d[k].n)) : t('whereTo')}</span></button>`;
  return `<div class="sh"><h1>${t(fav ? 'fav_' + d.field : 'routeT')}</h1><button type="button" class="ib" data-act="back" aria-label="${t('close')}">${ic('x')}</button></div><div class="way ed">${fav ? `<label class="on">${ic('search')}${inp}</label>` : cell('from') + cell('to')}</div>
  <div class="grow" data-scroll="hits">${line({ act: 'on-map', icon: 'map', title: t('onMap') })}${d.hits.length ? d.hits.map((p, i) => row(p, i, 'hit')).join('') : `<div class="none"><h2>${t('nothing')}</h2><p class="mut">${t('nothingSub')}</p></div>`}</div>`;
}
function tariffView() {
  const none = etaAt && etas[d.tf] === null, n = [d.note, prefs().nocall, d.child, d.pet, d.bag].filter(Boolean).length;
  return `<div class="fold"><div>${way({ from: d.from, to: d.to }, true)}</div></div>
  <div class="tfs" role="radiogroup" aria-label="${t('tariff')}">${TFS.map(k => `<button type="button" role="radio" aria-checked="${k === d.tf}" data-act="tf" data-id="${k}" ${etas[k] === null ? 'disabled' : ''}>${carPic(TF_CAR[k])}<span>${t(k)}</span><b>${som(price(k, plan))}</b><small>${etas[k] === null ? t('noCars') : etas[k] ? mins(etas[k]) : '…'}${k === 'minivan' ? ', ' + t('seats7') : ''}</small></button>`).join('')}</div>
  <div class="pair"><span>${ic('cash')}${t('cashS')}</span><button type="button" data-act="open" data-id="prefs">${ic('tune')}${t('prefs')}${n ? `<s>${n}</s>` : ''}</button></div>${btn('order', t('order'), 'main', none ? 'disabled' : '')}`;
}
const who = v => `<div class="who"><div>${plate(v.plate)}<p class="mut">${esc(pick(v.n))}, ${rate(v.rating)}</p></div>${carPic(look(v))}</div>`;
const acts = (o, no) => { return `<div class="acts">${round('open', 'chat', t('write'), `data-id="chat" data-arg="${o.id}" ${unread(o, 'me') ? 'data-dot' : ''}`)}${round('share', 'share', t('shareB'))}${round('open', 'shield', t('safety'), 'data-id="safety"')}${no ? '' : round('cancel', 'x', t('cancel'))}</div>`; };
const pay = o => `<div class="pay"><span>${ic('cash')}${t('cash')}</span><b>${som(o.price)}</b></div>`;
function orderView(s, o) {
  if (o.st === 'search') { const n = Object.values(s.drivers).filter(x => isFree(s, x) && Math.hypot(x.x - o.from.x, x.y - o.from.y) < 9000).length, my = offerFor(s, 'me')?.id === o.id; return `<div class="hd"><h1>${t('searching')}</h1><p class="mut">${t('nearCars').replace('{n}', n)}</p></div><div class="wait"><i></i></div>${my ? group(line({ act: 'app', id: 'driver', icon: 'wheel', title: t('offeredYou'), sub: t('openDriver') })) : ''}<div class="fold"><div>${way(o)}${pay(o)}</div></div>${btn('cancel', t('cancelOrder'), 'soft')}`; }
  if (o.st === 'cancelled') return `<div class="hd"><h1>${t('cancelledBy')}</h1><p class="mut">${t('cancelledSub')}</p></div>${way(o)}${btn('ack', t('orderAgain'), 'main')}`;
  const v = s.drivers[o.driver], me = o.driver === 'me' && o.st !== 'done' ? group(line({ act: 'app', id: 'driver', icon: 'wheel', title: t('youDrive'), sub: t('openDriver') })) : '';
  if (o.st === 'going') return `<div class="hd"><h1>${t('comes')} <span data-live="eta"></span></h1><p class="mut">${carName(v)}, <span data-live="left"></span></p></div>${who(v)}${acts(o)}${me}<div class="fold"><div>${way(o)}${pay(o)}</div></div>`;
  if (o.st === 'waiting') return `<div class="hd"><h1>${t('waiting')}</h1><p class="mut">${carName(v)}</p></div>${who(v)}${acts(o)}${me}<div class="fold"><div>${way(o)}${pay(o)}</div></div>`;
  if (o.st === 'trip') return `<div class="hd"><h1>${t('arriveAt')} <span data-live="eta"></span></h1><p class="mut">${esc(pick(o.to.n))}, <span data-live="left"></span></p></div><div class="track"><i></i></div>${who(v)}${acts(o, true)}${me}<div class="fold"><div>${way(o)}${pay(o)}</div></div>`;
  return `<div class="fin"><p class="mut">${t('finish')}. ${t('payDriver')}</p><p class="sum">${som(o.price)}</p>${avatar(pick(v.n), 'l')}<p>${esc(pick(v.n))}</p><h2>${t('rateQ')}</h2><div class="stars" role="radiogroup" aria-label="${t('rate')}">${[1, 2, 3, 4, 5].map(n => `<button type="button" role="radio" aria-checked="${n === d.stars}" aria-label="${t('star')} ${n}" data-act="star" data-id="${n}">${star(n <= d.stars)}</button>`).join('')}</div>
  ${d.stars ? `<div class="tags">${(d.stars > 3 ? GOOD : BAD).map(k => `<button type="button" aria-pressed="${d.tags.includes(k)}" data-act="tag" data-id="${k}">${t(k)}</button>`).join('')}</div><label class="fld"><input id="ratenote" maxlength="200" autocomplete="off" placeholder="${t('ratePh')}" aria-label="${t('ratePh')}"></label>` : ''}</div>${d.stars ? btn('rate', t('send'), 'main') : btn('norate', t('skip'), 'soft')}`;
}
