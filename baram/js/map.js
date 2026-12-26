// Своя карта на canvas: сдвиг, щипок, колесо, подписи улиц, машины и маршруты.
import { city, nodeXY } from './geo.js';

const THEMES = {
  light: { ground: '#EFEEEA', park: '#DFE5D3', water: '#C9DADF', rail: '#CFCBC1', road: ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF'], edge: '#D3CFC4', ink: '#5B584F', halo: '#FFFFFF', place: '#2E2B22', line: '#17150F', core: '#FFC700' },
  dark: { ground: '#211F18', park: '#272A1D', water: '#1D2A2E', rail: '#3A372D', road: ['#5A5546', '#514C3E', '#474337', '#3C392F', '#322F27'], edge: '#17150F', ink: '#BDB8A8', halo: '#211F18', place: '#EDEAE0', line: '#17150F', core: '#FFC700' },
};
const WIDTH = [22, 18, 14, 10, 7], MINPX = [2.6, 2.2, 1.5, 1, 0.6], SHOW = [0, 0, 0, 0.022, 0.055];
const still = matchMedia('(prefers-reduced-motion: reduce)');

export class CityMap {
  constructor(host) {
    this.host = host; this.base = document.createElement('canvas'); this.top = document.createElement('canvas'); this.top.className = 'map-top';
    host.append(this.base, this.top); this.b = this.base.getContext('2d'); this.t = this.top.getContext('2d');
    this.v = { x: 0, y: 0, k: 0.09 }; this.pad = { t: 0, r: 0, b: 0, l: 0 }; this.theme = 'light'; this.lang = 0; this.dirty = true; this.scene = () => ({});
    this.prep(); this.gestures();
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(host); this.size();
    const loop = now => { requestAnimationFrame(loop); if (!this.W || document.hidden) return; this.fly(now); if (this.dirty) { this.dirty = false; this.drawBase(); this.last = 0; } if (now - (this.last || 0) > (still.matches ? 900 : 32)) { this.last = now; this.drawTop(now); } };
    requestAnimationFrame(loop);
  }
  prep() {
    // Улицы собираем в крупные плитки, чтобы рисовать только видимое.
    const T = 2200, tiles = new Map();
    for (const w of city.ways) {
      const [x0, y0, x1, y1] = w.box, k = Math.floor((x0 + x1) / 2 / T) + ':' + Math.floor((y0 + y1) / 2 / T);
      let t = tiles.get(k); if (!t) tiles.set(k, t = { box: [1e9, 1e9, -1e9, -1e9], p: [0, 1, 2, 3, 4].map(() => null) });
      t.box = [Math.min(t.box[0], x0), Math.min(t.box[1], y0), Math.max(t.box[2], x1), Math.max(t.box[3], y1)];
      const p = t.p[w.c] || (t.p[w.c] = new Path2D()); w.ids.forEach((id, i) => { const [x, y] = nodeXY(id); i ? p.lineTo(x, y) : p.moveTo(x, y); });
    }
    this.tiles = [...tiles.values()];
    const poly = (list, close) => { const p = new Path2D(); for (const f of list) { for (let i = 0; i < f.length; i += 2) i ? p.lineTo(f[i], f[i + 1]) : p.moveTo(f[i], f[i + 1]); if (close) p.closePath(); } return p; };
    this.water = poly(city.water, true); this.parks = poly(city.parks, true); this.rail = poly(city.rail, false);
    const xs = city.ways.flatMap(w => [w.box[0], w.box[2]]), ys = city.ways.flatMap(w => [w.box[1], w.box[3]]);
    this.lim = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  size() {
    const W = this.host.clientWidth, H = this.host.clientHeight; if (!W || !H) return;
    this.W = W; this.H = H; this.dpr = Math.min(2.5, devicePixelRatio || 1);
    for (const c of [this.base, this.top]) { c.width = Math.round(W * this.dpr); c.height = Math.round(H * this.dpr); c.style.width = W + 'px'; c.style.height = H + 'px'; }
    this.dirty = true;
  }
  use(theme, lang) { if (theme !== this.theme || lang !== this.lang) { this.theme = theme; this.lang = lang; this.dirty = true; } }
  // Центр видимой части карты, без учёта панели.
  mid() { return [(this.W - this.pad.l - this.pad.r) / 2 + this.pad.l, (this.H - this.pad.t - this.pad.b) / 2 + this.pad.t]; }
  setPad(p) { const o = this.pad; if (o.t === p.t && o.r === p.r && o.b === p.b && o.l === p.l) return false; this.pad = p; this.dirty = true; return true; }
  px(x, y) { const [cx, cy] = this.mid(); return [cx + (x - this.v.x) * this.v.k, cy + (y - this.v.y) * this.v.k]; }
  world(px, py) { const [cx, cy] = this.mid(); return { x: this.v.x + (px - cx) / this.v.k, y: this.v.y + (py - cy) / this.v.k }; }
  clamp(v) { v.k = Math.max(0.012, Math.min(1.1, v.k)); v.x = Math.max(this.lim[0], Math.min(this.lim[2], v.x)); v.y = Math.max(this.lim[1], Math.min(this.lim[3], v.y)); return v; }
  go(x, y, k = this.v.k, ms = 550) { const to = this.clamp({ x, y, k }); if (still.matches || !ms) { this.v = to; this.anim = null; this.dirty = true; return; } this.anim = { a: { ...this.v }, b: to, s: performance.now(), ms }; }
  fit(pts, ms = 650, maxK = 0.35) {
    if (!pts.length || !this.W) return; const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const w = Math.max(60, this.W - this.pad.l - this.pad.r - 116), h = Math.max(60, this.H - this.pad.t - this.pad.b - 110);
    this.go((x0 + x1) / 2, (y0 + y1) / 2 - 12 / Math.min(maxK, w / (x1 - x0 || 1), h / (y1 - y0 || 1)), Math.min(maxK, w / (x1 - x0 || 1), h / (y1 - y0 || 1)), ms);
  }
  fly(now) {
    const a = this.anim; if (a) { let t = Math.min(1, (now - a.s) / a.ms); t = t < 0 ? 0 : 1 - (1 - t) ** 3; this.v = { x: a.a.x + (a.b.x - a.a.x) * t, y: a.a.y + (a.b.y - a.a.y) * t, k: a.a.k * (a.b.k / a.a.k) ** t }; this.dirty = true; if (t >= 1) { this.anim = null; this.onRest?.(false); } }
    if (this.vel) { const d = this.vel; this.v.x -= d.x / this.v.k; this.v.y -= d.y / this.v.k; this.clamp(this.v); d.x *= 0.92; d.y *= 0.92; this.dirty = true; if (Math.hypot(d.x, d.y) < 0.4) { this.vel = null; this.onRest?.(true); } }
  }
  zoom(f, px, py) { const [cx, cy] = this.mid(); px ??= cx; py ??= cy; const w = this.world(px, py); this.anim = null; this.v.k *= f; this.clamp(this.v); this.v.x = w.x - (px - cx) / this.v.k; this.v.y = w.y - (py - cy) / this.v.k; this.clamp(this.v); this.dirty = true; }
  gestures() {
    const el = this.top, P = new Map(); let moved = 0, t0 = 0, tap = 0, trail = [];
    const at = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener('pointerdown', e => { try { el.setPointerCapture(e.pointerId); } catch {} P.set(e.pointerId, at(e)); this.anim = this.vel = null; if (P.size === 1) { moved = 0; t0 = e.timeStamp; trail = []; } else moved = 99; });
    el.addEventListener('pointermove', e => {
      const o = P.get(e.pointerId); if (!o) return; const n = at(e);
      if (P.size === 1) { const dx = n[0] - o[0], dy = n[1] - o[1]; moved += Math.hypot(dx, dy); if (moved > 6) { this.v.x -= dx / this.v.k; this.v.y -= dy / this.v.k; this.clamp(this.v); this.dirty = true; this.onDrag?.(); trail.push([e.timeStamp, dx, dy]); if (trail.length > 5) trail.shift(); } P.set(e.pointerId, n); }
      else { const q = [...P].find(([id]) => id !== e.pointerId)[1], d0 = Math.hypot(o[0] - q[0], o[1] - q[1]), d1 = Math.hypot(n[0] - q[0], n[1] - q[1]), m0 = [(o[0] + q[0]) / 2, (o[1] + q[1]) / 2], m1 = [(n[0] + q[0]) / 2, (n[1] + q[1]) / 2]; this.v.x -= (m1[0] - m0[0]) / this.v.k; this.v.y -= (m1[1] - m0[1]) / this.v.k; if (d0 > 10) this.zoom(d1 / d0, ...m1); this.dirty = true; this.onDrag?.(); P.set(e.pointerId, n); }
    });
    const up = e => {
      if (!P.delete(e.pointerId) || P.size) return;
      if (moved <= 6 && e.type === 'pointerup') { const p = at(e); if (e.timeStamp - tap < 300) { this.zoom(1.8, ...p); this.onRest?.(true); tap = 0; } else { tap = e.timeStamp; this.onTap?.(this.hit(...p), this.world(...p)); } return; }
      const r = trail.filter(t => e.timeStamp - t[0] < 90); if (r.length > 1 && !still.matches) { const x = r.reduce((s, t) => s + t[1], 0) / r.length, y = r.reduce((s, t) => s + t[2], 0) / r.length; if (Math.hypot(x, y) > 1.5) { this.vel = { x, y }; return; } }
      this.onRest?.(true);
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    let wt; el.addEventListener('wheel', e => { e.preventDefault(); const p = at(e); this.zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.0045)), ...p); this.onDrag?.(); clearTimeout(wt); wt = setTimeout(() => this.onRest?.(true), 180); }, { passive: false });
  }
  hit(px, py) { let best = null; for (const o of this.hits || []) { const d = Math.hypot(o.px - px, o.py - py); if (d < 26 && (!best || d < best.d)) best = { d, ...o }; } return best; }

  drawBase() {
    const c = this.b, { k } = this.v, C = THEMES[this.theme], [mx, my] = this.mid(), D = this.dpr, W = this.W, H = this.H;
    const a = this.world(0, 0), z = this.world(W, H), see = b => b[2] > a.x && b[0] < z.x && b[3] > a.y && b[1] < z.y;
    c.setTransform(D, 0, 0, D, 0, 0); c.fillStyle = C.ground; c.fillRect(0, 0, W, H);
    c.setTransform(D * k, 0, 0, D * k, D * (mx - this.v.x * k), D * (my - this.v.y * k));
    c.fillStyle = C.park; c.fill(this.parks, 'evenodd'); c.fillStyle = C.water; c.fill(this.water, 'evenodd');
    c.lineJoin = c.lineCap = 'round'; c.strokeStyle = C.rail; c.lineWidth = 1.4 / k; c.stroke(this.rail);
    const tiles = this.tiles.filter(t => see(t.box)), w = i => Math.max(MINPX[i], WIDTH[i] * k) / k;
    for (let i = 4; i >= 0; i--) if (k >= SHOW[i] && k > 0.05 * (i > 2) ) { c.strokeStyle = C.edge; c.lineWidth = w(i) + 1.6 / k; for (const t of tiles) if (t.p[i]) c.stroke(t.p[i]); }
    for (let i = 4; i >= 0; i--) if (k >= SHOW[i]) { c.strokeStyle = C.road[i]; c.lineWidth = w(i); for (const t of tiles) if (t.p[i]) c.stroke(t.p[i]); }
    this.labels(c, C, see);
  }
  labels(c, C, see) {
    const D = this.dpr, k = this.v.k, boxes = []; c.setTransform(D, 0, 0, D, 0, 0); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const free = b => !boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    if (k > 0.026) for (const p of city.places) {
      if (!see([p.x, p.y, p.x, p.y])) continue; const [x, y] = this.px(p.x, p.y), s = p.n[this.lang]; c.font = '500 12.5px Rubik, sans-serif'; const w = c.measureText(s).width / 2 + 4, b = [x - w, y - 7, x + w, y + 23]; if (!free(b)) continue; boxes.push(b);
      c.fillStyle = C.place; c.beginPath(); c.arc(x, y, 3.2, 0, 7); c.fill(); c.strokeStyle = C.halo; c.lineWidth = 3.5; c.strokeText(s, x, y + 14); c.fillText(s, x, y + 14);
    }
    const min = [0.02, 0.035, 0.05, 0.12, 0.2]; let n = 0;
    for (const l of city.labels) {
      if (k < min[l.c]) break; if (n > 60) break; if (!see([l.x, l.y, l.x, l.y])) continue;
      const s = city.names[l.n][this.lang]; c.font = (l.c < 2 ? '500 13px' : '400 12.5px') + ' Rubik, sans-serif'; const w = c.measureText(s).width; if (l.L * k < w * (l.c < 3 ? 0.5 : 0.95)) continue;
      const [x, y] = this.px(l.x, l.y), hw = (Math.abs(Math.cos(l.a)) * w + Math.abs(Math.sin(l.a)) * 14) / 2 + 5, hh = (Math.abs(Math.sin(l.a)) * w + Math.abs(Math.cos(l.a)) * 14) / 2 + 5, b = [x - hw, y - hh, x + hw, y + hh]; if (!free(b)) continue; boxes.push(b); n++;
      c.save(); c.translate(x, y); c.rotate(l.a); c.strokeStyle = C.halo; c.lineWidth = 3.5; c.strokeText(s, 0, 0); c.fillStyle = C.ink; c.fillText(s, 0, 0); c.restore();
    }
  }
  drawTop(now) {
    const c = this.t, D = this.dpr, s = this.scene(now) || {}, C = THEMES[this.theme]; this.hits = [];
    c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, this.W, this.H); c.lineJoin = c.lineCap = 'round';
    for (const r of s.routes || []) {
      const p = r.pts; c.beginPath(); let from = 0; if (r.at) { const [x, y] = this.px(r.at.x, r.at.y); c.moveTo(x, y); from = r.at.i ?? 2; }
      for (let i = from; i < p.length; i += 2) { const [x, y] = this.px(p[i], p[i + 1]); i || r.at ? c.lineTo(x, y) : c.moveTo(x, y); }
      if (r.thin) { c.setLineDash([2, 7]); c.strokeStyle = r.on ? C.line : '#8A867A'; c.lineWidth = r.on ? 3.5 : 2.5; c.stroke(); c.setLineDash([]); }
      else { c.strokeStyle = C.line; c.lineWidth = 9; c.stroke(); c.strokeStyle = C.core; c.lineWidth = 4.5; c.stroke(); }
    }
    if (s.pulse) { const [x, y] = this.px(s.pulse.x, s.pulse.y); for (let i = 0; i < 3; i++) { const f = still.matches ? 0.3 + i * 0.3 : (now / 2600 + i / 3) % 1; c.beginPath(); c.arc(x, y, 14 + f * 105, 0, 7); c.fillStyle = `rgba(255,199,0,${0.34 * (1 - f)})`; c.fill(); c.strokeStyle = `rgba(23,21,15,${0.35 * (1 - f)})`; c.lineWidth = 1.5; c.stroke(); } }
    for (const o of s.cars || []) { const [x, y] = this.px(o.x, o.y); if (x < -40 || y < -40 || x > this.W + 40 || y > this.H + 40) continue; this.car(c, x, y, o); if (o.id) this.hits.push({ px: x, py: y, type: 'driver', id: o.id }); }
    for (const p of s.pins || []) { const [x, y] = this.px(p.x, p.y); this.pin(c, x, y, p); if (p.id) this.hits.push({ px: x, py: y - 16, type: 'order', id: p.id }); }
  }
  // Булавка повторяет каплю из логотипа.
  pin(c, x, y, p) {
    const s = p.small ? 0.62 : 1, dark = p.kind === 'a'; c.save(); c.translate(x, y); c.fillStyle = 'rgba(23,21,15,.22)'; c.beginPath(); c.ellipse(0, 1, 8 * s, 3 * s, 0, 0, 7); c.fill();
    c.scale(s, s); c.rotate(-Math.PI / 4); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -16); c.arc(16, -16, 16, Math.PI, Math.PI / 2 + 2 * Math.PI, false); c.closePath();
    c.fillStyle = dark ? '#17150F' : '#FFC700'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = dark ? '#FFC700' : '#17150F'; c.stroke(); c.beginPath(); c.arc(16, -16, 5.5, 0, 7); c.fillStyle = dark ? '#FFC700' : '#17150F'; c.fill(); c.restore();
  }
  car(c, x, y, o) {
    const s = (o.big ? 1.25 : 1) * Math.max(0.62, Math.min(1.15, 0.55 + this.v.k * 4)); c.save(); c.translate(x, y);
    if (o.sel) { c.beginPath(); c.arc(0, 0, 24, 0, 7); c.fillStyle = 'rgba(255,199,0,.45)'; c.fill(); c.strokeStyle = '#17150F'; c.lineWidth = 2; c.stroke(); }
    c.rotate(o.h || 0); c.scale(s, s); const body = o.kind === 'busy' ? '#17150F' : o.kind === 'off' ? '#A9A599' : '#FFC700', glass = o.kind === 'busy' ? '#FFC700' : '#17150F';
    const rr = (x, y, w, h, r) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); };
    c.fillStyle = 'rgba(23,21,15,.25)'; rr(-14, -6, 30, 16, 6); c.fill(); c.fillStyle = body; rr(-15, -7.5, 30, 15, [5, 6, 6, 5]); c.fill(); c.lineWidth = 1.6; c.strokeStyle = o.kind === 'busy' ? '#fff' : '#17150F'; c.stroke();
    c.fillStyle = glass; rr(2, -5.5, 5, 11, 2); c.fill(); rr(-11, -5, 3.5, 10, 1.5); c.fill(); rr(-5.5, -2.6, 5, 5.2, 1); c.fill(); c.restore();
  }
}
