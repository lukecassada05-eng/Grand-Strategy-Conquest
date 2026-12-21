#!/usr/bin/env python3
"""Put the EU4 1444 provinces onto the game map (public/data/world.json).

The map's provinces come from a MapChart EU4 province map, so there is nearly one map province per EU4
province, but the two are not numbered alike. Each EU4 province is located by its name (Natural Earth
cities and regions, the map's own place names, the historical state centres), then matched to a map
province of the same 1444 owner by the shortest total distance (Hungarian assignment); unowned land
and leftovers are matched the same way among themselves. Matched provinces take the EU4 name,
development, trade good, trade node, owner, cores, claims, religion, culture, centre of trade and HRE
status. Run after tools/build-map.mjs: python3 tools/eu4/apply_map.py
"""
import json, sys, math, os, re, unicodedata, collections
import numpy as np
from scipy.optimize import linear_sum_assignment

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
W = json.load(open(os.path.join(ROOT, 'public/data/world.json')))
# the map as tools/build-map.mjs wrote it is kept in tools/data/eu4/world_base.json, so this can be run again
BASE = os.path.join(ROOT, 'tools/data/eu4/world_base.json')
if W.get('eu4'): W = json.load(open(BASE))
else: json.dump(W, open(BASE, 'w'), ensure_ascii=False, separators=(',', ':'))
E = json.load(open(os.path.join(ROOT, 'tools/data/eu4/provinces.json')))
C = json.load(open(os.path.join(ROOT, 'tools/data/eu4/countries.json')))
TR = str.maketrans({'æ': 'ae', 'Æ': 'Ae', 'ø': 'o', 'Ø': 'O', 'ß': 'ss', 'ð': 'd', 'Ð': 'D', 'þ': 'th', 'Þ': 'Th', 'ł': 'l', 'Ł': 'L', 'đ': 'd', 'Đ': 'D', 'ı': 'i', 'œ': 'oe', 'Œ': 'Oe', "'": '', '’': '', 'ʻ': ''})
def norm(s): s = unicodedata.normalize('NFKD', (s or '').translate(TR)).encode('ascii', 'ignore').decode().lower(); return re.sub(r'[^a-z]', '', s)
def km(a, b):
    return math.hypot((a[0] - b[0]) * math.cos(math.radians((a[1] + b[1]) / 2)), a[1] - b[1]) * 111

land = [p for p in W['provinces'] if p.get('k') == 'l']
byId = {p['id']: p for p in W['provinces']}

# ---------- gazetteer ----------
gaz = collections.defaultdict(list)
def add(name, ll, w, mapspace=False):
    k = norm(name)
    if len(k) >= 3: gaz[k].append((ll[0], ll[1], w, mapspace))
places = json.load(open(os.path.join(ROOT, 'tools/data/ne_10m_populated_places_simple.geojson')))['features']
for f in places:
    pr = f['properties']; ll = f['geometry']['coordinates']
    for n in [pr.get('name'), pr.get('nameascii'), pr.get('namepar')] + (pr.get('namealt') or '').split('|'): add(n, ll, 3)
adm = json.load(open(os.path.join(ROOT, 'tools/data/raw/ne_10m_admin_1.geojson')))['features']
_cc = collections.defaultdict(list)
for f in adm:
    pr = f['properties']
    if pr.get('longitude') is not None: _cc[pr.get('admin')].append((pr['longitude'], pr['latitude']))
for n, L in _cc.items():
    if n: add(n, (sum(x for x, _ in L) / len(L), sum(y for _, y in L) / len(L)), 1.2)
# a few names the gazetteers lack (approximate centres)
EXTRA = {'Macaronesia': (-16.5, 28.3), 'Gran Canaria': (-15.6, 27.95), 'Tenerife': (-16.6, 28.3), 'The Azores': (-27.2, 38.6), 'Madeira': (-16.95, 32.75), 'Cap Verde': (-23.6, 15.1),
  'Western Burgundy': (3.6, 46.9), 'Aegean Archipelago': (25.5, 37.3), 'Yedisan': (30.5, 46.9), 'Southern Transylvania': (24.0, 45.8), 'Västra Götaland': (12.6, 58.2), 'Denmark': (11.0, 55.4),
  'Greater Antilles': (-70.5, 19.0), 'Lucayan Archipelago': (-77.5, 24.5), 'West Cuba': (-82.0, 22.5), 'East Cuba': (-76.5, 20.5), 'Leeward Islands': (-62.0, 17.0), 'Windward Islands': (-61.3, 13.5),
  'Sao Tome': (6.6, 0.3), 'Mascarenes': (57.5, -20.5), 'Indian Ocean Islands': (73.0, 4.0), 'South Atlantic Islands': (-14.4, -16.0), 'Western Sahara': (-13.0, 24.5), 'Central Sahara': (5.0, 23.0),
  'Melanesia': (162.0, -9.0), 'Polynesia': (-173.0, -16.0), 'Eastern Polynesia': (-145.0, -17.0), 'Northern Polynesia': (-160.0, 21.0), 'West Micronesia': (140.0, 9.0), 'East Micronesia': (170.0, 6.0),
  'Fiji': (178.5, -17.5), 'Te Ika a Maui Waho': (175.5, -39.0), 'Te Waipounamu': (170.5, -44.0), 'Greenland': (-45.0, 64.0), 'Gobi': (105.0, 43.0), 'Outer Mongolia': (100.0, 48.0),
  'Pirate Coast': (55.0, 25.0), 'Syrian Desert': (39.5, 33.0), 'Gulf Coast': (49.5, 26.5), 'Kyzylkum': (63.5, 42.0), 'Nogai': (47.0, 45.5), 'Lower Yik': (51.5, 48.0)}
for k, v in EXTRA.items(): add(k, v, 5)

EXTRA.update({'Merv': (61.8, 37.6), 'Baisi Rajya': (82.5, 28.8), 'Chindwin': (94.8, 23.5), 'Shan Hills': (97.5, 21.5), 'Mekong': (105.5, 15.5), 'Timor': (125.5, -9.0), 'West Guangdong': (110.5, 22.0),
  'Tsang': (88.5, 29.2), 'Tannu Uriankhai': (94.5, 51.5), 'Chahar': (114.5, 42.0), 'West Heilongjiangord': (124.0, 52.0), 'Cicigar': (124.0, 47.3), 'Central Heilongjiang': (130.0, 49.5),
  'South Ilin Hala': (128.5, 45.5), 'South Jilin': (126.5, 42.5), 'Hamgyeong': (129.0, 41.5), 'Southern Kyushu': (130.6, 31.8), 'Eastern Chubu': (138.5, 35.8), 'Kolyma': (155.0, 65.0),
  'Sakha': (128.0, 63.0), 'North Ilin Hala': (133.0, 47.5), 'East Heilongjiangord': (135.0, 52.5), 'Central Siberia': (95.0, 60.0), 'Kara': (75.0, 68.0), 'Furdan': (137.0, 47.0), 'Tanjore': (79.1, 10.8),
  'North Telingana': (79.5, 18.8), 'Ningguta': (129.5, 44.3), 'Eastern Mongolia': (112.0, 47.5), 'al-Yamamah': (46.7, 24.5), 'Tay Nguyen': (108.0, 13.5),
  'Cape of Good Hope': (19.5, -33.5), 'Tekrur': (-14.5, 16.0), 'Manding': (-8.5, 12.0), 'Massina': (-4.5, 14.5), 'Jenne': (-4.5, 13.9), 'Upper Volta': (-1.5, 12.5), 'Lower Volta': (-0.5, 8.0),
  'Dendi': (3.5, 12.0), 'West Azbin': (6.5, 18.0), 'South African Plateau': (26.0, -29.0), 'Butua': (28.5, -20.0), 'Ogaden': (44.0, 7.0), 'Hadiya': (38.0, 7.5), 'Lower Nubia': (32.0, 21.5),
  'Madagascar Highlands': (47.0, -19.0), 'Baghena': (-9.0, 16.5), 'East Azbin': (9.5, 18.0), 'Fezzan': (14.0, 26.0), 'Hautes Plains': (2.5, 34.5), 'Kaffa': (36.0, 7.3), 'Damot': (37.0, 10.3),
  'Jubba': (42.5, 1.5), 'Southern Madagascar': (45.5, -23.5), 'Makuana': (38.5, -15.0), 'Shire': (35.2, -16.0), 'Ngonde': (33.8, -9.5), 'Upper Zambezi': (23.5, -15.0), 'Buzinza': (31.5, -3.0),
  'Bunyoro': (31.5, 1.5), 'Kasai': (21.5, -6.0), 'Sankuru': (23.5, -4.0),
  'Dominica': (-61.4, 15.4), 'Leeward Islands': (-62.0, 17.0), 'Windward Islands': (-61.3, 13.5), 'Mixteca': (-97.5, 17.3), 'Gran Chichimeca': (-102.0, 22.5), 'Alta California': (-118.5, 34.5),
  'Columbia River': (-120.5, 46.0), 'Puget Sound': (-122.4, 47.5), 'Colorado Plateau': (-110.5, 37.0), 'Llano Estacado': (-102.5, 34.0), 'Coastal Prairie': (-95.5, 29.5), 'Texas Plains': (-98.0, 31.0),
  'High Plains': (-102.0, 39.0), 'Southern Plains': (-98.0, 35.5), 'Upper Louisiana': (-92.5, 32.5), 'Central Plains': (-96.5, 39.5), 'Lake Superior': (-88.0, 47.0), 'East Florida': (-81.5, 28.5),
  'Overmountain': (-83.5, 36.0), 'Western Kentucky': (-87.5, 37.0), 'Alleghenies': (-79.5, 40.0), 'Delaware Valley': (-75.3, 40.3), 'Hudson Valley': (-73.9, 42.0), 'Lake Champlain': (-73.3, 44.5),
  'Eastern Maine': (-68.0, 45.0), 'Straits of Georgia': (-124.0, 49.5), 'Hecate Strait': (-131.0, 53.5), 'Alaska Panhandle': (-134.5, 57.5), 'Western Alaska': (-158.0, 61.0), 'Lower Acadia': (-63.5, 45.0),
  'Upper Acadia': (-66.5, 47.0), 'Upper Ontario': (-84.0, 49.0), 'James Bay': (-80.0, 52.5), 'Abitibi': (-78.5, 48.5), 'Badlands': (-103.0, 44.0), 'Interior Plateau': (-121.5, 51.0),
  'Upper Missouri': (-108.0, 47.5), 'Red River of the North': (-97.0, 48.0), 'Snake River': (-115.0, 43.5), 'Southern Illinois': (-89.0, 38.0), 'East Yucatan': (-88.5, 19.5), 'Ottawa Valley': (-76.5, 45.8),
  'Guayra': (-54.0, -24.0), 'Southern Chile': (-73.0, -42.0), 'Central Chile': (-71.0, -34.0), 'Neheunken': (-69.0, -40.0), 'Antisuyu': (-72.0, -12.5), 'Ofaie': (-53.0, -21.0),
  'Princeland': (138.0, -34.5), 'Illawara': (150.5, -34.5), 'Papuan Peninsula': (148.0, -9.0), 'Vogelkop Peninsula': (133.0, -1.3), 'Pilbara': (118.5, -21.5), 'Top End': (132.5, -13.0), 'Capricornia': (150.0, -23.5)})
for k, v in list(EXTRA.items()): add(k, v, 5)
for f in adm:
    pr = f['properties']; ll = (pr.get('longitude'), pr.get('latitude'))
    if ll[0] is None: continue
    for n in [pr.get('name'), pr.get('woe_name'), pr.get('gns_name'), pr.get('gn_name')] + (pr.get('name_alt') or '').split('|'): add(n, ll, 2)
# GeoNames cities1000 (via the reverse_geocoder package), with county and region centroids
try:
    import reverse_geocoder
    f = os.path.join(os.path.dirname(reverse_geocoder.__file__), 'rg_cities1000.csv')
    a1 = collections.defaultdict(list); a2 = collections.defaultdict(list)
    for line in open(f, encoding='utf-8').read().splitlines()[1:]:
        lat, lon, name, ad1, ad2, cc = line.split(',')[:6]; ll = (float(lon), float(lat))
        add(name, ll, 1.5); a1[(ad1, cc)].append(ll); a2[(ad2, cc)].append(ll)
    for (n, cc), L in list(a1.items()) + list(a2.items()):
        if n and len(L) >= 2: add(n, (sum(x for x, _ in L) / len(L), sum(y for _, y in L) / len(L)), 2.5)
    for (n, cc), L in a2.items():
        for w in ('County', 'Shire', 'District', 'Province', 'Region', 'Oblast', 'Kreis', 'Landkreis', 'Department'):
            if n.endswith(' ' + w) and len(L) >= 2: add(n[:-len(w) - 1], (sum(x for x, _ in L) / len(L), sum(y for _, y in L) / len(L)), 2.5)
except ImportError:
    print('reverse_geocoder not installed: using Natural Earth only')
strip = re.compile(r'^(north|south|east|west|upper|lower|central|northern|southern|eastern|western|inner|outer|greater|little|new)\s+', re.I)
for p in land:
    add(p['name'], p['ll'], 4, True); add(strip.sub('', re.sub(r' Hinterland$', '', p['name'])), p['ll'], 3, True)
# the map's geometry is a warped world: measure the warp from the map's own place names (each map province
# is named after a real city near it) and apply it to real-world coordinates
from scipy.spatial import cKDTree
src, dsp = [], []
for p in land:
    k = norm(strip.sub('', re.sub(r' Hinterland$', '', p['name'])))
    real = [c for c in gaz.get(k, []) if not c[3] and km(c, p['ll']) < 700]
    if real:
        r = min(real, key=lambda c: km(c, p['ll']))
        src.append((r[0], r[1])); dsp.append((p['ll'][0] - r[0], p['ll'][1] - r[1]))
src = np.array(src); dsp = np.array(dsp); tree = cKDTree(src)
print('warp anchors', len(src))
def warp(x, y):
    if not os.environ.get('WARP'): return (x, y)  # positions stay real-world; tools/eu4/match.py corrects for the map
    d, i = tree.query((x, y), k=8)
    w = 1 / (np.asarray(d) + 0.3) ** 2
    v = (dsp[i] * w[:, None]).sum(0) / w.sum()
    return (x + v[0], y + v[1])
for k, L in gaz.items():
    gaz[k] = [(c[0], c[1], c[2], True) if c[3] else (*warp(c[0], c[1]), c[2], True) for c in L]
stc = re.findall(r"\['([^']+)', (-?[\d.]+), (-?[\d.]+)\]", open(os.path.join(ROOT, 'tools/data/states.mjs'), encoding='utf-8').read())
areaC = {norm(n): warp(float(a), float(b)) for n, a, b in stc}

# owner tag -> our provinces (our tags follow EU4 tags for most realms; else match by country name)
ourByTag = collections.defaultdict(list)
nameToTag = {norm(c['name']): c['tag'] for c in C}
ourTag = {}
eu4Tags = {c['tag']: c for c in C}; ourNames = {norm(n['name']) for n in W['nations']}
for n in W['nations']:
    if norm(n['name']) in nameToTag: ourTag[n['tag']] = nameToTag[norm(n['name'])]
    elif n['tag'] in eu4Tags and norm(eu4Tags[n['tag']]['name'])[:4] == norm(n['name'])[:4]: ourTag[n['tag']] = n['tag']
    else: ourTag[n['tag']] = None
for p in land:
    if p.get('own') and ourTag.get(p['own']): ourByTag[ourTag[p['own']]].append(p)
cent = {t: (sum(p['ll'][0] for p in ps) / len(ps), sum(p['ll'][1] for p in ps) / len(ps)) for t, ps in ourByTag.items()}

# ---------- locate each EU4 province ----------
gkeys = collections.defaultdict(list); ends = collections.defaultdict(list)
for k in gaz: gkeys[k[:3]].append(k); ends[k[-6:]].append(k)
SUFFIX = re.compile(r'(shire|land|ia|en|sk|sko|ovo|stan|abad|pur|garh|nagar)$')
def candidates(name):
    out = []
    for v in [name] + re.split(r'[-/(),]| and ', name):
        out += gaz.get(norm(v), [])
    if out: return out
    # fuzzy: a gazetteer name inside the province name or the reverse (Ayrshire ~ Ayr, Lothian ~ East Lothian)
    k = norm(name); k2 = SUFFIX.sub('', k)
    if len(k2) < 4: return out
    for g in gkeys.get(k2[:3], []):
        if len(g) >= 5 and (g == k2 or (g.startswith(k2) and len(g) - len(k2) <= 3) or (k2.startswith(g) and len(k2) - len(g) <= 3)): out += [(x, y, w * 0.6, m) for x, y, w, m in gaz[g]]
    if not out and len(k) >= 6:
        out = [(x, y, w * 0.5, m) for g in ends.get(k[-6:], []) if g.endswith(k) and g != k for x, y, w, m in gaz[g]]
    return out
CONT = {'Europe': lambda x, y: -32 <= x <= 70 and 27 <= y <= 82, 'Asia': lambda x, y: (25 <= x <= 180 or x <= -168) and -11 <= y <= 82,
        'Africa': lambda x, y: -26 <= x <= 64 and -36 <= y <= 38, 'North America': lambda x, y: -170 <= x <= -50 and 7 <= y <= 84,
        'South America': lambda x, y: -93 <= x <= -30 and -57 <= y <= 14, 'Oceania': lambda x, y: (90 <= x <= 180 or -180 <= x <= -100) and -50 <= y <= 30}
okc = lambda e, q: q is not None and CONT.get(e['cont'], lambda x, y: True)(q[0], q[1])
pos = {}
anchor = set()
named = 0
def locate(e, ref, lim):
    ac = areaC.get(norm(e['area'])); ac = ac if okc(e, ac) else None
    cs = [c for c in candidates(e['name']) if okc(e, c) and (not ac or km(c, ac) < 700)]
    if not cs or not ref: return None
    cs = [c for c in cs if km(c, ref) < lim]
    if not cs: return None
    best = max(cs, key=lambda c: c[2] - km(c, ref) / max(lim, 1))
    return (best[0], best[1])
# pass 1: provinces whose 1444 owner is on the map (reference: the owner's lands)
for e in E:
    ref = cent.get(e['own']) if e['own'] else None
    if ref:
        lim = 250 + max(km(q['ll'], ref) for q in ourByTag[e['own']])
        q = locate(e, ref, lim)
        if q and min(km(q, p['ll']) for p in ourByTag[e['own']]) > 150: q = None
        if q: pos[e['id']] = q; named += 1; anchor.add(e['id'])
# regional centres from pass 1
def centres(key):
    g = collections.defaultdict(list)
    for e in E:
        if e['id'] in pos: g[e[key]].append(pos[e['id']])
    return {k: (sorted(x for x, _ in v)[len(v) // 2], sorted(y for _, y in v)[len(v) // 2]) for k, v in g.items()}
regC, subC = centres('region'), centres('sub')
for e in E:
    k = norm(e['area'])
    if k in areaC and okc(e, areaC[k]): continue
    if k in areaC: del areaC[k]
    ref, lim = (regC[e['region']], 1500) if e['region'] in regC else (subC.get(e['sub']), 4500)
    cs = [c for c in candidates(e['area']) if okc(e, c) and (not ref or km(c, ref) < lim)]
    if cs: areaC[k] = max(cs, key=lambda c: c[2])[:2]
# pass 2: everyone else, near the region (or subcontinent) centre found so far, or the state centre
for e in E:
    if e['id'] in pos: continue
    refs = ((areaC.get(norm(e['area'])), 450),) if norm(e['area']) in areaC else ((regC.get(e['region']), 700), (subC.get(e['sub']), 1200 if not e['own'] else 0))
    for ref, lim in refs:
        q = locate(e, ref, lim) if ref else None
        if q: pos[e['id']] = q; named += 1; anchor.add(e['id']); break
    if e['id'] not in pos and okc(e, areaC.get(norm(e['area']))): pos[e['id']] = areaC[norm(e['area'])]
# nearby EU4 ids in the same region are usually neighbours: borrow their positions
for e in E:
    if e['id'] in pos: continue
    nb = [pos[f['id']] for f in E if f['region'] == e['region'] and abs(f['id'] - e['id']) <= 4 and f['id'] in pos]
    if nb: pos[e['id']] = (sum(x for x, _ in nb) / len(nb), sum(y for _, y in nb) / len(nb))
def mean(g):
    x0 = g[0][0]; xs = [x + 360 if x - x0 < -180 else x - 360 if x - x0 > 180 else x for x, _ in g]
    m = sum(xs) / len(xs); m = m - 360 if m > 180 else m + 360 if m < -180 else m
    return (m, sum(y for _, y in g) / len(g))
for key in ('area', 'region', 'sub', 'cont'):
    groups = collections.defaultdict(list)
    for e in E:
        if e['id'] in pos: groups[e[key]].append(pos[e['id']])
    for e in E:
        if e['id'] not in pos and groups.get(e[key]): pos[e['id']] = mean(groups[e[key]])
print('located', len(pos), 'of', len(E), '| by name', named)

# ---------- assignment ----------
assign = {}  # eu4 id -> our id
if W.get('refGroups'):
    # the map was built from tools/eu4/match.py: each map province belongs to a group of reference shapes
    # holding known EU4 provinces; inside a group that was split, provinces go to parts by geography
    PC = {int(k): tuple(v) for k, v in json.load(open(os.path.join(ROOT, '.build', 'eu4_posc.json'))).items()}
    parts = collections.defaultdict(list)
    for p in land: parts[p['rg']].append(p)
    for g, ids in enumerate(W['refGroups']):
        ps = parts.get(g, [])
        if not ids or not ps: continue
        if len(ids) == 1 and len(ps) == 1: assign[ids[0]] = ps[0]['id']; continue
        M = np.array([[km(PC[i], q['ll']) for q in ps] for i in ids])
        r, c = linear_sum_assignment(M)
        for i, j in zip(r, c): assign[ids[i]] = ps[j]['id']
    # provinces whose group could not be split far enough take the nearest map province nobody has
    freeL = [q for q in land if q['id'] not in set(assign.values())]
    for e in E:
        if e['id'] in assign or not freeL: continue
        q = min(freeL, key=lambda q: km(PC[e['id']], q['ll'])); assign[e['id']] = q['id']; freeL.remove(q)
    print('assigned by group', len(assign), 'of', len(E))
oldOwn = {p['id']: ourTag.get(p.get('own')) for p in land}
LL = np.radians(np.array([p['ll'] for p in land]))
OLD = np.array([oldOwn.get(p['id']) or '' for p in land])
def solve(es, ps, P):
    if not es or W.get('refGroups'): return
    idx = np.array([k for k, p in enumerate(land) if p['id'] not in ps])
    q = np.radians(np.array([P[e['id']] for e in es]))
    lon1, lat1 = q[:, 0:1], q[:, 1:2]; lon2, lat2 = LL[idx, 0][None], LL[idx, 1][None]
    h = np.sin((lat2 - lat1) / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    M = 12742 * np.arcsin(np.sqrt(np.clip(h, 0, 1)))
    # the MapChart 1444 map's owner colours are reliable: a province changes owner only if nothing else fits
    own = np.array([e['own'] or '' for e in es])
    M = M + 2500 * (own[:, None] != OLD[idx][None])
    r, c = linear_sum_assignment(M)
    for i, j in zip(r, c): assign[es[i]['id']] = land[idx[j]]['id']
EI = {e['id']: e for e in E}
# each owner's provinces are shifted so their centre sits on that owner's centre on the map (the map's
# coordinates are warped, so real-world positions are off by up to a few degrees)
mapOf = collections.defaultdict(list)
for p in land:
    if oldOwn.get(p['id']): mapOf[oldOwn[p['id']]].append(p['ll'])
P = dict(pos)
byOwn = collections.defaultdict(list)
for e in E:
    if e['own']: byOwn[e['own']].append(e)
for t, es in byOwn.items():
    if t not in mapOf: continue
    mc = mean(mapOf[t]); ec = mean([pos[e['id']] for e in es])
    dx = (mc[0] - ec[0] + 540) % 360 - 180; dy = mc[1] - ec[1]
    for e in es: P[e['id']] = (((pos[e['id']][0] + dx + 540) % 360) - 180, pos[e['id']][1] + dy)
solve(E, set(), P)
# a second pass: unnamed provinces move to their area's mean, then everything is solved again
land_of = collections.defaultdict(list)
for i, j in assign.items(): land_of[EI[i]['area']].append(byId[j]['ll'])
for e in E:
    if e['id'] not in anchor and land_of.get(e['area']): P[e['id']] = mean(land_of[e['area']])
(W.get('refGroups') or assign.clear()); solve(E, set(), P)
# map tags that never matched an EU4 tag by name take the EU4 owner that most of their provinces received
for rnd in range(2):
    votes = collections.defaultdict(collections.Counter)
    for i, j in assign.items(): votes[byId[j].get('own')][EI[i]['own'] or ''] += 1
    used = set(ourTag.values())
    for t, cnt in votes.items():
        if not t: continue
        best, k = cnt.most_common(1)[0]
        if best and k >= 0.5 * sum(cnt.values()) and (not ourTag.get(t) or (ourTag[t] != best and best not in used)): ourTag[t] = best
    oldOwn = {q['id']: ourTag.get(q.get('own')) for q in land}
    OLD = np.array([oldOwn.get(q['id']) or '' for q in land])
    mapOf = collections.defaultdict(list)
    for q in land:
        if oldOwn.get(q['id']): mapOf[oldOwn[q['id']]].append(q['ll'])
    for t, es in byOwn.items():
        if t not in mapOf: continue
        mc = mean(mapOf[t]); ec = mean([P[e['id']] for e in es])
        dx = (mc[0] - ec[0] + 540) % 360 - 180; dy = mc[1] - ec[1]
        for e in es: P[e['id']] = (((P[e['id']][0] + dx + 540) % 360) - 180, P[e['id']][1] + dy)
    (W.get('refGroups') or assign.clear()); solve(E, set(), P)
# fit each country's real-world layout onto its shape on the map (affine), then solve again
for rnd in range(3):
    for t, es in byOwn.items():
        if len(es) < 5: continue
        X = np.array([[*P[e['id']], 1] for e in es]); Y = np.array([byId[assign[e['id']]]['ll'] for e in es])
        if np.ptp(X[:, 0]) > 180 or np.ptp(Y[:, 0]) > 180: continue
        A, *_ = np.linalg.lstsq(X, Y, rcond=None)
        for e, v in zip(es, X @ A): P[e['id']] = (float(v[0]), float(v[1]))
    (W.get('refGroups') or assign.clear()); solve(E, set(), P)
print('assigned', len(assign), 'of', len(E), '| map provinces left over', len(land) - len(set(assign.values())))
dist = sorted(km(pos[i], byId[j]['ll']) for i, j in assign.items())
print('match distance km: median', round(dist[len(dist) // 2]), 'p90', round(dist[int(len(dist) * 0.9)]), 'p99', round(dist[int(len(dist) * 0.99)]))

# ---------- write the EU4 data onto the map ----------
GOOD = lambda g: None if g in ('', 'Unknown') else g.lower().replace(' ', '_')
REL = {'Catholic': 'catholic', 'Orthodox': 'orthodox', 'Coptic': 'coptic', 'Hussite': 'hussite', 'Sunni': 'sunni', 'Shia': 'shiite', 'Ibadi': 'ibadi', 'Hindu': 'hindu', 'Theravada': 'buddhist', 'Vajrayana': 'buddhist', 'Mahayana': 'buddhist',
       'Confucian': 'confucian', 'Shinto': 'shinto', 'Animist': 'animist', 'Totemist': 'animist', 'Fetishist': 'animist', 'Alcheringa': 'animist', 'Tengri': 'tengri', 'Inti': 'inti', 'Nahuatl': 'nahuatl', 'Mayan': 'mesoamerican', 'Zoroastrian': 'zoroastrian', 'Jewish': 'jewish'}
nodeIdx = {norm(n['id']): i for i, n in enumerate(W['nodes'])}
NODE_ALIAS = {'lubeck': 'lubeck', 'coromandel': 'comorin', 'themoluccas': 'moluccas', 'riodelaplata': 'laplata', 'capeofgoodhope': 'cape', 'congo': 'kongo', 'mississippiriver': 'mississippi', 'chesapeakebay': 'chesapeake', 'gulfofstlawrence': 'stlawrence', 'polynesiantriangle': 'polynesia', 'greatlakes': 'africangreatlakes'}
missingNodes = collections.Counter()
areas = {}
stateNames = []
for e in E:
    j = assign.get(e['id'])
    if j is None: continue
    p = byId[j]
    p['name'] = e['name']; p['eu4'] = e['id']
    p['d'] = [max(1, e['d'][0]), max(1, e['d'][1]), max(1, e['d'][2])]
    g = GOOD(e['g'])
    if g: p['g'] = g
    k = norm(e['node']); k = NODE_ALIAS.get(k, k)
    if k in nodeIdx: p['node'] = nodeIdx[k]
    else: missingNodes[e['node']] += 1
    p['own'] = e['own']; p['cores'] = e['cores']; p['claims'] = e['claims']
    if e['rel']: p['r'] = REL.get(e['rel'], e['rel'].lower())
    p['cul'] = e['cul']; p['cot'] = e['cot'] or 0; p['hre'] = e['hre']
    if e['aut']: p['aut'] = e['aut']
    if e['natives']: p['natives'] = e['natives']
    if e['area'] not in areas: areas[e['area']] = len(stateNames); stateNames.append(e['area'])
    p['sa'] = areas[e['area']]
# map provinces with no EU4 match: wasteland-like filler joined to their nearest matched neighbour's state
fillerN = {}; usedNames = {e['name'] for e in E}
for p in land:
    if p.get('eu4') is None:
        nb = [byId[j] for j in p['adj'] if j in byId and byId[j].get('eu4') is not None]
        nb = nb or sorted([q for q in land if q.get('eu4') is not None], key=lambda q: km(q['ll'], p['ll']))[:1]
        q = nb[0]; p['own'] = None; p['d'] = [1, 1, 1]; p['sa'] = q['sa']; p['node'] = q.get('node', p.get('node')); p['cores'] = []; p['claims'] = []; p['filler'] = True
        # land the EU4 list leaves out (empty frontier): named after the EU4 area it borders
        base = stateNames[q['sa']]; k = fillerN[base] = fillerN.get(base, 0) + 1
        n = k + (1 if base in usedNames else 0); RN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
        p['name'] = base if n == 1 else f"{base} {RN[min(12, n)]}" 
W['stateNames'] = stateNames
W['eu4'] = True
W['eu4map'] = {str(i): j for i, j in assign.items()}
if missingNodes: print('trade nodes without a match:', dict(missingNodes))

# ---------- nations from the 1444 countries list ----------
oldNat = {n['tag']: n for n in W['nations']}
oldByName = {norm(n['name']): n for n in W['nations']}
TECH = {'Anatolian': 'ottoman', 'East African': 'sub_saharan', 'Central African': 'sub_saharan', 'West African': 'sub_saharan', 'South American': 'north_american', 'Aboriginal': 'north_american', 'Polynesian': 'north_american'}
SUBJ = {'Vassal': 'vassal', 'Tributary State': 'tributary', 'Daimyo Vassal': 'daimyo', 'Personal Union': 'union', 'Appanage': 'appanage'}
GOV = {'Monarchy': 'monarchy', 'Republic': 'republic', 'Theocracy': 'theocracy', 'Tribal': 'tribal', 'Native Tribe': 'tribal'}
nations = []
nameTag = {c['name']: c['tag'] for c in C}
for c in C:
    o = oldNat.get(c['tag']) or oldByName.get(norm(c['name'])) or {}
    color = o.get('color') or '#%02x%02x%02x' % tuple((hash(c['tag']) >> s) & 255 for s in (0, 8, 16))
    cap = assign.get(c['capital'])
    if cap is None:
        own = [p for p in land if p.get('own') == c['tag']]; cap = max(own, key=lambda p: sum(p['d']))['id'] if own else None
    if cap is None: continue
    n = {'tag': c['tag'], 'name': c['name'], 'capital': cap, 'color': color, 'rel': REL.get(c['rel'], (c['rel'] or 'animist').lower()), 'gov': GOV.get(c['gov'], 'monarchy'),
         'ruler': c['stats'], 'rn': c['ruler'], 'rank': c['rank'], 'culture': c['culture'], 'techGroup': TECH.get(c['tech'], c['tech'].lower().replace(' ', '_')), 'reforms': c['reforms'],
         'regs': c['regs'], 'ships': c['ships'], 'treasury': c['treasury'], 'prestige': c['prestige'], 'stab': c['stab'], 'native': c['gov'] == 'Native Tribe'}
    if c['hre']: n['hre'] = True
    if c['hre'] == 'Elector': n['elector'] = True
    if c['hre'] == 'Emperor': n['emperor'] = True
    if c['freeCity']: n['freeCity'] = True
    if c['eoc']: n['eoc'] = True
    if c['overlord']: n['overlord'] = nameTag.get(c['overlord'], c['overlord']); n['subjectType'] = SUBJ.get(c['subject'], 'vassal')
    nations.append(n)
tags = {n['tag'] for n in nations}
for p in land:
    if p.get('own') and p['own'] not in tags: p['own'] = None
W['nations'] = nations
# the 1444 diplomatic web: alliances, guarantees, royal marriages, casus belli and truces
D = json.load(open(os.path.join(ROOT, 'tools/data/eu4/diplomacy.json')))
dip = {'alliance': [], 'guarantee': [], 'marriage': [], 'cb': [], 'truce': []}
for r in D['relations']:
    if r['a'] not in tags or r['b'] not in tags: continue
    if r['rel'] == 'alliance': dip['alliance'].append([r['a'], r['b']])
    elif r['rel'] == 'guarantee': dip['guarantee'].append([r['a'], r['b']])
    elif r['rel'] == 'royal_marriage': dip['marriage'].append([r['a'], r['b']])
    elif r['rel'] == 'casus_belli' and r['type'] not in ('cb_core', 'cb_independence_war', 'cb_sengoku', 'cb_daimyo_annex'): dip['cb'].append([r['a'], r['b'], r['type'][3:]])
dip['truce'] = [t for t in D['truces'] if t[0] in tags and t[1] in tags]
W['dip1444'] = dip
# EU4 areas, regions and subcontinents (by map province id) for missions and decisions
geo = {'areas': collections.defaultdict(list), 'regions': collections.defaultdict(list), 'subs': collections.defaultdict(list), 'conts': collections.defaultdict(list)}
for e in E:
    j = assign.get(e['id'])
    if j is None: continue
    if e['area']: geo['areas'][e['area']].append(j)
    if e['region']: geo['regions'][e['region']].append(j)
    if e['sub']: geo['subs'][e['sub']].append(j)
    if e['cont']: geo['conts'][e['cont']].append(j)
W['eu4geo'] = geo
# keep only nodes that are used
json.dump(W, open(os.path.join(ROOT, 'public/data/world.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('nations', len(nations), 'states', len(stateNames))
if os.environ.get('DEBUG'):
    worst = sorted(assign.items(), key=lambda kv: -km(pos[kv[0]], byId[kv[1]]['ll']))[:25]
    EI = {e['id']: e for e in E}
    for i, j in worst: print(EI[i]['name'], EI[i]['own'], EI[i]['area'], pos[i], '->', byId[j]['ll'], round(km(pos[i], byId[j]['ll'])))
if os.environ.get('PROBE'):
    for e in E:
        if e['name'] in os.environ['PROBE'].split(','): print('PROBE', e['name'], e['own'], e['area'], pos.get(e['id']), e['id'] in anchor, '->', byId[assign[e['id']]]['ll'] if e['id'] in assign else None, [c for c in candidates(e['name'])][:4])
if os.environ.get('MISS'):
    m = [e for e in E if e['id'] not in anchor and e['cont'] == os.environ['MISS']]
    print('MISS', len(m), ', '.join(f"{e['name']}({e['area']})" for e in m[:400]))
if os.environ.get('NOANCH'):
    ar = collections.defaultdict(lambda: [0, 0, None])
    for e in E:
        a = ar[e['area']]; a[0] += 1; a[1] += e['id'] in anchor; a[2] = e['cont']
    z = [k for k, v in ar.items() if v[1] == 0]
    print('NOANCH', len(z), 'of', len(ar)); 
    for c in ('Europe', 'Asia', 'Africa', 'North America', 'South America', 'Oceania'): print(c, [k for k in z if ar[k][2] == c and norm(k) not in areaC])
if os.environ.get('AREAQ'):
    for a in os.environ['AREAQ'].split(','):
        es = [e for e in E if e['area'] == a][:1]
        print('AREAQ', a, gaz.get(norm(a)), [okc(es[0], c) for c in gaz.get(norm(a), [])] if es else None, regC.get(es[0]['region']) if es else None)
if os.environ.get('DEBUG'):
    agree = sum(1 for i, j in assign.items() if (oldOwn.get(j) or '') == (EI[i]['own'] or ''))
    print('owner agreement with the MapChart map', agree, 'of', len(assign))
