"""t294: the battleship's nuke, made the same way as the small fires (bake.py): a fireball on the ground rolls up into a ring, climbs, draws the dust up behind it
into a stem, and a wave of dust runs out along the ground. Each moment is kept with the light that reaches it from six sides, its heat, and which way it is moving,
so the game can light it itself and glide from one picture to the next.
  python tools/fxbake/nuke.py sim --lib /tmp/fluid.so --out DIR [--n 144]"""
import argparse, ctypes, os, sys, time
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from scipy.ndimage import gaussian_filter, zoom
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bake import Gas, F, PF, ball_of
POOL = ThreadPoolExecutor(4); each = lambda f, *q: list(POOL.map(f, *q))
FRAMES = 48; POW = 1.55  # early pictures lie closer together in time

def when(total): return np.round(total * (np.arange(FRAMES) / (FRAMES - 1)) ** POW).astype(int)

def path(q, T):
    """where the head is after q steps: height of its middle, its radius (cells of the 128 grid)"""
    u = np.clip(q / T, 0, 1); return 13 + 67 * (1 - (1 - u) ** 1.9) ** 1.12, 12 + 32 * (1 - (1 - u) ** 2.1)

def wide(c):
    """the large flow alone"""
    y, z, x = c.shape; q = c.reshape(y // 4, 4, z // 4, 4, x // 4, 4).mean((1, 3, 5)); return zoom(gaussian_filter(q, 1.1, mode='nearest'), 4, order=1, mode='nearest', grid_mode=True).astype(F)

class Sky(Gas):
    def noise3(s, size): r = s.r.integers(1 << 30, size=3); return each(lambda q: s.noise(size, int(q), 2), r)
    def stir(s, size, amp, by):  # bake.py's, with the eddies made side by side
        if not hasattr(s, 'ed') or s.edn % s.turn == 0: s.edn = 0; s.ea = getattr(s, 'eb', None) or s.noise3(size); s.eb = s.noise3(size); s.ed = 1
        t = s.edn / s.turn; s.edn += 1; B = (amp * by).astype(F)
        def one(q): c, a, b = q; c += (a * (1 - t) + b * t) * B
        each(one, zip((s.u, s.v, s.w), s.ea, s.eb))

def sim(a):
    n = a.n; k = n / 128; ny = int(n * 1.07) // 4 * 4; g = Sky(a.lib, n, ny, n, 21); g.turn = round(14 * n / 96); m = n / 2; t0 = time.time(); SQ = a.flat; per = 0.75 / k  # forces act once a step, and a finer grid takes more of them
    a.hold = 1 - (1 - a.hold) ** per; a.stir *= per; a.curl *= per; a.pinch *= per  # the head is a flattened ball
    X, Z = g.X - m, g.Z - m; rad = np.sqrt(X ** 2 + Z ** 2).astype(F); ux, uz = X / (rad + 1e-3), Z / (rad + 1e-3)
    f = ball_of(g, (m, 11 * k, m), 11 * k, 0.25, 9 * k, 31); g.T = f * 1.6; g.D = f * 0.12
    lump = np.clip(0.8 + 0.5 * g.noise(8 * k, 71), 0.15, 1.7).astype(F); lump2 = np.clip(0.75 + 0.6 * g.noise(6 * k, 72), 0.1, 1.7).astype(F)
    total = int(a.total * k); at = when(total); out, info = [], []; i = 0
    for s in range(total + 1):
        while i < FRAMES and s == at[i]:
            out.append(shot(g, a, k)); info.append(s); np.save(f'{a.out}/v{i:02d}.npy', np.stack([np.clip(c * m2 + 0.5, 0, 255).astype(np.uint8) for c, m2 in ((g.D, 170), (g.T, 150))])); i += 1
            if i % 6 == 0: print(i, s, f'{time.time() - t0:.0f}s', 'T', round(float(g.T.max()), 2), 'D', round(float(g.D.max()), 2), 'v', round(float(np.abs(g.v).max()), 2), 'top', int(np.where((g.D > 0.06).any((1, 2)))[0].max() / k), flush=True)
        q = s / k; (yc, A), (y1, A1) = path(q, a.total), path(q + 1, a.total); U, dA = max(0.02, y1 - yc), A1 - A; yc *= k; A *= k  # (cells a step are the same on every grid: more cells, more steps)
        # the flow of a ring that climbs (Hill's vortex): up through the middle, out over the top, down the sides and in again below
        y = (g.Y - yc) / SQ; rho = np.sqrt(rad ** 2 + y ** 2) + 1e-3; ins = rho < A; c3 = (A / rho) ** 3; co, si = y / rho, rad / rho
        vy = np.where(ins, U * (1 + a.roll * 1.5 * (1 - (2 * rad ** 2 + y ** 2) / A ** 2)), U * c3 * (co ** 2 - 0.5 * si ** 2) * 1.0); vr = np.where(ins, a.roll * 1.5 * U * rad * y / A ** 2, 1.5 * U * c3 * co * si)
        by = a.hold * np.exp(-np.clip(rho / A - 1.0, 0, None) ** 2 / 0.10)
        # the draught up the stem, and the wind that runs in along the ground to feed it
        wd = (6.5 + 7 * np.clip(1 - g.Y / (26 * k), 0, 1) ** 2) * k; st = np.exp(-(rad / wd) ** 2) * (g.Y < yc - 0.3 * A) * min(1, q / 10); up = a.draw * max(U, 0.5 - 0.3 * q / a.total); rise = np.clip(g.Y / (7 * k), 0, 1)
        w = a.pinch * np.exp(-((rad - wd * 1.9) / (wd * 0.9)) ** 2) * (g.Y < yc - 0.55 * A) * rise * min(1, q / 14); g.u -= (w * ux).astype(F); g.w -= (w * uz).astype(F)
        bu, bv, bw = each(wide, (g.u, g.v, g.w)); g.v += (by * (vy - bv) + 0.16 * per * st * rise * (up - bv)).astype(F); g.u += (by * (vr * ux - bu)).astype(F); g.w += (by * (vr * uz - bw)).astype(F)
        if q > 12: w = 0.05 * per * np.exp(-(g.Y / (5 * k)) ** 2) * np.exp(-((rad - 15 * k) / (9 * k)) ** 2); g.u -= (w * ux).astype(F); g.w -= (w * uz).astype(F)
        # the wave along the ground
        if q < 34: r0 = (9 + 1.25 * q * (1 - q / 110)) * k; w = np.exp(-((rad - r0) / (4 * k)) ** 2) * np.exp(-(g.Y / (4.2 * k)) ** 2) * (1 - q / 34); g.u += (0.42 * per * w * ux).astype(F); g.w += (0.42 * per * w * uz).astype(F); g.v += (0.10 * per * w).astype(F); g.D = np.maximum(g.D, (0.8 * w * lump).astype(F))
        feed = min(1, q / 8) * np.clip((a.total * 0.8 - q) / 40, 0, 1)
        if feed > 0: g.D = np.maximum(g.D, (0.9 * feed * np.exp(-(g.Y / (3 * k)) ** 2) * lump2 * np.exp(-(rad / (9 * k)) ** 2)).astype(F))
        g.stir(7 * k, a.stir * np.exp(-q / (a.total * 0.7)), np.minimum(1, g.T * 0.8 + g.D * 0.7))
        g.u, g.v, g.w = each(lambda c: gaussian_filter(c, a.smooth, mode='nearest', truncate=3).astype(F), (g.u, g.v, g.w))
        t = g.tmp; from_ = lambda c: c.ctypes.data_as(PF); g.L.confine(from_(g.u), from_(g.v), from_(g.w), *[from_(c) for c in t[:4]], n, ny, n, ctypes.c_float(a.curl))
        g.project((3 * dA * k / A * np.clip((A * 1.05 - rho) / (4 * k), 0, 1)).astype(F))  # the head swells as it climbs
        u, v, w, T, D = (g.adv(c, 1.) for c in (g.u, g.v, g.w, g.T, g.D)); g.u, g.v, g.w = u * 0.996 ** per, v * 0.996 ** per, w * 0.996 ** per
        dT = a.cool * (0.35 * T + T ** 3) / k; T -= dT; np.clip(T, 0, None, out=T); g.T = T; g.D = (D + dT * a.soot * np.clip((a.sootT - T) / 0.25, 0, 1)).astype(F)  # what cools turns to cloud
        np.clip(g.D, 0, 1.4, out=g.D)
    return np.stack(out), np.array(info)

def shot(g, a, k):
    """the picture (six channels as in bake.py) and the way things move in it, cells a step"""
    D = g.D; q = np.clip((g.T - 0.34) / 0.5, 0, 1); g.D = (D * (1 - 0.93 * q * q * (3 - 2 * q))).astype(F)  # where it glows the soot has burnt away: the fire shows between the folds
    im = g.look(g.nx, a.thick / k, a.hot / k, (0, 0, g.nx))
    hide = g.D * a.thick / k + 0.02 * np.clip(g.T, 0, 1); g.D = D; al = 1 - np.exp(-hide); c = np.cumsum(hide[:, ::-1], 1)[:, ::-1]; w = np.exp(-(c - hide)) * al + 1e-5; W = w.sum(1)
    mv = np.stack([(w * g.u).sum(1) / W, (w * g.v).sum(1) / W], -1)[:g.nx][::-1]
    return np.concatenate([im, mv.astype(F)], -1)

# ---- the camera. Each moment is filmed again from its volume, finer than it was simulated: the edges are eaten into lumps and the folds get their small folds
def lumps(n, seed=5):
    """a block of noise that repeats: round heads with sharp creases between them, 0..1"""
    r = np.random.default_rng(seed); o = np.zeros((n, n, n), F); a = 1.0; tot = 0
    for size in (n / 9, n / 19, n / 40): q = gaussian_filter(r.standard_normal(o.shape).astype(F), size / 2.6, mode='wrap'); o += a * np.minimum(1, np.abs(q) / (2.0 * q.std())); tot += a; a *= 0.55
    return o / tot
def sizes(a, T):
    """how large a piece of the world each picture shows (cells of the grid; the floor is its lower edge), growing evenly"""
    w = []
    for i in range(FRAMES):
        D = np.load(f'{a.src}/v{i:02d}.npy', mmap_mode='r')[0]; m = (D.max(1) > 12) | (np.load(f'{a.src}/v{i:02d}.npy', mmap_mode='r')[1].max(1) > 25); y, x = np.where(m); n = D.shape[2]; w.append(max(y.max() + 1, 2 * np.abs(x + 0.5 - n / 2).max()) * 1.10 + 2)
    w = np.maximum.accumulate(np.array(w)); w = np.convolve(np.pad(w, 3, mode='edge'), np.ones(7) / 7, 'valid'); w = np.maximum(w, 1); return np.minimum(w * 1.03, n)
def film(job):
    """one picture, px wide: light from the right, left, above, front; what it hides; heat (and the motion in it)"""
    a, i, sz, tilt, px = job; V = np.load(f'{a.src}/v{i:02d}.npy'); D, T = V[0].astype(F) / 170, V[1].astype(F) / 150; ny, nz, nx = D.shape; k = nx / 128; f = sz / px; c = (np.arange(px, dtype=F) + 0.5) * f
    from scipy.ndimage import affine_transform, map_coordinates
    if tilt:  # seen from above: the camera looks down by `tilt` degrees at a point a little over the ground
        e = np.radians(tilt); ce, se = np.cos(e), np.sin(e); M = np.array([[ce, se, 0], [-se, ce, 0], [0, 0, 1]]) * f  # out (up on the picture, towards the eye, right) -> in (y, z, x)
        o0 = np.array([ny * 0.0, nz / 2, nx / 2]); at = np.array([0.27, 0.27, 0.5]) * px; cut = lambda q: affine_transform(q, M, o0 - M @ at, (px, px, px), order=1, prefilter=False)
    else: cut = lambda q: affine_transform(q, np.full(3, f), np.array([0.5 * f - 0.5, nz / 2 - sz / 2 + 0.5 * f - 0.5, nx / 2 - sz / 2 + 0.5 * f - 0.5]), (px, px, px), order=1, prefilter=False)
    D, T = cut(D), cut(T); L = a.noise; m = L.shape[0]; g = np.arange(px) * (m / px) * 1.0; gi = g.astype(int) % m; N = L[np.ix_(gi, gi, gi)]
    er = a.erode * (1 - N); d = np.clip(D / 0.22, 1e-3, 1); D = (D * np.clip((d - er) / (1 - er), 0, 1) / d * (0.45 + 0.9 * N)).astype(F)
    q = np.clip((T - 0.34) / 0.5, 0, 1); hideT = 0.25 * a.thick * f / k * np.clip(T - 0.25, 0, 1); D *= 1 - 0.93 * q * q * (3 - 2 * q); D *= a.thick * f / k; T = T * (0.86 + 0.28 * N)
    def thru(ax, rev): q = np.flip(D, ax) if rev else D; c = np.cumsum(q, ax) - 0.5 * q; c = np.flip(c, ax) if rev else c; return 0.62 * np.exp(-0.55 * c) + 0.38 * np.exp(-0.13 * c)
    hide = D + hideT; al = 1 - np.exp(-hide); c = np.cumsum(hide[:, ::-1], 1)[:, ::-1]; see = np.exp(-(c - hide)); w = see * al; hot = a.hot * f / k
    out = [(w * thru(2, True)).sum(1), (w * thru(2, False)).sum(1), (w * thru(0, True)).sum(1), (w * thru(1, True)).sum(1), w.sum(1), (see * (1 - np.exp(-hot * np.clip(T - 0.12, 0, 2) ** 1.5))).max(1) * 0.35 + (see * (1 - np.exp(-hot * 0.35 * np.clip(T - 0.12, 0, 2) ** 2))).sum(1) * 0.65]
    if tilt: g = np.arange(px) - at[0]; H = (ce * g[:, None] + se * (np.arange(px) - at[1])[None]) * f / ny; out.append((w * H[..., None]).sum(1) / (w.sum(1) + 1e-4))  # how high above the ground that is
    return (np.clip(np.stack(out, -1)[::-1], 0, 1) * 255 + 0.5).astype(np.uint8)
def reel(a, tilt, frames, px):
    import multiprocessing as mp; z = np.load(f'{a.src}/nuke.npz') if os.path.exists(f'{a.src}/nuke.npz') else None; w = sizes(a, None); a.noise = lumps(160)
    if tilt: w = np.full(FRAMES, w[-1] * 1.1)
    with mp.Pool(a.jobs) as p: o = np.stack(p.map(film, [(a, i, w[i], tilt, px) for i in frames], 1))
    return o, w, z

def light(im, sun=(0.68, 0.62, 0.38), suncol=(1.15, 1.02, 0.82), sky=(0.30, 0.37, 0.48), earth=(0.17, 0.14, 0.11), hot=1., body=(np.array([0.50, 0.41, 0.32]), np.array([0.93, 0.9, 0.86]))):
    """what the game's shader makes of it (for looking at, and for the map's own sheet)"""
    R, L, U, Fr, al, H = [im[..., i] for i in range(6)]; sky, earth, suncol = map(np.array, (sky, earth, suncol)); amb = lambda up: earth + (sky - earth) * (up * .5 + .5)
    A = [c * c * 1.55 for c in (R, L, U)]; Fr2 = Fr * Fr * 1.5; w = np.array(sun) ** 2
    h = im.shape[0]; y = np.linspace(1, 0, h)[:, None, None]; body = body[0] + (body[1] - body[0]) * np.clip((y - 0.25) / 0.4, 0, 1)
    vR, vL, vU, vF = amb(0) + suncol * (w[0] if sun[0] > 0 else 0), amb(0) + suncol * (w[0] if sun[0] < 0 else 0), amb(1) + suncol * w[1], amb(0) + suncol * max(0, w[2])
    lit = (vR * A[0][..., None] + vL * A[1][..., None] + vU * A[2][..., None] + vF * Fr2[..., None] + amb(-1) * (Fr2 * .42 + al * (1 - al) * .9)[..., None]) * 0.62 * body
    glow = np.stack([9.5 * H ** 3.3, 4.6 * H ** 4.3, 1.4 * H ** 6], -1) * hot; c = lit + glow; c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); return np.clip(c, 0, 1) ** (1 / 2.2), np.maximum(al, np.clip(glow.max(-1), 0, 1))

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('do'); p.add_argument('--lib'); p.add_argument('--out', required=True); p.add_argument('--to'); p.add_argument('--n', type=int, default=144); p.add_argument('--src'); p.add_argument('--code', default='src/fps'); p.add_argument('--tilt', type=float, default=0); p.add_argument('--px', type=int, default=256); p.add_argument('--jobs', type=int, default=3); p.add_argument('--erode', type=float, default=0.6)
    p.add_argument('--total', type=float, default=150); p.add_argument('--curl', type=float, default=0.28); p.add_argument('--stir', type=float, default=0.2); p.add_argument('--roll', type=float, default=1.3); p.add_argument('--flat', type=float, default=0.6); p.add_argument('--hold', type=float, default=0.2); p.add_argument('--draw', type=float, default=1.5); p.add_argument('--pinch', type=float, default=0.06); p.add_argument('--cool', type=float, default=0.0045); p.add_argument('--soot', type=float, default=3.4); p.add_argument('--sootT', type=float, default=0.95); p.add_argument('--smooth', type=float, default=0.42); p.add_argument('--thick', type=float, default=0.55); p.add_argument('--hot', type=float, default=0.28)
    a = p.parse_args(); os.makedirs(a.out, exist_ok=True)
    if a.do == 'pack':  # the sheets of first person (grey, one over the other, as in bake.py), the sheet of the map, and what the game has to know about them
        from PIL import Image
        C, R, P, MP = 8, 6, a.px, 40; o, w, z = reel(a, 0, range(FRAMES), P); n = int(z['n']); im = np.zeros((R * P, C * P, 6), np.uint8); mo = np.zeros((R * MP, C * MP, 2), F); VM = 3.0; side = z['o']
        for i in range(FRAMES):
            y, x = i // C, i % C; im[y * P:(y + 1) * P, x * P:(x + 1) * P] = o[i]; v = side[i][..., 6:8].astype(F); cov = side[i][..., 4:5].astype(F) + 1e-3  # motion: smooth, and carried on past the edge of the cloud
            v = np.stack([gaussian_filter(v[..., c] * cov[..., 0], n / 64) / gaussian_filter(cov[..., 0], n / 64) for c in (0, 1)], -1); from scipy.ndimage import map_coordinates
            g = (np.arange(MP) + 0.5) / MP; X = n / 2 + (g - 0.5) * w[i] - 0.5; Y = n - (1 - g) * w[i] - 0.5; yy, xx = np.meshgrid(Y, X, indexing='ij')
            for c in (0, 1): mo[y * MP:(y + 1) * MP, x * MP:(x + 1) * MP, c] = map_coordinates(v[..., c], [yy, xx], order=1, mode='nearest')
        for name, k, q in (('nuke', 1, 80), ('nuke_s', 2, 78)):
            for part, ch in (('a', (0, 1, 2)), ('b', (3, 4, 5))): g = Image.fromarray(np.concatenate([im[..., c] for c in ch])); g = g if k == 1 else g.resize((g.width // 2, g.height // 2), Image.BOX); fn = f'{a.to}/{name}_{part}.webp'; g.save(fn, quality=q, method=6); print(fn, g.size, os.path.getsize(fn) // 1024, 'kB')
        g = Image.fromarray((np.clip(np.concatenate([mo[..., 0], mo[..., 1]]) / VM * 127 + 128, 0, 255)).astype(np.uint8)); g.save(f'{a.to}/nuke_m.webp', lossless=True); print(g.size, os.path.getsize(f'{a.to}/nuke_m.webp') // 1024, 'kB, fastest', np.abs(mo).max())
        t = z['t']; total = int(t[-1]); hd = [path(x * 128 / n, a.total) for x in t]; f3 = lambda v: '[' + ', '.join(f'{x:.3f}' for x in v) + ']'
        open(f'{a.code}/nukeArt.ts', 'w').write(f"""// Made by tools/fxbake/nuke.py pack. Lengths are parts of the finished cloud's square (its height, more or less); the sheets hold {C} x {R} pictures.
export const NUKE_ART = {{ cols: {C}, rows: {R}, n: {FRAMES}, pow: {POW}, /** full scale of the motion sheet, a step */ motion: {VM / n:.5f}, steps: {total},
  /** how much of the square each picture shows */ size: {f3(w / n)},
  /** the step of the simulation each was taken at */ at: [{', '.join(str(int(x)) for x in t)}],
  /** height and radius of the head */ head: {f3([h[0] / 128 for h in hd])}, wide: {f3([h[1] / 128 for h in hd])} }} as const;
""")
    elif a.do == 'map':  # the sheet of the map: seen from above, in colour, and its shadow on the ground
        from PIL import Image
        C, R, P, S = 6, 6, a.px, 64; pick = np.round(np.linspace(1, 44, C * R)).astype(int); keep = f'{a.out}/map{P}.npz'  # (filming is the slow part: done once, so the colours can be tried again)
        if os.path.exists(keep): z = np.load(f'{a.src}/nuke.npz'); k_ = np.load(keep); o, w = k_['o'], k_['w']
        else: o, w, z = reel(a, a.tilt or 54, list(pick), P); np.savez(keep, o=o, w=w)
        sh = np.zeros((R * P, C * P, 4), np.uint8); dk = np.zeros((R * S, C * S), np.uint8); sx, sy, fly = 0.308, 0.795, 0.42
        for j, i in enumerate(pick):
            y, x = j // C, j % C; e = 13 * (i / 42) ** POW; q = o[j].astype(F) / 255; h = q[..., 6:7]; top = path(z['t'][i] * 128 / int(z['n']), a.total)[0] / 137; st = lambda a0, b0, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a0) / (b0 - a0), 0, 1)); age = st(3.5, 11, e)
            head = np.array([0.045, 0.032, 0.025]) * (1 - age) + np.array([0.50, 0.455, 0.41]) * age; body = np.array([0.46, 0.37, 0.27]) + (head - np.array([0.46, 0.37, 0.27])) * st(top * 0.35, top * 0.75, h); body = body * (0.62 + 0.38 * st(top * 0.3, top * 1.1, h))
            hk = np.interp(e, [0, 1.1, 2, 4, 6.5, 10, 14, 19], [1.3, 1.0, 0.84, 0.78, 0.68, 0.5, 0.15, 0]) / max(0.03, np.percentile(q[..., 5][q[..., 4] > 0.5], 92)); fold = q[..., 3] - gaussian_filter(q[..., 3], P / 40); fold = fold / (fold[q[..., 4] > 0.5].std() + 1e-3); warm = st(0.7, 2, e); crack = np.clip(0.82 - 0.24 * fold, 0.3, 1.2); q[..., 5] = np.clip(q[..., 5] * hk * (1 + (crack - 1) * warm), 0, 1); q[..., :4] *= np.clip(1 + 0.13 * fold, 0.5, 1.4)[..., None]  # fire in the creases, light on the folds
            c, al = light(q[..., :6], sun=(-0.62, 0.74, 0.22), suncol=(1.15, 1.03, 0.87), sky=(0.16, 0.19, 0.25), earth=(0.11, 0.09, 0.07), body=(body, body)); al = 1 - (1 - np.clip(al, 0, 1)) ** 1.6; sh[y * P:(y + 1) * P, x * P:(x + 1) * P] = (np.clip(np.concatenate([c, al[..., None]], -1), 0, 1) * 255 + 0.5).astype(np.uint8)
            D = np.load(f'{a.src}/v{i:02d}.npy', mmap_mode='r')[0][::4].astype(F) / 170; n = D.shape[2]; g = ((np.arange(S) + 0.5) / S - 0.5) * 1.7 * w[0]; acc = np.zeros((S, S), F); from scipy.ndimage import map_coordinates  # (the picture's down is z falling)
            for k in range(D.shape[0]): hy = k * 4 * fly; yy, xx = np.meshgrid(n / 2 - (g - sy * hy), n / 2 + (g - sx * hy), indexing='ij'); acc += map_coordinates(D[k], [yy, xx], order=1, mode='constant')
            dk[y * S:(y + 1) * S, x * S:(x + 1) * S] = (255 * gaussian_filter(1 - np.exp(-acc * 0.5), 0.8)).astype(np.uint8)
        fn = f'{a.to}/fx_mushroom.webp'; Image.fromarray(sh).save(fn, quality=82, method=6); print(fn, sh.shape, os.path.getsize(fn) // 1024, 'kB')
        b = np.zeros(dk.shape + (4,), np.uint8); b[..., 3] = dk; fn = f'{a.to}/fx_mushroom_sh.webp'; Image.fromarray(b).save(fn, quality=70, method=6); print(fn, b.shape, os.path.getsize(fn) // 1024, 'kB')
    elif a.do == 'film':  # a few pictures, to look at
        from PIL import Image
        pick = [2, 8, 14, 19, 24, 30, 37, 47]; o, w, z = reel(a, a.tilt, pick, a.px); bg = np.array([0.42, 0.58, 0.78]) if not a.tilt else np.array([0.3, 0.4, 0.24]); row = []
        for q in o.astype(F) / 255: c, al = light(q, body=(np.array([0.5, 0.41, 0.32]), np.array([0.93, 0.9, 0.86])) if not a.tilt else (np.array([0.8, 0.74, 0.66]),) * 2); row.append(c * np.minimum(1, al[..., None]) + bg * (1 - al[..., None]))
        sh = np.concatenate([np.concatenate(row[:4], 1), np.concatenate(row[4:], 1)]); Image.fromarray((np.clip(sh, 0, 1) * 255).astype(np.uint8)).save(f'{a.out}/film{a.tilt}.png'); print(np.round(w[pick], 1))
    elif a.do == 'sim':
        from PIL import Image
        o, t = sim(a); np.savez(f'{a.out}/nuke.npz', o=o.astype(np.float16), t=t, n=a.n); pick = [2, 8, 14, 19, 24, 30, 37, 47]; bg = np.array([0.42, 0.58, 0.78]); row = []
        for i in pick: c, al = light(o[i][..., :6]); row.append(c * np.minimum(1, al[..., None] * 1) + bg * (1 - al[..., None]))
        h, w = row[0].shape[:2]; sh = np.concatenate([np.concatenate(row[:4], 1), np.concatenate(row[4:], 1)]); q = Image.fromarray((np.clip(sh, 0, 1) * 255).astype(np.uint8)); q.resize((1536, 1536 * q.height // q.width), Image.BICUBIC).save(f'{a.out}/look.png')
