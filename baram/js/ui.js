import { t, esc, pick } from './i18n.js';
const P = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.500 4.500"/>', back: '<path d="M14.500 5 8 12l6.500 7"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5.500l3.500 2"/>', here: '<circle cx="12" cy="12" r="6"/><path d="M12 2.500V6M12 18v3.500M2.500 12H6M18 12h3.500"/>', map: '<path d="m3.500 6.500 5.500-2 6 2 5.500-2v13l-5.500 2-6-2-5.500 2zM9 4.500v13M15 6.500v13"/>',
  cash: '<rect x="3" y="6.500" width="18" height="11" rx="2"/><circle cx="12" cy="12" r="2.500"/>', note: '<path d="M4.500 5.500h15v10.500H11l-4 3.500V16H4.500z"/>', left: '<path d="M19 19v-6a3 3 0 0 0-3-3H6M10 5.500 5.500 10l4.500 4.500"/>', right: '<path d="M5 19v-6a3 3 0 0 1 3-3h10M14 5.500l4.500 4.500-4.500 4.500"/>', on: '<path d="M12 20V5M6.500 10 12 4.500 17.500 10"/>', uturn: '<path d="M17.500 20V9.500a5 5 0 0 0-10 0V16M3.500 12.500l4 4 4-4"/>', flag: '<path d="M6 21V4h11l-2 4 2 4H6"/>',
  camera: '<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.500"/>', image: '<rect x="3.500" y="5" width="17" height="14" rx="2"/><path d="m5 17 5-5 3.500 3.500L16 13l4 4"/><circle cx="15.500" cy="9" r="1.200"/>', doc: '<path d="M6 3.500h8l4 4v13H6zM14 3.500v4h4M9 12h6M9 15.500h6"/>', wallet: '<path d="M4 7.500h14.500v11H4zM4 7.500 15 4.500v3M15 13h3.500"/>', list: '<path d="M8 6.500h12M8 12h12M8 17.500h12M4 6.500h.01M4 12h.01M4 17.500h.01"/>', check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>', go: '<path d="m9.500 5 6.500 7-6.500 7"/>',
};
export const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
export const star = on => `<svg class="star${on ? ' on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.700 5.700 6.100.8-4.500 4.300 1.100 6.200L12 17l-5.400 3 1.100-6.200L3.200 9.500l6.100-.8z"/></svg>`;
export const drop = k => `<svg class="drop ${k}" viewBox="-3 -3 38 38" aria-hidden="true"><path d="M0 32V16A16 16 0 1 1 16 32Z"/><circle cx="16" cy="16" r="5.500"/></svg>`;
// Вид сбоку: эконом жёлтый, комфорт чёрный, минивэн белый.
const CARS = {
  econom: ['#FFC700', 'M12 35c-1-8 1-12 6-14 6-7 12-12 24-12h16c11 0 17 6 22 13l14 2.500c7 1.500 9 5 9 10.500z', 'M27 21c4-5 9-8 16-8h5v9H26zM52 13h6c7 0 12 4 16 9H52z', 30, 84],
  comfort: ['#17150F', 'M4 35c0-7 2-10 9-11l16-2c8-7 14-11 25-11h9c11 0 17 5 25 11l17 2.500c7 1 10 4 10 10.500z', 'M36 22c5-4.500 10-7.500 17-7.500h3V23H35zM60 14.500h3c8 0 13 3.500 18 8.500H60z', 27, 92],
  minivan: ['#FFFFFF', 'M7 35V14c0-5 3-8 8-8h50c11 0 17 5 23 14l15 3c7 1.500 9 5 9 12z', 'M14 11h17v10H13zM35 11h17v10H35zM56 11h9c7 0 12 4 16 10H56z', 28, 90],
};
export const carArt = k => { const [c, body, glass, a, b] = CARS[k]; return `<svg class="car" viewBox="0 0 118 46" aria-hidden="true"><ellipse cx="59" cy="43" rx="52" ry="2.500" fill="#17150F" opacity=".14"/><path d="${body}" fill="${c}" stroke="#17150F" stroke-width="2.200" stroke-linejoin="round"/><path d="${glass}" fill="${k === 'comfort' ? '#FFC700' : '#17150F'}"/>${[a, b].map(x => `<circle cx="${x}" cy="35" r="8" fill="#17150F" stroke="#fff" stroke-width="1.500"/><circle cx="${x}" cy="35" r="3" fill="#fff"/>`).join('')}</svg>`; };
export const plate = p => { const m = p.split(' '); return `<span class="plate"><i>${esc(m[0])}</i><i>KG</i><b>${esc(m[2])} ${esc(m[3])}</b></span>`; };
export const btn = (act, label, cls = '', extra = '') => `<button type="button" class="btn ${cls}" data-act="${act}" ${extra}>${label}</button>`;
export const leg = o => `<div class="leg"><p>${drop('a')}<span>${esc(pick(o.from.n))}</span></p><p>${drop('b')}<span>${esc(pick(o.to.n))}</span></p></div>`;

// Меняем разметку только когда она изменилась; введённый текст, фокус и прокрутка сохраняются.
export function mount(el, html) {
  if (el._html === html) return false; el._html = html;
  const keep = {}, act = document.activeElement, id = el.contains(act) ? act.id || '' : '', a = id ? '' : el.contains(act) ? act.dataset?.act + '|' + (act.dataset?.id || '') : '', sel = id && act.selectionStart != null ? [act.selectionStart, act.selectionEnd] : null;
  el.querySelectorAll('input[id]:not([type=file]),textarea[id]').forEach(i => { keep[i.id] = i.value; });
  const sc = [...el.querySelectorAll('[data-scroll]')].map(s => [s.dataset.scroll, s.scrollTop, s.scrollLeft]);
  el.innerHTML = html;
  for (const k in keep) { const i = el.querySelector('#' + k); if (i) i.value = keep[k]; }
  sc.forEach(([k, y, x]) => { const s = el.querySelector(`[data-scroll="${k}"]`); if (s) { s.scrollTop = y; s.scrollLeft = x; } });
  if (id) { const i = el.querySelector('#' + id); if (i) { i.focus({ preventScroll: true }); try { sel && i.setSelectionRange(...sel); } catch {} } }
  else if (a) { const [n, d] = a.split('|'), i = [...el.querySelectorAll(`[data-act="${n}"]`)].find(b => (b.dataset.id || '') === d); i?.focus({ preventScroll: true }); }
  return true;
}
export const live = (root, map) => { for (const k in map) root.querySelectorAll(`[data-live="${k}"]`).forEach(e => { if (e.textContent !== map[k]) e.textContent = map[k]; }); };
let tm; export function toast(text) { const e = document.getElementById('toast'); e.textContent = text; e.classList.add('on'); clearTimeout(tm); tm = setTimeout(() => e.classList.remove('on'), 4200); }
export { t };
