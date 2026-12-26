// Общее состояние для трёх ролей. Живёт в браузере и синхронизируется между вкладками.
const KEY = 'baram.v1', PHOTO = 'baram.photo.', UI = 'baram.ui';
let mem = null, disk = true; const subs = new Set();
const read = () => { if (!disk) return mem; try { return JSON.parse(localStorage.getItem(KEY)) || mem; } catch { return mem; } };
const write = s => { mem = s; if (!disk) return; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { disk = false; } };
export const get = () => mem;
export const load = () => (mem = read());
export const replace = s => { write(s); subs.forEach(f => f(mem)); };
// fn меняет состояние и возвращает false, если менять было нечего.
export function commit(fn) { const s = read(); if (!s) return; const r = fn(s); if (r === false) { mem = s; return r; } write(s); subs.forEach(f => f(mem)); return r; }
export const subscribe = f => { subs.add(f); };
try { addEventListener('storage', e => { if (e.key === KEY && e.newValue) { mem = JSON.parse(e.newValue); subs.forEach(f => f(mem)); } }); } catch {}
const pics = {};
export const savePhoto = (id, url) => { pics[id] = url; try { localStorage.setItem(PHOTO + id, url); return true; } catch { return false; } };
export const photo = id => { try { return localStorage.getItem(PHOTO + id) || pics[id]; } catch { return pics[id]; } };
export const dropPhotos = () => { for (const k in pics) delete pics[k]; try { Object.keys(localStorage).filter(k => k.startsWith(PHOTO)).forEach(k => localStorage.removeItem(k)); } catch {} };
export const ui = { get() { try { return JSON.parse(localStorage.getItem(UI)) || {}; } catch { return {}; } }, set(o) { try { localStorage.setItem(UI, JSON.stringify({ ...ui.get(), ...o })); } catch {} } };
