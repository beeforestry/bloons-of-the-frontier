"""Paint the 2D sprites of the Rift Lancer and its dropship from the triangles of dump.mts, so the map view and first person show the same thing.
   python3 art_src/rift/render.py <dump.json> <out dir>      needs numpy and Pillow"""
import json, sys
import numpy as np
from PIL import Image, ImageFilter

def look(az, el):
    a, e = np.radians(az), np.radians(el)
    f = np.array([-np.cos(e) * np.sin(a), -np.sin(e), -np.cos(e) * np.cos(a)])       # az 0 looks at the +x-facing model side-on from +z
    r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r)
    return r, np.cross(r, f), f

def render(m, az, el, ppm, pad=14, ss=3, bloom=1.0):
    r, u, f = look(az, el); M = np.stack([r, u, f])
    P = np.array(m['pos']).reshape(-1, 3, 3); N = np.array(m['nor']).reshape(-1, 3, 3)[:, 0]; C = np.array(m['col']).reshape(-1, 3, 3)[:, 0]
    Q = np.array(m['gpos']).reshape(-1, 3, 3); K = np.array(m['gcol']).reshape(-1, 3, 3)[:, 0]
    allv = np.concatenate([P, Q]).reshape(-1, 3) @ M.T; lo, hi = allv.min(0), allv.max(0); s = ppm * ss
    W, H = int((hi[0] - lo[0]) * s) + 2 * pad * ss, int((hi[1] - lo[1]) * s) + 2 * pad * ss
    Z = np.full((H, W), np.inf); rgb = np.zeros((H, W, 3)); nrm = np.zeros((H, W, 3)); glow = np.zeros((H, W, 3)); hit = np.zeros((H, W), bool); wy = np.zeros((H, W))
    def put(T, cols, norms, lit):
        for t, c, n in zip(T, cols, norms):
            v = t @ M.T; x = (v[:, 0] - lo[0]) * s + pad * ss; y = (hi[1] - v[:, 1]) * s + pad * ss; z = v[:, 2]
            d = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
            if abs(d) < 1e-9: continue
            x0, x1, y0, y1 = int(max(0, x.min())), int(min(W - 1, x.max() + 1)), int(max(0, y.min())), int(min(H - 1, y.max() + 1))
            if x1 < x0 or y1 < y0: continue
            X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
            b = ((X - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (Y - y[0])) / d; g = ((x[1] - x[0]) * (Y - y[0]) - (X - x[0]) * (y[1] - y[0])) / d; a = 1 - b - g
            zz = a * z[0] + b * z[1] + g * z[2]; box = (slice(y0, y1 + 1), slice(x0, x1 + 1)); on = (a >= -1e-6) & (b >= -1e-6) & (g >= -1e-6) & (zz < Z[box])
            Z[box][on] = zz[on]; hit[box][on] = True; wy[box][on] = (a * t[0, 1] + b * t[1, 1] + g * t[2, 1])[on]
            rgb[box][on] = c; nrm[box][on] = n; glow[box][on] = 0 if lit else c
    put(P, C, N, True); put(Q, K, np.zeros_like(K), False)
    # light: a warm sun over the viewer's left shoulder, cool sky, a violet rim from behind; shiny plates
    n = nrm; unit = lambda v: np.array(v, float) / np.linalg.norm(v); view = -f; sun = unit(-r * .45 + u * .95 + view * .55); rim = unit(r * .7 + u * .35 - view * .75)
    lam = np.clip(n @ sun, 0, 1); half = unit(sun + view); spec = np.clip(n @ half, 0, 1) ** 26; sky = .5 + .5 * n[..., 1]; edge = np.clip(n @ rim, 0, 1) ** 1.6
    h = (wy - wy[hit].min()) / max(1e-6, np.ptp(wy[hit])); fall = (.78 + .3 * h)[..., None]
    lin = rgb ** 2.2
    out = lin * (lam[..., None] * np.array([3.5, 3.2, 2.8]) + sky[..., None] * np.array([1.0, 1.15, 1.5]) + .5) * fall + spec[..., None] * np.array([.36, .35, .4]) + edge[..., None] * np.array([.16, .08, .3])
    # soft dark seams where depth jumps, so plates separate
    zf = np.where(hit, Z, np.nan); seam = np.zeros((H, W))
    for dx, dy in ((ss, 0), (-ss, 0), (0, ss), (0, -ss)):
        q = np.roll(zf, (dy, dx), (0, 1)); seam = np.maximum(seam, np.nan_to_num(np.clip((zf - q) * 9, 0, 1)))
    out *= (1 - .5 * seam)[..., None]
    isg = glow.sum(-1) > 0; out[isg] = (glow[isg] ** 1.6) * 1.35
    img = np.clip(out, 0, None); img = (img * (1 + img / 2.2)) / (1 + img); img = np.clip(img, 0, 1) ** (1 / 2.2)
    A = Image.fromarray((np.dstack([img, hit]) * 255).astype('uint8'), 'RGBA')
    # what shines spills over the plates and a little past the outline
    gl = Image.fromarray((np.clip(glow, 0, 1) * 255).astype('uint8'), 'RGB'); sp = sum(np.asarray(gl.filter(ImageFilter.GaussianBlur(k * ss)), float) / 255 * w for k, w in ((1.6, .8), (5, .75))) * bloom
    a = np.asarray(A, float) / 255; al = np.clip(a[..., 3] + sp.max(-1) * .9, 0, 1); col = (a[..., :3] * a[..., 3:] + sp * np.array([.8, .55, 1]) ) / np.maximum(al, 1e-4)[..., None]
    # a dark outline, as the painted set has
    o = np.asarray(Image.fromarray((hit * 255).astype('uint8')).filter(ImageFilter.MaxFilter(2 * ss - 1 if ss % 2 else 2 * ss + 1)), float) / 255; line = o * (1 - a[..., 3])
    na = np.maximum(al, line * .85); col = np.where((line > 0)[..., None], col * (al / np.maximum(na, 1e-4))[..., None] + np.array([.03, .02, .05]) * (1 - al / np.maximum(na, 1e-4))[..., None], col)
    # premultiplied downsample
    pm = np.dstack([np.clip(col, 0, 1) * na[..., None], na]); h2, w2 = H // ss, W // ss; pm = pm[:h2 * ss, :w2 * ss].reshape(h2, ss, w2, ss, 4).mean((1, 3)); al2 = pm[..., 3:]
    return Image.fromarray((np.clip(np.dstack([pm[..., :3] / np.maximum(al2, 1e-4), al2]), 0, 1) * 255).astype('uint8'), 'RGBA')

if __name__ == '__main__':
    d = json.load(open(sys.argv[1])); out = sys.argv[2]
    crop = lambda im: im.crop(im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
    for name, m, az, el, ppm in (('bug_lancer', 'lancer', 44, 18, 112), ('rift_carrier', 'carrier', 30, 26, 34), ('rift_carrier_open', 'carrier_open', 30, 26, 34)):
        im = render(d[m], az, el, ppm)
        if name.startswith('rift_carrier'): pass
        else: im = crop(im)
        im.save(f'{out}/{name}.webp', quality=92, method=6); print(name, im.size)
