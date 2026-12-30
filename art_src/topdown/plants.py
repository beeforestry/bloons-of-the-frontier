"""The plant towers from above. Those that look at their target have two parts on two sheets, as the tank: <name> = the foot (earth, leaves, stem; it never turns) and <name>_head, which turns round AXIS above the root.
Poses of a head: 0 at rest, 1 firing (the snapping mouth: 1 = shut). Original work, no third-party meshes, textures or photos."""
from flora import *
from parts import _add
from human import strands
REAL = True; W, MID = 5.6, 0.3
SIZE = {**{n + f'_{l}_head': (7.4, -0.25) for n in ('solar_pea_fusion', 'gatling_cherry_bomber', 'flame_melon_mortar', 'repeater_gatling', 'chomper') for l in (0, 1)}, **{n + '_2_head': (7.4, -0.25) for n in ('solar_pea_fusion', 'gatling_cherry_bomber', 'flame_melon_mortar', 'repeater_gatling')}, 'star_emperor': (8.2, -0.45), 'sunflower': (6.8, -0.2), 'frost_wallnut_bastion': (7.4, -0.35), 'hypno_shroom': (6.4, -0.2), 'cherry_pod': (4.4, 0.0), 'wallnut_barrier': (5.4, 0.0), 'chomper_2': (8.8, -0.55)}
STILL = ('solar_pea_fusion', 'gatling_cherry_bomber', 'flame_melon_mortar', 'star_emperor', 'frost_wallnut_bastion', 'sunflower', 'repeater_gatling', 'hypno_shroom', 'wallnut_barrier', 'cherry_pod', 'chomper')
class _NH(dict): # the feet stand still; heads (and the armoured Snapjaw, which walks its ground) turn
    def get(s, k, d=None): k = str(k); return None if k.endswith('_head') or k.rsplit('_', 1)[-1] == 'head' or k in ('head', 'chomper_2') else ([90] if k.rsplit('_', 1)[0] in STILL or k in STILL else d)
NH = _NH(); GRN = '#4f7a2a'
FP = False # True for the first-person models (solid.py)
def petals(c, n, r0, L, wd, col, tilt=0.15, axis=(1, 0, 0), rows=2, seed=0, bend=0.35, mat=None):
    """Rays round a disc that looks along axis."""
    ax = V(axis).normalized(); s = ax.orthogonal().normalized(); t = ax.cross(s); R = np.random.default_rng(seed); Q = []
    for k in range(rows):
        for i in range(n): a = (i + 0.5 * k + R.uniform(-0.12, 0.12)) / n * math.tau; d = s * math.cos(a) + t * math.sin(a); e = tilt + 0.14 * k + R.uniform(-0.05, 0.05); Q.append((V(c) + d * r0 - ax * 0.03 * k, d * math.cos(e) + ax * math.sin(e) * (1 if k == 0 else 0.3), ax, L * R.uniform(0.88, 1.12) * (1 - 0.05 * k), wd, bend, col if isinstance(col, str) else col[(i + k) % len(col)], 0.18))
    return leaves(Q, mat or leafmat('petalmat', 0.5, 0.35, 0.05), 'petal')
def barrel(c, d, prof, mat, n=26): return lathe(c, prof, mat, n=n, rot=V(d).normalized().to_track_quat('Z', 'Y').to_euler())
def pea(c, d, r, mat, lip, throat, glowing=True, ridges=0):
    """A pod with an open mouth: round behind, a flared lip in front."""
    d = V(d).normalized(); c = V(c); barrel(c, d, [(-1.05 * r, 0.0), (-1.0 * r, 0.30 * r), (-0.80 * r, 0.64 * r), (-0.45 * r, 0.92 * r), (0.0, 1.0 * r), (0.45 * r, 0.93 * r), (0.85 * r, 0.76 * r), (1.12 * r, 0.70 * r), (1.30 * r, 0.80 * r), (1.40 * r, 0.80 * r), (1.38 * r, 0.62 * r), (1.0 * r, 0.52 * r), (0.6 * r, 0.40 * r), (0.55 * r, 0.0)], mat, 32); P = d.orthogonal().normalized(); Q = d.cross(P); limb([c + d * 1.34 * r + (P * math.cos(a) + Q * math.sin(a)) * 0.74 * r for a in np.linspace(0, math.tau, 25)], [0.095 * r] * 25, lip, 10, 1); blob(c + d * 0.72 * r, (0.05 * r, 0.44 * r, 0.44 * r), throat, d.to_track_quat('X', 'Z').to_euler(), n=22)
    for i in range(ridges): a = i / ridges * math.tau; u = P * math.cos(a) + Q * math.sin(a); limb([c - d * 0.95 * r + u * 0.34 * r, c - d * 0.5 * r + u * 0.90 * r, c + u * 1.0 * r, c + d * 0.55 * r + u * 0.91 * r, c + d * 1.05 * r + u * 0.72 * r], [0.03 * r, 0.055 * r, 0.06 * r, 0.05 * r, 0.03 * r], mat, 6, 4)
def eye(c, n, r): n = V(n).normalized(); blob(c, r, plain('eyewhite', '#e8e4d4', 0.15, coat=1.0), n=18); blob(V(c) + n * r * 0.62, r * 0.52, plain('iris', '#14100c', 0.08, coat=1.0), n=14)
def solar(look, head, pose):
    ST = stem('stalk', '#5d8030'); 
    if not head: mound(1.35, 0.30, seed=1 + look); rosette((9, 10, 12)[look], (1.25, 1.35, 1.45)[look], 0.80, ('#4c7c26', '#4c7c26', '#5b8a26')[look], z=0.26, r=0.16, seed=look); limb([(0, 0, 0.25), (-0.12, 0.05, 0.75), (-0.08, 0, 1.25), (0, 0, 1.62)], [0.20, 0.15, 0.14, 0.17], ST, 14, 5); look == 2 and [limb([(0.16 * math.cos(a), 0.16 * math.sin(a), 0.3), (-0.12 + 0.16 * math.cos(a + 1), 0.05 + 0.16 * math.sin(a + 1), 0.8), (0.17 * math.cos(a + 2), 0.17 * math.sin(a + 2), 1.5)], [0.022] * 3, glow('glow', '#ffb020', '#fff0b0', 2.0), 6, 4) for a in (0, 2.1, 4.2)]; return
    k = 0.10 if pose else 0.0; M = stem('pod', ('#6b8a30', '#7a9034', '#8a9a34')[look], 0.6); LP = stem('lip', '#8fae3e', 0.4); G = glow('glow', '#ff9a10', '#fff2b0', 2.6); YE = ('#e8a818', '#f0bc28', '#d88c10')
    if look == 0: pea((0.05 - k, 0, 1.95), (1, 0, 0.10), 0.62, M, LP, G, ridges=9); leaves([((-0.55, k_ * 0.12, 2.05), (-0.8, k_ * 0.7, 0.35), (0, 0, 1), 0.70, 0.36, 1.0, GRN, 0.3) for k_ in (1, -1)] + [((-0.6, 0, 2.0), (-1, 0, 0.4), (0, 0, 1), 0.75, 0.40, 1.0, GRN, 0.3)])
    elif look == 1:
        for y, x in ((0.55, 0.0), (-0.55, 0.12)): petals((x - 0.30, y, 1.98), 15, 0.44, 0.52, 0.27, YE, 0.25, (1, 0, 0.1), 2, 3); pea((x - k, y, 1.98), (1, y * 0.06, 0.10), 0.54, M, LP, G, ridges=9)
        limb([(-0.45, 0.5, 1.75), (-0.2, 0, 1.62), (-0.35, -0.5, 1.75)], [0.13, 0.17, 0.13], ST, 12, 4)
    else:
        petals((-0.35, 0, 2.0), 22, 0.80, 0.80, 0.36, YE, 0.30, (1, 0, 0.45), 3, 4); blob((-0.38, 0, 2.0), (0.22, 0.86, 0.80), stem('disc', '#6a4a18', 1.0), (0, -0.42, 0), n=26)
        for y, x in ((0, 0.18), (0.66, 0.0), (-0.66, 0.0)): pea((x - k, y, 2.05), (1, y * 0.10, 0.10), 0.44, M, LP, G, ridges=8)
def cherry(c, r=0.24, top=None): CH = plain('cherry', '#8e0f16', 0.16, 0.0, 1.0); c = V(c); b = Body(); [b.ball(c + V((0, k * r * 0.22, 0)), (r * 0.95, r * 0.85, r)) for k in (1, -1)]; melt(b.pieces(), CH, 0.02, 3, 'cherry'); top and limb([c + V((0, 0, r * 0.8)), c.lerp(V(top), 0.5) + V((0, 0, 0.14)), V(top)], [0.022, 0.018, 0.024], stem('twig', '#6a7a30'), 7, 4)
def berry(look, head, pose):
    BK = bark('bark', '#6a4c30', moss=0.2, sc=1.6, lava='#ff5a14' if look == 2 else None); GN = stem('cane', '#6f9434', 0.8)
    if not head:
        mound(1.35, 0.28, seed=4 + look); rosette((6, 8, 7)[look], 1.0, 0.62, '#4a7626', z=0.24, r=0.22, seed=9 + look, rows=1 + (look > 0)); b = Body(); R = np.random.default_rng(look); b.chain([(0, 0, 0.1), (0.05, 0.05, 0.7), (0, 0, 1.45)], [0.36 + 0.10 * look, 0.24 + 0.07 * look, 0.26 + 0.05 * look]); [b.chain([(0.18 * math.cos(a), 0.18 * math.sin(a), 0.5), (0.55 * math.cos(a), 0.55 * math.sin(a), 0.22), (1.0 * math.cos(a + 0.3), 1.0 * math.sin(a + 0.3), 0.06)], [0.15, 0.12, 0.04]) for a in np.linspace(0, math.tau, 7)[:-1]]; melt(b.pieces(), BK, 0.04, 3, 'trunk', disp=0.10); return
    k = 0.14 if pose else 0.0; n = (3, 7, 7)[look]; rr = (0.24, 0.165, 0.165)[look]; Rb = (0.28, 0.35, 0.35)[look]; z = 1.90; pts = [(Rb * math.cos(i / n * math.tau + 0.5), Rb * math.sin(i / n * math.tau + 0.5)) for i in range(n if look == 0 else 6)] + ([(0, 0)] if look else []); L = 1.75 if look else 1.9
    for y, q in pts: barrel((-0.65 - k, y, z + q), (1, 0, 0), [(0, 0.0), (0, rr), (L * 0.48, rr * 0.97), (L * 0.50, rr * 1.08), (L * 0.52, rr * 0.97), (L, rr), (L + 0.02, rr * 0.98), (L + 0.01, rr * 0.72), (L * 0.6, rr * 0.70), (L * 0.6, 0.0)], GN, 20); blob((-0.65 - k + L * 0.62, y, z + q), (0.02, rr * 0.7, rr * 0.7), plain('bore', '#0c0a06', 0.9))
    b = Body(); b.ball((-0.75, 0, z), (0.48, 0.52, 0.50)); look and b.ball((-0.35, 0, z), (0.42, 0.53, 0.52)); melt(b.pieces(), BK, 0.035, 3, 'stock', disp=0.12); VN = bark('vine', '#6b5230', sc=3)
    for x in ((-0.15, 0.55) if look == 0 else (0.0, 0.45, 0.75)): limb([(x + 0.05 * math.sin(a * 2), (Rb + rr + 0.02) * math.cos(a), z + (Rb + rr + 0.02) * math.sin(a)) for a in np.linspace(0, math.tau, 17)], [0.045] * 17, VN, 7, 2)
    if look == 2: # spikes of split wood all round
        R = np.random.default_rng(5)
        for i in range(95): a = R.random() * math.tau; x = R.uniform(-1.1, 0.35); u = V((0, math.cos(a), math.sin(a))); o = V((x, 0, z)) + u * 0.46; limb([o, o + u * 0.18 + V((-0.16, 0, 0)), o + u * R.uniform(0.28, 0.42) + V((-0.48, 0, 0))], [0.11, 0.075, 0.0], BK, 6, 2, round_=False)
    top = V((-0.95, 0.10, z + 0.55)); [cherry(p, 0.23, top) for p in (((-0.9, 0.85, z - 0.1), (-1.2, 0.72, z - 0.25)) if look == 0 else ((-0.5, 0.88, z - 0.15), (-0.85, 0.80, z - 0.05), (-0.45, -0.88, z - 0.15), (-0.85, -0.82, z)) if look == 1 else tuple((-1.05 + 0.27 * i, 0.78 * (1 if i % 2 else -1), z + 0.05 * i) for i in range(6)))]
    leaves([(top, d, (0, 0, 1), 0.72, 0.40, 0.9, GRN, 0.3) for d in ((-0.7, 0.7, 0.4), (-0.9, -0.5, 0.4), (0.1, 0.9, 0.4), (-0.2, -0.9, 0.5))[:4 if look < 2 else 2]])
def melon_ball(c, r, M=None): M = M or _melon(); blob(c, (r * 1.12, r, r), M, n=30); limb([V(c) + V((-r * 1.08, 0, 0.02)), V(c) + V((-r * 1.35, 0.05, 0.10))], [0.035, 0.022], stem('twig', '#6a7a30'), 6, 1)
def _melon():
    if 'melon' in parts._MATS: return parts._MATS['melon']
    t = NT('melon'); X, Y, Z = t.nd('ShaderNodeSeparateXYZ').outputs; tc = t.nd('ShaderNodeTexCoord'); t.l.new(tc.outputs['Normal'], X.node.inputs[0]); an = t.math('ARCTAN2', Y, Z); w = t.math('ADD', t.math('MULTIPLY', an, 7.0), t.math('MULTIPLY', t.noise(5, 4, 0.6), 3.4)); s = t.ramp(t.math('SINE', w), -0.15, 0.35); c = t.mix(s, lin('#8fae58'), lin('#1f4218')); m = t.done(c, 0.28, 0, [(t.noise(6, 4), 0.12, 0.03)], coat=0.6); parts._MATS['melon'] = m; return m
def flames(c, r, h, n, cols, seed=0, name='fire'):
    G = glow(name, *cols, 2.6); R = np.random.default_rng(seed)
    for i in range(n): a = i / n * math.tau + R.uniform(-.2, .2); q = r * R.uniform(0.55, 1.05); b = V(c) + V((q * math.cos(a), q * math.sin(a), 0)); hh = h * R.uniform(0.55, 1.15); limb([b, b + V((0.10 * math.cos(a + 1.5), 0.10 * math.sin(a + 1.5), hh * 0.45)), b + V((-0.12 * math.cos(a), -0.12 * math.sin(a), hh))], [r * 0.24, r * 0.15, 0.0], G, 8, 3, round_=False)
def mortar(look, head, pose):
    BK = bark('bark', ('#5f4a2c', '#5a4230', '#33261f')[look], moss=(0.5, 0.4, 0.1)[look], sc=1.5, lava='#ff4a10' if look == 2 else None)
    if not head: mound(1.35, 0.30, seed=7 + look); b = Body(); [b.chain([(0.12 * math.cos(a), 0.12 * math.sin(a), 0.75), (0.5 * math.cos(a + .2), 0.5 * math.sin(a + .2), 0.30), ((1.1 + 0.2 * (i % 2)) * math.cos(a + 0.4), (1.1 + 0.2 * (i % 2)) * math.sin(a + 0.4), 0.06)], [0.20, 0.15 + 0.03 * look, 0.04]) for i, a in enumerate(np.linspace(0, math.tau, 9)[:-1])]; b.chain([(0, 0, 0.3), (0, 0, 0.9), (0, 0, 1.2)], [0.42, 0.30, 0.30]); melt(b.pieces(), BK, 0.04, 3, 'trunk', disp=0.10); look < 2 and rosette(5, 0.62, 0.38, '#56752c', z=0.24, r=0.45, seed=3, rows=1); return
    # the arm bends back, then holds its basket ahead; when it throws, the basket swings over
    c = V((0.72, 0, 2.0)) if not pose else V((1.25, 0, 1.75)); b = Body(); b.chain([(0, 0, 1.0), (-0.45, 0.04, 1.35), (-0.62, 0, 1.85), (-0.25, 0, 2.35), (0.25, 0, 2.25), (c.x - 0.28, 0, c.z - 0.05)], [0.30, 0.27, 0.24, 0.21, 0.18, 0.15]); melt(b.pieces(), BK, 0.035, 3, 'arm', disp=0.12); R = np.random.default_rng(6)
    for i in range(34 if look == 2 else 14): t = R.random(); P, _ = smoothed([(0, 0, 1.0), (-0.45, 0.04, 1.35), (-0.62, 0, 1.85), (-0.25, 0, 2.35), (0.25, 0, 2.25)], [1] * 5, 6); p = V(P[int(t * (len(P) - 1))]); u = V(R.normal(size=3)).normalized(); limb([p + u * 0.18, p + u * 0.30, p + u * (0.46 if look == 2 else 0.36) + V((-0.12, 0, 0.05))], [0.075, 0.045, 0.0], BK, 6, 2, round_=False)
    BS = stem('basket', '#7a8a3a', 1.2) if look == 0 else BK; lathe(c - V((0, 0, 0.10)), [(-0.32, 0.0), (-0.30, 0.22), (-0.18, 0.40), (0.0, 0.54), (0.16, 0.60), (0.18, 0.55), (0.02, 0.48), (-0.14, 0.34), (-0.20, 0.0)], BS, 'Z', 26); limb([c + V((0.575 * math.cos(a), 0.575 * math.sin(a), 0.07)) for a in np.linspace(0, math.tau, 25)], [0.05] * 25, BS, 8, 1)
    FC = (('#ff8a14', '#fff0a0'), ('#ff6a10', '#ffe890'), ('#2f9cff', '#e0f6ff'))[look]; flames(c + V((0, 0, -0.10)), 0.46, (0.42, 0.75, 0.70)[look], (10, 15, 15)[look], FC, 3); pose or melon_ball(c + V((0, 0, 0.12)), 0.36); vine([(-0.55, 0.22, 1.5), (-0.75, -0.1, 1.9), (-0.35, 0.22, 2.4), (0.15, -0.15, 2.4)], 0.03, stem('twig', '#6a7a30'), '#6b8a34' if look < 2 else None, 9, 2)
def star(look, head, pose):
    """A tower of leaves with a star on top; it never turns, the star shines on all."""
    mound(1.35, 0.26, seed=11); cols = (('#5f7f2a', '#76923a', '#4d6c24'), ('#2f5674', '#3f6f8c', '#254862'), ('#3a2f74', '#50429a', '#2c2458'))[look]; R = np.random.default_rng(2); Q = []; m = leafmat('starleaf', 0.35, 0.18, 0.4)
    for i in range(9):
        z = 0.35 + i * 0.27; rr = 0.80 * (1 - i / 10.5) ** 0.85; n = max(4, int(12 - i))
        for j in range(n): a = (j + 0.5 * (i % 2) + R.uniform(-.1, .1)) / n * math.tau; d = V((math.cos(a), math.sin(a), 0)); Q.append((d * rr * 0.35 + V((0, 0, z + 0.22)), d * 0.80 + V((0, 0, -0.42)), d * 0.42 + V((0, 0, 0.8)), 0.86 * (1 - i * 0.055), 0.52 * (1 - i * 0.045), 0.35, cols[(i + j) % 3], 0.30))
    leaves(Q, m); limb([(0, 0, 0.1), (0, 0, 2.7)], [0.34, 0.12], bark('bark', '#5a452c', sc=1.6), 14, 1)
    if look: S = glow('spark', '#8fd0ff' if look == 1 else '#e8b0ff', '#ffffff', 2.4); [blob(q[0] + V(q[1]).normalized() * q[3] * R.uniform(0.3, 0.9) + V((0, 0, 0.07)), R.uniform(0.012, 0.028), S, n=6) for q in Q for _ in range(look * 2)]
    G = gold('star', '#e0a828', 0.24); c = V((0, 0, 3.42 if FP else 2.95)); f = V((1.0, 0, 0)) if FP else V((0.0, 0.0, 1.0)); u = V((0, 0, 1)) if FP else V((-1, 0, 0)); s = f.cross(u); bm = bmesh.new(); fr, bk = bm.verts.new(c + f * 0.22), bm.verts.new(c - f * 0.22); P = [bm.verts.new(c + (u * math.cos(a) + s * math.sin(a)) * (0.78 if i % 2 == 0 else 0.36)) for i, a in enumerate(np.linspace(0, math.tau, 11)[:-1])]
    for i in range(10): bm.faces.new((P[i], P[(i + 1) % 10], fr)); bm.faces.new((P[(i + 1) % 10], P[i], bk))
    _add(bm, 'star', G, 0.03, 2); blob(c + f * 0.17, (0.13, 0.13, 0.07), glow('glow', '#ffc030', '#fff8d8', 2.6))
    k = 0.62 if FP else 1.0; c = c + V((0, 0, 0.52)) if FP else c
    if look == 2: lathe(c + V((0, 0, 0.10 * k)), [(0, 0.44 * k), (0.16 * k, 0.47 * k), (0.17 * k, 0.42 * k), (0.0, 0.38 * k), (0, 0.44 * k)], gold('brass'), 'Z', 28); [limb([c + V((0.45 * math.cos(a), 0.45 * math.sin(a), 0.22)) * k, c + V((0.50 * math.cos(a), 0.50 * math.sin(a), 0.52)) * k], [0.07 * k, 0.0], gold('brass'), 7, 1, round_=False) for a in np.linspace(0, math.tau, 9)[:-1]]; [blob(V((1.0 * math.cos(a), 1.0 * math.sin(a), 1.6 + 0.4 * math.sin(a * 3))), 0.055, glow('glow', '#ffc030', '#fff8d8', 2.6), n=8) for a in (0.4, 1.7, 2.9, 4.2, 5.4)]
def crystal(p, d, L, r, m, seed=0): d = V(d).normalized(); lathe(V(p), [(-0.1 * L, 0.0), (0, r * 0.8), (0.55 * L, r), (0.80 * L, r * 0.62), (L, 0.0)], m, n=6, rot=(d.to_track_quat('Z', 'Y') @ __import__('mathutils').Quaternion((0, 0, 1), seed)).to_euler())
def bastion(look, head, pose):
    from mathutils import noise as mn; IC = ice(); NU = bark('shell', '#8a6540', '#3f2614', sc=0.9); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=6, radius=1.0)
    for v in bm.verts: n = v.co.normalized(); a = math.atan2(n.y, n.x); g = abs(math.sin(a * 3.5 + 0.8 * mn.noise(n * 2))) ** 0.5; k = 1 - 0.09 * (1 - g) + 0.05 * mn.fractal(n * 5, 0.7, 2.1, 4); v.co = V((n.x * 1.12, n.y * 1.12, n.z * 1.10)) * k
    _add(bm, 'nut', NU, smooth=True, loc=(0, 0, 1.05)); R = np.random.default_rng(look + 1); mound(1.45, 0.20, seed=14)
    if look == 0:
        for i in range(12): a = R.random() * math.tau; e = R.uniform(0.9, 1.5); d = V((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))); crystal(V((0, 0, 1.05)) + d * 1.02, d + V(R.normal(0, 0.2, 3)), R.uniform(0.22, 0.55), R.uniform(0.07, 0.13), IC, R.random())
    else:
        n = (46, 78)[look - 1]
        for i in range(n):
            a = i / n * math.tau * 5.03 + R.uniform(-.1, .1); e = R.uniform(-0.15, 1.35 if look == 2 else 1.2); d = V((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
            if look == 1 and d.dot(V((0.15, -0.62, 0.75)).normalized()) > 0.72: continue
            crystal(V((0, 0, 1.0)) + d * 1.0, d * (0.9 if look == 1 else 0.6) + V((0, 0, 0.25 if look == 1 else 0.9)) + V(R.normal(0, 0.12, 3)), R.uniform(0.35, 0.65) if look == 1 else R.uniform(0.55, 1.15) * (0.7 + 0.5 * d.z), R.uniform(0.13, 0.24) if look == 1 else R.uniform(0.10, 0.18), IC, R.random())
        [crystal((1.25 * math.cos(a), 1.25 * math.sin(a), 0.1), (math.cos(a) * 0.5, math.sin(a) * 0.5, 1), R.uniform(0.3, 0.6), 0.10, IC, a) for a in np.linspace(0, math.tau, 12)[:-1]]
def sunflower(look, head, pose):
    ST = stem('stalk', '#5d8030')
    if not head: mound(1.2, 0.28, seed=16); rosette(9, 1.05, 0.72, '#4c7c26', z=0.26, r=0.14, seed=5); limb([(0, 0, 0.2), (-0.1, 0.04, 0.8), (0, 0, 1.5)], [0.14, 0.11, 0.10], ST, 12, 5); leaves([((-0.06, 0.03, 0.9), (0.3, 0.9, 0.3), (0, 0, 1), 0.8, 0.45, 0.9, GRN, 0.3), ((-0.06, 0, 1.05), (-0.4, -0.9, 0.3), (0, 0, 1), 0.8, 0.45, 0.9, GRN, 0.3)])
    YE = ('#eaa80e', '#f2bc20', '#d98a08'); SD = stem('seeds', '#5a3a1a', 1.0)
    def flower(c, r, ax=(0.62, 0, 0.78), sun=False):
        a = V(ax).normalized(); petals(c, 20, r * 0.92, r * 1.05, r * 0.52, YE, 0.18, ax, 3 if sun else 2, 3); e = a.to_track_quat('Z', 'Y').to_euler(); s = a.orthogonal().normalized(); t = a.cross(s)
        if sun: blob(c, (r * 0.95, r * 0.95, r * 0.26), glow('glow', '#ff9e10', '#fff6c0', 2.8), e, n=28); petals(V(c) + a * 0.08, 16, r * 0.50, r * 0.62, r * 0.30, YE, 0.6, ax, 2, 5); return
        blob(c, (r, r, r * 0.30), SD, e, n=28)
        for i in range(210): q = r * 0.95 * math.sqrt((i + 0.5) / 210); w = i * 2.39996; h = r * 0.30 * math.sqrt(max(0, 1 - (q / r) ** 2)); p = V(c) + (s * math.cos(w) + t * math.sin(w)) * q + a * h; blob(p, (0.030, 0.030, 0.022), plain('seedtip', '#8a5a22' if q < r * 0.45 else '#4a2c12', 0.6), e, n=6)
    if look == 0: flower((0.10, 0, 1.75), 0.56)
    elif look == 1: limb([(0, 0, 1.0), (-0.3, 0.35, 1.5), (-0.25, 0.42, 1.95)], [0.10, 0.09, 0.08], ST, 10, 4); limb([(0, 0, 0.9), (0.3, -0.4, 1.15), (0.40, -0.45, 1.35)], [0.09, 0.08, 0.07], ST, 10, 4); flower((-0.18, 0.46, 2.05), 0.46); flower((0.45, -0.50, 1.50), 0.46)
    else: flower((0.10, 0, 1.80), 0.60, sun=True)
def repeater(look, head, pose):
    ST = stem('stalk', '#6f9a30'); BK = bark('bark', '#6a4c30', moss=0.15, sc=1.6); GD = gold('brass', '#c08e34'); k = 0.12 if pose else 0.0
    if not head:
        mound(1.30, 0.26, seed=18 + look); rosette(8, 1.10, 0.62, '#4f8028', z=0.24, r=0.30, seed=8 + look)
        if look == 0: PT = plain('pot', '#6a4028', 0.75); lathe((0, 0, 0.22), [(0, 0.40), (0.30, 0.50), (0.34, 0.56), (0.46, 0.56), (0.46, 0.48), (0.36, 0.46), (0.36, 0.0)], PT, 'Z', 28); limb([(0, 0, 0.5), (0, 0, 1.0)], [0.16, 0.14], ST, 12, 1)
        else: b = Body(); b.chain([(0, 0, 0.1), (0, 0, 0.8), (0, 0, 1.45)], [0.50, 0.32, 0.36]); [b.chain([(0.2 * math.cos(a), 0.2 * math.sin(a), 0.5), (0.65 * math.cos(a), 0.65 * math.sin(a), 0.20), (1.05 * math.cos(a + .3), 1.05 * math.sin(a + .3), 0.05)], [0.17, 0.12, 0.04]) for a in np.linspace(0, math.tau, 7)[:-1]]; melt(b.pieces(), BK, 0.04, 3, 'trunk', disp=0.10); look == 2 and [leaves([(V((0.30 * math.cos(a), 0.30 * math.sin(a), 0.9)), V((math.cos(a) * 0.7, math.sin(a) * 0.7, 0.9)), (0, 0, 1), 0.62, 0.30, 0.6, '#c8983c', 0.3)], GD) for a in np.linspace(0, math.tau, 7)[:-1]]
        return
    if look == 0:
        M = stem('pod', '#86b434', 0.4); LP = stem('lip', '#a4cc50', 0.4)
        for y, x, z in ((0.50, -0.05, 2.05), (-0.48, 0.18, 1.80)): limb([(0, 0, 1.0), (-0.25, y * 0.8, 1.35), (x - 0.25, y, z - 0.15)], [0.13, 0.11, 0.12], ST, 12, 5); pea((x - k, y, z), (1, y * 0.05, 0.05), 0.46, M, LP, plain('bore', '#0c0a06', 0.9)); [eye((x + 0.10 - k, y + q * 0.26, z + 0.34), (0.6, q * 0.5, 0.7), 0.10) for q in (1, -1)]; leaves([((x - 0.42, y, z + 0.10), (-0.9, q * 0.5, 0.4), (0, 0, 1), 0.55, 0.28, 1.1, '#6f9a30', 0.3) for q in (1, -1)])
        return
    z = 1.90; b = Body(); b.bone((-0.95, 0, z), (-0.05, 0, z), 0.42, 0.52); b.ball((-0.95, 0, z), (0.35, 0.40, 0.40)); melt(b.pieces(), BK, 0.035, 3, 'stock', disp=0.14); MT = steel('barrel', '#7a7f84', 0.32) if look == 1 else plain('dkbarrel', '#2c2620', 0.4, 0.4); GN = glow('glow', '#6ae01c', '#eaffb8', 2.2)
    for i in range(6): a = i / 6 * math.tau; y, q = 0.27 * math.cos(a), 0.27 * math.sin(a); barrel((-0.05 - k, y, z + q), (1, 0, 0), [(0, 0.0), (0, 0.10), (1.35, 0.10), (1.35, 0.07), (1.0, 0.065), (1.0, 0.0)], MT, 14); blob((1.30 - k if look == 2 else 1.02 - k, y, z + q), (0.02, 0.085, 0.085), GN if look == 2 else plain('bore', '#0c0a06', 0.9), n=12)
    for x in ((0.02, 0.62, 1.12) if look == 1 else (0.02, 0.55, 1.05)): barrel((x - k, 0, z), (1, 0, 0), [(0, 0.0), (0, 0.42), (0.10, 0.42), (0.10, 0.0)] if x < 1 else [(0, 0.24), (0, 0.41), (0.09, 0.41), (0.09, 0.24), (0, 0.24)], BK if look == 1 else GD, 26)
    if look == 1: P = [V((-0.42 + 0.03 * math.sin(a * 2), 0.64 * math.cos(a), z - 0.12 + (0.66 if math.sin(a) > 0 else 0.86) * math.sin(a))) for a in np.linspace(0, math.tau, 23)[:-1]]; [blob(p, 0.115, stem('peas', '#7fae30', 0.3), n=14) for p in P]
    else:
        for q in (1, -1): leaves([(V((-0.45 - 0.09 * i, q * 0.36, z + 0.30)), V((-0.75 + 0.05 * i, q * (0.35 + 0.12 * i), 0.62 - 0.10 * i)), V((0.3, q * 0.4, 1)), 0.95 - 0.10 * i, 0.26, -0.25, '#c8983c', 0.25) for i in range(5)], GD, 'blade')
def shroomcap(c, r, h, cols, seed=0, spiral=2.0, spots=0):
    """A cap painted with a glowing spiral, gills beneath, the rim curled."""
    nm = f'cap{seed}'; t = NT(nm); X, Y, Z = t.sep.outputs; dx, dy = t.math('SUBTRACT', X, V(c).x), t.math('SUBTRACT', Y, V(c).y); rad = t.math('SQRT', t.math('ADD', t.math('MULTIPLY', dx, dx), t.math('MULTIPLY', dy, dy))); an = t.math('ARCTAN2', dy, dx); w = t.math('SINE', t.math('ADD', t.math('SUBTRACT', t.math('MULTIPLY', rad, 7.5 * spiral / r), t.math('MULTIPLY', an, 1.0 if spiral < 2 else 2.0)), t.math('MULTIPLY', t.noise(2.5, 4), 1.6))); s = t.math('MULTIPLY', t.ramp(w, 0.35, 0.95), t.ramp(rad, r * 0.98, r * 0.80)); b, e, g = (lin(q) for q in cols)
    base = t.mix(t.ramp(t.noise(4, 6, 0.65), 0.3, 0.7), dk(b, 0.55), dk(b, 1.15)); base = t.mix(t.ramp(rad, r * 0.55, r * 1.02), base, e); col = t.mix(t.math('MULTIPLY', s, 0.85), base, g); m = t.done(col, 0.30, 0, [(t.noise(8, 5), 0.3, 0.04)], coat=0.5, sss=0.15); p = [n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'][0]; p.inputs['Emission Color'].default_value = g; m.node_tree.links.new(t.math('MULTIPLY', s, 0.9), p.inputs['Emission Strength']); parts._MATS[nm] = m
    P = [(h * 1.0, 0.0), (h * 0.985, r * 0.18), (h * 0.93, r * 0.36), (h * 0.80, r * 0.58), (h * 0.58, r * 0.78), (h * 0.28, r * 0.94), (h * 0.04, r * 1.0), (-h * 0.10, r * 0.97), (-h * 0.10, r * 0.90), (h * 0.05, r * 0.72), (h * 0.12, r * 0.30), (h * 0.12, 0.0)]; o = lathe(c, P, m, 'Z', 48); q = o.modifiers.new('u', 'SUBSURF'); q.levels = q.render_levels = 1
def charm(look, head, pose):
    SK = plain('shroomstem', ('#c8a8b4', '#c8a8b8', '#c89a8a')[look], 0.55); cols = (('#7a3a96', '#a85a9a', '#ff8ae0'), ('#7e3aa0', '#b05aa8', '#ff9ae8'), ('#a8406c', '#c86a5a', '#ffc060'))[look]; mound(1.15, 0.16, seed=20, pebbles=10); b = Body(); b.chain([(0, 0, 0.05), (0, 0, 0.6), (0, 0, 1.45)], [0.62, 0.52, 0.36]); melt(b.pieces(), SK, 0.04, 3, 'stem', disp=0.05); shroomcap((0, 0, 1.55), 1.30, 0.75, cols, 1, 2.0 if look == 0 else 2.4); look == 2 and limb([(0.50 * math.cos(a), 0.50 * math.sin(a), 1.1) for a in np.linspace(0, math.tau, 21)], [0.06] * 21, gold('brass'), 8, 2)
    R = np.random.default_rng(3)
    for i in range((5, 10, 12)[look]): a = i * 2.4 + 0.5; q = R.uniform(1.15, 1.55); s = R.uniform(0.20, 0.42) * (1.15 if look == 2 else 1); p = V((q * math.cos(a), q * math.sin(a), 0.02)); limb([p, p + V((0.04, 0, s * 1.4))], [s * 0.36, s * 0.24], SK, 12, 1); shroomcap(p + V((0.04, 0, s * 1.35)), s, s * 0.62, cols, 10 + i, 1.4)
def jaw(r, open_, UP, LO, IN, TO, eyes=False):
    """The Snapjaw's head at the origin, looking +X."""
    a = open_; H = []
    for k, m in ((1, UP), (-1, LO)):
        bm = bmesh.new(); G = []
        for i in range(17):
            t = i / 16 * math.pi; ring = []
            for j in range(13): u = j / 12 * math.pi / 2; x, y, z = math.cos(t - math.pi / 2) * 0, 0, 0; ring.append(None)
            G.append(ring)
        bm.free(); b = Body(); b.ball((0, 0, 0), (r * 1.15, r, r * 0.95)); R_ = Matrix.Rotation(-k * a * 0.5, 3, 'Y'); piv = V((-r * 0.75, 0, 0)); o = melt(b.pieces(), m, 0.032, 2, 'jaw', keep=lambda p: p.z * k > -0.004, disp=0.05); o.data.transform(Matrix.Translation(piv) @ R_.to_4x4() @ Matrix.Translation(-piv)); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = 0.09 * r; s.offset = -1; H.append((k, R_, piv))
        f = lambda p: piv + R_ @ (V(p) - piv); limb([f((r * 1.15 * math.cos(q), r * math.sin(q), 0.0)) for q in np.linspace(-2.2, 2.2, 25)], [0.085 * r] * 25, LO if k > 0 else UP, 8, 1)
        for i in range(15): q = -1.75 + i * 0.25; p = V((r * 1.10 * math.cos(q), r * 0.96 * math.sin(q), 0.0)); L = r * (0.34 if i % 2 else 0.24); spike(f(p), f(p * 0.97 + V((0, 0, -k * L))), 0.055 * r, TO, 7)
    blob(piv + V((r * 0.70, 0, 0)), (r * 0.75, r * 0.72, r * 0.18 + 0.10 * a * r), IN, n=20); a > 0.3 and limb([(-r * 0.3, 0, -0.05), (r * 0.5, 0.06, 0.0), (r * 1.25, -0.03, -0.10 * r)], [0.16 * r, 0.17 * r, 0.05 * r], plain('tongue', '#8a2a3a', 0.25, coat=0.8), 12, 4)
    return H
def chomp(look, head, pose):
    PU = chitin('purple', '#5e2f6e', '#2a1034', '#8f5a9e', 0.30, 1.2, 0.35); LO = stem('jawlow', '#7a8a40', 0.5); IN = plain('mouth', '#4a0c1a', 0.3, coat=0.6); TO = chitin('tooth', '#d8ceb0', '#8a7a58', '#f4ecd4', 0.25, 2.0, 0.2); ST = stem('stalk', '#5f7f34' if look == 0 else '#5a3a5e', 1.2); BN = chitin('thorn', '#c8b890', '#7a6a48', '#efe6cc', 0.3, 2.0, 0.2); op = 0.95 if not pose else 0.08
    def crown(c, r, n=11): R = np.random.default_rng(2); [spike(V(c) + d * r * 0.92, V(c) + d * r * 1.28 + V((-0.08, 0, 0)), 0.055, BN, 7) for d in (V((R.uniform(-0.8, 0.45), R.uniform(-0.8, 0.8), 1)).normalized() for _ in range(n))]
    if look < 2:
        if not head:
            mound(1.2, 0.24, seed=22); 
            if look == 0: rosette(8, 1.15, 0.70, '#476f2a', z=0.24, r=0.15, seed=6, bend=1.5); limb([(0, 0, 0.2), (-0.15, 0, 0.8), (-0.25, 0, 1.3)], [0.17, 0.14, 0.14], ST, 12, 4)
            else: b = Body(); [b.chain([(0, 0, 0.7), (0.5 * math.cos(a), 0.5 * math.sin(a), 0.35), (1.15 * math.cos(a + .3), 1.15 * math.sin(a + .3), 0.05)], [0.20, 0.14, 0.03]) for a in np.linspace(0, math.tau, 10)[:-1]]; b.chain([(0, 0, 0.3), (-0.2, 0, 1.3)], [0.34, 0.22]); melt(b.pieces(), ST, 0.035, 3, 'roots', disp=0.08)
            return
        c = V((0.30, 0, 1.95)) if not pose else V((0.72, 0, 1.75)); r = 0.66; n0 = len(parts.OBJ); jaw(r, op, PU, LO, IN, TO); crown((0, 0, 0), r)
        for o in parts.OBJ[n0:]: o.matrix_world = Matrix.Translation(c) @ o.matrix_world
        limb([(-0.25, 0, 1.25), (-0.42, 0, 1.7), (c.x - 0.62, 0, c.z)], [0.15, 0.15, 0.20], ST, 12, 4); look == 0 and leaves([((-0.42, k * 0.1, 1.75), (-0.7, k * 0.7, 0.3), (0, 0, 1), 0.7, 0.36, 1.0, '#476f2a', 0.3) for k in (1, -1)])
        if look == 1: # two claws on long arms
            for k in (1, -1): e = V((0.95 if not pose else 1.30, k * 0.80, 1.05)); limb([(-0.25, k * 0.1, 1.35), (0.0, k * 0.85, 1.45), (0.55, k * 0.98, 1.20), e], [0.13, 0.12, 0.11, 0.12], ST, 12, 5); [limb([e, e + V((0.30, k * 0.22 * q, 0.10)), e + V((0.62, k * 0.06 * q, 0.02))], [0.14, 0.12, 0.0], PU, 10, 4, round_=False) for q in (1.3, -0.9)]
        return
    # look 2: the crowned brute in petal plate
    from human import Man; m = Man(0 if not pose else 7, tw=0.0, wide=1.55, lean=0.30); AR = paint('armour', '#5a2f66', '#2a1034', '#c89ad0', rough=0.36, grime=0.4, wear=0.6); GD = gold('brass'); r = V((0.95, -0.95, 1.30)) if not pose else V((1.45, -0.45, 1.6)); l = V((0.95, 0.95, 1.30)) if not pose else V((1.45, 0.45, 1.6)); m.hands(r, l, PU); m.suit(PU, 0.10); m.greaves(AR, thigh=True); m.bracers(AR, r=1.15); m.pauldrons(AR, None, (0.36, 0.32, 0.26), 3, GD); m.vest(AR, 1.05, 0); m.belt(GD, 0.06); m.boots(AR, 0.5)
    for k, w in ((1, l), (-1, r)): [spike(w + V((0.10, k * 0.06 * q, 0.02)), w + V((0.42, k * 0.10 * q, -0.10)), 0.05, BN) for q in (-1, 0, 1)]
    for k in (1, -1): [spike(m.C(-0.05 + 0.12 * i, k * 0.62, 0.50), m.C(-0.12 + 0.12 * i, k * 0.86, 0.85), 0.07, BN) for i in range(3)]
    n0 = len(parts.OBJ); jaw(0.56, op, PU, LO, IN, TO); crown((0, 0, 0), 0.56, 7); lathe((-0.10, 0, 0.42), [(0, 0.33), (0.14, 0.36), (0.15, 0.31), (0, 0.28), (0, 0.33)], GD, 'Z', 24); leaves([(V((-0.10 + 0.30 * math.cos(a), 0.30 * math.sin(a), 0.52)), V((math.cos(a) * 0.5, math.sin(a) * 0.5, 0.9)), (0, 0, 1), 0.46, 0.30, 0.5, '#a8468c', 0.3) for a in np.linspace(0, math.tau, 10)[:-1]], leafmat('petalmat', 0.5, 0.35, 0.05), 'petal'); c = m.neck + V((0.22, 0, 0.22))
    for o in parts.OBJ[n0:]: o.matrix_world = Matrix.Translation(c) @ o.matrix_world
def face_(c, d, up, s, dark, lid=None, angry=True):
    d = V(d).normalized(); up = V(up); up = (up - d * up.dot(d)).normalized(); y = up.cross(d)
    for k in (1, -1): p = V(c) + y * k * 0.23 * s + up * 0.08 * s; eye(p, d, 0.115 * s); limb([p + y * k * 0.17 * s + up * (0.20 if angry else 0.10) * s + d * 0.05 * s, p + up * 0.14 * s + d * 0.10 * s, p - y * k * 0.12 * s + up * (0.03 if angry else 0.12) * s + d * 0.08 * s], [0.045 * s, 0.055 * s, 0.04 * s], dark, 8, 3)
    limb([V(c) + y * q * 0.20 * s - up * (0.22 + 0.10 * q * q) * s + d * (0.04 - 0.05 * q * q) * s for q in np.linspace(-1, 1, 7)], [0.030 * s] * 7, plain('mouthline', '#1a0c06', 0.8), 7, 2)
def sprout(look, head, pose):
    BK = bark('husk', '#7a5836', sc=1.3); mound(1.15, 0.20, seed=24); b = Body(); b.chain([(0, 0, 0.3), (0, 0, 0.8), (0, 0, 1.5), (0.03, 0, 1.9)], [0.72, 0.74, 0.38, 0.16]); [b.chain([(0.45 * math.cos(a), 0.45 * math.sin(a), 0.4), (0.85 * math.cos(a), 0.85 * math.sin(a), 0.18), (1.35 * math.cos(a + .25), 1.35 * math.sin(a + .25), 0.03)], [0.16, 0.10, 0.02]) for a in np.linspace(0, math.tau, 14)[:-1]]; melt(b.pieces(), BK, 0.035, 3, 'husk', disp=0.10); face_((0.50, 0, 1.12), (0.85, 0, 0.55), (0, 0, 1), 1.15, bark('brow', '#4a321e', sc=2)); leaves([((0.02, 0, 1.92), (math.cos(a) * 0.9, math.sin(a) * 0.9, 0.35), (0, 0, 1), 1.0, 0.60, 1.2, ('#5a8a2c', '#4a7a26')[i % 2], 0.3) for i, a in enumerate((0.9, 2.3, 3.9, 5.4))])
def pod(look, head, pose):
    CH = plain('cherry', '#8e0f16', 0.14, 0.0, 1.0); NT_ = bark('shell', '#8a6540', '#3f2614', sc=1.4); b = Body(); [b.ball((0, k * 0.34, 0.24), (0.52, 0.46, 0.34)) for k in (1, -1)]; melt(b.pieces(), NT_, 0.03, 3, 'bowl', keep=lambda p: p.z < 0.34, thick=0.05)
    for k in (1, -1): q = Body(); [q.ball((0, k * 0.36 + s * 0.07, 0.62), (0.40, 0.35, 0.40)) for s in (1, -1)]; melt(q.pieces(), CH, 0.028, 3, 'cherry'); face_((0.30, k * 0.36, 0.76), (0.72, k * 0.05, 0.70), (0, 0, 1), 0.62, plain('brow', '#2a0608', 0.5)); limb([(0, k * 0.36, 0.98), (-0.08, k * 0.22, 1.35), (-0.20, 0.0, 1.62)], [0.045, 0.036, 0.045], stem('twig', '#6a8a30'), 8, 4)
    limb([(-0.20, 0, 1.60), (-0.26, 0, 1.78), (-0.36, 0.02, 1.88)], [0.05, 0.035, 0.030], leather('fuse', '#5a4430'), 8, 3); flames((-0.38, 0.02, 1.84), 0.10, 0.36, 8, ('#ff8a14', '#fff0a0'), 1)
def build(key, pose):
    fresh(); head = key.endswith('_head'); n, l = (key[:-5] if head else key).rsplit('_', 1); {'solar_pea_fusion': solar, 'gatling_cherry_bomber': berry, 'flame_melon_mortar': mortar, 'star_emperor': star, 'frost_wallnut_bastion': bastion, 'sunflower': sunflower, 'repeater_gatling': repeater, 'hypno_shroom': charm, 'chomper': chomp, 'wallnut_barrier': sprout, 'cherry_pod': pod}[n](int(l), head, pose); return parts.OBJ
