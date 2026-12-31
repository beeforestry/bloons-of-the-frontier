"""What people built, from above: gun turrets (foot + turning head, as the plants), towers, the base's own buildings, bee boxes, bananas, building pads.
Nothing here turns but the heads: front = -Y (down the screen). Original work, no third-party meshes, textures or photos."""
from flora import *
from parts import _add
from monkeys import sandbags, coin
REAL = True; W, MID = 6.4, -0.1
STILL = [0]; TURNS = ('autoturret', 'rail', 'flak')
class _NH(dict):
    def get(s, k, d=None): k = str(k); return None if k.endswith('_head') else (STILL if k.rsplit('_', 1)[0] in KIND or k in KIND else d)
NH = _NH(); V3 = V
OD = lambda: paint('od', '#5c6838', '#414c2a', '#8b8d70', panel=0.62, grime=0.30, wear=0.6)
GY = lambda: paint('gy', '#6a6e70', '#4a4e52', '#9a9ea2', panel=0.62, grime=0.30, wear=0.6)
DK = lambda: paint('dkp', '#43474a', '#2c2f32', '#7a7e82', panel=0.55, grime=0.30, wear=0.7)
YL = lambda: paint('yl', '#b8862a', '#6a4a14', '#d8b060', grime=0.5, wear=0.9)
GM = lambda: steel('gunm', '#50565c', 0.36)
ST = lambda: steel('steel', '#8a9096', 0.34)
BK = lambda: plain('black', '#0d0e10', 0.7)
CC = lambda: rock('concrete', '#8d8a82', 0.0, 1.4, light=1.25)
BL = lambda: paint('blue', '#35538a', '#22375c', '#7088b0', grime=0.6, wear=0.9)
LAMP = lambda n='lampw', a='#ffd890', b='#fffbe8', s=2.6: glow(n, a, b, s * 0.6, True)
CY = lambda s=2.8: glow('cyan', '#1ec8ff', '#e8fcff', s)
RD = lambda: glow('redl', '#ff2a14', '#ffd0b0', 2.6)
FP = False # True for the first-person models (solid.py)
def octo(r, ch=0.4142, wy=None): wy = wy or r; k = 1 - ch * 2 / 2 * 1.4142; return [(r, -wy * ch), (r, wy * ch), (r * ch, wy), (-r * ch, wy), (-r, wy * ch), (-r, -wy * ch), (-r * ch, -wy), (r * ch, -wy)]
def chamf(w, d, c): return [(w, -d + c), (w, d - c), (w - c, d), (-w + c, d), (-w, d - c), (-w, -d + c), (-w + c, -d), (w - c, -d)]
def hazard(c, s, n=6, axis='X', rot=(0, 0, 0)):
    """A yellow plate with black slanted bars."""
    box(c, s, YL(), 0.01, rot); R = Matrix.Rotation(rot[2], 3, 'Z')
    for i in range(n):
        t = (i + 0.5) / n - 0.5; o = V((t * s[0], 0, 0)) if axis == 'X' else V((0, t * s[1], 0)); q = (s[0] / n * 0.5, s[1] * 1.02, s[2] * 1.03) if axis == 'X' else (s[0] * 1.02, s[1] / n * 0.5, s[2] * 1.03); box(V(c) + R @ o, q, plain('hzk', '#17181a', 0.7), 0.0, (rot[0], rot[1], rot[2] + 0.0))
def ring(c, r, t, m, n=36, sq=1.0): limb([V(c) + V((r * math.cos(a), r * sq * math.sin(a), 0)) for a in np.linspace(0, math.tau, n + 1)], [t] * (n + 1), m, 10, 1)
def mast(p, h, w=0.12, m=None, lamp=True, taper=0.5):
    """A lattice mast."""
    m = m or ST(); p = V(p); n = max(3, int(h / 0.28)); C = lambda k, t: p + V((w * (1 - (1 - taper) * t) * (1 if k in (0, 3) else -1), w * (1 - (1 - taper) * t) * (1 if k < 2 else -1), h * t))
    for k in range(4): tube([C(k, 0), C(k, 1)], 0.017, m, 6)
    for i in range(n):
        a, b = i / n, (i + 1) / n
        for k in range(4): tube([C(k, a), C((k + 1) % 4, b)], 0.010, m, 4); tube([C(k, b), C((k + 1) % 4, b)], 0.010, m, 4)
    lamp and blob(p + V((0, 0, h + 0.05)), 0.055, RD(), n=10)
def dish(c, r, d, m=None):
    m = m or plain('dish', '#b9bbb6', 0.45); d = V(d).normalized(); q = d.to_track_quat('Z', 'Y').to_euler(); lathe(c, [(0.0, 0.0), (0.03 * r, 0.35 * r), (0.13 * r, 0.7 * r), (0.30 * r, r), (0.33 * r, r), (0.17 * r, 0.7 * r), (0.07 * r, 0.35 * r), (0.04 * r, 0.0)], m, n=36, rot=q); c = V(c); s = d.orthogonal().normalized(); t = d.cross(s); f = c + d * 0.62 * r; [tube([c + (s * math.cos(a) + t * math.sin(a)) * r * 0.86 + d * 0.24 * r, f], 0.016 * r + 0.006, GM(), 5) for a in (0.5, 2.6, 4.7)]; blob(f, 0.07 * r + 0.01, GM(), n=10); [limb([c + (s * math.cos(a) + t * math.sin(a)) * r * k + d * r * (0.32 * k ** 2 + 0.015) for k in (0.1, 0.5, 0.98)], [0.010] * 3, plain('dishrib', '#8a8c88', 0.5), 5, 2) for a in np.linspace(0, math.tau, 13)[:-1]]
def crate(c, s, a=0.0, m=None, straps=True, trim=None):
    m = m or paint('crate', '#566040', '#3a4230', '#8b8d70', grime=0.6, wear=0.9); w, d, h = s; c = V(c); box(c, s, m, 0.025, (0, 0, a)); R = Matrix.Rotation(a, 3, 'Z'); tr = trim or GM()
    if straps: [box(c + R @ V((k * w * 0.30, 0, 0)), (w * 0.07, d * 1.03, h * 1.03), tr, 0.006, (0, 0, a)) for k in (1, -1)]; [box(c + R @ V((0, k * d * 0.485, h * 0.49)), (w * 1.02, d * 0.06, 0.03), m, 0.006, (0, 0, a)) for k in (1, -1)]; box(c + V((0, 0, h * 0.5)), (w * 0.34, d * 0.34, 0.03), tr, 0.01, (0, 0, a))
def woodbox(c, s, a=0.0, m=None, fill=None):
    m = m or wood('crwood', '#8a6338'); w, d, h = s; c = V(c); R = Matrix.Rotation(a, 3, 'Z'); n = 3
    for k in (1, -1):
        for i in range(n): z = -h / 2 + (i + 0.5) * h / n; box(c + R @ V((0, k * d / 2, z)), (w, 0.04, h / n * 0.90), m, 0.008, (0, 0, a)); box(c + R @ V((k * w / 2, 0, z)), (0.04, d, h / n * 0.90), m, 0.008, (0, 0, a))
        for j in (1, -1): box(c + R @ V((k * w / 2 * 0.94, j * d / 2 * 0.94, 0)), (0.09, 0.09, h * 1.05), m, 0.01, (0, 0, a))
    box(c + V((0, 0, -h * 0.4)), (w * 0.96, d * 0.96, 0.04), m, 0, (0, 0, a)); fill and fill(c + V((0, 0, h * 0.30)), w, d, a)
def barrel_(c, r=0.15, h=0.42, m=None): m = m or paint('drum', '#4f5a44', '#333c30', '#8b8d70', grime=0.7, wear=1.0); lathe(c, [(0, 0.0), (0, r), (h * 0.32, r), (h * 0.34, r * 1.06), (h * 0.37, r), (h * 0.65, r), (h * 0.67, r * 1.06), (h * 0.70, r), (h, r), (h, r * 0.90), (h - 0.025, r * 0.88), (h - 0.025, 0.0)], m, 'Z', 22); blob(V(c) + V((r * 0.45, 0, h - 0.02)), (0.03, 0.03, 0.015), GM(), n=8)
def bananas(c, w, d, a=0.0, n=13, s=1.0, seed=0):
    BN = parts._MATS.get('banana') or _banana(); R = np.random.default_rng(seed + 1); c = V(c)
    for b in range(max(1, n // 6)):
        o = c + V((R.uniform(-0.24, 0.24) * w, R.uniform(-0.24, 0.24) * d, R.uniform(0.02, 0.10))); h0 = R.random() * math.tau
        for i in range(6): h = h0 + (i - 2.5) * 0.24; u = V((math.cos(h), math.sin(h), 0)); v = V((-math.sin(h0), math.cos(h0), 0)) * (i - 2.5) * 0.045 * s; L = 0.34 * s; limb([o + v - u * L * 0.5 + V((0, 0, 0.02)), o + v - u * L * 0.36 + V((0, 0, 0.09 * s)), o + v + V((0, 0, 0.15 * s)), o + v + u * L * 0.38 + V((0, 0, 0.09 * s)), o + v + u * L * 0.52 + V((0, 0, 0.0))], [0.018 * s, 0.038 * s, 0.052 * s, 0.040 * s, 0.012 * s], BN, 7, 3)
def _banana(): t = NT('banana'); b = lin('#d6b014'); c = t.mix(t.ramp(t.noise(5, 5), 0.4, 0.7), b, lin('#b89a12')); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(20, 5, 0.7), 0.60, 0.66), 0.8), c, lin('#4a2c10')); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.2), 0.2, 0.95)), 0.8), c, lin('#2a1804')); m = t.done(c, 0.42, 0, (), coat=0.2, sss=0.05); parts._MATS['banana'] = m; return m
def crane(p, m, L=1.5, a=0.0, h=1.1, load=None, lift=0.30):
    """A small yellow crane: foot, cab, lattice jib, rope and hook. a = the way it points."""
    p = V(p); d = V((math.cos(a), math.sin(a), 0)); lathe(p, [(0, 0.0), (0, 0.30), (0.12, 0.28), (0.14, 0.18), (h * 0.55, 0.15), (h * 0.55, 0.0)], GM(), 'Z', 18); q = p + V((0, 0, h * 0.7)); box(q, (0.52, 0.36, 0.34), m, 0.05, (0, 0, a)); box(q - d * 0.36, (0.24, 0.40, 0.26), GM(), 0.04, (0, 0, a)); s = V((-d.y, d.x, 0)); tip = q + d * L + V((0, 0, L * lift))
    A = [q + d * 0.15 + s * k * 0.10 + V((0, 0, z)) for k in (1, -1) for z in (0.16, -0.04)]; B = [tip + s * k * 0.035 + V((0, 0, z * 0.4)) for k in (1, -1) for z in (0.10, -0.06)]; [tube([x, y], 0.024, m, 6) for x, y in zip(A, B)]; n = max(4, int(L / 0.18))
    for i in range(n):
        for x, y in ((0, 2), (1, 3), (0, 1), (2, 3)): tube([A[x].lerp(B[x], i / n), A[y].lerp(B[y], (i + 1) / n)], 0.013, m, 4)
    hk = V((tip.x, tip.y, load if load else p.z + 0.55)); tube([tip, hk], 0.012, BK(), 4); blob(hk, (0.05, 0.05, 0.08), GM(), n=8); return hk
def flag(p, h, col, w=0.62, d=(1, 0.25, 0), sign=None):
    p = V(p); tube([p, p + V((0, 0, h))], 0.022, ST(), 8); blob(p + V((0, 0, h)), 0.035, gold('brass'), n=8); d = V(d).normalized(); s = V((-d.y, d.x, 0)); vs, fs = [], []; nu, nv = 14, 7
    for i in range(nu + 1):
        for j in range(nv + 1): u, v = i / nu, j / nv; vs.append(p + V((0, 0, h - 0.05 - v * w * 0.34)) + d * u * w * (1 - 0.06 * v) + s * (0.09 * u ** 0.6 * math.sin(u * 7 + v * 1.4)) + V((0, 0, -0.16 * u * u)) - s * v * w * 0.50)
    for i in range(nu):
        for j in range(nv): a = i * (nv + 1) + j; fs.append((a, a + 1, a + nv + 2, a + nv + 1))
    me = bpy.data.meshes.new('flag'); me.from_pydata(vs, [], fs); me.materials.append(cloth('flag' + col, col, None, 0.4)); [setattr(q, 'use_smooth', True) for q in me.polygons]; o = bpy.data.objects.new('flag', me); bpy.context.collection.objects.link(o); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = 0.01; o['part'] = parts._part[0]; o['mirror'] = False; o['smooth'] = False; parts.OBJ.append(o)
    if sign: sign(p + d * w * 0.5 + V((0, 0, h - 0.05 - w * 0.17)) - s * w * 0.25, d, -s)
def bags(w, d, rows=3, gap=0.75, inset=0.0, s=1.0, seed=0):
    """A sandbag wall round a building, open in front (at -Y) for the door."""
    L = []; st = 0.50 * s; R = np.random.default_rng(seed)
    for r in range(rows):
        k = r * 0.05 * s + inset; w_, d_ = w - k, d - k; z = 0.14 * s + r * 0.27 * s; P = [(-w_, -d_), (-w_, d_), (w_, d_), (w_, -d_)]; segs = [((-gap - 0.05 * r, -d_), P[0]), (P[0], P[1]), (P[1], P[2]), (P[2], P[3]), (P[3], (gap + 0.05 * r, -d_))]
        for (x0, y0), (x1, y1) in segs:
            D = math.hypot(x1 - x0, y1 - y0); n = max(1, int(D / st)); a = math.atan2(y1 - y0, x1 - x0) - math.pi / 2
            for i in range(n): t = (i + (0.5 if r % 2 == 0 else 0.15) + 0.1 * R.uniform(-1, 1)) / n; L.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z, a + R.uniform(-0.09, 0.09)))
    sandbags(L, '#8f7a54', s)
def slab(w, d, h=0.12, ch=0.35, m=None): loft([(0, chamf(w, d, ch)), (h, chamf(w - 0.04, d - 0.04, ch))], m or CC(), 0.03)
def bunker(w, d, h, m, slope=0.22, ch=0.34, z=0.0, seams=True, slits=True, deck=None):
    """An armoured blockhouse: straight walls, sloped shoulders, a panelled roof."""
    loft([(z, chamf(w, d, ch)), (z + h * 0.66, chamf(w, d, ch)), (z + h, chamf(w - slope, d - slope, ch * 0.9))], m, 0.045); t = z + h; w2, d2 = w - slope, d - slope
    if seams: [box((x, 0, t + 0.012), (0.03, d2 * 1.9, 0.03), GM(), 0) for x in (-w2 * 0.5, 0, w2 * 0.5)]; box((0, d2 * 0.1, t + 0.012), (w2 * 1.9, 0.03, 0.03), GM(), 0); bolts([(x, y, t + 0.01) for x in np.linspace(-w2 * 0.88, w2 * 0.88, 9) for y in (-d2 * 0.9, d2 * 0.9)], ST(), 0.022, 0.03, 'Z')
    for k in (1, -1): [box((k * (w - 0.03), y, z + h * 0.33), (0.12, 0.10, h * 0.62), m, 0.02) for y in (-d * 0.45, d * 0.45)]
    [box((x, -d + 0.03, z + h * 0.33), (0.10, 0.12, h * 0.62), m, 0.02) for x in (-w * 0.62, w * 0.62)]
    if slits: [box((x, -d - 0.005, z + h * 0.46), (w * 0.34, 0.05, 0.09), BK(), 0) for x in (-w * 0.36, w * 0.36)]
    return t, w2, d2
def door(y, w=0.5, h=0.62, lit=None, haz=False):
    box((0, y, h / 2), (w + 0.16, 0.12, h + 0.10), GM(), 0.03); box((0, y - 0.05, h / 2 - 0.02), (w, 0.06, h - 0.04), lit or BK(), 0)
    if haz: [hazard((k * (w / 2 + 0.16), y - 0.03, h / 2), (0.14, 0.12, h), 1, 'X') for k in (1, -1)]
def flood(p, d, r=0.12): p = V(p); d = V(d).normalized(); q = d.to_track_quat('Z', 'Y').to_euler(); box(p, (r * 2.4, r * 1.8, 0.12), GM(), 0.02, q); box(p + d * 0.065, (r * 2.1, r * 1.5, 0.02), LAMP(), 0, q); tube([p, p - V((0, 0, 0.2))], 0.03, GM(), 6)
def vent(c, s=0.34, a=0.0, m=None): box(c, (s, s * 0.8, 0.10), m or GM(), 0.02, (0, 0, a)); R = Matrix.Rotation(a, 3, 'Z'); [box(V(c) + R @ V((0, (i - 2) * s * 0.14, 0.055)), (s * 0.84, s * 0.05, 0.03), BK(), 0, (0.5, 0, a)) for i in range(5)]
def rail_(P, h=0.22, m=None): m = m or ST(); P = [V(p) for p in P]; [tube([p + V((0, 0, z)) for p in P], 0.012, m, 5) for z in (h, h * 0.5)]; [tube([p, p + V((0, 0, h))], 0.014, m, 5) for a, b in zip(P, P[1:]) for p in [a.lerp(b, t) for t in np.linspace(0, 1, max(2, int((b - a).length / 0.32)))]]
def wires(S, r, m, name='wires'):
    """Many thin straight wires as one mesh."""
    vs, fs = [], []
    for a, b in S:
        a, b = V(a), V(b); d = b - a
        if d.length < 1e-4: continue
        u = d.orthogonal().normalized() * r; w = d.normalized().cross(u); k = len(vs); vs += [p + u * math.cos(q) + w * math.sin(q) for p in (a, b) for q in (0, 2.094, 4.189)]; fs += [(k + i, k + (i + 1) % 3, k + 3 + (i + 1) % 3, k + 3 + i) for i in range(3)]
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.materials.append(m); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o['part'] = parts._part[0]; o['mirror'] = False; o['smooth'] = False; parts.OBJ.append(o); return o
def mesh(P, h, m=None):
    """Chain link fence along P."""
    m = m or steel('wire', '#a0a4a6', 0.4); P = [V(p) for p in P]; S = []; g = 0.085; up = V((0, 0, 1))
    for a, b in zip(P, P[1:]):
        L = (b - a).length; u = (b - a) / L; n = int((L + h) / g)
        for i in range(n + 1): # slanted both ways, cut at the ends
            x0, x1 = i * g - h, i * g; z0, z1 = 0.0, h
            if x0 < 0: z0 = -x0; x0 = 0.0
            if x1 > L: z1 = h - (x1 - L); x1 = L
            if z1 > z0: S += [(a + u * x0 + up * z0, a + u * x1 + up * z1), (a + u * (L - x0) + up * z0, a + u * (L - x1) + up * z1)]
        tube([a + up * h, b + up * h], 0.016, m, 6); [tube([p, p + up * h * 1.08], 0.024, m, 6) for p in [a.lerp(b, t) for t in np.linspace(0, 1, max(2, int(L / 0.7) + 1))]]
    wires(S, 0.0045, m, 'fence')
def jersey(x, y, a=0.0): prof = [(-0.13, 0), (0.13, 0), (0.12, 0.08), (0.055, 0.20), (0.045, 0.40), (-0.045, 0.40), (-0.055, 0.20), (-0.12, 0.08)]; o = prism(prof, -0.30, 0.30, CC(), 0.015); o.matrix_world = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(a, 4, 'Z')
# ------------------------------------------------------------------ turrets
def foot(look):
    A = OD() if look < 2 else DK(); G = GY(); r = 1.42
    loft([(0, octo(r)), (0.16, octo(r)), (0.52, octo(r * 0.90)), (0.62, octo(r * 0.80))], A, 0.04)
    for i in range(8):
        a = (i + 0.5) / 8 * math.tau; u = V((math.cos(a), math.sin(a), 0)); b = i / 8 * math.tau; q = V((math.cos(b), math.sin(b), 0))
        if i % 2 == 0: box(u * r * 0.66 + V((0, 0, 0.63)), (r * 0.42, r * 0.44, 0.05), G, 0.03, (0, 0, a)); bolts([u * r * 0.66 + Matrix.Rotation(a, 3, 'Z') @ V((x, y, 0.665)) for x in (-0.23, 0.23) for y in (-0.24, 0.24)], ST(), 0.03, 0.03, 'Z')
        if look: box(q * r * 0.93 + V((0, 0, 0.26)), (0.34, 0.62 if look == 1 else 0.70, 0.46), G if look == 1 else DK(), 0.05, (0, 0, b)); vent(q * r * 0.94 + V((0, 0, 0.50)), 0.26, b + math.pi / 2)
        if look == 2 and i % 2: hazard(u * r * 0.72 + V((0, 0, 0.64)), (0.17, 0.56, 0.04), 5, 'Y', (0, 0, a))
    lathe((0, 0, 0.58), [(0, 0.0), (0, 0.70), (0.10, 0.68), (0.14, 0.62), (0.14, 0.50), (0.02, 0.48), (0.02, 0.0)], YL() if look == 2 else GM(), 'Z', 40); lathe((0, 0, 0.60), [(0.0, 0.0), (0.06, 0.47), (0.0, 0.0)], BK(), 'Z', 30); bolts([(0.58 * math.cos(a), 0.58 * math.sin(a), 0.735) for a in np.linspace(0, math.tau, 13)[:-1]], ST(), 0.032, 0.035, 'Z')
    look == 0 and box((0, -r * 0.62, 0.64), (0.62, 0.36, 0.04), BL(), 0.02)
    if FP: # what somebody beside it sees and the map never shows: the skirt's grilles, corner blocks, feet and bolts
        for i in range(8):
            a = (i + 0.5) / 8 * math.tau; u = V((math.cos(a), math.sin(a), 0)); b = i / 8 * math.tau; q = V((math.cos(b), math.sin(b), 0)); R = Matrix.Rotation(b, 3, 'Z')
            box(u * (r * 1.09) + V((0, 0, 0.05)), (0.42, 0.36, 0.09), GM(), 0.03, (0, 0, a)); bolts([u * (r * 1.20) + Matrix.Rotation(a, 3, 'Z') @ V((0, y, 0.10)) for y in (-0.10, 0.10)], ST(), 0.028, 0.03, 'Z')
            box(u * r * 1.035 + V((0, 0, 0.30)), (0.13, 0.20, 0.44), A, 0.03, (0, -0.34, a)); [box(u * (r * 1.035 + 0.062 - 0.35 * (z - 0.30)) + V((0, 0, z + 0.02)), (0.02, 0.205, 0.085), YL() if j % 2 == 0 else BK(), 0, (0, -0.34, a)) for j, z in enumerate((0.16, 0.25, 0.34, 0.43))]
            if not look and i % 2:
                box(q * r * 0.962 + V((0, 0, 0.30)), (0.07, 0.62, 0.34), G, 0.03, (0, -0.36, b)); [box(q * (r * 0.962 + 0.038 - 0.36 * z) + R @ V((0, 0, 0)) + V((0, 0, 0.30 + z)), (0.03, 0.46, 0.026), BK(), 0, (0, -0.36, b)) for z in (-0.10, -0.05, 0.0, 0.05, 0.10)]; bolts([q * r * 0.962 + R @ V((0.03 - 0.36 * z, y, 0)) + V((0, 0, 0.30 + z)) for y in (-0.27, 0.27) for z in (-0.13, 0.13)], ST(), 0.022, 0.05, 'Z')
            elif not look: box(q * r * 0.955 + V((0, 0, 0.30)), (0.05, 0.58, 0.30), A, 0.02, (0, -0.36, b)); [box(q * (r * 0.962 + 0.06) + R @ V((-0.03, y, 0)) + V((0, 0, 0.32)), (0.05, 0.035, 0.12), ST(), 0.012, (0, -0.36, b)) for y in (-0.16, 0.16)]
def gunbarrel(y, z, x0, L, r, m, brake=True, sleeve=True): lathe((x0, y, z), [(0, 0.0), (0, r * 2.0), (0.16, r * 2.0), (0.18, r * 1.5), (0.42, r * 1.45), (0.46, r), (L - 0.26, r * 0.92), (L - 0.25, r * (1.6 if brake else 1.2)), (L, r * (1.6 if brake else 1.2)), (L, r * 0.6), (L - 0.12, r * 0.55), (L - 0.12, 0.0)], m, 'X', 20); brake and [box((x0 + L - 0.13, y, z), (0.05, r * 3.3, r * 0.9), BK(), 0), box((x0 + L - 0.06, y, z), (0.03, r * 3.3, r * 0.9), BK(), 0)]
def head(kind, look, pose):
    z = 1.12; G = GM()
    if kind == 'rail':
        A = GY() if look < 2 else DK(); C = CY(); lathe((0, 0, 0.70), [(0, 0.0), (0, 0.52), (0.22, 0.46), (0.22, 0.0)], G, 'Z', 28); loft([(0.85, chamf(0.86, 0.50, 0.26)), (1.12, chamf(0.94, 0.62, 0.30)), (1.36, chamf(0.72, 0.40, 0.22))], A, 0.04, loc=(-0.12, 0, 0)); box((-0.45, 0, 1.40), (0.50, 0.34, 0.10), A, 0.03); vent((-0.50, 0, 1.45), 0.26, math.pi / 2)
        for k in (1, -1): plate([(0.70, k * 0.13, 1.30), (2.42, k * 0.15, 1.26), (2.50, k * 0.24, 1.20), (0.60, k * 0.42, 1.24)][::k], 0.12, A, 0.02); box((1.60, k * 0.21, 1.10), (1.75, 0.10, 0.16), G, 0.03); box((2.40, k * 0.22, 1.12), (0.18, 0.18, 0.26), A, 0.03)
        n = (6, 9, 12)[look]; cyl((1.55, 0, 1.10), 0.085, 1.6, C, n=16); [ring_x(x, 1.10, 0.125, 0.028, G) for x in np.linspace(0.95, 2.25, n)]
        if look: [(lathe((-0.62, k * 0.84, 1.12), [(0, 0.0), (0.03, 0.12), (0.12, 0.21), (0.85, 0.21), (0.94, 0.12), (0.97, 0.0)], A if look == 1 else DK(), 'X', 22), [ring_x(x, 1.12, 0.215, 0.02, YL() if look == 2 else G, k * 0.84) for x in (-0.44, -0.14, 0.18)], box((-0.15, k * 0.62, 1.10), (0.3, 0.22, 0.12), G, 0.02), box((-0.14, k * 0.84, 1.335), (0.42, 0.05, 0.02), C, 0)) for k in (1, -1)]
        if look == 2: lathe((0.12, 0, 1.33), [(0, 0.34), (0.10, 0.33), (0.11, 0.27), (0.04, 0.25), (0, 0.34)], YL(), 'Z', 30); blob((0.12, 0, 1.38), (0.25, 0.25, 0.12), CY(3.2), n=22); [plate([(-0.95, k * 0.18, 1.33), (-0.5, k * 0.40, 1.33), (0.35, k * 0.42, 1.31), (0.35, k * 0.36, 1.33), (-0.48, k * 0.33, 1.35), (-0.92, k * 0.12, 1.35)][::k], 0.03, YL(), 0.01) for k in (1, -1)]
        else: box((0.18, 0, 1.38), (0.36, 0.22, 0.06), G, 0.02); box((0.18, 0, 1.415), (0.26, 0.06, 0.02), C, 0)
        return
    A = {('autoturret', 0): OD, ('autoturret', 1): OD, ('autoturret', 2): DK, ('flak', 0): OD, ('flak', 1): GY, ('flak', 2): DK}[kind, look](); two = look == 2 or (kind == 'flak' and look == 1); b = 0.86
    lathe((0, 0, 0.68), [(0, 0.0), (0, 0.66), (0.16, 0.62), (0.16, 0.0)], G, 'Z', 32); loft([(0.80, octo(b * 0.94)), (1.08, octo(b)), (1.36, octo(b * 0.80)), (1.52, octo(b * 0.52))], A, 0.05, loc=(-0.14, 0, 0)); box((0.62, 0, 1.12), (0.46, 0.86 if two else 0.60, 0.46), A, 0.06); lathe((0.78, 0, 1.14), [(0, 0.0), (0, 0.24), (0.14, 0.22), (0.14, 0.0)], G, 'X', 20)
    for k in (1, -1): box((-0.10, k * 0.80, 1.10), (0.72, 0.22, 0.40), A, 0.06); box((-0.10, k * 0.80, 1.31), (0.44, 0.13, 0.03), G, 0.01)
    lathe((-0.34, 0.24, 1.46), [(0, 0.0), (0, 0.21), (0.05, 0.21), (0.09, 0.15), (0.10, 0.0)], G, 'Z', 24); box((-0.30, -0.34, 1.44), (0.36, 0.22, 0.08), A, 0.02, (0.25, 0, 0)); bolts([(-0.14 + 0.62 * math.cos(a), 0.62 * math.sin(a), 1.42) for a in np.linspace(0, math.tau, 17)[:-1]], ST(), 0.022, 0.05, 'Z'); L = {'autoturret': 1.55, 'flak': 1.75}[kind]; r = 0.075 if kind == 'autoturret' else 0.088
    if two: [gunbarrel(k * 0.25, 1.15, 0.80, L, r, G) for k in (1, -1)]; box((0.75, 0, 1.36), (0.40, 0.14, 0.12), G, 0.02)
    else: gunbarrel(0, 1.15, 0.80, L, r * 1.15, G, look > 0)
    if look == 1 and kind == 'autoturret': [box((0.42 + 0.0 * i, -0.40 - 0.085 * i, 1.34 - 0.03 * i * i), (0.20, 0.07, 0.06), gold('brassbelt', '#a88436'), 0.01) for i in range(6)]; box((-0.05, -0.92, 1.18), (0.62, 0.34, 0.44), OD(), 0.05); box((0.10, 0, 1.56), (0.34, 0.20, 0.12), G, 0.03)
    if kind == 'flak': [lathe((0.92, k * 0.25, 1.15), [(0, 0.17), (0.34, 0.17), (0.36, 0.14)], G, 'X', 18) for k in ((1, -1) if two else ())]
    if look == 2:
        [box((x, y, 1.40), (0.30, 0.05, 0.03), YL(), 0.01, (0, 0, a)) for x, y, a in ((-0.55, 0.50, 0.8), (-0.55, -0.50, -0.8), (0.22, 0.52, -0.7), (0.22, -0.52, 0.7))]; lathe((-0.10, 0, 1.52), [(0, 0.24), (0.06, 0.24), (0.08, 0.17), (0.06, 0.0)], YL(), 'Z', 24); blob((-0.10, 0, 1.62), 0.15, plain('domeglass', '#4a3208' if kind == 'autoturret' else '#14181c', 0.08, coat=1.0), n=20)
        [box((0.32, k * 0.62, 1.34), (0.62, 0.20, 0.20), DK(), 0.04) for k in (1, -1)]
        if kind == 'flak': tube([(-0.55, 0.45, 1.4), (-0.62, 0.52, 1.75)], 0.04, G, 8); box((-0.62, 0.56, 1.86), (0.52, 0.44, 0.08), G, 0.03, (0.35, -0.25, 0.2)); box((-0.615, 0.55, 1.91), (0.44, 0.36, 0.03), glow('cyflat', '#12b0f0', '#d0f8ff', 1.2, True), 0.0, (0.35, -0.25, 0.2)); [box((-0.62 + 0.11 * i, 0.55, 1.925), (0.012, 0.38, 0.03), G, 0, (0.35, -0.25, 0.2)) for i in (-1, 0, 1)]
def ring_x(x, z, r, t, m, y=0.0): limb([(x, y + r * math.cos(a), z + r * math.sin(a)) for a in np.linspace(0, math.tau, 21)], [t] * 21, m, 7, 1)
# ------------------------------------------------------------------ towers that are buildings
def firebase(l):
    slab(1.75, 1.55); bags(1.62, 1.42, 3, 0.62, s=0.85); t, w, d = bunker(1.34, 1.13, 0.98, (OD, GY, DK)[l](), 0.26); door(-1.13, 0.44, 0.60, LAMP('lampo', '#ffa838', '#fff0c0', 1.6) if l == 2 else None, l > 0)
    if l == 0: vent((0.45, 0.35, t + 0.05)); box((-0.35, -0.20, t + 0.03), (0.42, 0.42, 0.07), GM(), 0.02); flag((-0.72, 0.48, t), 1.0, '#2f4f94', 0.72, (1, -0.35, 0)); crate((0.42, -0.35, t + 0.09), (0.36, 0.24, 0.18), 0.3)
    elif l == 1: cyl((-0.32, 0.15, t + 0.14), 0.20, 0.28, GM(), 'Z', 18); dish((-0.32, 0.12, t + 0.42), 0.55, (0.35, -0.62, 0.95)); flood((0.72, -0.55, t + 0.16), (0.5, -0.8, 0.3)); vent((0.55, 0.35, t + 0.05)); tube([(0.8, 0.5, t), (0.8, 0.5, t + 0.9)], 0.012, GM(), 5)
    else: mast((0, 0.12, t), 1.05, 0.22); [dish(V((0, 0.12, t + z)) + V(o), r, dd) for z, o, r, dd in ((0.45, (0.30, -0.08, 0), 0.24, (1, -0.4, 0.7)), (0.62, (-0.28, -0.06, 0), 0.22, (-1, -0.5, 0.7)))]; [(box((k * 0.78, 0.50, t + 0.18), (0.18, 0.18, 0.36), DK(), 0.03), tube([(k * 0.78, 0.50, t + 0.3), (k * 0.78, 0.5, t + 0.85)], 0.015, GM(), 5)) for k in (1, -1)]; rail_([(-0.9, -0.70, t), (0.9, -0.70, t), (0.9, 0.7, t), (-0.9, 0.7, t), (-0.9, -0.7, t)], 0.17); jersey(-1.02, -1.62, math.pi / 2); jersey(1.02, -1.62, math.pi / 2); hazard((0, -0.52, t + 0.02), (0.9, 0.12, 0.03), 8)
def deck(r, m, trim=None, h=0.24): loft([(0, chamf(r, r, r * 0.30)), (h, chamf(r - 0.03, r - 0.03, r * 0.30))], CC(), 0.035); loft([(h, chamf(r * 0.88, r * 0.88, r * 0.26)), (h + 0.05, chamf(r * 0.87, r * 0.87, r * 0.26))], m, 0.02); [box((k * r * 0.94 * (1 if ax else 0), k * r * 0.94 * (0 if ax else 1), h + 0.01), (0.10, 0.5, 0.05) if ax else (0.5, 0.10, 0.05), GM(), 0.01) for k in (1, -1) for ax in (0, 1)]; return h + 0.05
def container(c, s, a, m, stripe=None): w, d, h = s; c = V(c); box(c, (w, d, h), m, 0.02, (0, 0, a)); R = Matrix.Rotation(a, 3, 'Z'); n = int(w / 0.10); [box(c + R @ V(((i + 0.5) / n * w - w / 2, 0, 0.012)), (0.04, d * 1.015, h * 1.0), m, 0.008, (0, 0, a)) for i in range(n)]; [box(c + R @ V((k * w / 2, j * d / 2, 0)), (0.09, 0.09, h * 1.04), GM(), 0.01, (0, 0, a)) for k in (1, -1) for j in (1, -1)]; stripe and [box(c + R @ V((x * w, 0, 0.022)), (0.16, d * 1.01, h * 1.0), stripe, 0, (0, 0, a)) for x in (-0.12, 0.10)]
def depot(l):
    z = deck(1.55, GY() if l < 2 else DK())
    if l == 0: crate((-0.72, -0.40, z + 0.32), (0.78, 0.72, 0.62), 0.05); crate((0.02, 0.55, z + 0.34), (0.80, 0.74, 0.66), -0.06); crate((-0.78, 0.52, z + 0.30), (0.66, 0.62, 0.58), 0.10); crate((-0.70, -0.40, z + 0.80), (0.52, 0.48, 0.34), 0.35); barrel_((0.86, -0.55, z), 0.20, 0.56); barrel_((0.62, -0.92, z), 0.20, 0.56, paint('drumb', '#6a4a24', '#3a2814', '#a08050', grime=0.8, wear=1)); crate((0.95, 0.30, z + 0.14), (0.40, 0.30, 0.28), 0.8)
    elif l == 1: crate((-0.92, 0.45, z + 0.30), (0.66, 0.66, 0.58), 0.03); crate((-0.92, -0.32, z + 0.30), (0.66, 0.62, 0.58), -0.05); crate((-0.92, 0.10, z + 0.86), (0.60, 0.60, 0.50), 0.12); container((0.62, -0.52, z + 0.38), (1.35, 0.62, 0.74), 0.06, paint('cont', '#55603f', '#39422e', '#8b8d70', grime=0.6, wear=0.8), BL()); hk = crane((-0.05, 0.55, z), YL(), 1.25, -0.55, 1.25, z + 1.15); barrel_((1.05, 0.62, z), 0.17, 0.5); barrel_((0.72, 0.85, z), 0.17, 0.5)
    else:
        lathe((0, 0, z), [(0, 0.0), (0, 1.16), (0.12, 1.12), (0.16, 1.02), (0.16, 0.74), (0.10, 0.70), (0.10, 0.0)], DK(), 'Z', 48); [box((1.08 * math.cos(a), 1.08 * math.sin(a), z + 0.13), (0.10, 0.22, 0.05), LAMP('lampo', '#ffa838', '#fff0c0', 2.2), 0.01, (0, 0, a)) for a in np.linspace(0, math.tau, 13)[:-1]]
        d = V((0.45, -0.35, 0.80)).normalized(); q = d.to_track_quat('Z', 'Y').to_euler(); lathe((-0.18, 0.12, z + 0.12), [(0, 0.0), (0, 0.38), (0.18, 0.44), (0.9, 0.44), (1.15, 0.36), (1.32, 0.20), (1.36, 0.0)], OD(), rot=q, n=30); [lathe(V((-0.18, 0.12, z + 0.12)) + d * x, [(0, 0.45), (0.05, 0.46), (0.06, 0.44)], GM(), rot=q, n=30) for x in (0.22, 0.55, 0.88)]; [limb([(0.45 * math.cos(a), 0.45 * math.sin(a), z + 0.45), (0.72 * math.cos(a), 0.72 * math.sin(a), z + 0.12)], [0.05, 0.06], GM(), 8, 1) for a in (0.8, 2.4, 4.0, 5.5)]
        mast((1.10, 0.95, z), 1.35, 0.12); [woodbox((x, y, z + 0.20), (0.40, 0.40, 0.38), a, None) for x, y, a in ((-1.12, -0.86, 0.1), (-1.18, 0.95, 0.4), (-0.75, -1.12, 0.3))]; crate((1.12, -0.95, z + 0.18), (0.42, 0.36, 0.34), 0.5)
def stones(P, h, th, m, bh=0.22, bw=0.40, seed=0, z0=0.0, jag=0.0):
    """Courses of rough blocks along a closed or open line of points."""
    R = np.random.default_rng(seed); P = [V((*p, 0)) for p in P]; bm = bmesh.new(); rows = int(round(h / bh))
    for r in range(rows):
        for a, b in zip(P, P[1:]):
            D = (b - a).length; u = (b - a) / D; ang = math.atan2(u.y, u.x); x = -bw * (0.5 if r % 2 else 0.05)
            while x < D:
                w = bw * R.uniform(0.75, 1.3); x0, x1 = max(-th * 0.45, x), min(D + th * 0.45, x + w); x += w
                if x1 - x0 < 0.08 or (jag and r == rows - 1 and R.random() < jag): continue
                T = Matrix.Translation(a + u * (x0 + x1) / 2 + V((0, 0, z0 + (r + 0.5) * bh))) @ Matrix.Rotation(ang + R.normal(0, 0.02), 4, 'Z'); G = bmesh.ops.create_cube(bm, size=1.0)['verts']; bmesh.ops.scale(bm, vec=((x1 - x0) * 0.95, th * R.uniform(0.92, 1.08), bh * 0.95), verts=G); [setattr(v, 'co', v.co + V(R.normal(0, 0.012, 3))) for v in G]; bmesh.ops.transform(bm, matrix=T, verts=G)
    return _add(bm, 'stones', m, 0.035, 2)
def rect(w, d): return [(-w, -d), (w, -d), (w, d), (-w, d), (-w, -d)]
def wall(l):
    SN = rock('stone', '#7d776a' if l < 2 else '#5f6062', 0.22 if l == 0 else 0.05, 1.3); WD = wood('beam', '#6e4a2a'); slab(1.60, 1.42, 0.08, 0.3, rock('flag', '#6e6a60', 0.2, 1.2)); bags(1.55, 1.38, 3 if l < 2 else 2, 0.55, s=0.82)
    H = (0.92, 1.15, 1.05)[l]; w, d = 1.10, 0.92; [box((k * w, j * d, H + 0.14), (0.42, 0.42, 0.30), SN, 0.04) for k in (1, -1) for j in (1, -1)] if l else 0; stones(rect(w, d), H, 0.36, SN, seed=l + 1, jag=0.0 if l else 0.25); box((0, 0, H * (0.25 if l == 0 else 0.80) / 1), (2 * w - 0.3, 2 * d - 0.3, H * (0.5 if l == 0 else 0.3)), rock('floor', '#5a564e', 0.0, 2.0) if l < 2 else DK(), 0.0); box((0, -d - 0.17, 0.32), (0.46, 0.08, 0.60), WD, 0.02)
    if l:
        [box((x * w, j * d, H + 0.12), (0.26, 0.40, 0.26), SN, 0.03) for j in (1, -1) for x in (-0.52, 0, 0.52)] + [box((j * w, x * d, H + 0.12), (0.40, 0.26, 0.26), SN, 0.03) for j in (1, -1) for x in (-0.36, 0.36)]
    if l == 0: [box((-0.45 + 0.3 * i, 0.1, 0.52), (0.26, 1.35, 0.05), WD, 0.01) for i in range(3)]; crate((0.55, 0.25, 0.62), (0.40, 0.30, 0.26), 0.3); barrel_((0.62, -0.35, 0.46), 0.14, 0.36)
    if l == 1: [(box((k * (w + 0.22), y, 0.62), (0.12, 0.12, 1.20), WD, 0.02), box((k * (w + 0.12), y, 1.00), (0.40, 0.10, 0.10), WD, 0.02)) for k in (1, -1) for y in (-0.55, 0.0, 0.55)]; [box((k * (w + 0.24), 0, 0.98), (0.10, 1.6, 0.12), WD, 0.02) for k in (1, -1)]; [box((x, -d - 0.24, 0.98), (0.10, 0.10, 0.9), WD, 0.02) for x in (-0.8, 0.8)]; box((0, -d - 0.26, 1.02), (2.2, 0.10, 0.12), WD, 0.02); [box((-0.80 + 0.32 * i, 0, 1.06), (0.28, 1.45, 0.05), WD, 0.01) for i in range(6)]; crate((0.35, 0.30, 1.20), (0.40, 0.30, 0.24), 0.4)
    if l == 2: C = glow('bluel', '#1478f0', '#c0e4ff', 1.25, True); [box(c, s, C, 0.0) for c, s in (((0, -d - 0.20, H - 0.10), (2 * w + 0.42, 0.05, 0.07)), ((w + 0.20, 0, H - 0.10), (0.05, 2 * d + 0.42, 0.07)), ((-w - 0.20, 0, H - 0.10), (0.05, 2 * d + 0.42, 0.07)), ((0, d + 0.20, H - 0.10), (2 * w + 0.42, 0.05, 0.07)))]; mast((0, 0.05, H), 1.0, 0.20); [dish(V((0, 0.05, H + 0.55)) + V((k * 0.26, -0.05, 0)), 0.24, (k, -0.5, 0.6)) for k in (1, -1)]; [(box((k * 0.72, 0.5, H + 0.15), (0.2, 0.2, 0.4), DK(), 0.03), tube([(k * 0.72, 0.5, H + 0.2), (k * 0.72, 0.5, H + 0.85)], 0.015, GM(), 5)) for k in (1, -1)]; jersey(-0.95, -1.55, math.pi / 2); jersey(0.95, -1.55, math.pi / 2); hazard((0, -0.50, H + 0.0), (0.9, 0.12, 0.05), 8)
def bolt_(a, b, m, n=7, j=0.12, r=0.016, seed=0): R = np.random.default_rng(seed); a, b = V(a), V(b); P = [a.lerp(b, i / n) + (V(R.normal(0, j, 3)) if 0 < i < n else V((0, 0, 0))) for i in range(n + 1)]; limb(P, [r] * (n + 1), m, 5, 1)
def coil(l):
    SN = rock('stone', '#6f6a60', 0.10, 1.6); CO = steel('copper', '#a8542c', 0.30) if l < 2 else gold('brass', '#b8842c'); AR = glow('arc', '#38a8ff', '#f0faff', 3.0); parts._MATS['copper'] = parts._MATS.get('copper') or CO
    if l < 2: # real copper keeps its red
        t = NT('cop'); b = lin('#c05a28'); c = t.mix(t.ramp(t.noise(3, 6, 0.65), 0.3, 0.7), dk(b, 0.55), dk(b, 1.1)); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(5, 6, 0.7), 0.58, 0.70), 0.5), c, lin('#4f8a78')); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.25), 0.2, 0.95)), 0.8), c, lin('#1a0a04')); CO = t.done(c, 0.32, 0.9, [(t.noise(5, 3), 0.15, 0.04)])
    lathe((0, 0, 0), [(0, 0.0), (0, 1.42), (0.14, 1.40), (0.18, 1.30), (0.18, 0.0)], SN, 'Z', 40); lathe((0, 0, 0.16), [(0, 1.08), (0.42, 0.96), (0.46, 0.86), (0.90, 0.72), (0.94, 0.60), (1.55, 0.48), (1.60, 0.0)], SN if l < 2 else DK(), 'Z', 12); [box((1.02 * math.cos(a), 1.02 * math.sin(a), 0.36), (0.34, 0.36, 0.46), SN, 0.05, (0, -0.12, a)) for a in np.linspace(0, math.tau, 7)[:-1]]
    if l == 0: ring((0, 0, 0.68), 0.84, 0.10, CO); ring((0, 0, 1.18), 0.62, 0.09, CO); ring((0, 0, 1.70), 0.44, 0.10, CO); blob((0, 0, 2.12), 0.40, CO, n=30); [bolt_((0.36 * math.cos(a), 0.36 * math.sin(a), 1.92), (0.55 * math.cos(a + .5), 0.55 * math.sin(a + .5), 1.62), AR, 5, 0.05, 0.016, int(a * 9)) for a in (0.3, 1.9, 3.4, 4.6, 5.6)]
    elif l == 1: P = [V((( 0.98 - 0.36 * t) * math.cos(t * math.tau * 5), (0.98 - 0.36 * t) * math.sin(t * math.tau * 5), 0.40 + 1.35 * t)) for t in np.linspace(0, 1, 121)]; limb(P, [0.085] * 121, CO, 9, 1); ring((0, 0, 1.92), 0.62, 0.13, CO); blob((0, 0, 1.96), 0.30, CO, n=26); [bolt_((0.26 * math.cos(a), 0.26 * math.sin(a), 2.05), (0.60 * math.cos(a + .3), 0.60 * math.sin(a + .3), 1.98), AR, 5, 0.06, 0.017, int(a * 9)) for a in np.linspace(0.2, 6.0, 7)]; blob((0, 0, 1.80), (0.42, 0.42, 0.06), AR)
    else: [ring((0, 0, z), r, t_, CO) for z, r, t_ in ((0.32, 1.16, 0.07), (0.62, 1.02, 0.08), (1.10, 0.74, 0.10), (1.90, 0.60, 0.12))]; [limb([(1.10 * math.cos(a), 1.10 * math.sin(a), 0.30), (0.95 * math.cos(a), 0.95 * math.sin(a), 0.65), (0.66 * math.cos(a), 0.66 * math.sin(a), 1.15), (0.58 * math.cos(a), 0.58 * math.sin(a), 1.88)], [0.075] * 4, CO, 8, 3) for a in np.linspace(0, math.tau, 9)[:-1]]; blob((0, 0, 1.98), (0.36, 0.36, 0.30), AR, n=24); [bolt_((0.3 * math.cos(a), 0.3 * math.sin(a), 2.1), (1.05 * math.cos(a + .4), 1.05 * math.sin(a + .4), 1.0), AR, 9, 0.10, 0.018, int(a * 9)) for a in np.linspace(0, math.tau, 9)[:-1]]; [blob((0.86 * math.cos(a), 0.86 * math.sin(a), 0.86), 0.10, AR, n=12) for a in np.linspace(0.39, 6.67, 9)[:-1]]
def obelisk(l):
    SN = rock('stone', '#7d776a' if l == 0 else '#7c7688', 0.30 if l == 0 else 0.0, 1.4); PU = glow('rune', '#8a30ff', '#f0dcff', 2.8); sq = lambda r: [(r, -r), (r, r), (-r, r), (-r, -r)]
    if l == 0: loft([(0, sq(1.12)), (0.26, sq(1.10))], SN, 0.05); loft([(0.26, sq(0.88)), (0.50, sq(0.86))], SN, 0.05); loft([(0.50, sq(0.66)), (0.72, sq(0.64))], SN, 0.05)
    else: lathe((0, 0, 0), [(0, 0.0), (0, 1.22), (0.20, 1.18), (0.22, 0.0)], SN, 'Z', 16); ring((0, 0, 0.235), 0.98, 0.022, PU, 48); ring((0, 0, 0.235), 0.76, 0.016, PU, 48); [glyph((0.87 * math.cos(a), 0.87 * math.sin(a), 0.235), a, PU, i, 0.16) for i, a in enumerate(np.linspace(0, math.tau, 13)[:-1])]; loft([(0.20, sq(0.62)), (0.72, sq(0.54))], SN, 0.05); l == 2 and [box((k * 0.56 * (ax == 0), k * 0.56 * (ax == 1), 0.70), (0.12, 1.2, 0.10) if ax == 0 else (1.2, 0.12, 0.10), gold('brass'), 0.02) for k in (1, -1) for ax in (0, 1)]
    h = 2.55 if l == 0 else 2.2; z0 = 0.70; r0, r1 = 0.46, 0.30; loft([(z0, sq(r0)), (h, sq(r1))] + ([(h + 0.32, sq(0.02))] if l == 0 else [(h + 0.06, sq(r1 * 0.8))]), SN, 0.03)
    for k in range(4):
        R = Matrix.Rotation(k * math.pi / 2, 3, 'Z')
        for i in range(7): t = (i + 0.7) / 8; z = z0 + (h - z0) * t; r = r0 + (r1 - r0) * t + 0.012; stroke(R @ V((0, -r, z)), R @ V((1, 0, 0)), V((0, 0, 1)), PU, i + k * 7, 0.15)
    if l: CR = glow('crys', '#7a28f0', '#f4e4ff', 2.0); from plants import crystal; crystal((0, 0, h + 0.12), (0, 0, 1), 0.62, 0.22, CR); crystal((0, 0, h + 0.16), (0, 0, -1), 0.20, 0.22, CR)
    if l == 2: [(crystal((1.0 * math.cos(a), 1.0 * math.sin(a), 1.75), (0.1, 0.1, 1), 0.42, 0.13, CR), crystal((1.0 * math.cos(a), 1.0 * math.sin(a), 1.80), (0, 0, -1), 0.16, 0.13, CR)) for a in (0.5, 2.6, 4.7)]; limb([(1.0 * math.cos(a), 1.0 * math.sin(a), 1.70 + 0.05 * math.sin(3 * a)) for a in np.linspace(0, math.tau, 49)], [0.018] * 49, PU, 6, 1)
def stroke(c, u, v, m, seed, s): R = np.random.default_rng(seed + 11); c = V(c); G = [(0, -1), (0, 1)]; tube([c + v * -s * 0.6, c + v * s * 0.6], 0.012, m, 4); k = int(R.integers(4)); L = [((0, .5), (.6, .1)), ((0, .5), (-.6, .1)), ((0, 0), (.6, -.5)), ((-.6, .5), (0, 0)), ((.5, .6), (-.5, -.1)), ((0, -.5), (.6, -.1))]; [tube([c + u * a * s + v * b * s, c + u * p * s + v * q * s], 0.012, m, 4) for (a, b), (p, q) in (L[k], L[(k + 2 + int(R.integers(2))) % 6])]
def glyph(c, a, m, seed, s): stroke(c, V((math.cos(a + math.pi / 2), math.sin(a + math.pi / 2), 0)), V((math.cos(a), math.sin(a), 0)), m, seed, s)
def beacon(l):
    """The lighthouse: brick rings red and white, gallery, lamp under a copper roof. It stands on rocks."""
    WH = paint('white', '#c9c0ac', '#9a9080', '#7a6a58', grime=0.9, wear=1.0); RE = paint('red', '#8a2018', '#5a1510', '#b06050', grime=0.8, wear=1.0); SN = rock('stone', '#6a5a48', 0.1, 1.2); R = np.random.default_rng(4)
    for i in range(16): a = i * 2.4; q = 0.95 * math.sqrt((i + 1.5) / 16) + 0.35; s = R.uniform(0.32, 0.55); boulder((q * math.cos(a), q * math.sin(a), 0.12 + 0.25 * (1.3 - q)), (s, s * 0.85, s * 0.75), SN, i)
    lathe((0, 0, 0.30), [(0, 0.0), (0, 0.78), (0.22, 0.76), (0.24, 0.66), (0.30, 0.64)], SN, 'Z', 36); H = 3.3; n = 5; r = lambda t: 0.62 - 0.22 * t
    for i in range(n): a, b = i / n, (i + 1) / n; lathe((0, 0, 0.60), [(H * a, r(a)), (H * b, r(b))], WH if i % 2 else RE, 'Z', 40)
    z = 0.60 + H; lathe((0, 0, z), [(-0.12, 0.40), (0.0, 0.62), (0.08, 0.64), (0.10, 0.0)], GM(), 'Z', 36); ring((0, 0, z + 0.34), 0.60, 0.022, GM()); ring((0, 0, z + 0.22), 0.60, 0.014, GM()); [tube([(0.60 * math.cos(a), 0.60 * math.sin(a), z + 0.08), (0.60 * math.cos(a), 0.60 * math.sin(a), z + 0.34)], 0.015, GM(), 5) for a in np.linspace(0, math.tau, 19)[:-1]]
    lathe((0, 0, z + 0.10), [(0, 0.30), (0.46, 0.30)], LAMP('lantern', '#ffb040', '#fff8dc', 2.8), 'Z', 24); [box((0.31 * math.cos(a), 0.31 * math.sin(a), z + 0.33), (0.03, 0.03, 0.48), GM(), 0) for a in np.linspace(0, math.tau, 11)[:-1]]; CO = steel('roof', '#5a4034', 0.4); lathe((0, 0, z + 0.55), [(0, 0.0), (0, 0.42), (0.05, 0.42), (0.20, 0.26), (0.34, 0.08), (0.36, 0.0)], CO, 'Z', 14); blob((0, 0, z + 0.95), 0.055, gold('brass'), n=10); tube([(0, 0, z + 0.9), (0, 0, z + 1.3)], 0.014, GM(), 5)
    if l: [dish((0.52 * k, -0.30, z + 0.15), 0.20, (k, -0.6, 0.6)) for k in ((1,) if l == 1 else (1, -1))]; ring((0, 0, z + 0.12), 0.56, 0.03, LAMP('ringw', '#ffd890', '#fffbe8', 2.2) if l == 1 else CY(), 36)
    if l == 2: [lathe((0, 0, 0.60 + H * t), [(0, r(t) + 0.02), (0.08, r(t) + 0.03), (0.10, r(t))], gold('brass'), 'Z', 36) for t in (0.0, 0.4, 0.8)]
def hive(x, y, z, n, WH, s=1.0, yellow=False, a=0.0):
    w, d = 0.80 * s, 0.62 * s; R = Matrix.Rotation(a, 3, 'Z'); c = V((x, y, z)); box(c + V((0, 0, 0.03)), (w * 1.02, d * 1.10, 0.06), wood('hw', '#a07848'), 0.01, (0, 0, a))
    for i in range(n): box(c + V((0, 0, 0.06 + (i + 0.5) * 0.30 * s)), (w, d, 0.285 * s), WH, 0.015, (0, 0, a)); box(c + R @ V((0, -d / 2 - 0.02, 0)) + V((0, 0, 0.06 + (i + 0.55) * 0.30 * s)), (0.22 * s, 0.04, 0.05), wood('hw', '#a07848'), 0.01, (0, 0, a)); yellow and i and box(c + V((0, 0, 0.06 + i * 0.30 * s)), (w * 1.01, d * 1.01, 0.05), plain('hony', '#c89020', 0.5), 0, (0, 0, a))
    t = z + 0.06 + n * 0.30 * s; box((x, y, t + 0.045), (w * 1.10, d * 1.12, 0.09), steel('lid', '#c2c8cc', 0.42), 0.025, (0, 0, a)); box(c + R @ V((0, -d / 2 - 0.012, 0)) + V((0, 0, 0.09)), (w * 0.5, 0.03, 0.035), BK(), 0, (0, 0, a)); return t + 0.09
def bee(p, a, s=1.0):
    p = V(p); d = V((math.cos(a), math.sin(a), 0)); sd = V((-d.y, d.x, 0)); Y = plain('beey', '#c88a10', 0.7); K = plain('beek', '#1a120a', 0.6); q = d.to_track_quat('X', 'Z').to_euler()
    for i, m in enumerate((K, Y, K, Y)): blob(p - d * (0.050 * i - 0.02) * s * 1.1, tuple(v * s for v in (0.042, 0.050 - 0.004 * abs(i - 1.5), 0.046)), m, q, n=10)
    blob(p + d * 0.085 * s, 0.032 * s, K, n=8); [leaf_wing(p + d * 0.02 * s + V((0, 0, 0.04 * s)), (sd * k * 0.8 - d * 0.5), 0.15 * s) for k in (1, -1)]
def leaf_wing(p, d, L): from bugs import wingmat; m = parts._MATS.get('beewing') or plain('beewing', '#c8ccd0', 0.2, coat=1.0); leaves([(p, d, (0, 0, 1), L, L * 0.42, 0.0, '#c8ccd0', 0.0)], m, 'petal', 5, 2)
def table(w, d, h, m, legs=True): n = max(3, int(d * 2 / 0.24)); [box((0, -d + (i + 0.5) * 2 * d / n, h), (2 * w, 2 * d / n * 0.94, 0.07), m, 0.012) for i in range(n)]; [box((k * (w - 0.10), j * (d - 0.10), h / 2), (0.13, 0.13, h), m, 0.02) for k in (1, -1) for j in (1, -1)]; [box((0, j * (d - 0.10), h * 0.80), (2 * w - 0.2, 0.06, 0.14), m, 0.01) for j in (1, -1)]; box((0, 0, h * 0.35), (2 * w - 0.2, 2 * d - 0.25, 0.05), m, 0.01)
def beebox(l):
    WD = wood('tab', '#96683a'); WH = paint('hivew', '#d2cdbd', '#a8a290', '#8a7a5a', grime=0.5, wear=0.8); table((1.05, 1.30, 1.55)[l], 0.72, 0.72, WD); leaves([((sx, sy, 0.02), (math.cos(a), math.sin(a), 0.5), (0, 0, 1), 0.34, 0.12, 0.9, '#5a7a2c', 0.3) for sx, sy in ((-1.1, -0.85), (1.2, 0.75)) for a in np.linspace(0, math.tau, 7)[:-1]])
    T = [hive(*h, WH, s, l == 2, a) for h, s, a in (([((0, 0.02, 0.76, 2), 1.25, 0.0)], [((-0.62, 0.05, 0.76, 2), 1.05, 0.06), ((0.60, 0.0, 0.76, 1), 1.05, -0.05)], [((-1.02, 0.05, 0.76, 2), 0.95, 0.05), ((0.0, 0.10, 0.76, 3), 0.95, 0.0), ((1.02, 0.0, 0.76, 2), 0.95, -0.06)])[l])]
    if FP: # first person: they circle the hives (the game turns them), all the same way round
        for i in range((6, 8, 11)[l]): t = i * 2.4; r = (0.75, 1.05, 1.35)[l] + 0.28 * math.sin(i * 2.1); bee((r * math.cos(t), r * 0.72 * math.sin(t), 1.45 + 0.42 * l * 0.6 + 0.30 * math.sin(i * 1.7)), t + math.pi / 2, 1.1)
        return
    R = np.random.default_rng(l + 2); [bee((R.uniform(-1, 1) * (1.0, 1.2, 1.4)[l], R.uniform(-1.1, 0.4), R.uniform(1.5, 2.1)), R.random() * 6.3, 1.35) for _ in range((4, 6, 9)[l])]
def bananadrop(l):
    WD = wood('crwood', '#7d5a34'); 
    if l == 0: [box((x, 0, 0.12), (0.18, 2.2, 0.05), WD, 0.01) for x in np.linspace(-1.0, 1.0, 8)]; [box((0, y, 0.05), (2.2, 0.12, 0.10), WD, 0.01) for y in (-0.95, 0, 0.95)]; [woodbox((x, y, 0.45), (0.92, 0.88, 0.62), a, WD, lambda c, w, d, a_, s=i: bananas(c, w, d, a_, 26, 1.35, s)) for i, (x, y, a) in enumerate(((-0.52, -0.50, 0.03), (0.52, -0.50, -0.04), (-0.52, 0.52, -0.02), (0.52, 0.52, 0.05)))]; flag((0.02, 0.02, 0.2), 1.7, '#cdbf9c', 0.95, (0.95, -0.35, 0), lambda c, d, s: [limb([c + d * (0.24 * math.cos(a)) + V((0, 0, 0.05)) + s * (0.16 * math.sin(a) + 0.10) for a in np.linspace(3.4, 6.0, 7)], [0.02, 0.05, 0.06, 0.06, 0.06, 0.05, 0.02], parts._MATS.get('banana') or _banana(), 7, 2)])
    elif l == 1:
        table(1.05, 1.0, 0.70, WD); woodbox((0, -0.15, 1.05), (0.95, 0.80, 0.52), 0.1, WD, lambda c, w, d, a: bananas(c, w, d, a, 26, 1.35, 3)); tube([(1.15, 0.95, 0), (1.15, 0.95, 2.1)], 0.035, WD, 8); [tube([(0.75, 0.95, z), (1.5, 0.95, z)], 0.018, WD, 5) for z in (1.6, 1.85, 2.05)]; bm = bmesh.new(); c = V((-0.55, 0.62, 1.75)); n = 32; G = []
        for i in range(9): # the parachute, come to rest beside the crate
            t = i / 8; G.append([bm.verts.new(c + V((0.98 * math.sin(t * 1.5) * math.cos(j / n * math.tau) * (1 - 0.05 * (math.cos(j / n * math.tau * 8) < 0) * t), 0.98 * math.sin(t * 1.5) * math.sin(j / n * math.tau), 0.62 * math.cos(t * 1.5) - 0.05 * t * math.cos(j / n * math.tau * 8)))) for j in range(n)] if i else [bm.verts.new(c + V((0, 0, 0.62)))])
        for i in range(8):
            for j in range(n): f = bm.faces.new((G[0][0], G[1][j], G[1][(j + 1) % n]) if i == 0 else (G[i][j], G[i + 1][j], G[i + 1][(j + 1) % n], G[i][(j + 1) % n])); f.material_index = (j // 4) % 2; f.smooth = True
        o = _add(bm, 'chute', cloth('chy', '#c8982c', None, 0.5)); o.data.materials.append(cloth('chg', '#4f6a34', None, 0.5)); [tube([c + V((0.95 * math.cos(a), 0.95 * math.sin(a), 0.05)), (0.1 * math.cos(a), -0.15 + 0.1 * math.sin(a), 1.45)], 0.008, cloth('rope', '#b8a888'), 3) for a in np.linspace(0, math.tau, 9)[:-1]]
    else:
        slab(1.75, 1.65, 0.10, 0.12, DK()); [box((k * 0.95 - 0.35, j * 0.85 + 0.28, 0.5), (0.12, 0.12, 0.9), GM(), 0.02) for k in (1, -1) for j in (1, -1)]; box((-0.35, 0.28, 0.98), (2.15, 1.95, 0.10), DK(), 0.03); [box(V((-0.35, 0.28, 1.035)) + V(o), s, YL(), 0) for o, s in (((0, 0.52, 0), (1.1, 0.05, 0.012)), ((0, -0.52, 0), (1.1, 0.05, 0.012)), ((0.55, 0, 0), (0.05, 1.08, 0.012)), ((-0.55, 0, 0), (0.05, 1.08, 0.012)))]; ring((-0.35, 0.28, 1.04), 0.26, 0.022, YL()); [blob((-0.35 + x, 0.28 + y, 1.05), 0.045, LAMP('lampo', '#ffb038', '#fff0c0', 2.4), n=8) for x in np.linspace(-1.0, 1.0, 6) for y in (-0.90, 0.90)]
        [woodbox((x, y, 0.34), (0.62, 0.56, 0.46), a, gold('gcrate', '#9a6e1e', 0.45), lambda c, w, d, a_, s=i: bananas(c, w, d, a_, 20, 1.1, s)) for i, (x, y, a) in enumerate(((0.55, -1.25, 0.15), (1.28, -1.05, -0.1), (1.32, -0.32, 0.05)))]; hk = crane((1.20, 1.05, 0.1), YL(), 1.75, math.pi + 0.55, 1.75, 1.75); woodbox((hk.x, hk.y, 1.45), (0.60, 0.56, 0.42), 0.5, WD, lambda c, w, d, a: bananas(c, w, d, a, 20, 1.1, 8))
# ------------------------------------------------------------------ the base (drawn larger: 2 units = about a man and a half)
def hq(l):
    if l < 2:
        slab(2.05, 1.85); bags(1.92, 1.72, 3, 0.62, s=0.80); A = DK() if l == 0 else GY(); t, w, d = bunker(1.52, 1.32, 1.05, A, 0.30, 0.42); door(-1.32, 0.52, 0.66, None, True)
        if l == 0: mast((-0.70, 0.35, t), 1.1, 0.16); flag((0.15, 0.55, t), 1.0, '#3e5a34', 0.75, (1, -0.4, 0)); vent((0.75, 0.35, t + 0.05), 0.42); vent((0.75, -0.35, t + 0.05), 0.42); box((-0.35, -0.55, t + 0.04), (0.5, 0.4, 0.08), GM(), 0.02); crate((0.1, -0.5, t + 0.1), (0.4, 0.28, 0.2), 0.2)
        else: cyl((-0.65, 0.45, t + 0.15), 0.22, 0.3, GM(), 'Z', 18); dish((-0.65, 0.42, t + 0.45), 0.60, (0.4, -0.6, 0.95)); cyl((0.85, 0.62, t + 0.1), 0.12, 0.2, GM(), 'Z', 14); dish((0.85, 0.60, t + 0.3), 0.32, (0.7, -0.5, 0.8)); box((0.22, -0.30, t + 0.02), (1.05, 0.95, 0.04), DK(), 0.01); [box((0.22 + o[0], -0.30 + o[1], t + 0.045), s, YL(), 0) for o, s in (((0, 0.40), (0.9, 0.04, 0.012)), ((0, -0.40), (0.9, 0.04, 0.012)), ((0.44, 0), (0.04, 0.84, 0.012)), ((-0.44, 0), (0.04, 0.84, 0.012)))]; flood((1.05, -0.75, t + 0.15), (0.6, -0.8, 0.3)); flood((-1.05, -0.75, t + 0.15), (-0.5, -0.8, 0.3)); vent((-0.75, -0.35, t + 0.05), 0.36)
    else:
        slab(2.1, 1.95); bags(1.98, 1.82, 2, 0.95, s=0.80); A = DK(); bunker(1.68, 1.50, 0.72, A, 0.20, 0.5, seams=False); bunker(1.30, 1.15, 0.55, GY(), 0.18, 0.42, 0.72, False, False); t, w, d = bunker(0.92, 0.80, 0.55, A, 0.20, 0.30, 1.27, True, False); B = glow('bluel', '#1478f0', '#c0e4ff', 1.25, True); door(-1.50, 0.62, 0.70, B, True); box((0, -1.17, 1.05), (0.34, 0.05, 0.42), B, 0.0); box((0, -1.02, 1.30), (0.30, 0.34, 0.03), B, 0); [mast((k * 0.42, 0.30, t), 0.95 + 0.2 * (k > 0), 0.12) for k in (1, -1)]; ring((0, -0.12, t + 0.03), 0.34, 0.03, B); [box((k * 1.30, y, 0.80), (0.26, 0.42, 0.18), GY(), 0.04) for k in (1, -1) for y in (-0.7, 0.0, 0.7)]; jersey(-1.05, -1.90, math.pi / 2); jersey(1.05, -1.90, math.pi / 2); [vent((k * 0.98, 0.85, 1.32), 0.3) for k in (1, -1)]
def supply(l):
    if l == 0: slab(1.95, 1.75); bags(1.85, 1.65, 2, 0.55, s=0.80); mesh([(-0.45, -1.35, 0.1), (-1.55, -1.35, 0.1), (-1.55, 1.35, 0.1), (1.55, 1.35, 0.1), (1.55, -1.35, 0.1), (0.45, -1.35, 0.1)], 0.72); crate((-0.95, -0.55, 0.38), (0.80, 0.62, 0.52), 0.05); crate((-0.95, 0.70, 0.38), (0.80, 0.62, 0.52), -0.04); crate((-0.15, 0.75, 0.42), (0.70, 0.62, 0.60), 0.08); crate((-0.90, 0.68, 0.80), (0.52, 0.44, 0.32), 0.3); lathe((0.40, 0.25, 0.48), [(0, 0.0), (0.05, 0.22), (0.14, 0.35), (0.95, 0.35), (1.04, 0.22), (1.09, 0.0)], ST(), 'X', 26); [ring_x(x, 0.48, 0.355, 0.022, GM(), 0.25) for x in (0.68, 1.22)]; crate((0.80, -0.65, 0.30), (0.62, 0.44, 0.36), 0.15); barrel_((0.15, -0.55, 0.12), 0.16, 0.44)
    elif l == 1: slab(2.05, 1.85); bags(1.92, 1.72, 2, 0.75, s=0.80); t, w, d = bunker(1.52, 1.32, 0.95, GY(), 0.28, 0.42); door(-1.32, 0.78, 0.62, LAMP('lampo', '#ffa838', '#fff0c0', 1.5)); crate((-0.75, 0.50, t + 0.22), (0.72, 0.52, 0.42), 0.05); crate((-0.75, -0.10, t + 0.20), (0.62, 0.46, 0.38), -0.08); crate((0.35, -0.55, t + 0.15), (0.52, 0.36, 0.28), 0.2); barrel_((-0.10, 0.70, t), 0.15, 0.4); crane((0.75, 0.35, t), YL(), 1.25, 2.75, 0.75, t + 0.75); rail_([(-w, -d, t), (w, -d, t), (w, d, t)], 0.17); [barrel_((-1.45 + 0.02 * i, -1.35 + 0.34 * i, 0.12), 0.15, 0.44) for i in range(3)]
    else:
        slab(2.1, 1.95, 0.14); loft([(0.14, chamf(1.85, 1.62, 0.4)), (0.46, chamf(1.78, 1.55, 0.4))], DK(), 0.04); OR = paint('gantry', '#7a5a2a', '#4a3418', '#b09060', grime=0.6, wear=1.0); container((0.0, -0.10, 0.90), (1.75, 0.72, 0.80), 0.0, GY()); container((-0.95, 0.95, 0.70), (0.9, 0.5, 0.46), 0.1, DK()); crate((0.95, 0.98, 0.66), (0.5, 0.4, 0.38), 0.2)
        for k in (1, -1): [box((k * 1.30, j * 1.05, 1.15), (0.20, 0.20, 1.45), OR, 0.03) for j in (1, -1)]; box((k * 1.30, 0, 1.92), (0.26, 2.75, 0.22), OR, 0.03); [box((k * 1.30, y, 2.04), (0.20, 0.05, 0.03), GM(), 0) for y in np.linspace(-1.2, 1.2, 11)]
        [box((0, 0.35 + q, 2.10), (3.0, 0.14, 0.16), OR, 0.02) for q in (0.22, -0.22)]; box((0.25, 0.35, 2.22), (0.55, 0.66, 0.26), DK(), 0.05); vent((0.25, 0.35, 2.37), 0.34); [tube([(x, y, 2.1), (x, y * 0.4, 1.30)], 0.012, BK(), 4) for x in (0.05, 0.45) for y in (0.15, 0.55)]; [blob((x, y, 0.52), 0.05, RD(), n=8) for x in (-1.6, 1.6) for y in (-1.2, 1.2)]; [box((x, -1.60, 0.42), (0.35, 0.12, 0.10), LAMP('lampo', '#ffa838', '#fff0c0', 1.8), 0.01) for x in (-1.0, 1.0)]; hazard((0, -1.30, 0.475), (2.2, 0.13, 0.03), 14)
def tower_(c, r, h): lathe(c, [(0, r * 0.98), (h * 0.35, r * 0.78), (h * 0.62, r * 0.68), (h, r * 0.76), (h, r * 0.68), (h * 0.62, r * 0.60), (h * 0.3, r * 0.70)], CC(), 'Z', 36); ring(V(c) + V((0, 0, h)), r * 0.72, 0.03, GM(), 36); lathe(V(c) + V((0, 0, h * 0.72)), [(0, 0.0), (0.01, r * 0.62)], plain('steam', '#23282c', 0.9), 'Z', 24)
def reactor(l):
    slab(2.05, 1.85); bags(1.92, 1.72, 3 if l < 2 else 2, 0.62, s=0.80); t, w, d = bunker(1.52, 1.32, 1.0 if l == 0 else 0.80, GY() if l == 0 else DK(), 0.28, 0.42, slits=False); C = glow('bluel', '#1e8cff', '#e0f4ff', 2.8); door(-1.32, 0.5, 0.62, None if l < 2 else LAMP('lampo', '#ffa838', '#fff0c0', 1.5), l > 0)
    if l == 0: lathe((0, 0.1, t), [(0, 0.0), (0, 0.52), (0.10, 0.50), (0.12, 0.38), (0.35, 0.36), (0.38, 0.26), (0.55, 0.24), (0.62, 0.10), (1.0, 0.03), (1.0, 0.0)], DK(), 'Z', 28); [box((0.40 * math.cos(a), 0.1 + 0.40 * math.sin(a), t + 0.22), (0.05, 0.14, 0.22), C, 0, (0, 0, a)) for a in np.linspace(0, math.tau, 9)[:-1]]; vent((-0.9, -0.6, t + 0.05)); vent((0.9, -0.6, t + 0.05)); [limb([(k * 0.45, 0.1, t + 0.08), (k * 0.9, 0.3, t + 0.08), (k * 1.0, 0.9, t + 0.06)], [0.07] * 3, ST(), 10, 4) for k in (1, -1)]; box((0.80, -1.34, 0.42), (0.6, 0.04, 0.22), glow('cyflat', '#12b0f0', '#d0f8ff', 1.2, True), 0)
    elif l == 1: tower_((-0.62, 0.42, t), 0.62, 1.35); tower_((0.68, 0.32, t), 0.60, 1.15); lathe((0.02, -0.60, t), [(0, 0.0), (0, 0.32), (0.08, 0.32), (0.08, 0.0)], GM(), 'Z', 24); blob((0.02, -0.60, t + 0.24), (0.22, 0.22, 0.22), C, n=20); [tube([(0.02 + 0.28 * math.cos(a), -0.60 + 0.28 * math.sin(a), t), (0.02 + 0.28 * math.cos(a), -0.60 + 0.28 * math.sin(a), t + 0.5)], 0.02, GM(), 5) for a in np.linspace(0, math.tau, 9)[:-1]]; ring((0.02, -0.60, t + 0.5), 0.28, 0.03, GM()); [limb([(0.02 + k * 0.3, -0.6, t + 0.1), (k * 0.7, -0.7, t + 0.1), (k * 0.8, -0.2, t + 0.12)], [0.055] * 3, ST(), 10, 4) for k in (1, -1)]
    else: [tower_((q[0], q[1], t), 0.42, 0.95) for q in ((-0.88, 0.05), (0.88, 0.05), (0.0, -0.72))]; lathe((0, 0.35, t), [(0, 0.0), (0, 0.55), (0.15, 0.52), (0.18, 0.0)], GM(), 'Z', 30); blob((0, 0.35, t + 0.75), (0.42, 0.42, 0.46), C, n=26); [limb([(0.55 * math.cos(a) * math.sin(q), 0.35 + 0.55 * math.sin(a) * math.sin(q), t + 0.78 - 0.62 * math.cos(q)) for q in np.linspace(0.45, 2.9, 11)], [0.026] * 11, GM(), 6, 1) for a in np.linspace(0, math.tau, 11)[:-1]]; ring((0, 0.35, t + 0.78), 0.56, 0.035, GM()); ring((0, 0.35, t + 1.18), 0.42, 0.03, GM()); [bolt_((0.4 * math.cos(a), 0.35 + 0.4 * math.sin(a), t + 0.9), (q[0], q[1], t + 0.95), C, 8, 0.09, 0.018, i) for i, (a, q) in enumerate(((3.6, (-0.88, 0.05)), (5.8, (0.88, 0.05)), (4.7, (0, -0.72))))]; jersey(-1.05, -1.85, math.pi / 2); jersey(1.05, -1.85, math.pi / 2)
def barracks(l):
    slab(2.05, 1.85); bags(1.92, 1.72, 3 if l < 2 else 2, 0.62, s=0.80); B = glow('bluel', '#1478f0', '#c0e4ff', 1.25, True); t, w, d = bunker(1.52, 1.32, 0.95, GY() if l < 2 else DK(), 0.34, 0.42); door(-1.32, 0.62, 0.64, (None, LAMP('lampo', '#ffa838', '#fff0c0', 1.6), B)[l])
    if l == 0: rust = paint('rust', '#6a4a34', '#3a281c', '#9a7a5a', grime=0.9, wear=1.0); [box((x, y, t + 0.02), (0.42, 0.55, 0.035), rust if (i % 3 == 0) else GY(), 0.01, (0, 0, 0.02 * i)) for i, (x, y) in enumerate(((-0.7, 0.4), (0.25, 0.5), (0.75, -0.3), (-0.3, -0.45)))]; vent((-0.8, -0.35, t + 0.06), 0.4); [cyl((0.2 + 0.32 * i, -0.62, t + 0.1), 0.09, 0.2, GM(), 'Z', 14) for i in range(3)]
    elif l == 1: WD = wood('beam', '#5a4632'); q = V((0.45, 0.30, t)); [tube([q + V((k * 0.42, j * 0.42, 0)), q + V((k * 0.30, j * 0.30, 0.95))], 0.04, WD, 6) for k in (1, -1) for j in (1, -1)]; box(q + V((0, 0, 0.95)), (0.85, 0.85, 0.06), WD, 0.01); rail_([q + V((k * 0.40, j * 0.40, 0.97)) for k, j in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))], 0.2, WD); [tube([q + V((k * 0.34, j * 0.34, 0.97)), q + V((k * 0.34, j * 0.34, 1.45))], 0.03, WD, 5) for k in (1, -1) for j in (1, -1)]; lathe(q + V((0, 0, 1.45)), [(0, 0.0), (0, 0.66), (0.04, 0.66), (0.32, 0.03), (0.33, 0.0)], steel('tin', '#6a6e70', 0.5), n=4, rot=(0, 0, math.pi / 4)); flood((-0.85, -0.55, t + 0.35), (-0.3, -0.8, 0.4)); mesh([(-0.62, -1.62, 0.1), (-1.72, -1.62, 0.1), (-1.72, 1.4, 0.1)], 0.72); mesh([(0.62, -1.62, 0.1), (1.72, -1.62, 0.1), (1.72, 1.4, 0.1)], 0.72); vent((-0.75, 0.45, t + 0.05), 0.4)
    else: box((0, 0.18, t + 0.12), (1.0, 0.85, 0.2), GM(), 0.04); [lathe((-0.36 + 0.24 * i, -0.30, t + 0.42 + 0.26 * j), [(0, 0.0), (0.0, 0.10), (0.95, 0.10), (0.95, 0.0)], DK(), rot=(-1.05, 0, 0), n=14) for i in range(4) for j in range(2)]; [blob((-0.36 + 0.24 * i, -0.31, t + 0.42 + 0.26 * j), 0.085, RD() if (i + j) % 2 else plain('warh', '#7a3a20', 0.5), n=12) for i in range(4) for j in range(2)]; [(box((k * 1.0, 0.65, t + 0.25), (0.24, 0.24, 0.5), DK(), 0.03), tube([(k * 1.0, 0.65, t + 0.4), (k * 1.0, 0.65, t + 1.1)], 0.02, GM(), 5)) for k in (1, -1)]; [box((k * 0.78, -1.36, 0.52), (0.34, 0.03, 0.72), cloth('banner', '#2f4a86', None, 0.4), 0) for k in (1, -1)]; [box((k * 0.78, -1.18, 0.885), (0.34, 0.36, 0.02), cloth('banner', '#2f4a86', None, 0.4), 0, (0.0, 0, 0)) for k in (1, -1)]; jersey(-1.05, -1.85, math.pi / 2); jersey(1.05, -1.85, math.pi / 2); rail_([(-w, -d, t), (w, -d, t), (w, d, t), (-w, d, t), (-w, -d, t)], 0.17)
def pad(l):
    """0 = an empty place to build on, 1 = under construction."""
    loft([(0, chamf(1.9, 1.75, 0.12)), (0.10, chamf(1.88, 1.73, 0.12))], CC(), 0.03); loft([(0.10, chamf(1.55, 1.40, 0.06)), (0.125, chamf(1.54, 1.39, 0.06))], rock('asph', '#6a665e', 0.0, 2.4, light=1.2), 0); [hazard((0, k * 1.52, 0.12), (3.0, 0.16, 0.03), 18) for k in (1, -1)]; [hazard((k * 1.66, 0, 0.12), (0.16, 2.8, 0.03), 17, 'Y') for k in (1, -1)]; [(box((k * 1.68, j * 1.54, 0.12), (0.42, 0.42, 0.14), GM(), 0.04), lathe((k * 1.68, j * 1.54, 0.18), [(0, 0.0), (0, 0.13), (0.05, 0.12), (0.06, 0.0)], ST(), 'Z', 16)) for k in (1, -1) for j in (1, -1)]
    if l:
        ST_ = steel('girder', '#6a5a4a', 0.5); [box((x, y, 0.70), (0.10, 0.10, 1.2), ST_, 0.01) for x in (-0.95, 0, 0.95) for y in (-0.75, 0.75)]; [box((0, y, z), (2.0, 0.09, 0.10), ST_, 0.01) for y in (-0.75, 0.75) for z in (0.70, 1.28)]; [box((x, 0, z), (0.09, 1.55, 0.10), ST_, 0.01) for x in (-0.95, 0, 0.95) for z in (0.70, 1.28)]; [box((x, 0.38, 1.36), (0.26, 0.85, 0.04), wood('plank', '#8a6a44'), 0.01, (0, 0, 0.03 * i)) for i, x in enumerate((-0.80, -0.50, -0.20))]; crane((0.45, 0.30, 0.12), YL(), 1.5, 3.7, 1.9, 1.5); [box((-1.15 + 0.10 * (i % 3), -1.12 + 0.10 * i, 0.20 + 0.06 * (i % 2)), (0.75, 0.07, 0.07), ST(), 0.005, (0, 0, 0.05 * i)) for i in range(5)]; woodbox((1.15, -1.05, 0.34), (0.5, 0.45, 0.40), 0.2); crate((0.55, -1.12, 0.28), (0.42, 0.34, 0.28), -0.2); sandbags([(1.35, 0.9 + 0.0 * i, 0.22 + 0.2 * i, 0.2 * i) for i in range(2)], s=0.8)
KIND = {'turret_base': foot, 'unsc_firebase': firebase, 'unsc_depot': depot, 'unsc_beacon': beacon, 'stone_wall': wall, 'tesla_coil': coil, 'arcane_obelisk': obelisk, 'langstrom_beebox': beebox, 'banana_drop': bananadrop, 'hq': hq, 'supply': supply, 'reactor': reactor, 'barracks': barracks, 'pad': pad}
SIZE = {**{f'unsc_{k}_{l}_head': (7.2, -0.1) for k in TURNS for l in range(3)}, 'turret_base': (4.6, 0.0), 'unsc_beacon': (9.6, 0.1), 'unsc_firebase': (6.8, -0.15), 'stone_wall': (6.4, -0.1), 'tesla_coil': (6.6, -0.15), 'arcane_obelisk': (7.0, -0.05), 'langstrom_beebox': (6.0, -0.1), 'banana_drop': (6.6, -0.1), 'hq': (7.6, -0.15), 'supply': (7.4, -0.15), 'reactor': (7.8, -0.15), 'barracks': (7.6, -0.15), 'pad': (6.4, -0.1)}
def build(key, pose):
    fresh()
    if key.endswith('_head'): _, k, l = key[:-5].split('_'); head(k, int(l), pose); return parts.OBJ
    n, l = key.rsplit('_', 1); KIND[n](int(l)); return parts.OBJ
