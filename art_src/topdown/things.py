"""What lies on the map, from above: the vine barrier (0 whole, 1 broken; it runs along Y and faces +X), the hive nest, the old stones of El Morro, a fallen trunk, a boulder.
Original work, no third-party meshes, textures or photos."""
from bases import *
from parts import _add
from foes import horn
REAL = True; W, MID = 6.0, -0.2; NH = {k: [0] for k in ('hive_nest', 'env_bunker', 'env_garita', 'env_ruins', 'env_watchtower')}; NH.update({f'prop_{k}': [0, 180] for k in ('barrier', 'fuel', 'sandbags', 'supply', 'tent')})
SIZE = {'prop_tent': (7.0, -0.2), 'vine_wall': (6.8, -0.3), 'hive_nest': (6.4, 0.0), 'env_garita': (6.6, 0.1), 'env_watchtower': (9.0, 0.0), 'env_ruins': (7.0, -0.1), 'obs_log': (6.6, -0.1), 'obs_rock': (5.6, -0.1)}
MOSS = lambda: plain('mossy', '#5a6a24', 0.95)
def tufts(P, seed=0, s=1.0, cols=('#5a6e26', '#6c7c30', '#46591e')):
    R = np.random.default_rng(seed); Q = []
    for p in P:
        for _ in range(int(R.integers(5, 9))): a = R.random() * math.tau; e = R.uniform(0.4, 1.2); Q.append((V(p) + V((R.uniform(-.06, .06), R.uniform(-.06, .06), 0)), (math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)), (0, 0, 1), s * R.uniform(0.16, 0.34), s * R.uniform(0.03, 0.06), 0.9, cols[int(R.integers(3))], 0.2))
    leaves(Q, leafmat('grass', 0.6, 0.35, 0.0), 'blade', 5, 2)
def ground(rx, ry, seed=0, n=60, col='#4f5a2a'):
    """A ragged skirt of earth and moss where stone meets grass."""
    from mathutils import noise as mn; bm = bmesh.new(); G = []
    for i in range(9): t = i / 8; G.append([bm.verts.new((rx * t * k * math.cos(a), ry * t * k * math.sin(a), 0.10 * (1 - t ** 2) + 0.05 * mn.noise(V((math.cos(a) * 3, math.sin(a) * 3, t * 4 + seed))) * (1 - t))) for a in np.linspace(0, math.tau, 49)[:-1] for k in (1 + 0.14 * mn.noise(V((math.cos(a) * 2.4, math.sin(a) * 2.4, seed * 3.0))),)])
    for A, B in zip(G, G[1:]): [bm.faces.new((A[j], A[(j + 1) % 48], B[(j + 1) % 48], B[j])) for j in range(48)]
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); _add(bm, 'ground', rock('earthy', '#54492f', 0.75, 2.2), smooth=True); R = np.random.default_rng(seed); tufts([(rx * q * math.cos(a), ry * q * math.sin(a), 0.03) for a, q in zip(R.random(n) * math.tau, R.uniform(0.82, 1.05, n))], seed)
def ivy(P, seed=0, r=0.03, n=3, s=0.20):
    VN = bark('ivyb', '#4a4428', '#1c180c', 0.3, 3.0); R = np.random.default_rng(seed); limb(P, [r] * len(P), VN, 6, 3); Q, _ = smoothed(P, [1] * len(P), 6); leaves([(V(q) + V(R.normal(0, 0.05, 3)), V(R.normal(size=3)) + V((0, 0, 0.3)), (0, 0, 1), s * R.uniform(0.7, 1.2), s * 0.75, 0.5, ('#4d6a28', '#5c7a2e', '#3d5620')[int(R.integers(3))], 0.25) for q in Q for _ in range(n)])
def vwall(k):
    WD = wood('plk', '#6a4428'); SN = rock('stone', '#77736a', 0.15, 1.6); ME = GM(); VN = bark('bvine', '#4f5c26', '#1c220e', 0.35, 3.0); R = np.random.default_rng(3); L = 2.45; Y = np.linspace(-L, L, 4)
    for i, y in enumerate(Y): [box((0, y, 0.17 + 0.33 * j), (0.64 - 0.02 * j, 0.60 - 0.02 * j, 0.32), SN, 0.05, (0, 0, R.normal(0, 0.04))) for j in range(4 if not k or i % 2 == 0 else 3)]
    for a, b in zip(Y, Y[1:]):
        m = (a + b) / 2; n = 5; hole = k and True
        for j in range(n):
            y = a + 0.30 + (j + 0.5) * (b - a - 0.60) / n; h = 1.02 + R.uniform(-0.05, 0.05)
            if hole and j in (1, 2, 3): h *= R.uniform(0.15, 0.55)
            box((0, y, h / 2), (0.17, (b - a - 0.52) / n * 0.94, h), WD, 0.012, (R.normal(0, 0.03), 0, 0)); (not hole or j in (0, 4)) and spike((0, y, h - 0.02), (0.02, y, h + 0.34), 0.075, ME)
        for z in (0.30, 0.80): [box((sx * 0.11, a + 0.40 if hole and q == 0 else b - 0.40 if hole else m, z), (0.05, 0.36 if hole else b - a - 0.5, 0.11), ME, 0.01) for sx in (1, -1) for q in ((0, 1) if hole else (0,))]
        hole and [box((R.uniform(-0.5, 0.5), m + R.uniform(-0.4, 0.4), 0.04), (0.08, R.uniform(0.25, 0.5), 0.05), WD, 0.01, (0, 0, R.random() * 3)) for _ in range(5)]
    P = lambda ph, s: [(0.16 * math.cos(q * 2.2 + ph), -L + 2 * L * q / 14, 0.75 + 0.35 * math.sin(q * 1.4 + ph)) for q in range(15)]
    for ph in (0.0, 2.4) if not k else (0.0,): ivy(P(ph, 1), int(ph * 3) + 1, 0.05, 2 if not k else 1, 0.22)
    for y in Y[1:-1]: [horn([(s_ * 0.1, y + 0.4, 0.5), (s_ * 0.35, y + 0.5, 0.62), (s_ * 0.55, y + 0.62, 0.55)], 0.035, VN, 6) for s_ in (1, -1)]
def nest(k):
    from mathutils import noise as mn; F = chitin('nflesh', '#5e2a1c', '#1f0a06', '#a0563a', 0.35, 0.9, 1.2); B = chitin('nbone', '#b09a70', '#5a4628', '#dccaa0', 0.35, 1.6, 0.5); G = glow('nglow', '#ff8210', '#ffe880', 1.5, True); bm = bmesh.new(); N_ = 72; Rr = []
    for i in range(22):
        t = i / 21; row = []
        for j in range(N_): a = j / N_ * math.tau; rid = 0.10 * math.cos(a * 9 + 0.8 * math.sin(t * 4)) * math.sin(math.pi * min(1, t * 1.1)); q = 0.62 + (2.35 - 0.62) * t ** 0.85 * (1 + 0.08 * mn.noise(V((math.cos(a) * 2, math.sin(a) * 2, 1)))); z = 1.35 * (1 - t) ** 1.35 + rid + 0.09 * mn.fractal(V((q * math.cos(a) * 2, q * math.sin(a) * 2, 3)), 0.8, 2.1, 4) * (1 - t * 0.6) + 0.02; row.append(bm.verts.new((q * math.cos(a), q * math.sin(a), max(0.0, z if t < 0.99 else 0))))
        Rr.append(row)
    inner = [bm.verts.new((0.42 * math.cos(j / N_ * math.tau), 0.42 * math.sin(j / N_ * math.tau), 0.55)) for j in range(N_)]; Rr.insert(0, inner)
    for A, C in zip(Rr, Rr[1:]): [bm.faces.new((A[j], A[(j + 1) % N_], C[(j + 1) % N_], C[j])) for j in range(N_)]
    _add(bm, 'nest', F, smooth=True); blob((0, 0, 0.62), (0.50, 0.50, 0.22), G, n=28); R = np.random.default_rng(4)
    for i in range(9): a = i / 9 * math.tau + 0.2; u = V((math.cos(a), math.sin(a), 0)); horn([u * 0.66 + V((0, 0, 1.18)), u * 0.74 + V((0, 0, 1.62)), u * 0.50 + V((0, 0, 1.92))], 0.12, B, 9)
    for i in range(16): a = i / 16 * math.tau + R.uniform(-.1, .1); u = V((math.cos(a), math.sin(a), 0)); s = V((-u.y, u.x, 0)); w = R.uniform(-0.5, 0.5); limb([u * 0.80 + V((0, 0, 1.10)), u * 1.35 + s * 0.15 * w + V((0, 0, 0.62)), u * 1.95 + s * 0.4 * w + V((0, 0, 0.30)), u * 2.45 + s * 0.75 * w + V((0, 0, 0.22)), u * 2.75 + s * 1.25 * w + V((0, 0, 0.34))], [0.13, 0.12, 0.09, 0.055, 0.0], F, 9, 5)
    for i in range(8): a = i / 8 * math.tau + 0.45; q = 1.42 + 0.22 * (i % 2); c = V((q * math.cos(a), q * math.sin(a), 0.50 - 0.14 * (i % 2))); blob(c, (0.22, 0.22, 0.17), F, n=16); blob(c + V((0, 0, 0.06)), (0.155, 0.155, 0.14), G, n=16); limb([c + V((0.14 * math.cos(a), 0.14 * math.sin(a), 0.15)), c + V((0, 0, 0.215)), c - V((0.14 * math.cos(a), 0.14 * math.sin(a), -0.15))], [0.018, 0.03, 0.018], plain('slit', '#1a0a04', 0.4), 7, 3)
def bunker_(k):
    SN = rock('oldst', '#8a8474', 0.55, 0.9); ground(2.45, 2.15, 1, 90); stones(rect(1.55, 1.30), 1.32, 0.42, SN, 0.33, 0.62, 4); box((0, 0, 1.36), (3.35, 2.85, 0.22), SN, 0.08); R = np.random.default_rng(2); [boulder((R.uniform(-1.4, 1.4), R.uniform(-1.1, 1.1), 1.46), (R.uniform(0.12, 0.3), R.uniform(0.12, 0.25), 0.07), SN, i) for i in range(9)]; box((-0.35, -1.52, 0.5), (0.80, 0.14, 0.95), BK(), 0); [box((-0.35 + s * 0.50, -1.56, 0.5), (0.20, 0.26, 1.05), SN, 0.04) for s in (1, -1)]; box((-0.35, -1.56, 1.06), (1.3, 0.28, 0.20), SN, 0.04); box((-0.35, -1.95, 0.08), (1.0, 0.6, 0.14), SN, 0.04)
    ivy([(-1.6, 1.0, 1.52), (-1.0, 0.7, 1.52), (-0.5, 1.1, 1.52), (0.3, 0.8, 1.52), (0.9, 1.2, 1.52), (1.6, 0.9, 1.50), (1.80, 0.6, 0.9), (1.85, 0.5, 0.2)], 1, 0.03, 5, 0.24); ivy([(1.65, -1.40, 1.50), (1.2, -1.0, 1.52), (0.7, -1.30, 1.52), (0.5, -1.6, 1.0), (0.55, -1.7, 0.3)], 2, 0.03, 5, 0.24); ivy([(-1.72, -0.4, 1.5), (-1.2, -0.7, 1.52), (-1.5, -1.2, 1.52), (-1.55, -1.62, 0.9), (-1.5, -1.68, 0.2)], 3, 0.03, 4, 0.24); tufts([(R.uniform(-1.6, 1.6), R.uniform(-1.3, 1.3), 1.47) for _ in range(34)], 5)
def garita(k):
    """The sentry box of El Morro: a round tower with a domed roof."""
    SN = rock('sand', '#a08a66', 0.08, 1.2, light=1.35); ground(1.35, 1.25, 2, 46); lathe((0, 0, 0), [(0, 0.0), (0, 1.02), (0.28, 1.0), (0.32, 0.88)], SN, 'Z', 40); n = 18
    bm = bmesh.new(); Q = np.random.default_rng(1)
    for r in range(9):
        for i in range(n): a = (i + 0.5 * (r % 2)) / n * math.tau; T = Matrix.Translation((0.76 * math.cos(a), 0.76 * math.sin(a), 0.44 + r * 0.235)) @ Matrix.Rotation(a, 4, 'Z'); G = bmesh.ops.create_cube(bm, size=1.0)['verts']; bmesh.ops.scale(bm, vec=(0.20 * Q.uniform(0.95, 1.05), 0.262, 0.228), verts=G); bmesh.ops.transform(bm, matrix=T, verts=G)
    _add(bm, 'courses', SN, 0.018, 2); [box((0.80 * math.cos(a), 0.80 * math.sin(a), 1.55), (0.20, 0.13, 0.42), BK(), 0, (0, 0, a)) for a in (-0.3, math.pi + 0.3, -1.9)]; box((-0.05, -0.86, 0.90), (0.46, 0.18, 1.1), BK(), 0); z = 2.52; lathe((0, 0, z), [(-0.12, 0.84), (0.0, 1.04), (0.10, 1.08), (0.16, 1.04), (0.18, 0.92)], SN, 'Z', 44); o = lathe((0, 0, z + 0.14), [(0, 0.93), (0.18, 0.90), (0.40, 0.78), (0.58, 0.58), (0.70, 0.34), (0.75, 0.14), (0.76, 0.0)], SN, 'Z', 44); s = o.modifiers.new('u', 'SUBSURF'); s.levels = s.render_levels = 1; lathe((0, 0, z + 0.86), [(0, 0.0), (0, 0.18), (0.06, 0.16), (0.10, 0.08), (0.18, 0.08), (0.20, 0.0)], SN, 'Z', 24); blob((0, 0, z + 1.16), 0.15, SN, n=20); ivy([(1.0, 0.3, 0.1), (0.92, 0.35, 0.9), (0.88, 0.45, 1.6), (0.95, 0.5, 2.3)], 6, 0.025, 4, 0.18)
def column(x, y, h, m, r=0.24, broken=False):
    box((x, y, 0.16), (0.68, 0.68, 0.30), m, 0.05); bm = bmesh.new(); n = 40; G = []; from mathutils import noise as mn
    for i in range(13):
        t = i / 12; row = []
        for j in range(n): a = j / n * math.tau; f = r * (1 - 0.12 * t) * (1 - 0.07 * (0.5 + 0.5 * math.cos(a * 14)) ** 2); z = 0.30 + (h - 0.30) * t + (0.20 * mn.noise(V((math.cos(a) * 2, math.sin(a) * 2, x))) if broken and i == 12 else 0); row.append(bm.verts.new((x + f * math.cos(a), y + f * math.sin(a), z)))
        G.append(row)
    for A, B in zip(G, G[1:]): [bm.faces.new((A[j], A[(j + 1) % n], B[(j + 1) % n], B[j])) for j in range(n)]
    bm.faces.new(G[-1]); _add(bm, 'col', m, smooth=True); broken or (box((x, y, h + 0.08), (0.66, 0.66, 0.18), m, 0.04))
def ruins(k):
    SN = rock('oldst2', '#948d7a', 0.40, 1.1); ground(2.6, 2.1, 5, 90); [box((x, y, 0.06), (0.62, 0.56, 0.12), SN, 0.04, (0, 0, 0.04 * ((i * 7) % 5 - 2))) for i, (x, y) in enumerate([(a, b) for a in np.linspace(-1.5, 1.5, 6) for b in np.linspace(-1.2, 0.9, 5) if (a + b * 1.3) % 0.9 > 0.18])]; [column(x, 0.95, 2.1, SN) for x in (-1.65, -0.55, 0.55, 1.65)]; [box((x, 0.95, 2.36), (1.06, 0.52, 0.30), SN, 0.05, (0, 0, 0.02 * i)) for i, x in enumerate((-1.62, -0.55, 0.52))]; [box((x, 0.98, 2.62), (0.52, 0.44, 0.24), SN, 0.05, (0, 0, 0.06 * i)) for i, x in enumerate((-1.75, -1.15, -0.50))]; column(-1.85, -1.05, 1.35, SN, broken=True); column(1.75, -0.95, 0.7, SN, broken=True); o = lathe((0.55, -1.15, 0.30), [(0, 0.0), (0, 0.25), (1.25, 0.22), (1.25, 0.0)], SN, rot=(0, math.pi / 2, 0.35), n=28); box((1.35, 0.15, 0.22), (0.9, 0.42, 0.28), SN, 0.05, (0.2, 0.1, 0.7)); [boulder((x, y, 0.12), (s, s * 0.8, s * 0.7), SN, i) for i, (x, y, s) in enumerate(((2.15, 0.4, 0.28), (-0.9, -1.6, 0.24), (0.1, -1.75, 0.18), (-2.2, 0.1, 0.22), (1.1, -1.7, 0.16)))]
    ivy([(-1.9, 1.0, 2.75), (-1.4, 1.1, 2.76), (-0.8, 0.9, 2.60), (-0.3, 1.0, 2.55), (0.4, 0.9, 2.52), (0.8, 0.75, 2.0), (0.75, 0.7, 1.0), (0.8, 0.6, 0.2)], 1, 0.03, 6, 0.26); ivy([(-1.6, 0.65, 2.3), (-1.7, 0.6, 1.4), (-1.5, 0.55, 0.3)], 2, 0.03, 5, 0.22); R = np.random.default_rng(3); tufts([(R.uniform(-2, 2), R.uniform(-1.6, 1.2), 0.08) for _ in range(44)], 7)
def tower(k):
    SN = rock('oldst', '#8a8474', 0.35, 1.0); ground(1.95, 1.85, 6, 70); R = np.random.default_rng(1); H = 3.3; bm = bmesh.new(); rows = 13
    for r in range(rows):
        t = r / rows; q = 1.42 - 0.42 * min(1, t * 1.25); n = max(12, int(math.tau * q / 0.40))
        for i in range(n): a = (i + 0.5 * (r % 2)) / n * math.tau; T = Matrix.Translation((q * math.cos(a), q * math.sin(a), 0.13 + r * 0.255)) @ Matrix.Rotation(a, 4, 'Z'); G = bmesh.ops.create_cube(bm, size=1.0)['verts']; bmesh.ops.scale(bm, vec=(0.36 * R.uniform(0.92, 1.08), math.tau * q / n * 0.95, 0.245), verts=G); bmesh.ops.transform(bm, matrix=T, verts=G)
    for i in range(22): a = i / 22 * math.tau; T = Matrix.Translation((1.16 * math.cos(a), 1.16 * math.sin(a), H + 0.10)) @ Matrix.Rotation(a, 4, 'Z'); G = bmesh.ops.create_cube(bm, size=1.0)['verts']; bmesh.ops.scale(bm, vec=(0.46, 0.33, 0.30), verts=G); bmesh.ops.transform(bm, matrix=T, verts=G)
    for i in range(11):
        if i == 4: continue
        a = i / 11 * math.tau; T = Matrix.Translation((1.18 * math.cos(a), 1.18 * math.sin(a), H + 0.42)) @ Matrix.Rotation(a, 4, 'Z'); G = bmesh.ops.create_cube(bm, size=1.0)['verts']; bmesh.ops.scale(bm, vec=(0.38, 0.42, 0.40), verts=G); bmesh.ops.transform(bm, matrix=T, verts=G)
    _add(bm, 'tower', SN, 0.03, 2); cyl((0, 0, H - 0.25), 1.0, 0.1, rock('floor', '#5e594c', 0.6, 2.0), 'Z', 30); WD = wood('ladder', '#7a5a36'); [tube([(-0.55 + s * 0.17, -1.95, 0.05), (-0.42 + s * 0.17, -1.32, 2.6)], 0.035, WD, 6) for s in (1, -1)]; [tube([(-0.55 + 0.13 * q - 0.17, -1.95 + 0.63 * q, 0.05 + 2.55 * q), (-0.55 + 0.13 * q + 0.17, -1.95 + 0.63 * q, 0.05 + 2.55 * q)], 0.024, WD, 5) for q in np.linspace(0.06, 0.96, 11)]
    ivy([(1.55, 0.2, 0.1), (1.40, 0.35, 1.1), (1.28, 0.30, 2.2), (1.36, 0.5, 3.2), (1.25, 0.7, 3.65), (0.9, 0.95, 3.7)], 3, 0.03, 6, 0.24); ivy([(0.3, -1.55, 0.1), (0.45, -1.42, 1.0), (0.35, -1.25, 2.0), (0.5, -1.25, 3.0)], 4, 0.03, 5, 0.22); crate((0.3, 0.2, H - 0.08), (0.42, 0.34, 0.26), 0.5)
def log(k):
    BK_ = bark('logb', '#5a4630', '#20160c', 0.30, 1.1); IN = wood('logw', '#8a5c34'); b = Body(); b.chain([(-2.35, 0, 0.42), (-1.0, 0.06, 0.48), (0.5, -0.05, 0.46), (1.75, 0.02, 0.42)], [0.46, 0.44, 0.40, 0.34]); b.chain([(0.45, 0.2, 0.55), (0.75, 0.95, 0.75), (0.80, 1.65, 0.95)], [0.24, 0.17, 0.10]); b.chain([(1.05, -0.2, 0.45), (1.6, -0.9, 0.40), (2.0, -1.5, 0.35)], [0.20, 0.15, 0.08]); b.chain([(-0.9, 0.25, 0.6), (-1.15, 0.8, 0.8), (-1.1, 1.05, 0.95)], [0.16, 0.11, 0.05]); b.chain([(0.75, 0.95, 0.75), (1.15, 1.35, 1.0)], [0.12, 0.05]); b.chain([(1.6, -0.9, 0.4), (2.05, -0.75, 0.6)], [0.11, 0.05]); melt(b.pieces(), BK_, 0.034, 3, 'log', disp=0.16); R = np.random.default_rng(2)
    for x0, s in ((-2.45, -1), (1.90, 1)):
        for i in range(46): a = R.random() * math.tau; q = 0.40 * math.sqrt(R.random()) * (1 if s < 0 else 0.8); o = V((x0 - s * 0.25, q * math.cos(a), 0.43 + q * math.sin(a))); L = R.uniform(0.25, 0.75); limb([o, o + V((s * L * 0.6, R.normal(0, 0.03), R.normal(0, 0.03))), o + V((s * L, R.normal(0, 0.06), R.normal(0, 0.05)))], [0.07, 0.05, 0.0], IN, 6, 1, round_=False)
    tufts([(x, y, 0.88 - 0.8 * y * y) for x, y in zip(R.uniform(-2.0, 1.5, 34), R.normal(0, 0.16, 34))], 3, 0.7); ivy([(-1.9, -0.2, 0.86), (-1.2, 0.15, 0.94), (-0.4, -0.15, 0.90), (0.3, 0.10, 0.90), (0.75, 0.75, 0.95)], 2, 0.025, 4, 0.18); tufts([(R.uniform(-2.2, 1.8), R.choice([-0.62, 0.62]) + R.normal(0, 0.1), 0.02) for _ in range(20)], 8)
def boulders(k):
    SN = rock('bould', '#7c7a74', 0.55, 0.75, light=1.35); ground(2.15, 1.95, 9, 60); [boulder(c, r, SN, i, 16) for i, (c, r) in enumerate((((-0.15, 0.15, 0.85), (1.25, 1.10, 1.25)), ((0.95, -0.55, 0.50), (0.78, 0.70, 0.72)), ((-1.15, -0.85, 0.30), (0.55, 0.48, 0.42)), ((0.05, -1.25, 0.24), (0.42, 0.38, 0.34)), ((1.45, 0.55, 0.28), (0.45, 0.42, 0.40)), ((-1.55, 0.45, 0.22), (0.36, 0.34, 0.30)), ((0.75, -1.45, 0.15), (0.26, 0.22, 0.2))))]; R = np.random.default_rng(3); tufts([(R.uniform(-1.2, 0.9), R.uniform(-0.9, 1.0), 1.6) for _ in range(0)], 4)
def prop(k):
    """What the army left about: a picket fence, drums, a sandbag wall, crates, a tent."""
    R = np.random.default_rng(4); DR = lambda c: paint('drum' + c, {'g': '#4c5a34', 'r': '#7a2418'}[c], '#2a3020', '#9a9a80', grime=0.8, wear=1.2)
    if k == 'barrier':
        WD = wood('fence', '#6e4a30'); [box((x, 0, 0.55), (0.17, 0.17, 1.25), WD, 0.02) for x in (-2.4, 0.0, 2.4)]; [box((0, 0.07, z), (4.9, 0.07, 0.12), WD, 0.01) for z in (0.35, 0.85)]; [box((x, -0.03, 0.55 + 0.05 * R.normal()), (0.17, 0.06, 1.15 + 0.12 * R.normal()), WD, 0.01, (0.05 * R.normal(), 0.04 * R.normal(), 0)) for x in np.linspace(-2.18, 2.18, 19) if abs(x) > 0.12]; tufts([(x, R.normal(0, 0.12), 0) for x in np.linspace(-2.4, 2.4, 15)], 2)
    elif k == 'fuel': [barrel_((x, y, 0), 0.40, 1.15, DR(c)) for x, y, c in ((-0.95, 0.55, 'g'), (-0.05, 0.65, 'g'), (0.90, 0.60, 'r'), (-0.60, -0.28, 'g'), (0.32, -0.25, 'g'))]; lathe((0.95, -0.72, 0.40), [(0, 0.0), (0, 0.40), (0.38, 0.40), (0.40, 0.43), (0.44, 0.40), (0.76, 0.40), (0.78, 0.43), (0.82, 0.40), (1.15, 0.40), (1.15, 0.0)], DR('g'), rot=(0, math.pi / 2, -0.5), n=26)
    elif k == 'sandbags': sandbags([(-1.65 + 0.66 * i + 0.33 * (r % 2), 0.05 * R.normal(), 0.17 + 0.31 * r, math.pi / 2 + 0.05 * R.normal()) for r in range(4) for i in range(6 - r % 2 - (r > 2))] + [(-1.65 + 0.66 * i, 0.42, 0.17, math.pi / 2 + 0.05 * R.normal()) for i in range(6)] + [(-1.3 + 0.66 * i, 0.38, 0.48, math.pi / 2) for i in range(5)], '#8f7a54', 1.15)
    elif k == 'supply': woodbox((-0.75, 0.70, 0.40), (0.85, 0.80, 0.75), 0.25, wood('crwood', '#8a6338')); woodbox((-0.90, -0.20, 0.36), (0.80, 0.70, 0.68), -0.3); woodbox((0.20, 0.45, 0.42), (0.90, 0.80, 0.80), 0.1); [box((x, y, z), (w, d, 0.05), wood('crwood', '#8a6338'), 0.01, (0, 0, a)) for x, y, z, w, d, a in ((-0.75, 0.70, 0.79, 0.88, 0.82, 0.25), (0.20, 0.45, 0.84, 0.92, 0.82, 0.1))]; crate((0.25, -0.55, 0.30), (0.95, 0.62, 0.56), 0.15); barrel_((1.25, 0.35, 0), 0.38, 1.1, DR('g')); barrel_((-1.55, -0.85, 0), 0.38, 1.1, DR('g')); crate((0.25, 0.45, 1.02), (0.55, 0.42, 0.30), 0.5)
    else: # tent
        CV = cloth('canvas', '#6b6c45', (('#585a38', 1.0),), 0.9, 3.0); WD = wood('pole', '#6a4c30'); bm = bmesh.new(); nu, nv = 25, 21; G = []
        for i in range(nu):
            x = -2.1 + 4.2 * i / (nu - 1); row = []
            for j in range(nv): t = j / (nv - 1) * 2 - 1; y = 1.75 * t; z = 2.15 * (1 - abs(t)) ** 1.04; sag = 0.10 * math.sin(math.pi * i / (nu - 1)) * (1 - abs(t)) + 0.07 * math.sin(math.pi * abs(t)) * (1 - abs(x) / 3); row.append(bm.verts.new((x, y * (1 - 0.05 * math.sin(abs(t) * 3.14)), max(0.02, z - sag))))
            G.append(row)
        for A, B in zip(G, G[1:]): [bm.faces.new((A[j], A[j + 1], B[j + 1], B[j])) for j in range(nv - 1)]
        o = _add(bm, 'tent', CV, smooth=True); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = 0.03; o['smooth'] = False; box((0, 0, 2.12), (4.6, 0.09, 0.09), WD, 0.02); [limb([(x, 0, 2.3), (x, 0, 0)], [0.05, 0.05], WD, 8, 1) for x in (-2.15, 2.15)]; [tube([(x, y * 0.8, 0.55), (x * 1.04, y * 1.35, 0.02)], 0.012, cloth('rope', '#b8a888'), 4) for x in (-1.9, 0, 1.9) for y in (1.7, -1.7)]; [spike((x * 1.04, y * 1.35, 0.14), (x * 1.04, y * 1.33, -0.02), 0.05, WD) for x in (-1.9, 0, 1.9) for y in (1.7, -1.7)]; box((2.5, -0.2, 0.05), (0.7, 1.3, 0.05), leather('mat', '#4a4030'), 0.02); crate((2.55, 1.0, 0.24), (0.55, 0.42, 0.42), 0.2); [plate([(2.12, 0, 2.05), (2.12, s * 1.6, 0.1), (2.35, s * 1.75, 0.1), (2.28, s * 0.3, 1.7)][::s], 0.02, CV, 0) for s in (1, -1)]
def build(key, pose):
    if key.startswith('prop_'): fresh(); prop(key[5:]); return parts.OBJ
    fresh(); {'vine_wall': vwall, 'hive_nest': nest, 'env_bunker': bunker_, 'env_garita': garita, 'env_ruins': ruins, 'env_watchtower': tower, 'obs_log': log, 'obs_rock': boulders}[key](pose); return parts.OBJ
