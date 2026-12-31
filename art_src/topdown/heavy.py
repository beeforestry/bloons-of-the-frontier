"""The anti-tank trooper, after Rafa's own two pictures: a big man in thick olive and sand plate, closed helmet with a red visor and breathing hoses, a square pack,
a six-tube rocket launcher on the right shoulder and an AK with orange wood in the left hand. 0 olive, 1 desert sand with an orange band and spare rockets, 2 dark steel with a rocket rack and red lamps.
Poses 0-5 one stride, 6 the AK firing, 7 the rockets leaving. Original work."""
from human import *
from mathutils import Euler
from parts import _add
REAL = True; W, MID = 6.6, -0.45; FP = False # True = for first person (solid.py)
KIT = [dict(ar='#8c8466', dk='#67624b', ln='#a5977a', pk='#80785f', wb='#7a6248', mk=None, vis='#c8180e', st='#5b4836', su='#2b2e38', ri='#343844'),
       dict(ar='#ab8e5c', dk='#8f7850', ln='#a88f62', pk='#9c8458', wb='#5f4836', mk='#d8641c', vis='#c8300e', st='#4a382a', su='#33302c', ri='#3e3a34'),
       dict(ar='#5b615f', dk='#434848', ln='#646966', pk='#4d5352', wb='#38302a', mk='#c02a1a', vis='#d81c10', st='#2a2420', su='#22242b', ri='#2c2f38')]
LC = lambda m: V((0.10, -0.66 * m.w, 3.10 + m.bob)) # the middle of the launcher: over the right shoulder, beside the head
def ak(g, look):
    """g(x, y, z) = a point of the rifle: x forward from the pistol grip."""
    GM = plain('gunmetal', '#2a2b2d', 0.40, 0.6); WD = wood('akwood', '#a4521f'); MG = plain('bakelite', '#a34d20', 0.38, 0.0, 0.5); ST = steel('barrel', '#4a4d50', 0.36); f = lambda a, b, r, mt, n=10: limb([g(*a), g(*b)], [r, r], mt, n, 1, round_=False)
    e = (g(1, 0, 0) - g(0, 0, 0)).to_track_quat('X', 'Z').to_euler(); bx = lambda c, s, mt, bv=0.015, t=0.0: box(g(*c), s, mt, bv, (e[0], e[1] + t, e[2]))
    bx((0.22, 0, 0.03), (0.66, 0.085, 0.15), GM, 0.02); limb([g(-0.10, 0, 0.10), g(0.18, 0, 0.125), g(0.50, 0, 0.11)], [0.040, 0.044, 0.040], GM, 10, 3); bx((0.66, 0, 0.0), (0.36, 0.105, 0.105), WD, 0.035); bx((0.66, 0, 0.115), (0.34, 0.075, 0.075), WD, 0.03)
    f((0.52, 0, 0.045), (1.36, 0, 0.045), 0.026, ST); f((0.80, 0, 0.115), (1.02, 0, 0.115), 0.026, ST); f((1.30, 0, 0.045), (1.44, 0, 0.045), 0.040, GM); limb([g(1.18, 0, 0.05), g(1.18, 0, 0.19)], [0.026, 0.016], GM, 8, 1); bx((0.50, 0, 0.155), (0.10, 0.05, 0.05), GM, 0.01)
    P = [(0.315 + 0.30 * (i / 7) ** 1.7, -0.03 - 0.44 * i / 7) for i in range(8)]; [bx(((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2), (0.155, 0.072 if i % 2 else 0.080, math.hypot(b[0] - a[0], b[1] - a[1]) + 0.012), MG, 0.012, -math.atan2(b[0] - a[0], a[1] - b[1])) for i, (a, b) in enumerate(zip(P, P[1:]))]
    limb([g(-0.02, 0, -0.03), g(-0.09, 0, -0.21)], [0.050, 0.046], plain('grip', '#3a2a20', 0.6), 8, 1); limb([g(0.02, 0, -0.06), g(0.10, 0, -0.13), g(0.20, 0, -0.07)], [0.012] * 3, GM, 6, 2)
    limb([g(-0.10, 0, 0.06), g(-0.58, 0, 0.03)], [0.024, 0.024], GM, 8, 1); limb([g(-0.10, 0, -0.01), g(-0.56, 0, -0.15)], [0.020, 0.020], GM, 8, 1); bx((-0.60, 0, -0.06), (0.05, 0.07, 0.26), GM, 0.015)
def launcher(m, k, look, pose):
    """Six tubes, two wide and three high, in a boxed housing with ribs, a carrying rail, a sight and a grip."""
    A = paint('tube', k['ln'], '#3a3428', '#d8d0b4', rough=0.6, grime=0.7, wear=0.8); D = plain('gunmetal', '#2a2b2d', 0.40, 0.6); BK = plain('bore', '#070707', 0.95); MK = paint('mark', k['mk'], '#222', '#fff', grime=0.45, wear=0.7) if k['mk'] else None
    c = LC(m) + V((-0.07 if pose == 7 else 0, 0, 0)); p = lambda x, y, z: c + V((x, y, z)); L0, L1, hw, hh = -0.92, 0.86, 0.265, 0.36
    def shell(x0, x1, gw, mt, bv=0.02):
        q = 0.09 + gw * 0.3; w_, h_ = hw + gw, hh + gw; P = [(-w_ + q, -h_), (w_ - q, -h_), (w_, -h_ + q), (w_, h_ - q), (w_ - q, h_), (-w_ + q, h_), (-w_, h_ - q), (-w_, -h_ + q)]; bm = bmesh.new(); a, b = [[bm.verts.new(p(x, y, z)) for y, z in P] for x in (x0, x1)]; bm.faces.new(a); bm.faces.new(b[::-1]); [bm.faces.new((a[i], a[(i + 1) % 8], b[(i + 1) % 8], b[i])) for i in range(8)]; return _add(bm, 'housing', mt, bv)
    shell(L0 + 0.06, L1 - 0.05, 0.0, A); [shell(x - d, x + d, 0.028, A, 0.012) for x, d in ((L0 + 0.10, 0.09), (-0.42, 0.045), (0.12, 0.045), (L1 - 0.10, 0.10))]
    if MK: shell(0.36, 0.46, 0.012, MK, 0.004)
    for y in (-1, 1): # tubes: a dark hole with a steel lip, open at both ends
        for z in (-1, 0, 1):
            for x, s in ((L1, 1), (L0, -1)): b_ = p(x, y * 0.125, z * 0.220); lathe(tuple(b_), [(-0.02 * s, 0.088), (0.022 * s, 0.112), (0.030 * s, 0.104), (0.030 * s, 0.090), (-0.02 * s, 0.086)], D, 'X', 20); limb([b_ - V((0.03 * s, 0, 0)), b_ + V((0.012 * s, 0, 0))], [0.090, 0.090], BK, 18, 1, round_=False); look and s > 0 and blob(b_ - V((0.0, 0, 0)), (0.05, 0.062, 0.062), paint('warhead', ('', '#c8b890', '#a02418')[look], '#333', '#fff', grime=0.4, wear=0.4), n=14)
    box(p(0.02, -hw - 0.05, 0.02), (0.62, 0.10, 0.42), A, 0.03); [box(p(0.02, -hw - 0.105, -0.10 + i * 0.075), (0.36, 0.02, 0.028), D, 0.006) for i in range(4)]; box(p(-0.15, 0, hh + 0.05), (0.80, 0.16, 0.08), A, 0.025); box(p(0.42, 0.04, hh + 0.06), (0.22, 0.12, 0.12), D, 0.02); blob(p(0.54, 0.04, hh + 0.07), (0.012, 0.04, 0.04), plain('lens', '#7a2f12', 0.05, 0.4, 1.0), n=12); box(p(-0.05, hw + 0.03, -0.05), (0.40, 0.06, 0.34), A, 0.02)
    [bolts([tuple(p(x, -hw - 0.03, z)) for x in (L0 + 0.10, -0.42, L1 - 0.10) for z in (-0.22, 0.22)], D, 0.022, 0.02, 'Y')]
    return p(0.36, 0.02, -hh - 0.17), p, D
@cached
def armour(name, col, rust=0.85, mud=0.55):
    """Field paint on thick plate: two sprayed tones, edges rubbed pale and then through to rust, rain runs, dirt where plates meet, mud from the knees down."""
    t = NT(name); b = lin(col); c = t.mix(t.ramp(t.noise(1.6, 6, 0.65), 0.32, 0.70), dk(b, 0.70), dk(b, 1.10)); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(14.0, 5, 0.7), 0.52, 0.74), 0.30), c, dk(b, 0.55)); up = t.nd('ShaderNodeSeparateXYZ'); t.l.new(t.geo.outputs['Normal'], up.inputs[0])
    c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(6.0, 6, 0.72, (1.7, 1.7, 0.28)), 0.50, 0.68), 0.55), c, lin('#342a1c')); c = t.mix(t.math('MULTIPLY', t.math('MULTIPLY', t.ramp(up.outputs[2], 0.35, 0.95), t.ramp(t.noise(2.4, 6, 0.66), 0.42, 0.66)), 0.34), c, lin('#8d7a58'))
    wide, thin = t.edge(0.055), t.edge(0.022); c = t.mix(t.math('MULTIPLY', t.math('MULTIPLY', wide, t.ramp(t.noise(7.0, 6, 0.72), 0.34, 0.56)), 0.75), c, tuple(min(1, v * 1.6 + 0.02) for v in b[:3]) + (1.0,)); chip = t.math('MAXIMUM', t.math('MULTIPLY', thin, t.ramp(t.noise(9.0, 6, 0.75), 0.44, 0.52)), t.math('MULTIPLY', t.ramp(t.noise(11.0, 7, 0.80), 0.625, 0.655), 0.9))
    c = t.mix(t.math('MULTIPLY', chip, rust, True), c, t.mix(t.ramp(t.noise(25.0, 3), 0.4, 0.6), lin('#54301b'), lin('#7a4a26'))); occ = t.ramp(t.ao(0.16), 0.25, 0.95); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, occ), 0.86, True), c, lin('#15110c')); low = t.math('MULTIPLY', t.ramp(t.sep.outputs[2], 1.0, 0.1), t.ramp(t.noise(3.0, 6, 0.66), 0.40, 0.64)); c = t.mix(t.math('MULTIPLY', low, mud), c, lin('#5e4a32'))
    r = t.math('ADD', t.math('MULTIPLY', t.ramp(t.noise(5.0, 6, 0.65), 0.3, 0.7), 0.24), 0.40); return t.done(c, t.math('ADD', r, t.math('MULTIPLY', chip, 0.3), True), 0.0, [(t.noise(34.0, 4, 0.6), 0.10, 0.010), (chip, -0.3, 0.008)])
# ---- plates: an outline laid on any curved surface S(u, v), pushed out by `lift`, `t` thick
def rib(P, m, n=14, name='limb'): Q, R = zip(*P); return limb(list(Q), list(R), m, n, 1, round_=False, name=name)
def nrm(S, u, v, O):
    e = 1e-3; p = S(u, v); n = (S(u + e, v) - S(u - e, v)).cross(S(u, v + e) - S(u, v - e)); n = n.normalized() if n.length > 1e-12 else (p - O).normalized(); return p, (n if n.dot(p - O) >= 0 else -n)
FLAT = 'bolts' # the name of what lies nearly flush: solid.py paints it on the light copy instead of modelling it
def panel(P, S, O, m, t=0.05, lift=0.0, bv=0.012, step=(0.22, 0.22), name='plate'):
    """A closed armour plate: its outline P in (u, v), cut into squares so that it bends with S, a bevelled edge. O = a point inside the body."""
    bm = bmesh.new(); bm.faces.new([bm.verts.new((u, v, 0)) for u, v in P])
    for ax, st in enumerate(step):
        lo, hi = min(p[ax] for p in P), max(p[ax] for p in P); n = max(1, int(math.ceil((hi - lo) / st))) if st else 1
        for i in range(1, n): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=V((lo + (hi - lo) * i / n,) * 2 + (0,)), plane_no=V((1 - ax, ax, 0)))
    bm.verts.index_update(); uv = [(w.co.x, w.co.y) for w in bm.verts]; fs = [[w.index for w in f.verts] for f in bm.faces]; ed = [(e.verts[0].index, e.verts[1].index) for e in bm.edges if e.is_boundary]; bm.free(); bm = bmesh.new(); A, B = [], []
    for u, v in uv: p, n = nrm(S, u, v, O); A.append(bm.verts.new(p + n * lift)); B.append(bm.verts.new(p + n * (lift - t)))
    RM = bm.faces.layers.int.new('rim') # side walls and backs: the light copy for far away and for phones goes without them
    for f in fs: bm.faces.new([A[i] for i in f]); bm.faces.new([B[i] for i in f[::-1]])[RM] = 1
    for a, b in ed: bm.faces.new((A[a], A[b], B[b], B[a]))[RM] = 1
    o = _add(bm, name, m, bv, 2, smooth=True); return o
def cut(u0, u1, v0, v1, cu, cv=None, only='abcd'):
    """A rectangle with its corners cut off (a = low u, low v; then round: b high u low v, c high high, d low high)."""
    cv = cu if cv is None else cv; o = []
    for k, (u, v), (a, b) in (('a', (u0, v0), ((0, cv), (cu, 0))), ('b', (u1, v0), ((-cu, 0), (0, cv))), ('c', (u1, v1), ((0, -cv), (-cu, 0))), ('d', (u0, v1), ((cu, 0), (0, -cv)))): o += [(u + a[0], v + a[1]), (u + b[0], v + b[1])] if k in only else [(u, v)]
    return o
def stud(S, u, v, O, m, r=0.018, h=0.014, lift=0.0, n=8): p, d = nrm(S, u, v, O); return limb([p + d * (lift - 0.01), p + d * (lift + h)], [r, r * 0.8], m, n, 1, round_=False, name=FLAT)
def slot(S, O, u0, u1, v0, v1, m, lift=0.0): return panel([(u0, v0), (u1, v0), (u1, v1), (u0, v1)], S, O, m, 0.02, lift + 0.003, 0.0, (0.3, 0.3), FLAT)
def pouch(S, O, u0, u1, v0, v1, d, m, st, up=1):
    """A webbing pocket: body, flap, strap and stud. v1 = its top."""
    if up < 0: v0, v1 = v1, v0
    w, h = u1 - u0, v1 - v0; q = lambda a, b, c, e: [(u0 + w * a, v0 + h * c), (u0 + w * b, v0 + h * c), (u0 + w * b, v0 + h * e), (u0 + w * a, v0 + h * e)]
    panel(q(0, 1, 0, 1), S, O, m, d, d, 0.022); panel(q(-0.04, 1.04, 0.56, 1.05), S, O, m, 0.03, d + 0.014, 0.010, name=FLAT); panel(q(0.36, 0.64, 0.18, 1.02), S, O, st, 0.02, d + 0.026, 0.004, name=FLAT); stud(S, u0 + w * 0.5, v0 + h * 0.34, O, st, 0.016, 0.012, d + 0.026)
def shape(secs, m, bv=0.02, name='plate'):
    """Cross sections with the same number of points, joined and closed at both ends."""
    bm = bmesh.new(); L = [[bm.verts.new(p) for p in s] for s in secs]; n = len(L[0]); bm.faces.new(L[0][::-1]); bm.faces.new(L[-1])
    for a, b in zip(L, L[1:]): [bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])) for i in range(n)]
    return _add(bm, name, m, bv, 2, smooth=True)
def tubeframe(a, b, fw):
    """A limb's own surface: round it (angle from `fw`, towards the second hint), along it (0..1)."""
    d = (b - a).normalized(); f = V(fw); f = (f - d * f.dot(d)).normalized(); return d, f
def around(a, b, fw, sd, R):
    d, f = tubeframe(a, b, fw); s = d.cross(f); s = s if s.dot(V(sd)) >= 0 else -s; r = R if callable(R) else (lambda t, q=R: q); return (lambda u, t: a.lerp(b, t) + (f * math.cos(u) + s * math.sin(u)) * r(t))
def band(S, O, v0, v1, m, lift=0.012, u0=-math.pi, u1=math.pi, t=0.03): return panel([(u0, v0), (u1, v0), (u1, v1), (u0, v1)], S, O, m, t, lift, 0.006, (0.42, 0))
sup = lambda d, n=2.6: d * (abs(d.x) ** n + abs(d.y) ** n + abs(d.z) ** n) ** (-1 / n) # a ball pressed towards a box

def helmet(m, k, M):
    A, B, D, WB, SL, MK, HS = (M[c] for c in ('A', 'B', 'D', 'WB', 'SL', 'MK', 'HS')); hz = m.hz; O = hz(-0.02, 0, 0.0)
    E = lambda x=0.275, y=0.232, z=0.262, c=0.05: (lambda u, v: hz(-0.02 + x * math.cos(v) * math.cos(u), y * math.cos(v) * math.sin(u), c + z * math.sin(v))) # round the head, up
    R = lambda x=0.275, z=0.262, y=0.232: (lambda u, v: hz(-0.02 + x * math.cos(v) * math.sqrt(1 - min(0.9, (u / y) ** 2)), u, 0.05 + z * math.sin(v) * math.sqrt(1 - min(0.9, (u / y) ** 2)))) # over the head: sideways, from the brow (0) to the nape (pi)
    h = Body(); h.ball(hz(-0.03, 0, 0.05), (0.262, 0.222, 0.250)); h.ball(hz(-0.05, 0, -0.10), (0.205, 0.195, 0.175)); h.bone(hz(0.03, 0.085, -0.14), hz(0.03, -0.085, -0.14), 0.13, 0.13); melt(h.pieces(), SL, 0.021, 2, 'helmet')
    S, C = E(), R(); H = lambda *a, name='helmet', **q: panel(*a, name=name, **q)
    for s in (1, -1):
        f = lambda P: [(s * u, v) for u, v in P]
        H(f([(0.0, 0.30), (0.95, 0.26), (1.45, 0.06), (2.2, 0.02), (math.pi, 0.02), (math.pi, 0.62), (1.6, 0.86), (0.75, 0.80), (0.0, 0.92)]), S, O, A, t=0.04, lift=0.012, step=(0.3, 0.25)) # shell, one half
        H([(s * a, b) for a, b in ((0.0, 0.62), (0.165, 0.66), (0.195, 1.0), (0.195, 2.3), (0.0, 2.45))], C, O, A, t=0.04, lift=0.008, step=(0.10, 0.2)) # crown
        H(f([(1.12, 0.02), (2.05, 0.0), (2.2, -0.34), (1.95, -0.74), (1.45, -0.80), (1.05, -0.46)]), E(0.268, 0.226), O, A, t=0.05, lift=0.024) # cheek guard with the ear piece
        H(f([(0.30, -0.24), (0.72, -0.20), (1.12, -0.10), (1.16, -0.44), (0.86, -0.78), (0.42, -0.84), (0.24, -0.66)]), E(0.300, 0.236), O, A, t=0.05, lift=0.010, step=(0.2, 0.2)) # jaw
        H(f([(0.42, -0.36), (0.88, -0.30), (0.84, -0.40), (0.42, -0.46)]), E(0.300, 0.236), O, SL, t=0.02, lift=0.014, name=FLAT)
        H(f([(2.05, -0.02), (math.pi, -0.02), (math.pi, -0.66), (2.35, -0.66), (2.12, -0.36)]), E(0.268, 0.226), O, B, t=0.05, lift=0.014) # nape
        c = hz(-0.035, s * 0.236, -0.005); q = lambda P: [(s * a, r) for a, r in P]
        lathe(tuple(c), q([(0, 0.104), (0.030, 0.100), (0.036, 0.086), (0.020, 0.080), (0.020, 0.060), (0.044, 0.056), (0.050, 0.044), (0.050, 0.0)]), B, 'Y', 24, name='helmet'); [stud(lambda u, v, c=c: c + V((u, s * 0.034, v)), 0.092 * math.cos(a), 0.092 * math.sin(a), c - V((0, s, 0)), D, 0.010, 0.010) for a in np.linspace(0, math.tau, 7)[:-1]]
        P_, _ = smoothed([hz(0.262, s * 0.085, -0.215), hz(0.215, s * 0.205, -0.272), hz(0.055, s * 0.283, -0.245), hz(-0.10, s * 0.262, -0.165), hz(-0.20, s * 0.20, -0.13)], [1] * 5, 9); limb(P_, [0.043 if i % 2 else 0.032 for i in range(len(P_))], HS, 12, 1, name='helmet'); lathe(tuple(hz(0.245, s * 0.098, -0.212)), [(-0.03, 0.050), (0.03, 0.050), (0.03, 0.0)], D, 'Y', 14, name='helmet')
        H([(s * a, b) for a, b in ((0.125, 0.80), (0.150, 0.80), (0.150, 2.25), (0.125, 2.25))], C, O, B, t=0.03, lift=0.026, step=(0, 0.2)) # rails beside the ridge
        [stud(S, s * u, v, O, D, 0.011, 0.010, 0.012) for u, v in ((0.72, 0.34), (1.30, 0.22), (2.1, 0.14), (2.7, 0.14))]
        H(f([(1.35, 0.30), (2.0, 0.28), (1.95, 0.52), (1.45, 0.55)]), S, O, B, t=0.03, lift=0.022, name=FLAT)
    G = E(0.312, 0.252); H([(-1.10, 0.05), (-0.98, 0.20), (0.98, 0.20), (1.10, 0.05), (1.12, 0.36), (0.55, 0.52), (-0.55, 0.52), (-1.12, 0.36)], G, O, A, t=0.085, lift=0.0, step=(0.2, 0.2), bv=0.014) # brow, standing out over the glass
    H([(-0.98, 0.13), (0.98, 0.13), (1.02, -0.02), (0.80, -0.17), (0.34, -0.20), (0.12, -0.08), (-0.12, -0.08), (-0.34, -0.20), (-0.80, -0.17), (-1.02, -0.02)], E(0.276, 0.226), O, plain('visor', k['vis'], 0.07, 0.25, 1.0), t=0.03, lift=0.004, step=(0.18, 0), bv=0.004)
    ridge = lambda a, b, w, l, mt, t=0.04: H(cut(-w, w, a, b, 0.018, 0.08), C, O, mt, t=t, lift=l, step=(0, 0.2)); ridge(0.42, 2.45, 0.066, 0.046, MK or A, 0.07); ridge(0.40, 0.86, 0.082, 0.060, A, 0.05); ridge(1.35, 1.95, 0.078, 0.060, B, 0.05); [H([(-0.040, a), (0.040, a), (0.040, a + 0.06), (-0.040, a + 0.06)], C, O, SL, t=0.02, lift=0.063, step=(0, 0), name=FLAT) for a in (0.50, 0.64, 1.46, 1.60, 1.74)]
    sec = lambda x, w, z0, z1, c: [hz(x, y, z) for y, z in ((-w, z0 + c), (-w + c, z0), (w - c, z0), (w, z0 + c), (w, z1 - c), (w - c * 1.6, z1), (-w + c * 1.6, z1), (-w, z1 - c))]
    shape([sec(0.15, 0.105, -0.30, -0.07, 0.03), sec(0.285, 0.088, -0.285, -0.075, 0.03), sec(0.345, 0.062, -0.265, -0.125, 0.024)], A, 0.010, 'helmet'); shape([sec(0.33, 0.046, -0.252, -0.165, 0.016), sec(0.366, 0.040, -0.246, -0.170, 0.014)], D, 0.006, 'helmet'); [shape([sec(0.36, 0.0058, -0.240, -0.176, 0.001), sec(0.3685, 0.0058, -0.240, -0.176, 0.001)], SL, 0, 'helmet') for _ in (0,)]; [box(hz(0.367, y, -0.208), (0.006, 0.010, 0.056), SL, 0, name='helmet') for y in (-0.024, 0.024)]
def pauldron(m, s, M):
    A, B, D, SL, MK = (M[c] for c in ('A', 'B', 'D', 'SL', 'MK')); c = m.C(0.02, s * 0.545, 0.250); T = Euler((s * -0.36, 0, m.tw)).to_matrix(); z = (0.365, 0.330, 0.315)
    def S(n=2.8, g=1.0): return lambda a, b: c + T @ V([q * r * g for q, r in zip(sup(V((math.sin(a), s * math.cos(a) * math.cos(b), math.cos(a) * math.sin(b))), n), z)])
    P, L = S(), S(2.6, 1.05); N = lambda *a, name='plate', **q: panel(*a, name=name, **q)
    N(cut(-1.05, 1.05, -0.56, 0.10, 0.34, 0.26, 'ab'), L, c, B, t=0.05, lift=0.030, step=(0.25, 0.22)); N(cut(-0.92, 0.92, -0.72, -0.40, 0.3, 0.16, 'ab'), L, c, A, t=0.04, lift=-0.008, step=(0.25, 0.2)) # two lames under the shell
    N([(-1.12, 0.02), (-0.72, -0.10), (0.72, -0.10), (1.12, 0.02), (1.28, 0.42), (1.24, 1.10), (0.90, 1.92), (-0.90, 1.92), (-1.24, 1.10), (-1.28, 0.42)], P, c, A, t=0.06, lift=0.030, step=(0.2, 0.2), bv=0.018) # the great shell
    N(cut(-0.46, 0.46, 0.06, 0.98, 0.10, 0.12), P, c, A, t=0.05, lift=0.062, step=(0.2, 0.2)); N(cut(-0.37, 0.37, 0.20, 0.84, 0.04), P, c, SL, t=0.02, lift=0.065, step=(0.2, 0.2), bv=0, name=FLAT)
    [N([(-0.36, b), (0.36, b), (0.36, b + 0.068), (-0.36, b + 0.068)], P, c, A, t=0.035, lift=0.074, step=(0.24, 0), bv=0.006, name=FLAT) for b in (0.215, 0.345, 0.475, 0.605, 0.735)] # louvres
    N([(-1.22, 1.16), (1.22, 1.16), (1.12, 1.46), (-1.12, 1.46)], P, c, MK or A, t=0.06, lift=0.066, step=(0.2, 0), bv=0.014) # the hoop over the shoulder
    [N([(f * u, v) for u, v in ((0.58, 0.10), (1.02, 0.16), (1.10, 0.48), (1.04, 0.96), (0.60, 0.98))], P, c, A if f > 0 else B, t=0.04, lift=0.046, step=(0.2, 0.2), name=FLAT) for f in (1, -1)]
    for f in (1, -1): p, d = nrm(P, f * 0.98, 0.32, c); e = d.to_track_quat('Z', 'Y').to_euler(); lathe(tuple(p + d * 0.03), [(0, 0.070), (0.034, 0.064), (0.034, 0.046), (0.020, 0.042), (0.020, 0.0)], D, 'Z', 18, rot=e); lathe(tuple(p + d * 0.05), [(0, 0.028), (0.016, 0.024), (0.016, 0.0)], B, 'Z', 6, rot=e)
    [stud(P, u, v, c, D, 0.014, 0.012, l) for u, v, l in ((0.62, 1.72, 0.03), (-0.62, 1.72, 0.03), (0.0, 1.76, 0.03), (0.40, 1.04, 0.046), (-0.40, 1.04, 0.046))]; [stud(L, u, -0.24, c, D, 0.014, 0.012, 0.03) for u in (-0.6, 0.0, 0.6)]
def antitank(look, pose):
    k = KIT[look]; m = Man(min(pose, 6), tw=-0.10, lean=0.17, wide=1.24, stride=0.60, swing=0.04); q = m.w
    dim = lambda c: c if FP or look == 2 else '#' + ''.join('%02x' % int(int(c[i:i + 2], 16) * f) for i, f in ((1, 0.80), (3, 0.82), (5, 0.76))) # the map's sun stands high and washes the plates out: deeper paint there
    A = armour('armour', dim(k['ar'])); B = armour('armour2', dim(k['dk'])); PK = armour('packplate', dim(k['pk'])); D = plain('gunmetal', '#3a3b3c', 0.42, 0.6); WB = cloth('web', k['wb'], None, 0.35); ST = cloth('web2', k['st'], None, 0.3); SU = cloth('suit', k['su'], None, 0.3, 4.0); RB = cloth('ribs', k['ri'], None, 0.2, 5.0); GL = leather('glove', '#232427'); SL = plain('slot', '#0d0d0c', 0.9); MK = paint('mark', k['mk'], '#222', '#fff', grime=0.45, wear=0.7) if k['mk'] else None
    M = dict(A=A, B=B, D=D, WB=WB, SL=SL, MK=MK, HS=plain('hose', '#56564c', 0.55))
    grip, lp, _ = launcher(m, k, look, pose); aim = pose >= 6; sw = m.s_ * 0.05; l = V((0.74 + sw, 0.60 * m.w * 0.82, 2.06 + m.bob)) if aim else V((0.56 + sw, 0.66, 1.80 + m.bob)); tl = 0.03 if aim else -0.42; yw = 0.0 if aim else -0.12 # the AK level when it shoots, muzzle low on the march
    g = lambda x, y, z: l + V((0.02, 0, 0.12)) + rot((x * math.cos(tl) - z * math.sin(tl), y, x * math.sin(tl) + z * math.cos(tl)), yw); ak(g, look)
    m.hands(grip + V((0, 0, -0.02)), l, GL, ((0.25, -0.9, -1.0), (-0.45, 1.0, -0.5))); limb([grip + V((0, 0, 0.16)), grip + V((-0.02, 0, -0.10))], [0.045, 0.045], D, 10, 1); m.suit(SU, 0.03)
    # ---- legs: cut thigh plates with pockets, block knees, shins in four plates, strapped boots with a deep tread
    for s in (1, -1):
        hj, kn, ft, up = m.leg[s]; F = lambda P: [(s * u, v) for u, v in P]; O = lambda a, b, t=0.5: a.lerp(b, t)
        rib([(hj.lerp(kn, t), (0.236 - 0.066 * t) * q * (1.045 if i % 2 else 0.985)) for i, t in enumerate(np.linspace(0.10, 0.98, 17))], RB, 18)
        T = around(hj, kn, (1, 0, 0), (0, 1, 0), lambda t: (0.262 - 0.052 * t) * q); c = O(hj, kn); W = lambda P, mt, S_=T, c_=c, **a: panel(F(P), S_, c_, mt, **a)
        W([(-0.62, 0.34), (-0.20, 0.20), (0.9, 0.06), (1.9, 0.02), (2.35, 0.16), (2.35, 0.66), (2.0, 0.80), (0.75, 0.84), (0.35, 0.92), (-0.35, 0.92), (-0.62, 0.78)], A, t=0.05, lift=0.030, step=(0.26, 0.2), bv=0.015); W([(-0.40, 0.40), (0.0, 0.30), (0.72, 0.22), (0.72, 0.76), (0.25, 0.83), (-0.40, 0.72)], A, t=0.04, lift=0.056, step=(0.26, 0.2), name=FLAT); W([(-0.24, 0.48), (0.10, 0.42), (0.52, 0.38), (0.52, 0.48), (-0.24, 0.58)], B, t=0.03, lift=0.066, step=(0.26, 0.2), name=FLAT); slot(T, c, s * 0.0, s * 0.46, 0.66, 0.69, SL, 0.056)
        for a in (1.14, 1.72): pouch(T, c, s * (a - 0.25), s * (a + 0.25), 0.70, 0.20, 0.075, WB, ST)
        [stud(T, s * u, v, c, D, 0.016, 0.014, 0.03) for u, v in ((-0.46, 0.44), (-0.46, 0.72), (2.18, 0.24), (2.18, 0.60), (0.84, 0.16))]; band(T, c, 0.88, 0.965, WB, 0.020); band(T, c, 0.46, 0.53, WB, 0.018)
        sd = V((0, s, 0)); kd, kf = tubeframe(hj.lerp(kn, 0.4), kn.lerp(ft, 0.6), (1, 0, 0)); ks = kd.cross(kf); ks = ks if ks.dot(sd) > 0 else -ks; K = lambda u, v: kn + ks * u * q + kd * -v + kf * ((0.232 - 1.35 * u * u - 0.55 * max(0.0, abs(v) - 0.05) ** 2 * 4) * q + 0.02); co = kn - kf * 0.2 # knee
        panel([(-0.165, -0.13), (-0.10, -0.23), (0.10, -0.23), (0.165, -0.13), (0.175, 0.10), (0.12, 0.20), (-0.12, 0.20), (-0.175, 0.10)], K, co, A, t=0.10, lift=0.012, step=(0.09, 0.12), bv=0.018); panel(cut(-0.115, 0.115, -0.16, 0.055, 0.03), K, co, MK or B, t=0.05, lift=0.036, step=(0.09, 0.12), name=FLAT); panel(cut(-0.12, 0.12, 0.085, 0.165, 0.02), K, co, B, t=0.05, lift=0.034, step=(0.09, 0), name=FLAT); slot(K, co, -0.075, 0.075, 0.108, 0.140, SL, 0.034); [stud(K, u, -0.17, co, D, 0.014, 0.012, 0.012) for u in (-0.13, 0.13)]; [stud(K, u, v, co, D, 0.011, 0.010, 0.036) for u in (-0.09, 0.09) for v in (-0.13, 0.03)]
        r_ = lambda t: (0.196 + 0.040 * math.sin(min(1, max(0, t)) * math.pi * 0.95 + 0.35) - 0.018 * t) * q; Z = around(kn, ft, (1, 0, 0), (0, 1, 0), r_); c = O(kn, ft); X = lambda P, mt, **a: panel(F(P), Z, c, mt, **a)
        rib([(kn.lerp(ft, t), r_(t) * 0.93) for t in (0.10, 0.4, 0.7, 0.92)], B, 18)
        X([(-0.86, 0.30), (-0.52, 0.17), (0.52, 0.17), (0.86, 0.30), (0.92, 0.74), (0.60, 0.95), (-0.60, 0.95), (-0.92, 0.74)], A, t=0.05, lift=0.040, step=(0.25, 0.2), bv=0.015); X(cut(-0.46, 0.46, 0.26, 0.86, 0.10, 0.05), SL, t=0.02, lift=0.043, step=(0.25, 0.2), bv=0, name=FLAT)
        [X(cut(-0.46, 0.46, t, t + 0.105, 0.09, 0.025), B if i % 2 else A, t=0.05, lift=0.068, step=(0.25, 0), bv=0.010, name=FLAT) for i, t in enumerate((0.225, 0.365, 0.505, 0.645, 0.785))]
        for f in (1, -1): X([(f * u, v) for u, v in ((0.98, 0.14), (1.5, 0.06), (2.12, 0.12), (2.22, 0.70), (1.75, 0.93), (1.02, 0.78))], A, t=0.05, lift=0.030, step=(0.25, 0.2), bv=0.014); [stud(Z, s * f * u, v, c, D, 0.015, 0.013, 0.03) for u, v in ((1.12, 0.22), (2.04, 0.20), (2.06, 0.66), (1.12, 0.72))]
        X([(2.32, 0.12), (3.96, 0.12), (4.02, 0.66), (3.6, 0.86), (2.68, 0.86), (2.26, 0.66)], B, t=0.05, lift=0.028, step=(0.25, 0.2)); X([(2.75, 0.22), (3.53, 0.22), (3.53, 0.62), (2.75, 0.62)], A, t=0.04, lift=0.048, step=(0.25, 0), name=FLAT); pouch(Z, c, s * 1.28, s * 1.86, 0.58, 0.24, 0.06, WB, ST)
        tl_ = -0.45 * up; BT = lambda x, y, z: ft + V((x * math.cos(tl_) - z * math.sin(tl_), y + s * 0.10 * max(0.0, x) * 0.6, x * math.sin(tl_) + z * math.cos(tl_))) # boots
        sc = lambda x, w, z0, z1, e=0.045: [BT(x, y, z) for y, z in ((-w, z0), (w, z0), (w, z1 - e), (w - e, z1), (-w + e, z1), (-w, z1 - e))]
        sole = plain('sole', '#3b3c3d', 0.8); shape([sc(-0.27, 0.125, -0.10, 0.02), sc(-0.20, 0.155, -0.10, 0.10), sc(-0.02, 0.160, -0.10, 0.15), sc(0.13, 0.165, -0.10, 0.08), sc(0.26, 0.165, -0.10, 0.035), sc(0.36, 0.135, -0.10, -0.010, 0.03)], B, 0.022); shape([sc(-0.295, 0.130, -0.155, -0.085, 0.01), sc(-0.21, 0.172, -0.155, -0.085, 0.01), sc(0.27, 0.182, -0.155, -0.085, 0.01), sc(0.385, 0.145, -0.150, -0.085, 0.01)], sole, 0.012)
        [box(BT(x, y, -0.142), (0.055, 0.10, 0.040), sole, 0.008, (0, -tl_, 0)) for x in (-0.24, -0.15, 0.04, 0.13, 0.22, 0.31) for y in (-0.135, 0.135)]
        shape([sc(0.20, 0.172, -0.075, 0.075), sc(0.29, 0.165, -0.075, 0.048), sc(0.385, 0.128, -0.075, 0.0, 0.03)], A, 0.014); [shape([sc(x, 0.174, -0.06, z + 0.022, 0.05), sc(x + 0.062, 0.174, -0.06, z - 0.004, 0.05)], mt, 0.008) for x, z, mt in ((-0.02, 0.150, WB), (0.055, 0.125, A), (0.125, 0.095, WB))]; shape([sc(-0.285, 0.10, -0.07, 0.09, 0.03), sc(-0.19, 0.165, -0.07, 0.115, 0.03)], A, 0.012)
        rib([(ft + V((-0.04, 0, 0.10)), 0.172 * q), (ft + V((-0.04, 0, 0.16)), 0.180 * q), (ft + V((-0.045, 0, 0.22)), 0.170 * q)], WB, 16)
    # ---- waist
    H_ = m.hip; Q = lambda u, v: H_ + V((0.055 + 0.325 * q * math.cos(u), 0.370 * q * math.sin(u), v)); rib([(H_ + V((0.045 + 0.16 * i / 8, 0, z)), 0.290 * q * (1.03 if i % 2 else 0.99)) for i, z in enumerate(np.linspace(0.05, 0.46, 9))], RB, 22); band(Q, H_, 0.03, 0.155, WB, 0.022); N = lambda P, mt, S_=Q, c_=H_, name='pack', **a: panel(P, S_, c_, mt, name=name, **a)
    for f in (1, -1): [pouch(Q, H_, f * u - 0.17, f * u + 0.17, 0.0, 0.185, 0.075, WB, ST) for u in (0.56, 1.02, 1.55, 2.08, 2.60)]
    pouch(Q, H_, math.pi - 0.20, math.pi + 0.20, 0.0, 0.185, 0.07, WB, ST); N(cut(-0.19, 0.19, 0.012, 0.172, 0.04, 0.02), D, t=0.05, lift=0.055, step=(0, 0)); N(cut(-0.10, 0.10, 0.045, 0.14, 0.02, 0.01), ST, t=0.03, lift=0.066, step=(0, 0), name=FLAT)
    for f in (0, math.pi): J = lambda u, v, f=f: H_ + V((math.cos(f) * (0.320 * q - 0.9 * u * u + 0.05 * v) + 0.055, u, v)); N([(-0.17, 0.02), (0.17, 0.02), (0.165, -0.12), (0.085, -0.33), (-0.085, -0.33), (-0.165, -0.12)], A, J, t=0.06, lift=0.035, step=(0.09, 0.12), bv=0.016); N([(-0.10, -0.02), (0.10, -0.02), (0.095, -0.11), (0.05, -0.25), (-0.05, -0.25), (-0.095, -0.11)], B, J, t=0.04, lift=0.055, step=(0.09, 0.12), name=FLAT); [stud(J, u, -0.035, H_, D, 0.013, 0.012, 0.035) for u in (-0.135, 0.135)]
    # ---- chest: two breast plates round a grille, stacked belly plates, pockets under the arms
    m.vest(SU, 0.95, 0.0); O = m.C(0, 0, 0.10); xs = ((-0.50, 0.270), (-0.30, 0.315), (-0.10, 0.365), (0.10, 0.392), (0.25, 0.385), (0.40, 0.330), (0.55, 0.22)); X_ = lambda z: float(np.interp(z, *zip(*xs))); R = lambda y, z: m.C(X_(z) * (1 - min(0.97, abs(y / 0.53) ** 2.4)) ** (1 / 2.4), y, z); N = lambda P, mt, S_=R, c_=O, **a: panel(P, S_, c_, mt, **a)
    for s in (1, -1):
        f = lambda P: [(s * a, b) for a, b in P]
        N(f([(0.105, 0.395), (0.23, 0.445), (0.36, 0.395), (0.445, 0.25), (0.455, 0.06), (0.36, -0.075), (0.20, -0.10), (0.125, -0.02)]), A, t=0.09, lift=0.050, step=(0.09, 0.10), bv=0.020); N(f([(0.15, 0.13), (0.41, 0.13), (0.415, 0.065), (0.34, -0.035), (0.21, -0.055), (0.15, 0.0)]), A, t=0.05, lift=0.074, step=(0.09, 0.10), name=FLAT); N(f([(0.31, 0.36), (0.36, 0.34), (0.41, 0.25), (0.41, 0.17), (0.34, 0.17)]), B, t=0.05, lift=0.068, step=(0.09, 0.10), name=FLAT)
        N(f([(0.19, 0.035), (0.33, 0.035), (0.315, 0.012), (0.205, 0.012)]), SL, t=0.02, lift=0.078, step=(0.09, 0), name=FLAT); [stud(R, s * u, v, O, D, 0.014, 0.012, 0.05) for u, v in ((0.24, 0.405), (0.42, 0.10), (0.155, 0.345))]; [stud(R, s * u, v, O, D, 0.011, 0.010, 0.074) for u, v in ((0.175, 0.105), (0.385, 0.105), (0.23, -0.03))]
        p, d = nrm(R, s * 0.235, 0.255, O); e = d.to_track_quat('Z', 'Y').to_euler(); lathe(tuple(p + d * 0.045), [(0, 0.088), (0.028, 0.088), (0.040, 0.076), (0.040, 0.058), (0.022, 0.054), (0.022, 0.034), (0.050, 0.030), (0.050, 0.0)], D, 'Z', 24, rot=e); [box(p + d * 0.062 + e.to_matrix() @ V((0.090 * math.cos(a), 0.090 * math.sin(a), 0)), (0.018, 0.022, 0.026), B, 0.003, (e.to_matrix() @ Matrix.Rotation(a, 3, 'Z')).to_euler(), name=FLAT) for a in np.linspace(0, math.tau, 13)[:-1]] # knobs
        [pouch(R, O, *sorted((s * a, s * (a + 0.085))), z - 0.09, z + 0.075, 0.065, WB, ST) for a, z in ((0.235, -0.215), (0.335, -0.165), (0.43, -0.075))]; sp = [m.C(0.335, s * 0.265, 0.36), m.C(0.27, s * 0.30, 0.455), m.C(0.10, s * 0.305, 0.52), m.C(-0.10, s * 0.30, 0.52), m.C(-0.26, s * 0.29, 0.44)]; sp, _ = smoothed(sp, [1] * 5, 6); limb(sp, [0.070 if i % 2 else 0.056 for i in range(len(sp))], WB, 12, 1) # padded straps
        for i in range(2): z = -0.215 - 0.115 * i; N(f([(0.135 - 0.01 * i, z + 0.045), (0.235 - 0.02 * i, z + 0.075), (0.225 - 0.02 * i, z - 0.015), (0.125 - 0.01 * i, z - 0.05)]), B, t=0.05, lift=0.022, step=(0.09, 0))
    N(cut(-0.135, 0.135, -0.015, 0.315, 0.03), A, t=0.09, lift=0.052, step=(0.09, 0.10), bv=0.014); N(cut(-0.108, 0.108, 0.020, 0.285, 0.012), SL, t=0.02, lift=0.055, step=(0.09, 0.1), bv=0, name=FLAT); [N([(-0.108, z), (0.108, z), (0.108, z + 0.026), (-0.108, z + 0.026)], B, t=0.03, lift=0.062, step=(0.09, 0), bv=0.005, name=FLAT) for z in (0.030, 0.074, 0.118, 0.162, 0.206, 0.250)] # grille
    N([(-0.215, 0.445), (-0.13, 0.335), (0.13, 0.335), (0.215, 0.445), (0.15, 0.50), (-0.15, 0.50)], A, t=0.08, lift=0.066, step=(0.09, 0.08), bv=0.014); N(cut(-0.085, 0.085, 0.375, 0.445, 0.012), SL, t=0.02, lift=0.070, step=(0.09, 0), bv=0, name=FLAT); N([(-0.075, 0.402), (0.075, 0.402), (0.075, 0.420), (-0.075, 0.420)], D, t=0.02, lift=0.074, step=(0, 0), bv=0.003, name=FLAT)
    for i in range(4): z = -0.105 - i * 0.108; w_ = 0.185 - 0.016 * i; N([(-w_, z + 0.012), (-w_ * 0.72, z + 0.050), (w_ * 0.72, z + 0.050), (w_, z + 0.012), (w_ * 0.80, z - 0.050), (-w_ * 0.80, z - 0.050)], A if i in (0, 2) else B, t=0.07, lift=0.046 - 0.004 * i, step=(0.09, 0), bv=0.013); i % 2 or slot(R, O, -w_ * 0.45, w_ * 0.45, z - 0.008, z + 0.008, SL, 0.046 - 0.004 * i)
    nk = m.neck; [limb([nk + V((r * math.cos(a) - 0.03, r * 1.12 * math.sin(a), z)) for a in np.linspace(0, math.tau, 25)], [t] * 25, mt, 8, 1, name='helmet') for r, z, t, mt in ((0.215, -0.085, 0.060, A), (0.185, -0.03, 0.046, B), (0.160, 0.02, 0.040, RB))]
    # ---- arms
    for s in (1, -1):
        sh, e, w = m.arm[s]; pauldron(m, s, M); rib([(sh.lerp(e, t), (0.176 - 0.022 * t) * q * (1.05 if i % 2 else 0.98)) for i, t in enumerate(np.linspace(0.30, 0.98, 12))], RB, 16); band(around(sh, e, (0, s, 0.3), (1, 0, 0), 0.170 * q), sh.lerp(e, 0.7), 0.66, 0.80, WB, 0.014)
        out = (0, s, 0.25) if s > 0 else (-0.1, s, 0.1); ra = lambda t: (0.178 - 0.034 * t) * q; Y = around(e, w, out, (1, 0, 0), ra); c = e.lerp(w, 0.5); N = lambda P, mt, **a: panel(P, Y, c, mt, **a) # the forearm's shell, drawn out to a point behind the elbow
        rib([(e.lerp(w, t), ra(t) * 0.94) for t in (0.02, 0.4, 0.86)], SU, 16); N([(-1.75, 0.16), (-0.95, -0.02), (-0.42, -0.26), (0.42, -0.26), (0.95, -0.02), (1.75, 0.16), (1.80, 0.70), (1.35, 0.86), (-1.35, 0.86), (-1.80, 0.70)], A, t=0.055, lift=0.045, step=(0.25, 0.18), bv=0.016); N([(-0.62, 0.02), (-0.34, -0.16), (0.34, -0.16), (0.62, 0.02), (0.62, 0.64), (0.45, 0.74), (-0.45, 0.74), (-0.62, 0.64)], A, t=0.045, lift=0.072, step=(0.25, 0.18), bv=0.014); N(cut(-0.40, 0.40, 0.10, 0.60, 0.12, 0.06), B, t=0.03, lift=0.086, step=(0.25, 0.2), name=FLAT); [slot(Y, c, -0.24, 0.24, t, t + 0.028, SL, 0.086) for t in (0.44, 0.50)]
        [stud(Y, u, v, c, D, 0.014, 0.012, 0.045) for u in (-1.45, -0.95, 0.95, 1.45) for v in (0.22, 0.70)]; N([(1.95, 0.14), (4.33, 0.14), (4.30, 0.70), (1.98, 0.70)], B, t=0.045, lift=0.030, step=(0.25, 0)); [band(Y, c, t, t + 0.085, WB, 0.052, 1.62, 4.66) for t in (0.24, 0.56)]; band(Y, c, 0.88, 0.98, WB, 0.014)
        d = (w - e).normalized(); u_ = V((0, 0, 1)); u_ = (u_ - d * u_.dot(d)).normalized(); v_ = d.cross(u_); K = lambda a, b: w + d * (0.055 + b) + v_ * a + u_ * (0.088 - 3.0 * a * a); panel(cut(-0.075, 0.075, -0.07, 0.05, 0.02), K, w - u_, B, t=0.03, lift=0.0, step=(0.05, 0), bv=0.008, name='glove') # plate on the back of the hand
    helmet(m, k, M)
    # ---- the pack: a cut block with two round vents at its shoulders, ribbed doors, a roll at each foot
    e = Euler((0, 0.04, m.tw)); E3 = e.to_matrix(); po = m.C(-0.47, 0, 0.14); pc = lambda x, y, z: po + E3 @ V((x, y, z)); se = lambda z, hx, hy, c_, x0=0.0: [pc(x0 + a, b, z) for a, b in ((-hx + c_, -hy), (hx, -hy), (hx, hy), (-hx + c_, hy), (-hx, hy - c_), (-hx, -hy + c_))]
    shape([se(-0.42, 0.13, 0.26, 0.06, 0.05), se(-0.34, 0.19, 0.33, 0.07), se(0.10, 0.21, 0.355, 0.08), se(0.36, 0.20, 0.345, 0.08), se(0.44, 0.14, 0.29, 0.06, 0.04)], PK, 0.022, 'pack'); BK = lambda y, z: pc(-0.205, y, z); N = lambda P, mt, name='pack', **a: panel(P, BK, po + V((0.2, 0, 0)), mt, name=name, step=(0, 0), **a); bo = po + V((0.2, 0, 0))
    N(cut(-0.225, 0.225, 0.02, 0.35, 0.05), PK, t=0.05, lift=0.040, bv=0.014); N(cut(-0.15, 0.15, 0.10, 0.31, 0.03), B, t=0.04, lift=0.058, name=FLAT); [N([(-0.10, z), (0.10, z), (0.10, z + 0.020), (-0.10, z + 0.020)], SL, t=0.02, lift=0.061, bv=0, name=FLAT) for z in (0.13, 0.17, 0.21)]; N(cut(-0.225, 0.225, -0.31, -0.02, 0.05), PK, t=0.05, lift=0.040, bv=0.014); N([(-0.030, -0.33), (0.030, -0.33), (0.030, 0.36), (-0.030, 0.36)], WB, t=0.03, lift=0.056, bv=0.005, name=FLAT); [N(cut(y - 0.075, y + 0.075, -0.26, -0.08, 0.02), A, t=0.04, lift=0.058, name=FLAT) for y in (-0.125, 0.125)]; [N([(y - 0.05, z), (y + 0.05, z), (y + 0.05, z + 0.016), (y - 0.05, z + 0.016)], SL, t=0.02, lift=0.061, bv=0, name=FLAT) for y in (-0.125, 0.125) for z in (-0.13, -0.165, -0.20)]; [stud(BK, y, z, bo, D, 0.014, 0.012, 0.04) for y in (-0.20, 0.20) for z in (0.06, 0.31, -0.06, -0.27)]
    tp = lambda x, z_, w0, w1: [pc(x, y, z) for y, z in ((w0, 0.40), (w1, 0.40), (w1 - 0.02, 0.40 + z_), (w0 + 0.02, 0.40 + z_))]; shape([tp(-0.15, 0.07, -0.20, 0.20), tp(0.10, 0.07, -0.20, 0.20)], PK, 0.014, 'pack'); [box(pc(-0.10 + 0.055 * i, 0, 0.476), (0.022, 0.24, 0.012), SL, 0.002, e, name='pack') for i in range(4)]
    for s in (1, -1):
        so = lambda y, r, c_: [pc(0.0 + a, s * y, 0.27 + b) for a, b in ((-r, -r + c_), (-r + c_, -r), (r - c_, -r), (r, -r + c_), (r, r - c_), (r - c_, r), (-r + c_, r), (-r, r - c_))]
        shape([so(0.24, 0.185, 0.05), so(0.375, 0.185, 0.05), so(0.41, 0.155, 0.045)], PK, 0.014, 'pack'); lathe(tuple(pc(0.0, s * 0.405, 0.27)), [(0, 0.128), (s * 0.034, 0.124), (s * 0.034, 0.100), (s * 0.004, 0.094), (s * 0.004, 0.0)], B, 'Y', 28, name='pack', rot=(E3 @ Euler((-math.pi / 2, 0, 0)).to_matrix()).to_euler()); [box(pc(0.0, s * 0.418, 0.27 + z), (2 * math.sqrt(0.092 ** 2 - z * z), 0.020, 0.013), D, 0.002, e, name='pack') for z in (-0.066, -0.033, 0, 0.033, 0.066)]; box(pc(0.0, s * 0.408, 0.27), (0.16, 0.006, 0.16), SL, 0.0, e, name='pack')
        SD = lambda x, z, s=s: pc(x, s * 0.352, z); [panel(P, SD, po, mt, t=0.05, lift=l_, step=(0, 0), name='pack' if l_ < 0.05 else FLAT) for P, mt, l_ in ((cut(-0.13, 0.15, -0.28, 0.04, 0.03), PK, 0.038), (cut(-0.09, 0.11, -0.22, -0.02, 0.02), B, 0.054))]; lathe(tuple(pc(0.02, s * 0.30, -0.35)), [(0, 0.105), (s * 0.05, 0.105), (s * 0.075, 0.085), (s * 0.075, 0.05), (s * 0.055, 0.045), (s * 0.055, 0.0)], B, 'Y', 20, name='pack')
    if look:
        RK = paint('rocket', '#8a8f86' if look == 1 else '#33383a', '#222', '#eee', grime=0.4, wear=0.5); WH = paint('warhead', ('', '#c8b890', '#a02418')[look], '#333', '#fff', grime=0.4, wear=0.4)
        for i in range(2 if look == 1 else 4): a = pc(-0.12, 0.30 - i * 0.165 if look == 2 else 0.20 - i * 0.18, -0.10); b = a + V((-0.10, 0, 0.72)); limb([a, b], [0.062, 0.062], RK, 12, 1, round_=False); limb([b, b + V((-0.018, 0, 0.13)), b + V((-0.03, 0, 0.21))], [0.066, 0.05, 0.0], WH, 12, 2, round_=False)
        look == 2 and [blob(pc(-0.10, s * 0.33, 0.47), (0.05, 0.05, 0.03), glow('glow', '#ff3a18', '#ffc0a0', 1.4), n=12) for s in (1, -1)]
        look == 1 and limb([pc(0.0, 0.34, 0.40), pc(-0.10, 0.40, 0.85), pc(-0.22, 0.44, 1.15)], [0.016, 0.012, 0.007], plain('wire', '#161616', 0.5), 6, 3)
def bracer(look):
    """What he sees of himself in first person: the shell on a forearm and the plate on the back of a hand (src/fps/fpPlates.ts puts them on the jointed hands).
    One unit = 0.16 m, the wrist at the origin, fingers along +Y, the elbow along -Y, up = the side that shows."""
    k = KIT[look]; A = armour('armour', k['ar'], mud=0.0); B = armour('armour2', k['dk'], mud=0.0); D = plain('gunmetal', '#3a3b3c', 0.42, 0.6); WB = cloth('web', k['wb'], None, 0.3, 9.0); ST = cloth('web2', k['st'], None, 0.3, 9.0); SL = plain('slot', '#0d0d0c', 0.9); MK = paint('mark', k['mk'], '#222', '#fff', grime=0.45, wear=0.7) if k['mk'] else None
    a, b = V((0, 0, 0)), V((0, -2.05, 0)); S = around(a, b, (0, 0, 1), (1, 0, 0), lambda t: 0.292 + 0.078 * t); O = V((0, -1.0, 0)); N = lambda P, mt, **q: panel(P, S, O, mt, **{'step': (0.24, 0.16), **q})
    N([(-1.52, 0.27), (-1.10, 0.155), (1.10, 0.155), (1.52, 0.27), (1.56, 0.72), (1.02, 0.84), (0.52, 0.985), (-0.52, 0.985), (-1.02, 0.84), (-1.56, 0.72)], A, t=0.07, lift=0.085, bv=0.022)
    N([(-0.62, 0.215), (0.62, 0.215), (0.80, 0.30), (0.80, 0.68), (0.40, 0.915), (-0.40, 0.915), (-0.80, 0.68), (-0.80, 0.30)], A, t=0.07, lift=0.130, bv=0.020); N(cut(-0.50, 0.50, 0.33, 0.65, 0.13, 0.035), B, t=0.04, lift=0.146, bv=0.010, name=FLAT); [N([(-0.30, t), (0.30, t), (0.30, t + 0.016), (-0.30, t + 0.016)], SL, t=0.02, lift=0.149, step=(0.24, 0), bv=0, name=FLAT) for t in (0.395, 0.432, 0.469)]
    N([(-0.62, 0.245), (0.62, 0.245), (0.72, 0.29), (-0.72, 0.29)], MK or B, t=0.03, lift=0.142, step=(0.24, 0), bv=0.006, name=FLAT); N([(-0.26, 0.72), (0.26, 0.72), (0.10, 0.84), (-0.10, 0.84)], SL, t=0.02, lift=0.133, step=(0.24, 0), bv=0, name=FLAT)
    for f in (1, -1): N([(f * u, v) for u, v in ((0.98, 0.30), (1.36, 0.33), (1.36, 0.66), (0.98, 0.72))], B, t=0.05, lift=0.112, bv=0.014); [stud(S, f * u, v, O, D, 0.030, 0.022, 0.085, 10) for u, v in ((0.88, 0.20), (1.40, 0.28), (1.42, 0.70), (0.74, 0.865))]; [stud(S, f * u, v, O, D, 0.020, 0.016, l_, 8) for u, v, l_ in ((0.62, 0.32, 0.130), (0.62, 0.66, 0.130), (0.30, 0.865, 0.130), (1.17, 0.35, 0.112), (1.17, 0.64, 0.112))]; [slot(S, O, *sorted((f * 1.10, f * 1.24)), t, t + 0.012, SL, 0.112) for t in (0.42, 0.45, 0.48, 0.51)]
    N([(1.80, 0.25), (4.48, 0.25), (4.44, 0.76), (1.84, 0.76)], B, t=0.06, lift=0.050, step=(0.27, 0), bv=0.016)
    for t in (0.33, 0.60): band(S, O, t, t + 0.075, WB, 0.098, 1.44, math.tau - 1.44, 0.03); [N([(u, t - 0.010), (u + 0.20, t - 0.010), (u + 0.20, t + 0.085), (u, t + 0.085)], D, t=0.03, lift=0.122, step=(0, 0), bv=0.010) for u in (1.62, 4.46)]
    band(S, O, 0.085, 0.150, WB, 0.045, t=0.05); band(S, O, 0.105, 0.130, ST, 0.056, t=0.03)
    K = lambda u, v: V((u, v, 0.172 - 0.085 * v - 1.5 * (u - 0.035) ** 2)); Q = V((0.03, 0.3, -0.3)); H = lambda P, mt, **q: panel(P, K, Q, mt, **{'step': (0.09, 0.14), **q}) # the back of the hand
    H([(-0.115, 0.10), (-0.075, 0.03), (0.135, 0.03), (0.185, 0.10), (0.205, 0.40), (0.155, 0.475), (-0.085, 0.475), (-0.135, 0.40)], A, t=0.05, lift=0.030, bv=0.014); H([(-0.070, 0.115), (0.140, 0.115), (0.150, 0.33), (0.105, 0.385), (-0.045, 0.385), (-0.085, 0.33)], B, t=0.04, lift=0.044, bv=0.010, name=FLAT); [H([(-0.03, t), (0.10, t), (0.10, t + 0.018), (-0.03, t + 0.018)], SL, t=0.02, lift=0.047, step=(0.03, 0), bv=0, name=FLAT) for t in (0.20, 0.245, 0.29)]; [stud(K, u, v, Q, D, 0.017, 0.014, 0.030) for u, v in ((-0.085, 0.09), (0.155, 0.09), (0.172, 0.42), (-0.105, 0.42))]
def build(key, pose): fresh(); n, l = key.rsplit('_', 1); bracer(int(l)) if n == 'fp_bracer' else antitank(int(l), pose); return parts.OBJ
