// Меню за кнопкой ☰ и его страницы: профиль, настройки, адреса, поддержка, безопасность.
import { t, pick, esc, lang } from './i18n.js';
import * as store from './store.js';
import { city } from './geo.js';
import { ic, line, group, toggle, avatar, btn, toast, rate, carName, carPic } from './ui.js';
import { doneToday } from './sim.js';
import { som } from './i18n.js';

let app; const init = a => { app = a; };
const U = () => store.ui.get();
const tiles = (...x) => `<nav class="tiles">${x.map(([id, icon, name, badge]) => `<button type="button" data-act="open" data-id="${id}"><i>${ic(icon)}${badge ? '<s></s>' : ''}</i><span>${t(name)}</span></button>`).join('')}</nav>`;
const theme = () => t('theme_' + (U().theme || 'light'));
const place = p => p ? esc(pick(p.n)) : t('addAddress');

export default {
  menu: { init,
    view(_, s) {
      const u = U(), me = s.drivers.me, kind = app.install(), inst = kind ? line({ act: 'install', icon: 'phone', title: t('install'), sub: t('installSub') }) : '';
      if (app.mode === 'driver') return `<div class="prof">${avatar(pick(me.n), 'xl')}<h2>${esc(pick(me.n))}</h2><p>${rate(me.rating)}<span>${carName(me)}</span></p></div>${tiles(['money', 'wallet', 'tabMoney'], ['docs', 'doc', 'tabDocs', ['none', 'bad'].includes(me.ins.st)], ['support', 'headset', 'support'], ['settings', 'gear', 'settings'])}
        ${group(line({ act: 'mode', id: 'passenger', icon: 'user', title: t('toPassenger'), sub: t('toPassengerSub') }), line({ act: 'mode', id: 'dispatcher', icon: 'desk', title: t('dispRoom'), sub: t('dispSub') }))}${group(line({ act: 'open', id: 'safety', icon: 'shield', title: t('safety') }), inst, line({ act: 'open', id: 'about', icon: 'info', title: t('about') }))}`;
      if (app.mode === 'dispatcher') return `<div class="prof"><span class="ava xl">${ic('desk')}</span><h2>${t('dispRoom')}</h2><p><span>${t('dispSub')}</span></p></div>${group(line({ act: 'mode', id: 'passenger', icon: 'user', title: t('toPassenger'), sub: t('toPassengerSub') }), line({ act: 'mode', id: 'driver', icon: 'wheel', title: t('driverMode'), sub: t('driverSub') }))}${group(line({ act: 'open', id: 'settings', icon: 'gear', title: t('settings') }), line({ act: 'open', id: 'about', icon: 'info', title: t('about') }))}`;
      const n = doneToday(s, 'me').length;
      return `<button type="button" class="prof" data-act="open" data-id="profile">${avatar(u.name, 'xl')}<h2>${u.name ? esc(u.name) : t('yourName')}<em>${ic('go')}</em></h2><p><span>${t(u.name ? 'profileSub' : 'addName')}</span></p></button>
        ${tiles(['trips', 'clock', 'tabOrders'], ['support', 'headset', 'support'], ['places', 'pin', 'places'], ['settings', 'gear', 'settings'])}
        ${group(line({ act: 'open', id: 'safety', icon: 'shield', title: t('safety'), sub: t('safetySub') }), inst)}
        <button type="button" class="promo" data-act="mode" data-id="driver"><span><b>${t('driverMode')}</b><small>${s.me.online ? t('online') : t('driverSub')}</small></span><img src="cars/hero.webp" alt="" width="900" height="401"></button>
        ${group(line({ act: 'mode', id: 'dispatcher', icon: 'desk', title: t('dispRoom'), sub: t('dispSub') }))}
        ${group(line({ act: 'open', id: 'about', icon: 'info', title: t('about') }))}`;
    } },
  profile: { title: 'profile', view: () => `<div class="prof">${avatar(U().name, 'xl')}</div><label class="fld"><span>${t('nameLbl')}</span><input id="pname" maxlength="30" autocomplete="given-name" enterkeyhint="done" value="${esc(U().name || '')}" placeholder="${t('yourName')}"></label><p class="fine">${t('nameHint')}</p>${btn('save', t('save'), 'main')}`,
    act(a) { if (a === 'save') { store.ui.set({ name: document.getElementById('pname').value.trim() }); toast(t('saved')); app.back(); } }, key(e) { if (e.key === 'Enter') this.act('save'); } },
  settings: { title: 'settings', view() {
      const u = U(), pf = u.prefs || {}; return group(line({ act: 'open', id: 'theme', title: t('theme'), sub: theme() }), line({ act: 'open', id: 'lang', title: t('language'), sub: lang() ? 'Кыргызча' : 'Русский' }))
        + group(toggle('nocall', pf.nocall, t('nocall'), t('nocallSub')), 'vibrate' in navigator ? toggle('vib', u.vib !== false, t('vib'), t('vibSub')) : '')
        + group(line({ act: 'open', id: 'places', title: t('places') }), line({ act: 'wipe', title: t('wipe'), sub: t('wipeSub') }))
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
  support: { title: 'support', view: () => `<h2 class="lead">${t('faq')}</h2><div class="grp faq">${[1, 2, 3, 4, 5, 6].map(i => `<details><summary>${t('q' + i)}<em>${ic('down')}</em></summary><p>${t('a' + i)}</p></details>`).join('')}</div>${app.mode === 'driver' ? '' : group(line({ act: 'open', id: 'trips', icon: 'clock', title: t('tripTrouble'), sub: t('tripTroubleSub') }))}` },
  safety: { title: 'safety', view: (_, s) => `${app.shareText?.(s) && app.mode === 'passenger' ? group(line({ act: 'share', icon: 'share', title: t('shareTrip'), sub: t('shareSub') })) : ''}<h2 class="lead">${t('emergency')}</h2><div class="grp">${[['112', 'sos', 'e112'], ['102', 'siren', 'e102'], ['103', 'amb', 'e103'], ['101', 'fire', 'e101']].map(([n, i, k]) => `<a class="ln" href="tel:${n}"><i>${ic(i)}</i><span class="tx"><b>${t(k)}</b></span><span class="end num">${n}</span></a>`).join('')}</div><h2 class="lead">${t('tips')}</h2><ul class="tipl">${[1, 2, 3].map(i => `<li>${ic('check')}<span>${t('tip' + i)}</span></li>`).join('')}</ul>`, act(a) { if (a === 'share') app.share(app.shareText(store.get())); } },
  about: { title: 'about', view: () => `<div class="logo"><img src="icons/icon.svg" alt="" width="88" height="88"><h2>BARAM</h2><p>${t('testVer')}</p></div><div class="txt"><p>${t('about1')}</p><p>${t('about2')}</p><p>${t('about3')}</p></div>${group(`<a class="ln" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener"><span class="tx"><b>${t('mapData')}</b><small>© OpenStreetMap, ODbL, ${city.date.split('-').reverse().join('.')}</small></span><em>${ic('go')}</em></a>`, `<div class="ln"><span class="tx"><b>${t('fontIcons')}</b><small>Golos Text (OFL), Phosphor Icons (MIT)</small></span></div>`)}` },
  install: { modal: true, view: () => `<h2>${t('install')}</h2><ol class="steps">${[1, 2, 3].map(i => `<li>${t('ios' + i)}</li>`).join('')}</ol>${btn('back', t('gotIt'), 'main')}` },
  ask: { modal: true, view: o => `<h2>${o.title}</h2>${o.text ? `<p class="mut">${o.text}</p>` : ''}<div class="col">${btn('yes', o.yes, o.kind || 'main')}${btn('back', o.no || t('no'), 'soft')}</div>`, act(a, el, o) { if (a === 'yes') { o.ok = true; app.back(); } }, closed: o => setTimeout(() => o.done(!!o.ok), 0) },
};
const choice = (list, on) => `<div class="grp" role="radiogroup">${list.map(([k, n]) => `<button type="button" class="ln" role="radio" aria-checked="${k === on}" data-act="pick" data-id="${k}"><span class="tx"><b>${n}</b></span><em class="rad">${ic('check')}</em></button>`).join('')}</div>`;
