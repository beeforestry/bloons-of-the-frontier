"""t292: makes the fire and smoke of first person: a small 3D gas solver (advection, burning, buoyancy, curls, no divergence but where it burns), then each
moment drawn from the front with the light that reaches it from the right, left, above and the eye's side, how much it hides, and how hot it looks.
The game lights these itself (src/fps/vfxMat.ts). All made here, nothing downloaded.
  gcc -O3 -march=native -fopenmp -ffast-math -shared -fPIC tools/fxbake/fluid.c -o /tmp/fluid.so
  python tools/fxbake/bake.py sim <ball|puff|dirt|flame|wisp> --lib /tmp/fluid.so --out DIR [--n 128]     (numpy, scipy)
  python tools/fxbake/bake.py pack --out DIR --to public/assets/fx                                        (+ pillow)"""
import argparse, ctypes, os, sys, time
import numpy as np, scipy.fft as sf
from scipy.ndimage import distance_transform_edt, gaussian_filter, zoom
F = np.float32; PF = ctypes.POINTER(ctypes.c_float)
def ptr(a): return a.ctypes.data_as(PF)

class Gas:
    """arrays are [y][z][x], y up, z towards the eye"""
    def __init__(s, lib, nx, ny, nz, seed=1):
        s.L = ctypes.CDLL(lib); s.nx, s.ny, s.nz = nx, ny, nz; s.sh = (ny, nz, nx); s.r = np.random.default_rng(seed)
        z = lambda: np.zeros(s.sh, F); s.u, s.v, s.w, s.T, s.D, s.F = z(), z(), z(), z(), z(), z(); s.tmp = [z() for _ in range(5)]
        e = [2 * np.cos(np.pi * np.arange(n) / n) - 2 for n in s.sh]; s.eig = (e[0][:, None, None] + e[1][None, :, None] + e[2][None, None, :]).astype(F); s.eig[0, 0, 0] = 1
        s.Y, s.Z, s.X = np.meshgrid(*[np.arange(n, dtype=F) for n in s.sh], indexing='ij')
    def noise(s, size, seed=None, oct=3):
        """smooth noise, about -1..1, lumps `size` cells across"""
        r = np.random.default_rng(seed) if seed is not None else s.r; o = np.zeros(s.sh, F); a = 1.
        for k in range(oct):
            n = r.standard_normal(s.sh).astype(F); n = gaussian_filter(n, max(0.6, size / 2.5), mode='wrap'); o += a * n / (n.std() + 1e-9); a *= 0.5; size /= 2
        return o / 2.2
    def adv(s, f, dt):
        assert f.dtype == F and s.u.dtype == F; out = s.tmp[0]; s.L.advect(ptr(f), ptr(out), ptr(s.tmp[1]), ptr(s.u), ptr(s.v), ptr(s.w), s.nx, s.ny, s.nz, ctypes.c_float(dt)); return out.copy()
    def project(s, want=None):
        d = s.tmp[2]; s.L.diverge(ptr(s.u), ptr(s.v), ptr(s.w), ptr(d), s.nx, s.ny, s.nz); q = d if want is None else d - want; q = q - q.mean()
        p = sf.idctn(sf.dctn(q, workers=4) / s.eig, workers=4).astype(F); p = np.ascontiguousarray(p); s.L.subgrad(ptr(s.u), ptr(s.v), ptr(s.w), ptr(p), s.nx, s.ny, s.nz)
    def heads(s, H, r0, D=0., F_=0., T=0., push=0.8):
        """clods in flight (rows: x y z vx vy vz strength): each leaves a trail in the gas"""
        for x, y, z, vx, vy, vz, q in H:
            r = r0 * (0.6 + 0.6 * q); R = int(r * 2.2) + 1; i, j, k = int(x), int(y), int(z); a = (slice(max(0, j - R), j + R + 1), slice(max(0, k - R), k + R + 1), slice(max(0, i - R), i + R + 1))
            if j < 0 or j >= s.ny or not (0 <= i < s.nx and 0 <= k < s.nz): continue
            g = np.exp(-((s.X[a] - x) ** 2 + (s.Y[a] - y) ** 2 + (s.Z[a] - z) ** 2) / (2 * (r * 0.62) ** 2)) * min(1, q * 1.3)
            for f, v in ((s.D, D), (s.F, F_), (s.T, T)):
                if v: f[a] = np.maximum(f[a], g * v)
            for f, v in ((s.u, vx), (s.v, vy), (s.w, vz)): f[a] += g * push * (v - f[a])
    def stir(s, size, amp, by):
        """eddies `size` cells across that change as they go, where `by` is"""
        if not hasattr(s, 'ed') or s.edn % 14 == 0:
            s.edn = 0; s.ea = getattr(s, 'eb', None) or [s.noise(size, oct=2) for _ in range(3)]; s.eb = [s.noise(size, oct=2) for _ in range(3)]; s.ed = 1
        t = s.edn / 14; s.edn += 1
        for c, a, b in zip((s.u, s.v, s.w), s.ea, s.eb): c += amp * (a * (1 - t) + b * t) * by
    def step(s, dt=1., lift=0., weight=0., curl=0., burn=0., swell=0., cool=0., soot=0., fade=0., drag=0., smooth=0.5):
        b = None
        if burn: b = np.minimum(s.F, burn * s.F * (s.T > 0.15) * dt); s.F -= b; s.T += b * 2.2; s.D += b * soot; np.clip(s.T, 0, 1.6, out=s.T)
        s.v += dt * (lift * s.T - weight * s.D)
        for f in (s.u, s.v, s.w): f[...] = gaussian_filter(f, smooth, mode='nearest', truncate=3)  # (no grain at the size of the grid)
        if curl: s.L.confine(ptr(s.u), ptr(s.v), ptr(s.w), *[ptr(t) for t in s.tmp[:4]], s.nx, s.ny, s.nz, ctypes.c_float(curl * dt))
        s.project(None if b is None else b * swell)
        u, v, w = (s.adv(f, dt) for f in (s.u, s.v, s.w)); T, D, Fu = s.adv(s.T, dt), s.adv(s.D, dt), (s.adv(s.F, dt) if burn else s.F)
        s.u, s.v, s.w, s.T, s.D, s.F = u, v, w, T, D, Fu; k = 1 - drag * dt; s.u *= k; s.v *= k; s.w *= k
        if cool: s.T -= dt * cool * (0.25 * s.T + s.T ** 3); np.clip(s.T, 0, None, out=s.T)
        if fade: s.D *= 1 - fade * dt
    def look(s, px, thick, hot=0., box=None):
        """one picture: light from the right, left, above, front (each times what it hides), what it hides, heat. box: x0, y0, size in cells"""
        D, T = s.D * thick, s.T; x0, y0, sz = box or (0, 0, s.nx)
        D = D[y0:y0 + sz, :, x0:x0 + sz]; T = T[y0:y0 + sz, :, x0:x0 + sz]
        def thru(a, ax, rev):  # light left after the way in from that side: a hard and a soft term (light that has bounced about inside)
            q = np.flip(a, ax) if rev else a; c = np.cumsum(q, ax) - 0.5 * q; c = np.flip(c, ax) if rev else c; return 0.62 * np.exp(-0.55 * c) + 0.38 * np.exp(-0.13 * c)
        hide = D + 0.25 * thick * np.clip(T - 0.25, 0, 1) * (hot > 0); a = 1 - np.exp(-hide); c = np.cumsum(hide[:, ::-1], 1)[:, ::-1]; see = np.exp(-(c - hide))  # the eye is at +z
        w = see * a; out = [(w * thru(D, 2, True)).sum(1), (w * thru(D, 2, False)).sum(1), (w * thru(D, 0, True)).sum(1), (w * thru(D, 1, True)).sum(1), w.sum(1)]
        out.append((see * (1 - np.exp(-hot * np.clip(T - 0.12, 0, 2) ** 1.5))).max(1) * 0.35 + (see * (1 - np.exp(-hot * 0.35 * np.clip(T - 0.12, 0, 2) ** 2))).sum(1) * 0.65 if hot else np.zeros_like(out[0]))
        im = np.stack(out, -1)[::-1]; k = px / sz  # row 0 on top
        return np.clip(zoom(im, (k, k, 1), order=1) if abs(k - 1) > 1e-3 else im, 0, 1).astype(F)

def ball_of(g, at, R, lumps, size, seed):
    d = np.sqrt((g.X - at[0]) ** 2 + (g.Y - at[1]) ** 2 + (g.Z - at[2]) ** 2); return np.clip((R * (1 + lumps * g.noise(size, seed)) - d) / 2.5, 0, 1).astype(F)
def edge(ims):  # nothing may touch the rim of its square
    n = ims.shape[1]; q = (np.arange(n) + 0.5) / n * 2 - 1; m = np.clip((1 - np.abs(q)) / 0.14, 0, 1); m = m * m * (3 - 2 * m); return ims * (m[:, None] * m[None, :])[None, :, :, None]

def crop(n, k, up): z = int(n * k); return (n - z) // 2, int((n - z) * up), z  # the square that is drawn
def fly(H, grav, drag):  # one step of the clods
    H[:, :3] += H[:, 3:6]; H[:, 4] -= grav; H[:, 3:6] *= 1 - drag; return H
def crown(r, n, at, v0, v1, e0, e1):  # evenly round, so it looks whole from every side
    H = []
    for i in range(n): q = (i + 0.7 * r.random()) / n * 6.283; e = e0 + (e1 - e0) * r.random(); v = v0 + (v1 - v0) * r.random(); H.append([*at, v * np.cos(q) * np.cos(e), v * np.sin(e), v * np.sin(q) * np.cos(e), 0.5 + 0.5 * r.random()])
    return np.array(H)
def ball(a, log):
    """a fireball: several charges go off together, roll up into each other, burn out from the outside in and leave a black, curling cloud"""
    n = a.n; g = Gas(a.lib, n, n, n, 3); m = n / 2; k = n / 128; r = np.random.default_rng(11); f = np.zeros(g.sh, F); y0 = m * 0.86
    for i in range(12):
        d = r.standard_normal(3); d /= np.linalg.norm(d); q = (0 if i == 0 else 8 + 4 * r.random()) * k; f = np.maximum(f, ball_of(g, (m + d[0] * q, y0 + d[1] * q * 0.8, m + d[2] * q), (8 if i == 0 else 4 + 2.5 * r.random()) * k, 0.3, 7 * k, 20 + i))
    g.F = f * (1 + 0.5 * np.clip(g.noise(8 * k, 77), -1, 1)); g.T = f * 1.0; g.D = f * 0.1
    for c, sd in ((g.u, 1), (g.v, 2), (g.w, 3)): c += 1.1 * k * g.noise(12 * k, sd) * gaussian_filter(f, 5 * k)
    H = crown(r, 9, (m, y0, m), 2.0 * k, 3.1 * k, -0.2, 1.3); out = []
    for i in range(a.frames):
        for _ in range(3 if i < 5 else 2):
            if i < 6: g.heads(H, 5.2 * k * (1 - i / 12), D=0.35, F_=0.75 * (1 - i / 8), T=1.1 * (1 - i / 10), push=0.4); fly(H, 0.02 * k, 0.08)
            g.stir(9 * k, 0.16 * k * np.exp(-i / 22), np.minimum(1, g.T * 1.5 + g.D * 0.5))
            g.step(1., lift=0.036 * k, weight=0.002 * k, curl=0.15, burn=0.085, swell=3.3, cool=0.008 + 0.03 * min(1, i / 22), soot=1.35, fade=0.001 + 0.045 * max(0, (i - 34) / 30), drag=0.028)
        out.append(g.look(a.px, 0.34 / k, 0.6 / k, crop(n, 0.96, 0.5))); log(i, g)
    return np.stack(out)
def puff(a, log):
    """a puff of smoke or dust that unrolls and thins out"""
    n = a.n; g = Gas(a.lib, n, n, n, 5); m = n / 2; k = n / 128; r = np.random.default_rng(4); f = np.zeros(g.sh, F)
    for i in range(13): d = r.standard_normal(3); d /= np.linalg.norm(d); q = 0 if i == 0 else 12 * k; f = np.maximum(f, ball_of(g, m + d * q, (12 if i == 0 else 6 + 4 * r.random()) * k, 0.3, 8 * k, 40 + i))
    g.D = f * np.clip(0.75 + 0.45 * g.noise(9 * k, 90), 0.15, 1.6); g.F = f * 1.0; g.T = f * 0.2; b = gaussian_filter(f, 4 * k)
    for c, sd, ax in ((g.u, 1, g.X), (g.v, 2, g.Y), (g.w, 3, g.Z)): c += k * b * (1.3 * g.noise(13 * k, sd) + 1.0 * (ax - m) / (20 * k))
    out = []
    for i in range(a.frames):
        for _ in range(2): g.T[:] = np.maximum(g.T, 0.2 * (g.F > 0.01)); g.stir(10 * k, 0.15 * k * np.exp(-i / 40), np.minimum(1, g.D * 2)); g.step(1., curl=0.14, burn=0.045, swell=1.9, lift=0.002 * k, drag=0.035, fade=0.008 + 0.035 * max(0, (i - 16) / 48))
        out.append(g.look(a.px, 0.105 / k, 0, crop(n, 0.88, 0.5))); log(i, g)
    return np.stack(out)
def dirt(a, log):
    """earth thrown up by a blast on the ground: clods on their arcs, each with its trail, and a skirt of dust rolling outward"""
    n = a.n; g = Gas(a.lib, n, n, n, 9); m = n / 2; k = n / 128; r = np.random.default_rng(8); f = ball_of(g, (m, 4 * k, m), 10 * k, 0.3, 7 * k, 61); g.D = f * 1.2; g.F = f * 0.9; g.T = f * 0.9
    H = np.concatenate([crown(r, 15, (m, 4 * k, m), 4.2 * k, 6.6 * k, 0.75, 1.5), crown(r, 12, (m, 3 * k, m), 2.6 * k, 4.2 * k, 0.1, 0.55)]); out = []
    for i in range(a.frames):
        for _ in range(3 if i < 4 else 2):
            if i < 15: g.heads(H, 3.0 * k * (1 - i / 22), D=1.25 * (1 - i / 17), push=0.75); fly(H, 0.13 * k, 0.035)
            g.step(1., lift=0.01 * k, weight=0.012 * k, curl=0.13, burn=0.12, swell=2.3, cool=0.05, soot=0.5, drag=0.03, fade=0.006 + 0.035 * max(0, (i - 20) / 44))
        out.append(g.look(a.px, 0.15 / k)); log(i, g)
    return np.stack(out)
def flame(a, log):
    """a fire that goes on: loops after `frames`"""
    n = a.n; ny = n; g = Gas(a.lib, n, ny, n, 13); m = n / 2; k = n / 128; rad = np.sqrt((g.X - m) ** 2 + (g.Z - m) ** 2); out = []; warm = 46; over = 12
    for i in range(warm + a.frames + over):
        for s in range(3):
            t = (i * 3 + s) * 0.11; jig = np.zeros(g.sh[1:], F); X, Z = g.X[0] - m, g.Z[0] - m
            for q in range(5): ang = q * 1.2566 + 0.5 * np.sin(t * (0.7 + 0.13 * q)); R0 = 10.5 * k; jig = np.maximum(jig, (0.75 + 0.35 * np.sin(t * (1.9 + 0.4 * q) + q * 2)) * np.exp(-((X - np.cos(ang) * R0 * (q > 0)) ** 2 + (Z - np.sin(ang) * R0 * (q > 0)) ** 2) / (2 * (5.4 * k) ** 2)))
            lo = int(3 * k); hi = int(9 * k); g.T[lo:hi] = np.maximum(g.T[lo:hi], jig[None]); g.F[lo:hi] = np.maximum(g.F[lo:hi], 0.55 * jig[None]); g.v[lo:hi] = np.maximum(g.v[lo:hi], 0.9 * k * jig[None])
            g.step(1., lift=0.085 * k, curl=0.16, burn=0.16, swell=0.5, cool=0.05, soot=0.06, fade=0.03, drag=0.004)
        if i >= warm: out.append(g.look(a.px, 0.05 / k, 0.42 / k, crop(n, 0.86, 0)))
        log(i, g)
    o = np.stack(out); N = a.frames
    for j in range(over): w = (j + 1) / (over + 1); o[j] = o[j] * w + o[N + j] * (1 - w)
    return o[:N]
def wisp(a, log):
    """a thread of smoke curling up from something hot"""
    n = a.n; g = Gas(a.lib, n, n, n, 17); m = n / 2; k = n / 128; out = []
    for i in range(a.frames):
        for s in range(3):
            t = i * 3 + s; on = np.clip(1 - i / 10, 0, 1)
            if on > 0: q = np.exp(-(((g.X - m - 3 * k * np.sin(t * 0.3)) ** 2 + (g.Z - m - 3 * k * np.cos(t * 0.23)) ** 2 + (g.Y - 14 * k) ** 2) / (2 * (4.2 * k) ** 2))).astype(F); g.D[:] = np.maximum(g.D, q * on); g.v[:] = np.maximum(g.v, 1.9 * k * q * on); g.T[:] = np.maximum(g.T, q * on)
            g.stir(8 * k, 0.07 * k, np.minimum(1, g.D * 3))
            g.step(1., lift=0.045 * k, curl=0.16, cool=0.006, drag=0.006, fade=0.004 + 0.03 * max(0, (i - 12) / 20))
        out.append(g.look(a.px, 0.2 / k, 0, crop(n, 0.66, 0.02))); log(i, g)
    return np.stack(out)

ALL = dict(ball=(ball, 64), puff=(puff, 64), dirt=(dirt, 64), flame=(flame, 32), wisp=(wisp, 32))
if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('do'); p.add_argument('what', nargs='?'); p.add_argument('--lib'); p.add_argument('--out', required=True); p.add_argument('--to'); p.add_argument('--n', type=int, default=128); p.add_argument('--px', type=int, default=128); a = p.parse_args(); os.makedirs(a.out, exist_ok=True)
    if a.do == 'sim':
        fn, a.frames = ALL[a.what]; t0 = time.time()
        def log(i, g):
            if i % 8 == 0: print(a.what, i, f'{time.time() - t0:.0f}s', 'T', round(float(g.T.max()), 2), 'D', round(float(g.D.max()), 2), 'v', round(float(np.abs(g.v).max()), 2), flush=True)
        o = edge(fn(a, log)); np.save(f'{a.out}/{a.what}.npy', (o * 255 + 0.5).astype(np.uint8)); print('done', o.shape, o.reshape(-1, 6).max(0))
    elif a.do == 'box':  # what part of each tile has anything in it, for eight stretches of every reel: the game cuts its sprites down to that. --to public/assets/fx --out src/fps
        from PIL import Image
        g = np.asarray(Image.open(f'{a.to}/fx_b.webp').convert('L')); W = g.shape[1]; P = W // 16; al = g[W:2 * W]; m = np.maximum(al, g[2 * W:3 * W]) > 5; rows = []; cores = []
        for w, r, c, n in (('ball', 0, 0, 64), ('puff', 0, 8, 64), ('dirt', 8, 0, 64), ('flame', 8, 8, 32), ('wisp', 12, 8, 32)):
            tile = lambda i, m=m: m[(r + i // 8) * P:(r + i // 8 + 1) * P, (c + i % 8) * P:(c + i % 8 + 1) * P]; out = []; core = []
            for e in range(8):
                u = np.zeros((P, P), bool); full = np.full((P, P), 255, np.uint8)
                for i in range(e * n // 8, (e + 1) * n // 8 + 1): i = i % n if w == 'flame' else min(i, n - 1); u |= tile(i); full = np.minimum(full, tile(i, al))  # (and the next one: it is blended in)
                y, x = np.where(u.any(1))[0], np.where(u.any(0))[0]; q = 2.5; out.append([max(0, x[0] - q) / P, min(P, x[-1] + 1 + q) / P, max(0, P - 1 - y[-1] - q) / P, min(P, P - y[0] + q) / P])
                best = (0, [0.5, 0.5, 0, 0])
                for thr in (70, 100, 130, 160, 190, 215, 235):
                    dist = distance_transform_edt(np.pad(full > thr, 1))[1:-1, 1:-1]; k = dist.max() / P; cy, cx = np.unravel_index(dist.argmax(), dist.shape); hides = -k * k * np.log(1 - thr / 255)
                    if hides > best[0]: best = (hides, [(cx + 0.5) / P, 1 - (cy + 0.5) / P, k, thr / 255])
                core.append(best[1])
            cores.append('  // ' + w + '\n  ' + ', '.join('[' + ', '.join(f'{v:.3f}' for v in b) + ']' for b in core) + ',')
            rows.append('  // ' + w + '\n  ' + ', '.join('[' + ', '.join(f'{v:.3f}' for v in b) + ']' for b in out) + ',')
        open(f'{a.out}/vfxBox.ts', 'w').write('// Made by tools/fxbake/bake.py box: the part of each tile that has something in it (left, right, bottom, top), for eight stretches of every reel in the order of REELS.\nexport const BOX: [number, number, number, number][] = [\n' + '\n'.join(rows) + '\n];\n// And the disc in it that hides most of what is behind: middle, radius, and how much it hides everywhere in it.\nexport const CORE: [number, number, number, number][] = [\n' + '\n'.join(cores) + '\n];\n'); print('\n'.join(cores))
    else:
        from PIL import Image  # six grey pictures, one over the other in one file: compresses far better than colours that are no colours
        P = a.px; A = np.zeros((16 * P, 16 * P, 6), np.uint8); at = dict(ball=(0, 0, 8), puff=(0, 8, 8), dirt=(8, 0, 8), flame=(8, 8, 8), wisp=(12, 8, 8)); os.makedirs(a.to, exist_ok=True)
        for w, (r, c, cols) in at.items():
            o = np.load(f'{a.out}/{w}.npy')
            for i, f in enumerate(o): y, x = (r + i // cols) * P, (c + i % cols) * P; A[y:y + P, x:x + P] = f if f.shape[0] == P else np.asarray([np.asarray(Image.fromarray(f[..., q]).resize((P, P), Image.LANCZOS)) for q in range(6)]).transpose(1, 2, 0)
        for name, k, q in (('fx', 1, 82), ('fx_s', 2, 80)):
            for part, ch in (('a', (0, 1, 2)), ('b', (3, 4, 5))):
                g = np.concatenate([A[..., c] for c in ch]); im = Image.fromarray(g); im = im if k == 1 else im.resize((im.width // k, im.height // k), Image.BOX); fn = f'{a.to}/{name}_{part}.webp'; im.save(fn, quality=q, method=6); print(fn, im.size, os.path.getsize(fn) // 1024, 'kB')
