import { t, esc, pick } from './i18n.js';
import { ICONS } from './icons.js';
import { city } from './geo.js';

export const ic = n => `<svg class="ic" viewBox="0 0 256 256" aria-hidden="true"><path d="${ICONS[n] || ICONS.pin}"/></svg>`;
export const star = on => `<svg class="ic star${on ? ' on' : ''}" viewBox="0 0 256 256" aria-hidden="true"><path d="${ICONS.star}"/></svg>`;
export const rate = n => `<span class="rt">${star(true)}${n.toFixed(2).replace('.', ',')}</span>`;
export const plate = p => { const m = p.split(' '); return `<span class="plate"><i>${esc(m[0])}</i><i>KG</i><b>${esc(m[2])} ${esc(m[3])}</b></span>`; };
export const btn = (act, label, cls = '', extra = '') => `<button type="button" class="btn ${cls}" data-act="${act}" ${extra}>${label}</button>`;
// Город, который сейчас открыт. Нажатие ведёт к списку городов.
export const chip = () => `<button type="button" class="chip" data-act="open" data-id="city" aria-label="${t('cityW')}: ${esc(pick(city.hub.n))}">${esc(pick(city.hub.n))}${ic('down')}</button>`;
export const round = (act, icon, label, extra = '') => `<button type="button" class="act" data-act="${act}" ${extra}><i>${ic(icon)}</i><span>${label}</span></button>`;
// Строка списка: иконка, название, пояснение и то, что справа.
export const line = ({ act, id, arg, icon, img, title, sub, end, go = true, cls = '', extra = '' }) => `<button type="button" class="ln ${cls}" data-act="${act}" ${id != null ? `data-id="${esc(id)}"` : ''} ${arg != null ? `data-arg="${esc(arg)}"` : ''} ${extra}>${img || (icon ? `<i>${ic(icon)}</i>` : '')}<span class="tx"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>${end ? `<span class="end">${end}</span>` : ''}${go ? `<em>${ic('go')}</em>` : ''}</button>`;
export const toggle = (id, on, title, sub, icon) => `<button type="button" class="ln" role="switch" aria-checked="${!!on}" data-act="toggle" data-id="${id}">${icon ? `<i>${ic(icon)}</i>` : ''}<span class="tx"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span><u></u></button>`;
export const group = (...rows) => { const r = rows.filter(Boolean); return r.length ? `<div class="grp">${r.join('')}</div>` : ''; };
export const way = (o, act) => { const r = (k, p) => act ? `<button type="button" data-act="edit" data-id="${k}" aria-label="${t(k)}: ${esc(pick(p.n))}"><i class="${k}"></i><span>${esc(pick(p.n))}</span>${ic('go')}</button>` : `<p><i class="${k}"></i><span>${esc(pick(p.n))}</span></p>`; return `<div class="way">${r('from', o.from)}${r('to', o.to)}</div>`; };
export const avatar = (name, cls = '') => `<span class="ava ${cls}" aria-hidden="true">${name ? esc(name.trim()[0].toUpperCase()) : ic('user')}</span>`;

// Картинка машины по марке и цвету.
const BODY = [[/Stepwgn|Alphard|Starex/, 'van'], [/Camry|Sonata|K5|Lexus|Corolla|Accent/, 'sedan']], PAINT = { белый: 'white', серебристый: 'silver', чёрный: 'black', синий: 'blue', красный: 'red', серый: 'gray' };
export const look = d => (BODY.find(b => b[0].test(d.car)) || [0, 'hatch'])[1] + '-' + PAINT[d.col[0]];
export const carPic = (name, cls = '') => `<img class="car ${cls}" src="cars/${name}.webp" alt="" width="432" height="269" decoding="async">`;
export const TF_CAR = { econom: 'hatch-yellow', comfort: 'sedan-white', minivan: 'van-gray' };
export const carName = d => { const c = pick(d.col); return esc(c[0].toUpperCase() + c.slice(1) + ' ' + d.car); };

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
let tm; export function toast(text) { const e = document.getElementById('toast'); e.textContent = text; e.classList.add('on'); clearTimeout(tm); tm = setTimeout(() => e.classList.remove('on'), 3800); }
export const untoast = () => document.getElementById('toast').classList.remove('on');
