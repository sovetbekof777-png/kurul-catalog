// Город: граф улиц, привязка точек, маршруты, названия и поиск.
// Координаты в метрах от центра: x на восток, y на юг.
export const LAT0 = 42.8746, LON0 = 74.6036;
const M_LAT = 111132, M_LON = 111320 * Math.cos(LAT0 * Math.PI / 180);
export const toXY = (lat, lon) => ({ x: (lon - LON0) * M_LON, y: (LAT0 - lat) * M_LAT });

// Классы улиц: 0 магистраль, 1 главная, 2 крупная, 3 средняя, 4 жилая. Средняя скорость с учётом светофоров, км/ч.
const KMH = [55, 34, 30, 26, 19];
const MAX_MS = KMH[0] / 3.6;

export const city = { ready: false, src: '', names: [], ways: [], places: [], water: [], parks: [], rail: [], corners: [], labels: [] };
let X, Y, head, nxt, to, len, wayOf, ok, grid;
const CELL = 160, key = (cx, cy) => (cx + 4000) * 8192 + (cy + 4000);

export async function loadCity(onBytes) {
  const res = await fetch('data/map.json');
  if (!res.ok) throw new Error('map ' + res.status);
  let text;
  if (res.body?.getReader) {
    const rd = res.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onBytes?.(got); }
    text = await new Blob(parts).text();
  } else text = await res.text();
  build(JSON.parse(text));
}

const undelta = a => { const r = new Array(a.length); let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { r[i] = x += a[i]; r[i + 1] = y += a[i + 1]; } return r; };

function build(d) {
  city.src = d.src; city.date = d.date; city.names = d.names;
  const flat = undelta(d.nodes), n = flat.length / 2;
  X = new Float64Array(n); Y = new Float64Array(n);
  for (let i = 0; i < n; i++) { X[i] = flat[2 * i]; Y[i] = flat[2 * i + 1]; }
  let segs = 0;
  city.ways = d.ways.map(w => { const ids = []; let id = 0; for (let i = 3; i < w.length; i++) ids.push(id += w[i]); segs += ids.length - 1; return { c: w[0], n: w[1], one: w[2], ids }; });
  city.water = (d.water || []).map(undelta); city.parks = (d.parks || []).map(undelta); city.rail = (d.rail || []).map(undelta);
  city.places = d.places.map(p => ({ n: [p[0], p[1]], kind: p[2], x: p[3], y: p[4] }));

  head = new Int32Array(n).fill(-1); nxt = new Int32Array(segs * 2); to = new Int32Array(segs * 2);
  len = new Float32Array(segs * 2); wayOf = new Int32Array(segs * 2);
  let e = 0; grid = new Map();
  const add = (a, b, l, w) => { to[e] = b; len[e] = l; wayOf[e] = w; nxt[e] = head[a]; head[a] = e++; };
  const at = new Map();
  city.ways.forEach((w, wi) => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    w.ids.forEach((id, i) => {
      x0 = Math.min(x0, X[id]); x1 = Math.max(x1, X[id]); y0 = Math.min(y0, Y[id]); y1 = Math.max(y1, Y[id]);
      if (w.n >= 0) { let s = at.get(id); if (!s) at.set(id, s = new Set()); s.add(w.n); }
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
  const rank = new Array(city.names.length).fill(9);
  city.ways.forEach(w => { if (w.n >= 0) rank[w.n] = Math.min(rank[w.n], w.c); });
  const seen = new Map();
  for (const [id, s] of at) {
    if (s.size < 2) continue;
    const [a, b] = [...s].sort((p, q) => rank[p] - rank[q] || p - q), k = a + '_' + b, prev = seen.get(k);
    if (prev && prev.some(p => Math.hypot(p.x - X[id], p.y - Y[id]) < 120)) continue;
    const c = { a, b, x: X[id], y: Y[id], r: rank[a] + rank[b] }; city.corners.push(c); prev ? prev.push(c) : seen.set(k, [c]);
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
  city.ways.map((w, i) => [w, i]).filter(([w]) => w.n >= 0).forEach(([w]) => {
    let best = null;
    for (let i = 1; i < w.ids.length; i++) {
      const a = w.ids[i - 1], ang = Math.atan2(Y[w.ids[i]] - Y[a], X[w.ids[i]] - X[a]); let j = i;
      while (j + 1 < w.ids.length) { let d = Math.atan2(Y[w.ids[j + 1]] - Y[w.ids[j]], X[w.ids[j + 1]] - X[w.ids[j]]) - ang; d = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); if (d > 0.16) break; j++; }
      const p = w.ids[i - 1], q = w.ids[j], L = Math.hypot(X[q] - X[p], Y[q] - Y[p]);
      if (!best || L > best.L) best = { L, x: (X[p] + X[q]) / 2, y: (Y[p] + Y[q]) / 2, a: Math.atan2(Y[q] - Y[p], X[q] - X[p]), n: w.n, c: w.c };
    }
    if (best && best.L > 60) { if (best.a > Math.PI / 2) best.a -= Math.PI; if (best.a < -Math.PI / 2) best.a += Math.PI; by.has(w.n) ? by.get(w.n).push(best) : by.set(w.n, [best]); }
  });
  for (const list of by.values()) {
    list.sort((a, b) => b.L - a.L); const keep = [];
    for (const l of list) if (!keep.some(k => Math.hypot(k.x - l.x, k.y - l.y) < 650)) keep.push(l);
    city.labels.push(...keep);
  }
  city.labels.sort((a, b) => a.c - b.c || b.L - a.L);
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

let G, S, P, stamp = 0;
const heap = { k: [], v: [], push(k, v) { const { k: K, v: V } = this; let i = K.length; K.push(k); V.push(v); while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; },
  pop() { const { k: K, v: V } = this, r = V[0], k = K.pop(), v = V.pop(), n = K.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; } return r; } };

// Самый быстрый путь по улицам. Возвращает точки, метры, секунды и повороты.
export function route(A, B) {
  const s = snap(A.x, A.y), g = snap(B.x, B.y); if (!s || !g) return null;
  const n = X.length; if (!G) { G = new Float64Array(n); S = new Int32Array(n); P = new Int32Array(n); }
  stamp++; heap.k.length = heap.v.length = 0;
  const cost = (l, w) => l / (KMH[w.c] / 3.6), h = i => Math.hypot(X[i] - g.x, Y[i] - g.y) / MAX_MS;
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
let FROM; function fromOf(e) { if (!FROM) { FROM = new Int32Array(to.length); for (let a = 0; a < X.length; a++) for (let i = head[a]; i >= 0; i = nxt[i]) FROM[i] = a; } return FROM[e]; }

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
      if (w.n >= 0) name = w.n; last = a; L += l; sec += l / (KMH[w.c] / 3.6);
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

// В Бишкеке адрес называют углом улиц: «Киевская / Манаса».
export function nameAt(x, y) {
  const pl = city.places.find(p => Math.hypot(p.x - x, p.y - y) < 60); if (pl) return pl.n;
  const s = snap(x, y, { named: true, drive: false }); if (!s) return ['Бишкек', 'Бишкек'];
  let best = null; for (const c of city.corners) if (c.a === s.w.n || c.b === s.w.n) { const d = Math.hypot(c.x - x, c.y - y) + c.r * 12; if (!best || d < best.d) best = { d, c }; }
  const A = city.names[s.w.n]; if (!best || best.d > 450) return A;
  const B = city.names[best.c.a === s.w.n ? best.c.b : best.c.a]; return [A[0] + ' / ' + B[0], A[1] + ' / ' + B[1]];
}
const cornerName = c => [0, 1].map(i => city.names[c.a][i] + ' / ' + city.names[c.b][i]);

// Прежние названия, которыми в городе пользуются до сих пор.
const OLD = { 'Жусупа Абдрахманова': 'Советская', 'Байтик Баатыра': 'Советская', 'пр. Чынгыза Айтматова': 'Мира', 'бул. Эркиндик': 'Дзержинского' };
const norm = s => s.toLowerCase().replace(/ё/g, 'е').replace(/ң/g, 'н').replace(/ө/g, 'о').replace(/ү/g, 'у');
export function search(q, lang) {
  const tk = norm(q).split(/[^a-zа-я0-9]+/).filter(w => w.length && !/^(ул|улица|пр|проспект|и|угол|коч|кочосу)$/.test(w)); if (!tk.length) return [];
  const hit = n => { const s = norm(n[0] + ' ' + n[1] + ' ' + n[0].split(' / ').map(p => OLD[p] || '').join(' ')), words = s.split(/[^a-zа-я0-9]+/); return tk.every(t => words.some(w => w.startsWith(t))); };
  const out = city.places.filter(p => hit(p.n)).map(p => ({ kind: p.kind, n: p.n, x: p.x, y: p.y, s: 0 }));
  const streets = new Set();
  city.names.forEach((n, i) => { if (hit(n)) streets.add(i); });
  for (const i of streets) { const c = city.corners.filter(c => c.a === i || c.b === i).sort((p, q) => p.r - q.r || Math.hypot(p.x, p.y) - Math.hypot(q.x, q.y)).slice(0, streets.size > 3 ? 2 : 6); out.push(...c.map(c => ({ kind: 'corner', n: cornerName(c), x: c.x, y: c.y, s: 1 + c.r / 10 }))); }
  if (tk.length > 1) for (const c of city.corners) { const n = cornerName(c); if (hit(n) && !streets.has(c.a) && !streets.has(c.b)) out.push({ kind: 'corner', n, x: c.x, y: c.y, s: 0.5 + c.r / 10 }); }
  return out.sort((a, b) => a.s - b.s).filter((o, i, all) => all.findIndex(p => p.n[lang] === o.n[lang]) === i).slice(0, 14);
}
export function randomSpot(rnd, x = 0, y = 0, rad = 6000) {
  for (let i = 0; i < 60; i++) { const c = city.corners[Math.floor(rnd() * city.corners.length)]; if (c && c.r < 8 && Math.hypot(c.x - x, c.y - y) < rad) { const s = snap(c.x, c.y); if (s && s.d < 5) return { x: Math.round(c.x), y: Math.round(c.y), n: cornerName(c) }; } }
  const p = city.places[Math.floor(rnd() * city.places.length)]; return { x: p.x, y: p.y, n: p.n };
}
