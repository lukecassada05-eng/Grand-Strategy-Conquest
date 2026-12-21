#!/usr/bin/env python3
"""Real-world position of every EU4 1444 province, from its name (no map needed).

Names are looked up in Natural Earth places and regions and GeoNames cities (with their county and region
centres), plus a short list of area names the gazetteers lack. Each EU4 area's provinces lie together, so a
province takes the candidate place nearest its area's centre, the centre being the densest cluster of its
provinces' candidates (or the area's own name). Provinces with no usable name take their area's centre.

Output: .build/eu4_pos.json {"pos": {eu4 id: [lon, lat]}, "named": [eu4 ids placed by their own name]}
"""
import json, math, os, re, unicodedata, collections
import numpy as np
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
E = json.load(open(os.path.join(ROOT, 'tools/data/eu4/provinces.json')))
TR = str.maketrans({'æ': 'ae', 'Æ': 'Ae', 'ø': 'o', 'Ø': 'O', 'ß': 'ss', 'ð': 'd', 'Ð': 'D', 'þ': 'th', 'Þ': 'Th', 'ł': 'l', 'Ł': 'L', 'đ': 'd', 'Đ': 'D', 'ı': 'i', 'œ': 'oe', 'Œ': 'Oe', "'": '', '’': '', 'ʻ': ''})
def norm(s): s = unicodedata.normalize('NFKD', (s or '').translate(TR)).encode('ascii', 'ignore').decode().lower(); return re.sub(r'[^a-z]', '', s)
def km(a, b):
    return math.hypot((a[0] - b[0]) * math.cos(math.radians((a[1] + b[1]) / 2)), a[1] - b[1]) * 111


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
# GeoNames cities over 15,000 people with their alternate (historical, foreign) names (geonamescache)
try:
    import geonamescache
    for c in geonamescache.GeonamesCache().get_cities().values():
        ll = (c['longitude'], c['latitude']); add(c['name'], ll, 2.5)
        for n in c['alternatenames'][:40]: add(n, ll, 1.8)
except ImportError:
    print('geonamescache not installed')
ISLE = {'Fyn': (10.4, 55.3), 'Lolland': (11.4, 54.75), 'Bornholm': (14.9, 55.1), 'Gotland': (18.5, 57.5), 'Öland': (16.6, 56.7), 'Sjælland': (11.8, 55.5),
  'Corsica': (9.0, 42.1), 'Sardinia': (9.0, 40.0), 'Crete': (24.9, 35.2), 'Cyprus': (33.2, 35.0), 'Mallorca': (2.95, 39.6), 'Menorca': (4.1, 39.95), 'Ibiza': (1.4, 38.95),
  'Malta': (14.4, 35.9), 'Morea': (22.3, 37.5), 'Bosnia': (17.9, 44.2), 'Zeta': (19.3, 42.5), 'Hum': (17.8, 43.3), 'Färöarna': (-6.9, 62.0), 'Shetland': (-1.3, 60.3), 'Orkney': (-3.0, 59.0),
  'Hebrides': (-7.0, 57.7), 'Isle of Man': (-4.5, 54.2), 'Anglesey': (-4.3, 53.3), 'Euboea': (23.8, 38.5), 'Negroponte': (23.8, 38.5), 'Chios': (26.0, 38.4), 'Lesbos': (26.3, 39.2),
  'Naxos': (25.4, 37.1), 'Kefalonia': (20.6, 38.2), 'Gozo': (14.25, 36.05), 'Rügen': (13.4, 54.4), 'Usedom': (14.0, 53.95), 'Saaremaa': (22.5, 58.4), 'Ösel': (22.5, 58.4),
  'Åland': (19.95, 60.2), 'Bergslagen': (15.2, 59.9), 'Dalaskogen': (14.3, 61.0), 'Hälsingland': (16.5, 61.7), 'Lappland': (19.0, 66.5), 'Trøndelag': (10.8, 63.4), 'Hålogaland': (14.5, 67.0),
  'Tavastland': (24.5, 61.2), 'Slesvig': (9.5, 54.9), 'Holstein': (10.0, 54.1), 'Dithmarschen': (9.1, 54.15), 'Närke': (15.0, 59.25), 'Jämtland': (14.6, 63.2),
  'Värmland': (13.3, 59.8), 'Ångermanland': (17.6, 63.2), 'Västerbotten': (19.5, 64.5), 'Österbotten': (22.5, 63.0), 'Kexholm': (30.1, 61.0), 'Ingermanland': (29.5, 59.3), 'Livland': (25.0, 57.5),
  'Kurland': (22.0, 56.8), 'Semigallia': (24.0, 56.5), 'Samogitia': (22.6, 55.6), 'Warmia': (20.5, 54.0), 'Masuria': (21.5, 53.7), 'Pomerelia': (18.0, 54.1), 'Kujawy': (18.6, 52.6),
  'Podlasie': (22.9, 52.9), 'Polesia': (27.0, 52.0), 'Volhynia': (25.5, 50.8), 'Podolia': (27.5, 49.0), 'Zaporozhia': (35.0, 47.5), 'Yedisan': (30.5, 46.9), 'Bessarabia': (28.6, 46.6),
  'Moldavia': (27.0, 47.0), 'Wallachia': (25.0, 44.6), 'Dobruja': (28.4, 44.2), 'Transylvania': (24.0, 46.6), 'Banat': (21.3, 45.6), 'Temes': (21.2, 45.75), 'Hont': (18.9, 48.0),
  'Ragusa': (18.1, 42.65), 'Raška': (20.5, 43.3), 'Morava': (21.5, 43.5), 'Epirus': (20.6, 39.6), 'Thessaly': (22.2, 39.5), 'Macedonia': (21.7, 41.6), 'Thrace': (26.0, 41.3),
  'Hüdavendigar': (29.1, 40.2), 'Karasi': (27.9, 39.6), 'Sugla': (27.1, 38.4), 'Mentese': (28.4, 37.2), 'Teke': (30.7, 36.9), 'Hamid': (30.6, 37.8), 'Germiyan': (29.98, 39.4),
  'Kastamonu': (33.8, 41.4), 'Canik': (36.3, 41.3), 'Rum': (36.5, 39.75), 'Karaman': (33.2, 37.2), 'Dulkadir': (37.0, 37.6), 'Marash': (36.9, 37.6), 'Ramazan': (35.3, 37.0),
  'Dal': (12.3, 58.9), 'Tiohärad': (14.6, 57.0), 'Enare': (27.0, 68.9), 'Uppland': (17.9, 59.9), 'Västmanland': (16.4, 59.7), 'Södermanland': (16.9, 59.1), 'Gästrikland': (16.9, 60.6),
  'Medelpad': (16.9, 62.4), 'Norrbotten': (21.5, 66.5), 'Kajaani': (27.7, 64.2), 'Savolax': (27.7, 62.3), 'Nyland': (24.9, 60.3), 'Satakunta': (22.0, 61.4), 'Korsholm': (21.7, 63.1),
  'Agdesiden': (8.0, 58.4), 'Romsdal': (7.4, 62.6), 'Opplanda': (10.3, 61.3), 'Smålenene': (11.2, 59.4), 'Bratsberg': (9.2, 59.3), 'Bergenhus': (5.8, 60.9), 'Akershus': (11.0, 60.0),
  'Elfsborg': (12.4, 57.8), 'Skaraborg': (13.8, 58.4), 'Bohuslän': (11.6, 58.4), 'Göinge': (14.0, 56.2), 'Västerbotten': (19.5, 64.5)}
for k, v in ISLE.items(): add(k, v, 4)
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

def xyz(c):
    lo, la = math.radians(c[0]), math.radians(c[1]); return np.array([math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la)])
def gkm(a, b):
    lo1, la1, lo2, la2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 12742 * math.asin(math.sqrt(min(1, h)))
def wmean(pts, wts):
    v = sum(xyz(p) * w for p, w in zip(pts, wts)); v /= np.linalg.norm(v)
    return (math.degrees(math.atan2(v[1], v[0])), math.degrees(math.asin(v[2])))
stc = re.findall(r"\['([^']+)', (-?[\d.]+), (-?[\d.]+)\]", open(os.path.join(ROOT, 'tools/data/states.mjs'), encoding='utf-8').read())
stateC = {norm(n): (float(a), float(b)) for n, a, b in stc}
byArea = collections.defaultdict(list)
for e in E: byArea[e['area']].append(e)
# a candidate counts only near the country's own land on the reference map (owner colours there are reliable)
from scipy.spatial import cKDTree
SH = json.load(open(os.path.join(ROOT, '.build', 'eu4_shapes.json')))
_byO = collections.defaultdict(list)
for v in SH.values(): _byO[v[3]].append(xyz((v[0], v[1])))
OT = {t: cKDTree(np.array(v)) for t, v in _byO.items()}
def near_owner(e, c, lim=400):
    t = OT.get(e['own']) or OT.get(None)
    return t is None or t.query(xyz(c))[0] * 6371 < lim
cands = {e['id']: [c for c in candidates(e['name']) if okc(e, c) and near_owner(e, c)] for e in E}
ISLANDS = re.compile(r'island|archipelago|azores|canar|macaronesia|antilles|polynesia|micronesia|melanesia|caribbean|cap verde|mascarene|maldiv|hebrides|orkney', re.I)
def cluster_centre(es):
    """the candidate place agreed on by most of the area's provinces"""
    pts = [(c, e['id']) for e in es for c in cands[e['id']]]
    if not pts: return None
    best, bs = None, -1
    for c, _ in pts:
        sc = sum(max(d[2] for d, j in pts if j == i and gkm(c, d) < 300) for i in {i for d, i in pts if gkm(c, d) < 300})
        if sc > bs: bs, best = sc, c
    near = [(d, i) for d, i in pts if gkm(best, d) < 300]
    return wmean([d for d, _ in near], [d[2] for d, _ in near])
byRegion = collections.defaultdict(list)
for e in E: byRegion[e['region'] or e['sub']].append(e)
regC = {r: cluster_centre(es) for r, es in byRegion.items()}
areaC = {}
for a, es in byArea.items():
    rc = regC.get(es[0]['region'] or es[0]['sub']); rl = 2500 if ISLANDS.search(a + ' ' + (es[0]['region'] or '')) else 1600 if rc and abs(rc[1]) > 52 else 900
    if rc:
        keep = {e['id']: cands[e['id']] for e in es}
        for e in es: cands[e['id']] = [c for c in cands[e['id']] if gkm(c, rc) < rl]
    own = [c for c in candidates(a) if okc(es[0], c) and (not rc or gkm(c, rc) < rl)]
    cc = cluster_centre(es)
    cur = [c for c in own if c[2] >= 4]          # a curated centre for the area wins
    if cur: areaC[a] = (cur[0][0], cur[0][1])
    elif cc and len(es) > 1: areaC[a] = cc
    elif own: areaC[a] = (own[0][0], own[0][1]) if not cc else min([(c[0], c[1]) for c in own], key=lambda c: gkm(c, cc))
    elif cc: areaC[a] = cc
    elif norm(a) in stateC: areaC[a] = stateC[norm(a)]
pos, named = {}, set()
for it in range(3):
    for e in E:
        ac = areaC.get(e['area'])
        # areas are larger in the far north and south, and island groups are spread out
        lim = 1200 if ISLANDS.search(e['area'] + ' ' + e['region']) else min(1200, 450 * (1 + max(0, abs(ac[1]) - 50) / 10)) if ac else 450
        cs = cands[e['id']]
        if ac: cs = [c for c in cs if gkm(c, ac) < (1200 if c[2] >= 4 else lim)]
        elif len(cs) > 1: cs = []          # an ambiguous name with no area to judge by
        if cs:
            b = max(cs, key=lambda c: c[2] - (gkm(c, ac) / lim if ac else 0))
            pos[e['id']] = (b[0], b[1]); named.add(e['id'])
    # area centres from the placed provinces
    for a, es in byArea.items():
        pl = [pos[e['id']] for e in es if e['id'] in named]
        if pl: areaC[a] = wmean(pl, [1] * len(pl))
# the rest: their area's centre, else the region's or subcontinent's
for key in ('area', 'region', 'sub', 'cont'):
    g = collections.defaultdict(list)
    for e in E:
        if e['id'] in pos: g[e[key]].append(pos[e['id']])
    for e in E:
        if e['id'] not in pos:
            if key == 'area' and e['area'] in areaC: pos[e['id']] = areaC[e['area']]
            elif g.get(e[key]): pos[e['id']] = wmean(g[e[key]], [1] * len(g[e[key]]))
os.makedirs(os.path.join(ROOT, '.build'), exist_ok=True)
json.dump({'pos': {str(k): v for k, v in pos.items()}, 'named': sorted(named)}, open(os.path.join(ROOT, '.build', 'eu4_pos.json'), 'w'))
print('located', len(pos), 'of', len(E), '| by their own name', len(named))
if os.environ.get('PROBE'):
    for n in os.environ['PROBE'].split(','):
        e = [x for x in E if x['name'] == n][0]
        print(n, e['id'] in named, [round(x,2) for x in pos[e['id']]], e['area'], '| area centre', areaC.get(e['area']), '| cands', [(round(c[0], 1), round(c[1], 1), c[2]) for c in candidates(n)][:8], '| ok', len(cands[e['id']]))
