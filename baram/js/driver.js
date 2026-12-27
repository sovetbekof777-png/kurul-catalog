import { t, pick, esc, som, num, dist, mins, hm, dmy, tripsWord } from './i18n.js';
import { route, along, city } from './geo.js';
import * as store from './store.js';
import { offerFor, moveMe, orderOf, accept, arrive, start, finish, release, posOf, progress, doneToday, dayKey, OFFER_MS, FEE, FAR } from './sim.js';
import { ic, star, btn, line, group, way, plate, look, carPic, carName, avatar, live, toast } from './ui.js';
import { prefText, unread } from './passenger.js';
import { user, face } from './account.js';
const v = { photo: null, err: '' }; let map, app, ap = {}, lastFit = 0, touched = -1e9, shown = '';
const paid = s => [...s.orders].reverse().find(o => o.driver === 'me' && o.st === 'done' && o.paid === false);
const near = (s, o) => { if (ap.id !== o.id) { const r = route(posOf(s, s.drivers.me), o.from); ap = { id: o.id, r }; } return ap.r; };
const TURN = { left: 'left', right: 'right', back: 'uturn', on: 'on' }, WORD = { left: 'left', right: 'right', back: 'backTurn', on: 'straight' };
const doIt = f => { store.commit(s => { const o = orderOf(s, 'me'); if (!o) return false; f(s, o); }); app.refresh(); camera(true); };
const earned = s => { const l = doneToday(s, 'me'), sum = l.reduce((a, o) => a + o.price, 0); return { l, sum, fee: Math.round(sum * FEE) }; };
const wish = o => { const x = prefText(o); return x ? `<p class="noteb">${ic('chat')}<span>${x}</span></p>` : ''; };

export default {
  name: 'driver',
  init(m, a) { map = m; app = a; },
  enter(first) {
    // Без геолокации тестовый водитель ждёт там, где последний раз заказывали такси с этого телефона.
    const s = store.get(), me = s.drivers.me, p = store.ui.get().draft?.from; if (first && p && !s.me.online && Math.hypot(me.x - p.x, me.y - p.y) > FAR) store.commit(s => moveMe(s, p));
    touched = -1e9; camera(true);
  },
  // Машина стоит там, где телефон водителя.
  here(q) { store.commit(s => moveMe(s, q)); ap = {}; camera(true); }, lift() { touched = performance.now(); }, refit() { camera(true); }, locate: () => true,
  key(s) { const o = orderOf(s, 'me'), of = offerFor(s, 'me'), p = paid(s); return of ? 'of' + of.id : o ? o.id + o.st : p ? 'pay' : s.me.online ? 'on' : 'off'; },
  float(s) {
    const o = orderOf(s, 'me'), { sum, fee } = earned(s), m = `<button type="button" class="fab" data-act="menu" aria-label="${t('menu')}">${ic('menu')}</button>`;
    if (o && o.st !== 'waiting') return `${m}<div class="nav"><span class="ti" data-turn></span><div><b data-live="nd"></b><span data-live="nt"></span></div></div>`;
    return `${m}<button type="button" class="pill" data-act="open" data-id="money" aria-label="${t('earnedToday')}: ${som(sum - fee)}">${som(sum - fee)}</button>`;
  },
  view(s) {
    const me = s.drivers.me, o = orderOf(s, 'me'), of = offerFor(s, 'me'), p = paid(s), on = s.me.online;
    if (of) { const r = near(s, of) || { len: 0, sec: 60 }; return `<div class="offer"><div class="tag">${t('newOrder')} · ${t(of.tf)}</div><p class="sum">${som(of.price)}</p><div class="duo"><div><b>${mins(r.sec)}</b><small>${t('toClient')}, ${dist(r.len)}</small></div><div><b>${mins(of.sec)}</b><small>${t('tripLen')}, ${dist(of.len)}</small></div></div>${way(of)}${wish(of)}${of.src === 'me' ? `<p class="mut">${t('yourOrder')}</p>` : ''}<button type="button" class="btn main drain" data-act="accept"><i></i><span>${t('accept')}</span><b data-live="sec"></b></button>${btn('decline', t('decline'), 'soft')}</div>`; }
    if (o) {
      const [h, b, a] = { going: ['goClient', 'atPlace', 'at'], waiting: ['waitClient', 'startTrip', 'go'], trip: ['inTrip', 'endTrip', 'end'] }[o.st];
      return `<div class="hd"><h1>${t(h)}${o.st === 'waiting' ? '' : ` <span data-live="eta"></span>`}</h1><p class="mut">${esc(pick((o.st === 'trip' ? o.to : o.from).n))}${o.st === 'waiting' ? '' : `, <span data-live="left"></span>`}</p></div><div class="drv">${o.src === 'me' && user() ? face() : avatar(pick(o.rider))}<span class="tx"><b>${esc(pick(o.rider))}</b><small>${t('cashS')}, ${som(o.price)}</small></span><button type="button" class="ib g" data-act="open" data-id="chat" data-arg="${o.id}" aria-label="${t('write')}" ${unread(o, 'drv') ? 'data-dot' : ''}>${ic('chat')}</button></div><div class="fold"><div>${way(o)}${wish(o)}</div></div>${btn(a, t(b), 'main')}${o.st === 'trip' ? '' : btn('refuse', t('refuse'), 'text')}`;
    }
    if (p) return `<div class="fin"><p class="mut">${t('take')}</p><p class="sum">${som(p.price)}</p></div>${way(p)}${btn('paid', t('nextOrder'), 'main')}`;
    const sw = `<div class="seg" role="radiogroup" aria-label="${t('status')}"><button type="button" role="radio" aria-checked="${!on}" data-act="busy">${t('busy')}</button><button type="button" role="radio" aria-checked="${on}" data-act="online">${t('online')}</button></div>`, { l, fee, sum } = earned(s);
    const ins = ['none', 'bad'].includes(me.ins.st) ? group(line({ act: 'open', id: 'docs', icon: 'camera', title: t(me.ins.st === 'bad' ? 'insBadMsg' : 'insNoneMsg'), sub: t('insNeed'), cls: 'hot' })) : '';
    return `${sw}<div class="hd"><h1>${t(on ? 'waitTitle' : 'offTitle')}</h1><p class="mut">${t(on ? 'waitSub' : 'offSub')}</p></div>${on ? '<div class="wait"><i></i></div>' : ''}<div class="fold"><div><div class="trio"><button type="button" data-act="open" data-id="money"><b>${som(sum - fee)}</b><small>${t('net')}</small></button><div><b>${l.length}</b><small>${t('ridesN')}</small></div><div><b>${me.rating.toFixed(2).replace('.', ',')}</b><small>${t('ratingW')}</small></div></div>${ins}</div></div>${on ? '' : btn('online', t('goOnline'), 'main')}`;
  },
  live(root, s, now) {
    const o = orderOf(s, 'me'), of = offerFor(s, 'me', now), k = (o?.id || '') + (o?.st || '') + (of?.id || ''); if (k !== shown) { const was = shown; shown = k; if (app.mode === 'driver') { camera(true); if (of && was !== k) app.buzz([120, 80, 120]); } }
    if (of) { const l = Math.max(0, (of.offer.until - now) / OFFER_MS); live(root, { sec: String(Math.ceil(l * OFFER_MS / 1000)) }); const c = root.querySelector('.drain i'); if (c) c.style.transform = `scaleX(${l})`; }
    if (o && o.st !== 'waiting') {
      const r = o.st === 'going' ? { ...o.approach } : { ...o.route, sec: o.sec, len: o.len }, f = progress(o, now), at = f * r.len, n = r.steps.find(x => x[0] > at + 8), left = r.len - at; live(root, { eta: mins(r.sec * (1 - f)), left: dist(left) });
      const end = f >= 0.995, h = document.getElementById('float'); live(h, { nd: end ? t('arriveSoon') : n ? dist(n[0] - at) : dist(left), nt: end ? pick((o.st === 'going' ? o.from : o.to).n) : n ? `${t(WORD[n[1]])}, ${pick(city.names[n[2]]) || ''}` : pick((o.st === 'going' ? o.from : o.to).n) });
      const e = h.querySelector('[data-turn]'), g = end || !n ? 'flag' : TURN[n[1]]; if (e && e.dataset.turn !== g) { e.dataset.turn = g; e.innerHTML = ic(g); }
      if (app.mode === 'driver' && performance.now() - lastFit > 2500 && performance.now() - touched > 7000) camera(false);
    }
  },
  scene() {
    const s = store.get(), T = Date.now(), p = posOf(s, s.drivers.me, T), o = orderOf(s, 'me'), of = offerFor(s, 'me', T), me = { ...p, img: look(s.drivers.me), big: true };
    if (of) { const r = near(s, of); return { cars: [me], routes: [{ pts: of.route.pts }, ...(r ? [{ pts: r.pts, thin: true }] : [])], pins: [{ ...of.from, kind: 'a' }, { ...of.to, kind: 'b' }] }; }
    if (o) return { cars: [me], routes: [o.st === 'going' ? { pts: o.approach.pts, at: p } : o.st === 'trip' ? { pts: o.route.pts, at: p } : { pts: o.route.pts }], pins: o.st === 'trip' ? [{ ...o.to, kind: 'b' }] : o.st === 'going' ? [{ ...o.from, kind: 'a' }] : [{ ...o.from, kind: 'a' }, { ...o.to, kind: 'b' }] };
    return { cars: [me], pulse: s.me.online ? p : null };
  },
  async act(a) {
    if (a === 'online') {
      if (!user()) return app.login(() => this.act('online'));
      const s = store.get(); if (['none', 'bad'].includes(s.drivers.me.ins.st) && !s.me.online) { const r = await app.ask({ title: t('insAskT'), text: t('insAskS'), yes: t('insAskY'), alt: t('insAskN') }); if (r === true) return app.open('docs'); if (!r) return; }
      store.commit(s => { s.me.online = true; s.me.nextOffer = Date.now() + 3500; }); app.refresh(); camera(true); }
    else if (a === 'busy') { store.commit(s => { s.me.online = false; }); app.refresh(); }
    else if (a === 'accept') { store.commit(s => { const o = offerFor(s, 'me'); if (!o) return false; accept(s, o, 'me'); }); app.refresh(); }
    else if (a === 'decline') { store.commit(s => { const o = offerFor(s, 'me'); if (!o) return false; o.declined.push('me'); delete o.offer; s.me.nextOffer = Date.now() + 5000; }); app.refresh(); camera(true); }
    else if (a === 'at') doIt((s, o) => arrive(o)); else if (a === 'go') doIt((s, o) => start(o)); else if (a === 'end') doIt((s, o) => { finish(s, o); o.paid = false; });
    else if (a === 'refuse') { if (await app.ask({ title: t('refuseAsk'), text: t('refuseText'), yes: t('refuse'), no: t('back'), kind: 'dark' })) doIt((s, o) => { if (o.st === 'trip') return; release(s, o); o.st = 'search'; o.declined.push('me'); delete o.approach; o.t.created = Date.now(); s.me.nextOffer = Date.now() + 6000; }); }
    else if (a === 'paid') { store.commit(s => { const p = paid(s); if (!p) return false; p.paid = true; s.me.nextOffer = Date.now() + 3500; }); app.refresh(); }
    else if (a === 'locate') { touched = -1e9; camera(true); if (app.canLocate && !orderOf(store.get(), 'me')) app.find(); }
  },
  pages: {
    money: { title: 'tabMoney', view: (_, s) => money(s) },
    docs: { title: 'tabDocs', view: (_, s) => docs(s), file, act(a) {
      if (a === 'send-ins') { const u = document.getElementById('until').value; v.err = !u ? 'needDate' : u < dayKey() ? 'oldDate' : ''; if (v.err) return app.refresh(); const kept = store.savePhoto('me', v.photo); store.commit(s => { s.drivers.me.ins = { st: 'pending', until: u, at: Date.now() }; }); v.photo = null; toast(t(kept ? 'insSent' : 'photoNoRoom')); app.refresh(); }
      else if (a === 'retake') { v.again = true; app.refresh(); } }, closed() { v.photo = null; v.err = ''; v.again = false; } },
  },
};
async function file(inp) { const f = inp.files?.[0]; if (!f) return; try { v.photo = await shrink(f); v.err = ''; v.again = false; } catch { toast(t('photoFail')); } app.refresh(); }
function shrink(file) { return new Promise((ok, no) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { const k = Math.min(1, 1200 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.72)); }; i.onerror = () => { URL.revokeObjectURL(u); no(); }; i.src = u; }); }
function camera(first) {
  if (!map || app.mode !== 'driver') return; lastFit = performance.now(); app.layout(); const s = store.get(), p = posOf(s, s.drivers.me), o = orderOf(s, 'me'), of = offerFor(s, 'me');
  if (of) map.fit([p, of.from, of.to]); else if (o) { const g = o.st === 'going' ? o.from : o.to, dd = Math.hypot(g.x - p.x, g.y - p.y); if (o.st === 'waiting') map.fit([o.from, o.to]); else if (dd > 1500) { const e = along(o.st === 'going' ? o.approach : o.route, Math.min(1, progress(o) + 0.25)); map.fit([p, e], 1400, 0.5); } else map.fit([p, g], 1400, 0.6); } else if (first) map.go(p.x, p.y, 0.5);
}
function money(s) {
  const { l, sum, fee } = earned(s), list = l.sort((a, b) => b.t.done - a.t.done), h = {}; list.forEach(o => { const k = new Date(o.t.done).getHours(); h[k] = (h[k] || 0) + o.price; });
  const ks = Object.keys(h).map(Number), hi = Math.max(...ks, 0), lo = Math.min(...ks, Math.max(0, hi - 5)), max = Math.max(...Object.values(h), 1), hours = list.length ? Array.from({ length: hi - lo + 1 }, (_, i) => lo + i) : [];
  return `<div class="fin left"><p class="mut">${t('earnedToday')}</p><p class="sum">${som(sum - fee)}</p></div>${list.length ? `<dl class="kv"><div><dt>${tripsWord(list.length)}</dt><dd>${som(sum)}</dd></div><div><dt>${t('fee')}</dt><dd>−${som(fee)}</dd></div><div><dt><b>${t('net')}</b></dt><dd><b>${som(sum - fee)}</b></dd></div></dl>
  <h2 class="lead">${t('byHour')}</h2><div class="bars">${hours.map(k => `<div><span>${h[k] ? num(h[k]) : ''}</span><i style="height:${h[k] ? Math.max(4, h[k] / max * 100) : 0}%"></i><small>${k}:00</small></div>`).join('')}</div>
  <h2 class="lead">${t('tripsToday')}</h2><div class="grp">${list.map(o => `<div class="ln"><span class="tx"><b>${esc(pick(o.to.n))}</b><small>${hm(o.t.done)}, ${esc(pick(o.from.n))}</small></span><span class="end"><b>${som(o.price)}</b>${o.rate ? `<small>${star(true)}${o.rate}</small>` : ''}</span></div>`).join('')}</div>` : `<p class="mut">${t('noEarn')}</p>`}`;
}
function docs(s) {
  const me = s.drivers.me, i = me.ins, pic = v.photo || (i.st !== 'none' && !v.again ? store.photo('me') : null), form = v.photo || i.st === 'none' || i.st === 'bad' || v.again;
  const pickers = `<div class="two"><label class="btn ${v.photo ? 'soft' : 'main'}">${ic('camera')}${t('takePhoto')}<input type="file" id="cam" accept="image/*" capture="environment"></label><label class="btn soft">${ic('image')}${t('fromGallery')}<input type="file" id="gal" accept="image/*"></label></div>`;
  return `<div class="hd"><h2>${t('insTitle')}</h2>${v.photo || i.st === 'none' ? '' : `<p><mark class="${i.st}">${t('ins_' + i.st)}</mark>${i.until ? ` <span class="mut">${t('validTo').toLowerCase()} ${dmy(i.until)}</span>` : ''}</p>`}${i.st === 'bad' && !v.photo ? `<p class="mut">${t('insBadMsg')}</p>` : ''}</div>
  ${pic ? `<img class="pol" src="${pic}" alt="${t('insTitle')}">` : `<div class="dropz">${ic('doc')}<p>${t('insSub')}</p></div>`}
  ${form ? pickers + (v.photo ? `<label class="fld"><span>${t('validTo')}</span><input type="date" id="until" min="${dayKey()}" aria-invalid="${!!v.err}"></label>${v.err ? `<p class="err" role="alert">${t(v.err)}</p>` : ''}${btn('send-ins', t('sendCheck'), 'main')}` : '') : btn('retake', t('retake'), 'soft')}
  <h2 class="lead">${t('car')}</h2><div class="who card"><div><p class="cn">${carName(me)}</p>${plate(me.plate)}</div>${carPic(look(me))}</div>`;
}
