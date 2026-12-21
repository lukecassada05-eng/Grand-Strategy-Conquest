"""Province labelling of the reference map (tools/reference/provinces.png), shared by geometry.py,
owners.py and tools/eu4/match.py so they all number provinces the same way.

Provinces are 4-connected components of the light interior colour. Components of 14 pixels or more keep
the numbering register.py used (1..NP_MAIN, which wastelands and the registration refer to). Smaller ones,
down to 3 pixels, are tiny islands such as Malta: they are numbered after those (NP_MAIN+1..NP).
"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REF = os.path.join(ROOT, 'tools', 'reference')

def load():
    im = np.array(Image.open(os.path.join(REF, 'provinces.png')).convert('RGB')).astype(np.int16)
    H, W = im.shape[:2]
    lum = im.mean(axis=2)
    white = (im[:, :, 0] > 240) & (im[:, :, 1] > 240) & (im[:, :, 2] > 240)
    white[int(H * 0.94):, int(W * 0.86):] = True          # "Created with mapchart.net" credit
    interior = (~white) & (lum > 150)
    lab, n = ndi.label(interior, structure=[[0, 1, 0], [1, 1, 1], [0, 1, 0]])
    sizes = np.bincount(lab.ravel())
    main = sizes >= 14; main[0] = False
    # a speck counts as an island when it sits in open water (mostly white around it), not in a border line
    small = (sizes >= 3) & ~main; small[0] = False
    remap = np.zeros(n + 1, np.int32)
    NP_MAIN = int(main.sum()); remap[main] = np.arange(1, NP_MAIN + 1)
    cand = np.nonzero(small)[0]
    if len(cand):
        objs = ndi.find_objects(lab)
        keep = []
        for c in cand:
            sl = objs[c - 1]
            if sl is None: continue
            y0, y1 = max(0, sl[0].start - 4), min(H, sl[0].stop + 4); x0, x1 = max(0, sl[1].start - 4), min(W, sl[1].stop + 4)
            box = white[y0:y1, x0:x1]
            if box.mean() > 0.55: keep.append(c)
        remap[keep] = np.arange(NP_MAIN + 1, NP_MAIN + 1 + len(keep))
        NP = NP_MAIN + len(keep)
    else:
        NP = NP_MAIN
    return {'lab': remap[lab], 'white': white, 'H': H, 'W': W, 'NP_MAIN': NP_MAIN, 'NP': NP}

def enlarge_islands(lab, white, NP, max_size=90, radius=3):
    """Small islands grow into the surrounding water so they stay visible and clickable at game resolution."""
    sizes = np.bincount(lab.ravel(), minlength=NP + 1)
    small = np.nonzero((sizes > 0) & (sizes < max_size))[0]; small = small[small > 0]
    out = lab.copy(); wh = white.copy()
    mask = np.isin(lab, small)
    if not mask.any(): return out, wh
    # each water pixel within `radius` of a small island takes that island's label
    dist, (iy, ix) = ndi.distance_transform_edt(~mask, return_indices=True)
    grow = wh & (dist <= radius) & (dist > 0)
    out[grow] = lab[iy[grow], ix[grow]]; wh[grow] = False
    return out, wh
