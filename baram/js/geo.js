// Карта страны: граф улиц, привязка точек, маршруты, названия и поиск.
// Координаты в метрах от центра Бишкека: x на восток, y на юг.
// Коническая проекция, одна на всю страну: расстояния верны и в Оше, и в Караколе. То же самое считает tools/build_map.py.
const RAD = Math.PI / 180, LAT0 = 42.8746, LON0 = 74.6036, tn = a => Math.tan(Math.PI / 4 + a * RAD / 2);
const CN = Math.log(Math.cos(40 * RAD) / Math.cos(42.7 * RAD)) / Math.log(tn(42.7) / tn(40)), CF = 6374000 * Math.cos(40 * RAD) * tn(40) ** CN / CN, RHO0 = CF / tn(LAT0) ** CN;
export const toXY = (lat, lon) => { const r = CF / tn(lat) ** CN, a = CN * (lon - LON0) * RAD; return { x: r * Math.sin(a), y: r * Math.cos(a) - RHO0 }; };

// Классы улиц: 0 магистраль, 1 главная, 2 крупная, 3 средняя, 4 жилая. Средняя скорость, км/ч: в городе со светофорами и за городом.
// Мелкая дорога за городом чаще всего грунтовая или горная: такси поедет в объезд по трассе.
const KMH = [55, 34, 30, 26, 19], OPEN = [78, 70, 60, 48, 16], MAX_MS = OPEN[0] / 3.6, ms = w => (w.far ? OPEN : KMH)[w.c] / 3.6;

export const city = { ready: false, src: '', hubs: [], areas: [] };
// Перекрёстки каждой улицы.
const byName = new Map();
let X, Y, head, nxt, to, len, wayOf, ok, grid;
const CELL = 160, key = (cx, cy) => (cx + 4000) * 8192 + (cy + 4000);

export async function loadCity(onBytes) {
  const res = await fetch('data/kg/map.json');
  if (!res.ok) throw new Error('map ' + res.status);
  let text;
  if (res.body?.getReader) {
    const rd = res.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onBytes?.(got); }
    text = await new Blob(parts).text();
  } else text = await res.text();
  const d = JSON.parse(text);
  Object.assign(city, { places: [], corners: [], labels: [], poi: null, addr: null, areas: d.areas, hubs: d.hubs.map(([ru, ky, x, y, rad, a]) => ({ n: [ru, ky], x, y, rad, a })) }); build(d);
}
const gap = (a, x, y) => Math.hypot(a.x - x, a.y - y);
// Ближайший к точке город из главных. Дальше max метров не ищем.
export const hubAt = (x, y, max = Infinity) => { let b = null; for (const h of city.hubs) { const d = gap(h, x, y); if (d < max) { max = d; b = h; } } return b; };
// К какому городу или селу относится точка. Большой город «дотягивается» дальше села, как в tools/build_map.py.
const REACH = [7000, 3500, 1700, 900];
export function townAt(x, y) { let b = null, m = 1.9; for (const t of city.towns) { const d = gap(t, x, y) / t.reach; if (d < m) { m = d; b = t; } } return b; }
// Есть ли здесь наша карта: рядом должна быть дорога.
export const onMap = (x, y) => { const s = snap(x, y); return !!s && s.d < 4000; };
// Есть ли в названии этот город отдельным словом: «Автовокзал Балыкчы», но не «Манаса» в городе Манас.
export const says = (n, w) => { const l = words(n[0]); return w.k[0].every(k => l.includes(k)); };
// Адрес не в столице дополняем названием города или села.
const main = t => !t || t.n[0] === city.hubs[0].n[0];
export const withTown = (n, x, y) => { const w = townAt(x, y); return main(w) || says(n, w) ? n : [n[0] + ', ' + w.n[0], n[1] + ', ' + w.n[1]]; };

// Дома вокруг экрана, места и адреса подгружаются отдельно, чтобы приложение открывалось быстро.
const json = async f => { const r = await fetch('data/kg/' + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); };
export const loadTile = (dir, k) => json(`${dir}/${k}.json`);
let extras; export const loadExtras = () => extras ||= Promise.all([json('places.json'), json('addr.json')]).then(([pl, ad]) => {
  const FROM = { mall: 0.24, market: 0.24, park: 0.24, uni: 0.3, culture: 0.34, med: 0.4, hotel: 0.42, faith: 0.5, fuel: 0.55, gov: 0.62, sport: 0.62, school: 0.62, bank: 0.7, food: 0.72, pharm: 0.72, shop: 0.8, auto: 0.95, beauty: 1, office: 1 };
  city.poi = pl.p.map(([ru, ky, k, x, y]) => ({ n: [ru, ky || ru], kind: pl.kinds[k], x, y, key: ' ' + words(ru + ' ' + (ky || '')).join(' '), min: FROM[pl.kinds[k]] })).filter(p => !city.places.some(q => Math.hypot(p.x - q.x, p.y - q.y) < 260 && (p.key.includes(words(q.n[0])[0]) || norm(q.n[0]).includes(norm(p.n[0])))));
  city.addr = ad.map(([ru, ky, h]) => ({ n: [ru, ky], h })); homes = new Map();
  city.addr.forEach((s, i) => { for (let j = 0; j < s.h.length; j += 3) { const k = key(Math.floor(s.h[j + 1] / 100), Math.floor(s.h[j + 2] / 100)); let g = homes.get(k); if (!g) homes.set(k, g = []); g.push(i, j); } });
}).catch(e => { extras = null; throw e; });
let homes = null;
const full = (s, no) => [s.n[0] + ', ' + no, s.n[1] + ', ' + no];
// Ближайший дом с номером.
export function houseAt(x, y, max = 45) {
  if (!homes) return null; const cx = Math.floor(x / 100), cy = Math.floor(y / 100); let best = null;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const g = homes.get(key(cx + i, cy + j)); if (g) for (let q = 0; q < g.length; q += 2) { const s = city.addr[g[q]], h = s.h, o = g[q + 1], d = Math.hypot(h[o + 1] - x, h[o + 2] - y); if (d < max && (!best || d < best.d)) best = { d, n: full(s, h[o]) }; } }
  return best && best.n;
}

const undelta = a => { const r = new Array(a.length); let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { r[i] = x += a[i]; r[i + 1] = y += a[i + 1]; } return r; };

function build(d) {
  city.src = d.src; city.date = d.date; city.names = d.names;
  const flat = undelta(d.nodes), n = flat.length / 2;
  X = new Float64Array(n); Y = new Float64Array(n);
  for (let i = 0; i < n; i++) { X[i] = flat[2 * i]; Y[i] = flat[2 * i + 1]; }
  let segs = 0;
  city.ways = d.ways.map(w => { const ids = []; let id = 0; for (let i = 3; i < w.length; i++) ids.push(id += w[i]); segs += ids.length - 1; return { c: w[0], n: w[1], one: w[2] & 1, far: w[2] & 2, ids }; });
  city.water = (d.water || []).map(undelta); city.parks = (d.parks || []).map(undelta); city.rail = (d.rail || []).map(undelta);
  city.places = d.places.map(p => ({ n: [p[0], p[1]], kind: p[2] === 'shop' ? 'mall' : p[2], x: p[3], y: p[4] }));

  city.towns = d.towns.map(([ru, ky, r, x, y, reach]) => ({ n: [ru, ky], r, x, y, reach: reach || REACH[r] }));
  const first = new Set(); for (const h of city.hubs) { const w = city.towns.find(w => w.x === h.x && w.y === h.y); w.main = h; if (!first.has(h.a)) { first.add(h.a); h.alias = city.areas[h.a].alias; } }
  for (const w of city.towns) w.k = [...w.n, ...(w.main?.alias || [])].map(words);
  city.tiles = d.tiles.map(([dir, size, keys]) => ({ dir, size, keys: new Set(keys) }));

  head = new Int32Array(n).fill(-1); nxt = new Int32Array(segs * 2); to = new Int32Array(segs * 2);
  len = new Float32Array(segs * 2); wayOf = new Int32Array(segs * 2);
  let e = 0; grid = new Map();
  const add = (a, b, l, w) => { to[e] = b; len[e] = l; wayOf[e] = w; nxt[e] = head[a]; head[a] = e++; };
  const at = new Map();
  city.ways.forEach((w, wi) => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    w.ids.forEach((id, i) => {
      x0 = Math.min(x0, X[id]); x1 = Math.max(x1, X[id]); y0 = Math.min(y0, Y[id]); y1 = Math.max(y1, Y[id]);
      if (w.n >= 0) { let s = at.get(id); if (!s) at.set(id, s = new Map()); s.set(w.n, Math.min(w.c, s.get(w.n) ?? 9)); }
      if (!i) return;
      const a = w.ids[i - 1], l = Math.hypot(X[id] - X[a], Y[id] - Y[a]);
      add(a, id, l, wi); if (!w.one) add(id, a, l, wi);
      const steps = Math.ceil(l / CELL * 2) || 1; let last = -1;
      for (let s = 0; s <= steps; s++) {
        const k = key(Math.floor((X[a] + (X[id] - X[a]) * s / steps) / CELL), Math.floor((Y[a] + (Y[id] - Y[a]) * s / steps) / CELL));
        if (k === last) continue; last = k;
        let g = grid.get(k); if (!g) grid.set(k, g = []); g.push(wi, i - 1);
      }
    });
    w.box = [x0, y0, x1, y1];
  });
  mainComponent(n);
  const seen = new Map();
  for (const [id, s] of at) {
    if (s.size < 2) continue;
    const [[a, ra], [b, rb]] = [...s].sort((p, q) => p[1] - q[1] || p[0] - q[0]), k = Math.min(a, b) + '_' + Math.max(a, b), prev = seen.get(k);
    if (prev && prev.some(p => Math.hypot(p.x - X[id], p.y - Y[id]) < 120)) continue;
    const c = { a, b, x: X[id], y: Y[id], r: ra + rb }; city.corners.push(c); for (const i of [a, b]) { const l = byName.get(i); l ? l.push(c) : byName.set(i, [c]); } prev ? prev.push(c) : seen.set(k, [c]);
  }
  makeLabels(); city.ready = true;
}

// Оставляем только узлы, откуда можно уехать и куда можно приехать.
function mainComponent(n) {
  const rh = new Int32Array(n).fill(-1), rn = new Int32Array(to.length);
  for (let a = 0; a < n; a++) for (let e = head[a]; e >= 0; e = nxt[e]) { rn[e] = rh[to[e]]; rh[to[e]] = e; }
  const from = new Int32Array(to.length); for (let a = 0; a < n; a++) for (let e = head[a]; e >= 0; e = nxt[e]) from[e] = a;
  const order = [...Array(Math.min(n, 4000)).keys()].map(i => Math.floor(i * n / Math.min(n, 4000))).sort((a, b) => Math.hypot(X[a], Y[a]) - Math.hypot(X[b], Y[b]));
  const walk = (s, h, nx, other) => { const v = new Uint8Array(n), q = [s]; v[s] = 1; for (let i = 0; i < q.length; i++) for (let e = h[q[i]]; e >= 0; e = nx[e]) { const t = other[e]; if (!v[t]) { v[t] = 1; q.push(t); } } return v; };
  for (const s of order.slice(0, 40)) {
    const f = walk(s, head, nxt, to), r = walk(s, rh, rn, from); let c = 0; ok = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (f[i] && r[i]) { ok[i] = 1; c++; }
    if (c > n * 0.4) return;
  }
}

function makeLabels() {
  const by = new Map();
  for (const w of city.ways) if (w.n >= 0) for (let i = 1; i < w.ids.length; i++) {
    const a = w.ids[i - 1], ang = Math.atan2(Y[w.ids[i]] - Y[a], X[w.ids[i]] - X[a]); let j = i;
    while (j + 1 < w.ids.length) { let d = Math.atan2(Y[w.ids[j + 1]] - Y[w.ids[j]], X[w.ids[j + 1]] - X[w.ids[j]]) - ang; d = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); if (d > 0.12) break; j++; }
    const q = w.ids[j], L = Math.hypot(X[q] - X[a], Y[q] - Y[a]); i = j; if (L < 60) continue;
    let r = Math.atan2(Y[q] - Y[a], X[q] - X[a]); if (r > Math.PI / 2) r -= Math.PI; if (r < -Math.PI / 2) r += Math.PI;
    for (let m = Math.max(1, Math.round(L / 420)), p = 0; p < m; p++) { const f = (p + 0.5) / m, o = { L, x: X[a] + (X[q] - X[a]) * f, y: Y[a] + (Y[q] - Y[a]) * f, a: r, n: w.n, c: w.c }; by.has(w.n) ? by.get(w.n).push(o) : by.set(w.n, [o]); }
  }
  for (const list of by.values()) {
    list.sort((a, b) => b.L - a.L); const far = [], near = [];
    for (const l of list) { if (!far.some(k => Math.hypot(k.x - l.x, k.y - l.y) < 650)) far.push(l); else if (![...far, ...near].some(k => Math.hypot(k.x - l.x, k.y - l.y) < 230)) { l.t = 1; near.push(l); } }
    city.labels.push(...far, ...near);
  }
  city.labels.sort((a, b) => a.c - b.c || (a.t || 0) - (b.t || 0) || b.L - a.L);
}

export const nodeXY = i => [X[i], Y[i]];

export function snap(x, y, { named = false, drive = true } = {}) {
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); let best = null;
  for (let r = 0; r < 40; r++) {
    if (best && best.d < (r - 1) * CELL) break;
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      const g = grid.get(key(cx + i, cy + j)); if (!g) continue;
      for (let k = 0; k < g.length; k += 2) {
        const w = city.ways[g[k]], a = w.ids[g[k + 1]], b = w.ids[g[k + 1] + 1];
        if (named && w.n < 0) continue; if (drive && !(ok[a] && ok[b])) continue;
        const dx = X[b] - X[a], dy = Y[b] - Y[a], L2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - X[a]) * dx + (y - Y[a]) * dy) / L2)), px = X[a] + dx * t, py = Y[a] + dy * t, d = Math.hypot(px - x, py - y);
        if (!best || d < best.d) best = { d, x: px, y: py, a, b, t, L: Math.sqrt(L2), w };
      }
    }
  }
  return best;
}

let G = null, S, P, stamp = 0;
const heap = { k: [], v: [], push(k, v) { const { k: K, v: V } = this; let i = K.length; K.push(k); V.push(v); while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; },
  pop() { const { k: K, v: V } = this, r = V[0], k = K.pop(), v = V.pop(), n = K.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; } return r; } };

// Самый быстрый путь по улицам. Возвращает точки, метры, секунды и повороты.
export function route(A, B) {
  const s = snap(A.x, A.y), g = snap(B.x, B.y); if (!s || !g) return null;
  const n = X.length; if (!G) { G = new Float64Array(n); S = new Int32Array(n); P = new Int32Array(n); }
  stamp++; heap.k.length = heap.v.length = 0;
  const cost = (l, w) => l / ms(w), h = i => Math.hypot(X[i] - g.x, Y[i] - g.y) / MAX_MS;
  const same = s.w === g.w && s.a === g.a && s.b === g.b;
  if (same && (!s.w.one || g.t >= s.t)) return finish([[s.x, s.y], [g.x, g.y]], [s.w]);
  const relax = (i, c, e) => { if (S[i] !== stamp || c < G[i]) { S[i] = stamp; G[i] = c; P[i] = e; heap.push(c + h(i), i); } };
  relax(s.b, cost(s.L * (1 - s.t), s.w), -1); if (!s.w.one) relax(s.a, cost(s.L * s.t, s.w), -1);
  let end = -1, best = Infinity;
  while (heap.k.length) {
    if (heap.k[0] >= best) break;
    const u = heap.pop();
    if (u === g.a) { const c = G[u] + cost(g.L * g.t, g.w); if (c < best) { best = c; end = u; } }
    if (u === g.b && !g.w.one) { const c = G[u] + cost(g.L * (1 - g.t), g.w); if (c < best) { best = c; end = u; } }
    for (let e = head[u]; e >= 0; e = nxt[e]) relax(to[e], G[u] + cost(len[e], city.ways[wayOf[e]]) + (P[u] >= 0 && wayOf[P[u]] !== wayOf[e] && city.ways[wayOf[P[u]]].n !== city.ways[wayOf[e]].n ? 4 : 0), e);
  }
  if (end < 0) return null;
  const pts = [[g.x, g.y]], ws = [g.w]; let u = end;
  for (;;) { pts.push([X[u], Y[u]]); const e = P[u]; if (e < 0) { ws.push(s.w); break; } ws.push(city.ways[wayOf[e]]); u = fromOf(e, u); }
  pts.push([s.x, s.y]); return finish(pts.reverse(), ws.reverse());
}
let FROM = null; function fromOf(e) { if (!FROM) { FROM = new Int32Array(to.length); for (let a = 0; a < X.length; a++) for (let i = head[a]; i >= 0; i = nxt[i]) FROM[i] = a; } return FROM[e]; }

function finish(pts, ws) {
  const flat = [], steps = []; let L = 0, sec = 0, last = null, name = -1;
  for (let i = 0; i < pts.length; i++) {
    if (i) {
      const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dy); if (l < 0.5) continue;
      const w = ws[i - 1], a = Math.atan2(dy, dx);
      if (last !== null && w.n >= 0 && w.n !== name) {
        const d = Math.atan2(Math.sin(a - last), Math.cos(a - last)), turn = Math.abs(d) > 2.6 ? 'back' : d > 0.6 ? 'right' : d < -0.6 ? 'left' : 'on';
        if (turn !== 'on' || name < 0) steps.push([Math.round(L), turn, w.n]);
      }
      if (w.n >= 0) name = w.n; last = a; L += l; sec += l / ms(w);
    }
    flat.push(Math.round(pts[i][0]), Math.round(pts[i][1]));
  }
  return { pts: flat, len: Math.round(L), sec: Math.round(sec + 30), steps };
}

// Точка на маршруте: доля пути 0..1 → координаты и направление.
export function along(r, f) {
  const p = r.pts, n = p.length; if (n < 4) return { x: p[0], y: p[1], h: 0 };
  let total = r._t; if (!total) { total = 0; for (let i = 2; i < n; i += 2) total += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); }
  let d = Math.max(0, Math.min(1, f)) * total;
  for (let i = 2; i < n; i += 2) {
    const dx = p[i] - p[i - 2], dy = p[i + 1] - p[i - 1], l = Math.hypot(dx, dy);
    if (d <= l || i === n - 2) { const t = l ? Math.min(1, d / l) : 0; return { x: p[i - 2] + dx * t, y: p[i - 1] + dy * t, h: Math.atan2(dy, dx), i }; }
    d -= l;
  }
}

// Название точки: место, дом с номером, а где номеров нет, угол улиц: «Киевская / Манаса».
export const nameAt = (x, y) => withTown(bare(x, y), x, y);
// Во многих сёлах у улиц нет названий: подскажем водителю ближайшее место.
function beside(x, y) {
  let b = null, m = 250; for (const p of city.poi || []) { const d = Math.hypot(p.x - x, p.y - y); if (d < m) { m = d; b = p; } }
  if (!b) return null; const q = i => b.n[i].replace(/[«»"]/g, ''); return [`Рядом с «${q(0)}»`, `«${q(1)}» жанында`];
}
function bare(x, y) {
  const pl = city.places.find(p => Math.hypot(p.x - x, p.y - y) < 40); if (pl) return pl.n;
  const h = houseAt(x, y); if (h) return h;
  const s = snap(x, y, { named: true, drive: false }); if (!s || s.d > 260) return beside(x, y) || townAt(x, y)?.n || ['Точка на карте', 'Картадагы чекит'];
  let best = null; for (const c of byName.get(s.w.n) || []) { const d = Math.hypot(c.x - x, c.y - y) + c.r * 12; if (!best || d < best.d) best = { d, c }; }
  const A = city.names[s.w.n]; if (!best || best.d > 450) return houseAt(x, y, 90) || A;
  const B = city.names[best.c.a === s.w.n ? best.c.b : best.c.a]; return [A[0] + ' / ' + B[0], A[1] + ' / ' + B[1]];
}
const cornerName = c => [0, 1].map(i => city.names[c.a][i] + ' / ' + city.names[c.b][i]);

// Прежние названия, которыми в городе пользуются до сих пор.
const OLD = { 'Жусупа Абдрахманова': 'Советская', 'Байтик Баатыра': 'Советская', 'пр. Чынгыза Айтматова': 'Мира', 'бул. Эркиндик': 'Дзержинского' };
// Двойные буквы сводим к одной: «Ысык» и «Ыссык», «Барскоон» и «Барскон» находят одно и то же.
const norm = s => s.toLowerCase().replace(/ё/g, 'е').replace(/ң/g, 'н').replace(/ө/g, 'о').replace(/ү/g, 'у').replace(/([а-я])\1+/g, '$1');
const words = s => norm(s).split(/[^a-zа-я0-9]+/).filter(Boolean), SKIP = /^(ул|улица|пр|проспект|просп|дом|д|и|угол|коч|кочосу|бул|бульвар|мкр)$/;
// Слова названия одной строкой, каждое с пробелом впереди. Считаем один раз.
const keys = new WeakMap(), keyOf = n => { let k = keys.get(n); if (!k) keys.set(n, k = ' ' + words(n[0] + ' ' + n[1] + ' ' + (OLD[n[0]] || '')).join(' ')); return k; };
export function search(q, lang, near) {
  const tk = words(q).filter(w => !SKIP.test(w)); if (!tk.length) return [];
  // «Узген Ленина 12»: название города отделяем и ищем ещё и внутри него.
  let pal = null, rest = null; if (tk.length > 1) for (const w of city.towns) for (const k of w.k) { const r = tk.filter(x => !k.includes(x)); if (k.every(x => tk.includes(x)) && r.some(x => !/^\d/.test(x)) && (!pal || w.r < pal.r)) { pal = w; rest = r; } }
  const out = [...find(tk, lang, near), ...(pal ? find(rest, lang, pal, pal).map(o => ({ ...o, s: o.s - 0.5 })) : [])];
  // Дома с таким номером на карте нет: покажем хотя бы улицу.
  if (!out.length && tk.length > 1 && /^\d/.test(tk.at(-1))) return search(tk.slice(0, -1).join(' '), lang, near);
  const seen = new Set(); return out.sort((a, b) => a.s - b.s).filter(o => { const k = o.n[lang] + (o.poi ? Math.round(o.x / 150) + ':' + Math.round(o.y / 150) : o.kind === 'town' ? Math.round(o.x / 9e3) : townAt(o.x, o.y)?.n[0]); return !seen.has(k) && seen.add(k); }).slice(0, 20);
}
function find(tk, lang, near, pal) {
  const inTown = p => !pal || Math.hypot(p.x - pal.x, p.y - pal.y) < pal.reach * 1.6;
  const all = (key, t = tk) => t.every(t => key.includes(' ' + t)), hit = (n, t) => all(keyOf(n), t), one = tk.join('');
  const gap = p => near ? Math.hypot(p.x - near.x, p.y - near.y) : 0, far = p => gap(p) / 6e4, out = city.places.filter(p => hit(p.n) && inTown(p)).map(p => ({ kind: p.kind, n: p.n, x: p.x, y: p.y, s: far(p) }));
  // Города по всей стране. «Жалалабад» и «Кара кол» тоже находим, а по названию области показываем её города.
  if (!pal) for (const w of city.towns) {
    const m = w.main, full = w.k.some(k => k.join(' ') === tk.join(' ')) ? 1.4 : w.k.some(k => k.join('') === one) ? 1 : 0.4, near = hit(w.n) || (m?.alias && hit(m.alias)) || (one.length > 3 && w.k.some(k => k.join('').startsWith(one)));
    if (near) out.push({ kind: 'town', r: w.r, n: w.n, x: w.x, y: w.y, also: m?.alias, s: m ? far(w) / 8 - full : w.r * 0.25 - 0.4 + far(w) / 3 });
    else if (m && one.length > 2 && (hit(city.areas[m.a].n) || hit(city.areas[m.a].area))) out.push({ kind: 'town', r: w.r, n: w.n, x: w.x, y: w.y, also: m.alias, s: city.hubs.filter(h => h.a === m.a).indexOf(m) / 50 - 0.3 });
  }
  // Адрес: слова ищем в названии улицы, а то, что начинается с цифры, среди номеров домов.
  const no = tk.length > 1 && /^\d/.test(tk.at(-1)) ? tk.at(-1) : null, st = no ? tk.slice(0, -1) : tk, ways = [];
  for (const s of city.addr || []) if (hit(s.n, st)) { const h = s.h, exact = words(s.n[0]).some(w => w === st[0]) ? 0 : 0.2; if (no) { let m = 0; for (let i = 0; i < h.length && m < 6; i += 3) { const v = norm(String(h[i])), p = { x: h[i + 1], y: h[i + 2] }; if (v.startsWith(no) && inTown(p)) { m++; out.push({ kind: 'addr', n: full(s, h[i]), ...p, s: (v === no ? -1 : 0.6) + exact + far(p) }); } } } else if (h.length > 6) { const m = Math.floor(h.length / 6) * 3, p = { x: h[m + 1], y: h[m + 2] }; if (inTown(p)) ways.push({ kind: 'street', n: s.n, ...p, s: 0.3 + exact + far(p) }); } }
  out.push(...ways.sort((a, b) => a.s - b.s).slice(0, 4));
  if (city.poi) out.push(...city.poi.filter(p => all(p.key) && inTown(p)).map(p => ({ kind: p.kind, n: p.n, x: p.x, y: p.y, poi: 1, s: (norm(p.n[lang]).startsWith(tk[0]) ? 0.5 : 0.9) + far(p) })).sort((a, b) => a.s - b.s).slice(0, 30));
  const streets = new Set(); city.names.forEach((n, i) => { if (hit(n)) streets.add(i); });
  if (!no) for (const i of streets) out.push(...(byName.get(i) || []).filter(inTown).sort((p, q) => gap(p) / 400 + p.r - gap(q) / 400 - q.r).slice(0, streets.size > 3 ? 1 : 4).map(c => ({ kind: 'corner', n: cornerName(c), x: c.x, y: c.y, s: 1.2 + c.r / 10 + far(c) })));
  if (tk.length > 1 && !no) for (const c of city.corners) { if (!streets.has(c.a) && !streets.has(c.b) && all(keyOf(city.names[c.a]) + keyOf(city.names[c.b])) && inTown(c)) out.push({ kind: 'corner', n: cornerName(c), x: c.x, y: c.y, s: 0.1 + c.r / 10 + far(c) }); }
  return out;
}
// Случайная точка в круге: угол улиц, а где у улиц нет названий, просто место у дороги.
const pool = new Map();
export function randomSpot(rnd, x, y, rad) {
  const k = [Math.round(x / 500), Math.round(y / 500), Math.round(rad / 500)].join(); let l = pool.get(k); if (!l) { if (pool.size > 60) pool.clear(); pool.set(k, l = city.corners.filter(c => c.r < 8 && Math.hypot(c.x - x, c.y - y) < rad)); }
  if (l.length > 12) for (let i = 0; i < 20; i++) { const c = l[Math.floor(rnd() * l.length)], s = snap(c.x, c.y); if (s && s.d < 5) return { x: Math.round(c.x), y: Math.round(c.y), n: withTown(cornerName(c), c.x, c.y) }; }
  for (let i = 0; i < 30; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * rad, s = snap(x + Math.cos(a) * d, y + Math.sin(a) * d); if (s && s.d < 400) return { x: Math.round(s.x), y: Math.round(s.y), n: nameAt(s.x, s.y) }; }
  const s = snap(x, y); return s && { x: Math.round(s.x), y: Math.round(s.y), n: nameAt(s.x, s.y) };
}
