// Своя карта на canvas: дома, улицы, места, маршруты и машины.
// Город рисуется в запас вокруг экрана, поэтому при сдвиге карта едет вместе с пальцем без перерисовки.
import { city, nodeXY, loadTile } from './geo.js';
import { ICONS } from './icons.js';

const FONT = '"Golos Text", system-ui, sans-serif';
const THEMES = {
  light: { ground: '#F6F4F0', park: '#D3E8C3', water: '#AFD7EC', rail: '#CFCAC0', road: ['#FFDF82', '#FFEAAB', '#FFFFFF', '#FFFFFF', '#FFFFFF'], edge: ['#EBBF4C', '#EACB7C', '#DCD7CC', '#DFDBD1', '#E3DFD6'], roof: '#E7E2D8', wall: '#CDC6B8', no: '#8D877A', ink: '#5D594F', halo: '#FFFFFF', place: '#26231B', line: '#17150F', core: '#FFFFFF', back: '#8D8779', glyph: '#FFFFFF' },
  dark: { ground: '#23221E', park: '#2A3A24', water: '#1C3644', rail: '#3B3933', road: ['#6E5D2B', '#57502F', '#4E4B42', '#45423A', '#3D3B34'], edge: ['#161512', '#161512', '#161512', '#191815', '#191815'], roof: '#37352F', wall: '#141311', no: '#7E796D', ink: '#B9B4A7', halo: '#23221E', place: '#F2EFE7', line: '#FFC700', core: '#17150F', back: '#7E796D', glyph: '#23221E' },
};
const TINT = { mall: '#4A74D8', market: '#4A74D8', shop: '#4A74D8', uni: '#8A6BC4', school: '#8A6BC4', culture: '#8A6BC4', sight: '#8A6BC4', faith: '#8A6BC4', med: '#DB4F4A', pharm: '#DB4F4A', hotel: '#A8693F', park: '#46943F', gov: '#77705F', office: '#77705F', bank: '#3E8F86', sport: '#3E8F86', fuel: '#3E8F86', food: '#DB7422', beauty: '#C4588F', auto: '#77705F', air: '#4A74D8', bus: '#4A74D8' };
const FROM = { mall: 0.24, market: 0.24, uni: 0.3, med: 0.4, hotel: 0.42, culture: 0.34, park: 0.24, gov: 0.62, sport: 0.62, school: 0.62, bank: 0.7, fuel: 0.55, food: 0.72, shop: 0.8, pharm: 0.72, faith: 0.5, beauty: 1, auto: 0.95, office: 1 };
const WIDTH = [22, 17, 13, 10, 7], MINPX = [3, 2.4, 1.7, 1.1, 0.7], SHOW = [0, 0, 0, 0.018, 0.05];
// Названия населённых пунктов: город, посёлок, село, хутор. Шрифт и масштабы, между которыми название видно.
const TOWN = [['700 20px ', 0, 0.045], ['600 16px ', 0, 0.12], ['600 13px ', 0.011, 0.22], ['500 12px ', 0.03, 0.3]];
const still = matchMedia('(prefers-reduced-motion: reduce)'), ease = t => 1 - (1 - t) ** 3;
const glyph = {}; const icon = k => glyph[k] ||= new Path2D(ICONS[k] || ICONS.pin);
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); };

// Машины сверху: картинка с мягкой тенью, готовится один раз.
const cars = {};
function carImg(name) {
  if (cars[name]) return cars[name].c; const o = cars[name] = { c: null }, i = new Image();
  i.onload = () => { const c = document.createElement('canvas'); c.width = 310; c.height = 160; const g = c.getContext('2d'); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 16; g.drawImage(i, 20, 20, 270, 120); o.c = c; };
  i.src = `cars/top-${name}.webp`; return null;
}

export class CityMap {
  constructor(host) {
    this.host = host; this.base = document.createElement('canvas'); this.top = document.createElement('canvas'); this.base.className = 'map-base'; this.top.className = 'map-top';
    host.append(this.base, this.top); this.b = this.base.getContext('2d'); this.t = this.top.getContext('2d');
    this.v = { x: 0, y: 0, k: 0.4 }; this.pad = { t: 0, r: 0, b: 0, l: 0 }; this.theme = 'light'; this.lang = 0; this.dirty = true; this.moved = 0; this.scene = () => ({});
    this.prep(); this.gestures();
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(host); this.size();
    const loop = now => {
      requestAnimationFrame(loop); if (!this.W || document.hidden) return; this.fly(now); const v = this.v, l = this.seen, mv = !l || l.x !== v.x || l.y !== v.y || l.k !== v.k || l.pad !== this.pad;
      if (mv) { this.moved = now; this.seen = { x: v.x, y: v.y, k: v.k, pad: this.pad }; }
      this.place(now); if (mv || now - (this.last || 0) > (still.matches ? 900 : 30)) { this.last = now; this.drawTop(now); }
    };
    requestAnimationFrame(loop);
  }
  prep() {
    // Улицы собираем в крупные плитки, чтобы рисовать только видимое.
    const T = 1600, tiles = new Map();
    for (const w of city.ways) {
      const [x0, y0, x1, y1] = w.box, k = Math.floor((x0 + x1) / 2 / T) + ':' + Math.floor((y0 + y1) / 2 / T);
      let t = tiles.get(k); if (!t) tiles.set(k, t = { box: [1e9, 1e9, -1e9, -1e9], p: [0, 1, 2, 3, 4].map(() => null) });
      t.box = [Math.min(t.box[0], x0), Math.min(t.box[1], y0), Math.max(t.box[2], x1), Math.max(t.box[3], y1)];
      const p = t.p[w.c] || (t.p[w.c] = new Path2D()); w.ids.forEach((id, i) => { const [x, y] = nodeXY(id); i ? p.lineTo(x, y) : p.moveTo(x, y); });
    }
    this.tiles = [...tiles.values()]; this.homes = new Map();
    // Страна издалека: большие дороги по сетке, одинаковые отрезки только один раз.
    this.wide = [[0.004, this.rough(200)], [SHOW[3], this.rough(50)]];
    // Озёра, парки и рельсы: у каждого своя рамка, чтобы рисовать только видимое.
    const poly = (f, close) => { const p = new Path2D(), g = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < f.length; i += 2) { const x = f[i], y = f[i + 1]; i ? p.lineTo(x, y) : p.moveTo(x, y); g[0] = Math.min(g[0], x); g[1] = Math.min(g[1], y); g[2] = Math.max(g[2], x); g[3] = Math.max(g[3], y); } if (close) p.closePath(); return { p, box: g, size: Math.max(g[2] - g[0], g[3] - g[1]) }; };
    this.water = city.water.map(f => poly(f, true)); this.parks = city.parks.map(f => poly(f, true)); this.rail = city.rail.map(f => poly(f, false));
    this.lim = city.ways.reduce((l, w) => [Math.min(l[0], w.box[0]), Math.min(l[1], w.box[1]), Math.max(l[2], w.box[2]), Math.max(l[3], w.box[3])], [1e9, 1e9, -1e9, -1e9]);
  }
  rough(g) {
    const B = 60000, out = new Map(), seen = new Set();
    for (const c of [0, 1, 2]) for (const w of city.ways) if (w.c === c) {
      let px, py, pen = null; for (const id of w.ids) {
        const [X, Y] = nodeXY(id), x = Math.round(X / g), y = Math.round(Y / g); if (px === undefined) { px = x; py = y; continue; } if (x === px && y === py) continue;
        const a = px * 131072 + py, b = x * 131072 + y, k = a < b ? a + '_' + b : b + '_' + a;
        if (seen.has(k)) pen = null; else {
          seen.add(k); const i = Math.floor(px * g / B) + ':' + Math.floor(py * g / B); let t = out.get(i); if (!t) out.set(i, t = { box: [1e9, 1e9, -1e9, -1e9], p: [null, null, null, null, null] });
          const p = t.p[c] ||= new Path2D(); if (pen !== p) p.moveTo(px * g, py * g); p.lineTo(x * g, y * g); pen = p; t.box = [Math.min(t.box[0], px * g, x * g), Math.min(t.box[1], py * g, y * g), Math.max(t.box[2], px * g, x * g), Math.max(t.box[3], py * g, y * g)];
        }
        px = x; py = y;
      }
    }
    return [...out.values()];
  }
  // Самый мелкий масштаб: вся страна.
  far() { const l = this.lim; return Math.min(0.014, 0.8 * Math.min((this.W || 400) / (l[2] - l[0]), (this.H || 700) / (l[3] - l[1]))); }
  size() {
    const W = this.host.clientWidth, H = this.host.clientHeight; if (!W || !H) return;
    this.W = W; this.H = H; this.dpr = Math.min(2.5, devicePixelRatio || 1); this.M = Math.round(Math.min(170, Math.max(W, H) * 0.2));
    const set = (c, w, h) => { c.width = Math.round(w * this.dpr); c.height = Math.round(h * this.dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; };
    set(this.base, W + 2 * this.M, H + 2 * this.M); set(this.top, W, H); this.dirty = true; this.seen = null;
  }
  use(theme, lang) { if (theme !== this.theme || lang !== this.lang) { this.theme = theme; this.lang = lang; this.dirty = true; } }
  // Центр видимой части карты, без учёта панели.
  mid() { return [(this.W - this.pad.l - this.pad.r) / 2 + this.pad.l, (this.H - this.pad.t - this.pad.b) / 2 + this.pad.t]; }
  setPad(p) { const o = this.pad; if (o.t === p.t && o.r === p.r && o.b === p.b && o.l === p.l) return false; this.pad = p; return true; }
  px(x, y) { const [cx, cy] = this.mid(); return [cx + (x - this.v.x) * this.v.k, cy + (y - this.v.y) * this.v.k]; }
  world(px, py) { const [cx, cy] = this.mid(); return { x: this.v.x + (px - cx) / this.v.k, y: this.v.y + (py - cy) / this.v.k }; }
  clamp(v) { v.k = Math.max(this.far(), Math.min(1.7, v.k)); v.x = Math.max(this.lim[0], Math.min(this.lim[2], v.x)); v.y = Math.max(this.lim[1], Math.min(this.lim[3], v.y)); return v; }
  go(x, y, k = this.v.k, ms = 600) { const to = this.clamp({ x, y, k }); if (still.matches || !ms) { this.v = to; this.anim = null; return; } this.vel = null; this.anim = { a: { ...this.v }, b: to, s: performance.now(), ms }; }
  frame(pts, w, h, maxK) { const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.min(maxK, w / (x1 - x0 || 1), h / (y1 - y0 || 1)) }; }
  // Справа внизу стоит круглая кнопка, метки под неё не прячем.
  fit(pts, ms = 700, maxK = 0.6) { if (!pts.length || !this.W) return; const f = this.frame(pts, Math.max(60, this.W - this.pad.l - this.pad.r - 124), Math.max(60, this.H - this.pad.t - this.pad.b - 120), maxK); this.go(f.x + 14 / f.k, f.y - 14 / f.k, f.k, ms); }
  fly(now) {
    const a = this.anim; if (a) { const t = ease(Math.max(0, Math.min(1, (now - a.s) / a.ms))); this.v = { x: a.a.x + (a.b.x - a.a.x) * t, y: a.a.y + (a.b.y - a.a.y) * t, k: a.a.k * (a.b.k / a.a.k) ** t }; if (now - a.s >= a.ms) { this.anim = null; this.onRest?.(false); } }
    if (this.vel) { const d = this.vel, f = Math.min(3, (now - (d.at || now)) / 16.7); d.at = now; this.v = this.clamp({ ...this.v, x: this.v.x - d.x * f / this.v.k, y: this.v.y - d.y * f / this.v.k }); d.x *= 0.935 ** f; d.y *= 0.935 ** f; if (Math.hypot(d.x, d.y) < 0.3) { this.vel = null; this.onRest?.(true); } }
  }
  zoom(f, px, py) { const [cx, cy] = this.mid(); px ??= cx; py ??= cy; const w = this.world(px, py), v = this.clamp({ ...this.v, k: this.v.k * f }); this.anim = null; v.x = w.x - (px - cx) / v.k; v.y = w.y - (py - cy) / v.k; this.v = this.clamp(v); }
  zoomTo(f, px, py) { const v = this.v; this.zoom(f, px, py); const to = this.v; this.v = v; this.go(to.x, to.y, to.k, 260); }
  gestures() {
    const el = this.top, P = new Map(); let moved = 0, tap = 0, tapAt = null, trail = [];
    const at = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener('pointerdown', e => { try { el.setPointerCapture(e.pointerId); } catch {} P.set(e.pointerId, at(e)); this.anim = this.vel = null; if (P.size === 1) { moved = 0; trail = []; } else moved = 99; });
    el.addEventListener('pointermove', e => {
      const o = P.get(e.pointerId); if (!o) return; const n = at(e);
      if (P.size === 1) { const dx = n[0] - o[0], dy = n[1] - o[1]; moved += Math.hypot(dx, dy); if (moved > 6) { this.v = this.clamp({ ...this.v, x: this.v.x - dx / this.v.k, y: this.v.y - dy / this.v.k }); this.onDrag?.(); trail.push([e.timeStamp, dx, dy]); if (trail.length > 6) trail.shift(); } P.set(e.pointerId, n); }
      else { const q = [...P].find(([id]) => id !== e.pointerId)[1], d0 = Math.hypot(o[0] - q[0], o[1] - q[1]), d1 = Math.hypot(n[0] - q[0], n[1] - q[1]), m0 = [(o[0] + q[0]) / 2, (o[1] + q[1]) / 2], m1 = [(n[0] + q[0]) / 2, (n[1] + q[1]) / 2]; this.v = { ...this.v, x: this.v.x - (m1[0] - m0[0]) / this.v.k, y: this.v.y - (m1[1] - m0[1]) / this.v.k }; if (d0 > 10) this.zoom(d1 / d0, ...m1); this.onDrag?.(); P.set(e.pointerId, n); }
    });
    const up = e => {
      if (!P.delete(e.pointerId) || P.size) return;
      if (moved <= 6 && e.type === 'pointerup') { const p = at(e); if (e.timeStamp - tap < 300) { clearTimeout(tapAt); this.onDrag?.(); this.zoomTo(1.9, ...p); setTimeout(() => this.onRest?.(true), 290); tap = 0; } else { tap = e.timeStamp; const h = this.hit(...p), w = this.world(...p); tapAt = setTimeout(() => this.onTap?.(h, w), h ? 0 : 230); } return; }
      const r = trail.filter(t => e.timeStamp - t[0] < 90); if (r.length > 1 && !still.matches) { const span = Math.max(16, e.timeStamp - r[0][0]), x = r.reduce((s, t) => s + t[1], 0) / span * 16.7, y = r.reduce((s, t) => s + t[2], 0) / span * 16.7; if (Math.hypot(x, y) > 1.2) { this.vel = { x, y }; return; } }
      this.onRest?.(true);
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    let wt; el.addEventListener('wheel', e => { e.preventDefault(); const p = at(e); this.vel = null; this.zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.0045)), ...p); this.onDrag?.(); clearTimeout(wt); wt = setTimeout(() => this.onRest?.(true), 180); }, { passive: false });
  }
  hit(px, py) { let best = null; for (const o of this.hits || []) { const d = Math.hypot(o.px - px, o.py - py); if (d < 28 && (!best || d < best.d)) best = { d, ...o }; } return best; }

  // Двигаем готовую картинку города, а перерисовываем только когда запас кончился, сменился масштаб или карта остановилась.
  place(now) {
    const [mx, my] = this.mid(), { v, M, W, H, dpr: D } = this; let b = this.bv, s = b ? v.k / b.k : 1, x = 0, y = 0;
    const calc = () => { x = mx + (b.x - v.x) * v.k - s * (b.mx + M); y = my + (b.y - v.y) * v.k - s * (b.my + M); }; if (b) calc();
    const bare = !b || x > 0.5 || y > 0.5 || x + s * (W + 2 * M) < W - 0.5 || y + s * (H + 2 * M) < H - 0.5, rest = now - this.moved > 110;
    if (this.dirty || bare || s < 0.72 || s > 1.45 || (Math.abs(s - 1) > 0.001 && (rest || now - this.drawn > 170))) {
      this.dirty = false; this.drawn = now; b = this.bv = { x: v.x, y: v.y, k: v.k, mx, my }; s = 1;
      this.drawBase(this.b, { x: v.x, y: v.y, k: v.k, ox: mx + M, oy: my + M, w: W + 2 * M, h: H + 2 * M }); calc();
    }
    const tr = `translate(${Math.round(x * D) / D}px,${Math.round(y * D) / D}px)${s === 1 ? '' : ` scale(${s})`}`; if (tr !== this.tr) this.base.style.transform = this.tr = tr;
  }
  // Плитки с домами подгружаются по мере надобности.
  buildings(V, a, z) {
    const out = [], all = this.homes;
    for (const { dir, size: T, keys } of city.tiles) for (let i = Math.floor(a.x / T); i <= Math.floor(z.x / T); i++) for (let j = Math.floor(a.y / T); j <= Math.floor(z.y / T); j++) {
      const n = i + '_' + j, k = dir + n; if (!keys.has(n)) continue; const h = all.get(k);
      if (h === undefined) { all.set(k, null); loadTile(dir, n).then(d => { all.set(k, this.pack(d, i * T, j * T)); this.dirty = true; }).catch(() => setTimeout(() => all.delete(k), 5000)); }
      else if (h) out.push(h);
    }
    return out;
  }
  pack(d, X, Y) {
    const C = 400, parts = new Map();
    for (const f of d.b) {
      let x = X + f[0] / 2, y = Y + f[1] / 2; const k = Math.floor(x / C) + ':' + Math.floor(y / C); let p = parts.get(k); if (!p) parts.set(k, p = { p: new Path2D(), box: [1e9, 1e9, -1e9, -1e9] });
      const g = p.box; p.p.moveTo(x, y); for (let i = 2; ; i += 2) { g[0] = Math.min(g[0], x); g[1] = Math.min(g[1], y); g[2] = Math.max(g[2], x); g[3] = Math.max(g[3], y); if (i >= f.length) break; p.p.lineTo(x += f[i] / 2, y += f[i + 1] / 2); } p.p.closePath();
    }
    const no = []; for (let i = 0; i < d.n.length; i += 3) no.push([d.n[i], X + d.n[i + 1], Y + d.n[i + 2]]); return { parts: [...parts.values()], no };
  }
  drawBase(c, V) {
    const { k, w: W, h: H } = V, C = THEMES[this.theme], D = this.dpr, a = { x: V.x - V.ox / k, y: V.y - V.oy / k }, z = { x: a.x + W / k, y: a.y + H / k }, see = b => b[2] > a.x && b[0] < z.x && b[3] > a.y && b[1] < z.y;
    c.setTransform(D, 0, 0, D, 0, 0); c.fillStyle = C.ground; c.fillRect(0, 0, W, H);
    const world = (dy = 0) => c.setTransform(D * k, 0, 0, D * k, D * (V.ox - V.x * k), D * (V.oy - V.y * k + dy)); world();
    const seen = o => o.size * k > 1.5 && see(o.box);
    c.fillStyle = C.park; for (const o of this.parks) if (seen(o)) c.fill(o.p); c.fillStyle = C.water; for (const o of this.water) if (seen(o)) c.fill(o.p);
    c.lineJoin = c.lineCap = 'round'; if (k > 0.004) { c.strokeStyle = C.rail; c.lineWidth = 1.4 / k; for (const o of this.rail) if (seen(o)) c.stroke(o.p); }
    const tiles = (this.wide.find(w => k < w[0])?.[1] || this.tiles).filter(t => see(t.box)), w = i => Math.max(MINPX[i], WIDTH[i] * k) / k;
    for (let i = 4; i >= 0; i--) if (k >= SHOW[i] && (i < 2 || k > 0.06 * (i - 1))) { c.strokeStyle = C.edge[i]; c.lineWidth = w(i) + (k > 0.3 ? 2 : 1.3) / k; for (const t of tiles) if (t.p[i]) c.stroke(t.p[i]); }
    for (let i = 4; i >= 0; i--) if (k >= SHOW[i]) { c.strokeStyle = C.road[i]; c.lineWidth = w(i); for (const t of tiles) if (t.p[i]) c.stroke(t.p[i]); }
    let homes = [];
    if (k > 0.15) {
      homes = this.buildings(V, a, z); const parts = homes.flatMap(h => h.parts.filter(p => see(p.box))), up = k > 0.34 ? Math.min(5, k * 5) : 0; c.globalAlpha = Math.min(1, (k - 0.13) / 0.08);
      c.fillStyle = C.wall; for (let s = 0; s <= up; s += 1) { world(-s); for (const p of parts) c.fill(p.p); }
      if (!up) { c.strokeStyle = C.wall; c.lineWidth = 0.7 / k; world(); for (const p of parts) c.stroke(p.p); } world(-up); c.fillStyle = C.roof; for (const p of parts) c.fill(p.p); if (up) { c.strokeStyle = C.wall; c.lineWidth = 0.6 / k; for (const p of parts) c.stroke(p.p); } c.globalAlpha = 1;
    }
    this.labels(c, C, V, see, homes);
  }
  labels(c, C, V, see, homes) {
    const D = this.dpr, { k } = V, boxes = [], L = this.lang, px = (x, y) => [V.ox + (x - V.x) * k, V.oy + (y - V.y) * k]; c.setTransform(D, 0, 0, D, 0, 0); c.textBaseline = 'middle'; c.lineJoin = 'round';
    const put = b => { for (const o of boxes) if (b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) return false; boxes.push(b); return true; };
    const poi = (p, n, kind, bold) => {
      const [x, y] = px(p.x, p.y), s = n.length > 26 ? n.slice(0, 24).trim() + '…' : n; c.font = (bold ? '600 13px ' : '500 12px ') + FONT; const tw = c.measureText(s).width / 2 + 4; if (!put([x - tw, y - 11, x + tw, y + 27])) return false;
      c.fillStyle = TINT[kind] || C.ink; c.beginPath(); c.arc(x, y, 9.5, 0, 7); c.fill(); c.lineWidth = 1.5; c.strokeStyle = C.halo; c.stroke(); c.save(); c.translate(x - 5.9, y - 5.9); c.scale(11.8 / 256, 11.8 / 256); c.fillStyle = C.glyph; c.fill(icon(kind)); c.restore();
      c.textAlign = 'center'; c.strokeStyle = C.halo; c.lineWidth = 3.5; c.strokeText(s, x, y + 19); c.fillStyle = C.place; c.fillText(s, x, y + 19); return true;
    };
    c.textAlign = 'center';
    if (!this.quiet) for (const w of city.towns) {
      const [font, a, b] = TOWN[w.r]; if (k < a || k > b || !see([w.x, w.y, w.x, w.y])) continue;
      const [x, y] = px(w.x, w.y); c.font = font + FONT; const hw = c.measureText(w.n[L]).width / 2 + 6; if (!put([x - hw, y - 12, x + hw, y + 12])) continue;
      c.strokeStyle = C.halo; c.lineWidth = 4; c.strokeText(w.n[L], x, y); c.fillStyle = C.place; c.fillText(w.n[L], x, y);
    }
    if (k > 0.03) for (const p of city.places) if (see([p.x, p.y, p.x, p.y])) poi(p, p.n[L], p.kind, true);
    const min = [0.02, 0.035, 0.05, 0.12, 0.2]; let n = 0; c.textAlign = 'center';
    for (const l of city.labels) {
      if (k < min[l.c]) break; if (n > 90) break; if ((l.t && k < 0.3) || !see([l.x, l.y, l.x, l.y])) continue;
      const s = city.names[l.n][L]; c.font = (l.c < 3 ? '500 13px ' : '500 12px ') + FONT; const w = c.measureText(s).width; if (l.L * k < w * (l.c < 3 ? 0.55 : 0.95)) continue;
      const [x, y] = px(l.x, l.y), co = Math.abs(Math.cos(l.a)), si = Math.abs(Math.sin(l.a)), hw = (co * w + si * 14) / 2 + 6, hh = (si * w + co * 14) / 2 + 6; if (!put([x - hw, y - hh, x + hw, y + hh])) continue; n++;
      c.save(); c.translate(x, y); c.rotate(l.a); c.strokeStyle = l.c < 2 && this.theme === 'light' ? C.road[l.c] : C.halo; c.lineWidth = 3.5; c.strokeText(s, 0, 0); c.fillStyle = C.ink; c.fillText(s, 0, 0); c.restore();
    }
    if (k > 0.23 && city.poi) { let m = 0; for (const p of city.poi) { if (k < p.min) continue; if (p.x < V.x - V.ox / k || p.x > V.x + (V.w - V.ox) / k || p.y < V.y - V.oy / k || p.y > V.y + (V.h - V.oy) / k) continue; if (poi(p, p.n[L], p.kind) && ++m > 60) break; } }
    if (k > 0.5) { c.font = '500 11px ' + FONT; c.textAlign = 'center'; c.fillStyle = C.no; const up = Math.min(5, k * 5); for (const h of homes) for (const [s, wx, wy] of h.no) { if (!see([wx, wy, wx, wy])) continue; const [x, y] = px(wx, wy), w = s.length * 3.4 + 2; if (put([x - w, y - up - 7, x + w, y - up + 7])) c.fillText(s, x, y - up); } }
  }
  path(c, r, px, C) {
    const p = r.pts; c.beginPath(); let from = 0; if (r.at) { const [x, y] = px(r.at.x, r.at.y); c.moveTo(x, y); from = r.at.i ?? 2; }
    let lx = 1e9, ly = 0; for (let i = from; i < p.length; i += 2) { const [x, y] = px(p[i], p[i + 1]); if (i > from && i < p.length - 2 && Math.abs(x - lx) + Math.abs(y - ly) < 2) continue; i || r.at ? c.lineTo(x, y) : c.moveTo(x, y); lx = x; ly = y; }
    if (r.thin) { c.setLineDash([1, 8]); c.strokeStyle = r.on ? C.line : C.back; c.lineWidth = r.on ? 4.5 : 3; c.stroke(); c.setLineDash([]); }
    else { c.strokeStyle = C.core; c.lineWidth = 9; c.stroke(); c.strokeStyle = C.line; c.lineWidth = 5; c.stroke(); }
  }
  drawTop(now) {
    const c = this.t, D = this.dpr, s = this.scene(now) || {}, C = THEMES[this.theme], px = (x, y) => this.px(x, y); this.hits = [];
    // Города с кружками подписываем вместе с кружком, а не на самой карте.
    if (!!s.groups !== !!this.quiet) { this.quiet = !!s.groups; this.dirty = true; }
    c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, this.W, this.H); c.lineJoin = c.lineCap = 'round';
    for (const r of s.routes || []) this.path(c, r, px, C);
    if (s.pulse) { const [x, y] = px(s.pulse.x, s.pulse.y); for (let i = 0; i < 3; i++) { const f = still.matches ? 0.3 + i * 0.3 : (now / 3000 + i / 3) % 1; c.beginPath(); c.arc(x, y, 10 + ease(f) * 120, 0, 7); c.fillStyle = `rgba(255,199,0,${0.36 * (1 - f)})`; c.fill(); } }
    if (s.me) { const [x, y] = px(s.me.x, s.me.y); c.beginPath(); c.arc(x, y, 18, 0, 7); c.fillStyle = 'rgba(47,123,246,.18)'; c.fill(); c.beginPath(); c.arc(x, y, 8, 0, 7); c.fillStyle = '#fff'; c.fill(); c.beginPath(); c.arc(x, y, 5.5, 0, 7); c.fillStyle = '#2F7BF6'; c.fill(); }
    for (const o of s.cars || []) { const [x, y] = px(o.x, o.y); if (x < -40 || y < -40 || x > this.W + 40 || y > this.H + 40) continue; this.car(c, x, y, o); if (o.id) this.hits.push({ px: x, py: y, type: 'driver', id: o.id }); }
    if (s.groups) this.groups(c, s.groups.map(g => { const [x, y] = px(g.x, g.y); return { ...g, x, y, r: 15 + Math.min(7, String(g.n).length * 2 + g.n / 12) }; }).filter(g => g.x > -30 && g.y > -30 && g.x < this.W + 30 && g.y < this.H + 30), C);
    for (const p of s.pins || []) { const [x, y] = px(p.x, p.y); this.pin(c, x, y, p, C); if (p.id) this.hits.push({ px: x, py: y - 16, type: 'order', id: p.id }); }
  }
  // Машины одного города, когда карта отдалена: их число, а сверху число заказов, которым нужна машина.
  groups(c, list, C) {
    const box = list.map(g => [g.x - g.r, g.y - g.r, g.x + g.r, g.y + g.r]), night = this.theme === 'dark'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const g of [...list].reverse()) {
      // Подпись снизу, а если место занято, справа или слева от кружка.
      c.font = '600 13px ' + FONT; const w = c.measureText(g.name).width / 2 + 3, R = g.r + w + 2;
      for (const [x, y] of [[g.x, g.y + g.r + 10], [g.x + R, g.y], [g.x - R, g.y]]) { const b = [x - w, y - 9, x + w, y + 8]; if (box.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue; box.push(b); c.lineWidth = 4; c.strokeStyle = C.halo; c.strokeText(g.name, x, y); c.fillStyle = C.place; c.fillText(g.name, x, y); break; }
    }
    for (const g of list) {
      const { x, y, r } = g; this.hits.push({ px: x, py: y, type: 'group', at: g.at });
      c.save(); c.shadowColor = 'rgba(0,0,0,.28)'; c.shadowBlur = 8 * this.dpr; c.shadowOffsetY = 2 * this.dpr; c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#FFC700'; c.fill(); c.restore(); c.lineWidth = 2; c.strokeStyle = '#fff'; c.stroke();
      c.font = '700 15px ' + FONT; c.fillStyle = '#17150F'; c.fillText(g.n, x, y + 0.5);
      if (g.need) { const X = x + r * 0.82, Y = y - r * 0.82; c.beginPath(); c.arc(X, Y, 9.5, 0, 7); c.fillStyle = night ? '#FFFFFF' : '#17150F'; c.fill(); c.strokeStyle = night ? '#17150F' : '#fff'; c.stroke(); c.font = '700 12px ' + FONT; c.fillStyle = night ? '#17150F' : '#FFFFFF'; c.fillText(g.need, X, Y + 0.5); }
    }
  }
  // Булавка повторяет каплю из логотипа.
  pin(c, x, y, p, C) {
    const s = p.small ? 0.62 : 1, dark = p.kind === 'a', night = this.theme === 'dark'; c.save(); c.translate(x, y); c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(0, 1, 7 * s, 2.6 * s, 0, 0, 7); c.fill();
    c.scale(s, s); c.rotate(-Math.PI / 4); c.shadowColor = 'rgba(0,0,0,.28)'; c.shadowBlur = 8 * this.dpr; c.shadowOffsetY = 2 * this.dpr; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -15); c.arc(15, -15, 15, Math.PI, Math.PI / 2 + 2 * Math.PI, false); c.closePath();
    c.fillStyle = !dark ? '#FFC700' : night ? '#F6F5F2' : '#17150F'; c.fill(); c.shadowColor = 'transparent'; c.beginPath(); c.arc(15, -15, 5.2, 0, 7); c.fillStyle = dark && !night ? '#FFFFFF' : '#17150F'; c.fill(); c.restore();
    if (p.label) { c.font = '600 14px ' + FONT; const w = c.measureText(p.label).width + 22, top = y - 74; c.save(); c.shadowColor = 'rgba(0,0,0,.22)'; c.shadowBlur = 10 * this.dpr; c.shadowOffsetY = 2 * this.dpr; const bx = Math.max(8, Math.min(this.W - w - 8, x - w / 2)); rr(c, bx, top, w, 30, 15); c.fillStyle = this.theme === 'dark' ? '#33312C' : '#FFFFFF'; c.fill(); c.restore(); c.fillStyle = this.theme === 'dark' ? '#F5F4F1' : '#17150F'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.label, bx + w / 2, top + 15.5); }
  }
  car(c, x, y, o) {
    const len = Math.max(o.st ? 19 : 24, Math.min(44, 5.4 * this.v.k * 9)) * (o.big ? 1.25 : 1), img = carImg(o.img || 'hatch-white'); c.save(); c.translate(x, y);
    if (o.st) { const r = len * 0.62; if (o.sel) { c.beginPath(); c.arc(0, 0, r + 7, 0, 7); c.fillStyle = 'rgba(255,199,0,.4)'; c.fill(); } c.beginPath(); c.arc(0, 0, r, 0, 7); c.fillStyle = o.st === 'busy' ? '#17150F' : o.st === 'free' ? '#FFC700' : '#B9B4A7'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#fff'; c.stroke(); }
    c.rotate(o.h || 0); if (o.st === 'off') c.globalAlpha = 0.55; const w = len * 310 / 270, h = w * 160 / 310; if (img) c.drawImage(img, -w / 2, -h / 2, w, h); else { c.fillStyle = '#fff'; rr(c, -len / 2, -len / 5, len, len / 2.5, 4); c.fill(); } c.restore();
  }
  // Небольшая картинка маршрута для истории поездок.
  shot(w, h, pts, a, b) {
    const el = document.createElement('canvas'), D = this.dpr; el.width = w * D; el.height = h * D; const c = el.getContext('2d'), P = []; for (let i = 0; i < pts.length; i += 2) P.push({ x: pts[i], y: pts[i + 1] });
    const f = this.frame(P, w - 130, h - 100, 0.5), V = { x: f.x, y: f.y, k: f.k, ox: w / 2, oy: h / 2 + 16, w, h }, px = (x, y) => [V.ox + (x - V.x) * V.k, V.oy + (y - V.y) * V.k]; this.drawBase(c, V); c.setTransform(D, 0, 0, D, 0, 0); c.lineJoin = c.lineCap = 'round'; this.path(c, { pts }, px, THEMES[this.theme]);
    this.pin(c, ...px(a.x, a.y), { kind: 'a' }, THEMES[this.theme]); this.pin(c, ...px(b.x, b.y), { kind: 'b' }, THEMES[this.theme]); return el;
  }
}
