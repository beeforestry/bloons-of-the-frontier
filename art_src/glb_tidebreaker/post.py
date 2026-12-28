"""python post.py renders_dir out_dir [width]: painter's finish on the renders -> the map pictures (WebP) + the foam round the hull + looks.json (muzzle and ground point on the picture)."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as nd
src, out = sys.argv[1:3]; W = int(sys.argv[3]) if len(sys.argv) > 3 else 460
KEYS = ['0', 't1', 't2', 't3', 'n1', 'n2', 'n3', 'p1', 'p2', 'p3']; os.makedirs(out, exist_ok=True); meta = []
blur = lambda a, s: np.stack([nd.gaussian_filter(a[..., i], s) for i in range(a.shape[-1])], -1) if a.ndim == 3 else nd.gaussian_filter(a, s)
def kuwahara(rgb, a, r):
    """Flat strokes with clean edges: every pixel takes the calmest of its four neighbour quarters."""
    k = r + 1; lum = rgb.mean(-1); best = None
    for dy in (-r / 2, r / 2):
        for dx in (-r / 2, r / 2):
            f = lambda q: nd.shift(nd.uniform_filter(q, k), (dy, dx), order=0, mode='nearest'); w = f(a) + 1e-4; m = f(lum * a) / w; v = f(lum * lum * a) / w - m * m + (1 - f(a)) * 0.5
            c = np.stack([f(rgb[..., i] * a) / w for i in range(3)], -1)
            if best is None: best, bc = v.copy(), c
            else: s = v < best; best[s] = v[s]; bc[s] = c[s]
    return bc
for i, k in enumerate(KEYS):
    if not os.path.exists(f'{src}/{k}.png'): continue
    im = np.asarray(Image.open(f'{src}/{k}.png').convert('RGBA'), np.float32) / 255; rgb, a = im[..., :3], im[..., 3]; f = im.shape[1] / W
    rgb = 0.45 * rgb + 0.55 * kuwahara(rgb, a, max(2, int(round(1.1 * f)))) * a[..., None] + 0.55 * rgb * (1 - a[..., None])
    # deeper darks, crisp mid detail
    pm = rgb * a[..., None]; wide = blur(pm, 5 * f) / np.maximum(blur(a, 5 * f), 1e-3)[..., None]; fine = blur(pm, 0.9 * f) / np.maximum(blur(a, 0.9 * f), 1e-3)[..., None]
    rgb = rgb + 0.30 * (rgb - wide) + 0.75 * (rgb - fine); rgb = np.clip(rgb, 0, 1)
    rgb = np.clip(rgb * (0.80 + 0.36 * np.sqrt(rgb)), 0, 1); g = rgb.mean(-1, keepdims=True); rgb = np.clip(g + (rgb - g) * 1.10, 0, 1)
    # shade towards the ground
    ys = np.where(a.max(1) > 0.5)[0]; t = np.clip((np.arange(im.shape[0]) - ys[0]) / (ys[-1] - ys[0]), 0, 1); rgb *= (1.03 - 0.20 * np.clip(t - 0.55, 0, 1) / 0.45)[:, None, None]
    H = round(im.shape[0] / f); size = (W, H); rs = lambda q: np.stack([np.asarray(Image.fromarray(q[..., j].astype(np.float32), 'F').resize(size, Image.LANCZOS)) for j in range(q.shape[-1])], -1)
    A = np.clip(rs(a[..., None])[..., 0], 0, 1); C = np.clip(rs(rgb * a[..., None]) / np.maximum(A, 1e-3)[..., None], 0, 1)
    # a thin dark rim lifts it off the map
    rim = np.clip(nd.gaussian_filter(nd.grey_dilation(A, size=(3, 3)), 0.55) * 1.05, 0, 1) * 0.82; OA = np.maximum(A, rim); C = (C * A[..., None] + np.array([0.055, 0.05, 0.05]) * (OA - A)[..., None]) / np.maximum(OA, 1e-3)[..., None]
    gl = np.asarray(Image.open(f'{src}/{k}_glow.png').convert('RGB').resize(size, Image.LANCZOS), np.float32) / 255; hot = gl * (np.asarray(gl.max(-1) > 0.25)[..., None])
    st = {'0': 0.25, '1': 0.55, '2': 0.75, '3': 1.0}[k[-1]]; halo = np.clip(0.55 * blur(hot, 2.2) + 0.75 * blur(hot, 6.5), 0, 1) * st
    C = 1 - (1 - C) * (1 - halo * 0.85); ha = np.clip(halo.max(-1) * 0.9, 0, 0.75); NA = OA + ha * (1 - OA); hc = halo / np.maximum(halo.max(-1, keepdims=True), 1e-3)
    C = (C * OA[..., None] + hc * (ha * (1 - OA))[..., None]) / np.maximum(NA, 1e-3)[..., None]; NA[NA < 0.02] = 0
    Image.fromarray((np.clip(np.dstack([C, NA]), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{out}/tidebreaker_{i}.webp', quality=88, method=6)
    Image.open(f'{out}/tidebreaker_{i}.webp').save(f'{out}/{k}.png'); m = json.load(open(f'{src}/{k}.json')); meta.append((i, m, [W, H]))
json.dump({i: {'muzzle': [round(v, 3) for v in m['muzzle']], 'foot': [round(v, 3) for v in m['foot']], 'size': s} for i, m, s in meta}, open(f'{out}/looks.json', 'w'))

# the water round the hull: dark shadow on the sea, broken white foam along the waterline, bow wave and wake; same canvas as the ship
ST = [(-6.8, 1.15), (-5.4, 1.56), (-3.2, 1.78), (-0.6, 1.84), (1.8, 1.68), (3.7, 1.24), (5.3, 0.70), (6.5, 0.26), (7.2, 0.03)] # ship.py: x and half width at the waterline
m = meta[0][1]; W, H = meta[0][2]; Q = 2; w, h = W * Q, H * Q; o, ex, ey = (np.array(m[k]) * (w, h) for k in ('foot', 'fore', 'side')); M = np.linalg.inv(np.stack([ex - o, ey - o], 1))
py, px = np.mgrid[0:h, 0:w] + 0.5; X, Y = (M[i, 0] * (px - o[0]) + M[i, 1] * (py - o[1]) for i in (0, 1)); hw = np.interp(X, [a for a, _ in ST], [b for _, b in ST])
over = np.maximum(np.maximum(-6.8 - X, X - 7.2), 0); d = np.hypot(np.maximum(np.abs(Y) - hw, 0), over) * np.where((np.abs(Y) < hw) & (over == 0), -1, 1) # metres off the hull
rng = np.random.default_rng(4); ns = sum(nd.zoom(rng.random((int(h / c) + 3, int(w / c) + 3)), c, order=1)[:h, :w] * g for c, g in ((26, .4), (11, .35), (5, .25)))
ring = np.exp(-(np.maximum(d, 0) / (0.34 + 0.05 * np.maximum(X, 0))) ** 1.4); bow = np.exp(-((np.abs(Y) - hw - 0.12 - np.maximum(6.6 - X, 0) * 0.30) / 0.20) ** 2) * np.clip((X + 1.0) / 6, 0, 1) * (X < 7)
wake = np.exp(-(Y / (1.1 + 0.18 * np.maximum(-6 - X, 0))) ** 4) * np.clip((-6.2 - X) / 0.6, 0, 1) * np.clip((X + 9.6) / 3.0, 0, 1) * 0.75
foam = np.clip(np.maximum.reduce([ring, bow * 0.9, wake]) * (0.55 + 1.1 * ns) - 0.18, 0, 1) ** 0.8; dark = np.clip(1 - np.maximum(d, 0) / 1.5, 0, 1) ** 1.6 * 0.42
e = 14 * Q; edge = np.clip(np.minimum.reduce([px, w - px, py, h - py]) / e, 0, 1); foam *= edge; dark *= edge
A = foam * 0.92 + dark * (1 - foam * 0.92); C = (np.array([0.93, 0.97, 1.0]) * (foam * 0.92)[..., None] + np.array([0.02, 0.06, 0.10]) * (dark * (1 - foam * 0.92))[..., None]) / np.maximum(A, 1e-3)[..., None]
Image.fromarray((np.clip(np.dstack([C, A]), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').resize((W, H), Image.LANCZOS).save(f'{out}/tidebreaker_foam.webp', quality=86, method=6)
