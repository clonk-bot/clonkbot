"""Shrinks a 1k Radiance HDR to 256 x 128: it only lights the scene. usage: shrink_hdr.py IN OUT"""
import sys, numpy as np
d = open(sys.argv[1], 'rb').read(); i = d.index(b'\n\n') + 2; j = d.index(b'\n', i); h, w = [int(x) for x in d[i:j].split()[1::2]]; o = j + 1; im = np.zeros((h, w, 4), np.uint8)
for y in range(h):
    o += 4
    for c in range(4):
        x = 0
        while x < w:
            n = d[o]; o += 1
            if n > 128: im[y, x:x + n - 128, c] = d[o]; o += 1; x += n - 128
            else: im[y, x:x + n, c] = np.frombuffer(d[o:o + n], np.uint8); o += n; x += n
f = im[..., :3] * np.where(im[..., 3:] > 0, 2.0 ** (im[..., 3:].astype(float) - 136), 0); f = f.reshape(h // 4, 4, w // 4, 4, 3).mean((1, 3)); m = f.max(-1); e = np.where(m > 1e-9, np.ceil(np.log2(np.maximum(m, 1e-9)) + 1e-6), -128)
q = np.zeros(f.shape[:2] + (4,), np.uint8); q[..., :3] = np.clip(f * (2.0 ** (8 - e))[..., None], 0, 255); q[..., 3] = np.where(m > 1e-9, e + 128, 0)
open(sys.argv[2], 'wb').write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n' % q.shape[:2] + q.tobytes())
