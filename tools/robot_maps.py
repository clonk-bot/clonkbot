"""Makes site/assets/robot/{wear,relief}.webp from CC0 scans of ambientCG (1K JPG sets), unpacked under SRC/<id>/.
usage: python3 tools/robot_maps.py SRC      needs Pillow and numpy
wear: R = where paint gives way first (even spread 0..1), G = roughness, B = rain streaks and grime (even spread)
relief: a tangent-space normal map of scratches, chips and sprayed paint"""
import sys, os
import numpy as np
from PIL import Image
SRC, N = sys.argv[1], 1024
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../site/assets/robot/')
def load(i, k, mode='L'): return np.asarray(Image.open(f'{SRC}/{i}/{i}_1K-JPG_{k}.jpg').convert(mode).resize((N, N), Image.LANCZOS), np.float32) / 255
def even(a):  # every value equally common, so a threshold is a share of the surface
    r = np.empty(a.size, np.float32); r[np.argsort(a, axis=None, kind='stable')] = np.linspace(0, 1, a.size); return r.reshape(a.shape)
def noise(cells, seed):  # soft tileable noise
    g = np.random.default_rng(seed).random((cells, cells)); g = np.pad(g, 2, mode='wrap'); s = N // cells
    im = Image.fromarray((g * 255).astype('uint8')).resize((s * (cells + 4),) * 2, Image.BICUBIC); return np.asarray(im, np.float32)[2 * s:2 * s + N, 2 * s:2 * s + N] / 255
def blur(a, r):  # wraps round, so the result still tiles
    f = np.fft.fftfreq(N); k = np.exp(-2 * (np.pi * r) ** 2 * (f[:, None] ** 2 + f[None] ** 2)); return np.fft.ifft2(np.fft.fft2(a) * k).real.astype(np.float32)
chips = load('PaintedMetal002', 'Opacity'); marks = load('SurfaceImperfections013', 'Opacity'); pits = load('PaintedMetal007', 'Metalness')
frac = sum(noise(c, c) * w for c, w in ((8, 1), (16, .8), (32, .7), (64, .6), (128, .45), (256, .3)))
wear = even(even(frac) * 1.0 + blur(even(chips + np.random.default_rng(1).random(chips.shape) * .02), .8) * .75 + marks * .8 + even(blur(pits, 1.5)) * .35)
wear = even(blur(wear, .7))
spots = load('SurfaceImperfections002', 'Opacity'); scr = load('Scratches005', 'Opacity'); arcs = load('Scratches002', 'Opacity')
rough = np.clip(.80 + (spots - spots.mean()) * .55 + (noise(8, 5) - .5) * .16 - scr * .35 + arcs * .3, .3, 1)
streak = load('SurfaceImperfections003', 'Opacity'); grime = even(blur(streak, .6) * 1.6 + noise(8, 9) * .22 + noise(32, 4) * .1)
Image.fromarray((np.stack([wear, rough, grime], -1) * 255).astype('uint8')).save(OUT + 'wear.webp', quality=88, method=6)
def nrm(i): v = load(i, 'NormalGL', 'RGB') * 2 - 1; return v[..., :2] - v[..., :2].mean((0, 1))
peel = blur(noise(256, 2) * .6 + noise(128, 3) * .6, 1.2); gy, gx = np.gradient(np.pad(peel, 2, mode='wrap')); peel = np.stack([-gx, gy], -1)[2:-2, 2:-2]
xy = nrm('PaintedMetal002') * .55 + nrm('Scratches002') * .5 + nrm('Scratches005') * .5 + nrm('SurfaceImperfections013') * .35 + peel * 1.3
z = np.sqrt(np.clip(1 - (xy ** 2).sum(-1), .2, 1)); v = np.dstack([xy, z]); v /= np.linalg.norm(v, axis=-1, keepdims=True)
Image.fromarray(((v * .5 + .5) * 255).round().astype('uint8')).save(OUT + 'relief.webp', quality=88, method=6)
print('relief spread', np.abs(xy).mean(), 'rough', rough.mean(), rough.std())
