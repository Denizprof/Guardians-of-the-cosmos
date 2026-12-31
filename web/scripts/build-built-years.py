# World Settlement Footprint Evolution (DLR, CC BY 4.0) -> small 0.25 degree PNGs of Turkey: 0 = not built by 2015, else year - 1984.
import glob, sys, numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
out, src = sys.argv[1], sys.argv[2]
N, S = 960, 0.5
tiles = []
for f in glob.glob(src + '/*.tif'):
    im = Image.open(f); t = im.tag_v2
    a = np.array(im); v = np.where(a > 0, a - 1984, 255).astype(np.uint8)
    tiles.append((t[33922][3], t[33922][4], t[33550][0], v))
chunks = []
for ix in range(int(25.5 / S), int(45 / S)):
    for iy in range(int(35.75 / S), int(42.25 / S)):
        west, north = ix * S, (iy + 1) * S
        got = np.full((N, N), 255, np.uint8)
        for dx in (0.25, 0.75):
            for dy in (0.25, 0.75):
                lon = west + (np.arange(N) + dx) * S / N; lat = north - (np.arange(N) + dy) * S / N
                for x0, y0, d, v in tiles:
                    c = np.floor((lon - x0) / d).astype(int); r = np.floor((y0 - lat) / d).astype(int)
                    cm = (c >= 0) & (c < v.shape[1]); rm = (r >= 0) & (r < v.shape[0])
                    if cm.any() and rm.any():
                        got[np.ix_(rm, cm)] = np.minimum(got[np.ix_(rm, cm)], v[np.ix_(r[rm], c[cm])])
        got[got == 255] = 0
        if got.any():
            Image.fromarray(got, 'L').save(f'{out}/{ix}_{iy}.png', optimize=True); chunks.append(f'{ix}_{iy}')
open(out + '/index.json', 'w').write('[' + ','.join(f'"{c}"' for c in chunks) + ']')
print(len(chunks))
