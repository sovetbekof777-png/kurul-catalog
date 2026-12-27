// Вход и профиль: телефон с кодом, Apple, Google, имя и фото. Один вход на все приложения BARAM.
// Сервера и СМС пока нет: код показываем на экране и честно об этом говорим.
import { t, esc, pick } from './i18n.js';
import * as store from './store.js';
import { ic, btn, toast } from './ui.js';

let app; const $ = id => document.getElementById(id), U = () => store.ui.get();
export const user = () => U().user || null;
const digits = s => { let d = String(s).replace(/\D/g, ''); if (d.length > 9 && d.startsWith('996')) d = d.slice(3); return d.replace(/^0+/, '').slice(0, 9); };
const pretty = d => [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(' ');
export const phone = p => '+996\u00a0' + pretty(p).replaceAll(' ', '\u00a0');

// Круглое фото. Пока его нет, стоит серый силуэт.
export const face = (cls = '') => { const p = user() && store.photo('user'); return p ? `<img class="face ${cls}" src="${p}" alt="">` : `<svg class="face ${cls}" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32"/><path d="M32 13.500a11.500 11.500 0 1 1 0 23a11.500 11.500 0 0 1 0-23ZM10.500 55.500C12.500 46 21 41.500 32 41.500S51.500 46 53.500 55.500A32 32 0 0 1 10.500 55.500Z"/></svg>`; };
// Кайма с узором «кочкор мүйүз», бараний рог. Ею отделан верх меню и экрана входа.
export const edge = () => '<i class="edge" aria-hidden="true"></i>';
const head = (title, sub) => `<div class="brand"><img src="icons/logo-yellow.svg" alt="BARAM" width="323" height="93"><h1>${title}</h1><p>${sub}</p>${edge()}</div>`;
const photoBtn = () => `<label class="snap">${face('xl')}<em>${ic('camera')}</em><span>${t(user() && store.photo('user') ? 'photoChange' : 'photoAdd')}</span><input type="file" id="uphoto" accept="image/*"></label>`;
const nameFld = () => `<label class="fld"><span>${t('nameLbl')}</span><input id="uname" maxlength="30" autocomplete="given-name" autocapitalize="words" enterkeyhint="done" value="${esc(user()?.name || U().name || '')}" placeholder="${t('yourName')}"></label>`;

// Фото обрезаем до квадрата и уменьшаем, чтобы оно не занимало память телефона.
const square = f => new Promise((ok, no) => { const u = URL.createObjectURL(f), i = new Image(); i.onload = () => { const n = Math.min(i.naturalWidth, i.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 360; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 360, 360); g.drawImage(i, (i.naturalWidth - n) / 2, (i.naturalHeight - n) / 2, n, n, 0, 0, 360, 360); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.85)); }; i.onerror = () => { URL.revokeObjectURL(u); no(); }; i.src = u; });
async function file(inp) { const f = inp.files?.[0]; if (!f) return; try { if (!store.savePhoto('user', await square(f))) toast(t('photoNoRoom')); } catch { toast(t('photoFail')); } app.synced(); app.refresh(); }

const d = { phone: '', code: '', err: '', then: null, base: 0, live: false };
function enter(u) { const old = user(); d.live = true; store.ui.set({ user: { name: U().name || '', ...old, ...u } }); app.synced(); old?.name ? finish() : app.open('who'); }
function finish() { if (!d.live) return; d.live = false; const f = d.then; d.then = null; app.closeTo(d.base); app.refresh(); toast(user()?.name ? t('hello').replace('{n}', user().name) : t('loggedIn')); f && setTimeout(f, 420); }
function save() { const n = $('uname')?.value.trim().slice(0, 30) ?? ''; store.ui.set({ user: { ...user(), name: n }, name: n }); app.synced(); }

export default {
  login: { bare: true, init(a) { app = a; a.login = then => { d.then = then || null; d.base = a.depth(); d.err = ''; a.open('login'); }; },
    view: () => `${head(t('loginT'), t(app.mode === 'driver' ? 'loginDrv' : app.mode === 'dispatcher' ? 'loginDisp' : 'loginSub'))}<div class="lbody">
      <label class="tel${d.err === 'phone' ? ' bad' : ''}"><span>${t('phoneLbl')}</span><div><b>+996</b><input id="tel" type="tel" inputmode="numeric" autocomplete="tel-national" enterkeyhint="done" maxlength="28" value="${pretty(d.phone)}" placeholder="700 000 000" aria-label="${t('phoneLbl')}"></div></label>${d.err === 'phone' ? `<p class="err" role="alert">${t('phoneErr')}</p>` : ''}
      ${btn('code', t('getCode'), 'main')}<p class="or"><span>${t('orVia')}</span></p><div class="two sso">${['apple', 'google'].map(k => btn('sso', ic(k) + (k === 'apple' ? 'Apple' : 'Google'), 'line', `data-id="${k}" aria-label="${t('via_' + k)}"`)).join('')}</div>
      <p class="legal">${t('agree').replace('{a}', `<button type="button" data-act="open" data-id="terms">${t('termsIn')}</button>`).replace('{b}', `<button type="button" data-act="open" data-id="privacy">${t('privacyIn')}</button>`)}</p></div>`,
    input(id, v) { if (id !== 'tel') return; const i = $('tel'), end = i.selectionStart === v.length; d.phone = digits(v); const p = pretty(d.phone); if (i.value !== p) { i.value = p; if (end) i.setSelectionRange(p.length, p.length); } if (d.err) { d.err = ''; app.refresh(); } },
    act(a, el) { if (a === 'code') { if (!/^[2-9]\d{8}$/.test(d.phone)) { d.err = 'phone'; app.refresh(); return $('tel').focus(); } d.code = String(1000 + Math.floor(Math.random() * 9000)); d.err = ''; app.open('code'); setTimeout(() => $('otp')?.focus({ preventScroll: true }), 420); } else if (a === 'sso') app.open('sso', el.dataset.id); },
    key(e) { if (e.key === 'Enter' && e.target.id === 'tel') { e.preventDefault(); this.act('code'); } } },
  code: { title: 'codeT', view: () => { const v = ($('otp')?.value || '').replace(/\D/g, ''); return `<p class="mut">${t('codeFor')} ${phone(d.phone)}</p><div class="testn">${ic('info')}<p>${t('codeTest')} <b>${d.code}</b></p></div>
      <label class="otp${d.err === 'code' ? ' bad' : ''}">${[0, 1, 2, 3].map(i => `<i class="${i === Math.min(3, v.length) ? 'on' : ''}">${v[i] || ''}</i>`).join('')}<input id="otp" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="4" aria-label="${t('codeT')}"></label>${d.err === 'code' ? `<p class="err" role="alert">${t('codeErr')}</p>` : ''}
      ${btn('check', t('goOn'), 'main', v.length < 4 ? 'disabled' : '')}${btn('back', t('otherNo'), 'text')}`; },
    input(id, v) { if (id !== 'otp') return; const c = v.replace(/\D/g, ''); if (c !== v) $('otp').value = c; d.err = ''; app.refresh(); if (c.length === 4) this.act('check'); },
    act(a) { if (a !== 'check') return; if ($('otp').value !== d.code) { d.err = 'code'; $('otp').value = ''; app.refresh(); return $('otp').focus({ preventScroll: true }); } $('otp').blur(); enter({ phone: d.phone, via: 'phone' }); },
    key(e) { if (e.key === 'Enter') { e.preventDefault(); this.act('check'); } }, closed() { d.err = ''; } },
  sso: { modal: true, view: k => `<div class="ssoi">${ic(k)}</div><h2>${t('via_' + k)}</h2><p class="mut">${t('ssoText')}</p><div class="col">${btn('on', t('ssoGo'), 'main')}${btn('back', t('back'), 'soft')}</div>`,
    act(a, el, k) { if (a === 'on') { app.close(); enter({ via: k }); } } },
  who: { title: 'whoT', view: () => `<p class="mut">${t(app.mode === 'driver' ? 'whoDrv' : 'whoSub')}</p>${photoBtn()}${nameFld()}${btn('save', t('done'), 'main')}`, file,
    act(a) { if (a === 'save') { save(); finish(); } }, key(e) { if (e.key === 'Enter') { e.preventDefault(); this.act('save'); } },
    closed() { finish(); } },
  profile: { title: 'profile', view: () => { const u = user(); if (!u) return ''; return `${photoBtn()}${nameFld()}<dl class="kv"><div><dt>${t('phoneLbl')}</dt><dd>${u.phone ? phone(u.phone) : `<button type="button" class="lk" data-act="tel">${t('add')}</button>`}</dd></div><div><dt>${t('entry')}</dt><dd>${u.via === 'phone' ? t('byPhone') : u.via === 'apple' ? 'Apple' : 'Google'}</dd></div></dl>${btn('save', t('save'), 'main')}${btn('exit', ic('exit') + t('logout'), 'soft')}<p class="fine">${t('profHint')}</p>`; }, file,
    async act(a) {
      if (a === 'save') { save(); toast(t('saved')); app.back(); }
      else if (a === 'tel') { save(); app.login(); }
      else if (a === 'exit' && await app.ask({ title: t('logoutAsk'), text: t('logoutText'), yes: t('logout'), kind: 'dark' })) { store.dropPhoto('user'); store.ui.set({ user: null, name: '' }); app.synced(); app.back(); toast(t('loggedOut')); }
    }, key(e) { if (e.key === 'Enter' && e.target.id === 'uname') this.act('save'); } },
  terms: { title: 'termsT', view: () => doc('terms', 5) },
  privacy: { title: 'privacyT', view: () => doc('priv', 5) },
};
const doc = (k, n) => `<p class="noteb">${ic('info')}<span>${t('docTest')}</span></p><div class="txt doc">${Array.from({ length: n }, (_, i) => `<h2>${t(k + (i + 1) + 'h')}</h2><p>${t(k + (i + 1))}</p>`).join('')}</div>`;
