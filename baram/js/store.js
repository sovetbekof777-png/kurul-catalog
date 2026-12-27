// Общее состояние для трёх ролей. Живёт в браузере и синхронизируется между вкладками.
// У каждой области своё: водители, заказы, адреса. Общие для всех: вход, язык, тема, фото.
const PHOTO = 'baram.photo.', UI = 'baram.ui', keyOf = r => 'baram.v1' + (r === 'bishkek' ? '' : '.' + r);
let R = 'bishkek', KEY = keyOf(R), mem = null, disk = true, uim = {}; const subs = new Set(), kept = {};
const read = () => { if (!disk) return mem; try { return JSON.parse(localStorage.getItem(KEY)) || mem; } catch { return mem; } };
const write = s => { mem = kept[R] = s; if (!disk) return; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { disk = false; } };
export const get = () => mem;
export const load = r => { if (r) { R = r; KEY = keyOf(r); mem = kept[r] || null; } return mem = read(); };
// Состояние соседней области, только для чтения.
export const peek = r => { try { return JSON.parse(localStorage.getItem(keyOf(r))) || kept[r]; } catch { return kept[r]; } };
export const forget = ids => ids.forEach(r => { delete kept[r]; try { localStorage.removeItem(keyOf(r)); } catch {} });
export const replace = s => { write(s); subs.forEach(f => f(mem)); };
// fn меняет состояние и возвращает false, если менять было нечего.
export function commit(fn) { const s = read(); if (!s) return; const r = fn(s); if (r === false) { mem = s; return r; } write(s); subs.forEach(f => f(mem)); return r; }
export const subscribe = f => { subs.add(f); };
try { addEventListener('storage', e => { if (e.key === KEY && e.newValue) { mem = JSON.parse(e.newValue); subs.forEach(f => f(mem)); } }); } catch {}
const pics = {};
export const savePhoto = (id, url) => { pics[id] = url; try { localStorage.setItem(PHOTO + id, url); return true; } catch { return false; } };
export const photo = id => { try { return localStorage.getItem(PHOTO + id) || pics[id]; } catch { return pics[id]; } };
export const dropPhotos = () => { for (const k in pics) delete pics[k]; try { Object.keys(localStorage).filter(k => k.startsWith(PHOTO)).forEach(k => localStorage.removeItem(k)); } catch {} };
export const dropPhoto = id => { delete pics[id]; try { localStorage.removeItem(PHOTO + id); } catch {} };
const own = k => R === 'bishkek' ? k : k + '.' + R;
export const ui = {
  get() { try { return JSON.parse(localStorage.getItem(UI)) || uim; } catch { return uim; } }, set(o) { uim = { ...ui.get(), ...o }; try { localStorage.setItem(UI, JSON.stringify(uim)); } catch {} },
  // Адреса и черновик заказа привязаны к карте области.
  here() { const u = ui.get(); return { addr: u[own('addr')], recent: u[own('recent')], draft: u[own('draft')] }; }, setHere(o) { ui.set(Object.fromEntries(Object.entries(o).map(([k, v]) => [own(k), v]))); },
};
