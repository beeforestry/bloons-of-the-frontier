"""python smoke.py out_dir [puff|blast|mushroom ...]: the smoke and fire pictures of the destroyer's missiles, worked out as real clouds in a 3D grid
(light from the upper left, fire that shines through its own smoke). Our own work, made from noise.
  fx_puffs.webp     4 puffs of smoke side by side (grey, tinted by the game)
  fx_blast.webp     4 x 4 frames of a missile's explosion
  fx_mushroom.webp  6 x 4 frames of the nuke's cloud, foot of the cloud at 0.94 of a frame's height"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
out = sys.argv[1]; os.makedirs(out, exist_ok=True); what = sys.argv[2:] or ['puff', 'blast', 'mushroom']
def noise(n, beta, seed, lo=2.0):
    """Clouds of noise that wrap round, roughly -1..1; bigger beta = softer."""
    r = np.random.default_rng(seed).standard_normal((n, n, n)).astype(np.float32); f = np.fft.rfftn(r); k = np.fft.fftfreq(n) * n; K = np.sqrt(k[:, None, None] ** 2 + k[None, :, None] ** 2 + (np.fft.rfftfreq(n) * n)[None, None, :] ** 2)
    f *= np.where(K < lo, 0, np.maximum(K, 1) ** (-beta / 2)); x = np.fft.irfftn(f, s=(n, n, n)).astype(np.float32); return x / (x.std() * 2)
def billow(n, seed, lo):  # cauliflower: round bulges with creases between them
    return 0.62 * np.abs(noise(n, 4.6, seed, lo)) + 0.28 * np.abs(noise(n, 3.6, seed + 1, lo * 2.6)) + 0.14 * np.abs(noise(n, 3.0, seed + 2, lo * 6))
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def fire(t):  # 0 cold .. 1 white hot
    return np.stack([np.clip(t * 3.0, 0, 1) ** 1.1 * 1.15, np.clip(t * 1.9 - 0.32, 0, 1) ** 1.15, np.clip(t * 2.2 - 1.15, 0, 1) ** 1.3], -1) * (0.25 + 1.25 * t[..., None])
def march(D, T, albedo, amb=0.42, sun=1.05, k=0.55, glow=1.0):
    """D[z up, y away, x right] density, T heat. Seen along y. Gives straight RGB and alpha."""
    n = D.shape[2]; L = np.zeros(D.shape[1:], np.float32); S = np.empty_like(D)
    for z in range(D.shape[0] - 1, -1, -1): S[z] = np.exp(-L * 0.10 * k); L = nd.shift(L, (0.55, 0.75), order=1, prefilter=False) + D[z]
    ao = np.exp(-nd.uniform_filter(D, 13) * 1.15); sky = np.linspace(0.62, 1.0, D.shape[0], dtype=np.float32)[:, None, None]
    lit = (sun * S)[..., None] * np.array([1.0, 0.93, 0.82], np.float32) + (amb * (0.35 + 0.65 * ao) * sky)[..., None] * np.array([0.80, 0.90, 1.05], np.float32)
    C = np.zeros((D.shape[0], n, 3), np.float32); A = np.zeros((D.shape[0], n), np.float32)
    for y in range(D.shape[1]):
        a = 1 - np.exp(-D[:, y] * k); w = (1 - A) * a; c = np.asarray(albedo, np.float32) * lit[:, y]
        if T is not None: h = np.clip(T[:, y], 0, 1); c = c * (1 - 0.85 * np.clip(h * 2, 0, 1))[..., None] + fire(h) * glow
        C += w[..., None] * c; A += w
    return np.clip(C / np.maximum(A, 1e-4)[..., None], 0, 1), np.clip(A, 0, 1)
def pic(C, A, size):
    im = Image.fromarray((np.dstack([C ** (1 / 1.35), A])[::-1] * 255 + 0.5).astype(np.uint8), 'RGBA'); a = np.asarray(im, np.float32) / 255; a[..., :3] *= a[..., 3:]
    q = np.stack([np.asarray(Image.fromarray(a[..., i], 'F').resize((size, round(size * a.shape[0] / a.shape[1])), Image.LANCZOS)) for i in range(4)], -1); q[..., :3] /= np.maximum(q[..., 3:], 1e-3); return Image.fromarray((np.clip(q, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
def sheet(fr, cols, name, q):
    w, h = fr[0].size; o = Image.new('RGBA', (w * cols, h * (len(fr) // cols)))
    for i, f in enumerate(fr): o.paste(f, ((i % cols) * w, (i // cols) * h))
    o.save(f'{out}/{name}.webp', quality=q, method=6, alpha_quality=80); print(name, o.size, os.path.getsize(f'{out}/{name}.webp'), flush=True)
def grid(n, nz=None): z = (np.arange(nz or n) + 0.5) / n; x = (np.arange(n) + 0.5) / n - 0.5; return z[:, None, None].astype(np.float32), x[None, :, None].astype(np.float32), x[None, None, :].astype(np.float32)
if 'puff' in what:
    n = 96; fr = []; z, y, x = grid(n)
    for s in range(4):
        B = billow(n, 10 + s * 7, 2.4); r = np.sqrt((z - 0.5) ** 2 + y ** 2 + x ** 2); d = sm(0.0, 0.10, 0.27 + 0.26 * B - r) * 0.55 * sm(0.5, 0.40, r); C, A = march(d, None, 0.98, amb=0.50, sun=0.80, k=0.42); fr.append(pic(C, A * 0.96, 128))
    sheet(fr, 4, 'fx_puffs', 86)
if 'blast' in what:
    n = 112; B = billow(n, 91, 2.2); N = noise(n, 4.0, 95, 2); z, y, x = grid(n); fr = []
    for i in range(16):
        t = i / 15; R = 0.12 + 0.25 * (1 - (1 - min(1, t * 1.15)) ** 2.6); up = 0.03 + 0.10 * t; r = np.sqrt((z - 0.44 - up) ** 2 * 1.1 + y ** 2 + x ** 2); b = np.roll(B, (int(t * 14), 0, 0), (0, 1, 2)); q = R * 0.72 + (0.10 + 0.34 * R) * b * 1.25 - r
        d = sm(0.0, 0.05 + 0.05 * t, q) * (1.3 - 0.95 * t) * sm(0.5, 0.42, r) * (1 - sm(0.62, 1.0, t) * 0.75)
        heat = np.clip(1.35 * (1 - t) ** 0.85 + 1.5 * (q / R) * (1 - t) - 0.62 * t - 0.62 * sm(0.0, 0.5, t) * (b * 1.1) + 0.18 * N * (1 - t), 0, 1.05); C, A = march(d, heat, np.array([0.44, 0.40, 0.37]) * (1 - 0.3 * t), k=0.75); fr.append(pic(C, A * (1 - sm(0.78, 1.02, t)), 144))
    sheet(fr, 4, 'fx_blast', 84)
if 'mushroom' in what:
    n = 150; nz = 150; B = billow(n, 41, 2.5); N = noise(n, 4.2, 47, 2); z, y, x = grid(n, nz); fr = []; rr = np.sqrt(x ** 2 + y ** 2); G = 0.06
    for i in range(24):
        t = i / 23; e = 1 - (1 - t) ** 2.2; grow = 1 - (1 - min(1, t * 1.6)) ** 2.5; h = G + 0.10 + 0.50 * e; Rm = 0.045 + 0.165 * grow + 0.03 * t; rm = 0.09 + 0.065 * grow
        b = np.roll(B, (int(e * 70), 0, 0), (0, 1, 2)); b2 = np.roll(B, (int(e * 95), 40, 20), (0, 1, 2)); torus = rm - np.sqrt((rr - Rm) ** 2 + (z - h) ** 2 * 0.95); dome = 1 - np.sqrt((rr / (Rm + rm * 0.55)) ** 2 + ((z - h - rm * 0.25) / (rm * 1.45)) ** 2); cap = np.maximum(torus, dome * rm * 0.95)
        zz = np.clip((z - G) / max(1e-3, h - G), 0, 1); sr = 0.055 + 0.035 * grow + 0.085 * np.exp(-zz * 7) * (0.5 + grow) + 0.05 * sm(0.72, 1.0, zz); stem = np.where((z > G - 0.02) & (z < h), sr - rr, -1.0)
        Rs = 0.09 + 0.33 * (1 - (1 - t) ** 1.8); skirt = (0.05 + 0.02 * grow) - np.sqrt((np.abs(rr - Rs * 0.82)) ** 2 * 0.55 + (z - G - 0.03) ** 2 * 1.4); ball = (0.10 + 0.17 * min(1, t * 6)) - np.sqrt(rr ** 2 + (z - G - 0.08 - 0.3 * t) ** 2)
        early = 1 - sm(0.06, 0.24, t); q1 = np.maximum(cap, ball * early - (1 - early) * 0.5) + 0.125 * (b - 0.30); q2 = stem + 0.055 * (b2 - 0.30); q3 = skirt + 0.075 * (b2 - 0.32); edge = sm(0.5, 0.45, np.maximum(np.abs(x), np.abs(y))) * sm(1.0, 0.95, z)
        d = np.maximum(np.maximum(sm(0, 0.030, q1) * 1.25, sm(0, 0.028, q2) * 1.05), sm(0, 0.04, q3) * 0.55 * (1 - 0.55 * t)) * edge * sm(G - 0.045, G + 0.035, z)
        hot = (1 - t) ** 0.75; under = sm(h + rm * 0.7, h - rm * 0.9, z); heat = np.clip(1.35 * (1 - sm(0.0, 0.30, t)) + hot * (0.30 + 0.75 * under) - (0.50 + 0.75 * t) * b * 1.05 + 0.20 * N * hot + 2.2 * np.maximum(q1, 0) * hot - 0.50 * sm(0.25, 1.0, t), 0, 1.05) * np.where(q1 > q3, 1, 0.75 * hot)
        C, A = march(d, heat, np.array([0.52, 0.47, 0.43]) * (1 - 0.12 * t), amb=0.38, sun=1.0, k=0.62); fr.append(pic(C, A * sm(0.972, 0.897, (np.arange(A.shape[0]) + 0.5) / A.shape[0])[:, None], 256)) # (the foot fades into the ground)
    sheet(fr, 6, 'fx_mushroom', 80)
