"""The Worm King: one worm, built from numbers (no sculpt, no photos, no third-party art). python model.py out_dir
Unit radius, z = along the body (0 = tail end, BODY = where the head starts), +x = its back, y = its side. Writes
  worm.npz, worm.json   the meshes (skin = body tube, head = collar, four jaw petals, throat, teeth and fangs, spines = the spikes along the body, crown = the horns only the king wears), each full and light, with bones
  skin_*.png head_*.png   colour, relief (height + normal), occlusion + roughness: painted from the same height fields the relief comes from.
Bones: 0..RINGS along the body (one per ring; the last carries the head), then a hinge and a tip for each jaw."""
import sys, os, math, numpy as np
from PIL import Image
from scipy import ndimage as nd
RINGS, PITCH, BODY = 24, 9.2 / 24, 9.2
SPLIT, PETAL = 0.60, 2.3   # where the jaws part from the collar (above BODY), how long they are
JAWS = [math.radians(45 + 90 * k) for k in range(4)]  # middle of each jaw round the axis
TILE = 4                    # rings in one skin picture

# ------------------------------------------------------------------ pictures
def lin(h): h = h.lstrip('#'); c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)
def ss(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def fbm(h, w, seed, lo=2.0, slope=1.8, asp=(1.0, 1.0)):
    """Cloudy noise that repeats at the edges, mean 0, spread 1. lo = features across the picture's width; asp stretches it."""
    r = np.random.default_rng(seed); f = np.fft.rfft2(r.standard_normal((h, w))); y = np.fft.fftfreq(h)[:, None] * w * asp[0]; x = np.fft.rfftfreq(w)[None] * w * asp[1]; k = np.hypot(x, y); k[0, 0] = 1
    a = np.where(k < lo, (k / lo) ** 2, 1) * np.maximum(k, lo) ** -slope; a[0, 0] = 0; n = np.fft.irfft2(f * a, (h, w)); return (n - n.mean()) / n.std()
def cells(h, w, n, seed, asp=1.0):
    """Distance to the nearest and second nearest of n scattered points, repeating, in units of their usual spacing."""
    from scipy.spatial import cKDTree
    r = np.random.default_rng(seed); P = r.random((n, 2)) * (h * asp, w); Q = np.concatenate([P + (i * h * asp, j * w) for i in (-1, 0, 1) for j in (-1, 0, 1)]); Y, X = np.mgrid[0:h, 0:w]; d, i = cKDTree(Q).query(np.stack([Y.ravel() * asp, X.ravel()], 1), 2); s = math.sqrt(h * asp * w / n)
    return (d[:, 0] / s).reshape(h, w), (d[:, 1] / s).reshape(h, w), (i[:, 0] % n).reshape(h, w)
def veins(h, w, seed, lo, wid): n = fbm(h, w, seed, lo, 2.2); return np.exp(-(n / wid) ** 2)
def bake(H, C, R, sx, sy, out, name, wrap=True, deep=1.0, ao_px=(3, 14)):
    """height (units), colour (linear), roughness -> pictures. sx, sy = px per unit across and along."""
    md = 'wrap' if wrap else 'nearest'; gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * 0.5 * sx; gy = nd.correlate1d(H, [-0.5, 0, 0.5], axis=0, mode=md) * sy
    N = np.stack([-gx * deep, -gy * deep, np.ones_like(H)], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True)
    ao = np.ones_like(H)
    for p, k in zip(ao_px, (9.0, 5.0)): ao *= np.clip(1 - k * np.maximum(nd.gaussian_filter(H, p, mode=md) - H, 0), 0.25, 1)
    C = C * (0.35 + 0.65 * ao)[..., None]
    Image.fromarray((srgb(C) * 255 + 0.5).astype(np.uint8)).save(f'{out}/{name}_col.png')
    Image.fromarray(((N * [0.5, 0.5, 0.5] + 0.5) * 255 + 0.5).astype(np.uint8)).save(f'{out}/{name}_nrm.png')
    Image.fromarray((np.stack([ao, np.clip(R, 0.04, 1), np.zeros_like(R)], -1) * 255 + 0.5).astype(np.uint8)).save(f'{out}/{name}_orm.png')
    h = H - H.min(); Image.fromarray((h / h.max() * 65535).astype(np.uint16)).save(f'{out}/{name}_hgt.png'); return float(h.max())
mix = lambda a, b, t: a + (b - a) * np.asarray(t)[..., None]
CRIMSON, BLOOD, NIGHT, FLESH, PALE, PLUM, OCHRE, EARTH = [lin(c) for c in ('#6d1416', '#3f090c', '#15100f', '#5b3222', '#8a6a48', '#2c1220', '#8a4a22', '#3d3022')]
BONE, IVORY, ROOT, GUM = [lin(c) for c in ('#b89d6e', '#e9dcb8', '#3a2114', '#a83a3c')]

def ring(z):
    """Shape of one ring, z 0..1 towards the head: a deep fold, then a swollen band whose back edge hangs over the fold behind it."""
    return 0.125 * (ss(z, 0.02, 0.16) * (1 - 0.35 * ss(z, 0.2, 0.86)) * (1 - ss(z, 0.86, 0.99)))
def skin(out, W=2048):
    U = W / (2 * math.pi); h_ = 512; sy = h_ / (TILE * PITCH); Y, X = np.mgrid[0:h_, 0:W]; th = X / W * 2 * np.pi; c = np.cos(th); up = ss(c, 0.05, 0.62); belly = ss(-c, 0.25, 0.95)
    n1 = fbm(h_, W, 1, 5); n2 = fbm(h_, W, 2, 20, 1.9); n3 = fbm(h_, W, 3, 60, 1.9); wob = fbm(h_, W, 4, 7) * 0.02
    v = (Y / h_ * TILE + wob) % 1.0; idx = (Y / h_ * TILE + wob).astype(int) % TILE
    # the hard plate on its back: a saddle with a ragged edge, pitted and streaked, chipped along its lip
    edge = c + 0.10 * n1 + 0.05 * n2; plate = ss(edge + 0.16 * np.sin(np.pi * np.clip(v, 0, 1)) - 0.10, -0.42, -0.24) * ss(v, 0.09, 0.17) * (1 - ss(v, 0.80 + 0.02 * n2, 0.90 + 0.02 * n2)); streak = fbm(h_, W, 5, 40, 1.9, (1.0, 0.2))
    d1, d2, ci = cells(h_, W, 2600, 6, 0.8); pits = 1 - ss(d1, 0.10, 0.34); warts = ss(0.42 - d1, 0, 0.36)
    H = ring(v); H = H + plate * (0.045 + 0.009 * streak + 0.004 * n3 - 0.010 * pits) + 0.006 * n2 + 0.0035 * n3
    fine = 0.5 + 0.5 * np.cos(2 * np.pi * (v * 6 + 0.10 * n1 + 0.05 * n2)); soft = 1 - plate; H = H - 0.013 * soft * fine ** 3 * ss(v, 0.12, 0.3)          # wrinkles round the soft skin
    fold = 0.5 + 0.5 * np.cos(th * 26 + 1.4 * n1); H = H - 0.008 * soft * fold ** 4 * (1 - ss(v, 0.05, 0.55))                                        # and along it where it is drawn together
    H = H + 0.011 * soft * warts * (0.4 + 0.6 * (1 - belly))
    ve = veins(h_, W, 7, 9, 0.055) * (0.35 + 0.65 * belly) * soft; H = H + 0.009 * nd.gaussian_filter(ve, 2, mode='wrap')
    # a breathing hole with a swollen rim on each side of every ring, and the lumps its bristles grow from
    hole = np.zeros_like(H); rim = hole.copy(); lump = hole.copy()
    for s in (1, -1):
        dt = np.angle(np.exp(1j * (th - s * 1.52))); q = np.hypot(dt / 0.085, (v - 0.52) * PITCH / 0.062); hole = np.maximum(hole, 1 - ss(q, 0.55, 0.95)); rim = np.maximum(rim, np.exp(-((q - 1.25) / 0.42) ** 2))
        for a in (1.14, 2.05): q = np.hypot(np.angle(np.exp(1j * (th - s * a))) / 0.13, (v - 0.5) * PITCH / 0.095); lump = np.maximum(lump, np.exp(-q ** 2 * 1.3))
    H = H + 0.022 * rim - 0.05 * hole + 0.034 * lump
    # colour
    C = mix(np.broadcast_to(CRIMSON, H.shape + (3,)), BLOOD, ss(n1 + 0.4 * n2, -0.4, 1.4)); C = mix(C, FLESH, belly * (0.55 + 0.12 * n1)); C = mix(C, PALE, belly * ss(v, 0.3, 0.6) * (1 - ss(v, 0.6, 0.85)) * 0.35)
    C = mix(C, lin('#7a3a28'), soft * warts * 0.35 * (1 - belly)); C = mix(C, PLUM, np.clip(ve * 0.75, 0, 0.75)); C = mix(C, BLOOD * 0.55, (1 - ss(v, 0.03, 0.17)) * 0.85 + ss(v, 0.88, 0.99) * 0.8)
    pc = mix(np.broadcast_to(NIGHT, H.shape + (3,)), lin('#4a1214'), ss(n1 * 0.6 + 0.5 * streak, -0.5, 1.6)); pc = mix(pc, lin('#5a2a1a'), ss(streak + 0.4 * n3, 0.9, 2.2) * 0.6); C = mix(C, pc, plate * 0.94)
    lipp = ss(v, 0.62, 0.80) * plate; C = mix(C, OCHRE, lipp * ss(n2 + 0.5 * n3 + 0.4 * streak, 0.0, 1.5) * 0.65); rimp = np.exp(-((edge + 0.30) / 0.05) ** 2) * ss(v, 0.12, 0.2) * (1 - ss(v, 0.78, 0.86)); C = mix(C, OCHRE * 0.8, rimp * 0.5)
    C = mix(C, NIGHT * 0.4, hole); C = mix(C, FLESH, rim * 0.5); C = mix(C, lin('#5d1512'), lump * 0.4)
    mud = ss(n1 * 0.5 + n2 * 0.7 + 0.5 * n3, 0.9, 2.0) * (0.4 + 0.6 * (1 - ss(v, 0.1, 0.4))) * 0.55; C = mix(C, EARTH, mud)
    R = 0.30 + 0.05 * n2 + 0.03 * n3 - 0.06 * belly + 0.05 * plate + 0.16 * lipp + 0.42 * mud - 0.10 * (1 - ss(v, 0.05, 0.2)); C = C * (1 + 0.06 * n3 + 0.05 * n2)[..., None]
    return bake(H, C, np.clip(R, 0.14, 0.9), U, sy, out, 'skin')

# where things lie on the head's picture: u0, v0, u1, v1 (0..1, v down)
BOX = dict(collar=(0.0, 0.0, 1.0, 0.25), outer=(0.0, 0.25, 0.5, 0.65), inner=(0.5, 0.25, 1.0, 0.65), throat=(0.0, 0.65, 1.0, 0.82), horn=(0.0, 0.82, 0.5, 1.0), tooth=(0.5, 0.82, 1.0, 1.0))
def head(out, W=2048):
    H = np.zeros((W, W)); C = np.zeros((W, W, 3)); R = np.full((W, W), 0.3); S = np.ones((W, W, 2))
    def area(k): u0, v0, u1, v1 = [int(round(q * W)) for q in BOX[k]]; h, w = v1 - v0, u1 - u0; Y, X = np.mgrid[0:h, 0:w]; return (slice(v0, v1), slice(u0, u1)), h, w, (X + 0.5) / w, (Y + 0.5) / h
    def put(sl, h, c, r): H[sl] = h; C[sl] = c; R[sl] = r
    # collar: the last ring swells into a hood; ridges run up to the jaws, horns grow from its back
    sl, h, w, u, v = area('collar'); th = u * 2 * np.pi; c = np.cos(th); n1, n2, n3 = fbm(h, w, 11, 6), fbm(h, w, 12, 26, 1.9), fbm(h, w, 13, 60, 1.9); st = fbm(h, w, 14, 40, 1.9, (1, 0.2)); d1, _, _ = cells(h, w, 1500, 15); wart = ss(0.42 - d1, 0, 0.36)
    plate = ss(c + 0.1 * n1 + 0.05 * n2, -0.55, -0.35) * ss(v, 0.08, 0.16) * (1 - ss(v, 0.74 + 0.05 * n1, 0.84 + 0.05 * n1)); ribs = 0.5 + 0.5 * np.cos(th * 28 + 1.2 * n1); soft = 1 - plate
    q = plate * (0.035 + 0.009 * st + 0.004 * n3) + 0.007 * n2 + 0.003 * n3 - 0.026 * soft * ribs ** 3 * ss(v, 0.45, 0.8) + 0.014 * wart * soft * (1 - ss(v, 0.6, 0.9)); ve = veins(h, w, 16, 9, 0.06) * soft; q = q + 0.008 * ve
    col = mix(np.broadcast_to(CRIMSON, q.shape + (3,)), BLOOD, ss(n1 + 0.4 * n2, -0.4, 1.4)); col = mix(col, FLESH, ss(-c, 0.2, 0.95) * 0.5); col = mix(col, lin('#7d241d'), ss(v, 0.6, 0.98) * 0.65); col = mix(col, PLUM, ve * 0.6); col = mix(col, BLOOD * 0.6, ribs ** 3 * ss(v, 0.45, 0.8) * 0.6 * soft)
    pc = mix(np.broadcast_to(NIGHT, q.shape + (3,)), lin('#451113'), ss(n1 * 0.6 + 0.5 * st, -0.7, 1.3)); pc = mix(pc, OCHRE, ss(v, 0.5, 0.78) * ss(n2 + st, 0, 1.8) * 0.55); col = mix(col, pc, plate * 0.94); put(sl, q, col * (1 + 0.06 * n3)[..., None], np.clip(0.28 + 0.05 * n2 + 0.05 * plate, 0.14, 0.8))
    # a jaw from outside: the same hide, a dark ridge down its middle, raw at the edges
    sl, h, w, u, v = area('outer'); x = u * 2 - 1; n1, n2, n3 = fbm(h, w, 21, 5), fbm(h, w, 22, 22, 1.9), fbm(h, w, 23, 50, 1.9); st = fbm(h, w, 24, 30, 1.9, (0.25, 1)); d1, _, _ = cells(h, w, 700, 25); wart = ss(0.42 - d1, 0, 0.36)
    ridge = ss(1 - np.abs(x) - 0.16 * n1 * 0.5, 0.22, 0.40) * ss(v, 0.05, 0.16); wr = 0.5 + 0.5 * np.cos(2 * np.pi * (v * 11 + 0.35 * x * x + 0.12 * n1)); lipz = ss(np.abs(x), 0.72, 0.95); soft = 1 - ridge
    q = ridge * (0.05 + 0.010 * st + 0.012 * np.cos(2 * np.pi * v * 5.5)) + 0.006 * n2 + 0.003 * n3 - 0.017 * soft * wr ** 3 + 0.012 * wart * soft + 0.02 * lipz; col = mix(np.broadcast_to(CRIMSON, q.shape + (3,)), BLOOD, ss(n1 + 0.4 * n2, -0.3, 1.5)); col = mix(col, lin('#7d241d'), lipz * 0.8); pc = mix(np.broadcast_to(NIGHT, q.shape + (3,)), lin('#4c1315'), ss(st + n1 * 0.4, -0.6, 1.6)); pc = mix(pc, OCHRE, ss(st + n3 * 0.5, 0.9, 2.2) * 0.5); col = mix(col, pc, ridge * 0.9); col = mix(col, BLOOD * 0.6, wr ** 3 * soft * 0.4)
    put(sl, q, col * (1 + 0.06 * n3)[..., None], np.clip(0.27 + 0.05 * n2 + 0.06 * ridge, 0.13, 0.8))
    # and from inside: wet gum in rows, swollen round the teeth, darker towards the throat
    sl, h, w, u, v = area('inner'); x = u * 2 - 1; n1, n2, n3 = fbm(h, w, 31, 5), fbm(h, w, 32, 22, 1.9), fbm(h, w, 33, 50, 1.9); rows = 0.5 + 0.5 * np.cos(2 * np.pi * (v * 8 - 0.5 * x * x + 0.05 * n1)); mid = np.exp(-(x / 0.07) ** 2); ve = veins(h, w, 34, 8, 0.05)
    q = 0.030 * rows ** 0.7 - 0.045 * mid + 0.006 * n2 + 0.002 * n3 + 0.007 * ve; col = mix(np.broadcast_to(GUM, q.shape + (3,)), lin('#d4776c'), rows * 0.6); col = mix(col, lin('#64141c'), mid * 0.8); col = mix(col, lin('#4a0a14'), (1 - ss(v, 0.0, 0.45)) * 0.8); col = mix(col, PLUM, ve * 0.45); put(sl, q, col * (1 + 0.05 * n2)[..., None], np.clip(0.16 + 0.03 * n2, 0.08, 0.4))
    # throat: rings of muscle going down into the dark
    sl, h, w, u, v = area('throat'); th = u * 2 * np.pi; n1, n2 = fbm(h, w, 41, 6), fbm(h, w, 42, 26, 1.9); rg = 0.5 + 0.5 * np.cos(2 * np.pi * (v * 6 + 0.06 * n1)); fo = 0.5 + 0.5 * np.cos(th * 18 + n1); q = 0.035 * rg - 0.02 * fo ** 3 + 0.006 * n2; col = mix(np.broadcast_to(lin('#7e1c24'), q.shape + (3,)), lin('#b04a48'), rg * 0.5); col = mix(col, lin('#070103'), ss(v, 0.12, 0.72)); put(sl, q, col, np.clip(0.18 + 0.03 * n2, 0.1, 0.4))
    # horn and tooth: v 0 = root, 1 = point
    for k, a, b, root, seed in (('horn', lin('#6b4a30'), lin('#d9c598'), lin('#1d100c'), 51), ('tooth', lin('#c9b483'), IVORY, lin('#6e3423'), 61)):
        sl, h, w, u, v = area(k); n1, n2 = fbm(h, w, seed, 5), fbm(h, w, seed + 1, 30, 1.8, (1, 0.12)); rg = 0.5 + 0.5 * np.cos(2 * np.pi * (v ** 0.8 * (15 if k == 'horn' else 6) + 0.10 * n1)); q = (0.020 if k == 'horn' else 0.004) * rg * (1 - ss(v, 0.35, 0.85)) + (0.010 if k == 'horn' else 0.004) * n2
        col = mix(np.broadcast_to(a, q.shape + (3,)), b, ss(v + 0.05 * n1, 0.25, 0.85)); col = mix(col, root, (1 - ss(v + 0.04 * n2, 0.03, 0.42)) * 0.9); col = mix(col, root, ss(n2, 0.6, 2.2) * 0.45); put(sl, q, col, np.clip((0.42 if k == 'horn' else 0.26) + 0.05 * n2, 0.15, 0.7))
    return bake(H, C, R, W / 6.2, W / 6.2, out, 'head', False)

# ------------------------------------------------------------------ meshes
class Mesh:
    def __init__(s): s.p, s.n, s.u, s.j, s.w, s.f = [], [], [], [], [], []
    def add(s, P, UV, J, W, F, N=None):
        o = sum(len(q) for q in s.p); P = np.asarray(P, float); F = np.asarray(F, int)
        if N is None:
            N = np.zeros_like(P); t = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
            for k in range(3): np.add.at(N, F[:, k], t)
            N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
        s.p.append(P); s.n.append(N); s.u.append(np.asarray(UV, float)); s.j.append(np.asarray(J, int)); s.w.append(np.asarray(W, float)); s.f.append(F + o)
    def out(s): return dict(p=np.concatenate(s.p), n=np.concatenate(s.n), u=np.concatenate(s.u), j=np.concatenate(s.j), w=np.concatenate(s.w), f=np.concatenate(s.f))
def grid(a, b, flip=False):
    """Faces of an a x b lattice of points (rows first)."""
    F = []
    for i in range(a - 1):
        for k in range(b - 1): p, q, r, t = i * b + k, i * b + k + 1, (i + 1) * b + k + 1, (i + 1) * b + k; F += [(p, r, q), (p, t, r)] if flip else [(p, q, r), (p, r, t)]
    return F
def smooth_seam(N, a, b): N = N.reshape(a, b, 3); m = N[:, 0] + N[:, -1]; m /= np.linalg.norm(m, axis=1, keepdims=True); N[:, 0] = N[:, -1] = m; return N.reshape(-1, 3)
def box(k, u, v, pad=0.004): u0, v0, u1, v1 = BOX[k]; return np.stack([u0 + pad + (u1 - u0 - 2 * pad) * np.asarray(u), v0 + pad + (v1 - v0 - 2 * pad) * np.asarray(v)], -1)
def along(z):
    """Weights of the two bones next to height z."""
    t = np.clip(np.asarray(z) / PITCH, 0, RINGS); i = np.minimum(t.astype(int), RINGS - 1); f = t - i; return np.stack([i, i + 1, i * 0, i * 0], -1), np.stack([1 - f, f, f * 0, f * 0], -1)
def tube(lo):
    m = Mesh(); n = 14 if lo else 28; cuts = (0.0, 0.18, 0.72) if lo else (0.0, 0.09, 0.2, 0.55, 0.86); z = np.array([(i + c) * PITCH for i in range(RINGS) for c in cuts] + [BODY]); a = len(z); th = np.linspace(0, 2 * np.pi, n + 1); r = 1 - 0.03 + ring((z / PITCH) % 1.0 * (z < BODY - 1e-6)) * 1.0
    P = np.stack([np.outer(r, np.cos(th)), np.outer(r, np.sin(th)), np.outer(z, np.ones(n + 1))], -1).reshape(-1, 3); F = grid(a, n + 1); N = nrm(P, F); N = smooth_seam(N, a, n + 1); J, W = along(P[:, 2]); m.add(P, np.stack([np.tile(th / (2 * np.pi), a), np.repeat(z / (PITCH * TILE), n + 1)], -1), J, W, F, N); return m.out()
def nrm(P, F):
    P = np.asarray(P, float); F = np.asarray(F); N = np.zeros_like(P); t = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    for k in range(3): np.add.at(N, F[:, k], t)
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)
def spike(m, a, d, bend, ln, r, kind, J, W, n=5, k=3, flat=1.0, sink=0.12):
    """A horn, tooth or bristle: from point a along d, curling towards bend, ln long, r thick at the root."""
    a, d, bend = [np.asarray(q, float) for q in (a, d, bend)]; d /= np.linalg.norm(d); s_ = np.cross(d, bend); s_ = s_ / np.linalg.norm(s_) if np.linalg.norm(s_) > 1e-6 else np.cross(d, [0.3, 0.5, 0.8]); s_ /= np.linalg.norm(s_); p = a - d * ln * sink; P, UV = [], []; q = d.copy(); b_ = np.linalg.norm(bend)
    e = np.cross(s_, d); e /= np.linalg.norm(e)
    for i in range(k + 1):
        t = i / k; R = r * (1 - t) ** 0.75 if t < 1 else 0.0; e = np.cross(s_, q); e /= np.linalg.norm(e)
        for j in range(n + 1): c = j / n * 2 * math.pi; P.append(p + (s_ * math.cos(c) * flat + e * math.sin(c)) * R); UV.append((j / n, t))
        ang = b_ / k; q2 = q * math.cos(ang) + np.cross(s_, q) * math.sin(ang) * 1.0; q = q2 / np.linalg.norm(q2); p = p + q * ln * (1 + sink) / k
    F = grid(k + 1, n + 1); F = [f for f in F if len({tuple(np.round(P[i], 6)) for i in f}) == 3]; N = smooth_seam(nrm(P, F), k + 1, n + 1); N[-(n + 1):] = q; c = len(P); m.add(P, box(kind, [q[0] for q in UV], [q[1] for q in UV]), np.tile(J, (c, 1)), np.tile(W, (c, 1)), F, N)
def spines(lo):
    """Spikes along the whole body, on the bends without a head too: a tall blade on every other ring of the back, long ones down both flanks, short ones between and on the belly, so no side of him is bare."""
    m = Mesh(); r = np.random.default_rng(5)
    for i in range(1, RINGS):
        for a, ln, w in (((0, 1.25, 0.23), (0.62, 0.95, 0.17), (-0.62, 0.95, 0.17), (1.28, 0.85, 0.15), (-1.28, 0.85, 0.15), (2.02, 0.7, 0.13), (-2.02, 0.7, 0.13)) if i % 2 else ((0.31, 0.55, 0.13), (-0.31, 0.55, 0.13), (0.95, 0.5, 0.12), (-0.95, 0.5, 0.12), (2.68, 0.45, 0.11), (-2.68, 0.45, 0.11))):
            if lo and not i % 2 and abs(a) > 1: continue
            t = a + r.normal(0, 0.03); z = (i + 0.55) * PITCH; c = np.array([math.cos(t), math.sin(t), 0]); J, W = along(np.array([z])); spike(m, c * 1.06 + [0, 0, z], c + [0, 0, -0.30 + r.normal(0, 0.07)], np.array([0, 0, -1]) * 0.55, ln * r.uniform(0.85, 1.15), w, 'horn', J[0], W[0], 3 if lo else 5, 1 if lo else 2, 0.62)
    return m.out()
OUTER = [(0.0, 1.04), (0.14, 1.03), (0.34, 0.94), (0.54, 0.76), (0.72, 0.54), (0.88, 0.31), (1.0, 0.13)]  # (share of PETAL, radius) of a closed jaw
def prof(L, t): return np.interp(t, [q[0] for q in L], [q[1] for q in L])
def petal(m, k, lo):
    n, a = (5, 6) if lo else (11, 13); b0 = RINGS + 1 + k * 2; mid = JAWS[k]; t = np.linspace(0, 1, a) ** 1.0; x = np.linspace(-1, 1, n); half = math.radians(45) * np.where(t < 0.02, 1.0, 0.975 - 0.10 * t ** 2)
    z = BODY + SPLIT + PETAL * np.sin(t * 1.25) / math.sin(1.25); R = prof(OUTER, t); thick = 0.17 - 0.11 * t
    def surf(rr, dz, rise): th = mid + np.outer(half, x); return np.stack([rr[:, None] * np.cos(th) * (1 + rise * (1 - x[None] ** 2)), rr[:, None] * np.sin(th) * (1 + rise * (1 - x[None] ** 2)), (z + dz)[:, None] * np.ones((1, n))], -1)
    O = surf(R, 0 * t, 0.02); keel = np.exp(-(x / 0.2) ** 2)[None] * (ss(t, 0.02, 0.2) * (1 - 0.6 * ss(t, 0.7, 1.0)) * (0.095 + 0.035 * np.cos(t * 2 * np.pi * 4)))[:, None]; dirs = np.array([math.cos(mid), math.sin(mid), 0.25]); O = O + keel[..., None] * dirs; I = surf(np.maximum(R - thick, 0.03), -0.05 * t, 0.02); lens = (0.62 * (np.abs(x) ** 3))[None, :, None]; I = I + (O - I) * lens; w1 = ss(t, 0.0, 0.22); w2 = ss(t, 0.42, 0.75)
    J = np.tile([RINGS, b0, b0 + 1, 0], (a, 1)); W = np.stack([1 - w1, w1 * (1 - w2), w1 * w2, 0 * t], -1); JJ, WW = np.repeat(J, n, 0), np.repeat(W, n, 0); tt = np.repeat(t, n); xx = np.tile((x + 1) / 2, a)
    m.add(O.reshape(-1, 3), box('outer', xx, tt), JJ, WW, grid(a, n)); m.add(I.reshape(-1, 3), box('inner', xx, tt), JJ, WW, grid(a, n, True))
    for s, i in ((1, n - 1), (-1, 0)): # the thick edges, and the lip over the tip
        P = np.stack([O[:, i], I[:, i]], 1).reshape(-1, 3); m.add(P, box('inner', np.tile([0.97 if s > 0 else 0.03, 0.9 if s > 0 else 0.1], a), np.repeat(t, 2)), np.repeat(J, 2, 0), np.repeat(W, 2, 0), grid(a, 2, s < 0))
    P = np.stack([O[-1], I[-1]], 0).reshape(-1, 3); m.add(P, box('inner', np.tile((x + 1) / 2, 2), np.full(2 * n, 0.98)), np.tile(J[-1], (2 * n, 1)), np.tile(W[-1], (2 * n, 1)), grid(2, n))
    def at(tq, xq, d=0.0): i = tq * (a - 1); i0 = min(int(i), a - 2); f = i - i0; g = (xq + 1) / 2 * (n - 1); g0 = min(int(g), n - 2); h = g - g0; S = I if d == 0 else O; return (S[i0, g0] * (1 - h) + S[i0, g0 + 1] * h) * (1 - f) + (S[i0 + 1, g0] * (1 - h) + S[i0 + 1, g0 + 1] * h) * f
    def wt(tq): a1, a2 = float(ss(tq, 0.0, 0.22)), float(ss(tq, 0.42, 0.75)); return [RINGS, b0, b0 + 1, 0], [1 - a1, a1 * (1 - a2), a1 * a2, 0]
    cen = np.array([math.cos(mid), math.sin(mid), 0]); rg = np.random.default_rng(70 + k); up = np.array([0, 0, 1.0])
    for tq, ln in ([(0.3, 0.26), (0.62, 0.3)] if lo else [(0.16, 0.2), (0.30, 0.27), (0.44, 0.32), (0.58, 0.32), (0.72, 0.27), (0.85, 0.2)]): # teeth along both edges
        for s in (1, -1): p = at(tq, s * 0.9); c = p * [1, 1, 0]; c /= np.linalg.norm(c) + 1e-9; J_, W_ = wt(tq); spike(m, p, -c * 0.85 + up * 0.75, -c * 0.55, ln * rg.uniform(0.85, 1.15), 0.062, 'tooth', J_, W_, 4, 2 if lo else 3)
    if not lo:
        for tq, ln in ((0.22, 0.3), (0.38, 0.32), (0.54, 0.28)): # and two rows on the gum
            for s in (0.42, -0.42): p = at(tq, s); c = p * [1, 1, 0]; c /= np.linalg.norm(c) + 1e-9; J_, W_ = wt(tq); spike(m, p, -c * 1.0 + up * 0.15, -c * 0.2 - up * 0.5, ln * rg.uniform(0.85, 1.15), 0.07, 'tooth', J_, W_, 4, 2)
    for tq, ln in ((0.10, 0.8), (0.30, 0.68), (0.50, 0.52), (0.68, 0.36)): J_, W_ = wt(tq); spike(m, at(tq, 0, 1), cen + up * -0.35, -up * 0.5, ln, 0.12, 'horn', J_, W_, 4 if lo else 6, 2 if lo else 3)
    J_, W_ = wt(1.0); p = (at(0.93, 0, 1) + at(0.93, 0)) / 2; spike(m, p, up * 1.0 + cen * 0.55, -cen * 1.5, 0.98, 0.15, 'tooth', J_, W_, 5 if lo else 8, 4 if lo else 7, 0.8, 0.1) # the great hooked fang
def skull(lo):
    m = Mesh(); n = 16 if lo else 32; prf = [(0.0, 0.97), (0.05, 1.04), (0.2, 1.08), (0.34, 1.07), (0.48, 1.06), (SPLIT, 1.04)] if not lo else [(0.0, 0.97), (0.2, 1.08), (0.4, 1.06), (SPLIT, 1.04)]
    th = np.linspace(0, 2 * np.pi, n + 1); r = np.array([q[1] for q in prf]); z = np.array([q[0] for q in prf]); a = len(z); P = np.stack([np.outer(r, np.cos(th)), np.outer(r, np.sin(th)), BODY + np.outer(z, np.ones(n + 1))], -1).reshape(-1, 3); J = np.tile([RINGS, 0, 0, 0], (len(P), 1)); W = np.tile([1.0, 0, 0, 0], (len(P), 1)); F = grid(a, n + 1); m.add(P, box('collar', np.tile(th / 2 / np.pi, a), np.repeat(z / SPLIT, n + 1)), J, W, F, smooth_seam(nrm(P, F), a, n + 1))
    prf = [(SPLIT, 1.04), (SPLIT + 0.02, 0.92), (0.42, 0.82), (0.15, 0.7), (-0.15, 0.6), (-0.7, 0.44), (-1.1, 0.05)]; prf = prf if not lo else [prf[i] for i in (0, 1, 3, 5, 6)]; r = np.array([q[1] for q in prf]); z = np.array([q[0] for q in prf]); a = len(z); P = np.stack([np.outer(r, np.cos(th)), np.outer(r, np.sin(th)), BODY + np.outer(z, np.ones(n + 1))], -1).reshape(-1, 3); J = np.tile([RINGS, 0, 0, 0], (len(P), 1)); W = np.tile([1.0, 0, 0, 0], (len(P), 1)); F = grid(a, n + 1); m.add(P, box('throat', np.tile(th / 2 / np.pi, a), np.repeat(np.linspace(0, 1, a), n + 1)), J, W, F, smooth_seam(nrm(P, F), a, n + 1))
    for z, r, c, ln, w in ([(0.46, 0.83, 12, 0.36, 0.08), (0.08, 0.67, 9, 0.3, 0.07)] if lo else [(0.48, 0.84, 18, 0.36, 0.07), (0.18, 0.71, 15, 0.33, 0.065), (-0.12, 0.61, 12, 0.28, 0.06)]):
        for i in range(c): q = (i + 0.5 * (z < 0.5)) / c * 2 * math.pi; o = np.array([math.cos(q), math.sin(q), 0]); spike(m, o * r + [0, 0, BODY + z], -o + [0, 0, 0.55], np.array([0, 0, -1]) * 0.7, ln, w, 'tooth', [RINGS, 0, 0, 0], [1, 0, 0, 0], 4, 1 if lo else 2)
    for i in range(4): petal(m, i, lo)
    for i in range(-4, 5): # a ruff of long spikes right round the back of the jaws
        q = i * 0.62; o = np.array([math.cos(q), math.sin(q), 0]); spike(m, o * 1.02 + [0, 0, BODY + 0.3], o + [0, 0, -0.35], np.array([0, 0, 1.0]) * 0.55, 1.35 - 0.12 * abs(i), 0.15, 'horn', [RINGS, 0, 0, 0], [1, 0, 0, 0], 4 if lo else 6, 2 if lo else 4, 0.7)
    return m.out()
def crown(lo):
    """The king's: nine horns out of the hood, the tallest on top, all swept back, and a row of short ones before them."""
    m = Mesh(); B = ([RINGS, 0, 0, 0], [1, 0, 0, 0]); up = np.array([0, 0, 1.0])
    for i in range(-4, 5):
        q = i * 0.40; o = np.array([math.cos(q), math.sin(q), 0]); ln = (2.3, 1.95, 1.6, 1.2, 0.85)[abs(i)]; spike(m, o * 1.2 + [0, 0, BODY + 0.36], o * 1.0 - up * 0.45, (o * 0.25 - up) * 0.0 + up * 0.95, ln, 0.19 - 0.018 * abs(i), 'horn', *B, 5 if lo else 9, 4 if lo else 9, 1.0, 0.1)
    if not lo:
        for i in range(-4, 4): q = (i + 0.5) * 0.40; o = np.array([math.cos(q), math.sin(q), 0]); spike(m, o * 1.24 + [0, 0, BODY + 0.6], o - up * 0.25, up * 0.7, 0.55 - 0.05 * abs(i + 0.5), 0.09, 'horn', *B, 6, 4, 1.0, 0.1)
    return m.out()
def build(): return {f'{k}{"_lo" if lo else ""}': f(lo) for k, f in (('skin', tube), ('head', skull), ('spines', spines), ('crown', crown)) for lo in (False, True)}
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); M = build(); np.savez(f'{out}/worm.npz', **{f'{k}.{q}': v for k, d in M.items() for q, v in d.items()})
    import json; json.dump({k: {q: np.round(v, 5).ravel().tolist() for q, v in d.items()} for k, d in M.items()}, open(f'{out}/worm.json', 'w'))
    for k, d in M.items(): print(k, len(d['p']), 'points', len(d['f']), 'triangles')
    print('skin relief', skin(out)); print('head relief', head(out))
