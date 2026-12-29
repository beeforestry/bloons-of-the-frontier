"""The Tidebreaker Destroyer in ten looks: '0' as built, then three steps on each path:
t1-t3 Tidal Barrage (blue), n1-n3 Broadside (orange, ends with the nuke on deck), p1-p3 Radar Picket (green). One hull, so it always reads as the same ship.
Geometry helpers and painted materials come from ../glb_bulwark/parts.py. Metres, bow = +X, up = +Z, the sea at z = 0. Original work, no third-party meshes, textures or photos."""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'glb_bulwark'))
from parts import *
from parts import _add

LOOKS = ['0', 't1', 't2', 't3', 'n1', 'n2', 'n3', 'p1', 'p2', 'p3']   # = v3/tidebreaker_0..9 and glb/tidebreaker_0..9
PAL = {  # body, dark tone, worn edge
    '0': ('#8b99a4', '#5b6873', '#e2ecf0'),
    't1': ('#7f9bb0', '#4d6679', '#e0f0fa'), 't2': ('#5f86a8', '#355470', '#c8e6fa'), 't3': ('#34608c', '#1a3556', '#a4d4f8'),
    'n1': ('#949698', '#5f6165', '#f2ead8'), 'n2': ('#74767a', '#44464b', '#ecd6b4'), 'n3': ('#46494f', '#22242a', '#dcae78'),
    'p1': ('#8a9c8c', '#58695b', '#e2f0dc'), 'p2': ('#66876c', '#3b5543', '#cce8c4'), 'p3': ('#3b6150', '#1d382d', '#a0dcb4')}
GLOW = {'t': ('#0a7cff', '#7fd0ff'), 'n': ('#f03a00', '#ffa030'), 'p': ('#22c84a', '#a4ff7a')}
MARK = {'t': '#2f86dc', 'n': '#e0661c', 'p': '#58b03c'}
MARKD = {'t': '#143f78', 'n': '#7a2c0c', 'p': '#245a1c'}

# the hull at nine stations: x at the sea, x at the deck, half width at the sea, half width at the deck, deck height
ST = [(-6.8, -7.2, 1.15, 1.42, 1.42), (-5.4, -5.6, 1.56, 1.76, 1.40), (-3.2, -3.2, 1.78, 1.90, 1.40), (-0.6, -0.6, 1.84, 1.95, 1.42), (1.8, 1.9, 1.68, 1.90, 1.48), (3.7, 4.0, 1.24, 1.70, 1.60), (5.3, 5.9, 0.70, 1.26, 1.82), (6.5, 7.4, 0.26, 0.68, 2.08), (7.2, 8.4, 0.03, 0.08, 2.34)]
def hull_at(i, v):
    xw, xd, bw, bd, dz = ST[i]; w = max(0.0, v); k = w ** 1.5; return Vector((xw + (xd - xw) * w ** 1.2, bw + (bd - bw) * k, dz * v))
def deck_z(x):
    for a, b in zip(ST, ST[1:]):
        if x <= b[1]: t = max(0, (x - a[1]) / (b[1] - a[1])); return a[4] + (b[4] - a[4]) * t
    return ST[-1][4]
def side_y(x, v):
    for i in range(len(ST) - 1):
        a, b = hull_at(i, v), hull_at(i + 1, v)
        if x <= b.x: t = max(0, (x - a.x) / (b.x - a.x)); return a.y + (b.y - a.y) * t
    return 0.0
def skin(v0, v1, m, out=0.0, thick=0.10, i0=0, i1=None, rows=3, bevel=0.0, name='skin'):
    """A strip of the ship's side between two heights (0 = sea, 1 = deck edge), one side, mirrored."""
    i1 = len(ST) - 1 if i1 is None else i1; bm = bmesh.new(); cols = []
    for i in range(i0, i1 + 1):
        c = []
        for r in range(rows + 1): p = hull_at(i, v0 + (v1 - v0) * r / rows); c.append(bm.verts.new((p.x, p.y + out, p.z)))
        for r in (rows, 0): p = hull_at(i, v0 + (v1 - v0) * r / rows); c.append(bm.verts.new((p.x, max(0.0, p.y + out - thick), p.z)))
        cols.append(c)
    n = len(cols[0])
    for A, B in zip(cols, cols[1:]):
        for r in range(n): q = (A[r], B[r], B[(r + 1) % n], A[(r + 1) % n]); bm.faces.new(q)
    bm.faces.new(cols[0][::-1]); bm.faces.new(cols[-1]); return _add(bm, name, m, bevel, smooth=True, mirror=True)
def deckplate(m, drop=0.16, inset=0.08):
    bm = bmesh.new(); L = []
    for i in range(len(ST)): p = hull_at(i, 1.0); y = max(0.02, p.y - inset); L.append([bm.verts.new((p.x, s * y, p.z - drop + dz)) for dz in (0, -0.08) for s in (-1, 1)])
    for a, b in zip(L, L[1:]):
        bm.faces.new((a[0], a[1], b[1], b[0])); bm.faces.new((a[2], b[2], b[3], a[3]))
    return _add(bm, 'deck', m)
def oct8(x0, x1, y, c): return [(x1, -y + c), (x1, y - c), (x1 - c, y), (x0 + c, y), (x0, y - c), (x0, -y + c), (x0 + c, -y), (x1 - c, -y)]
def rail(pts, z, m, h=0.30, step=0.62, mirror=True):
    P = [Vector((x, y, z(x) if callable(z) else z)) for x, y in pts]
    for k in (h, h * 0.55): tube([p + Vector((0, 0, k)) for p in P], 0.014, m, 4, mirror, 'rail')
    for a, b in zip(P, P[1:]):
        n = max(1, int((b - a).length / step))
        for i in range(n + 1): q = a.lerp(b, i / n); tube([q, q + Vector((0, 0, h))], 0.014, m, 4, mirror, 'post')
def missile(c, L, r, body, nose, m_band, rot=(0, 0, 0), fins=True, n=14, name='missile'):
    """A round standing on `c`, nose up unless turned."""
    R = Euler(rot).to_matrix(); at = lambda z: tuple(Vector(c) + R @ Vector((0, 0, z)))
    lathe(c, [(0, 0), (0, r), (L * 0.72, r)], body, 'Z', n, name=name, rot=rot); lathe(c, [(L * 0.72, r), (L * 0.84, r * 0.82), (L * 0.94, r * 0.46), (L, 0)], nose, 'Z', n, name=name + 'nose', rot=rot)
    for z in (0.12, 0.60): lathe(c, [(L * z, r * 1.05), (L * (z + 0.05), r * 1.05)], m_band, 'Z', n, name='band', rot=rot)
    if fins:
        for q in range(4):
            a = q * math.pi / 2 + math.pi / 4; bm = bmesh.new(); ca, sa = math.cos(a), math.sin(a)
            pts = [(r * 0.9, 0.02), (r * 2.0, 0.02), (r * 2.0, L * 0.10), (r * 0.9, L * 0.26)]; w = r * 0.07
            A = [bm.verts.new((d * ca - w * sa, d * sa + w * ca, z)) for d, z in pts]; B = [bm.verts.new((d * ca + w * sa, d * sa - w * ca, z)) for d, z in pts]
            bm.faces.new(A); bm.faces.new(B[::-1])
            for i in range(4): bm.faces.new((A[i], B[i], B[(i + 1) % 4], A[(i + 1) % 4]))
            _add(bm, 'fin', m_band, loc=c, rot=rot)

def build(look):
    reset(); p, n = (look[0], int(look[1])) if look != '0' else ('', 0)
    TI, NU, PI = (n if p == k else 0 for k in 'tnp'); top3 = n == 3
    col, dk, ed = PAL[look]
    P = paint('paint', col, dk, ed, panel=1.25, grime=0.45, wear=0.8, line=0.013)
    P2 = paint('paint2', dk, dk, ed, panel=0.7, grime=0.5, wear=0.7)
    W = paint('white', '#dfe4e4', '#aab3b6', '#ffffff', panel=0.8, grime=0.4, wear=0.5, line=0.012)
    D = paint('gunmetal', '#50545a', '#2c2f34', '#c6c8c4', rough=0.42, metal=0.35, grime=0.4, wear=0.9)
    K = paint('dark', '#2a2c30', '#17181b', '#8d8f90', rough=0.6, metal=0.2, grime=0.5, wear=0.6)
    TE = paint('teak', '#b78a55', '#7a5530', '#eac792', rough=0.8, panel=0.42, grime=0.5, wear=0.4, line=0.022)
    RD = paint('boot', '#a5311f', '#5f1a12', '#ea8a68', rough=0.7, grime=0.7, wear=0.6)
    BR = paint('brass', '#c08228', '#643e14', '#ffdc88', rough=0.5, metal=0.25, grime=0.5, wear=0.95)
    OR = paint('orange', '#f06a1a', '#96360c', '#ffd0a0', rough=0.7, blotch=0.2, grime=0.3, wear=0.5)
    MB = paint('round', '#e9ebe6', '#b4bab8', '#ffffff', rough=0.5, blotch=0.2, grime=0.35, wear=0.3)
    NO = paint('nose', '#d23a24', '#7c1c10', '#ffb49a', rough=0.5, blotch=0.3, grime=0.3, wear=0.5)
    WN = glow('window', '#1ba6d8', '#b8f4ff', 1.35)
    LA = glow('lamp', '#ff9a1e', '#ffe09a', 1.7)
    if p:
        GL = glow('glow', *GLOW[p], (0, 1.05, 1.3, 1.6)[n]); M = paint('mark', MARK[p], MARKD[p], '#fff4e0', rough=0.6, blotch=0.6, grime=0.7, wear=0.7)
    TR = (D, D, BR, BR)[n] if p else D
    G = GL if p else WN; tip = {'t': M if p == 't' else NO}.get(p, NO)

    # ================================================================= hull
    part('hull')
    skin(0.0, 0.17, RD, 0.015, rows=2, name='boot'); skin(0.17, 0.24, W, 0.02, rows=1, name='line')
    skin(0.24, 0.72, P, 0.0, rows=3); skin(0.72, 1.0, P, 0.03, rows=2, bevel=0.0, name='strake'); skin(0.985, 1.045, TR, 0.055, 0.16, rows=1, name='gunwale')
    deckplate(TE)
    box((-7.0, 0, 0.72), (0.12, 2.5, 1.36), P, 0.03, (0, math.radians(12), 0), name='transom')
    # stem: a bright bow edge, the sun of the Vanguard on the shoulder, hawse and anchor
    tube([(7.25, 0, 0.02), (7.62, 0, 0.8), (8.06, 0, 1.6), (8.44, 0, 2.42)], 0.075 if n < 2 else 0.12, TR if n > 1 else D, 8, name='stem')
    x = 5.7; y = side_y(x, 0.62) + 0.03; yaw = math.radians(24)
    lathe((x, y, 1.12), [(0, 0.27), (0.05, 0.27), (0.07, 0.22), (0.04, 0.18), (0.11, 0.12), (0.14, 0)], BR, n=18, mirror=True, name='sun', rot=(0, math.radians(90 + 14), math.radians(90) - yaw))
    for q in range(8):
        a = q / 8 * math.tau; box((x + 0.36 * math.cos(a) * math.cos(yaw), y + 0.07 - 0.36 * math.cos(a) * math.sin(yaw), 1.12 + 0.36 * math.sin(a)), (0.15, 0.05, 0.05), BR, 0.0, rot=(0, -a, -yaw), mirror=True, name='ray')
    x = 6.85; y = side_y(x, 0.7) + 0.02; box((x, y + 0.04, 1.42), (0.10, 0.10, 0.52), K, 0.02, (0, 0.5, -0.55), True, 'shank'); box((x + 0.12, y - 0.02, 1.20), (0.44, 0.10, 0.10), K, 0.03, (0, 0.5, -0.55), True, 'fluke')
    # portholes, a row of brass-ringed eyes low on the side
    for x in (-5.2, -4.4, -3.6, -1.0, -0.2, 0.6, 1.4, 2.2):
        y = side_y(x, 0.5); lathe((x, y, 0.92), [(-0.02, 0.115), (0.05, 0.115), (0.05, 0.08)], BR if n else D, 'Y', 12, True, 'port'); lathe((x, y, 0.92), [(0.0, 0.085), (0.035, 0.085), (0.035, 0)], WN if x > -2 else K, 'Y', 12, True, 'portglass')
    if p:   # the path's stripes along the side
        for i, (a, b) in enumerate(((3.2, 3.55), (3.75, 4.0), (4.2, 4.36))[:n]):
            ya, yb = side_y(a, 0.55), side_y(b, 0.55); plate([(a, ya + 0.02, 0.52), (b, yb + 0.02, 0.52), (b + 0.35, side_y(b + 0.35, 0.95) + 0.05, 1.42), (a + 0.35, side_y(a + 0.35, 0.95) + 0.05, 1.42)][::-1], 0.03, M if n < 3 else GL, 0.0, True, 'flash')
    if n >= 2:
        skin(0.40, 0.50, TR, 0.03, rows=1, name='belt'); bolts([(xx, side_y(xx, 0.86) + 0.05, 1.22) for xx in [-6 + 0.6 * i for i in range(14)]], TR, 0.04, 0.05, 'Y', True)
    if top3:
        skin(0.44, 0.47, GL, 0.05, rows=1, i1=6, name='beltglow')
        loft([(0, [(0.42, -0.30), (0.42, 0.30), (-0.5, 0.46), (-0.5, -0.46)]), (0.55, [(0.75, -0.10), (0.75, 0.10), (-0.42, 0.40), (-0.42, -0.40)])], BR, 0.03, loc=(7.05, 0, 0.12), name='ram')
    # rails round the deck, bollards, life rings, winch
    edge = [(ST[i][1], ST[i][3] - 0.10) for i in range(0, 8)]
    if n < 3: rail(edge[:3], deck_z, D); rail(edge[4:], deck_z, D)
    else: rail(edge[:2], deck_z, D); rail(edge[5:], deck_z, D)
    zf = deck_z(6.2) - 0.16
    lathe((6.15, 0, zf), [(0, 0.20), (0.10, 0.20), (0.12, 0.12), (0.30, 0.12), (0.32, 0.20), (0.38, 0.20), (0.40, 0)], D, 'Z', 14, name='capstan'); tube([(6.35, 0.1, zf + 0.05), (7.0, 0.12, deck_z(7.0) - 0.08), (7.15, 0.30, deck_z(7.15) - 0.05)], 0.035, K, 6, True, 'chain')
    tube([(7.95, 0, 2.2), (7.95, 0, 3.0)], 0.022, W, 6, name='jack')

    # ================================================================= house and bridge
    z0 = 1.26; zb = 2.42; zc = 3.22
    loft([(z0, oct8(-1.55, 1.95, 1.36, 0.30)), (zb, oct8(-1.45, 1.72, 1.24, 0.30))], P if not top3 else P, 0.04, name='house')
    loft([(zb, oct8(-1.60, 1.90, 1.35, 0.30)), (zb + 0.09, oct8(-1.60, 1.90, 1.35, 0.30))], TR if n > 1 else P2, 0.02, name='houselip')
    loft([(zb + 0.09, oct8(-0.75, 1.62, 1.06, 0.36)), (zb + 0.36, oct8(-0.75, 1.64, 1.08, 0.36)), (zc, oct8(-0.70, 1.36, 0.94, 0.34))], W, 0.03, name='bridge')
    loft([(zb + 0.40, oct8(-0.60, 1.70, 1.115, 0.36)), (zb + 0.66, oct8(-0.58, 1.60, 1.065, 0.35))], K, 0.0, name='glassframe')
    # the bridge windows: a wide band that glows
    ring0, ring1 = oct8(-0.60, 1.70, 1.125, 0.36), oct8(-0.58, 1.60, 1.075, 0.35)
    for j, k in ((0, 3), (1, 2), (2, 5)):
        a0, b0, a1, b1 = ring0[j], ring0[(j + 1) % 8], ring1[j], ring1[(j + 1) % 8]
        for i in range(k):
            u0, u1 = (i + 0.12) / k, (i + 0.88) / k; L = lambda s, t, u, z: (s[0] + (t[0] - s[0]) * u, s[1] + (t[1] - s[1]) * u, z)
            plate([L(a0, b0, u0, zb + 0.43), L(a0, b0, u1, zb + 0.43), L(a1, b1, u1, zb + 0.63), L(a1, b1, u0, zb + 0.63)], 0.025, WN, 0.0, j != 0, 'window')
    loft([(zc, oct8(-0.82, 1.50, 1.06, 0.36)), (zc + 0.08, oct8(-0.82, 1.50, 1.06, 0.36))], P if n < 2 else TR, 0.02, name='bridgelip')
    box((1.0, 1.36, zb + 0.12), (0.62, 0.72, 0.07), P, 0.02, mirror=True, name='wing'); rail([(0.72, 1.70), (1.28, 1.70), (1.28, 1.2)], zb + 0.14, D, 0.26, 0.3)
    lathe((1.12, 1.56, zb + 0.14), [(0, 0.05), (0.26, 0.05), (0.26, 0.14), (0.44, 0.14), (0.44, 0)], D, 'Z', 12, True, 'lampbody'); lathe((1.24, 1.56, zb + 0.49), [(0, 0.10), (0.05, 0.10), (0.05, 0)], LA, 'X', 12, True, 'lamp')
    for x in (-1.0, -0.2, 0.6): box((x, 1.33, 1.85), (0.34, 0.05, 0.56), P2, 0.02, mirror=True, name='door'); lathe((x + 0.40, 1.31, 1.95), [(0, 0.09), (0.04, 0.09), (0.04, 0)], WN, 'Y', 10, True, 'port')
    for xx in (-1.25, 1.5): lathe((xx, 1.38, 1.75), [(-0.04, 0.10), (-0.04, 0.17), (0.04, 0.17), (0.04, 0.10)], OR, 'Y', 14, True, 'ring')
    # director and mast
    zd = zc + 0.98
    loft([(zc + 0.05, oct8(-0.55, 0.95, 0.66, 0.24)), (zd, oct8(-0.42, 0.72, 0.52, 0.20))], P, 0.03, name='tower'); loft([(zd, oct8(-0.52, 0.86, 0.64, 0.22)), (zd + 0.09, oct8(-0.52, 0.86, 0.64, 0.22))], TR if n > 1 else P2, 0.02, name='towerlip')
    for zz in (zc + 0.36, zc + 0.62): box((0.20, 0.585 - 0.05 * (zz - zc), zz), (0.70, 0.06, 0.10), WN, 0.0, mirror=True, name='slit'); box((0.86 - 0.16 * (zz - zc), 0, zz), (0.06, 0.62, 0.10), WN, 0.0, name='slit')
    lathe((0.25, 0, zd + 0.08), [(0, 0.36), (0.16, 0.34), (0.20, 0.42), (0.42, 0.40), (0.48, 0.26), (0.48, 0)], P, 'Z', 16, name='director'); box((0.42, 0, zd + 0.40), (0.14, 1.30, 0.14), D, 0.03, name='rangefinder'); lathe((0.46, 0.62, zd + 0.40), [(0, 0.09), (0.10, 0.09), (0.10, 0)], G, 'X', 10, True, 'eye')
    mx = -0.95; mt = 6.0 + (0.95 if PI else 0) + (0.35 if PI >= 3 else 0)
    if True:
        for a, b in (((mx + 0.42, 0.0), (mx, 0.0)), ((mx - 0.35, 0.40), (mx, 0.05)), ((mx - 0.35, -0.40), (mx, -0.05))): tube([(*a, zc), (*b, mt - 0.7)], 0.055, D if n < 2 else P2, 8, name='leg')
    tube([(mx, 0, mt - 0.8), (mx, 0, mt + 0.55)], 0.04, D, 8, name='pole')
    for k, zz in enumerate((mt - 0.75, mt - 0.1)): box((mx, 0, zz), (0.07, 1.9 - 0.7 * k, 0.07), D, 0.01, name='yard')
    for y in (-0.88, 0.88): lathe((mx, y, mt - 0.70), [(0, 0.05), (0.08, 0.06), (0.14, 0)], LA, 'Z', 8, name='mastlamp')
    lathe((mx, 0, mt - 1.05), [(0, 0.34), (0.06, 0.36), (0.09, 0.34), (0.09, 0)], P2, 'Z', 14, name='top')
    if not PI: tube([(mx, 0, mt + 0.42), (mx - 0.62, 0.05, mt + 0.30)], 0.0, D) if False else None

    # funnel, raked aft, brass collar and a dark cap
    fx = -2.40; fh = 4.05 if NU < 3 else 3.35
    def oval(cx, a, b, k=14): return [(cx + a * math.cos(q / k * math.tau), b * math.sin(q / k * math.tau)) for q in range(k)]
    loft([(z0, oval(fx, 0.78, 0.66)), (1.9, oval(fx - 0.05, 0.66, 0.55)), (fh, oval(fx - 0.38, 0.58, 0.47))], P, 0.0, name='funnel')
    for za, zz, m in ((fh - 0.02, fh + 0.24, K), (fh - 0.62, fh - 0.36, M if p else NO), (fh - 0.34, fh - 0.27, BR), (fh - 0.71, fh - 0.64, BR)):
        f = lambda z: fx - 0.05 - 0.33 * (z - 1.9) / (fh - 1.9); g = lambda z: 0.66 - 0.08 * (z - 1.9) / (fh - 1.9); loft([(za, oval(f(za), g(za) + 0.035, g(za) * 0.82 + 0.035)), (zz, oval(f(zz), g(zz) + 0.035, g(zz) * 0.82 + 0.035))], m, 0.0, name='collar')
    for s in (1,): tube([(fx + 0.62, 0.22, 1.9), (fx + 0.32, 0.20, fh + 0.30)], 0.045, D, 8, True, 'pipe')
    if n >= 2: 
        for q in range(3): box((fx - 0.02 - 0.05 * q, 0.565 - 0.012 * q, 2.15 + 0.24 * q), (0.55, 0.05, 0.09), GL if n > 2 else K, 0.0, mirror=True, name='louvre')
    # boats
    if n < 3 or p == 'p':
        for s in (1,):
            loft([(0, [(0.52, -0.02), (0.52, 0.02), (-0.44, 0.14), (-0.44, -0.14)]), (0.24, [(0.74, -0.03), (0.74, 0.03), (-0.55, 0.22), (-0.55, -0.22)])], OR, 0.03, True, 'boat', loc=(-2.40, 1.36, 1.95)); box((-2.45, 1.36, 2.22), (1.0, 0.34, 0.05), W, 0.02, mirror=True, name='cover')
            for xx in (-2.75, -1.95): tube([(xx, 1.66, 1.28), (xx, 1.69, 2.35), (xx, 1.36, 2.52)], 0.035, D, 6, True, 'davit')

    # ================================================================= missile deck aft
    c0, c1 = -5.55, -3.35; zv = 1.92; tubes = 0
    if NU < 3 and TI < 3:
        loft([(z0, oct8(c0 - 0.1, c1 + 0.1, 1.26, 0.2)), (zv, oct8(c0, c1, 1.22, 0.2))], P2, 0.03, name='cells')
        R_, C_ = 2, 3
        for i in range(C_):
            for j in range(R_):
                x = c0 + 0.42 + i * 0.68; y = -0.55 + j * 1.10; k = i * 2 + j; open_ = (k in (1, 2, 5)) if not TI else True
                box((x, y, zv + 0.02), (0.60, 0.92, 0.08), P, 0.015, name='cellframe')
                if open_:
                    box((x, y, zv + 0.055), (0.44, 0.44, 0.03), K, 0.0, name='mouth'); r = 0.15 if TI < 2 else 0.17
                    lathe((x, y, zv - 0.05), [(0, r), (0.12, r)], MB, 'Z', 12, name='roundbody'); lathe((x, y, zv + 0.07), [(0, r), (0.16, r * 0.80), (0.30, r * 0.42), (0.36, 0)], tip if TI < 2 else GL, 'Z', 12, name='roundnose')
                    s = -1 if j == 0 else 1; box((x, y + s * 0.42, zv + 0.24), (0.50, 0.05, 0.42), P if n < 2 else P, 0.015, (s * -0.28, 0, 0), name='lid'); box((x, y + s * 0.445, zv + 0.24), (0.30, 0.03, 0.22), (M if p else NO), 0.0, (s * -0.28, 0, 0), name='lidmark')
                else:
                    box((x, y, zv + 0.08), (0.48, 0.74, 0.05), W if k % 2 else P, 0.015, name='hatch'); box((x, y, zv + 0.11), (0.22, 0.10, 0.03), NO, 0.0, name='hatchmark')
        cells = ((c0 + c1) / 2, 0, zv + 0.3)
    if TI >= 2:   # launcher boxes over the shoulder: two at the second step, four big ones on the deck at the third
        def pod(cx, cy, cz, yaw, L, r, tilt, k):
            rot = (0, -tilt, yaw); R = Euler(rot).to_matrix(); at = lambda x, y, z: tuple(Vector((cx, cy, cz)) + R @ Vector((x, y, z)))
            w = r * 2.35 * k
            box(at(0, 0, 0), (L, w + 0.12, r * 2.35 * 2 + 0.10), P, 0.05, rot, True, 'pod')
            for e in (-0.36, 0.36): box(at(L * e, 0, 0), (0.12, w + 0.20, r * 2.35 * 2 + 0.18), TR, 0.02, rot, True, 'podrib')
            for a in range(k):
                for b in range(2):
                    q = at(L / 2, (a - (k - 1) / 2) * r * 2.35, (b - 0.5) * r * 2.35); rr = (0, math.pi / 2 - tilt, yaw)
                    lathe(q, [(-0.02, r * 1.02), (0.03, r * 1.02), (0.03, r * 0.8), (-0.05, r * 0.78), (-0.05, 0)], K, n=12, mirror=True, name='tube', rot=rr); lathe(q, [(-0.04, r * 0.70), (0.06, r * 0.56), (0.20, r * 0.26), (0.25, 0)], GL, n=12, mirror=True, name='roundnose', rot=rr)
            box(at(-0.1, 0, r * 2.35 + 0.07), (L * 0.55, 0.16, 0.03), GL if TI > 2 else M, 0.0, rot, True, 'podmark')
        if TI == 2:
            pod(-0.55, 1.50, 2.02, math.radians(26), 1.5, 0.19, math.radians(28), 2); lathe((-0.6, 1.46, 1.3), [(0, 0.34), (0.35, 0.28), (0.35, 0)], D, 'Z', 14, True, 'mount')
        else:
            loft([(z0, oct8(-5.9, -3.2, 1.45, 0.25)), (1.72, oct8(-5.75, -3.3, 1.35, 0.25))], P2, 0.03, name='cells')
            for x in (-3.75, -5.15): pod(x, 0.80, 2.42, math.radians(14), 1.75, 0.235, math.radians(40), 2); lathe((x - 0.1, 0.78, 1.7), [(0, 0.46), (0.3, 0.36), (0.3, 0)], D, 'Z', 16, True, 'mount'); lathe((x - 0.1, 0.78, 1.7), [(0.02, 0.50), (0.09, 0.50)], BR, 'Z', 16, True, 'mountring')
            pod(-0.55, 1.50, 2.02, math.radians(26), 1.5, 0.19, math.radians(28), 2); lathe((-0.6, 1.46, 1.3), [(0, 0.34), (0.35, 0.28), (0.35, 0)], D, 'Z', 14, True, 'mount')
            cells = (-3.9, 0, 3.0)
    if NU >= 3:   # the nuke, raised out of its silo on a gantry
        YE = paint('hazard', '#f0b41c', '#a06c0c', '#fff0b0', rough=0.6, blotch=0.3, grime=0.6, wear=0.7)
        loft([(z0, oct8(-6.15, -3.0, 1.45, 0.3)), (1.80, oct8(-6.0, -3.1, 1.36, 0.3))], P2, 0.03, name='silo'); lathe((-4.55, 0, 1.76), [(0, 1.02), (0.12, 1.02), (0.14, 0.86), (0.02, 0.82), (0.02, 0)], K, 'Z', 28, name='mouth'); lathe((-4.55, 0, 1.79), [(0, 0.80), (0.015, 0)], GL, 'Z', 28, name='pit')
        for q in range(16):
            a = q / 16 * math.tau; box((-4.55 + 1.12 * math.cos(a), 1.12 * math.sin(a), 1.87), (0.22, 0.34, 0.08), YE if q % 2 else K, 0.0, rot=(0, 0, a), name='hazard')
        for s in (1,): loft([(0, [(-1.0, -0.06), (1.0, -0.06), (1.0, 0.06), (-1.0, 0.06)]), (0.95, [(-0.72, -0.06), (0.72, -0.06), (0.72, 0.06), (-0.72, 0.06)])], P, 0.02, True, 'door', loc=(-4.55, 1.16, 1.84), rot=(math.radians(-24), 0, 0)); box((-4.55, 1.40, 2.25), (0.95, 0.05, 0.16), YE, 0.0, (math.radians(-24), 0, 0), True, 'doormark')
        tilt = (0, math.radians(-10), 0); c = (-4.45, 0, 1.78); R = Euler(tilt).to_matrix(); at = lambda x, y, z: tuple(Vector(c) + R @ Vector((x, y, z))); L, r = 3.75, 0.50
        lathe(c, [(0, 0), (0, r * 0.92), (0.1, r), (L * 0.60, r)], MB, 'Z', 24, name='bomb', rot=tilt); lathe(c, [(L * 0.60, r), (L * 0.72, r * 0.93), (L * 0.84, r * 0.70), (L * 0.94, r * 0.38), (L, 0)], NO, 'Z', 24, name='bombnose', rot=tilt)
        for z in (0.10, 0.56): lathe(c, [(L * z, r * 1.03), (L * (z + 0.055), r * 1.03)], YE, 'Z', 24, name='band', rot=tilt); 
        for z in (0.09, 0.158, 0.55, 0.618): lathe(c, [(L * z, r * 1.04), (L * z + 0.03, r * 1.04)], K, 'Z', 24, name='band', rot=tilt)
        for q in range(4):
            a = q * math.pi / 2 + math.pi / 4; ca, sa = math.cos(a), math.sin(a); bm = bmesh.new(); w = 0.035; pts = [(r * 0.9, -0.02), (r * 1.75, -0.02), (r * 1.75, 0.35), (r * 0.9, 0.95)]
            A = [bm.verts.new((d * ca - w * sa, d * sa + w * ca, z)) for d, z in pts]; B = [bm.verts.new((d * ca + w * sa, d * sa - w * ca, z)) for d, z in pts]; bm.faces.new(A); bm.faces.new(B[::-1])
            for i in range(4): bm.faces.new((A[i], B[i], B[(i + 1) % 4], A[(i + 1) % 4]))
            _add(bm, 'fin', NO, 0.01, loc=c, rot=tilt)
        for fa in (math.radians(-59), math.radians(121)):   # the trefoil, on the side you see and its twin
            for q in range(3):
                bm = bmesh.new(); a0 = q * math.tau / 3 + math.pi / 2 - 0.5; vs = []
                for rr in (0.09, 0.30):
                    vs.append([bm.verts.new(((r + 0.02) * math.cos(fa + rr * math.cos(a0 + t / 4.0) / r), (r + 0.02) * math.sin(fa + rr * math.cos(a0 + t / 4.0) / r), L * 0.37 + rr * math.sin(a0 + t / 4.0))) for t in range(5)])
                for i in range(4): bm.faces.new((vs[0][i], vs[0][i + 1], vs[1][i + 1], vs[1][i]))
                o = _add(bm, 'trefoil', K, loc=c, rot=tilt); md = o.modifiers.new('s', 'SOLIDIFY'); md.thickness = 0.02
            for rr, zz, m, off in ((0.40, 0.37, YE, 0.004), (0.055, 0.37, K, 0.024)):
                bm = bmesh.new(); cv = bm.verts.new(((r + off) * math.cos(fa), (r + off) * math.sin(fa), L * zz)); ring = [bm.verts.new(((r + off) * math.cos(fa + rr * math.cos(t / 20 * math.tau) / r), (r + off) * math.sin(fa + rr * math.cos(t / 20 * math.tau) / r), L * zz + rr * math.sin(t / 20 * math.tau))) for t in range(20)]
                for i in range(20): bm.faces.new((cv, ring[i], ring[(i + 1) % 20]))
                o = _add(bm, 'badge', m, loc=c, rot=tilt); md = o.modifiers.new('s', 'SOLIDIFY'); md.thickness = 0.012
        for s in (1,):   # gantry arms
            tube([(-3.25, 0.62, 1.78), (-3.42, 0.60, 4.1)], 0.075, P, 8, True, 'gantry'); 
            for z in (2.5, 3.3, 4.0): tube([(-3.36, 0.60, z), at(0.30, 0.42, z - 1.78)], 0.05, BR, 6, True, 'clamp')
        for z in (2.2, 2.9, 3.6): tube([(-3.28, -0.62, z), (-3.36, 0.62, z + 0.35)], 0.03, D, 6, name='brace'); tube([(-3.36, 0.62, z), (-3.28, -0.62, z + 0.35)], 0.03, D, 6, name='brace')
        cells = (-4.8, 0, 3.6)
    # stern: a landing circle, the flag
    if TI < 3 and NU < 3:
        lathe((-6.25, 0, 1.262), [(0, 0.52), (0.012, 0.52), (0.012, 0.44), (0, 0.44)], W, 'Z', 24, name='circle')
        for y in (-0.16, 0.16): box((-6.25, y, 1.27), (0.36, 0.07, 0.02), W, 0.0, name='h')
        box((-6.25, 0, 1.27), (0.07, 0.30, 0.02), W, 0.0, name='h')
    FL = M if p else NO; tube([(-7.05, 0, 1.3), (-7.25, 0, 2.95)], 0.028, BR, 6, name='staff'); bmf = [(-7.23 - 0.15 * i, 2.90 - 0.03 * i, 0.06 * math.sin(i * 1.5)) for i in range(7)]
    for i, ((xa, za, ya), (xb, zb_, yb)) in enumerate(zip(bmf, bmf[1:])): plate([(xa, ya, za - 0.50), (xb, yb, zb_ - 0.50), (xb, yb, zb_), (xa, ya, za)], 0.02, FL if i % 6 else W, 0.0, name='flag')

    # ---- Radar Picket: tall mast, then a dish that covers the whole map, then deck guns
    mg = None
    if PI:
        lathe((mx, 0, mt - 0.32), [(0, 0.20), (0.10, 0.24), (0.16, 0.24), (0.16, 0)], P2, 'Z', 12, name='crow')
        part('mg'); mg = (mx, 0, mt + 0.12); k = 1 + 0.15 * (PI - 1)
        for i in range(5): box((mx + 0.16, (i - 2) * 0.26 * k, mt + 0.22), (0.05, 0.22 * k, 0.40 * k), GL if i % 2 == 0 else P, 0.01, (0, -0.22, 0), name='array')
        box((mx + 0.05, 0, mt + 0.22), (0.10, 1.35 * k, 0.08), TR, 0.02, name='arraybar'); box((mx, 0, mt + 0.10), (0.22, 0.26, 0.14), D, 0.02, name='arrayfoot'); part('hull')
        for y in (0.42,): lathe((-0.45, y + 0.35, zc + 0.10), [(0, 0.05), (0.18, 0.05), (0.24, 0.20), (0.40, 0.24), (0.52, 0.18), (0.58, 0)], W, 'Z', 14, True, 'dome')
    if PI >= 2:   # the big dish on the missile deck's shoulder
        rot = (0, math.radians(-42), 0) if False else (math.radians(38), math.radians(-12), 0); c = (-2.35, 0, fh + 0.55); R = Euler(rot).to_matrix()
        tube([(-2.55, 0, fh + 0.1), c], 0.10, D, 8, name='dishpost'); rr = 1.18 if PI == 2 else 1.38
        lathe(c, [(0.0, 0.0), (0.03, rr * 0.35), (0.13, rr * 0.70), (0.30, rr * 0.98), (0.34, rr), (0.30, rr * 1.02), (0.05, rr * 0.72), (-0.08, rr * 0.35), (-0.12, 0)], W, 'Z', 28, name='dish', rot=rot); lathe(c, [(0.31, rr * 0.985), (0.37, rr * 1.03)], TR, 'Z', 28, name='dishrim', rot=rot)
        lathe(c, [(0.155, rr * 0.70), (0.175, rr * 0.74)], GL, 'Z', 28, name='dishring', rot=rot); lathe(c, [(0.04, rr * 0.36), (0.055, rr * 0.40)], GL, 'Z', 24, name='dishring', rot=rot)
        for q in range(3):
            a = q / 3 * math.tau + 0.5; tube([tuple(Vector(c) + R @ Vector((rr * 0.8 * math.cos(a), rr * 0.8 * math.sin(a), 0.2))), tuple(Vector(c) + R @ Vector((0, 0, 0.92)))], 0.022, D, 6, name='strut')
        lathe(tuple(Vector(c) + R @ Vector((0, 0, 0.84))), [(0, 0.05), (0.05, 0.12), (0.16, 0.12), (0.22, 0)], GL, 'Z', 12, name='feed', rot=rot)
    if PI >= 3:
        for x, y, zz in ((3.0, 1.30, 1.36), (-1.75, 1.50, 1.28), (-6.2, 0.95, 1.28)):   # quick guns under white domes
            lathe((x, y, zz), [(0, 0.27), (0.22, 0.25), (0.26, 0.30), (0.34, 0.30), (0.36, 0)], D, 'Z', 14, True, 'ciwsfoot'); lathe((x, y, zz + 0.36), [(0, 0.23), (0.34, 0.23), (0.50, 0.17), (0.58, 0)], W, 'Z', 14, True, 'ciwsdome'); lathe((x, y, zz + 0.44), [(0, 0.24), (0.07, 0.24)], GL, 'Z', 14, True, 'ciwsband')
            for a in (-0.06, 0.06): lathe((x + 0.18, y + a, zz + 0.40), [(0, 0.045), (0.75, 0.04), (0.75, 0)], D, n=8, mirror=True, name='ciwsbarrel')
        lathe((-4.45, 0, zv), [(0, 0.72), (0.12, 0.74), (0.14, 0.62), (0.14, 0)], BR, 'Z', 20, name='domebase') if False else None

    # ================================================================= main guns (turn; the barrels slide back)
    def gunhouse(x, y, z, k, twin, prt, prtg):
        part(prt); lathe((x, y, z - 0.1), [(0, 0.78 * k), (0.16, 0.78 * k), (0.16, 0)], D, 'Z', 22, name='ring')
        sh = lambda s: [(q[0] * k, q[1] * k) for q in s]
        loft([(0, sh(oct8(-0.95, 0.90, 0.80, 0.28))), (0.30 * k, sh(oct8(-1.02, 0.98, 0.86, 0.30))), (0.72 * k, sh(oct8(-0.85, 0.45, 0.64, 0.26)))], P, 0.04, name='gunhouse', loc=(x, y, z + 0.06))
        box((x - 0.30 * k, y, z + 0.80 * k), (0.42 * k, 0.40 * k, 0.12 * k), D, 0.03, name='sight'); box((x + 0.60 * k, y, z + 0.60 * k), (0.42 * k, 0.70 * k, 0.05), (M if p else P2), 0.0, (0, 0.72, 0), name='facemark')
        if n >= 2: loft([(0.28 * k, sh(oct8(-1.05, 1.01, 0.89, 0.30))), (0.35 * k, sh(oct8(-1.05, 1.01, 0.89, 0.30)))], TR, 0.0, name='trim', loc=(x, y, z + 0.06))
        part(prtg); gz = z + 0.40 * k; gx = x + 0.72 * k; L = (1.55 if not NU else 1.75 + 0.20 * NU) * k; r = (0.095 if not NU else 0.115 + 0.018 * NU) * k
        for s in ((-0.30, 0.30) if twin else (0.0,)):
            yy = y + s * k; box((gx + 0.05, yy, gz), (0.36 * k, 0.40 * k, 0.40 * k), P2, 0.05, name='mantlet')
            lathe((gx, yy, gz), [(0.1, 0), (0.1, r * 1.9), (0.42 * k, r * 1.7), (0.46 * k, r * 1.25), (L * 0.88, r), (L * 0.88, r * 1.55), (L, r * 1.5), (L + 0.02, r * 1.1), (L + 0.02, r * 0.62), (L - 0.12, 0)], D, n=14, name='barrel', rot=(0, math.radians(90 - 7), 0))
            for q in range(max(1, NU) if NU else (1 if p else 0)):
                b = 0.55 * k + q * 0.24 * k; lathe((gx, yy, gz), [(b, r * 1.42), (b + 0.12 * k, r * 1.38)], GL if NU >= 2 else (M if p else TR), n=14, name='band', rot=(0, math.radians(90 - 7), 0))
        return gx, gz, L
    zt = deck_z(4.45) - 0.10; gx, gz, L = gunhouse(4.45, 0, zt, 1.0 if not NU else 1.0 + 0.06 * NU, True, 'turret', 'gun')
    if not PI:   # a second turret behind and above the first
        part('hull'); lathe((2.72, 0, 1.3), [(0, 0.80), (0.72, 0.74), (0.72, 0)], P2, 'Z', 20, name='barbette'); mg = (2.72, 0, 2.02); gunhouse(2.72, 0, 2.04, (0.80, 0.82, 0.88, 0.94)[NU], True, 'mg', 'mg')
    part('hull')
    return {'turret': (4.45, 0, zt), 'gun': (gx, 0, gz), 'mg': mg, 'muzzle': cells, 'muzzle_on': 'hull', 'recoil': 0.30}
