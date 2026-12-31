# maakt hoogte.bin: grove hoogtekaart van België (±195 m), reserve als de fijne kaart niet bereikbaar is
# python3 hoogte.py <map met z10-terrariumtegels x_y.png> hoogte.bin
import sys, os, gzip, struct, numpy as np
from PIL import Image
D = sys.argv[1]; L = [tuple(map(int, f[:-4].split('_'))) for f in os.listdir(D) if f.endswith('.png')]
x0, x1, y0, y1 = min(a for a, _ in L), max(a for a, _ in L), min(b for _, b in L), max(b for _, b in L)
g = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256))
for x, y in L:
    a = np.asarray(Image.open(f'{D}/{x}_{y}.png').convert('RGB')).astype(float); g[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
h, w = g.shape; g = np.maximum(g, -3).reshape(h // 2, 2, w // 2, 2).mean((1, 3)); q = np.round(g * 2).astype(np.int16)
d = np.diff(q, axis=1, prepend=0).astype('<i2').tobytes(); d = d[0::2] + d[1::2]
open(sys.argv[2], 'wb').write(gzip.compress(struct.pack('<HHHH', x0, y0, w // 2, h // 2) + d, 9)); print(x0, y0, w // 2, h // 2, 'hoogste', g.max(), os.path.getsize(sys.argv[2]) // 1024, 'kB')
