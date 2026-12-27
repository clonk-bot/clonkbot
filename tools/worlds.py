"""Projects CC0 Poly Haven panoramas into flat 16:9 backdrops, and finds each sun. usage: worlds.py SRC_DIR OUT_DIR"""
import sys, json, numpy as np
from PIL import Image, ImageFilter
from concurrent.futures import ProcessPoolExecutor
Image.MAX_IMAGE_PIXELS = None
W = {  # id: file, centre of view (0..1 round the panorama), pitch in degrees, exposure
 'road': ('rural_asphalt_road', .96, 3, 1.14), 'meadow': ('pretoria_gardens', .93, 3, 1.1), 'beach': ('spiaggia_di_mondello', .04, -1, 1.12),
 'garden': ('symmetrical_garden_02', .47, 1, 1.12), 'desert': ('goegap', .85, 2, 1.12), 'park': ('noon_grass', .7, 3, 1.14)}
VF = 40.0
def hdr_sun(p):
    d = open(p, 'rb').read(); i = d.index(b'\n\n') + 2; j = d.index(b'\n', i); h, w = [int(x) for x in d[i:j].split()[1::2]]; b = np.frombuffer(d, np.uint8, offset=j + 1); o = 0; img = np.zeros((h, w, 4), np.uint8)
    b = b.tobytes()
    for y in range(h):
        o += 4
        for c in range(4):
            x = 0
            while x < w:
                n = b[o]; o += 1
                if n > 128: img[y, x:x + n - 128, c] = b[o]; o += 1; x += n - 128
                else: img[y, x:x + n, c] = np.frombuffer(b[o:o + n], np.uint8); o += n; x += n
    L = img[..., :3].astype(float).sum(-1) * 2.0 ** (img[..., 3].astype(float) - 136); L[h // 2:] = 0
    m = L > L.max() * .5; ys, xs = np.nonzero(m); return float(xs.mean() / w), float(90 - ys.mean() / h * 180)
def run(a):
    k, src, out = a; f, u0, pitch, ev = W[k]; im = np.asarray(Image.open(f'{src}/{f}.jpg').convert('RGB')).astype(np.float32); H, WW = im.shape[:2]
    w, h = 2560, 1440; t = np.tan(np.radians(VF / 2)); x, y = np.meshgrid(((np.arange(w) + .5) / w * 2 - 1) * t * w / h, (1 - (np.arange(h) + .5) / h * 2) * t)
    p = np.radians(pitch); vy = y * np.cos(p) + np.sin(p); vz = np.cos(p) - y * np.sin(p); az = np.arctan2(x, vz); el = np.arctan2(vy, np.hypot(x, vz))
    U = ((u0 + az / (2 * np.pi)) % 1) * WW - .5; V = (.5 - el / np.pi) * H - .5; x0 = np.floor(U).astype(int); y0 = np.floor(V).astype(int); fx = (U - x0)[..., None]; fy = (V - y0)[..., None]
    g = lambda a, b: im[np.clip(b, 0, H - 1), a % WW]
    o = (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy
    o = 255 * (1 - (1 - np.clip(o / 255, 0, 1)) ** ev); o = Image.fromarray(np.clip(o, 0, 255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(1.6, 60, 2)); o.save(f'{out}/{k}.webp', quality=84, method=5); o.resize((1280, 720), Image.LANCZOS).save(f'{out}/{k}-m.webp', quality=82, method=5)
    su, se = hdr_sun(f'{src}/{f}_1k.hdr'); return k, dict(u0=u0, pitch=pitch, vfov=VF, sunAz=round(((su - u0 + .5) % 1 - .5) * 360, 1), sunEl=round(se, 1))
if __name__ == '__main__':
    with ProcessPoolExecutor(3) as ex: print(json.dumps(dict(ex.map(run, [(k, *sys.argv[1:3]) for k in W])), indent=0))
