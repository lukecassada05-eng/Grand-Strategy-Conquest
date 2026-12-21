#!/usr/bin/env python3
"""Decide which EU4 province each shape of the reference map is.

The reference map (tools/reference/provinces.png, MapChart's EU4 map) has EU4's province shapes, and its
owners map says which country holds each shape in 1444. The EU4 province list says which country holds
each province. So within each country the shapes and the provinces are matched by geography:
  * every EU4 province has a real-world position (geocoded by apply_map.py, .build/eu4_pos.json);
  * the reference map is a stretched world, so positions are first moved by a smooth correction measured
    on countries whose place on the map is certain (one-province countries, and the centres of small ones);
  * within a country, provinces and shapes are paired by an optimal assignment (Hungarian method).
Shapes left over (island fragments, coastal specks) join the nearest shape of the same country, and a
country with more provinces than shapes has its largest shapes split.

Output: tools/data/eu4/refmap.json  {"groups": [[[ref labels], [eu4 ids]], ...]}
Needs: .build/ref_lonlat.npy (register.py), .build/ref_owners.json (owners.py), .build/eu4_pos.json.
"""
import os, sys, json, re, unicodedata, collections, math
import numpy as np
from scipy import ndimage as ndi
from scipy.optimize import linear_sum_assignment
from scipy.spatial import cKDTree

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BUILD = os.path.join(ROOT, '.build')
sys.path.insert(0, os.path.join(ROOT, 'tools', 'reference'))
import labels as LB

E = json.load(open(os.path.join(ROOT, 'tools/data/eu4/provinces.json')))
C = json.load(open(os.path.join(ROOT, 'tools/data/eu4/countries.json')))
RO = json.load(open(os.path.join(BUILD, 'ref_owners.json')))
meta = json.load(open(os.path.join(BUILD, 'ref_meta.json'))); waste = set(meta['waste'])
LL = np.load(os.path.join(BUILD, 'ref_lonlat.npy'))

L = LB.load(); lab = L['lab']; NP = L['NP']; RH, RW = L['H'], L['W']
h, w = LL.shape[1:]
sizes = np.bincount(lab.ravel(), minlength=NP + 1)
idx = np.arange(NP + 1)
cy = ndi.mean(np.indices(lab.shape)[0], lab, idx); cx = ndi.mean(np.indices(lab.shape)[1], lab, idx)

def norm(s): s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower(); return re.sub(r'[^a-z]', '', re.sub(r'^the ', '', s))
byName = {}
for c in C: byName.setdefault(norm(c['name']), c['tag'])
ALIAS = {'navarra': 'NAV', 'thepapalstate': 'PAP', 'papalstate': 'PAP', 'theknights': 'KNI', 'knights': 'KNI', 'greathorde': 'GOL', 'imerina': 'MER',
         'kanembornu': 'BOR', 'cusco': 'INC', 'uzbek': 'SHY', 'oirat': 'OIR', 'agconquin': 'AGQ', 'chalahgawtha': 'CLG', 'chalchaqui': 'CCQ',
         'chickasha': 'CHI', 'chompa': 'CHA', 'dhundar': 'DHU', 'hiankayfa': 'HSN', 'imereti': 'GEO', 'kaskankaham': 'KSK',
         'marrakech': 'MRK', 'masovia': 'MAZ', 'muaniphuang': 'MPH', 'pahajes': 'PCJ', 'penapawsket': 'PEN', 'rha': 'RHA', 'strasburg': 'ALS',
         'wurttemberg': 'WUR', 'wenrohoron': 'WEN', 'onondagaono': 'ONO', 'hawaii': 'HAW', 'kauai': 'KAA', 'mossi': 'YAT'}
for k, v in list(ALIAS.items()):
    if v not in {c['tag'] for c in C}:
        alt = [c['tag'] for c in C if norm(c['name'])[:5] == k[:5]]
        ALIAS[k] = alt[0] if alt else None
legTag = []
unmatched = []
for d in RO['legend']:
    k = norm(d['name']); t = byName.get(k) or ALIAS.get(k)
    if not t:
        # a legend name that is a prefix of an EU4 name (or the other way round)
        cand = [v for n, v in byName.items() if len(k) >= 5 and (n.startswith(k) or k.startswith(n)) and len(n) >= 5]
        t = cand[0] if len(cand) == 1 else None
    if not t: unmatched.append(d['name'])
    legTag.append(t)
owner = {int(r): legTag[k] for r, k in RO['owner'].items()}

def lonlat(x, y):
    gy, gx = (y + 0.5) * h / RH - 0.5, (x + 0.5) * w / RW - 0.5
    lo = ndi.map_coordinates(LL[0], [[gy], [gx]], order=1, mode='nearest')[0]; la = ndi.map_coordinates(LL[1], [[gy], [gx]], order=1, mode='nearest')[0]
    return (((lo + 180) % 360) - 180, la)
comps = {}
for r in range(1, NP + 1):
    if sizes[r] == 0 or r in waste: continue
    comps[r] = {'ll': lonlat(cx[r], cy[r]), 'px': int(sizes[r]), 'own': owner.get(r), 'xy': (cx[r], cy[r])}
print(f'reference shapes {len(comps)} (+{len(waste)} wasteland) | legend names without an EU4 country: {len(unmatched)}', unmatched[:20])
# shapes with owners, for tools/eu4/locate.py (which uses each country's place on the map as a guide)
json.dump({str(r): [c['ll'][0], c['ll'][1], c['px'], c['own']] for r, c in comps.items()}, open(os.path.join(BUILD, 'eu4_shapes.json'), 'w'))
if os.environ.get('SHAPES_ONLY'): sys.exit(0)
POS = json.load(open(os.path.join(BUILD, 'eu4_pos.json')))
pos = {int(k): tuple(v) for k, v in POS['pos'].items()}; named = set(POS['named'])

def xyz(ll):
    lo, la = np.radians(ll[0]), np.radians(ll[1])
    return (math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la))
def km(a, b):
    lo1, la1, lo2, la2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    hh = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 12742 * math.asin(math.sqrt(min(1, hh)))
def mean_ll(pts, wts=None):
    v = np.array([xyz(p) for p in pts]); wv = np.ones(len(pts)) if wts is None else np.asarray(wts, float)
    m = (v * wv[:, None]).sum(0); m /= np.linalg.norm(m)
    return (math.degrees(math.atan2(m[1], m[0])), math.degrees(math.asin(m[2])))

byOwnE = collections.defaultdict(list)
for e in E: byOwnE[e['own']].append(e)
# an owner colour is only believed near that country's provinces (some colours are close to the light
# shade of empty land: arctic shores read as a New Zealand tribe)
_tt = {t: cKDTree(np.array([xyz(pos[e['id']]) for e in es])) for t, es in byOwnE.items() if t}
dropped = 0
for r, c in comps.items():
    t = c['own']
    if t and t in _tt and _tt[t].query(xyz(c['ll']))[0] * 6371 > 1500: c['own'] = None; dropped += 1
print('owner colours dropped far from their country:', dropped)
# legend names the EU4 list spells differently (older tag names): the nearest EU4 country that has
# provinces but no shapes of its own
legOf = {int(r): k for r, k in RO['owner'].items()}
haveShapes = {comps[r]['own'] for r in comps if comps[r]['own']}
for k, t in enumerate(legTag):
    if t: continue
    rs = [r for r in comps if legOf.get(r) == k]
    if not rs: continue
    c0 = mean_ll([comps[r]['ll'] for r in rs], [comps[r]['px'] for r in rs])
    best, bd = None, 900
    for t2, es in byOwnE.items():
        if not t2 or t2 in haveShapes: continue
        d = km(c0, mean_ll([pos[e['id']] for e in es]))
        if d < bd: best, bd = t2, d
    if best:
        legTag[k] = best; haveShapes.add(best)
        for r in rs: comps[r]['own'] = best
        print(f'  legend {RO["legend"][k]["name"]} -> {best} ({round(bd)} km)')
byOwnC = collections.defaultdict(list)
for r, c in comps.items(): byOwnC[c['own']].append(r)

# ---------- correction field: real-world position -> where it sits on the reference map ----------
anc_src, anc_d, anc_w = [], [], []
def add_anchor(real, mapll, wt):
    dx = ((mapll[0] - real[0] + 540) % 360) - 180; dy = mapll[1] - real[1]
    if abs(dx) > 8 or abs(dy) > 8: return
    anc_src.append(xyz(real)); anc_d.append((dx, dy)); anc_w.append(wt)
for t, es in byOwnE.items():
    if not t or t not in byOwnC: continue
    cs = sorted(byOwnC[t], key=lambda r: -comps[r]['px'])
    main = cs[:len(es)]
    if len(es) == 1:
        add_anchor(pos[es[0]['id']], comps[cs[0]]['ll'], 3.0)
    elif len(es) <= 8:
        add_anchor(mean_ll([pos[e['id']] for e in es]), mean_ll([comps[r]['ll'] for r in main], [comps[r]['px'] for r in main]), 1.0)
anc_src = np.array(anc_src); anc_d = np.array(anc_d); anc_w = np.array(anc_w); tree = cKDTree(anc_src)
print('correction anchors', len(anc_src))
def correct(ll, k=8):
    d, i = tree.query(xyz(ll), k=k)
    wt = anc_w[i] / (d * 6371 + 60) ** 2
    v = (anc_d[i] * wt[:, None]).sum(0) / wt.sum()
    return (((ll[0] + v[0] + 540) % 360) - 180, ll[1] + v[1])
P = {e['id']: correct(pos[e['id']]) for e in E}

# ---------- pairing ----------
group_of = {}          # ref label -> group key (ref label of the shape that carries the province)
eu4_of = collections.defaultdict(list)   # carrier label -> eu4 ids
def dmat(es, rs):
    a = np.radians(np.array([P[e['id']] for e in es])); b = np.radians(np.array([comps[r]['ll'] for r in rs]))
    lo1, la1 = a[:, 0:1], a[:, 1:2]; lo2, la2 = b[:, 0][None], b[:, 1][None]
    hh = np.sin((la2 - la1) / 2) ** 2 + np.cos(la1) * np.cos(la2) * np.sin((lo2 - lo1) / 2) ** 2
    return 12742 * np.arcsin(np.sqrt(np.clip(hh, 0, 1)))
KM_PX = 40075 / RW                                     # rough km per reference pixel (for mixing costs)
def solve_cost(M, rs, es):
    px = np.array([comps[r]['px'] for r in rs], float)
    M = M + 250 * np.clip(1 - px / 80, 0, 1)[None]       # tiny shapes are fragments more often than provinces
    cols = list(range(len(rs)))
    if len(rs) < len(es):                              # split the largest shapes
        extra = len(es) - len(rs); share = px / px.sum()
        caps = np.floor(share * extra + 0.5).astype(int)
        while caps.sum() < extra: caps[np.argmax(share * extra - caps)] += 1
        for j, k in enumerate(caps):
            for s in range(k): cols.append(j)
        M = np.concatenate([M] + [M[:, j:j + 1] + 15 * (s + 1) for j, k in enumerate(caps) for s in range(k)], axis=1)
    ri, ci = linear_sum_assignment(M)
    return {i: cols[j] for i, j in zip(ri, ci)}
def pair(es, rs, slack_cost=None):
    """assign provinces es to shapes rs; shapes may take several provinces when there are too few.
    For countries of five or more provinces the real-world layout is then fitted onto the shapes (an affine
    map from geocoded positions to map pixels, from the provinces placed by their own names) and the
    pairing redone in pixels, three times: this undoes local stretching of the reference map."""
    if not es or not rs: return es
    got = solve_cost(dmat(es, rs), rs, es)
    nm = [i for i, e in enumerate(es) if e['id'] in named]
    if len(es) >= 5 and len(nm) >= 4:
        sxy = np.array([comps[r]['xy'] for r in rs])
        for it in range(3):
            pairs = [(i, got[i]) for i in nm if i in got]
            if len(pairs) < 4: break
            lo0 = pos[es[pairs[0][0]]['id']][0]
            def feat(e):
                lo, la = pos[e['id']]; lo = lo0 + ((lo - lo0 + 540) % 360) - 180
                return [lo * math.cos(math.radians(la)), la, 1]
            X = np.array([feat(es[i]) for i, _ in pairs]); Y = sxy[[j for _, j in pairs]]
            A, *_ = np.linalg.lstsq(X, Y, rcond=None)
            res = np.linalg.norm(X @ A - Y, axis=1); keep = res < max(25, 2.5 * np.median(res))
            if keep.sum() >= 4: A, *_ = np.linalg.lstsq(X[keep], Y[keep], rcond=None)
            pred = np.array([feat(e) for e in es]) @ A
            # and a local correction: the leftover offsets of nearby named provinces (inverse-distance weighted)
            if len(pairs) >= 6:
                res_v = Y - X @ A; Pn = X @ A
                for i in range(len(es)):
                    d = np.linalg.norm(Pn - pred[i], axis=1); k = np.argsort(d)[:4]; wt = 1 / (d[k] + 8) ** 2
                    pred[i] = pred[i] + (res_v[k] * wt[:, None]).sum(0) / wt.sum()
            # unnamed provinces sit with the named ones of their area
            byA = collections.defaultdict(list)
            for i in nm: byA[es[i]['area']].append(pred[i])
            for i, e in enumerate(es):
                if i not in nm and byA.get(e['area']): pred[i] = np.mean(byA[e['area']], axis=0)
            M = np.linalg.norm(pred[:, None, :] - sxy[None, :, :], axis=2) * KM_PX
            got = solve_cost(M, rs, es)
    if os.environ.get('DBG') and es and es[0]['own'] == os.environ['DBG']:
        for i, j in sorted(got.items(), key=lambda kv: es[kv[0]]['name']):
            print('  ', es[i]['name'], es[i]['id'] in named, [round(x, 1) for x in pos[es[i]['id']]], '-> shape', [round(x) for x in comps[rs[j]]['xy']], comps[rs[j]]['px'], [round(x, 1) for x in comps[rs[j]]['ll']])
    for i, j in got.items(): eu4_of[rs[j]].append(es[i]['id'])
    return [es[i] for i in set(range(len(es))) - set(got)]

left_e = []
for t, es in byOwnE.items():
    if t is None: continue
    rs = byOwnC.get(t, [])
    if not rs: left_e += es; continue
    left_e += pair(es, rs)
# unowned provinces (natives, empty land) on unowned shapes, continent by continent
un_e = byOwnE.get(None, []); un_r = list(byOwnC.get(None, []))
by_cont = collections.defaultdict(list)
for e in un_e: by_cont[e['cont']].append(e)
for cont, es in by_cont.items():
    free = [r for r in un_r if r not in eu4_of]
    if not free: left_e += es; continue
    M = dmat(es, free); near = np.argsort(M.min(0))[:max(len(es) * 3, 50)]
    rs = [free[j] for j in near]
    left_e += pair(es, rs)
# provinces whose country is missing from the reference: the nearest shape not yet taken, else the nearest shape (split)
if left_e:
    free = [r for r in comps if r not in eu4_of and comps[r]['own'] not in byOwnE]
    for e in left_e:
        cand = free or list(eu4_of)
        d = dmat([e], cand)[0]; j = int(np.argmin(d))
        eu4_of[cand[j]].append(e['id'])
        if cand is free: free.pop(j)
print('provinces placed', sum(len(v) for v in eu4_of.values()), 'of', len(E), '| shapes carrying a province', len(eu4_of),
      '| split shapes', sum(1 for v in eu4_of.values() if len(v) > 1), '| left for the nearest country', len(left_e))

# ---------- balance: a split shape gives a province to a sizeable empty shape near it ----------
moved = 0
for it in range(4):
    empty = [r for r in comps if r not in eu4_of and comps[r]['px'] >= 60]
    splits = [r for r, v in eu4_of.items() if len(v) > 1]
    if not empty or not splits: break
    took = set()
    for r in sorted(empty, key=lambda r: -comps[r]['px']):
        best = None
        for sr in splits:
            if len(eu4_of[sr]) < 2 or sr in took: continue
            same = not comps[r]['own'] or comps[sr]['own'] == comps[r]['own']
            for eid in eu4_of[sr]:
                d = km(P[eid], comps[r]['ll'])
                if d < (700 if same else 350) and (best is None or d < best[0]): best = (d, sr, eid)
        if best:
            _, sr, eid = best; eu4_of[sr].remove(eid); eu4_of[r].append(eid); took.add(sr); moved += 1
print('moved from split shapes to empty ones', moved)
# ---------- the remaining shapes join the nearest carrier of the same country ----------
carriers = list(eu4_of)
# nearest carrier by pixels (not by centre: a long coast's islets belong to the coast beside them),
# preferring a carrier of the same country
is_car = np.zeros(NP + 1, bool); is_car[carriers] = True
own_code = {}
for r in comps: own_code.setdefault(comps[r]['own'], len(own_code))
car_mask = is_car[lab]
dist, (iy, ix) = ndi.distance_transform_edt(~car_mask, return_indices=True)
near_lab = lab[iy, ix]
objs = ndi.find_objects(lab)
merged = 0; filler = []
for r, c in comps.items():
    if r in eu4_of: continue
    sl = objs[r - 1]
    if sl is None: filler.append(r); continue
    m = lab[sl] == r; nl = near_lab[sl][m]; dd = dist[sl][m]
    # carriers next to this shape, nearest first, same country first
    cand = collections.Counter(nl.tolist())
    best = None
    for g, _ in cand.most_common():
        dmin = dd[nl == g].min()
        same = comps[g]['own'] == c['own']
        key = (0 if same else 1, dmin)
        if best is None or key < best[0]: best = (key, g)
    if best and (best[0][1] < (120 if best[0][0] == 0 and c['own'] else 30)):
        group_of[r] = best[1]; merged += 1; continue
    filler.append(r)
for r in carriers: group_of[r] = r
for r in filler: group_of[r] = r
groups = collections.defaultdict(list)
for r, g in group_of.items(): groups[g].append(r)
out = [[sorted(int(x) for x in rs), eu4_of.get(g, [])] for g, rs in groups.items()]
json.dump({'groups': out}, open(os.path.join(ROOT, 'tools/data/eu4/refmap.json'), 'w'), separators=(',', ':'))
print(f'fragments joined {merged} | shapes left as empty land {len(filler)} | groups {len(out)}')
if os.environ.get('DEBUG'):
    big = sorted([(comps[r]['px'], r, comps[r]['own'], [round(x, 1) for x in comps[r]['ll']]) for r in filler], reverse=True)
    print('empty shapes by size:', [b[0] for b in big[:60]])
    for b in big[:40]: print('  ', b)
    print('split:', [(comps[r]['own'], len(v), [round(x,1) for x in comps[r]['ll']]) for r, v in eu4_of.items() if len(v) > 1][:50])
json.dump({str(k): v for k, v in P.items()}, open(os.path.join(BUILD, 'eu4_posc.json'), 'w'))
