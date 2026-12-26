#!/usr/bin/env python3
"""Собирает data/map.json из выгрузок OpenStreetMap (Overpass, `out geom`).

    python3 -I build_map.py ПАПКА_С_JSON ../data/map.json

Ожидает файлы main_*.json и small_*.json (улицы) и areas.json (парки, вода, рельсы).
Данные © участники OpenStreetMap, лицензия ODbL.
"""
import collections, glob, json, math, os, re, sys

LAT0, LON0 = 42.8746, 74.6036
MLAT, MLON = 111132, 111320 * math.cos(math.radians(LAT0))
CLASS = {'motorway': 0, 'trunk': 0, 'primary': 1, 'secondary': 2, 'tertiary': 3}
# Популярные места: координаты из OpenStreetMap, короткие названия для кнопок. Порядок важен: первые восемь видны на главном экране.
PLACES = [
    ('ЦУМ Айчурок', 'ЦУМ Айчүрөк', 'shop', 42.8762, 74.6145), ('Ошский базар', 'Ош базары', 'market', 42.8752, 74.5687),
    ('Аэропорт Манас', 'Манас аэропорту', 'air', 43.0542, 74.4694), ('Бишкек Парк', 'Бишкек Парк', 'shop', 42.8746, 74.5904),
    ('Базар Дордой', 'Дордой базары', 'market', 42.9384, 74.6185), ('Площадь Ала-Тоо', 'Ала-Тоо аянты', 'sight', 42.8761, 74.6037),
    ('Азия Молл', 'Азия Молл', 'shop', 42.8557, 74.5850), ('Железнодорожный вокзал', 'Темир жол вокзалы', 'bus', 42.8638, 74.6057),
    ('Филармония', 'Филармония', 'sight', 42.8783, 74.5876), ('Площадь Победы', 'Жеңиш аянты', 'sight', 42.8792, 74.6162),
    ('Аламединский рынок', 'Аламүдүн базары', 'market', 42.8869, 74.6378), ('Рынок Орто-Сай', 'Орто-Сай базары', 'market', 42.8358, 74.6184),
    ('Парк Панфилова', 'Панфилов паркы', 'park', 42.8791, 74.5996), ('Парк Ынтымак', 'Ынтымак паркы', 'park', 42.8305, 74.5883),
    ('Театр оперы и балета', 'Опера жана балет театры', 'sight', 42.8781, 74.6128), ('Цирк', 'Цирк', 'sight', 42.8815, 74.6141),
    ('Стадион Омурзакова', 'Өмүрзаков стадиону', 'sight', 42.8801, 74.5980), ('Университет Манас', 'Манас университети', 'uni', 42.8351, 74.5763),
    ('Восточный автовокзал', 'Чыгыш автобекети', 'bus', 42.8874, 74.6297), ('Новый автовокзал', 'Жаңы автобекет', 'bus', 42.9425, 74.6446),
    ('Национальный госпиталь', 'Улуттук госпиталь', 'med', 42.8711, 74.5973), ('АУЦА', 'АУЦА', 'uni', 42.8112, 74.6271), ('Караван', 'Караван', 'shop', 42.8746, 74.5937),
]
KY = str.maketrans('ңөүҢӨҮ', 'ноуНОУ')


def xy(p):
    return round((p['lon'] - LON0) * MLON), round((LAT0 - p['lat']) * MLAT)


def simplify(pts, tol):
    if len(pts) < 3:
        return pts
    (x0, y0), (x1, y1) = pts[0][:2], pts[-1][:2]
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy)
    best, at = 0, 0
    for i in range(1, len(pts) - 1):
        px, py = pts[i][0] - x0, pts[i][1] - y0
        d = abs(px * dy - py * dx) / L if L else math.hypot(px, py)
        if d > best:
            best, at = d, i
    if best <= tol:
        return [pts[0], pts[-1]]
    return simplify(pts[:at + 1], tol)[:-1] + simplify(pts[at:], tol)


def delta(pts):
    out, x, y = [], 0, 0
    for p in pts:
        out += [p[0] - x, p[1] - y]
        x, y = p[0], p[1]
    return out


def short(name, ky):
    """«проспект Манаса» → «пр. Манаса», «Манас проспекти» → «Манас пр.»"""
    s = re.sub(r'\s+', ' ', name.replace('"', '')).strip()
    for rx, ab in ((r'проспекти(си)?|проспект', 'пр.'), (r'бульвары|бульвар', 'бул.'), (r'переулок', 'пер.')):
        if re.search(r'(?i)\b(' + rx + r')\b', s):
            core = re.sub(r'(?i)\s*\b(' + rx + r')\b\s*', ' ', s).strip()
            return core + ' ' + ab if ky else ab + ' ' + core
    return re.sub(r'(?i)\s*\b(улица|ул\.|көчөсү|көчөcү|көшесі)(?=\s|$)\s*', ' ', s).strip(' -') or s


def main(src, dst):
    ways = {}
    stamp = ''
    for f in sorted(glob.glob(os.path.join(src, 'main_*.json')) + glob.glob(os.path.join(src, 'small_*.json'))):
        d = json.load(open(f))
        stamp = max(stamp, d.get('osm3s', {}).get('timestamp_osm_base', ''))
        for e in d['elements']:
            t = e.get('tags', {})
            if e['type'] == 'way' and t.get('access') not in ('no', 'private') and t.get('motor_vehicle') not in ('no', 'private') and t.get('area') != 'yes':
                ways[e['id']] = e

    # Одна улица часто размечена кусками с разными подписями: сводим к одной паре «русское, кыргызское».
    votes = collections.defaultdict(lambda: (collections.Counter(), collections.Counter()))
    for e in ways.values():
        t = e['tags']
        if t.get('name'):
            if t.get('name:ru'):
                votes[t['name']][0][t['name:ru']] += 1
            if t.get('name:ky'):
                votes[t['name']][1][t['name:ky']] += 1
    pair = {}
    for n, (ru, ky) in votes.items():
        r = short(ru.most_common(1)[0][0], False) if ru else short(n.translate(KY), False)
        k = short(ky.most_common(1)[0][0], True) if ky else short(n, True)
        if re.search('проспект', n) and not k.endswith('пр.') and 'пр.' in r:
            k += ' пр.'
        pair[n] = (r, k)
    byru = {}
    for r, k in pair.values():
        byru.setdefault(r.lower(), collections.Counter())[(r, k)] += 1
    names, nid = [], {}
    for n, (r, k) in pair.items():
        best = byru[r.lower()].most_common(1)[0][0]
        if best not in nid:
            nid[best] = len(names)
            names.append(list(best))
        pair[n] = nid[best]

    use = collections.Counter()
    for e in ways.values():
        use.update(set(e['nodes']))
        use[e['nodes'][0]] += 1
        use[e['nodes'][-1]] += 1
    parent = {}

    def root(a):
        while parent.setdefault(a, a) != a:
            parent[a] = a = parent[parent[a]]
        return a
    for e in ways.values():
        for a in e['nodes'][1:]:
            parent[root(a)] = root(e['nodes'][0])
    size = collections.Counter(root(e['nodes'][0]) for e in ways.values())
    main_root = size.most_common(1)[0][0]

    ids, nodes, out = {}, [], []

    def node(i, p):
        if i not in ids:
            ids[i] = len(nodes)
            nodes.append(p[:2])
        return ids[i]
    order = sorted(ways.values(), key=lambda e: (round(e['geometry'][0]['lat'], 2), e['geometry'][0]['lon']))
    for e in order:
        if root(e['nodes'][0]) != main_root:
            continue
        t = e['tags']
        h = t['highway']
        c = CLASS.get(h.replace('_link', ''), 4)
        if h.endswith('_link'):
            c = min(4, c + 1)
        seq = [(*xy(g), i) for i, g in zip(e['nodes'], e['geometry'])]
        one = t.get('oneway')
        if one == '-1':
            seq.reverse()
        kept, part = [], [seq[0]]
        for p in seq[1:]:
            part.append(p)
            if use[p[2]] > 1 or p is seq[-1]:
                kept += simplify(part, 4)[:-1]
                part = [p]
        kept.append(seq[-1])
        line = []
        for p in kept:
            i = node(p[2], p)
            if not line or line[-1] != i:
                line.append(i)
        if len(line) > 1:
            is_one = one in ('yes', '1', 'true', '-1') or t.get('junction') in ('roundabout', 'circular') or h.startswith('motorway')
            out.append([c, pair.get(t.get('name'), -1), int(is_one), line[0]] + [b - a for a, b in zip(line, line[1:])])

    water, parks, rail = [], [], []
    for e in json.load(open(os.path.join(src, 'areas.json')))['elements']:
        t = e.get('tags', {})
        rings = [e['geometry']] if 'geometry' in e else [m['geometry'] for m in e.get('members', []) if m.get('role') == 'outer' and m.get('geometry')]
        for g in rings:
            pts = [xy(p) for p in g if p]
            if t.get('railway'):
                rail.append(delta(simplify(pts, 5)))
                continue
            if len(pts) < 4 or pts[0] != pts[-1]:
                continue
            area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:]))) / 2
            if area < 2500:
                continue
            mid = len(pts) // 2
            ring = simplify(pts[:mid + 1], 5)[:-1] + simplify(pts[mid:], 5)
            (water if t.get('natural') == 'water' else parks).append(delta(ring))
    places = []
    for r, k, kind, la, lo in PLACES:
        places.append([r, k, kind, *xy({'lat': la, 'lon': lo})])
    json.dump({'src': 'osm ' + stamp[:10], 'date': stamp[:10], 'names': names, 'nodes': delta(nodes), 'ways': out, 'water': water, 'parks': parks, 'rail': rail, 'places': places}, open(dst, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'{len(out)} улиц, {len(nodes)} узлов, {len(names)} названий, парков {len(parks)}, воды {len(water)}, {os.path.getsize(dst) // 1024} КБ, данные от {stamp[:10]}')


main(*sys.argv[1:3])
