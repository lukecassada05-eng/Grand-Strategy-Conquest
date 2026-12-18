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
im = np.array(Image.open(os.path.join(REF, 'provinces.png')).convert('RGB')).astype(np.int16)
RH, RW = im.shape[:2]
lum = im.mean(axis=2)
white = (im[:, :, 0] > 240) & (im[:, :, 1] > 240) & (im[:, :, 2] > 240)
white[int(RH * 0.94):, int(RW * 0.86):] = True
interior = (~white) & (lum > 150)
lab, n = ndi.label(interior, structure=[[0, 1, 0], [1, 1, 1], [0, 1, 0]])
sizes = np.bincount(lab.ravel()); keep = sizes >= 14; keep[0] = False
remap = np.zeros(n + 1, np.int32); remap[keep] = np.arange(1, keep.sum() + 1); lab = remap[lab]
meta = json.load(open(os.path.join(BUILD, 'ref_meta.json'))); waste = set(meta['waste'])
# border lines and dropped specks on land take the nearest province
land = ~white
_, (iy, ix) = ndi.distance_transform_edt(lab == 0, return_indices=True)
full = np.where(land, lab[iy, ix], 0)
# target grid
W = 4096; H = round(RH * W / RW)
ys = ((np.arange(H) + 0.5) * RH / H).astype(int); xs = ((np.arange(W) + 0.5) * RW / W).astype(int)
ref = full[ys][:, xs].astype(np.int32)
wl = np.zeros(ref.max() + 1, bool); wl[list(waste)] = True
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
