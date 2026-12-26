import { t, pick, esc, som, num, dist, mins, hm, dmy, tripsWord } from './i18n.js';
import { route, along, city } from './geo.js';
import * as store from './store.js';
import { offerFor, orderOf, accept, arrive, start, finish, release, posOf, progress, doneToday, dayKey, OFFER_MS, FEE, isActive } from './sim.js';
import { ic, star, drop, btn, leg, plate, live, toast } from './ui.js';
const v = { tab: 'orders', photo: null, err: '' }; let map, app, ap = {}, lastFit = 0, touched = 0, shown = '';
const paid = s => [...s.orders].reverse().find(o => o.driver === 'me' && o.st === 'done' && o.paid === false);
const near = (s, o) => { if (ap.id !== o.id) { const r = route(posOf(s, s.drivers.me), o.from); ap = { id: o.id, r }; } return ap.r; };
const TURN = { left: 'left', right: 'right', back: 'uturn', on: 'on' }, WORD = { left: 'left', right: 'right', back: 'backTurn', on: 'straight' };
const doIt = f => { store.commit(s => { const o = orderOf(s, 'me'); if (!o) return false; f(s, o); }); app.refresh(); camera(true); };

export default {
  theme: 'dark', name: 'driver',
  init(m, a) { map = m; app = a; },
  enter() { camera(true); }, lift() { touched = performance.now(); }, rest() {}, pinOn: () => false, tone: () => '', full: () => v.tab !== 'orders',
  float(s) {
    const o = orderOf(s, 'me'), done = doneToday(s, 'me'), sum = done.reduce((a, o) => a + o.price, 0);
    if (o && o.st !== 'waiting') return `<div class="nav"><span class="ti" data-turn></span><div><b data-live="nd"></b><span data-live="nt"></span></div></div>`;
    return `<button type="button" class="round wide" data-act="tab" data-id="money">${ic('wallet')}<span>${t('today')} ${som(sum)}</span></button>`;
  },
  view(s) {
    const me = s.drivers.me, o = orderOf(s, 'me'), of = offerFor(s, 'me'), p = paid(s), nav = `<nav class="tabs">${[['orders', 'list', 'tabOrders'], ['money', 'wallet', 'tabMoney'], ['docs', 'doc', 'tabDocs']].map(([k, i, n]) => `<button type="button" data-act="tab" data-id="${k}" aria-current="${v.tab === k}">${ic(i)}<span>${t(n)}</span>${k === 'docs' && ['none', 'bad'].includes(me.ins.st) ? '<i class="dot"></i>' : ''}${k === 'orders' && v.tab !== 'orders' && (of || o) ? '<i class="dot"></i>' : ''}</button>`).join('')}</nav>`;
    if (v.tab === 'money') return money(s) + nav; if (v.tab === 'docs') return docs(s) + nav;
    const on = s.me.online && !o, sw = `<div class="switch" role="radiogroup" aria-label="${t('status')}"><button type="button" role="radio" aria-checked="${on}" data-act="online" ${o ? 'disabled' : ''}>${t('online')}</button><button type="button" role="radio" aria-checked="${!on}" data-act="busy" ${o ? 'disabled' : ''}>${t('busy')}${o ? ` · №${o.no}` : ''}</button></div>`;
    let b;
    if (of) { const r = near(s, of) || { len: 0, sec: 60 }; b = `<div class="offer"><header><div><h1>${t('newOrder')}</h1><p>${t(of.tf)}, ${t('cash').toLowerCase()}</p></div><div class="ring"><svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="26"/><circle class="p" cx="30" cy="30" r="26" pathLength="100"/></svg><b data-live="sec"></b></div></header><p class="sum">${som(of.price)}</p><dl><div><dt>${t('toClient')}</dt><dd>${dist(r.len)}, ${mins(r.sec)}</dd></div><div><dt>${t('tripLen')}</dt><dd>${dist(of.len)}, ${mins(of.sec)}</dd></div></dl>${leg(of)}${of.note ? `<p class="note">${ic('note')}${esc(of.note)}</p>` : ''}${of.src === 'me' ? `<p class="mut">${t('yourOrder')}</p>` : ''}<div class="two">${btn('decline', t('decline'), 'line')}${btn('accept', t('accept'), 'main')}</div></div>`; return b + nav; }
    if (o) { const st = { going: ['goClient', 'atPlace', 'at'], waiting: ['waitClient', 'startTrip', 'go'], trip: ['inTrip', 'endTrip', 'end'] }[o.st];
      b = `<h1>${t(st[0])}</h1>${o.st === 'waiting' ? '' : `<p class="big"><b data-live="eta"></b><span data-live="left"></span></p>`}<div class="cl"><b>${esc(pick(o.rider))}</b><b>${som(o.price)}</b></div>${leg(o)}${o.note ? `<p class="note">${ic('note')}${esc(o.note)}</p>` : ''}${btn(st[2], t(st[1]), 'main')}${o.st === 'trip' ? '' : btn('refuse', t('refuse'), 'text')}`; }
    else if (p) b = `<h1>${t('take')}</h1><p class="sum">${som(p.price)}</p>${leg(p)}${btn('paid', t('nextOrder'), 'main')}`;
    else b = `<h1>${t(on ? 'waitTitle' : 'offTitle')}</h1><p>${t(on ? 'waitSub' : 'offSub')}</p>${on ? '' : btn('online', t('goOnline'), 'main')}`;
    const ins = !o && !p && ['none', 'bad'].includes(me.ins.st) ? `<button type="button" class="warn" data-act="tab" data-id="docs">${ic('camera')}<span>${t(me.ins.st === 'bad' ? 'insBadMsg' : 'insNoneMsg')}</span>${ic('go')}</button>` : '';
    return sw + b + ins + nav;
  },
  live(root, s, now) {
    const o = orderOf(s, 'me'), of = offerFor(s, 'me', now), k = (o?.id || '') + (o?.st || '') + (of?.id || ''); if (k !== shown) { shown = k; camera(true); if (of && v.tab !== 'orders') { v.tab = 'orders'; app.refresh(); } }
    if (of) { const l = (of.offer.until - now) / OFFER_MS; live(root, { sec: String(Math.max(0, Math.ceil((of.offer.until - now) / 1000))) }); const c = root.querySelector('.ring .p'); if (c) c.style.strokeDashoffset = 100 * (1 - l); }
    if (o && o.st !== 'waiting') {
      const r = o.st === 'going' ? { ...o.approach } : { ...o.route, sec: o.sec, len: o.len }, f = progress(o, now), at = f * r.len, n = r.steps.find(x => x[0] > at + 8), left = r.len - at; live(root, { eta: mins(r.sec * (1 - f)), left: dist(left) });
      const near = f >= 0.995, h = document.getElementById('float'); live(h, { nd: near ? t('arriveSoon') : n ? dist(n[0] - at) : dist(left), nt: near ? pick((o.st === 'going' ? o.from : o.to).n) : n ? `${t(WORD[n[1]])} · ${pick(city.names[n[2]]) || ''}` : pick((o.st === 'going' ? o.from : o.to).n) });
      const e = h.querySelector('[data-turn]'), g = near || !n ? 'flag' : TURN[n[1]]; if (e && e.dataset.turn !== g) { e.dataset.turn = g; e.innerHTML = ic(g); }
      if (performance.now() - lastFit > 2500 && performance.now() - touched > 7000) camera(false);
    }
  },
  scene() {
    const s = store.get(), T = Date.now(), p = posOf(s, s.drivers.me, T), o = orderOf(s, 'me'), of = offerFor(s, 'me', T), me = { ...p, kind: 'free', big: true };
    if (of) { const r = near(s, of); return { cars: [me], routes: [{ pts: of.route.pts }, ...(r ? [{ pts: r.pts, thin: true }] : [])], pins: [{ ...of.from, kind: 'a' }, { ...of.to, kind: 'b' }] }; }
    if (o) return { cars: [me], routes: [o.st === 'going' ? { pts: o.approach.pts, at: p } : o.st === 'trip' ? { pts: o.route.pts, at: p } : { pts: o.route.pts }], pins: o.st === 'trip' ? [{ ...o.to, kind: 'b' }] : o.st === 'going' ? [{ ...o.from, kind: 'a' }] : [{ ...o.from, kind: 'a' }, { ...o.to, kind: 'b' }] };
    return { cars: [me], pulse: s.me.online ? p : null };
  },
  act(a, el) {
    if (a === 'tab') { v.tab = el.dataset.id; app.refresh(); if (v.tab === 'orders') camera(true); }
    else if (a === 'online') { store.commit(s => { s.me.online = true; s.me.nextOffer = Date.now() + 3500; }); app.refresh(); camera(true); }
    else if (a === 'busy') { store.commit(s => { s.me.online = false; }); app.refresh(); }
    else if (a === 'accept') { store.commit(s => { const o = offerFor(s, 'me'); if (!o) return false; accept(s, o, 'me'); }); app.refresh(); }
    else if (a === 'decline') { store.commit(s => { const o = offerFor(s, 'me'); if (!o) return false; o.declined.push('me'); delete o.offer; s.me.nextOffer = Date.now() + 5000; }); app.refresh(); camera(true); }
    else if (a === 'at') doIt((s, o) => arrive(o)); else if (a === 'go') doIt((s, o) => start(o)); else if (a === 'end') doIt((s, o) => { finish(s, o); o.paid = false; });
    else if (a === 'refuse') doIt((s, o) => { release(s, o); o.st = 'search'; o.declined.push('me'); delete o.approach; o.t.created = Date.now(); s.me.nextOffer = Date.now() + 6000; });
    else if (a === 'paid') { store.commit(s => { const p = paid(s); if (!p) return false; p.paid = true; s.me.nextOffer = Date.now() + 3500; }); app.refresh(); }
    else if (a === 'send-ins') { const u = document.getElementById('until').value; v.err = !u ? 'needDate' : u < dayKey() ? 'oldDate' : ''; if (v.err) { v.until = u; return app.refresh(); } const kept = store.savePhoto('me', v.photo); store.commit(s => { s.drivers.me.ins = { st: 'pending', until: u, at: Date.now() }; }); v.photo = null; if (!kept) toast(t('photoNoRoom')); app.refresh(); }
    else if (a === 'retake') { v.again = true; app.refresh(); }
  },
  async file(inp) { const f = inp.files?.[0]; if (!f) return; try { v.photo = await shrink(f); v.err = ''; v.again = false; } catch { toast(t('photoFail')); } app.refresh(); },
};
function shrink(file) { return new Promise((ok, no) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { const k = Math.min(1, 1200 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.72)); }; i.onerror = () => { URL.revokeObjectURL(u); no(); }; i.src = u; }); }
function camera(first) {
  if (!map || v.tab !== 'orders') return; lastFit = performance.now(); map.settle(); const s = store.get(), p = posOf(s, s.drivers.me), o = orderOf(s, 'me'), of = offerFor(s, 'me');
  if (of) map.fit([p, of.from, of.to]); else if (o) { const g = o.st === 'going' ? o.from : o.to, dd = Math.hypot(g.x - p.x, g.y - p.y); if (o.st === 'waiting') map.fit([o.from, o.to]); else if (dd > 2600) { const e = along(o.st === 'going' ? o.approach : o.route, Math.min(1, progress(o) + 0.35)); map.fit([p, e], 1200, 0.22); } else map.fit([p, g], 1200, 0.3); } else if (first) map.go(p.x, p.y, 0.13);
}
function money(s) {
  const list = doneToday(s, 'me').sort((a, b) => b.t.done - a.t.done), sum = list.reduce((a, o) => a + o.price, 0), fee = Math.round(sum * FEE), h = {}; list.forEach(o => { const k = new Date(o.t.done).getHours(); h[k] = (h[k] || 0) + o.price; });
  const ks = Object.keys(h).map(Number), hi = Math.max(...ks, 0), lo = Math.min(...ks, Math.max(0, hi - 5)), max = Math.max(...Object.values(h), 1), hours = list.length ? Array.from({ length: hi - lo + 1 }, (_, i) => lo + i) : [];
  return `<div class="grow" data-scroll="money"><h1>${t('earnedToday')}</h1><p class="sum">${som(sum - fee)}</p>${list.length ? `<dl class="calc"><div><dt>${tripsWord(list.length)}</dt><dd>${som(sum)}</dd></div><div><dt>${t('fee')}</dt><dd>−${som(fee)}</dd></div><div><dt>${t('net')}</dt><dd>${som(sum - fee)}</dd></div></dl>
  <h2>${t('byHour')}</h2><div class="bars">${hours.map(k => `<div><span>${h[k] ? num(h[k]) : ''}</span><i style="height:${h[k] ? Math.max(4, h[k] / max * 100) : 0}%"></i><small>${k}</small></div>`).join('')}</div>
  <h2>${t('tripsToday')}</h2><ul class="rows">${list.map(o => `<li><time>${hm(o.t.done)}</time><span>${esc(pick(o.from.n))}<small>${esc(pick(o.to.n))}</small></span><div><b>${som(o.price)}</b>${o.rate ? `<small>${star(true)}${o.rate}</small>` : ''}</div></li>`).join('')}</ul>` : `<p class="empty">${t('noEarn')}</p>`}</div>`;
}
function docs(s) {
  const me = s.drivers.me, i = me.ins, pic = v.photo || (i.st !== 'none' && !v.again ? store.photo('me') : null), form = v.photo || i.st === 'none' || i.st === 'bad' || v.again;
  const pickers = `<div class="two"><label class="btn ${v.photo ? 'line' : 'main'}">${ic('camera')}${t('takePhoto')}<input type="file" id="cam" accept="image/*" capture="environment"></label><label class="btn line">${ic('image')}${t('fromGallery')}<input type="file" id="gal" accept="image/*"></label></div>`;
  return `<div class="grow" data-scroll="docs"><h1>${t('insTitle')}</h1><p class="st ${v.photo ? 'none' : i.st}">${v.photo ? '' : t('ins_' + i.st)}${!v.photo && i.until ? ` · ${t('validTo').toLowerCase()} ${dmy(i.until)}` : ''}</p>${i.st === 'bad' && !v.photo ? `<p>${t('insBadMsg')}</p>` : ''}
  ${pic ? `<img class="pol" src="${pic}" alt="${t('insTitle')}">` : `<div class="frame">${ic('doc')}<p>${t('insSub')}</p></div>`}
  ${form ? pickers + (v.photo ? `<label class="fld"><span>${t('validTo')}</span><input type="date" id="until" min="${dayKey()}" aria-invalid="${!!v.err}"></label>${v.err ? `<p class="err" role="alert">${t(v.err)}</p>` : ''}${btn('send-ins', t('sendCheck'), 'main')}` : '') : btn('retake', t('retake'), 'line')}
  <h2>${t('car')}</h2><div class="cl"><span>${esc(me.car)}, ${esc(pick(me.col))}</span>${plate(me.plate)}</div><div class="cl"><span>${t('ratingW')}</span><b>${star(true)}${me.rating.toFixed(2).replace('.', ',')}</b></div></div>`;
}
