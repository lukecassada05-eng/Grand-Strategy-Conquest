"""Turn a reference province map image into a province raster on the game's grid.

Input:  tools/reference/provinces.png   (provinces in light grey, dark border lines, white sea)
        tools/reference/wastelands.png  (same map; wasteland provinces filled dark grey)
        tools/data/raw/ne_50m_land.geojson (Natural Earth land, public domain)
Output: .build/ref_labels.bin  int32, 4096 x 1525, equirectangular 78N..56S (0 = none)
        .build/ref_meta.json   province count and which ones are wasteland

The reference uses an unknown, distorted projection, so the script registers it to real coastlines:
start from the best plain equirectangular fit, then repeatedly move each coastline pixel towards the
nearest real coastline and spread the motion with a Gaussian (coarse to fine). Needs numpy, scipy, Pillow.
"""
import json, os, sys, time
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
REF = os.path.join(ROOT, 'tools', 'reference')
BUILD = os.path.join(ROOT, '.build'); os.makedirs(BUILD, exist_ok=True)
t0 = time.time()

# ---------- reference image ----------
im = np.array(Image.open(os.path.join(REF, 'provinces.png')).convert('RGB')).astype(np.int16)
H, W = im.shape[:2]
lum = im.mean(axis=2)
white = (im[:, :, 0] > 240) & (im[:, :, 1] > 240) & (im[:, :, 2] > 240)
white[int(H * 0.94):, int(W * 0.86):] = True          # "Created with mapchart.net" credit
interior = (~white) & (lum > 150)                      # province fill incl. anti-aliased rims
land = ~white

# provinces = 4-connected interior components
lab, n = ndi.label(interior, structure=[[0, 1, 0], [1, 1, 1], [0, 1, 0]])
sizes = np.bincount(lab.ravel())
keep = sizes >= 14; keep[0] = False
remap = np.zeros(n + 1, np.int32); remap[keep] = np.arange(1, keep.sum() + 1)
lab = remap[lab]
NP = int(keep.sum())
print(f'reference {W}x{H}: {NP} provinces ({n - NP} specks dropped)', flush=True)

# wastelands from the second image
wim = np.array(Image.open(os.path.join(REF, 'wastelands.png')).convert('RGB')).astype(np.int16)
dark = (np.abs(wim[:, :, 0] - wim[:, :, 1]) < 12) & (wim[:, :, 0] > 110) & (wim[:, :, 0] < 175)
cnt = np.bincount(lab.ravel(), minlength=NP + 1); dk = np.bincount(lab.ravel(), weights=dark.ravel(), minlength=NP + 1)
waste = [int(i) for i in range(1, NP + 1) if cnt[i] and dk[i] / cnt[i] > 0.5]
print(f'wastelands: {len(waste)}', flush=True)

# ---------- real coastlines on an equirectangular grid (90N..90S) ----------
GW, GH = 4096, 2048
geo = json.load(open(os.path.join(ROOT, 'tools', 'data', 'raw', 'ne_50m_land.geojson')))
img = Image.new('L', (GW, GH), 0); dr = ImageDraw.Draw(img)
gx = lambda lon: (lon + 180) / 360 * GW
gy = lambda lat: (90 - lat) / 180 * GH
for f in geo['features']:
    g = f['geometry']; polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
    for poly in polys:
        for k, ring in enumerate(poly):
            pts = [(gx(lo), gy(la)) for lo, la in ring]
            if len(pts) > 2: dr.polygon(pts, fill=255 if k == 0 else 0)
NE = np.array(img) > 0
coast_ne = NE & ~ndi.binary_erosion(NE)
_, (iy, ix) = ndi.distance_transform_edt(~coast_ne, return_indices=True)

# ---------- registration at reduced resolution (multi-scale "demons") ----------
S = 4
L = land[::S, ::S].copy(); h, w = L.shape
# fill small lakes (Natural Earth land counts them as land); keep big inland seas like the Caspian
holes, nh = ndi.label(~L); hs = np.bincount(holes.ravel())
edge = np.unique(np.concatenate([holes[0], holes[-1], holes[:, 0], holes[:, -1]]))
small = (hs < 500); small[0] = False; small[edge] = False
L |= small[holes]
yy, xx = np.mgrid[0:h, 0:w].astype(np.float64)
LON = -180 + (xx * S + 0.5) / W * 360
LAT = 70 - (yy * S + 0.5) / H * 121
NEf = NE.astype(np.float32)

def sample(field, lon, lat):
    x = gx(lon) - 0.5; y = gy(lat) - 0.5
    return ndi.map_coordinates(field, [np.clip(y, 0, GH - 1), x % GW], order=1, mode='grid-wrap')
def score():
    n = sample(NEf, LON, LAT) > 0.5; m = LAT < 84
    return (n & L & m).sum() / ((n | L) & m).sum()
print(f'start overlap {score():.3f}', flush=True)

# Control points: (x, y) in the reference image -> (lon, lat). Used where EU4's distortion is too big
# for automatic alignment (enlarged Mediterranean, Japan, Britain, New Zealand…).
CPS = [
  ((2600, 775), (-5.6, 35.95)), ((2550, 745), (-8.99, 37.02)), ((2880, 738), (12.43, 37.8)), ((2928, 730), (15.6, 38.2)),
  ((2828, 700), (9.0, 40.1)), ((2830, 650), (9.4, 43.0)), ((3065, 782), (24.9, 35.2)), ((3200, 784), (33.2, 35.1)),
  ((2850, 765), (11.05, 37.05)), ((2970, 690), (18.4, 39.8)), ((3170, 850), (29.9, 31.2)), ((3210, 855), (32.3, 31.26)),
  ((3210, 900), (32.55, 29.95)), ((2995, 880), (16.6, 31.2)), ((3125, 688), (29.05, 41.15)), ((3040, 745), (23.8, 37.9)),
  ((2695, 675), (2.2, 41.4)), ((2750, 645), (5.4, 43.3)), ((2720, 765), (3.05, 36.75)), ((3240, 785), (35.5, 33.9)),
  ((3240, 745), (36.0, 36.6)), ((3235, 608), (33.5, 44.5)), ((3265, 585), (36.5, 45.3)), ((3315, 675), (41.6, 41.6)),
  ((3160, 580), (30.7, 46.5)), ((3450, 750), (51.0, 36.8)), ((3500, 675), (53.5, 41.5)), ((3430, 575), (49.5, 46.6)),
  ((3595, 600), (60.0, 45.0)), ((2615, 495), (-5.7, 50.06)), ((2715, 485), (1.35, 51.1)), ((2545, 482), (-9.8, 51.45)),
  ((2575, 420), (-7.4, 55.4)), ((2600, 450), (-6.2, 53.3)), ((2645, 335), (-3.4, 58.6)), ((2845, 365), (10.6, 57.7)),
  ((2795, 350), (7.0, 58.0)), ((2780, 455), (4.75, 52.95)), ((4635, 790), (129.0, 35.1)), ((4595, 795), (126.4, 34.8)),
  ((4655, 865), (130.6, 31.0)), ((4800, 780), (139.8, 35.6)), ((4895, 635), (145.6, 43.3)), ((4825, 660), (140.7, 41.8)),
  ((4530, 745), (122.7, 37.4)), ((4585, 700), (124.4, 39.8)), ((4480, 720), (117.7, 39.0)), ((4510, 840), (121.9, 31.2)),
  ((5305, 1740), (172.7, -34.4)), ((5390, 1795), (178.5, -37.7)), ((5345, 1850), (174.8, -41.3)), ((5250, 1955), (168.3, -46.6)),
  ((5210, 1945), (166.5, -45.6)), ((5170, 1675), (166.5, -22.3)), ((5335, 1622), (178.0, -17.8)), ((1685, 1940), (-68.3, -54.8)),
  ((1675, 1900), (-68.4, -52.4)), ((1730, 1810), (-63.9, -42.5)), ((1755, 1760), (-62.3, -38.9)), ((1610, 1805), (-73.9, -42.6)),
]
def apply_cps(sig, strength=1.0):
    global LON, LAT
    wsum = np.zeros((h, w)); dl = np.zeros((h, w)); dt = np.zeros((h, w))
    for (x, y), (lo, la) in CPS:
        cx_, cy_ = x / S, y / S; iy_, ix_ = int(cy_), int(cx_)
        r2 = (xx - cx_) ** 2 + (yy - cy_) ** 2; wk = np.exp(-r2 / (2 * sig * sig))
        dlon = (lo - LON[iy_, ix_] + 180) % 360 - 180; dlat = la - LAT[iy_, ix_]
        wsum += wk; dl += wk * dlon; dt += wk * dlat
    conf = wsum / (wsum + 0.15) * strength
    LON += dl / np.maximum(wsum, 1e-9) * conf; LAT += dt / np.maximum(wsum, 1e-9) * conf
    err = [np.hypot(((lo - LON[int(y / S), int(x / S)] + 180) % 360 - 180) * np.cos(np.radians(la)), la - LAT[int(y / S), int(x / S)]) for (x, y), (lo, la) in CPS]
    return float(np.mean(err))

for sg in (60, 35, 20): apply_cps(sg)
print(f'after control points overlap {score():.3f}', flush=True)

Lf = L.astype(np.float32)
for blur, smooth, its in [(24, 30, 25), (14, 20, 25), (8, 12, 30), (5, 7, 40), (3, 4, 50), (2, 2.5, 50), (1.2, 1.8, 50)]:
    Nb = ndi.gaussian_filter(NEf, blur, mode=('nearest', 'wrap'))
    gyN, gxN = np.gradient(Nb)
    Fb = ndi.gaussian_filter(Lf, blur * h / GH * 1.0 + 0.5)
    for _ in range(its):
        M = sample(Nb, LON, LAT); gxs = sample(gxN, LON, LAT); gys = sample(gyN, LON, LAT)
        diff = M - Fb
        den = gxs ** 2 + gys ** 2 + (diff ** 2) / (blur * blur) + 1e-6
        ux = -diff * gxs / den; uy = -diff * gys / den              # displacement in NE pixels
        lim = blur * 1.5; ux = np.clip(ux, -lim, lim); uy = np.clip(uy, -lim, lim)
        ux = ndi.gaussian_filter(ux, smooth, mode=('nearest', 'wrap')); uy = ndi.gaussian_filter(uy, smooth, mode=('nearest', 'wrap'))
        LON += ux * 360 / GW; LAT -= uy * 180 / GH
        # keep the whole field smooth (fluid + elastic regularisation)
        if blur >= 8: LON = ndi.gaussian_filter(LON, 0.6, mode='nearest'); LAT = ndi.gaussian_filter(LAT, 0.6, mode='nearest')
        LAT = np.clip(LAT, -89, 89)
    e = apply_cps(max(6, smooth * 2), 0.8)
    print(f'blur {blur}: overlap {score():.3f}, control-point error {e:.2f} deg', flush=True)

np.save(os.path.join(BUILD, 'ref_lonlat.npy'), np.stack([LON, LAT]))
dbg = np.zeros((h, w, 3), np.uint8); n_ = sample(NEf, LON, LAT) > 0.5
dbg[L & n_] = (200, 200, 200); dbg[L & ~n_] = (220, 60, 60); dbg[~L & n_] = (60, 120, 220)
Image.fromarray(dbg).save('/tmp/reg_debug.png')
# ---------- resample provinces onto the game grid ----------
TW, TH, TOP, BOT = 4096, 1525, 78.0, -56.0
LONf = ndi.zoom(LON, (H / h, W / w), order=1)[:H, :W]; LATf = ndi.zoom(LAT, (H / h, W / w), order=1)[:H, :W]
tx = (np.floor((LONf + 180) / 360 * TW).astype(np.int64)) % TW
ty = np.floor((TOP - LATf) / (TOP - BOT) * TH).astype(np.int64)
sel = (lab > 0) & (ty >= 0) & (ty < TH)
out = np.zeros((TH, TW), np.int32)
out[ty[sel], tx[sel]] = lab[sel]
np.save(os.path.join(BUILD, 'ref_raw.npy'), out)
out.tofile(os.path.join(BUILD, 'ref_labels.bin'))
json.dump({'count': NP, 'waste': waste, 'width': TW, 'height': TH, 'overlap': float(score())}, open(os.path.join(BUILD, 'ref_meta.json'), 'w'))
present = len(np.unique(out)) - 1
print(f'resampled: {present}/{NP} provinces present on the 4096 grid; {time.time() - t0:.0f}s', flush=True)
