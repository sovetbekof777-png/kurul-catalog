// Общее состояние для трёх ролей. Живёт в браузере и синхронизируется между вкладками.
const PHOTO = 'baram.photo.', UI = 'baram.ui', KEY = 'baram.v2';
let mem = null, disk = true, uim = {}; const subs = new Set();
const raw = () => { try { return disk ? localStorage.getItem(KEY) : null; } catch { return null; } };
const parse = x => { try { return x && JSON.parse(x) || mem; } catch { return mem; } }, read = () => parse(raw());
// Приложения открыты рядом и пишут в одно место. Каждое действие человека помечается, и если другая вкладка его затёрла, оно повторяется.
const TAB = Math.random().toString(36).slice(2, 8), KEEP = 3000; let mine = [], stamp = 0;
const write = s => { mem = s; if (!disk) return; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { disk = false; } };
export const get = () => mem;
export const load = () => mem = read();
// Записи прошлых версий, где у каждой области было своё состояние.
export const old = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
export const drop = keys => { try { keys.forEach(k => localStorage.removeItem(k)); } catch {} };
export const replace = s => { mine = []; write(s); subs.forEach(f => f(mem)); };
// fn меняет состояние и возвращает false, если менять было нечего. Она может выполниться ещё раз, поэтому не должна зависеть от того, что меняется после неё.
// auto: шаг тестовой службы, его повторять не нужно.
export function commit(fn, auto) {
  for (let i = 0; ; i++) {
    const was = raw(), s = parse(was); if (!s) return;
    const lost = missed(s); lost.forEach(m => m.fn(s));
    const r = fn(s); if (r === false && !lost.length) { mem = s; return r; }
    if (i < 3 && raw() !== was) continue;
    const now = Date.now(); if (!auto && r !== false) { stamp = Math.max(stamp + 1, now); mine = mine.filter(m => now - m.at < KEEP); mine.push({ at: stamp, fn }); }
    if (!auto || lost.length) s.seen = Object.fromEntries([...Object.entries(s.seen || {}).filter(e => now - e[1] < KEEP * 3), [TAB, stamp]]);
    write(s); subs.forEach(f => f(mem)); return r;
  }
}
const missed = s => mine.filter(m => m.at > (s.seen?.[TAB] || 0) && Date.now() - m.at < KEEP);
export const subscribe = f => { subs.add(f); };
try { addEventListener('storage', e => { if (e.key === KEY && e.newValue) { mem = read(); if (missed(mem).length) commit(() => false); else subs.forEach(f => f(mem)); } }); } catch {}
const pics = {};
export const savePhoto = (id, url) => { pics[id] = url; try { localStorage.setItem(PHOTO + id, url); return true; } catch { return false; } };
export const photo = id => { try { return localStorage.getItem(PHOTO + id) || pics[id]; } catch { return pics[id]; } };
export const dropPhotos = () => { for (const k in pics) delete pics[k]; try { Object.keys(localStorage).filter(k => k.startsWith(PHOTO)).forEach(k => localStorage.removeItem(k)); } catch {} };
export const dropPhoto = id => { delete pics[id]; try { localStorage.removeItem(PHOTO + id); } catch {} };
export const ui = {
  get() { try { return JSON.parse(localStorage.getItem(UI)) || uim; } catch { return uim; } }, set(o) { uim = { ...ui.get(), ...o }; try { localStorage.setItem(UI, JSON.stringify(uim)); } catch {} },
};
