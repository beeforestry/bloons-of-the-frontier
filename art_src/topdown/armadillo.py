"""The Boulder Armadillo (t269), after Rafa's picture and video of an armadillo that rolls: dark slate shells with tan pebbles and an orange-brown rim, big ears, long claws, a ringed tail.
He is made of 26 stiff pieces, each built round its own joint; how they stand comes from the game itself (arma_poses.json, written by arma_dump.ts from src/game/armaPose.ts), so his
pictures and his 3D model curl up alike. Pose -1 = every piece laid out by itself, for solid.py. Units: the ball's radius; ahead = +X, up = +Z. Original work, no third-party meshes, textures or photos."""
import json
from topcam import *
from parts import *
from real import *
from parts import _add
import parts, real
from bugs import bristles
REAL = True; FP = False; W, MID = 6.4, -0.35; SIZE = {'armadillo': (W, MID)}; HERE_ = os.path.dirname(os.path.abspath(__file__)); D2 = math.radians
J = json.load(open(os.path.join(HERE_, 'arma_poses.json'))); BONES = J['bones']; C3 = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))) # the game's y-up into Blender's z-up
def frames(pose): return [C3 @ Matrix([[m[c * 4 + r] for c in range(4)] for r in range(4)]) @ C3.inverted() for m in J['poses'][pose]]
SPREAD = {b: V(((i % 6) * 3.2 - 8, (i // 6) * 3.2 - 6, 1.5)) for i, b in enumerate(BONES)}
# ------------------------------------------------------------------ skin and shell, painted in each piece's own space so that nothing swims when he turns
def own(name):
    t = NT(name); a = t.nd('ShaderNodeAttribute', attribute_name='rest'); t.pos = a.outputs['Vector']; t.l.new(t.pos, t.sep.inputs[0]); return t
def scutes(name, scale, base, pale, groove, rim=None, stretch=None, rough=0.40, bump=0.9, coat=0.22, gap=(0.03, 0.20), fine=0.0):
    """Pebbled armour: rounded scales with dark seams between; towards the edge of a plate ('edge' = 1) they turn tan."""
    if name in parts._MATS: return parts._MATS[name]
    t = own(name); b, p, g = lin(base), lin(pale), lin(groove); e = t.nd('ShaderNodeAttribute', attribute_name='edge').outputs['Fac']; n = t.nd('ShaderNodeTexVoronoi', feature='F1'); n2 = t.nd('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); src = t.pos
    if stretch: mp = t.nd('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; t.l.new(src, mp.inputs[0]); src = mp.outputs[0]
    for q in (n, n2): q.inputs['Scale'].default_value = scale; q.inputs['Randomness'].default_value = 0.55; t.l.new(src, q.inputs['Vector'])
    peb = t.math('MULTIPLY', t.ramp(n.outputs['Distance'], 0.62, 0.36), t.ramp(n2.outputs['Distance'], *gap)); cell = t.nd('ShaderNodeSeparateColor'); t.l.new(n.outputs['Color'], cell.inputs[0]); r1 = cell.outputs[0] # rounded, not cracked mud
    k = t.math('ADD', t.math('MULTIPLY', e, 0.95), t.math('ADD', t.math('MULTIPLY', r1, 0.30), t.math('MULTIPLY', t.ramp(t.noise(1.7, 5, 0.6), 0.3, 0.75), 0.45))); k = t.ramp(k, 0.30, 1.15); c = t.mix(k, b, p); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(6, 6, 0.7), 0.5, 0.75), 0.30), c, dk(p, 1.25)); c = t.mix(t.math('MULTIPLY', t.ramp(r1, 0.1, 0.9), 0.25), c, dk(b, 0.75))
    c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, peb), t.math('ADD', 0.52, t.math('MULTIPLY', e, 0.30))), c, g); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.30), 0.10, 0.85)), 0.72), c, dk(g, 0.6))
    H = [(peb, bump, 0.030), (t.noise(24, 5, 0.65), 0.22, 0.010), (t.noise(3, 4), 0.25, 0.05)]; ro = t.math('ADD', t.math('MULTIPLY', t.ramp(t.noise(8, 5, 0.65), 0.3, 0.7), 0.28), rough); m = t.done(c, ro, 0, H, coat=coat); parts._MATS[name] = m; return m
def smooth(name, col, dark, light, rough=0.36, scale=1.0):
    if name in parts._MATS: return parts._MATS[name]
    t = own(name); b, d, l = lin(col), lin(dark), lin(light); c = t.mix(t.ramp(t.noise(3 * scale, 6, 0.62, None, 0.5), 0.3, 0.7), d, b); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(8 * scale, 6, 0.7), 0.5, 0.74), 0.6), c, l); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.2), 0.15, 0.92)), 0.8), c, dk(d, 0.3))
    m = t.done(c, t.math('ADD', t.math('MULTIPLY', t.ramp(t.noise(9, 5), 0.3, 0.7), 0.25), rough), 0, [(t.noise(14 * scale, 5, 0.65), 0.35, 0.02), (t.noise(40, 3), 0.15, 0.006)], coat=0.25, sss=0.05); parts._MATS[name] = m; return m
SH = lambda: scutes('shell', 11.0, '#4a4a52', '#c07a42', '#17110f'); BD = lambda: scutes('belt', 12.5, '#474650', '#a06c44', '#17110f', stretch=(0.62, 1.30, 1.0), bump=0.6); HD = lambda: scutes('mask', 15.0, '#484a55', '#c4803e', '#17100c'); CH = lambda: scutes('cheek', 17.0, '#8a5630', '#dc9650', '#241409')
LS = lambda: scutes('limbs', 10.0, '#5e4030', '#b0805a', '#1a100b', stretch=(1.1, 0.8, 0.8), rough=0.46, coat=0.1); BE = lambda: scutes('belly', 7.0, '#4a3022', '#8a6044', '#1a100b', stretch=(1.6, 0.6, 1.2), rough=0.55, coat=0.05, bump=0.7)
RI = lambda: smooth('rim', '#b06c34', '#6e3a18', '#dc9a58', 0.34); CL = lambda: smooth('claw', '#7a6c5c', '#2e2620', '#c4b69e', 0.28, 1.6); EA = lambda: smooth('ear', '#3a2a26', '#1a1210', '#7a5a4a', 0.48); IE = lambda: smooth('inear', '#8a5c4a', '#3e241c', '#b88a70', 0.5); EY = lambda: plain('eye', '#0a0504', 0.05, 0.0, 1.0)
# ------------------------------------------------------------------ slices of the ball
def at(a, b, r): a, b = D2(a), D2(b); return V((r * math.sin(a) * math.cos(b), r * math.sin(b), r * math.cos(a) * math.cos(b)))
def grid(P, E, m, thick, name):
    """A sheet of rows of points; E = how near the edge each one is."""
    bm = bmesh.new(); v = [[bm.verts.new(p) for p in r] for r in P]
    for A, B in zip(v, v[1:]):
        for i in range(len(A) - 1): bm.faces.new((A[i], A[i + 1], B[i + 1], B[i]))
    e = [q for r in E for q in r]; o = _add(bm, name, m, smooth=True); a = o.data.attributes.new('edge', 'FLOAT', 'POINT'); a.data.foreach_set('value', np.array(e, np.float32)); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = thick; s.offset = -1
    # outwards, whichever way the rows ran
    q = o.data.polygons[len(o.data.polygons) // 2]; q.normal.dot(q.center) < 0 and o.data.flip_normals(); return o
def slab(a0, a1, bm_, r0, r1, m, rim=0.034, thick=0.07, na=14, nb=40, name='shell', wave=0.012, head=False):
    """From a0 (its free edge, towards the tail) to a1 (under the next one), bm_ degrees down either side. r0 > r1: laid like roof tiles."""
    A = np.linspace(a0, a1, na); B = np.linspace(-bm_, bm_, nb); R = lambda a, b: (r0 + (r1 - r0) * (a - a0) / (a1 - a0)) * (1 + wave * math.sin(b * 0.21 + a * 0.12) + 0.004 * math.sin(b * 0.7)); near = lambda a, b: max(0.0, 1 - abs(a - a0) / 9, 1 - (bm_ - abs(b)) / 12) ** 1.5
    grid([[at(a, b, R(a, b)) for b in B] for a in A], [[near(a, b) for b in B] for a in A], m, thick, name); L = [at(a1, -bm_, R(a1, bm_))] + [at(a, -bm_, R(a, -bm_)) for a in A[::-1][1:-1]] + [at(a0, b, R(a0, b)) for b in B[::2]] + [at(a, bm_, R(a, bm_)) for a in A[1:]]; rim and limb([p * 0.997 for p in L], list(rim * np.clip(np.minimum(np.arange(len(L)) + 1, np.arange(len(L), 0, -1)) / 6, 0.25, 1)), RI(), 8, 1)
def dome(a, b, ra, rb, r, m, bulge=0.07, rim=0.05, thick=0.08, twist=0.0, name='shell', nu=12, nf=44, egg=0.0):
    """An oval plate on the ball round (a, b), ra x rb degrees, a little prouder than the shell under it."""
    d = at(a, b, 1.0); ta = (at(a + 1, b, 1.0) - at(a - 1, b, 1.0)).normalized(); tb = d.cross(ta).normalized(); ca, sa = math.cos(twist), math.sin(twist); ta, tb = ta * ca + tb * sa, tb * ca - ta * sa
    def p(u, f): c, s = math.cos(f), math.sin(f); k = 1 + egg * c; x = u * D2(ra) * math.copysign(abs(c) ** 0.9, c); y = u * D2(rb) * k * math.copysign(abs(s) ** 0.9, s); q = math.hypot(x, y) or 1e-6; return ((d * math.cos(q) + (ta * x + tb * y) / q * math.sin(q)) * r * (1 + bulge * (1 - u ** 2.4)))
    F = np.linspace(0, math.tau, nf + 1); U = np.linspace(0.02, 1, nu); grid([[p(u, f) for f in F] for u in U], [[max(0, (u - 0.35) / 0.65) ** 1.6 for f in F] for u in U], m, thick, name); limb([p(1.0, f) * 0.995 for f in F], [rim] * (nf + 1), RI(), 9, 1)
def scaly(P, R, m, rings, lip=0.10, n=18, first=0.06):
    """A limb in overlapping collars, like the scales down his arms and tail."""
    Q, S = smoothed(P, R, 8); L = [0.0]
    for a, b in zip(Q, Q[1:]): L.append(L[-1] + (b - a).length)
    T = np.array(L) / L[-1]; pt = lambda t: V([np.interp(t, T, [q[i] for q in Q]) for i in range(3)]); rd = lambda t: float(np.interp(t, T, S)); limb(P, [r * 0.93 for r in R], m, n, 5)
    for i in range(rings):
        a = first + (1 - first) * i / rings; b = a + (1 - first) / rings * 1.22; K = np.linspace(a, min(b, 1.0), 5); limb([pt(t) for t in K], [rd(t) * (0.95 + lip * q) for t, q in zip(K, (0.0, 0.45, 0.85, 1.0, 0.55))], m, n, 1, round_=False, name='collar')
def claw(P, r): limb(P, list(np.linspace(r, 0.0, len(P))), CL(), 9, 4, round_=False, name='claw')
# ------------------------------------------------------------------ the pieces, each round its own joint
def chest():
    blob((0, 0, 0), (0.88, 0.84, 0.88), BE(), n=30); slab(-40, 36, 70, 1.02, 0.97, SH(), 0.036, 0.09, 20, 44)
    for s in (1, -1): dome(-6, s * 43, 40, 36, 1.045, SH(), 0.085, 0.052, 0.09, twist=s * 0.10, egg=-0.06)
    slab(30, 56, 46, 0.985, 0.90, BD(), 0, 0.06, 8, 30) # the collar behind his head
def belt(i): blob((0, 0, 0), (0.60, 0.80, 0.86), BE(), n=26); slab(-19, 21, 68, 1.0 - 0.006 * i, 0.94 - 0.006 * i, BD(), 0.024, 0.055, 10, 40, 'belt')
def hips():
    blob((0, 0, 0), (0.86, 0.80, 0.86), BE(), n=30); slab(-44, 42, 76, 0.985, 0.93, SH(), 0.040, 0.09, 20, 44)
    for s in (1, -1): dome(-8, s * 50, 34, 30, 0.99, SH(), 0.085, 0.048, 0.09, twist=-s * 0.12, egg=0.05)
def head():
    b = Body(); b.ball((0.02, 0, 0.02), (0.34, 0.27, 0.28)); b.ball((-0.18, 0, -0.04), (0.30, 0.28, 0.28)); b.chain([(0.20, 0, 0.0), (0.52, 0, -0.06), (0.80, 0, -0.11), (0.98, 0, -0.14)], [0.235, 0.165, 0.112, 0.082]); b.ball((0.34, 0, -0.13), (0.24, 0.13, 0.08)); [b.ball((0.20, s * 0.15, -0.02), (0.17, 0.12, 0.13)) for s in (1, -1)]; melt(b.pieces(), CH(), 0.022, 3, 'cheek', disp=0.02)
    # the mask: one shield from between his ears down to the nose
    X = np.linspace(-0.20, 0.86, 18); wd = lambda x: float(np.interp(x, [-0.20, 0.0, 0.18, 0.40, 0.62, 0.86], [0.17, 0.255, 0.27, 0.20, 0.145, 0.085])); hi = lambda x: float(np.interp(x, [-0.20, 0.0, 0.20, 0.42, 0.64, 0.86], [0.30, 0.335, 0.275, 0.150, 0.062, -0.020])); dr = lambda x: float(np.interp(x, [-0.2, 0.2, 0.86], [0.17, 0.17, 0.075])); S = np.linspace(-1, 1, 15); P = [[V((x, wd(x) * math.sin(s * 1.45) * 1.06, hi(x) - dr(x) * (1 - math.cos(s * 1.45)))) for s in S] for x in X]; E = [[max(0, (abs(s) - 0.45) / 0.55) ** 1.4 * 0.9 + 0.25 * max(0, (x - 0.5) / 0.4) for s in S] for x in X]; o = grid(P, E, HD(), 0.035, 'mask'); o.data.polygons[len(o.data.polygons) // 2].normal.z < 0 and o.data.flip_normals()
    lp = [r[0] for r in P[::-1]] + [p for p in P[0][1:-1]] + [r[-1] for r in P]; limb(lp, [0.022] * len(lp), RI(), 8, 1); blob((1.03, 0, -0.135), (0.065, 0.075, 0.060), EA(), n=16); [blob((1.075, s * 0.032, -0.135), (0.018, 0.016, 0.018), EY(), n=8) for s in (1, -1)]
    for s in (1, -1): blob((0.30, s * 0.235, 0.035), (0.050, 0.030, 0.046), EY(), n=16); limb([V((0.30 + 0.062 * math.cos(q), s * (0.232 + 0.012 * math.cos(q)), 0.035 + 0.056 * math.sin(q))) for q in np.linspace(0, math.tau, 17)], [0.014] * 17, EA(), 7, 1)
    limb([(0.50, 0.13, -0.17), (0.80, 0.08, -0.19), (0.98, 0.0, -0.195), (0.80, -0.08, -0.19), (0.50, -0.13, -0.17)], [0.012] * 5, EA(), 6, 4)
def ear(s): # x = along the ear, z = its back
    n, k = 13, 11; U = np.linspace(0, 1, n); Q = np.linspace(-1, 1, k); w = lambda u: 0.185 * math.sin(min(1, u * 0.93 + 0.10) ** 0.80 * math.pi) ** 0.62 + 0.015; P = [[V((u * 0.66, w(u) * math.sin(q * 1.25), -0.13 * (1 - (1 - math.cos(q * 1.25)) * 1.3) * math.sin(min(1, u + 0.25) * math.pi) ** 0.5 + 0.13 - 0.05 * u)) for q in Q] for u in U]; o = grid(P, [[0] * k] * n, EA(), 0.022, 'ear'); P2 = [[p + V((0, 0, -0.026)) for p in r] for r in P[1:-1]]; o = grid([[p.lerp(r[k // 2], 0.10) for p in r] for r in P2], [[0] * k] * (n - 2), IE(), 0.006, 'ear')
    L = [r[0] for r in P] + [r[-1] for r in P[::-1]]; limb(L, [0.013] * len(L), EA(), 6, 1)
def arm(s): scaly([(-0.06, 0, 0), (0.24, 0, 0.02), (0.62, 0, 0)], [0.27, 0.235, 0.175], LS(), 5)
def fore(s): scaly([(-0.02, 0, 0), (0.22, 0, 0.0), (0.62, 0, 0)], [0.185, 0.205, 0.135], LS(), 7, 0.13)
def hand(s):
    b = Body(); b.ball((0.10, 0, 0), (0.17, 0.155, 0.095)); b.ball((0.0, 0, 0), (0.12, 0.12, 0.10)); melt(b.pieces(), LS(), 0.02, 2, 'paw', disp=0.02)
    for y, L, r in ((-0.115, 0.36, 0.046), (-0.04, 0.46, 0.054), (0.04, 0.46, 0.054), (0.115, 0.38, 0.048)): b0 = V((0.17, y, 0.0)); limb([b0, b0 + V((0.10, y * 0.35, 0.02))], [0.062, 0.056], LS(), 10, 1); q = b0 + V((0.12, y * 0.4, 0.02)); claw([q, q + V((L * 0.45, y * 0.25, 0.03)), q + V((L * 0.85, y * 0.28, -0.05)), q + V((L, y * 0.25, -0.16))], r)
    b0 = V((0.03, -s * 0.13, -0.03)); claw([b0, b0 + V((0.10, -s * 0.05, -0.05)), b0 + V((0.20, -s * 0.03, -0.14))], 0.042)
def thigh(s): scaly([(-0.05, 0, 0), (0.30, 0, 0.03), (0.76, 0, 0)], [0.36, 0.33, 0.215], LS(), 5, 0.09)
def shin(s): scaly([(-0.02, 0, 0), (0.22, 0, -0.02), (0.70, 0, 0)], [0.225, 0.225, 0.165], LS(), 7, 0.13)
def foot(s): # x = towards the toes, the sole ANKLE (0.26) below
    b = Body(); b.ball((0.0, 0, -0.06), (0.19, 0.17, 0.17)); b.ball((0.18, 0, -0.13), (0.24, 0.20, 0.115)); melt(b.pieces(), LS(), 0.024, 2, 'paw', disp=0.02)
    for y, L in ((-0.145, 0.30), (-0.05, 0.37), (0.05, 0.37), (0.145, 0.30)): b0 = V((0.30, y, -0.15)); limb([b0, b0 + V((0.12, y * 0.4, -0.01))], [0.085, 0.074], LS(), 10, 1); q = b0 + V((0.16, y * 0.5, 0.01)); claw([q, q + V((L * 0.5, y * 0.3, 0.03)), q + V((L * 0.85, y * 0.35, -0.03)), q + V((L, y * 0.35, -0.11))], 0.056)
    claw([(-0.15, 0, -0.14), (-0.26, 0, -0.15), (-0.34, 0, -0.22)], 0.045)
def tail(i): # 0.46 long
    r0, r1 = (0.30, 0.225, 0.165, 0.115, 0.075, 0.022)[i], (0.30, 0.225, 0.165, 0.115, 0.075, 0.022)[i + 1]; scaly([(-0.05, 0, 0), (0.23, 0, 0), (0.50 if i < 4 else 0.56, 0, 0)], [r0, (r0 + r1) / 2, r1], LS(), 3, 0.16, 16, 0.0)
    for k in range(3): x = 0.06 + k * 0.155; r = r0 + (r1 - r0) * x / 0.46; [limb([V((x - 0.04, 0, 0)) + V((0, math.sin(a), math.cos(a))) * r * 0.9, V((x + 0.10, 0, 0)) + V((0, math.sin(a), math.cos(a))) * r * 1.32], [r * 0.22, 0.0], RI() if a == 0 else LS(), 7, 1, round_=False) for a in (0.0, 0.85, -0.85)]
HK = 1.28 # how much larger his head is than it was drawn
def piece(b):
    s = 1 if b.endswith('L') else -1; k = b[:-1] if b[-1] in 'LR' else b # (left = +Y here)
    if b.startswith('belt'): return belt(int(b[4]))
    if b.startswith('tail'): return tail(int(b[4]) - 1)
    return dict(chest=chest, hips=hips, head=head)[b]() if b in ('chest', 'hips', 'head') else dict(ear=ear, arm=arm, fore=fore, hand=hand, thigh=thigh, shin=shin, foot=foot)[k](s)
OF = {} # name of an object -> its bone
def build(look, pose):
    fresh(); OF.clear(); F = frames(pose) if pose >= 0 else None
    for i, b in enumerate(BONES):
        if pose < 0 and b.endswith('L'): continue # the left ones are the right ones, mirrored by the game
        n0 = len(parts.OBJ); piece(b); bpy.context.view_layer.update()
        for o in parts.OBJ[n0:]:
            o.matrix_world = (Matrix.Scale(HK, 4) if b == 'head' or b[:3] == 'ear' else Matrix()) @ o.matrix_world; v = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', v); M = np.array(o.matrix_world); v = v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3] + np.array([i * 1.7, 0, 0]); a = o.data.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', v.astype(np.float32).ravel()); o.matrix_world = (F[i] if F else Matrix.Translation(SPREAD[b])) @ o.matrix_world; o['bone'] = b; OF[o.name] = b
    bpy.context.view_layer.update(); return parts.OBJ
if __name__ == '__main__': # python armadillo.py look out.png W pose[@heading,elevation] ... : a quick look from anywhere
    out, px = sys.argv[2], int(sys.argv[3]); ims = []
    for q in sys.argv[4:]:
        p, _, v = q.partition('@'); hd, el = [float(x) for x in (v or '-30,12').split(',')]; build('armadillo', int(p)); mirror_all(); sc, rig = setup(px, int(os.environ.get('SPP', 24)), 5.2, 1.3); real.daylight(sc, rig); co = sc.camera; e = D2(el); d = V((0, -math.cos(e), math.sin(e))); up = V((0, math.sin(e), math.cos(e))); co.location = d * 40 + V((-0.3, 0, 1.55)); co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); rig.rotation_euler = (0, 0, D2(hd))
        bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=14); g = _add(bm, 'floor', plain('floor', '#a08a6a', 0.9)); sc.render.filepath = f'/tmp/arma_{os.getpid()}_{len(ims)}.png'; bpy.ops.render.render(write_still=True); ims.append(Image.open(sc.render.filepath).convert('RGB').copy())
    o = Image.new('RGB', (px * len(ims), px)); [o.paste(m, (i * px, 0)) for i, m in enumerate(ims)]; o.save(out)
