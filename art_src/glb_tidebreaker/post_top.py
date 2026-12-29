"""python post_top.py renders_dir out_dir look_number...: painter's finish on the pictures of top.py -> tidetop_<n>.webp, 4 x 4 headings with the ship's shadow on the water
(python post_top.py - out_dir foam: the foam round the hull, bow to the right)."""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
src, out = sys.argv[1:3]; W = 384; N = 16; KEYS = ['0', 't1', 't2', 't3', 'n1', 'n2', 'n3', 'p1', 'p2', 'p3']; os.makedirs(out, exist_ok=True)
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
def finish(p, st):
    im = np.asarray(Image.open(p + '.png').convert('RGBA'), np.float32) / 255; rgb, a = im[..., :3], im[..., 3]; f = im.shape[1] / W
    rgb = 0.55 * rgb + 0.45 * kuwahara(rgb, a, max(2, int(round(1.0 * f)))) * a[..., None] + 0.45 * rgb * (1 - a[..., None])
    pm = rgb * a[..., None]; wide = blur(pm, 5 * f) / np.maximum(blur(a, 5 * f), 1e-3)[..., None]; fine = blur(pm, 0.9 * f) / np.maximum(blur(a, 0.9 * f), 1e-3)[..., None]
    rgb = np.clip(rgb + 0.22 * (rgb - wide) + 0.70 * (rgb - fine), 0, 1); rgb = np.clip(rgb * (0.84 + 0.34 * np.sqrt(rgb)), 0, 1); g = rgb.mean(-1, keepdims=True); rgb = np.clip(g + (rgb - g) * 1.12, 0, 1)
    size = (W, W); rs = lambda q: np.stack([np.asarray(Image.fromarray(q[..., j].astype(np.float32), 'F').resize(size, Image.LANCZOS)) for j in range(q.shape[-1])], -1)
    A = np.clip(rs(a[..., None])[..., 0], 0, 1); C = np.clip(rs(rgb * a[..., None]) / np.maximum(A, 1e-3)[..., None], 0, 1)
    rim = np.clip(nd.gaussian_filter(nd.grey_dilation(A, size=(3, 3)), 0.55) * 1.05, 0, 1) * 0.75; OA = np.maximum(A, rim); C = (C * A[..., None] + np.array([0.05, 0.05, 0.055]) * (OA - A)[..., None]) / np.maximum(OA, 1e-3)[..., None]
    gl = np.asarray(Image.open(p + '_glow.png').convert('RGB').resize(size, Image.LANCZOS), np.float32) / 255; hot = gl * (gl.max(-1) > 0.25)[..., None]; halo = np.clip(0.5 * blur(hot, 1.6) + 0.6 * blur(hot, 5.0), 0, 1) * st
    C = 1 - (1 - C) * (1 - halo * 0.8); ha = np.clip(halo.max(-1) * 0.8, 0, 0.7); NA = OA + ha * (1 - OA); hc = halo / np.maximum(halo.max(-1, keepdims=True), 1e-3); C = (C * OA[..., None] + hc * (ha * (1 - OA))[..., None]) / np.maximum(NA, 1e-3)[..., None]
    sh = nd.gaussian_filter(np.asarray(Image.open(p + '_sh.png').convert('L').resize(size, Image.LANCZOS), np.float32) / 255, 0.9) * 0.52; TA = NA + sh * (1 - NA); C = (C * NA[..., None] + np.array([0.015, 0.05, 0.075]) * (sh * (1 - NA))[..., None]) / np.maximum(TA, 1e-3)[..., None]; TA[TA < 0.02] = 0
    return Image.fromarray((np.clip(np.dstack([C, TA]), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
if sys.argv[3] == 'foam': # broken white water along the hull, a bow wave and a short wake: a ship that lies in the swell
    ST = [(-6.8, 1.15), (-5.4, 1.56), (-3.2, 1.78), (-0.6, 1.84), (1.8, 1.68), (3.7, 1.24), (5.3, 0.70), (6.5, 0.26), (7.2, 0.03)]; w = 512; M = 20.4; py, px = np.mgrid[0:w, 0:w] + 0.5; X = (px - w / 2) * M / w + 0.6; Y = (py - w / 2) * M / w # (centre = the point the ship turns about)
    hw = np.interp(X, [a for a, _ in ST], [b for _, b in ST]); over = np.maximum(np.maximum(-6.8 - X, X - 7.2), 0); d = np.hypot(np.maximum(np.abs(Y) - hw, 0), over) * np.where((np.abs(Y) < hw) & (over == 0), -1, 1); rng = np.random.default_rng(4)
    ns = sum(nd.zoom(rng.random((int(w / c) + 3, int(w / c) + 3)), c, order=1)[:w, :w] * g for c, g in ((24, .4), (10, .35), (4, .25))); ring = np.exp(-(np.maximum(d - 0.12, 0) / (0.34 + 0.03 * np.maximum(X, 0))) ** 1.3); wave = lambda q, r, k: np.exp(-((d - q) / r) ** 2) * k
    bow = np.exp(-((np.abs(Y) - hw - 0.15 - np.maximum(6.8 - X, 0) * 0.34) / 0.20) ** 2) * np.clip((X + 0.5) / 6, 0, 1) * (X < 7.2); wake = np.exp(-(Y / (1.0 + 0.2 * np.maximum(-6 - X, 0))) ** 4) * np.clip((-6.2 - X) / 0.6, 0, 1) * np.clip((X + 9.2) / 2.6, 0, 1) * 0.7
    F = np.clip(np.maximum.reduce([ring, bow * 0.85, wake, wave(1.0, 0.14, 0.75) * np.clip(ns * 4 - 1.7, 0, 1), wave(1.8, 0.16, 0.6) * np.clip(ns[::-1] * 4 - 1.8, 0, 1)]) * (0.45 + 1.15 * ns) - 0.2, 0, 1) ** 0.85; Image.fromarray((np.dstack([np.full((w, w, 3), (0.94, 0.98, 1.0)), F * 0.9]) * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{out}/tidebreaker_foam.webp', quality=84, method=6); sys.exit()
for n in map(int, sys.argv[3:]):
    k = KEYS[n]; o = Image.new('RGBA', (W * 4, W * 4))
    for i in range(N): o.paste(finish(f'{src}/{k}_{i:02d}', {'0': 0.2, '1': 0.4, '2': 0.6, '3': 0.85}[k[-1]]), (i % 4 * W, i // 4 * W))
    o.save(f'{out}/tidetop_{n}.webp', quality=82, method=6, alpha_quality=88); print(n, os.path.getsize(f'{out}/tidetop_{n}.webp'), flush=True)
