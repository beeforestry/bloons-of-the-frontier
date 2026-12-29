"""Hive bugs from above, as if they lived: 0 Scavenger (eight legs, frames = one stride), 1 Hive Gargoyle (a hornet, frames = one wing beat). Original work, no third-party meshes, textures or photos."""
from topcam import *
from parts import *
from real import *
import real
SIZE = {0: (4.6, -0.25), 1: (5.6, -0.25)}; W, MID, REAL = 4.6, -0.2, True; RN = np.random.default_rng(5)
def bristles(P, D, L, name='bristle', w=0.007, hue=(0.10, 0.04, 0.02)):
    n = len(P); s = np.linspace(0, 1, 4)[None, :, None]; P, D, L = np.array(P, float), np.array(D, float), np.array(L, float); D /= np.linalg.norm(D, axis=1, keepdims=True); Q = P[:, None] + D[:, None] * s * L[:, None, None]; h = bpy.data.hair_curves.new(name); h.add_curves([4] * n); h.attributes['position'].data.foreach_set('vector', Q.reshape(-1).astype(np.float32)); r = h.attributes.get('radius') or h.attributes.new('radius', 'FLOAT', 'POINT'); r.data.foreach_set('value', np.tile(w * np.linspace(1, 0.1, 4), n).astype(np.float32)); c = h.attributes.new('hue', 'FLOAT_COLOR', 'CURVE'); c.data.foreach_set('color', np.tile((*hue, 1), n).astype(np.float32)); h.materials.append(hair('hair')); o = bpy.data.objects.new(name, h); bpy.context.collection.objects.link(o); real.HAIR.append(o)
def leg(P, R, m, j, n=12, bris=26):
    """A jointed leg: each part swells at the joint and thins to the next, with stiff hairs."""
    B, D, L = [], [], []
    for i, (a, b) in enumerate(zip(P, P[1:])):
        a, b = V(a), V(b); r0, r1 = R[i], R[i + 1]; d = b - a; limb([a, a.lerp(b, 0.16), a.lerp(b, 0.55), a.lerp(b, 0.92), b], [r0 * 0.7, r0 * 1.12, r0 * 0.88, r1 * 1.05, r1 * 0.8], m, n, 3); i and blob(a, r0 * 0.86, j, n=12)
        for _ in range(bris): t = RN.random(); q = d.orthogonal().normalized(); q.rotate(Matrix.Rotation(RN.random() * math.tau, 3, d.normalized())); B.append(a.lerp(b, t) + q * (r0 + (r1 - r0) * t) * 0.9); D.append(q + d.normalized() * 0.9); L.append(0.07 + 0.05 * RN.random())
    bristles(B, D, L)
def scavenger(k):
    C = chitin('shell', '#a8471c', '#4d1a0a', '#d98a4e', 0.34, 1.3, 0.9); D = chitin('shelldark', '#5e2411', '#260c06', '#a05a34', 0.36, 1.6, 0.6); B = chitin('horn', '#8f5a34', '#3a1a0c', '#d8b080', 0.32, 2.0, 0.4); E = plain('eye', '#120806', 0.06, 0.0, 1.0); bob = 0.03 * math.sin(k / 6 * math.tau * 2)
    for i in range(4): # four pairs; neighbours step in turn
        x0 = 0.46 - i * 0.24; fan = (1.05, 0.36, -0.36, -1.05)[i]; reach = (1.50, 1.72, 1.72, 1.52)[i]
        for s in (1, -1):
            ph = (k / 6 + (0.5 if (i + (s > 0)) % 2 else 0)) % 1; sw = math.cos(ph * math.tau) * 0.28; up = max(0, math.sin(ph * math.tau)) * 0.26; hip = V((x0, s * 0.30, 0.52 + bob)); foot = V((x0 + fan * 0.86 + sw, s * reach, 0.0 + up)); a = hip + V((fan * 0.10, s * 0.20, 0.10)); knee = hip.lerp(foot, 0.42) + V((0, 0, 0.72 + up * 0.3)); ank = hip.lerp(foot, 0.80) + V((0, 0, 0.30 + up * 0.1)); leg([hip, a, knee, ank, foot], [0.10, 0.105, 0.085, 0.055, 0.012], D, C, bris=16); spike(knee - V((0, 0, 0.02)), knee + V((-0.04, s * 0.10, 0.16)), 0.035, B)
    b = Body(); z = 0.66 + bob; b.ball((-0.62, 0, z), (0.72, 0.56, 0.40)); b.ball((-0.95, 0, z - 0.02), (0.46, 0.42, 0.32)); b.ball((0.10, 0, z - 0.02), (0.42, 0.40, 0.30)); b.ball((0.52, 0, z - 0.08), (0.30, 0.30, 0.22)); b.ball((0.74, 0, z - 0.12), (0.17, 0.22, 0.16)); melt(b.pieces(), C, 0.03, 3, 'shell', disp=0.10)
    for x, r, h in ((-1.12, 0.35, 0.265), (-0.94, 0.455, 0.335), (-0.73, 0.52, 0.375), (-0.50, 0.525, 0.38), (-0.27, 0.46, 0.35), (-0.02, 0.375, 0.29), (0.22, 0.345, 0.255)): # overlapping plates, each with a lip
        p = Body(); p.chain([(x - 0.06 * math.cos(a), r * 1.03 * math.sin(a), z + h * 1.04 * math.cos(a)) for a in np.linspace(-1.5, 1.5, 9)], [0.030, 0.040, 0.046, 0.050, 0.052, 0.050, 0.046, 0.040, 0.030], '', 2); melt(p.pieces(), C, 0.024, 2, 'plate', disp=0.05)
    q = np.random.default_rng(9)
    for i in range(46): # thorns, tall along the back and small to the sides
        x = -1.15 + 1.75 * q.random(); y = (q.random() * 2 - 1) * 0.92; rr = 0.54 if x < 0 else 0.38; hh = 0.40 if x < 0 else 0.28; y *= rr; e = 1 - (y / rr) ** 2 - ((x + 0.55) / 0.78) ** 2 * (x < -0.55) - ((x - 0.1) / 0.62) ** 2 * (x > 0.1)
        if e < 0.12: continue
        c = V((x, y, z + hh * math.sqrt(e) - 0.02)); L = 0.10 + 0.20 * q.random() * (1 - abs(y) / rr) + 0.03; n = V((-0.45, y / rr * 1.1, 1.0)).normalized(); limb([c - n * 0.03, c + n * L * 0.5, c + n * L + V((-0.05, 0, 0))], [0.052, 0.030, 0.0], B if L > 0.16 else C, 8, 2, round_=False)
    for x, L in ((-1.05, .20), (-0.80, .30), (-0.54, .34), (-0.28, .30), (0.0, .24), (0.24, .18)): c = V((x, 0, z + 0.36 - 0.3 * abs(x + 0.5) ** 2)); limb([c, c + V((-0.05, 0, L * 0.55)), c + V((-0.15, 0, L))], [0.075, 0.042, 0.0], B, 9, 3, round_=False)
    for s in (1, -1):
        limb([(0.84, s * 0.12, z - 0.16), (1.06, s * 0.25, z - 0.18), (1.24, s * 0.20, z - 0.20), (1.32, s * 0.04, z - 0.22)], [0.062, 0.066, 0.040, 0.0], B, 10, 4, round_=False); limb([(0.86, s * 0.18, z - 0.06), (1.12, s * 0.42, z + 0.10), (1.42, s * 0.50, z - 0.06)], [0.022, 0.016, 0.005], D, 7, 4)
        for x, y, r in ((0.80, 0.13, 0.040), (0.86, 0.07, 0.028), (0.74, 0.18, 0.030)): blob((x, s * y, z + 0.02), r, E, n=12)
    P = [(-0.55 + 0.72 * math.cos(a) * c, 0.54 * math.sin(a) * c, z + 0.40 * math.sqrt(1 - c * c)) for a, c in zip(q.random(260) * math.tau, np.sqrt(q.random(260)) * 0.97)]; bristles(P, [(x + 0.55 - 0.5, y * 1.6, (h - z) * 1.8) for x, y, h in P], 0.05 + 0.06 * q.random(260))
def wingmat():
    t = NT('wing'); t.m.node_tree.nodes; c = t.mix(t.ramp(t.noise(3, 4), 0.3, 0.7), lin('#cdb184'), lin('#9c7b52')); cell = t.ramp(t.voro(5.0, 'DISTANCE_TO_EDGE', (1.0, 0.55, 1.0)), 0.012, 0.045); c = t.mix(cell, lin('#3b2010'), c); al = t.math('ADD', t.math('MULTIPLY', t.math('SUBTRACT', 1.0, cell), 0.42), 0.40); return t.done(c, 0.22, 0, [(t.noise(9, 3), 0.25, 0.02)], alpha=al, coat=0.4)
def wasp(k):
    O = chitin('amber', '#c87a0c', '#6e3206', '#f0b040', 0.24, 1.0, 0.30); K = chitin('jet', '#241410', '#0a0505', '#5e3320', 0.22, 1.2, 0.30); T = chitin('thorax', '#4a2212', '#160a06', '#8a4a24', 0.4, 1.5, 0.5); E = plain('eye', '#120a08', 0.10, 0.0, 1.0); R = chitin('leg', '#8a3f12', '#3d1808', '#c87a34', 0.3, 2.0, 0.2)
    # abdomen: tapering rings, each amber with a black hind edge, hanging a little at the tip
    X = np.linspace(-0.40, -2.05, 34); f = (X[0] - X) / (X[0] - X[-1]); r = 0.40 * np.sin(np.clip(f * 1.02 + 0.10, 0, 1) ** 0.62 * math.pi) ** 0.72 + 0.03; zc = 0.02 - 0.30 * f ** 2.2
    for i in range(6):
        a, b = 0.03 + i * 0.158, 0.03 + (i + 1) * 0.158 + 0.012; m = [q for q in np.linspace(a, min(b, 1.0), 7)]; g = lambda q: float(np.interp(q, f, r)); zq = lambda q: float(np.interp(q, f, zc)); x = lambda q: X[0] + (X[-1] - X[0]) * q; w = m[4]
        limb([(x(q), 0, zq(q)) for q in m[:5]], [g(q) * (0.93 + 0.055 * j / 4) for j, q in enumerate(m[:5])], O if i else T, 26, 2, round_=False); limb([(x(q), 0, zq(q)) for q in m[4:]] , [g(q) * (0.99 + 0.02 * j) for j, q in enumerate(m[4:])], K, 26, 2, round_=False)
    limb([(-2.0, 0, -0.27), (-2.18, 0, -0.37), (-2.36, 0, -0.50)], [0.05, 0.022, 0.0], K, 8, 3, round_=False); limb([(-0.24, 0, 0.0), (-0.44, 0, 0.0)], [0.07, 0.10], K, 14, 1)
    b = Body(); b.ball((0.10, 0, 0.06), (0.42, 0.34, 0.33), 't', (-1, 0, 0.1)); b.ball((-0.12, 0, 0.0), (0.26, 0.27, 0.26), 't', (-1, 0, 0.1)); th = melt(b.pieces(), T, 0.03, 3, 'thorax', disp=0.03); limb([(0.34, 0, 0.0), (0.56, 0, 0.0)], [0.12, 0.10], K, 12, 1)
    h = Body(); h.ball((0.66, 0, 0.0), (0.20, 0.31, 0.23)); h.ball((0.80, 0, -0.07), (0.14, 0.18, 0.17)); melt(h.pieces(), O, 0.024, 3, 'head', disp=0.02)
    col = lambda P, tags: (np.where((np.abs(P[:, 1:2]) > 0.18), np.array([[0.50, 0.22, 0.06]]), np.array([[0.22, 0.09, 0.035]])), np.full(len(P), 0.085)); fur(th, b, col, 6000, 4, 0.006, 0.6, 6)
    for s in (1, -1):
        blob((0.70, s * 0.235, 0.07), (0.17, 0.11, 0.17), E, (0, 0, s * 0.35), n=22); limb([(0.82, s * 0.07, 0.12), (1.00, s * 0.18, 0.24), (1.30, s * 0.40, 0.22), (1.52, s * 0.44, 0.10)], [0.026, 0.026, 0.024, 0.016], R, 8, 4); limb([(0.90, s * 0.10, -0.10), (1.05, s * 0.12, -0.15), (1.10, s * 0.01, -0.17)], [0.055, 0.045, 0.0], K, 8, 3, round_=False)
        for i, x in enumerate((0.26, 0.04, -0.16)): fan = (0.42, 0.02, -0.52)[i]; leg([(x, s * 0.22, -0.16), (x + fan * 0.35, s * 0.52, -0.10), (x + fan * 0.85, s * (0.80 + 0.08 * i), -0.52), (x + fan * 1.15 - 0.12, s * (0.78 + 0.10 * i), -0.92)], [0.062, 0.058, 0.040, 0.012], R, K, 8, 8)
    a = (0.62, 0.20, -0.30, 0.08)[k]; wm = parts._MATS.setdefault('wing', wingmat())
    for s in (1, -1):
        for L, w, sweep, da, x in ((2.05, 0.31, 0.50, 0.0, 0.16), (1.32, 0.25, 0.98, -0.12, -0.08)):
            d = V((-math.sin(sweep), s * math.cos(sweep), 0)); b_ = a + da; d = d * math.cos(b_) + V((0, 0, 1)) * math.sin(b_); fw = V((math.cos(sweep), s * math.sin(sweep), 0)); r0 = V((x, s * 0.20, 0.27)); T_ = np.linspace(0, 1, 14); wd = [w * (0.12 + 0.88 * min(1, (t / 0.55)) ** 0.9) * (1 - max(0, (t - 0.72) / 0.28) ** 2.4 * 0.86) for t in T_]; lead = [r0 + d * L * t + fw * (0.10 * math.sin(t * math.pi) - 0.05 * t) for t in T_]
            P = [l - fw * q + V((0, 0, 0.03 * math.sin(t * 9))) for l, q, t in zip(lead, wd, T_)]; leaf(P, [fw * q for q in wd], wm, 0.012, 'wing'); limb([p + fw * q for p, q in zip(P, wd)], list(np.linspace(0.030, 0.010, 14)), R, 8, 1)
            for e, m in ((0.45, 0.62), (0.0, 0.80), (-0.5, 0.62)): limb([r0 + d * L * 0.03] + [P[j] + fw * wd[j] * e for j in (4, 7, int(13 * m) + 1)], [0.017, 0.013, 0.010, 0.006], R, 6, 3)
def build(look, pose): fresh(); (scavenger, wasp)[look](pose); return parts.OBJ
