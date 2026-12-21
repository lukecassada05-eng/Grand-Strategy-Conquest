# Uses the reference map's own geometry as the game map (like EU4: shapes exactly as drawn).
# Needs .build/ref_lonlat.npy from register.py (where each reference pixel lies on the real globe),
# which is only used to paint terrain imagery and rivers onto the reference geometry.
# Output .build/refgeo.bin + refgeo.json:
#   float32 lon[W*H], float32 lat[W*H], uint8 cls[W*H] (0 sea, 1 land, 2 wasteland), int32 ref[W*H] (reference province id),
#   float32 inverse grid (lon/lat -> pixel x, y) at 0.1 degree.
import os, json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REF = os.path.join(ROOT, 'tools', 'reference'); BUILD = os.path.join(ROOT, '.build')
import sys; sys.path.insert(0, REF)
import labels as LB
L = LB.load(); RH, RW = L['H'], L['W']
lab, white = LB.enlarge_islands(L['lab'], L['white'], L['NP'])
meta = json.load(open(os.path.join(BUILD, 'ref_meta.json'))); waste = set(meta['waste'])
# border lines and dropped specks on land take the nearest province
_, (iy, ix) = ndi.distance_transform_edt(lab == 0, return_indices=True)
full = lab[iy, ix]
# target grid; a target pixel is water when at least 30% of the reference pixels under it are water,
# so narrow straits (the Sound, the Bosporus, the Strait of Messina) stay open
W = 4096; H = round(RH * W / RW)
wf = np.array(Image.fromarray((white * 255).astype(np.uint8)).resize((W, H), Image.BOX)) / 255.0
ys = ((np.arange(H) + 0.5) * RH / H).astype(int); xs = ((np.arange(W) + 0.5) * RW / W).astype(int)
ref = np.where(wf < 0.3, full[ys][:, xs], 0).astype(np.int32)
# land pixels whose sample point fell on a line keep the nearest province (already done by `full`)
wl = np.zeros(max(ref.max(), L['NP']) + 1, bool); wl[[w for w in waste if w < len(wl)]] = True
cls = np.where(ref == 0, 0, np.where(wl[ref], 2, 1)).astype(np.uint8)
# lon/lat of every target pixel from the registration field
LL = np.load(os.path.join(BUILD, 'ref_lonlat.npy'))           # (2, h, w) at 1/4 resolution of the reference
h, w = LL.shape[1:]
gy = (np.arange(H) + 0.5) * h / H - 0.5; gx = (np.arange(W) + 0.5) * w / W - 0.5
GY, GX = np.meshgrid(gy, gx, indexing='ij')
lon = ndi.map_coordinates(LL[0], [GY, GX], order=1, mode='nearest'); lat = ndi.map_coordinates(LL[1], [GY, GX], order=1, mode='nearest')
lon = (lon + 180) % 360 - 180
# keep the far north and south sensible where the field was unconstrained
lat = np.clip(lat, -85, 85)
# inverse grid: for each 0.1 degree cell, the target pixel whose lon/lat falls there (nearest filled)
IW, IH = 3600, 1800
ci = np.clip(((lon + 180) * 10).astype(int), 0, IW - 1); cj = np.clip(((90 - lat) * 10).astype(int), 0, IH - 1)
inv_x = np.full((IH, IW), np.nan, np.float32); inv_y = np.full((IH, IW), np.nan, np.float32)
YY, XX = np.mgrid[0:H, 0:W]
inv_x[cj.ravel(), ci.ravel()] = XX.ravel() + 0.5; inv_y[cj.ravel(), ci.ravel()] = YY.ravel() + 0.5
miss = np.isnan(inv_x)
_, (jy, jx) = ndi.distance_transform_edt(miss, return_indices=True)
inv_x = inv_x[jy, jx]; inv_y = inv_y[jy, jx]
with open(os.path.join(BUILD, 'refgeo.bin'), 'wb') as f:
    f.write(lon.astype(np.float32).tobytes()); f.write(lat.astype(np.float32).tobytes())
    f.write(cls.tobytes()); f.write(ref.tobytes())
    f.write(inv_x.astype(np.float32).tobytes()); f.write(inv_y.astype(np.float32).tobytes())
json.dump({'W': W, 'H': H, 'IW': IW, 'IH': IH, 'waste': sorted(waste)}, open(os.path.join(BUILD, 'refgeo.json'), 'w'))
print(f'reference geometry {W}x{H}: {len(np.unique(ref)) - 1} provinces, land {(cls == 1).mean():.3f}, waste {(cls == 2).mean():.3f}')
