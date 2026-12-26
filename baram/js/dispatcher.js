import { t, pick, esc, som, dist, mins, hm, dmy } from './i18n.js';
import * as store from './store.js';
import { isActive, isFree, orderOf, posOf, progress, nearest, fits, accept, release, cancel, doneToday } from './sim.js';
import { ic, star, btn, leg, plate, live, toast } from './ui.js';
const v = { tab: 'orders', f: 'active', q: '', sel: null, drv: null, pickFor: null, ask: false, big: null }; let map, app;
const low = s => String(s).toLowerCase();
const dst = (s, d) => orderOf(s, d.id) ? 'busy' : isFree(s, d) ? 'free' : 'off';

export default {
  theme: 'light', name: 'dispatcher', init(m, a) { map = m; app = a; },
  enter() { this.all(); }, all() { const s = store.get(), p = Object.values(s.drivers).filter(d => dst(s, d) !== 'off').map(d => posOf(s, d)); s.orders.filter(isActive).forEach(o => p.push(o.from)); map.settle(); map.fit(p, 700, 0.12); },
  lift() {}, rest() {}, pinOn: () => false, full: () => false, tone: () => '', dock: true,
  float(s) {
    const D = Object.values(s.drivers), n = k => D.filter(d => dst(s, d) === k).length; return `<div class="legend"><span><i class="free"></i>${t('free')} <b>${n('free')}</b></span><span><i class="busy"></i>${t('onOrder')} <b>${n('busy')}</b></span><span><i class="look"></i>${t('lookingCar')} <b>${s.orders.filter(o => o.st === 'search').length}</b></span></div>`;
  },
  view(s) {
    const pend = Object.values(s.drivers).filter(d => d.ins.st === 'pending').length, act = s.orders.filter(isActive).length;
    return `<nav class="tabs">${[['orders', t('orders'), act], ['drivers', t('drivers'), Object.keys(s.drivers).length], ['ins', t('insTab'), pend]].map(([k, n, c]) => `<button type="button" data-act="tab" data-id="${k}" aria-current="${v.tab === k}"><span>${n}</span><b class="${k === 'ins' && c ? 'hot' : ''}">${c}</b></button>`).join('')}</nav>${v.tab === 'orders' ? orders(s) : v.tab === 'drivers' ? drivers(s) : ins(s)}`;
  },
  live(root, s, now) { const o = s.orders.find(o => o.id === v.sel); if (o && (o.st === 'going' || o.st === 'trip')) { const r = o.st === 'going' ? o.approach : o, f = progress(o, now); live(root, { eta: `${mins(r.sec * (1 - f))}, ${dist(r.len * (1 - f))}` }); } },
  scene() {
    const s = store.get(), T = Date.now(), A = s.orders.filter(isActive), so = A.find(o => o.id === v.sel);
    return { cars: Object.values(s.drivers).map(d => ({ ...posOf(s, d, T), kind: dst(s, d), id: d.id, sel: d.id === v.drv || d.id === so?.driver })).sort((a, b) => (a.sel || 0) - (b.sel || 0)),
      routes: [...A.filter(o => o !== so && (o.st === 'going' || o.st === 'trip')).map(o => ({ pts: o.st === 'going' ? o.approach.pts : o.route.pts, at: posOf(s, s.drivers[o.driver], T), thin: true })), ...(so ? [{ pts: so.route.pts, at: so.st === 'trip' ? posOf(s, s.drivers[so.driver], T) : null }, ...(so.st === 'going' ? [{ pts: so.approach.pts, at: posOf(s, s.drivers[so.driver], T), thin: true, on: true }] : [])] : [])],
      pins: [...A.filter(o => o !== so).map(o => ({ ...(o.st === 'trip' ? o.to : o.from), kind: o.st === 'trip' ? 'b' : 'a', small: true, id: o.id })), ...(so ? [{ ...so.from, kind: 'a', id: so.id }, { ...so.to, kind: 'b', id: so.id }] : [])], pulse: so?.st === 'search' ? so.from : null };
  },
  tap(hit) { const s = store.get(); if (!hit) { v.sel = v.drv = v.pickFor = null; return app.refresh(); } const o = hit.type === 'order' ? s.orders.find(o => o.id === hit.id) : orderOf(s, hit.id); if (o) { v.tab = 'orders'; v.f = 'active'; v.q = ''; select(o); } else { v.tab = 'drivers'; v.q = ''; v.drv = hit.id; v.sel = null; app.refresh(); reveal(); } },
  act(a, el) {
    const id = el.dataset.id, s = store.get();
    if (a === 'tab') { v.tab = id; v.q = ''; v.sel = v.drv = v.pickFor = null; app.refresh(); }
    else if (a === 'f') { v.f = id; app.refresh(); }
    else if (a === 'sel') { if (v.sel === id) { v.sel = v.pickFor = null; app.refresh(); } else select(s.orders.find(o => o.id === id)); }
    else if (a === 'drv') { v.drv = v.drv === id ? null : id; const d = s.drivers[id], p = posOf(s, d); if (v.drv) { map.settle(); map.go(p.x, p.y, Math.max(0.14, map.v.k)); } app.refresh(); }
    else if (a === 'assign') { v.pickFor = v.pickFor === id ? null : id; app.refresh(); }
    else if (a === 'give') { store.commit(s => { const o = s.orders.find(o => o.id === v.pickFor), d = s.drivers[id]; if (!o || !['search', 'going'].includes(o.st) || !isFree(s, d)) return false; if (o.driver) release(s, o); accept(s, o, id); }); v.pickFor = null; app.refresh(); }
    else if (a === 'kill') { store.commit(s => { const o = s.orders.find(o => o.id === id); return o ? cancel(s, o, 'dispatcher') : false; }); v.sel = v.pickFor = null; app.refresh(); }
    else if (a === 'ok' || a === 'bad') { store.commit(s => { s.drivers[id].ins.st = a; }); app.refresh(); }
    else if (a === 'big') { app.photo(id); }
    else if (a === 'reset') { v.ask = !v.ask; app.refresh(); } else if (a === 'reset-yes') { v.ask = false; v.sel = v.drv = null; app.reset(); }
  },
  input(id, val) { if (id === 'find') { v.q = val; app.refresh(); } },
  key(e) { if (e.key === 'Escape') { v.sel = v.drv = v.pickFor = null; app.refresh(); } },
};
function select(o) { v.sel = o.id; v.drv = null; v.pickFor = null; app.refresh(); if (isActive(o)) { map.settle(); const s = store.get(); map.fit([o.from, o.to, ...(o.driver ? [posOf(s, s.drivers[o.driver])] : [])]); } reveal(); }
const reveal = () => document.querySelector('#panel [aria-expanded=true]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
const foot = () => `<div class="foot"><p class="fine">${t('demo')}</p>${v.ask ? `<p>${t('resetAsk')}</p><div class="two">${btn('reset', t('back'), 'ghost')}${btn('reset-yes', t('resetYes'), 'dark')}</div>` : btn('reset', t('reset'), 'text')}</div>`;
const find = ph => `<label class="inp">${ic('search')}<input id="find" type="search" autocomplete="off" placeholder="${t(ph)}" aria-label="${t(ph)}"></label>`;
function orders(s) {
  const q = low(v.q.trim()), all = [...s.orders].sort((a, b) => (isActive(b) - isActive(a)) || (b.t.done || b.t.created) - (a.t.done || a.t.created)), list = all.filter(o => (v.f === 'all' || (v.f === 'active') === isActive(o)) && (!q || low([o.no, ...o.from.n, ...o.to.n, ...(s.drivers[o.driver]?.n || []), s.drivers[o.driver]?.plate].join(' ')).includes(q))).slice(0, 60);
  return `<div class="tools">${find('findPh')}<div class="seg" role="radiogroup" aria-label="${t('orders')}">${['active', 'finished', 'all'].map(k => `<button type="button" role="radio" aria-checked="${v.f === k}" data-act="f" data-id="${k}">${t(k)}</button>`).join('')}</div></div>
  <div class="grow" data-scroll="orders"><ul class="cards">${list.map(o => { const d = s.drivers[o.driver || o.was], on = v.sel === o.id; return `<li class="${on ? 'on' : ''}"><button type="button" data-act="sel" data-id="${o.id}" aria-expanded="${on}"><span class="l1"><b>№${o.no}</b><em class="s ${o.st}">${t('s_' + o.st)}</em><strong>${som(o.price)}</strong></span>${leg(o)}<span class="l2"><span>${hm(o.t.created)} · ${esc(pick(o.rider))}${o.src === 'me' ? `, ${t('fromApp')}` : ''}</span><span>${d ? esc(pick(d.n)) + (d.id === 'me' ? ` (${t('you')})` : '') : ''}${o.rate && o.st === 'done' ? ` ${star(true)}${o.rate}` : ''}</span></span></button>${on ? detail(s, o, d) : ''}</li>`; }).join('')}</ul>${list.length ? '' : `<p class="empty">${t('noOrders')}</p>`}${foot()}</div>`;
}
function detail(s, o, d) {
  const free = v.pickFor === o.id ? nearest(s, { from: o.from, tf: o.tf }).slice(0, 5) : [], can = ['search', 'going'].includes(o.st);
  return `<div class="more"><p class="meta"><span>${t(o.tf)}, ${dist(o.len)}, ${mins(o.sec)}</span>${o.st === 'going' || o.st === 'trip' ? '<b data-live="eta"></b>' : ''}</p>${d ? `<p class="meta"><span>${esc(d.car)}, ${esc(pick(d.col))}</span>${plate(d.plate)}</p>` : ''}${o.note ? `<p class="note">${ic('note')}${esc(o.note)}</p>` : ''}${o.tags?.length || o.review ? `<p class="note">${ic('note')}${[...(o.tags || []).map(t), esc(o.review || '')].filter(Boolean).join('. ')}</p>` : ''}
  ${v.pickFor === o.id ? (free.length ? `<ul class="list free">${free.map(f => { const x = s.drivers[f.id]; return `<li><button type="button" data-act="give" data-id="${f.id}"><span>${esc(pick(x.n))}${x.id === 'me' ? ` (${t('you')})` : ''}<small>${esc(x.car)}</small></span><b>${dist(f.d)}</b></button></li>`; }).join('')}</ul>` : `<p class="empty">${t('noFree')}</p>`) : ''}
  ${isActive(o) ? `<div class="two">${o.st === 'trip' ? '' : btn('kill', t('cancel'), 'line', `data-id="${o.id}"`)}${can ? btn('assign', t(o.driver ? 'reassign' : 'assign'), 'dark', `data-id="${o.id}" aria-expanded="${v.pickFor === o.id}"`) : ''}</div>` : ''}</div>`;
}
function drivers(s) {
  const q = low(v.q.trim()), rank = { busy: 0, free: 1, off: 2 }, list = Object.values(s.drivers).filter(d => !q || low([...d.n, d.car, d.plate].join(' ')).includes(q)).sort((a, b) => rank[dst(s, a)] - rank[dst(s, b)] || (a.no || 0) - (b.no || 0));
  return `<div class="tools">${find('findDrv')}</div><div class="grow" data-scroll="drv"><ul class="cards">${list.map(d => { const k = dst(s, d), o = orderOf(s, d.id), on = v.drv === d.id; return `<li class="${on ? 'on' : ''}"><button type="button" data-act="drv" data-id="${d.id}" aria-expanded="${on}"><span class="l1"><b>${esc(pick(d.n))}${d.id === 'me' ? ` (${t('you')})` : ''}</b><em class="s d-${k}">${t(k === 'busy' ? 'onOrder' : k === 'free' ? 'freeOne' : 'offline')}${o ? ` №${o.no}` : ''}</em><strong>${star(true)}${d.rating.toFixed(1).replace('.', ',')}</strong></span><span class="l2"><span>${esc(d.car)}, ${esc(pick(d.col))}</span>${plate(d.plate)}</span></button>${on ? `<div class="more"><p class="meta"><span>${t(d.tf)}</span><span>${doneToday(s, d.id).length} ${t('tripsN')}</span></p><p class="meta"><span>${t('insurance')}</span><b>${t('ins_' + d.ins.st)}</b></p></div>` : ''}</li>`; }).join('')}</ul>${foot()}</div>`;
}
export const samplePol = () => `<svg class="pol" viewBox="0 0 300 190" role="img" aria-label="${t('sample')}"><path fill="#fff" d="M0 0h300v190H0z"/><path fill="#FFC700" d="M0 0h300v34H0z"/><text x="14" y="23" font-size="15" font-weight="600" fill="#17150F">${t('samplePol')}</text>${[56, 76, 96, 116].map((y, i) => `<path d="M14 ${y}h${[190, 230, 150, 210][i]}" stroke="#C9C5BA" stroke-width="5" stroke-linecap="round"/>`).join('')}<circle cx="248" cy="150" r="24" fill="none" stroke="#8A867A" stroke-width="2.500"/><text x="150" y="122" transform="rotate(-16 150 110)" text-anchor="middle" font-size="42" font-weight="700" fill="#17150F" opacity=".2">${t('sample')}</text></svg>`;
function ins(s) {
  const D = Object.values(s.drivers), wait = D.filter(d => d.ins.st === 'pending').sort((a, b) => b.ins.at - a.ins.at), rest = D.filter(d => d.ins.st !== 'pending'), ph = d => d.ins.sample ? samplePol() : store.photo(d.id) ? `<img class="pol" src="${store.photo(d.id)}" alt="${t('insTitle')}">` : samplePol();
  return `<div class="grow" data-scroll="ins"><h2>${t('toCheck')}</h2>${wait.length ? wait.map(d => `<article class="check"><button type="button" class="ph" data-act="big" data-id="${d.id}" aria-label="${t('zoomPhoto')}">${ph(d)}</button><p class="meta"><b>${esc(pick(d.n))}${d.id === 'me' ? ` (${t('you')})` : ''}</b><span>${t('validTo').toLowerCase()} ${dmy(d.ins.until)}</span></p><p class="meta"><span>${esc(d.car)}</span>${plate(d.plate)}</p><div class="two">${btn('bad', t('reject'), 'line', `data-id="${d.id}"`)}${btn('ok', t('approve'), 'main', `data-id="${d.id}"`)}</div></article>`).join('') : `<p class="empty">${t('noCheck')}</p>`}
  <h2>${t('checked')}</h2><ul class="rows">${rest.map(d => `<li><span>${esc(pick(d.n))}${d.id === 'me' ? ` (${t('you')})` : ''}<small>${esc(d.car)}</small></span><div><b>${t('ins_' + d.ins.st)}</b>${d.ins.until ? `<small>${dmy(d.ins.until)}</small>` : ''}</div></li>`).join('')}</ul></div>`;
}
