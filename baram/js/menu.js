// Меню за кнопкой ☰ и его страницы: город, настройки, адреса, поддержка, безопасность.
import { t, pick, esc, lang, som, tripsWord } from './i18n.js';
import * as store from './store.js';
import { city } from './geo.js';
import { REGIONS } from './regions.js';
import { ic, line, group, toggle, btn, toast, rate, carName } from './ui.js';
import { doneToday, isActive, dayKey } from './sim.js';
import { user, phone, face, edge } from './account.js';

let app; const init = a => { app = a; };
const U = () => store.ui.get(), H = () => store.ui.here();
// Строка меню: иконка, раздел и то, что в нём сейчас.
const row = (act, id, icon, title, val = '', hot) => `<button type="button" class="mi" data-act="${act}" data-id="${id}">${ic(icon)}<b>${title}</b>${val === '' ? '' : `<small${hot ? ' class="hot"' : ''}>${val}</small>`}</button>`;
const part = (...rows) => `<div class="mg">${rows.filter(Boolean).join('')}</div>`;
// Верх меню одинаковый во всех приложениях: фото, имя и вход.
const top = sub => { const u = user(), name = u && (u.name || (u.phone && phone(u.phone)) || t('profile')); return `<div class="brand me"><button type="button" ${u ? 'data-act="open" data-id="profile"' : 'data-act="login"'}>${face('l')}<span><b>${u ? esc(name) : t('signIn')}${ic('go')}</b><small>${u ? sub || (!u.name ? t('nameAdd') : u.phone ? phone(u.phone) : t('profile')) : t('signSub')}</small></span></button>${edge()}</div>`; };
const appIcon = id => `icons/${id === 'passenger' ? 'icon' : id}.svg`, APP = { passenger: ['toPassenger', 'toPassengerSub'], driver: ['driver', 'driverSub'], dispatcher: ['dispatcher', 'dispSub'] };
const theme = () => t('theme_' + (U().theme || 'light'));
const place = p => p ? esc(pick(p.n)) : t('addAddress');
const tongue = () => lang() ? 'Кыргызча' : 'Русский';

export default {
  menu: { bare: true, init,
    view(_, s) {
      const me = s.drivers.me, f = H().addr || {}, mine = s.orders.filter(o => o.src === 'me');
      const town = row('open', 'city', 'town', t(app.mode === 'driver' ? 'cityJob' : 'cityW'), esc(pick(city.hub.n))), help = part(row('open', 'safety', 'shield', t('safety')), row('open', 'support', 'chat', t('support'))), last = part(row('open', 'settings', 'gear', t('settings'), tongue()), row('open', 'about', 'info', t('about')));
      const wrap = (sub, rows, end) => `<div class="menu">${top(sub)}<nav>${rows}</nav>${end}</div>`;
      if (app.mode === 'driver') return wrap(`${rate(me.rating)} · ${carName(me)}`, part(row('open', 'money', 'wallet', t('tabMoney'), som(doneToday(s, 'me').reduce((a, o) => a + o.price * 0.9, 0))), row('open', 'docs', 'doc', t('tabDocs'), ['none', 'bad'].includes(me.ins.st) ? t('needPhoto') : '', true), town) + help + last, '');
      if (app.mode === 'dispatcher') {
        const D = Object.values(s.drivers), wait = D.filter(d => d.ins.st === 'pending').length, day = s.orders.filter(o => o.st === 'done' && dayKey(o.t.done) === dayKey());
        return wrap(t('dispRoom'), part(row('tab', 'orders', 'route', t('orders'), s.orders.filter(isActive).length), row('tab', 'drivers', 'users', t('drivers'), D.length), row('tab', 'ins', 'doc', t('insTab'), wait, wait), town) + last, `<div class="mday"><small>${t('today')}, ${tripsWord(day.length)}</small><b>${som(day.reduce((a, o) => a + o.price, 0))}</b></div>`);
      }
      const saved = [f.home && t('homeA'), f.work && t('workA'), f.more?.length && '+' + f.more.length].filter(Boolean).join(', ');
      return wrap('', part(row('open', 'trips', 'clock', t('trips'), mine.some(isActive) ? t('nowOn') : mine.filter(o => o.st === 'done').length || '', mine.some(isActive)), row('open', 'places', 'pin', t('places'), saved), town) + help + last, `<button type="button" class="mad" data-act="open" data-id="drive"><span><b>${t('beDriver')}</b><small>${t('beDriverSub')}</small></span><img src="cars/hero.webp" alt="" width="900" height="401"></button>`);
    }, act(a, el) { if (a === 'tab') app.showTab(el.dataset.id); } },
  // Все города сразу: одно нажатие, и карта открывается там.
  city: { title: () => t({ passenger: 'cityT', driver: 'cityDrv', dispatcher: 'cityDisp' }[app.mode]), view: () => `${app.canLocate ? group(line({ act: 'geo', icon: 'here', title: t('geoAuto'), go: false })) : ''}${REGIONS.map(r => `<section class="rg"><h2>${pick(r.area)}</h2><div>${r.towns.map((w, i) => `<button type="button" aria-pressed="${r.id === city.id && city.hubs[i] === city.hub}" data-act="town" data-id="${r.id}" data-arg="${i}"><b>${pick(w)}</b>${!i && r.alias ? `<small>${pick(r.alias)}</small>` : ''}</button>`).join('')}</div></section>`).join('')}<p class="fine">${t('cityHint')}</p>`,
    act(a, el) { if (a === 'town') app.goCity(el.dataset.id, +el.dataset.arg); else if (a === 'geo') app.find(); } },
  // Реклама для пассажира: три шага до первой смены и переход в приложение водителя.
  drive: { title: 'beDriver', view: () => `<p class="adsub">${t('beDriverSub')}</p><img class="adcar" src="cars/hero.webp" alt="" width="900" height="401"><ol class="adst">${[['step1', 'driverSub'], ['step2', 'insNeed'], ['step3', 'step3s']].map(([h, p]) => `<li><b>${t(h)}</b><small>${t(p)}</small></li>`).join('')}</ol>${btn('app', t('openDriver'), 'main', 'data-id="driver"')}` },
  settings: { title: 'settings', view() {
      const u = U(), pf = u.prefs || {}, rider = app.mode === 'passenger', vib = 'vibrate' in navigator && app.mode !== 'dispatcher' ? toggle('vib', u.vib !== false, t('vib'), t('vibSub')) : ''; return group(line({ act: 'open', id: 'theme', title: t('theme'), sub: theme() }), line({ act: 'open', id: 'lang', title: t('language'), sub: tongue() }))
        + (rider || vib ? group(rider ? toggle('nocall', pf.nocall, t('nocall'), t('nocallSub')) : '', vib) : '')
        + (rider ? group(line({ act: 'wipe', title: t('wipe'), sub: t('wipeSub') })) : '')
        + group(line({ act: 'reset', title: t('reset'), sub: t('resetSub') })); },
    async act(a, el) {
      const u = U(); if (a === 'toggle') { if (el.dataset.id === 'vib') { store.ui.set({ vib: u.vib === false }); app.buzz(40); } else store.ui.set({ prefs: { ...u.prefs, nocall: !u.prefs?.nocall } }); app.refresh(); }
      else if (a === 'wipe') { if (await app.ask({ title: t('wipeAsk'), text: t('wipeText'), yes: t('delete') })) { store.commit(s => { s.orders = s.orders.filter(o => o.src !== 'me' || !o.closed); }); store.ui.setHere({ recent: [] }); toast(t('wiped')); } }
      else if (a === 'reset') { if (await app.ask({ title: t('resetAsk'), text: t('resetText'), yes: t('resetYes') })) app.reset(); }
    } },
  theme: { modal: true, view: () => `<h2>${t('theme')}</h2>${choice([['light', t('theme_light')], ['dark', t('theme_dark')], ['auto', t('theme_auto')]], U().theme || 'light')}`, act(a, el) { store.ui.set({ theme: el.dataset.id }); app.theme(); app.refresh(); app.back(); } },
  lang: { modal: true, view: () => `<h2>${t('language')}</h2>${choice([['0', 'Русский'], ['1', 'Кыргызча']], String(lang()))}`, act(a, el) { app.lang(+el.dataset.id); app.back(); } },
  places: { title: 'places', view() {
      const f = H().addr || {}, row = (k, icon, name) => `<div class="lnx">${line({ act: 'set', id: k, icon, title: name, sub: place(f[k]), go: !f[k] })}${f[k] ? `<button type="button" class="ib" data-act="del" data-id="${k}" aria-label="${t('delete')}: ${name}">${ic('trash')}</button>` : ''}</div>`;
      return group(row('home', 'house', t('homeA')), row('work', 'work', t('workA'))) + ((f.more || []).length ? group(...f.more.map((p, i) => `<div class="lnx">${line({ act: 'ride', id: i, icon: 'heart', title: esc(pick(p.n)), go: false })}<button type="button" class="ib" data-act="del" data-id="${i}" aria-label="${t('delete')}: ${esc(pick(p.n))}">${ic('trash')}</button></div>`)) : '') + btn('set', ic('plus') + t('addAddress'), 'soft', 'data-id="more"') + `<p class="fine">${t('placesHint')}</p>`; },
    act(a, el) { const k = el.dataset.id, f = { ...(H().addr || {}) }; if (a === 'set') app.pickPlace(k); else if (a === 'ride') app.rideTo(f.more[+k]); else if (a === 'del') { if (/\d/.test(k)) f.more = f.more.filter((_, i) => i !== +k); else delete f[k]; store.ui.setHere({ addr: f }); app.refresh(); } } },
  support: { title: 'support', view: () => `<h2 class="lead">${t('faq')}</h2><div class="grp faq">${(app.mode === 'driver' ? ['dq1', 'dq2', 'dq3', 'dq4', 'dq5'] : ['q1', 'q2', 'q3', 'q4', 'q5', 'q6']).map(q => `<details><summary>${t(q)}<em>${ic('down')}</em></summary><p>${t(q.replace('q', 'a'))}</p></details>`).join('')}</div>${app.mode === 'driver' ? '' : group(line({ act: 'open', id: 'trips', icon: 'clock', title: t('tripTrouble'), sub: t('tripTroubleSub') }))}` },
  safety: { title: 'safety', view: (_, s) => `${app.shareText?.(s) && app.mode === 'passenger' ? group(line({ act: 'share', icon: 'share', title: t('shareTrip'), sub: t('shareSub') })) : ''}<h2 class="lead">${t('emergency')}</h2><div class="grp">${[['112', 'sos', 'e112'], ['102', 'siren', 'e102'], ['103', 'amb', 'e103'], ['101', 'fire', 'e101']].map(([n, i, k]) => `<a class="ln" href="tel:${n}"><i>${ic(i)}</i><span class="tx"><b>${t(k)}</b></span><span class="end num">${n}</span></a>`).join('')}</div><h2 class="lead">${t('tips')}</h2><ul class="tipl">${[1, 2, 3].map(i => `<li>${ic('check')}<span>${t((app.mode === 'driver' ? 'dtip' : 'tip') + i)}</span></li>`).join('')}</ul>`, act(a) { if (a === 'share') app.share(app.shareText(store.get())); } },
  about: { title: 'about', view: () => `<div class="logo"><img src="${appIcon(app.mode)}" alt="" width="88" height="88"><h2>BARAM${app.mode === 'passenger' ? '' : ' ' + t(app.mode)}</h2><p>${t('testVer')}</p></div><div class="txt"><p>${t('about1')}</p><p>${t('about2')}</p><p>${t('about3')}</p></div><h2 class="lead">${t('apps')}</h2><p class="fine">${t('appsSub')}</p>${group(...Object.keys(APP).filter(k => k !== app.mode).map(k => `<button type="button" class="ln" data-act="app" data-id="${k}"><img class="ai" src="${appIcon(k)}" alt="" width="44" height="44"><span class="tx"><b>${t(APP[k][0])}</b><small>${t(APP[k][1])}</small></span><em>${ic('go')}</em></button>`))}${group(`<a class="ln" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener"><span class="tx"><b>${t('mapData')}</b><small>© OpenStreetMap, ODbL, ${city.date.split('-').reverse().join('.')}</small></span><em>${ic('go')}</em></a>`, `<div class="ln"><span class="tx"><b>${t('fontIcons')}</b><small>Golos Text (OFL), Phosphor Icons (MIT)</small></span></div>`)}` },
  ask: { modal: true, view: o => `<h2>${o.title}</h2>${o.text ? `<p class="mut">${o.text}</p>` : ''}<div class="col">${btn('yes', o.yes, o.kind || 'main')}${o.alt ? btn('alt', o.alt, 'soft') : btn('back', o.no || t('no'), 'soft')}</div>`, act(a, el, o) { if (a === 'yes' || a === 'alt') { o.ok = a === 'yes' || a; app.back(); } }, closed: o => setTimeout(() => o.done(o.ok || false), 0) },
};
const choice = (list, on) => `<div class="grp" role="radiogroup">${list.map(([k, n]) => `<button type="button" class="ln" role="radio" aria-checked="${k === on}" data-act="pick" data-id="${k}"><span class="tx"><b>${n}</b></span><em class="rad">${ic('check')}</em></button>`).join('')}</div>`;
