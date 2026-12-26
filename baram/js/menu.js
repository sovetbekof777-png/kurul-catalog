// Меню за кнопкой ☰ и его страницы: профиль, настройки, адреса, поддержка, безопасность.
import { t, pick, esc, lang, som, tripsWord } from './i18n.js';
import * as store from './store.js';
import { city } from './geo.js';
import { ic, line, group, toggle, avatar, btn, toast, rate, carName, carPic } from './ui.js';
import { doneToday, isActive, dayKey } from './sim.js';

let app; const init = a => { app = a; };
const U = () => store.ui.get();
// Меню это маршрут: поле с буквой «b» из логотипа стекает дорогой вниз, разделы стоят на ней остановками.
const mark = name => `<svg class="mb" viewBox="309 -265 406 1100" aria-hidden="true"><path class="s" d="M357 -400V787H511.500A155 155 0 1 0 357 632"/><path class="p" d="M433 711.500V632.500A79 79 0 1 1 512 711.500Z"/>${name ? `<text x="512" y="634" text-anchor="middle" dominant-baseline="central">${esc(name.trim()[0].toUpperCase())}</text>` : '<circle cx="512" cy="632" r="27"/>'}</svg>`;
const size = x => `style="--fs:${Math.max(19, Math.min(34, Math.floor(268 / Math.max(...x.split(/\s/).map(w => w.length)))))}"`;
const head = (name, title, sub, act = '') => `<${act ? `button type="button" ${act}` : 'div'} class="mh">${mark(name)}<span class="mt"><b ${size(title)}>${esc(title)}</b><small>${sub}</small></span></${act ? 'button' : 'div'}>`;
const stop = (act, id, title, val = '', cls = '') => `<button type="button" class="st ${cls}" data-act="${act}" data-id="${id}"><b>${title}</b>${val ? `<small>${val}</small>` : ''}</button>`;
// Конец дороги: реклама соседнего приложения.
const goto = (act, id, title, sub, car) => `<button type="button" class="st big" data-act="${act}" data-id="${id}"><span><b>${title}</b><small>${sub}</small></span><img src="cars/${car}.webp" alt="" width="900" height="401"></button>`;
const appIcon = id => `icons/${id === 'passenger' ? 'icon' : id}.svg`, APP = { passenger: ['toPassenger', 'toPassengerSub'], driver: ['driver', 'driverSub'], dispatcher: ['dispatcher', 'dispSub'] };
const theme = () => t('theme_' + (U().theme || 'light'));
const place = p => p ? esc(pick(p.n)) : t('addAddress');

export default {
  menu: { init,
    view(_, s) {
      const u = U(), me = s.drivers.me, f = u.addr || {}, mine = s.orders.filter(o => o.src === 'me'), inst = app.install() ? stop('install', '', t('install')) : '', pages = [stop('open', 'safety', t('safety'), '112'), stop('open', 'support', t('support')), stop('open', 'settings', t('settings'), lang() ? 'Кыргызча' : 'Русский'), inst, stop('open', 'about', t('about'))].join('');
      const wrap = (top, rows, modes) => `<div class="menu ${app.mode}">${top}<nav class="ms">${rows}</nav><div class="mz">${modes}</div></div>`;
      if (app.mode === 'driver') return wrap(head(pick(me.n), pick(me.n), `${rate(me.rating)}<br>${carName(me)}`), stop('open', 'money', t('tabMoney'), som(doneToday(s, 'me').reduce((a, o) => a + o.price * 0.9, 0))) + stop('open', 'docs', t('tabDocs'), ['none', 'bad'].includes(me.ins.st) ? t('needPhoto') : '', 'hot') + pages, goto('app', 'passenger', t('toPassenger'), t('toPassengerSub'), 'sedan-white'));
      if (app.mode === 'dispatcher') {
        const D = Object.values(s.drivers), wait = D.filter(d => d.ins.st === 'pending').length, day = s.orders.filter(o => o.st === 'done' && dayKey(o.t.done) === dayKey());
        return wrap(head('', t('dispRoom'), t('dispSub')), stop('tab', 'orders', t('orders'), s.orders.filter(isActive).length || '') + stop('tab', 'drivers', t('drivers'), D.length) + stop('tab', 'ins', t('insTab'), wait || '', wait ? 'hot' : '') + stop('open', 'settings', t('settings'), lang() ? 'Кыргызча' : 'Русский') + inst + stop('open', 'about', t('about')), `<div class="st big day"><span><b>${som(day.reduce((a, o) => a + o.price, 0))}</b><small>${t('today')}, ${tripsWord(day.length)}</small></span></div>`);
      }
      const done = mine.filter(o => o.st === 'done').length, saved = [f.home && t('homeA'), f.work && t('workA'), f.more?.length && '+' + f.more.length].filter(Boolean).join(', ');
      return wrap(head(u.name, u.name || t('askName'), t(u.name ? 'editName' : 'writeName'), 'data-act="open" data-id="profile"'), stop('open', 'trips', t('trips'), mine.some(o => isActive(o)) ? t('nowOn') : done || '') + stop('open', 'places', t('places'), saved) + pages, goto('open', 'drive', t('beDriver'), t('beDriverSub'), 'hero'));
    }, act(a, el) { if (a === 'tab') app.showTab(el.dataset.id); } },
  // Реклама для пассажира: три остановки до первой смены и переход в приложение водителя.
  drive: { title: 'beDriver', view: () => `<p class="adsub">${t('beDriverSub')}</p><img class="adcar" src="cars/hero.webp" alt="" width="900" height="401"><div class="menu ad"><div class="mz">${[['step1', 'driverSub'], ['step2', 'insNeed'], ['step3', 'step3s']].map(([h, p]) => `<div class="st"><span><b>${t(h)}</b><small>${t(p)}</small></span></div>`).join('')}</div></div>${btn('app', t('openDriver'), 'main', 'data-id="driver"')}` },
  profile: { title: 'profile', view: () => `<div class="prof">${avatar(U().name, 'xl')}</div><label class="fld"><span>${t('nameLbl')}</span><input id="pname" maxlength="30" autocomplete="given-name" enterkeyhint="done" value="${esc(U().name || '')}" placeholder="${t('yourName')}"></label><p class="fine">${t('nameHint')}</p>${btn('save', t('save'), 'main')}`,
    act(a) { if (a === 'save') { store.ui.set({ name: document.getElementById('pname').value.trim() }); toast(t('saved')); app.back(); } }, key(e) { if (e.key === 'Enter') this.act('save'); } },
  settings: { title: 'settings', view() {
      const u = U(), pf = u.prefs || {}, rider = app.mode === 'passenger', vib = 'vibrate' in navigator && app.mode !== 'dispatcher' ? toggle('vib', u.vib !== false, t('vib'), t('vibSub')) : ''; return group(line({ act: 'open', id: 'theme', title: t('theme'), sub: theme() }), line({ act: 'open', id: 'lang', title: t('language'), sub: lang() ? 'Кыргызча' : 'Русский' }))
        + (rider || vib ? group(rider ? toggle('nocall', pf.nocall, t('nocall'), t('nocallSub')) : '', vib) : '')
        + (rider ? group(line({ act: 'open', id: 'places', title: t('places') }), line({ act: 'wipe', title: t('wipe'), sub: t('wipeSub') })) : '')
        + group(line({ act: 'reset', title: t('reset'), sub: t('resetSub') })); },
    async act(a, el) {
      const u = U(); if (a === 'toggle') { if (el.dataset.id === 'vib') { store.ui.set({ vib: u.vib === false }); app.buzz(40); } else store.ui.set({ prefs: { ...u.prefs, nocall: !u.prefs?.nocall } }); app.refresh(); }
      else if (a === 'wipe') { if (await app.ask({ title: t('wipeAsk'), text: t('wipeText'), yes: t('delete') })) { store.commit(s => { s.orders = s.orders.filter(o => o.src !== 'me' || !o.closed); }); store.ui.set({ recent: [] }); toast(t('wiped')); } }
      else if (a === 'reset') { if (await app.ask({ title: t('resetAsk'), text: t('resetText'), yes: t('resetYes') })) app.reset(); }
    } },
  theme: { modal: true, view: () => `<h2>${t('theme')}</h2>${choice([['light', t('theme_light')], ['dark', t('theme_dark')], ['auto', t('theme_auto')]], U().theme || 'light')}`, act(a, el) { store.ui.set({ theme: el.dataset.id }); app.theme(); app.refresh(); app.back(); } },
  lang: { modal: true, view: () => `<h2>${t('language')}</h2>${choice([['0', 'Русский'], ['1', 'Кыргызча']], String(lang()))}`, act(a, el) { app.lang(+el.dataset.id); app.back(); } },
  places: { title: 'places', view() {
      const f = U().addr || {}, row = (k, icon, name) => `<div class="lnx">${line({ act: 'set', id: k, icon, title: name, sub: place(f[k]), go: !f[k] })}${f[k] ? `<button type="button" class="ib" data-act="del" data-id="${k}" aria-label="${t('delete')}: ${name}">${ic('trash')}</button>` : ''}</div>`;
      return group(row('home', 'house', t('homeA')), row('work', 'work', t('workA'))) + ((f.more || []).length ? group(...f.more.map((p, i) => `<div class="lnx">${line({ act: 'ride', id: i, icon: 'heart', title: esc(pick(p.n)), go: false })}<button type="button" class="ib" data-act="del" data-id="${i}" aria-label="${t('delete')}: ${esc(pick(p.n))}">${ic('trash')}</button></div>`)) : '') + btn('set', ic('plus') + t('addAddress'), 'soft', 'data-id="more"') + `<p class="fine">${t('placesHint')}</p>`; },
    act(a, el) { const k = el.dataset.id, f = { ...(U().addr || {}) }; if (a === 'set') app.pickPlace(k); else if (a === 'ride') app.rideTo(f.more[+k]); else if (a === 'del') { if (/\d/.test(k)) f.more = f.more.filter((_, i) => i !== +k); else delete f[k]; store.ui.set({ addr: f }); app.refresh(); } } },
  support: { title: 'support', view: () => `<h2 class="lead">${t('faq')}</h2><div class="grp faq">${(app.mode === 'driver' ? ['dq1', 'dq2', 'dq3', 'dq4', 'dq5'] : ['q1', 'q2', 'q3', 'q4', 'q5', 'q6']).map(q => `<details><summary>${t(q)}<em>${ic('down')}</em></summary><p>${t(q.replace('q', 'a'))}</p></details>`).join('')}</div>${app.mode === 'driver' ? '' : group(line({ act: 'open', id: 'trips', icon: 'clock', title: t('tripTrouble'), sub: t('tripTroubleSub') }))}` },
  safety: { title: 'safety', view: (_, s) => `${app.shareText?.(s) && app.mode === 'passenger' ? group(line({ act: 'share', icon: 'share', title: t('shareTrip'), sub: t('shareSub') })) : ''}<h2 class="lead">${t('emergency')}</h2><div class="grp">${[['112', 'sos', 'e112'], ['102', 'siren', 'e102'], ['103', 'amb', 'e103'], ['101', 'fire', 'e101']].map(([n, i, k]) => `<a class="ln" href="tel:${n}"><i>${ic(i)}</i><span class="tx"><b>${t(k)}</b></span><span class="end num">${n}</span></a>`).join('')}</div><h2 class="lead">${t('tips')}</h2><ul class="tipl">${[1, 2, 3].map(i => `<li>${ic('check')}<span>${t((app.mode === 'driver' ? 'dtip' : 'tip') + i)}</span></li>`).join('')}</ul>`, act(a) { if (a === 'share') app.share(app.shareText(store.get())); } },
  about: { title: 'about', view: () => `<div class="logo"><img src="${appIcon(app.mode)}" alt="" width="88" height="88"><h2>BARAM${app.mode === 'passenger' ? '' : ' ' + t(app.mode)}</h2><p>${t('testVer')}</p></div><div class="txt"><p>${t('about1')}</p><p>${t('about2')}</p><p>${t('about3')}</p></div><h2 class="lead">${t('apps')}</h2><p class="fine">${t('appsSub')}</p>${group(...Object.keys(APP).filter(k => k !== app.mode).map(k => `<button type="button" class="ln" data-act="app" data-id="${k}"><img class="ai" src="${appIcon(k)}" alt="" width="44" height="44"><span class="tx"><b>${t(APP[k][0])}</b><small>${t(APP[k][1])}</small></span><em>${ic('go')}</em></button>`))}${group(`<a class="ln" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener"><span class="tx"><b>${t('mapData')}</b><small>© OpenStreetMap, ODbL, ${city.date.split('-').reverse().join('.')}</small></span><em>${ic('go')}</em></a>`, `<div class="ln"><span class="tx"><b>${t('fontIcons')}</b><small>Golos Text (OFL), Phosphor Icons (MIT)</small></span></div>`)}` },
  install: { modal: true, view: () => `<h2>${t('install')}</h2><ol class="steps">${[1, 2, 3].map(i => `<li>${t('ios' + i)}</li>`).join('')}</ol>${btn('back', t('gotIt'), 'main')}` },
  ask: { modal: true, view: o => `<h2>${o.title}</h2>${o.text ? `<p class="mut">${o.text}</p>` : ''}<div class="col">${btn('yes', o.yes, o.kind || 'main')}${btn('back', o.no || t('no'), 'soft')}</div>`, act(a, el, o) { if (a === 'yes') { o.ok = true; app.back(); } }, closed: o => setTimeout(() => o.done(!!o.ok), 0) },
};
const choice = (list, on) => `<div class="grp" role="radiogroup">${list.map(([k, n]) => `<button type="button" class="ln" role="radio" aria-checked="${k === on}" data-act="pick" data-id="${k}"><span class="tx"><b>${n}</b></span><em class="rad">${ic('check')}</em></button>`).join('')}</div>`;
