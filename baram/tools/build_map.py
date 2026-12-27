#!/usr/bin/env python3
"""Собирает одну карту страны из выгрузок OpenStreetMap (Overpass, `out geom`).

    python3 -I build_map.py ПАПКА ../data/kg

В ПАПКЕ для каждой области из regions.json лежит своя папка (bishkek, chuy, osh,
manas, ik), а в ней roads_*.json (улицы), area_*.json (парки, вода, рельсы),
b_*.json (дома), poi_*.json (места и населённые пункты) и border.json (граница).
Пишет data/kg/map.json, places.json, addr.json и дома плитками: b/X_Y.json по 5 км,
а где застройка плотная, c/X_Y.json по 2,5 км.
Данные © участники OpenStreetMap, лицензия ODbL.
"""
import collections, glob, json, math, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
REGIONS = json.load(open(os.path.join(HERE, 'regions.json')))
# Одна коническая проекция на всю страну: начало в Бишкеке, расстояния верны до десятых долей процента.
# То же самое считает toXY в js/geo.js.
LAT0, LON0, P1, P2, RAD = 42.8746, 74.6036, math.radians(40), math.radians(42.7), 6374000
_tan = lambda a: math.tan(math.pi / 4 + a / 2)
CN = math.log(math.cos(P1) / math.cos(P2)) / math.log(_tan(P2) / _tan(P1))
CF = RAD * math.cos(P1) * _tan(P1) ** CN / CN
RHO0 = CF / _tan(math.radians(LAT0)) ** CN
CLASS = {'motorway': 0, 'trunk': 0, 'primary': 1, 'secondary': 2, 'tertiary': 3}
TILES = ('b', 5000), ('c', 2500)  # папка и сторона плитки с домами, метры
# Эту трассу берём целиком: на перевале она ненадолго выходит в область, которой у нас нет.
THROUGH = ('Бишкек-Ош',)
DENSE = 1500  # больше домов в большой плитке: делим её на четыре
# Во сколько метров «дотягивается» населённый пункт, когда решаем, к какому относится адрес.
REACH = [7000, 3500, 1700, 900]
KY = str.maketrans('ңөүҢӨҮ', 'ноуНОУ')
KINDS = ['mall', 'market', 'uni', 'med', 'hotel', 'culture', 'park', 'gov', 'sport', 'school', 'bank', 'fuel', 'food', 'shop', 'pharm', 'faith', 'beauty', 'auto', 'office']
KIND = {
    'shop': {'mall': 'mall', 'department_store': 'mall', 'hairdresser': 'beauty', 'beauty': 'beauty', 'cosmetics': 'beauty', 'massage': 'beauty', 'car': 'auto', 'car_repair': 'auto', 'car_parts': 'auto', 'tyres': 'auto', 'travel_agency': 'office', 'kiosk': None, 'outpost': None, 'vacant': None, 'yes': None, '*': 'shop'},
    'amenity': {'marketplace': 'market', 'university': 'uni', 'college': 'uni', 'hospital': 'med', 'clinic': 'med', 'doctors': 'med', 'dentist': 'med', 'pharmacy': 'pharm', 'theatre': 'culture', 'cinema': 'culture', 'arts_centre': 'culture', 'library': 'culture', 'school': 'school', 'kindergarten': 'school', 'bank': 'bank', 'fuel': 'fuel', 'car_wash': 'auto', 'cafe': 'food', 'restaurant': 'food', 'fast_food': 'food', 'bar': 'food', 'pub': 'food', 'food_court': 'food', 'nightclub': 'culture', 'police': 'gov', 'post_office': 'gov', 'townhall': 'gov', 'courthouse': 'gov', 'public_building': 'gov', 'embassy': 'gov', 'place_of_worship': 'faith'},
    'tourism': {'hotel': 'hotel', 'hostel': 'hotel', 'guest_house': 'hotel', 'apartment': 'hotel', 'museum': 'culture', 'gallery': 'culture', 'attraction': 'culture', 'zoo': 'park'},
    'leisure': {'park': 'park', 'garden': 'park', 'water_park': 'sport', 'sports_centre': 'sport', 'fitness_centre': 'sport', 'stadium': 'sport', 'ice_rink': 'sport', 'sauna': 'beauty'},
    'office': {'government': 'gov', 'diplomatic': 'gov', '*': 'office'},
    'healthcare': {'*': 'med'},
}


def pos(lat, lon):
    """Широта и долгота в метры: x на восток, y на юг."""
    r, a = CF / _tan(math.radians(lat)) ** CN, CN * math.radians(lon - LON0)
    return r * math.sin(a), r * math.cos(a) - RHO0


def xy(p):
    x, y = pos(p['lat'], p['lon'])
    return round(x), round(y)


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


def load(src, *pats):
    """Все объекты из файлов, без повторов на стыках клеток."""
    out, stamp = {}, ''
    for pat in pats:
        for f in sorted(glob.glob(os.path.join(src, pat))):
            d = json.load(open(f))
            stamp = max(stamp, d.get('osm3s', {}).get('timestamp_osm_base', ''))
            for e in d['elements']:
                out[e['type'], e['id']] = e
    return list(out.values()), stamp


class Border:
    """Граница области растром по 0,002 градуса: быстро отвечает, внутри ли точка."""
    S = .002

    def __init__(self, src):
        f = os.path.join(src, 'border.json')
        self.rows = None
        if not os.path.exists(f):
            return
        self.rows = collections.defaultdict(list)
        for rel in json.load(open(f))['elements']:
            ways = [[(p['lon'], p['lat']) for p in m['geometry']] for m in rel['members'] if m['type'] == 'way' and m['role'] in ('outer', 'inner', '') and m.get('geometry')]
            cross = collections.defaultdict(list)
            for w in ways:
                for (x1, y1), (x2, y2) in zip(w, w[1:]):
                    if y1 == y2:
                        continue
                    if y1 > y2:
                        x1, y1, x2, y2 = x2, y2, x1, y1
                    for r in range(math.ceil(y1 / self.S - .5), math.ceil(y2 / self.S - .5)):
                        cross[r].append(x1 + ((r + .5) * self.S - y1) * (x2 - x1) / (y2 - y1))
            for r, xs in cross.items():
                xs.sort()
                self.rows[r] += list(zip(xs[::2], xs[1::2]))

    def has(self, p):
        return self.rows is None or any(a <= p['lon'] <= b for a, b in self.rows.get(math.floor(p['lat'] / self.S), ()))


def join(ways):
    """Склеивает куски границы или берега в замкнутые кольца."""
    ends, rings, used = collections.defaultdict(list), [], set()
    for i, w in enumerate(ways):
        ends[w[0]].append(i)
        ends[w[-1]].append(i)
    for i, w in enumerate(ways):
        if i in used:
            continue
        used.add(i)
        line = list(w)
        while line[0] != line[-1]:
            nxt = next((j for j in ends[line[-1]] if j not in used), None)
            if nxt is None:
                break
            used.add(nxt)
            v = ways[nxt]
            line += (v if v[0] == line[-1] else v[::-1])[1:]
        if line[0] == line[-1] and len(line) > 3:
            rings.append(line)
    return rings


def area_of(p):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))) / 2


class Towns:
    """Населённые пункты всех областей: название, вес и поиск ближайшего."""

    def __init__(self):
        self.all, self.had, self.memo = [], set(), {}

    def add(self, pois, border, R):
        rank = {'city': 0, 'town': 1, 'village': 2, 'hamlet': 3}
        for e in pois:
            t = e['tags']
            if t.get('place') not in rank or not border.has(e):
                continue
            ru = clean(t.get('name:ru') or t.get('name', '').translate(KY))
            ky = clean(t.get('name:ky') or t.get('name') or ru)
            if not re.search('[а-яА-Я]', ru) or re.search('(?i)парк|заповедник', ru):
                continue
            ky = ky if re.search('[а-яА-ЯңөүҢӨҮ]', ky) else ru
            ru, ky = R.get('rename', {}).get(ru, (ru, ky))
            x, y = xy(e)
            if any((ru, x // 3000 + i, y // 3000 + j) in self.had for i in (-1, 0, 1) for j in (-1, 0, 1)):
                continue
            self.had.add((ru, x // 3000, y // 3000))
            r = rank[t['place']]
            self.all.append([ru, ky, r, x, y] + ([R.get('reach', REACH[0])] if r == 0 else []))

    def hubs(self):
        """Главные города: они первыми в списке, поэтому и на карте подписываются первыми."""
        out = []
        for i, R in enumerate(REGIONS.values()):
            for name, rad in R['towns']:
                c = pos(*R['c'])
                t = min((t for t in self.all if t[0] == name), key=lambda t: (t[2], math.hypot(t[3] - c[0], t[4] - c[1])), default=None)
                if t:
                    out.append([t[0], t[1], t[3], t[4], rad, i])
                else:
                    print('НЕТ В КАРТЕ:', name)
        big = {(h[0], h[2], h[3]): h[4] for h in out}
        self.all.sort(key=lambda t: (t[2], -big.get((t[0], t[3], t[4]), 0), math.hypot(t[3], t[4])))
        self.memo = {}
        return out

    def near(self, x, y):
        k = (x // 250, y // 250)
        if k not in self.memo:
            self.memo[k] = min(range(len(self.all)), key=lambda i: math.hypot(self.all[i][3] - x, self.all[i][4] - y) / (self.all[i][5:] or [REACH[self.all[i][2]]])[0], default=-1)
        return self.memo[k]


def clean(s):
    return re.sub(r'\s+', ' ', re.sub(r'(?i)^(село|айыл|город|посёлок|поселок|шаары)\s+(?!имени)|\s+(айылы|шаары|кыштагы)$', '', s.split(';')[0].replace('"', ''))).strip()


def details(blds, pois, dst, pair, towns):
    """Дома плитками, адреса по улицам и места для поиска."""
    dump = lambda o, f: json.dump(o, open(os.path.join(dst, f), 'w'), ensure_ascii=False, separators=(',', ':'))
    low = {k.lower(): v for k, v in pair.items()}
    byky = {v[1].lower(): v for v in pair.values()}
    homes, streets, same = {}, {}, {}
    for e in blds:
        if len(e.get('geometry', [])) < 4:
            continue
        t = e['tags']
        pts = ring([pos(p['lat'], p['lon']) for p in e['geometry']], .7)
        x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts)
        y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        no = re.sub(r'\s+', ' ', t.get('addr:housenumber', '')).strip()[:9]
        if area_of(pts) < 22 and not no:
            continue
        big = TILES[0][1]
        homes.setdefault((math.floor(cx / big), math.floor(cy / big)), []).append((pts, no, cx, cy))
        st = street(t.get('addr:street', ''))
        if no and st:
            n = pair.get(st) or low.get(st.lower()) or byky.get(short(st, True).lower()) or (short(st.translate(KY), False), short(st, True))
            m = re.match(r'^(\d+)-?й?[ -]*(мкр|микрорайон)\.?,?$', n[0])
            n = (f'{m[1]}-й мкр.', f'{m[1]}-кичирайон') if m else (n[0].replace('микрорайон', 'мкр.'), n[1].replace('микрорайон', 'кичирайону').replace('кичи району', 'кичирайону'))
            n = same.setdefault(re.sub(r'[- .]', '', n[0]).lower(), n)
            streets.setdefault((n, towns.near(cx, cy)), []).append((no, round(cx), round(cy)))
    tiles = {}
    for list_ in homes.values():
        d, T = TILES[len(list_) > DENSE]
        for pts, no, cx, cy in list_:
            ix, iy = math.floor(cx / T), math.floor(cy / T)
            tile = tiles.setdefault((d, f'{ix}_{iy}'), {'b': [], 'n': []})
            tile['b'].append(delta([(round((p[0] - ix * T) * 2), round((p[1] - iy * T) * 2)) for p in pts]))
            if no:
                tile['n'] += [no, round(cx - ix * T), round(cy - iy * T)]
    for d, _ in TILES:
        os.makedirs(os.path.join(dst, d), exist_ok=True)
        for f in glob.glob(os.path.join(dst, d, '*.json')):
            os.remove(f)
    for (d, k), v in tiles.items():
        dump(v, f'{d}/{k}.json')
    key = lambda h: (int(re.match(r'\d*', h[0]).group() or 0), h[0])
    dump([[n[0], n[1], sum(([h[0], h[1], h[2]] for h in sorted(hs, key=key)), [])] for (n, town), hs in sorted(streets.items())], 'addr.json')

    out, had = [], set()
    for e in pois:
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
        if not k or 'lat' not in c or len(nm) < 2 or len(nm) > 60:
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
    big = max((os.path.getsize(f) for f in glob.glob(os.path.join(dst, '[bc]', '*.json'))), default=0) // 1024
    print(f'домов {sum(len(v["b"]) for v in tiles.values())} в {len(tiles)} плитках ({kb("[bc]/*.json")} КБ, крупнейшая {big} КБ), адресов {sum(map(len, streets.values()))}, мест {len(out)}, адреса {kb("addr.json")} КБ, места {kb("places.json")} КБ')
    return [[d, T, sorted(k for e, k in tiles if e == d)] for d, T in TILES]


def main(src, dst):
    os.makedirs(dst, exist_ok=True)
    ways, blds, pois, areas, stamp, towns = {}, {}, {}, {}, '', Towns()
    for rid, R in REGIONS.items():
        box = os.path.join(src, rid)
        border = Border(box)
        raw, st = load(box, 'roads_*.json')
        stamp = max(stamp, st)
        n = len(ways), len(blds), len(pois)
        for e in raw:
            t = e.get('tags', {})
            if e['type'] == 'way' and t.get('access') not in ('no', 'private') and t.get('motor_vehicle') not in ('no', 'private') and t.get('area') != 'yes' and (t.get('name') in THROUGH or any(border.has(p) for p in e['geometry'])):
                ways[e['id']] = e
        for e in load(box, 'b_*.json')[0]:
            if e['type'] == 'way' and e.get('geometry') and border.has(e['geometry'][0]):
                blds[e['id']] = e
        found = [e for e in load(box, 'poi_*.json')[0] if e.get('tags') and 'lat' in e.get('center', e) and border.has(e.get('center', e))]
        pois.update({(e['type'], e['id']): e for e in found})
        towns.add([e for e in found if e['type'] == 'node'], border, R)
        # Мелкие парки и пруды показываем только в столице: в сёлах это лужи и дворы.
        # Озеро может попасть в выгрузки двух областей, поэтому помним обе границы.
        for e in load(box, 'area_*.json')[0]:
            areas.setdefault((e['type'], e['id']), (e, 2500 if rid == 'bishkek' else 12000, []))[2].append(border)
        print(f'{rid}: улиц {len(ways) - n[0]}, домов {len(blds) - n[1]}, мест {len(pois) - n[2]}')
    blds, pois, hubs = list(blds.values()), list(pois.values()), towns.hubs()

    # Где застройка: рядом много домов или жилых улиц. Вне её дорога считается загородной, по ней едут быстрее.
    G, crowd = 250, collections.Counter()
    for e in blds:
        x, y = xy(e['geometry'][0])
        crowd[x // G, y // G] += 1
    for e in ways.values():
        if e['tags']['highway'] in ('residential', 'living_street'):
            for p in e['geometry']:
                x, y = xy(p)
                crowd[x // G, y // G] += 1
    urban = {}

    def rural(seq):
        n = 0
        for x, y, _ in seq:
            c = (x // G, y // G)
            if c not in urban:
                urban[c] = sum(crowd[c[0] + i, c[1] + j] for i in (-1, 0, 1) for j in (-1, 0, 1)) >= 12
            n += urban[c]
        return n < len(seq) * .4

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
    lost = collections.Counter()
    for e in ways.values():
        if root(e['nodes'][0]) != main_root:
            t = towns.near(*xy(e['geometry'][0]))
            lost[towns.all[t][0] if t >= 0 else '?'] += 1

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
        far = rural(seq)
        kept, part = [], [seq[0]]
        for p in seq[1:]:
            part.append(p)
            if use[p[2]] > 1 or p is seq[-1]:
                kept += simplify(part, 9 if far else 4)[:-1]
                part = [p]
        kept.append(seq[-1])
        line = []
        for p in kept:
            i = node(p[2], p)
            if not line or line[-1] != i:
                line.append(i)
        if len(line) > 1:
            is_one = one in ('yes', '1', 'true', '-1') or t.get('junction') in ('roundabout', 'circular') or h.startswith('motorway')
            # Третье число: 1 одностороннее движение, 2 загородная дорога.
            out.append([c, pair.get(t.get('name'), -1), int(is_one) + 2 * far, line[0]] + [b - a for a, b in zip(line, line[1:])])

    water, parks, rail = [], [], []
    for e, small, borders in areas.values():
        t = e.get('tags', {})
        rings = [e['geometry']] if 'geometry' in e else [[{'lon': x, 'lat': y} for x, y in r] for r in join([[(p['lon'], p['lat']) for p in m['geometry']] for m in e.get('members', []) if m.get('role') == 'outer' and m.get('geometry')])]
        for g in rings:
            g = [p for p in g if p]
            if not any(b.has(p) for b in borders for p in g[::max(1, len(g) // 40)]):
                continue
            pts = [xy(p) for p in g]
            if t.get('railway'):
                rail.append(delta(simplify(pts, 5)))
                continue
            if len(pts) < 4 or pts[0] != pts[-1]:
                continue
            size_ = area_of(pts[:-1])
            if size_ < (2500 if t.get('leisure') else small):
                continue
            tol = 5 if size_ < 1e6 else 14
            mid = len(pts) // 2
            (water if t.get('natural') == 'water' else parks).append(delta(simplify(pts[:mid + 1], tol)[:-1] + simplify(pts[mid:], tol)))
    places = [[r, k, kind, *xy({'lat': la, 'lon': lo})] for R in REGIONS.values() for r, k, kind, la, lo in R['places']]
    tiles = details(blds, pois, dst, full, towns)
    f = os.path.join(dst, 'map.json')
    areas = [{'n': R['n'], 'area': R['area'], 'code': R['code'], **({'alias': R['alias']} if 'alias' in R else {})} for R in REGIONS.values()]
    json.dump({'src': 'osm kg ' + stamp[:10], 'date': stamp[:10], 'names': names, 'nodes': delta(nodes), 'ways': out, 'water': water, 'parks': parks, 'rail': rail, 'places': places, 'towns': towns.all, 'hubs': hubs, 'areas': areas, 'tiles': tiles}, open(f, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'{len(out)} улиц, {len(nodes)} узлов, {len(names)} названий, сёл и городов {len(towns.all)}, главных {len(hubs)}, парков {len(parks)}, воды {len(water)}, {os.path.getsize(f) // 1024} КБ, данные от {stamp[:10]}')
    print('не связаны с основной сетью:', lost.most_common(12))


if __name__ == '__main__':
    main(*sys.argv[1:3])
