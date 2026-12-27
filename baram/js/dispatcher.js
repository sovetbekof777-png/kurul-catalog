import { t, pick, esc, som, dist, mins, hm, dmy } from './i18n.js';
import * as store from './store.js';
import { isActive, isFree, orderOf, posOf, progress, nearest, accept, release, cancel, doneToday } from './sim.js';
import { ic, star, btn, line, way, plate, look, carPic, carName, live } from './ui.js';
import { prefText } from './passenger.js';
import { city, hubAt, townAt } from './geo.js';
const v = { tab: 'orders', f: 'active', q: '', sel: null, drv: null, pickFor: null }; let map, app;
const low = s => String(s).toLowerCase(), you = d => d.id === 'me' ? ` (${t('you')})` : '';
const dst = (s, d) => orderOf(s, d.id) ? 'busy' : isFree(s, d) ? 'free' : 'off';
// Сначала заказы, которым нужна машина.
const NEED = { search: 0, going: 1, waiting: 2, trip: 3 };
// Город заказа или машины: диспетчер видит всю страну сразу.
const town = p => pick((hubAt(p.x, p.y, 14000) || townAt(p.x, p.y) || hubAt(p.x, p.y)).n), HUGE = 0.012;
const drop = () => { v.sel = v.drv = v.pickFor = null; };

export default {
  name: 'dispatcher', init(m, a) { map = m; app = a; a.showTab = k => { v.tab = k; v.q = ''; drop(); a.back(); a.refresh(); }; },
  // Сначала вся страна: видно, в каких городах сколько машин и где ждут.
  enter(now) { app.layout(); map.fit(city.hubs, now === true ? 0 : 700, 0.12); },
  lift() {}, rest() {}, locate: () => true, key: () => v.tab,
  float(s) {
    const D = Object.values(s.drivers), n = k => D.filter(d => dst(s, d) === k).length; return `<button type="button" class="fab" data-act="menu" aria-label="${t('menu')}">${ic('menu')}</button><div class="legend"><span><i class="free"></i>${t('free')} <b>${n('free')}</b></span><span><i class="busy"></i>${t('onOrder')} <b>${n('busy')}</b></span><span><i class="look"></i>${t('lookingCar')} <b>${s.orders.filter(o => o.st === 'search').length}</b></span></div>`;
  },
  view(s) {
    const pend = Object.values(s.drivers).filter(d => d.ins.st === 'pending').length, act = s.orders.filter(isActive).length;
    return `<div class="seg" role="tablist">${[['orders', t('orders'), act], ['drivers', t('drivers')], ['ins', t('insTab'), pend]].map(([k, n, c]) => `<button type="button" role="tab" aria-selected="${v.tab === k}" data-act="tab" data-id="${k}">${n}${c == null ? '' : `<s class="${k === 'ins' && c ? 'hot' : ''}">${c}</s>`}</button>`).join('')}</div>${v.tab === 'orders' ? orders(s) : v.tab === 'drivers' ? drivers(s) : ins(s)}`;
  },
  live(root, s, now) { const o = s.orders.find(o => o.id === v.sel); if (o && (o.st === 'going' || o.st === 'trip')) { const r = o.st === 'going' ? o.approach : o, f = progress(o, now); live(root, { eta: `${mins(r.sec * (1 - f))}, ${dist(r.len * (1 - f))}` }); } },
  scene() {
    const s = store.get(), T = Date.now(), A = s.orders.filter(isActive), so = A.find(o => o.id === v.sel);
    if (map.v.k < HUGE && !so) return { groups: groups(s, A, T) };
    return { cars: Object.values(s.drivers).map(d => ({ ...posOf(s, d, T), st: dst(s, d), img: look(d), id: d.id, sel: d.id === v.drv || d.id === so?.driver })).sort((a, b) => (a.sel || 0) - (b.sel || 0)),
      routes: [...A.filter(o => o !== so && (o.st === 'going' || o.st === 'trip')).map(o => ({ pts: o.st === 'going' ? o.approach.pts : o.route.pts, at: posOf(s, s.drivers[o.driver], T), thin: true })), ...(so ? [{ pts: so.route.pts, at: so.st === 'trip' ? posOf(s, s.drivers[so.driver], T) : null }, ...(so.st === 'going' ? [{ pts: so.approach.pts, at: posOf(s, s.drivers[so.driver], T), thin: true, on: true }] : [])] : [])],
      pins: [...A.filter(o => o !== so).map(o => ({ ...(o.st === 'trip' ? o.to : o.from), kind: o.st === 'trip' ? 'b' : 'a', small: true, id: o.id })), ...(so ? [{ ...so.from, kind: 'a', id: so.id }, { ...so.to, kind: 'b', id: so.id }] : [])], pulse: so?.st === 'search' ? so.from : null };
  },
  tap(hit) { const s = store.get(); if (hit?.type === 'group') return app.layout(), map.fit(hit.at, 700, 0.12); if (!hit) { drop(); return app.refresh(); } const o = hit.type === 'order' ? s.orders.find(o => o.id === hit.id) : orderOf(s, hit.id); if (o) { v.tab = 'orders'; v.f = 'active'; v.q = ''; select(o); } else { v.tab = 'drivers'; v.q = ''; v.drv = hit.id; v.sel = null; app.refresh(); reveal(); } },
  async act(a, el) {
    const id = el.dataset.id, s = store.get();
    if (a === 'tab') { v.tab = id; v.q = ''; drop(); app.refresh(); }
    else if (a === 'f') { v.f = id; app.refresh(); }
    else if (a === 'sel') { if (v.sel === id) { drop(); app.refresh(); } else select(s.orders.find(o => o.id === id)); }
    else if (a === 'drv') { v.drv = v.drv === id ? null : id; const d = s.drivers[id], p = posOf(s, d); if (v.drv) { app.layout(); map.go(p.x, p.y, Math.max(0.3, map.v.k)); } app.refresh(); }
    else if (a === 'assign') { v.pickFor = v.pickFor === id ? null : id; app.refresh(); }
    else if (a === 'give') { const no = v.pickFor; store.commit(s => { const o = s.orders.find(o => o.id === no), d = s.drivers[id]; if (!o || !['search', 'going'].includes(o.st) || !isFree(s, d)) return false; if (o.driver) release(s, o); accept(s, o, id); }); v.pickFor = null; app.refresh(); }
    else if (a === 'kill') { if (!await app.ask({ title: t('killAsk'), text: t('killText'), yes: t('cancelOrder'), no: t('back'), kind: 'dark' })) return; store.commit(s => { const o = s.orders.find(o => o.id === id); return o && o.st !== 'trip' ? cancel(s, o, 'dispatcher') : false; }); drop(); app.refresh(); }
    else if (a === 'ok' || a === 'bad') { store.commit(s => { s.drivers[id].ins.st = a; }); app.refresh(); }
    else if (a === 'locate') this.enter();
  },
  input(id, val) { if (id === 'find') { v.q = val; app.refresh(); } },
  pages: { photo: { title: 'insTitle', view: (id, s) => { const d = s.drivers[id]; return `${polis(d)}<dl class="kv"><div><dt>${t('driver')}</dt><dd>${esc(pick(d.n))}${you(d)}</dd></div><div><dt>${t('car')}</dt><dd>${carName(d)}</dd></div><div><dt>${t('validTo')}</dt><dd>${dmy(d.ins.until)}</dd></div></dl>`; } } },
};
// Соседние города, которые на экране слились, считаем вместе.
function groups(s, A, T) {
  const by = new Map(city.hubs.map(h => [h, { x: h.x, y: h.y, name: pick(h.n), n: 0, need: 0, at: [{ x: h.x - h.rad, y: h.y - h.rad }, { x: h.x + h.rad, y: h.y + h.rad }] }])), of = p => by.get(hubAt(p.x, p.y)), out = [];
  for (const d of Object.values(s.drivers)) if (dst(s, d) !== 'off') of(posOf(s, d, T)).n++; for (const o of A) if (o.st === 'search') of(o.from).need++;
  for (const g of [...by.values()].filter(g => g.n || g.need).sort((a, b) => b.n - a.n)) { const m = out.find(m => Math.hypot(m.x - g.x, m.y - g.y) * map.v.k < 46); if (m) { m.n += g.n; m.need += g.need; m.at.push(...g.at); } else out.push(g); }
  return out.reverse();
}
function select(o) { v.sel = o.id; v.drv = null; v.pickFor = null; app.refresh(); if (isActive(o)) { app.layout(); const s = store.get(); map.fit([o.from, o.to, ...(o.driver ? [posOf(s, s.drivers[o.driver])] : [])]); } reveal(); }
const reveal = () => document.querySelector('#panel [aria-expanded=true]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
const find = ph => `<label class="find">${ic('search')}<input id="find" type="search" autocomplete="off" placeholder="${t(ph)}" aria-label="${t(ph)}"></label>`;
function orders(s) {
  const q = low(v.q.trim()), all = [...s.orders].sort((a, b) => (isActive(b) - isActive(a)) || (isActive(a) ? NEED[a.st] - NEED[b.st] : 0) || (b.t.done || b.t.created) - (a.t.done || a.t.created)), list = all.filter(o => (v.f === 'all' || (v.f === 'active') === isActive(o)) && (!q || low([o.no, town(o.from), town(o.to), ...o.from.n, ...o.to.n, ...(s.drivers[o.driver]?.n || []), s.drivers[o.driver]?.plate].join(' ')).includes(q))).slice(0, 60);
  return `${find('findPh')}<div class="chips">${['active', 'finished', 'all'].map(k => `<button type="button" aria-pressed="${v.f === k}" data-act="f" data-id="${k}">${t(k)}</button>`).join('')}</div>
  <div class="grow" data-scroll="orders">${list.map(o => { const d = s.drivers[o.driver || o.was], on = v.sel === o.id; return `<article class="ocard${on ? ' on' : ''}"><button type="button" data-act="sel" data-id="${o.id}" aria-expanded="${on}"><span class="l1"><mark class="${o.st}">${t('s_' + o.st)}</mark><small>№${o.no}<s>, ${hm(o.t.created)}</s></small><strong>${som(o.price)}</strong></span>${way(o).replaceAll('<p>', '<span class="p">').replaceAll('</p>', '</span>')}<span class="l2"><b>${esc(town(o.from))}</b> · ${esc(pick(o.rider))}${o.src === 'me' ? `, ${t('fromApp')}` : ''}${d ? ` · ${esc(pick(d.n))}${you(d)}` : ''}${o.rate && o.st === 'done' ? ` · ${star(true)}${o.rate}` : ''}${o.issue ? ` · <em>${t('issueB')}</em>` : ''}</span></button>${on ? detail(s, o, d) : ''}</article>`; }).join('')}${list.length ? '' : `<p class="mut pad">${t('noOrders')}</p>`}</div>`;
}
function detail(s, o, d) {
  const free = v.pickFor === o.id ? nearest(s, { from: o.from, tf: o.tf }).slice(0, 5) : [], can = ['search', 'going'].includes(o.st), w = prefText(o);
  return `<div class="more"><dl class="kv"><div><dt>${t(o.tf)}</dt><dd>${dist(o.len)}, ${mins(o.sec)}</dd></div>${o.st === 'going' || o.st === 'trip' ? `<div><dt>${t(o.st === 'going' ? 'toClient' : 'leftWay')}</dt><dd data-live="eta"></dd></div>` : ''}</dl>${d ? `<div class="drv">${carPic(look(d))}<span class="tx"><b>${esc(pick(d.n))}</b><small>${carName(d)}</small></span>${plate(d.plate)}</div>` : ''}${w ? `<p class="noteb">${ic('chat')}<span>${w}</span></p>` : ''}${o.issue ? `<p class="noteb">${ic('warn')}<span>${t(o.issue.k)}${o.issue.text ? `. ${esc(o.issue.text)}` : ''}</span></p>` : ''}${o.tags?.length || o.review ? `<p class="noteb">${ic('star')}<span>${[...(o.tags || []).map(t), esc(o.review || '')].filter(Boolean).join('. ')}</span></p>` : ''}
  ${v.pickFor === o.id ? (free.length ? `<div class="grp">${free.map(f => { const x = s.drivers[f.id]; return line({ act: 'give', id: f.id, title: esc(pick(x.n)) + you(x), sub: carName(x), end: dist(f.d), go: false }); }).join('')}</div>` : `<p class="mut">${t('noFree')}</p>`) : ''}
  ${isActive(o) && o.st !== 'waiting' && o.st !== 'trip' || o.st === 'waiting' ? `<div class="two">${btn('kill', t('cancel'), 'soft', `data-id="${o.id}"`)}${can ? btn('assign', t(o.driver ? 'reassign' : 'assign'), 'dark', `data-id="${o.id}" aria-expanded="${v.pickFor === o.id}"`) : ''}</div>` : ''}</div>`;
}
function drivers(s) {
  const q = low(v.q.trim()), rank = { busy: 0, free: 1, off: 2 }, list = Object.values(s.drivers).filter(d => !q || low([...d.n, d.car, d.plate, town(posOf(s, d))].join(' ')).includes(q)).sort((a, b) => rank[dst(s, a)] - rank[dst(s, b)]);
  return `${find('findDrv')}<div class="grow" data-scroll="drv">${list.map(d => { const k = dst(s, d), o = orderOf(s, d.id), on = v.drv === d.id; return `<article class="ocard${on ? ' on' : ''}"><button type="button" class="drv" data-act="drv" data-id="${d.id}" aria-expanded="${on}">${carPic(look(d))}<span class="tx"><b>${esc(pick(d.n))}${you(d)}</b><small>${esc(town(posOf(s, d)))}, ${carName(d)}</small></span><span class="end"><mark class="d-${k}">${t(k === 'busy' ? 'onOrder' : k === 'free' ? 'freeOne' : 'offline')}</mark><small>${star(true)}${d.rating.toFixed(2).replace('.', ',')}</small></span></button>${on ? `<div class="more"><dl class="kv"><div><dt>${t('plate')}</dt><dd>${plate(d.plate)}</dd></div><div><dt>${t('tariff')}</dt><dd>${t(d.tf)}</dd></div><div><dt>${t('tripsN')}</dt><dd>${doneToday(s, d.id).length}</dd></div><div><dt>${t('insurance')}</dt><dd>${t('ins_' + d.ins.st)}${d.ins.until ? `, ${t('until')} ${dmy(d.ins.until)}` : ''}</dd></div></dl>${o ? btn('sel', `${t('order1')} №${o.no}`, 'soft', `data-id="${o.id}"`) : ''}</div>` : ''}</article>`; }).join('')}${list.length ? '' : `<p class="mut pad">${t('noDrv')}</p>`}</div>`;
}
const samplePol = () => `<svg class="pol" viewBox="0 0 300 190" role="img" aria-label="${t('sample')}"><path fill="#fff" d="M0 0h300v190H0z"/><path fill="#FFC700" d="M0 0h300v34H0z"/><text x="14" y="23" font-size="15" font-weight="600" fill="#17150F">${t('samplePol')}</text>${[56, 76, 96, 116].map((y, i) => `<path d="M14 ${y}h${[190, 230, 150, 210][i]}" stroke="#DAD6CC" stroke-width="5" stroke-linecap="round"/>`).join('')}<circle cx="248" cy="150" r="24" fill="none" stroke="#B9B4A7" stroke-width="2.500"/><text x="150" y="122" transform="rotate(-16 150 110)" text-anchor="middle" font-size="42" font-weight="700" fill="#17150F" opacity=".16">${t('sample')}</text></svg>`;
const polis = d => !d.ins.sample && store.photo(d.id) ? `<img class="pol" src="${store.photo(d.id)}" alt="${t('insTitle')}">` : samplePol();
function ins(s) {
  const D = Object.values(s.drivers), wait = D.filter(d => d.ins.st === 'pending').sort((a, b) => b.ins.at - a.ins.at), rest = D.filter(d => d.ins.st !== 'pending');
  return `<div class="grow" data-scroll="ins"><h2 class="lead">${t('toCheck')}</h2>${wait.length ? wait.map(d => `<article class="ocard chk"><div class="more"><button type="button" class="ph" data-act="open" data-id="photo" data-arg="${d.id}" aria-label="${t('zoomPhoto')}">${polis(d)}</button><div class="drv"><span class="tx"><b>${esc(pick(d.n))}${you(d)}</b><small>${carName(d)}, ${t('validTo').toLowerCase()} ${dmy(d.ins.until)}</small></span></div><div class="two">${btn('bad', t('reject'), 'soft', `data-id="${d.id}"`)}${btn('ok', t('approve'), 'main', `data-id="${d.id}"`)}</div></div></article>`).join('') : `<p class="mut">${t('noCheck')}</p>`}
  <h2 class="lead">${t('checked')}</h2><div class="grp">${rest.map(d => `<div class="ln"><span class="tx"><b>${esc(pick(d.n))}${you(d)}</b><small>${carName(d)}</small></span><span class="end"><b>${t('ins_' + d.ins.st)}</b>${d.ins.until ? `<small>${t('until')} ${dmy(d.ins.until)}</small>` : ''}</span></div>`).join('')}</div></div>`;
}
