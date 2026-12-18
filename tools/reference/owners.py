# Reads the 1444 owners map (tools/reference/owners.png, same layout as provinces.png plus a legend)
# and gives every reference province the nation whose colour covers most of it.
# Output: .build/ref_owners.json  {"legend": [{name, rgb}], "owner": {refProvinceId: legendIndex}}
import os, json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REF = os.path.join(ROOT, 'tools', 'reference'); BUILD = os.path.join(ROOT, '.build')
# same province labelling as register.py
im = np.array(Image.open(os.path.join(REF, 'provinces.png')).convert('RGB')).astype(np.int16)
H, W = im.shape[:2]
lum = im.mean(axis=2)
white = (im[:, :, 0] > 240) & (im[:, :, 1] > 240) & (im[:, :, 2] > 240)
white[int(H * 0.94):, int(W * 0.86):] = True
interior = (~white) & (lum > 150)
lab, n = ndi.label(interior, structure=[[0, 1, 0], [1, 1, 1], [0, 1, 0]])
sizes = np.bincount(lab.ravel()); keep = sizes >= 14; keep[0] = False
remap = np.zeros(n + 1, np.int32); remap[keep] = np.arange(1, keep.sum() + 1); lab = remap[lab]; NP = int(keep.sum())

legend = json.load(open(os.path.join(REF, 'owners_legend.json')))
cols = np.array([d['rgb'] for d in legend], np.int32)
own = np.array(Image.open(os.path.join(REF, 'owners.png')).convert('RGB'))[:H].astype(np.int32)
own[1030:2160, 225:1340] = 240                         # legend box
flat = own.reshape(-1, 3); L = lab.ravel()
# nearest legend colour per distinct pixel colour
key = (flat[:, 0] << 16) | (flat[:, 1] << 8) | flat[:, 2]
uk, inv = np.unique(key, return_inverse=True)
ucol = np.stack([uk >> 16, (uk >> 8) & 255, uk & 255], 1)
d = ((ucol[:, None, :] - cols[None, :, :]) ** 2).sum(2)
best = d.argmin(1); ok = d.min(1) <= 3 * 14 ** 2
grey = (np.abs(ucol - 115).sum(1) < 30) | (np.abs(ucol - 240).sum(1) < 30)
pix = np.where(ok & ~grey, best, -1)[inv]
sel = (L > 0) & (pix >= 0)
votes = np.zeros((NP + 1, len(legend)), np.int32)
np.add.at(votes, (L[sel], pix[sel]), 1)
tot = np.bincount(L, minlength=NP + 1)
owner = {}
for r in range(1, NP + 1):
    v = votes[r]; k = int(v.argmax())
    if v[k] > 0.4 * tot[r]: owner[r] = k
json.dump({'legend': legend, 'owner': owner}, open(os.path.join(BUILD, 'ref_owners.json'), 'w'), ensure_ascii=False)
used = len(set(owner.values()))
print(f'{len(owner)} of {NP} reference provinces owned, {used} of {len(legend)} nations on the map')
missing = [legend[i]['name'] for i in range(len(legend)) if i not in set(owner.values())]
print('not found on map:', ', '.join(missing))
