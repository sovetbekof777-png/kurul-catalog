#!/usr/bin/env python3
"""Собирает data/map.json из выгрузок OpenStreetMap (Overpass, `out geom`).

    python3 -I build_map.py ПАПКА_С_JSON ../data

Ожидает файлы main_*.json и small_*.json (улицы), areas.json (парки, вода, рельсы),
b/c_*.json (дома по клеткам) и b/pois.json (кафе, магазины, больницы и другие места).
Пишет map.json, places.json, addr.json и дома плитками b/X_Y.json.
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
TILE = 2000  # сторона плитки с домами, метры
KINDS = ['mall', 'market', 'uni', 'med', 'hotel', 'culture', 'park', 'gov', 'sport', 'school', 'bank', 'fuel', 'food', 'shop', 'pharm', 'faith', 'beauty', 'auto', 'office']
KIND = {
    'shop': {'mall': 'mall', 'department_store': 'mall', 'hairdresser': 'beauty', 'beauty': 'beauty', 'cosmetics': 'beauty', 'massage': 'beauty', 'car': 'auto', 'car_repair': 'auto', 'car_parts': 'auto', 'tyres': 'auto', 'travel_agency': 'office', 'kiosk': None, 'outpost': None, 'vacant': None, 'yes': None, '*': 'shop'},
    'amenity': {'marketplace': 'market', 'university': 'uni', 'college': 'uni', 'hospital': 'med', 'clinic': 'med', 'doctors': 'med', 'dentist': 'med', 'pharmacy': 'pharm', 'theatre': 'culture', 'cinema': 'culture', 'arts_centre': 'culture', 'library': 'culture', 'school': 'school', 'kindergarten': 'school', 'bank': 'bank', 'fuel': 'fuel', 'car_wash': 'auto', 'cafe': 'food', 'restaurant': 'food', 'fast_food': 'food', 'bar': 'food', 'pub': 'food', 'food_court': 'food', 'nightclub': 'culture', 'police': 'gov', 'post_office': 'gov', 'townhall': 'gov', 'courthouse': 'gov', 'public_building': 'gov', 'embassy': 'gov', 'place_of_worship': 'faith'},
    'tourism': {'hotel': 'hotel', 'hostel': 'hotel', 'guest_house': 'hotel', 'apartment': 'hotel', 'museum': 'culture', 'gallery': 'culture', 'attraction': 'culture', 'zoo': 'park'},
    'leisure': {'park': 'park', 'garden': 'park', 'water_park': 'sport', 'sports_centre': 'sport', 'fitness_centre': 'sport', 'stadium': 'sport', 'ice_rink': 'sport', 'sauna': 'beauty'},
    'office': {'government': 'gov', 'diplomatic': 'gov', '*': 'office'},
    'healthcare': {'*': 'med'},
}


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
    s = re.sub(r'\s+', ' ', name.split(';')[0].replace('"', '')).strip()
    for rx, ab in ((r'проспекти(си)?|проспект', 'пр.'), (r'бульвары|бульвар', 'бул.'), (r'переулок', 'пер.')):
        if re.search(r'(?i)\b(' + rx + r')\b', s):
            core = re.sub(r'(?i)\s*\b(' + rx + r'|улица|көчөсү)\b\s*', ' ', s).strip()
            return core + ' ' + ab if ky else ab + ' ' + core
    return re.sub(r'(?i)\s*\b(улица|улицы|ул\.|кочосу|кочо|көчө|көчөсү|көчөcү|көшесі)(?=\s|$)\s*', ' ', s).strip(' -') or s


def kind_of(t):
    for k, m in KIND.items():
        if k in t:
            v = m.get(t[k], m.get('*'))
            if v:
                return v
    return None


def ring(pts, tol):
    """Упрощает замкнутый контур и отбрасывает последнюю точку, равную первой."""
    pts = pts[:-1] if pts[0] == pts[-1] else pts
    if len(pts) < 5:
        return pts
    far = max(range(len(pts)), key=lambda i: math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]))
    return simplify(pts[:far + 1], tol)[:-1] + simplify(pts[far:] + [pts[0]], tol)[:-1]


def street(s):
    """Чистит адрес из карты: «Малдыбаева улица, 9-й микрорайон» → «Малдыбаева улица»."""
    s = re.sub(r'\s+', ' ', s.replace('\u200b', '').split('Данные')[0]).split(';')[0].split(',')[0].strip(' /')
    s = re.sub(r'(?i)^(мкр|микрорайон)\.? (.+)$', r'\2 микрорайон', s)
    s = re.sub(r'\s*(көчөсү|кочосу|көчөс|кочос|кочо)[А-Яа-я/]*$', r' көчөсү', s)
    return s[:1].upper() + s[1:]


LEGAL = r'(?i)[ ,]*(?<![а-яa-z])(осоо|оао|зао|ооо|лтд|ltd|llc|чп|ао)(?![а-яa-z])[ .,]*'


def details(src, dst, pair):
    """Дома плитками, адреса по улицам и места для поиска."""
    dump = lambda o, f: json.dump(o, open(os.path.join(dst, f), 'w'), ensure_ascii=False, separators=(',', ':'))
    low = {k.lower(): v for k, v in pair.items()}
    byky = {v[1].lower(): v for v in pair.values()}
    seen, tiles, streets, same = set(), {}, {}, {}
    for f in sorted(glob.glob(os.path.join(src, 'b', 'c_*.json'))):
        for e in json.load(open(f))['elements']:
            if e['id'] in seen or len(e.get('geometry', [])) < 4:
                continue
            seen.add(e['id'])
            t = e['tags']
            pts = [((p['lon'] - LON0) * MLON, (LAT0 - p['lat']) * MLAT) for p in e['geometry']]
            pts = ring(pts, .7)
            area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1]))) / 2
            x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts)
            y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            no = re.sub(r'\s+', ' ', t.get('addr:housenumber', '')).strip()[:9]
            if area < 22 and not no:
                continue
            ix, iy = math.floor(cx / TILE), math.floor(cy / TILE)
            tile = tiles.setdefault(f'{ix}_{iy}', {'b': [], 'n': []})
            tile['b'].append(delta([(round((p[0] - ix * TILE) * 2), round((p[1] - iy * TILE) * 2)) for p in pts]))
            if no:
                tile['n'] += [no, round(cx - ix * TILE), round(cy - iy * TILE)]
            st = street(t.get('addr:street', ''))
            if no and st:
                n = pair.get(st) or low.get(st.lower()) or byky.get(short(st, True).lower()) or (short(st.translate(KY), False), short(st, True))
                m = re.match(r'^(\d+)-?й?[ -]*(мкр|микрорайон)\.?,?$', n[0])
                n = (f'{m[1]}-й мкр.', f'{m[1]}-кичирайон') if m else (n[0].replace('микрорайон', 'мкр.'), n[1].replace('микрорайон', 'кичирайону').replace('кичи району', 'кичирайону'))
                n = same.setdefault(re.sub(r'[- .]', '', n[0]).lower(), n)
                streets.setdefault(n, []).append((no, round(cx), round(cy)))
    os.makedirs(os.path.join(dst, 'b'), exist_ok=True)
    for f in glob.glob(os.path.join(dst, 'b', '*.json')):
        os.remove(f)
    for k, v in tiles.items():
        dump(v, f'b/{k}.json')
    key = lambda h: (int(re.match(r'\d*', h[0]).group() or 0), h[0])
    dump([[n[0], n[1], sum(([h[0], h[1], h[2]] for h in sorted(hs, key=key)), [])] for n, hs in sorted(streets.items())], 'addr.json')

    out, had = [], set()
    for e in json.load(open(os.path.join(src, 'b', 'pois.json')))['elements']:
        t, c = e['tags'], e.get('center', e)
        k = kind_of(t)
        nm = re.sub(r'\s+', ' ', (t.get('name:ru') or t.get('name') or '').replace('"', '')).strip()
        # Частных лиц («Фамилия А. Б., ЧП») не показываем, форму собственности убираем, фирмы не выдаём за торговые центры.
        firm = re.search(LEGAL, nm)
        if firm and re.search(r'(?i)(?<![а-я])чп(?![а-я])', nm):
            continue
        nm = re.sub(LEGAL, ' ', nm).strip(' ,«»') if firm else nm
        if firm and k == 'mall':
            k = 'office'
        if not k or len(nm) < 2 or len(nm) > 60:
            continue
        x, y = xy(c)
        if (nm.lower(), x // 80, y // 80) in had:
            continue
        had.add((nm.lower(), x // 80, y // 80))
        ky = re.sub(r'\s+', ' ', (t.get('name:ky') or t.get('name') or nm).replace('"', '')).strip()
        ky = re.sub(LEGAL, ' ', ky).strip(' ,«»') or nm
        out.append([nm, 0 if ky == nm else ky, KINDS.index(k), x, y])
    out.sort(key=lambda p: (p[2], math.hypot(p[3], p[4])))
    dump({'kinds': KINDS, 'p': out}, 'places.json')
    kb = lambda pat: sum(os.path.getsize(f) for f in glob.glob(os.path.join(dst, pat))) // 1024
    print(f"{len(seen)} домов, плиток {len(tiles)} ({kb('b/*.json')} КБ), улиц с номерами {len(streets)}, адресов {sum(map(len, streets.values()))} ({kb('addr.json')} КБ), мест {len(out)} ({kb('places.json')} КБ)")
    return sorted(tiles)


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
    pair, full = {}, {}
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
        full[n] = best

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
    tiles = details(src, dst, full)
    dst = os.path.join(dst, 'map.json')
    json.dump({'src': 'osm ' + stamp[:10], 'date': stamp[:10], 'names': names, 'nodes': delta(nodes), 'ways': out, 'water': water, 'parks': parks, 'rail': rail, 'places': places, 'tile': TILE, 'tiles': tiles}, open(dst, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'{len(out)} улиц, {len(nodes)} узлов, {len(names)} названий, парков {len(parks)}, воды {len(water)}, {os.path.getsize(dst) // 1024} КБ, данные от {stamp[:10]}')


if __name__ == '__main__':
    main(*sys.argv[1:3])
