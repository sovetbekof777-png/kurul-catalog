// Тестовая служба: водители и заказы по всей стране, переходы статусов. Положение машин считается от времени, поэтому все экраны видят одно и то же.
import { route, along, snap, randomSpot, city, hubAt } from './geo.js';

export const SPEED = 12, OFFER_MS = 20000, FEE = 0.1;
export const TARIFFS = { econom: { base: 70, km: 15, min: 2.5, low: 100 }, comfort: { base: 100, km: 20, min: 3.5, low: 150 }, minivan: { base: 150, km: 27, min: 4, low: 220 } };
export const price = (tf, r) => { const c = TARIFFS[tf]; return Math.round(Math.max(c.low, c.base + r.len / 1000 * c.km + r.sec / 60 * c.min) / 10) * 10; };
export const ACTIVE = ['search', 'going', 'waiting', 'trip'];
export const isActive = o => ACTIVE.includes(o.st);
export const dayKey = (ts = Date.now()) => { const d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
// Дальше этого машину к клиенту сами не отправляем, метры по прямой.
export const FAR = 20000;
const rnd = Math.random, choose = a => a[Math.floor(rnd() * a.length)], clone = r => ({ pts: r.pts, len: r.len, sec: r.sec, steps: r.steps });

const W = ['белый', 'ак'], S = ['серебристый', 'күмүш түстүү'], K = ['чёрный', 'кара'], B = ['синий', 'көк'], R = ['красный', 'кызыл'], G = ['серый', 'боз'];
const CREW = [
  ['Азамат', 'Азамат', 'Toyota Camry', W, 'comfort', 4.92], ['Нурлан', 'Нурлан', 'Honda Fit', S, 'econom', 4.81], ['Бакыт', 'Бакыт', 'Toyota Prius', W, 'econom', 4.88], ['Эрлан', 'Эрлан', 'Hyundai Sonata', K, 'comfort', 4.95],
  ['Тимур', 'Тимур', 'Honda Stepwgn', G, 'minivan', 4.79], ['Максат', 'Максат', 'Toyota Corolla', W, 'econom', 4.7], ['Улан', 'Улан', 'Kia K5', G, 'comfort', 4.9], ['Айбек', 'Айбек', 'Honda Fit', B, 'econom', 4.64],
  ['Данияр', 'Данияр', 'Toyota Vitz', R, 'econom', 4.83], ['Руслан', 'Руслан', 'Toyota Alphard', K, 'minivan', 4.93], ['Женишбек', 'Жеңишбек', 'Mazda Demio', S, 'econom', 4.75], ['Сергей', 'Сергей', 'Toyota Prius', G, 'econom', 4.87],
  ['Гульнара', 'Гүлнара', 'Hyundai Accent', W, 'econom', 4.97], ['Кубат', 'Кубат', 'Lexus ES', K, 'comfort', 4.89], ['Эмиль', 'Эмил', 'Daewoo Matiz', W, 'econom', 4.58], ['Чынгыз', 'Чыңгыз', 'Hyundai Starex', S, 'minivan', 4.82],
];
// Остальные машины страны: имя, марка и цвет берём по кругу, чтобы состав был всегда одинаковый.
const NAMES = 'Марат Алмаз Нурбек Самат Кайрат Талант Адиль/Адил Эльдар/Элдар Нургазы Жаныбек Мирбек Арсен Доолот Уланбек Ислам Рустам Алтынбек Санжар Бектур Замир Турат Калыс Аскар Сыймык Денис Мээрим Арген Кылычбек Фархад Темирлан Айдана Омурбек Шерали Болотбек Жылдыз Ринат Тынчтык Эсен'.split(' ').map(n => { const [a, b] = n.split('/'); return [a, b || a]; });
const FLEET = [['Honda Fit', 'econom', S, W, B, R], ['Toyota Corolla', 'econom', W, G, K], ['Hyundai Sonata', 'comfort', W, K, G], ['Toyota Prius', 'econom', W, G, S], ['Honda Stepwgn', 'minivan', W, S, K], ['Toyota Vitz', 'econom', R, S, B], ['Toyota Camry', 'comfort', K, W, G], ['Mazda Demio', 'econom', B, W, S], ['Hyundai Starex', 'minivan', G, W, S], ['Hyundai Accent', 'econom', G, W, K], ['Kia K5', 'comfort', G, W, K]];
const extra = i => { const f = FLEET[i % FLEET.length], [a, b] = NAMES[i % NAMES.length]; return [a, b, f[0], f[2 + i % (f.length - 2)], f[1], 4.6 + (i * 37 % 39) / 100]; };
// Сколько машин в городе: в столице больше всего, в небольшом городе две.
const crewOf = h => h === city.hubs[0] ? 16 : h.rad > 4000 ? 9 : h.rad > 2800 ? 6 : h.rad > 2100 ? 3 : 2;
export const BUSY = 14;
const RIDERS = [['Айгуль', 'Айгүл'], ['Бегимай', 'Бегимай'], ['Анна', 'Анна'], ['Мирлан', 'Мирлан'], ['Салтанат', 'Салтанат'], ['Игорь', 'Игорь'], ['Жибек', 'Жибек'], ['Адилет', 'Адилет'], ['Назгуль', 'Назгүл'], ['Канат', 'Канат'], ['Элина', 'Элина'], ['Болот', 'Болот']];

const gapTo = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), hubOf = p => hubAt(p.x, p.y);
const inHub = (h, wide = 1) => randomSpot(rnd, h.x, h.y, h.rad * wide), xy = p => ({ x: p.x, y: p.y });
// at: место, где человек был последний раз. Там же стоит и его тестовый водитель.
export function seed(old, at) {
  const now = Date.now(), H = city.hubs[0], s = { v: 2, src: city.src, day: dayKey(), no: 1040, drivers: {}, orders: [], me: { online: false, nextOffer: 0 } };
  const list = city.hubs.flatMap((h, k) => Array.from({ length: crewOf(h) }, () => h)); let j = 0;
  list.forEach((h, i) => {
    const c = CREW[i] || extra(j++), id = i ? 'd' + i : 'me', p = i ? xy(inHub(h, 0.75)) : near(at || { x: H.x + 250, y: H.y - 150 }), until = new Date(now + (40 + i * 19 % 330) * 864e5);
    s.drivers[id] = { id, n: [c[0], c[1]], car: c[2], col: c[3], tf: c[4], rating: c[5], votes: 60 + i * 13 % 400, plate: `${city.areas[h.a].code} KG ${100 + (i * 197 + 41) % 899} TST`, x: p.x, y: p.y, rest: now + rnd() * 6e4, on: i > 0 && i % 17 !== 14 && i !== 7, ins: i ? { st: i === 5 || i === 10 || i === 30 ? 'pending' : i === 14 ? 'bad' : 'ok', until: dayKey(+until), sample: true, at: now - i * 36e5 } : { st: 'none' } };
  });
  // Поездки, которые уже были сегодня.
  const midnight = new Date(); midnight.setHours(0, 5, 0, 0);
  const past = (id, at) => { const d = s.drivers[id], o = makeOrder(s, { bot: true, around: hubOf(d), tf: d.tf === 'comfort' && rnd() < 0.5 ? 'econom' : d.tf }); if (!o) return; o.t = { created: at - o.sec * 1000 - 5e5, done: at }; o.st = 'done'; o.driver = id; o.rate = rnd() < 0.7 ? 5 : 4; delete o.route; s.orders.push(o); };
  const done = []; let end = now - 9 * 6e4; for (let i = 0; i < 7 && end > +midnight + 18e5; i++) { done.push(['me', end]); end -= (28 + rnd() * 34) * 6e4; }
  Object.keys(s.drivers).filter((k, i) => i % 5 === 1).forEach((k, i) => { const a = now - (6 + i * 9) * 6e4; if (a > +midnight + 18e5) done.push([k, a]); });
  done.sort((a, b) => a[1] - b[1]).forEach(([k, a]) => past(k, a));
  for (let i = 0; i < BUSY - 2; i++) { const o = makeOrder(s, { bot: true }); if (!o) continue; o.t.created = now - 6e4; s.orders.push(o); const d = nearest(s, o, now)[0]; if (d && i < BUSY - 3) { accept(s, o, d.id, now); if (o.st === 'going' && i % 2 === 0) { o.st = 'trip'; o.t.started = now - o.sec * 1000 / SPEED * (0.15 + 0.05 * i); } } }
  if (old) { // новый день: личное сохраняем, тестовое обновляем
    s.no = Math.max(s.no, old.no); s.drivers.me.ins = old.drivers.me.ins; s.drivers.me.rating = old.drivers.me.rating; s.drivers.me.votes = old.drivers.me.votes;
    s.orders.unshift(...old.orders.filter(o => o.src === 'me' && !isActive(o)));
  }
  return s;
}
const near = ({ x, y }) => { const p = snap(x, y) || { x, y }; return { x: Math.round(p.x), y: Math.round(p.y) }; };
// Тестовые машины подтягиваются туда, где заказывает пассажир: в каждом селе их должно хватать.
export function gather(s, p) {
  const idle = Object.values(s.drivers).filter(d => d.id !== 'me' && d.on && !orderOf(s, d.id)), by = idle.filter(d => gapTo(posOf(s, d), p) < 6000), need = [];
  // Берём из больших городов, чтобы маленькие не остались без машин.
  const spare = () => idle.map(d => [d, hubOf(d).rad]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  for (const tf of ['econom', 'comfort', 'minivan']) if (!by.some(d => d.tf === tf)) need.push(...spare().filter(d => d.tf === tf && !by.includes(d)).slice(0, tf === 'econom' ? 3 : 1));
  need.forEach(d => { const q = randomSpot(rnd, p.x, p.y, 2200); if (q) { Object.assign(d, xy(q), { rest: Date.now() + 8000 + rnd() * 2e4 }); delete d.move; } }); return need.length > 0;
}
// Тестовый водитель стоит там, где человек: по геолокации или где он заказывал последний раз.
export const moveMe = (s, p) => { const m = s.drivers.me; if (!p || orderOf(s, 'me')) return false; Object.assign(m, near(p)); };

export function makeOrder(s, { bot, tf, from, to, note, rider, around, again = 0 }) {
  const kind = tf;
  if (bot) {
    // Чаще всего едут внутри города, иногда в соседний, а где у улиц нет названий, в село рядом. Заказы бывают там, где есть свободная машина, и того же тарифа.
    const who = !around && choose(Object.values(s.drivers).filter(d => d.id !== 'me' && isFree(s, d))), h = around ? hubOf(around) : who ? hubOf(who) : choose(city.hubs), trip = rnd() < 0.12 && city.hubs.find(b => b !== h && gapTo(h, b) < 45000), lo = Math.min(1300, h.rad * 0.55), hi = Math.max(3000, h.rad * 1.45), pl = city.places.filter(p => gapTo(p, h) < h.rad * 1.6), vil = city.towns.filter(p => { const g = gapTo(p, h); return g > h.rad && g < 12000; });
    for (let i = 0; i < 12 && !(from && to); i++) { const a = around && around !== h ? randomSpot(rnd, around.x, around.y, 2200) : inHub(h), village = i > 5 && vil.length > 0, b = village ? choose(vil) : trip ? inHub(trip, 0.6) : pl.length && rnd() < 0.45 ? choose(pl) : inHub(h); if (!a || !b || !b.n || a.n[0] === b.n[0]) continue; const d = gapTo(a, b); if (d > lo && (trip || village || d < hi)) { from = a; to = { x: b.x, y: b.y, n: b.n }; } }
    if (!from) return null; tf ||= who ? (who.tf === 'comfort' && rnd() < 0.5 ? 'econom' : who.tf) : 'econom'; rider = RIDERS[s.no % RIDERS.length];
  }
  const r = route(from, to);
  // Тестовый заказ с большим крюком через горы не нужен, берём другой.
  if (bot && (!r || r.len > Math.max(5000, 2.2 * gapTo(from, to)))) return again < 5 ? makeOrder(s, { bot, tf: kind, around, again: again + 1 }) : null;
  if (!r) return null;
  return { id: 'o' + ++s.no, no: s.no, src: bot ? 'bot' : 'me', rider, tf, from, to, note: note || '', len: r.len, sec: r.sec, price: price(tf, r), route: clone(r), st: 'search', declined: [], t: { created: Date.now() }, hold: bot ? 5000 + rnd() * 8000 : 3500 };
}

export const fits = (d, tf) => d.tf === tf || (d.tf === 'comfort' && tf === 'econom');
export const orderOf = (s, id) => s.orders.find(o => o.driver === id && ['going', 'waiting', 'trip'].includes(o.st));
export const offerFor = (s, id, now = Date.now()) => s.orders.find(o => o.st === 'search' && o.offer?.to === id && o.offer.until > now);
export const isFree = (s, d) => (d.id === 'me' ? s.me.online : d.on) && !orderOf(s, d.id);
const frac = (o, now) => o.st === 'going' ? (now - o.t.accepted) * SPEED / 1000 / o.approach.sec : o.st === 'trip' ? (now - o.t.started) * SPEED / 1000 / o.sec : 1;
export const progress = (o, now = Date.now()) => Math.max(0, Math.min(1, frac(o, now)));
export function posOf(s, d, now = Date.now()) {
  const o = orderOf(s, d.id);
  if (o) { if (o.st === 'going') return along(o.approach, progress(o, now)); if (o.st === 'trip') return along(o.route, progress(o, now)); const e = along(o.approach, 1); return e; }
  if (d.move) return along(d.move, Math.min(1, (now - d.move.at) * SPEED * 0.45 / 1000 / d.move.sec));
  return { x: d.x, y: d.y, h: d.h || 0 };
}
export const nearest = (s, o, now = Date.now()) => Object.values(s.drivers).filter(d => isFree(s, d) && fits(d, o.tf) && !o.declined?.includes(d.id)).map(d => { const p = posOf(s, d, now); return { id: d.id, d: Math.hypot(p.x - o.from.x, p.y - o.from.y), p }; }).filter(c => c.d < FAR).sort((a, b) => a.d - b.d);
export function eta(s, from, tf) { const n = nearest(s, { from, tf }).slice(0, 2).map(c => route(c.p, from)).filter(Boolean).map(r => r.sec); return n.length ? Math.min(...n) : null; }

export function accept(s, o, id, now = Date.now()) {
  const d = s.drivers[id], p = posOf(s, d, now), r = route(p, o.from); if (!r) return false;
  Object.assign(d, { x: Math.round(p.x), y: Math.round(p.y), h: p.h }); delete d.move;
  o.driver = id; o.approach = clone(r); o.st = 'going'; o.t.accepted = now; delete o.offer; return true;
}
export function release(s, o, now = Date.now()) { const d = s.drivers[o.driver]; if (d) { const p = posOf(s, d, now); Object.assign(d, { x: Math.round(p.x), y: Math.round(p.y), h: p.h }); } o.driver = null; }
export function cancel(s, o, by, now = Date.now()) { if (!isActive(o)) return false; if (o.driver) { const id = o.driver; release(s, o, now); o.was = id; } o.st = 'cancelled'; o.by = by; o.t.done = now; delete o.offer; delete o.approach; delete o.route; }
export function arrive(o, now = Date.now()) { o.st = 'waiting'; o.t.arrived = now; }
export function start(o, now = Date.now()) { o.st = 'trip'; o.t.started = now; }
export function finish(s, o, now = Date.now()) { const d = s.drivers[o.driver], e = along(o.route, 1); Object.assign(d, { x: Math.round(e.x), y: Math.round(e.y), h: e.h }); o.st = 'done'; o.t.done = now; delete o.route; delete o.approach; if (o.src === 'bot') o.rate = rnd() < 0.75 ? 5 : 4; if (o.driver === 'me') s.me.nextOffer = now + 5000; }

export function step(s, now = Date.now()) {
  let ch = false; const me = s.drivers.me;
  for (const o of s.orders) {
    if (o.st === 'search') {
      if (o.offer) { if (o.offer.until > now) continue; o.declined.push(o.offer.to); delete o.offer; s.me.nextOffer = now + 6000; ch = true; }
      // Своему водителю на линии заказ предлагаем первым, остальным назначаем сами.
      if (o.src === 'me' && isFree(s, me) && fits(me, o.tf) && gapTo(me, o.from) < FAR && !o.declined.includes('me') && !offerFor(s, 'me', now)) { o.offer = { to: 'me', until: now + OFFER_MS }; ch = true; continue; }
      if (now - o.t.created < o.hold) continue;
      // Не дождался машины и передумал.
      if (o.src === 'bot' && now - o.t.created > 18e4) { cancel(s, o, 'rider', now); ch = true; continue; }
      const c = nearest(s, o, now).find(c => c.id !== 'me'); if (c && accept(s, o, c.id, now)) ch = true;
    } else if (o.driver !== 'me') {
      if (o.st === 'going' && frac(o, now) >= 1) { arrive(o, now); ch = true; }
      else if (o.st === 'waiting' && now - o.t.arrived > (o.src === 'me' ? 6000 : 4000)) { start(o, now); ch = true; }
      else if (o.st === 'trip' && frac(o, now) >= 1) { finish(s, o, now); ch = true; }
    }
  }
  // Тестовый водитель отвечает на сообщения сам.
  for (const o of s.orders) { const m = o.chat?.at(-1); if (m && m.by === 'me' && o.driver && o.driver !== 'me' && ['going', 'waiting', 'trip'].includes(o.st) && now - m.at > 2600) { const L = document.documentElement.lang === 'ky' ? 1 : 0; o.chat.push({ by: 'drv', x: choose([['Хорошо', 'Макул'], ['Понял, спасибо', 'Түшүндүм, рахмат'], ['Принято', 'Болуптур']])[L], at: now }); ch = true; } }
  const bots = s.orders.filter(o => o.src === 'bot' && isActive(o) && o.driver !== 'me').length;
  if (s.me.online && isFree(s, me) && now > (s.me.nextOffer || 0) && !offerFor(s, 'me', now) && !s.orders.some(o => o.src === 'me' && o.st === 'search')) {
    const o = makeOrder(s, { bot: true, tf: rnd() < 0.5 ? 'comfort' : 'econom', around: me }); if (o) { o.offer = { to: 'me', until: now + OFFER_MS }; s.orders.push(o); ch = true; }
  } else if (bots < BUSY && now > (s.nextBot || 0)) { const o = makeOrder(s, { bot: true }); if (o) s.orders.push(o); s.nextBot = now + 2500 + rnd() * 3500; ch = true; }
  for (const d of Object.values(s.drivers)) {
    if (d.id === 'me' || !d.on || orderOf(s, d.id)) continue;
    if (d.move) { if ((now - d.move.at) * SPEED * 0.45 / 1000 >= d.move.sec) { const e = along(d.move, 1); Object.assign(d, { x: Math.round(e.x), y: Math.round(e.y), h: e.h, rest: now + 15000 + rnd() * 60000 }); delete d.move; ch = true; } }
    else if (now > (d.rest || 0)) { const h = hubOf(d), q = gapTo(d, h) > 15000 ? 0.98 : 0.7, p = randomSpot(rnd, h.x + (d.x - h.x) * q, h.y + (d.y - h.y) * q, 2200), r = p && route(d, p); d.rest = now + 9000; if (r && r.len > 200) d.move = { pts: r.pts, sec: r.sec, at: now }; ch = true; }
  }
  const old = s.orders.filter(o => !isActive(o) && o.src === 'bot' && o.driver !== 'me'); if (old.length > 60) { const kill = new Set(old.slice(0, old.length - 60).map(o => o.id)); s.orders = s.orders.filter(o => !kill.has(o.id)); ch = true; }
  return ch;
}
export const doneToday = (s, id) => { const k = dayKey(); return s.orders.filter(o => o.driver === id && o.st === 'done' && dayKey(o.t.done) === k); };
