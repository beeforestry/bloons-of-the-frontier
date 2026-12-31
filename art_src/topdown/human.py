"""One soldier's body for every trooper on foot: hips, chest, bent arms that reach their hands, legs that walk. Kits (troops.py) dress it. Same build as trooper.py's Marine. Original work."""
from topcam import *
from parts import *
from real import *
from parts import _add
def rot(p, a): return V((p[0] * math.cos(a) - p[1] * math.sin(a), p[0] * math.sin(a) + p[1] * math.cos(a), p[2]))
def ik(a, b, l1, l2, hint):
    d = b - a; L = min(d.length, (l1 + l2) * 0.995); u = d.normalized(); x = (l1 * l1 - l2 * l2 + L * L) / (2 * L); h = math.sqrt(max(0.0, l1 * l1 - x * x)); n = V(hint); n = n - u * n.dot(u); return a + u * x + n.normalized() * h
FP = False # True = for first person (solid.py): the heads somebody looks in the eye
FPW = 1.0 # first person sees a body from the side: a little narrower than from above (solid.py)
class Man:
    """pose 0-5 = one stride, 6 = standing ready, 7 = the blow. tw = turn of the chest; wide = how broad."""
    def __init__(s, pose, tw=-0.5, lean=0.24, wide=1.0, stride=0.62, swing=0.06):
        s.pose = pose; s.walk = pose < 6; s.ph = pose / 6 * math.tau; s.s_ = math.sin(s.ph) if s.walk else 0; s.bob = 0.035 * math.cos(2 * s.ph) if s.walk else -0.06; s.tw = tw + (swing * s.s_ if s.walk else 0); s.lean = lean + (0 if s.walk else 0.06); s.w = wide * FPW
        s.hip = V((-0.08, 0, 1.62 + s.bob)); s.C = lambda x, y, z: s.hip + V((s.lean + 0.02, 0, 0.72)) + rot((x * s.w, y * s.w, z), s.tw); s.neck = s.C(0.08, 0, 0.44); s.hd = s.neck + V((0.10, 0.02, 0.26)); s.hz = lambda x, y, z: s.hd + V((x, y, z)); s.b = Body(); s.leg = {}; s.arm = {}
        b = s.b; q = s.w; b.ball(s.hip, (0.27 * q, 0.34 * q, 0.25)); b.chain([s.hip, s.C(0, 0, -0.30), s.C(0, 0, 0.10)], [0.28 * q, 0.30 * q, 0.33 * q]); b.ball(s.C(0, 0, 0.12), (0.30 * q, 0.44 * q, 0.33), rot=(0, 0, s.tw)); b.bone(s.C(0, 0, 0.30), s.neck, 0.17, 0.13)
        for k in (1, -1):
            m = s.s_ * k if s.walk else (0.62 if k > 0 else -0.75); up = 0.34 * max(0, math.cos(s.ph) * k) if s.walk else 0; ft = V((m * (stride if s.walk else 0.75) - 0.02, k * (0.24 if s.walk else 0.36) * q, 0.16 + up)); hj = s.hip + V((0, k * 0.17 * q, -0.10)); kn = ik(hj, ft + V((-0.05, 0, 0.06)), 0.78, 0.80, (1, k * 0.25, 0)); s.leg[k] = (hj, kn, ft, up)
            b.chain([hj, hj.lerp(kn, 0.5), kn], [0.245 * q, 0.215 * q, 0.165 * q], '', 3); b.chain([kn, kn.lerp(ft, 0.4) + V((-0.03, 0, 0)), ft + V((-0.05, 0, 0.12))], [0.165 * q, 0.165 * q, 0.125 * q], '', 3)
    def hands(s, r, l, glove, hint=((-0.3, -1.0, -0.8), (-0.3, 1.0, -0.8)), sleeve=1.0):
        for k, w, h_ in ((-1, V(r), hint[0]), (1, V(l), hint[1])):
            sh = s.C(0.02, k * 0.47, 0.24); L = 0.62 * (1 + (s.w - 1) * 0.6); e = ik(sh, w, L, L, h_); s.arm[k] = (sh, e, w); q = s.w * sleeve; s.b.chain([sh, sh.lerp(e, 0.5), e], [0.185 * q, 0.165 * q, 0.135 * q], '', 3); s.b.chain([e, e.lerp(w, 0.45), w], [0.135 * q, 0.135 * q, 0.095 * q], '', 3); d = (w - e).normalized()
            h = Body(); h.ball(w + d * 0.03, (0.105, 0.09, 0.075), rot=d.to_track_quat('X', 'Z').to_euler()); sd = d.cross(V((0, 0, 1))).normalized()
            for i in range(4): q_ = w + d * 0.08 + sd * (i - 1.5) * 0.045; h.chain([q_, q_ + d * 0.08, q_ + d * 0.09 + V((0, 0, -0.07))], [0.032, 0.03, 0.026], '', 2)
            melt(h.pieces(), glove, 0.02, 2, 'glove')
        return s
    def suit(s, m, disp=0.07): return melt(s.b.pieces(), m, 0.032, 4, 'suit', disp=disp)
    def boots(s, m, high=0.0):
        for k in (1, -1):
            hj, kn, ft, up = s.leg[k]; tl = -0.45 * up; f = Body(); f.bone(ft + V((-0.06, 0, 0.12)), ft + V((-0.06, 0, -0.02)), 0.13 * s.w, 0.115); f.chain([ft + V((-0.10, 0, -0.06)), ft + V((0.12, k * 0.02, -0.06 + tl * 0.4)), ft + V((0.30, k * 0.05, -0.08 + tl))], [0.10, 0.115, 0.09], '', 2); melt(f.pieces(), m, 0.028, 3, 'boot')
            if high: limb([ft + V((-0.05, 0, 0.05)), kn.lerp(ft, 1 - high)], [0.145 * s.w, 0.185 * s.w], m, 14, 1)
    def greaves(s, m, knee=True, thigh=False):
        for k in (1, -1):
            hj, kn, ft, _ = s.leg[k]; limb([kn.lerp(ft, 0.18) + V((0.03, 0, 0)), kn.lerp(ft, 0.80) + V((0.02, 0, 0))], [0.185 * s.w, 0.145 * s.w], m, 14, 1); knee and blob(kn + V((0.07, 0, 0)), (0.14 * s.w, 0.165 * s.w, 0.19), m, (0, -0.5, 0), n=20)
            if thigh: limb([hj.lerp(kn, 0.32), hj.lerp(kn, 0.86)], [0.265 * s.w, 0.205 * s.w], m, 16, 1)
    def bracers(s, m, elbow=True, r=1.0):
        for k in (1, -1): sh, e, w = s.arm[k]; limb([w.lerp(e, 0.22), w.lerp(e, 0.80)], [0.135 * r * s.w, 0.168 * r * s.w], m, 16, 1); elbow and blob(e, 0.155 * s.w, m, n=18)
    def pauldrons(s, m, mark=None, size=(0.27, 0.22, 0.19), layers=2, trim=None):
        for k in (1, -1):
            z = tuple(q * s.w for q in size)
            for i in range(layers): c = s.C(0.02, k * (0.53 + i * 0.05), 0.30 - i * 0.09); blob(c, (z[0] * (1 - 0.05 * i), z[1], z[2]), m, (k * -(0.55 + 0.2 * i), 0, s.tw), n=26)
            c = s.C(0.02, k * 0.53, 0.30); arc = lambda f, r0, r1, n=9: [c + rot((z[0] * 1.02 * f * math.cos(q), k * (0.02 + z[1] * 0.72 * f * math.sin(q)), z[2] * (0.92 - 0.62 * math.sin(q)) * 0.90), s.tw) for q in np.linspace(r0, r1, n)]
            if mark: limb(arc(1.0, 0.35, 2.8), [0.026] * 9, mark, 8, 3)
            if trim: limb(arc(1.06, -0.1, 3.24), [0.020] * 9, trim, 8, 3)
    def vest(s, m, fat=1.0, disp=0.03): v = Body(); v.ball(s.C(0.0, 0, 0.08), (0.34 * s.w * fat, 0.46 * s.w * fat, 0.36), rot=(0, 0, s.tw)); v.ball(s.C(0.02, 0, -0.16), (0.33 * s.w * fat, 0.40 * s.w * fat, 0.26), rot=(0, 0, s.tw)); return melt(v.pieces(), m, 0.03, 3, 'vest', disp=disp)
    def belt(s, m, r=0.045): limb([s.hip + V((0.31 * s.w * math.cos(a), 0.37 * s.w * math.sin(a), 0.10)) for a in np.linspace(0, math.tau, 13)], [r] * 13, m, 8, 2)
    def skirt(s, m, n=8, L=0.55, r=1.0, col2=None):
        """Coat tails / tabard: strips hanging from the belt, swung by the stride."""
        for i in range(n): a = (i + 0.5) / n * math.tau; d = V((math.cos(a), math.sin(a), 0)); o = s.hip + V((0.29 * s.w * d.x, 0.35 * s.w * d.y, 0.10)); sw = V((-0.16 - 0.08 * s.s_ * d.y, 0, 0)); w = d.cross(V((0, 0, 1))) * (0.17 * s.w * 6.5 / n * 1.25); leaf([o, o + d * 0.10 * r + V((0, 0, -L * 0.5)) + sw * 0.4, o + d * 0.18 * r + V((0, 0, -L)) + sw], [w * 0.9, w * 1.1, w * 1.2], (col2 if col2 and i % 2 else m), 0.025)
    def cape(s, m, L=1.15, w=0.55, hood=False, flow=0.25, thick=0.03):
        """A cloak from the shoulders, hanging back in folds."""
        rows, cols = 13, 37; bm = bmesh.new(); G = []
        for i in range(rows):
            t = i / (rows - 1); r = []
            for j in range(cols):
                u = j / (cols - 1) * 2 - 1; hw = w * (0.86 + 0.42 * t); y = u * hw; back = 0.36 * math.sqrt(max(0.0, 1 - (u * 0.86) ** 2)) * (1 - 0.25 * t); x = -back - 0.02 - t * flow - 0.045 * t ** 0.6 * math.sin(u * 9.5 + 1.2 * s.ph) - 0.02 * math.sin(u * 17 + 2 * t); z = 0.42 - 0.14 * u * u - 0.10 * (1 - u * u) * (t < 0.01) - L * t; p = s.C(x, y, z); p.x -= 0.12 * t * (1 + 0.5 * s.s_); p.z = max(p.z, 0.08); r.append(bm.verts.new(p))
            G.append(r)
        for a, b in zip(G, G[1:]):
            for j in range(cols - 1): bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
        o = _add(bm, 'cape', m, smooth=True); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = thick; q.offset = 1; o['smooth'] = False; return o
    def face(s, col='#a9745a', hair_=None, beard=None, who=None, style='full', tufts=0):
        if FP and who: import faces; return faces.face(s, who, hair_, beard, style, tufts)
        h = Body(); h.ball(s.hz(0, 0, 0.0), (0.185, 0.16, 0.20)); h.ball(s.hz(0.07, 0, -0.09), (0.13, 0.115, 0.12)); h.ball(s.hz(0.185, 0, -0.03), (0.035, 0.028, 0.05)); [h.ball(s.hz(0, k * 0.165, -0.02), (0.035, 0.025, 0.055)) for k in (1, -1)]; melt(h.pieces(), flesh('face', col), 0.02, 2, 'head')
        for k in (1, -1): blob(s.hz(0.165, k * 0.065, 0.015), 0.022, plain('eye', '#1a1412', 0.1, coat=1.0), n=10)
        if hair_: g = Body(); g.ball(s.hz(-0.035, 0, 0.045), (0.19, 0.178, 0.19)); melt(g.pieces(), cloth('hairdo', hair_, None, 0.9, 14.0), 0.02, 2, 'hairdo', disp=0.04)
        if beard: g = Body(); g.ball(s.hz(0.10, 0, -0.15), (0.12, 0.11, 0.09)); melt(g.pieces(), cloth('beard', beard, None, 0.9, 14.0), 0.02, 2, 'beard', disp=0.03)
    def pack(s, m, size=(0.36, 0.54, 0.55), at=(-0.44, 0, 0.08)): p = Body(); x, y, z = at; a, b, c = size; [p.bone(s.C(x, y + sy * b * 0.32, z - c * 0.4), s.C(x, y + sy * b * 0.32, z + c * 0.4), a * 0.45, a * 0.45) for sy in (1, -1)]; return melt(p.pieces(), m, 0.028, 3, 'pack', disp=0.05)
def quiver(a, c, mat, vane='#d9d2c4', band='#7a2a20', n=6, r=0.085):
    """A quiver from its foot a to its mouth c, arrows out of the top."""
    limb([a, c], [r * 0.85, r], mat, 14, 1, round_=False); limb([c.lerp(a, 0.03), c.lerp(a, 0.10)], [r * 1.15] * 2, leather('strap', '#2a1c13', fold=0.2), 14, 1, round_=False); d = (c - a).normalized(); s = d.orthogonal().normalized(); t = d.cross(s)
    for i in range(n):
        u = (s * math.cos(i * 1.05) + t * math.sin(i * 1.05)) * r * 0.6; e = c + u + d * (0.20 + 0.05 * (i % 3)); limb([c + u - d * 0.1, e], [0.011, 0.011], wood('shaft', '#a9814f'), 6, 1, round_=False)
        for j in range(3): w = s * math.cos(j * 2.09 + i) + t * math.sin(j * 2.09 + i); leaf([e - d * 0.15 + w * 0.03, e - d * 0.03 + w * 0.03], [w * 0.025, w * 0.028], plain('vane' + (band if j else vane), band if j else vane, 0.8), 0.006)
def shield(c, n, up, R, front, rim, boss=None, kite=False, sun=None):
    """A shield at c looking along n: round, or a kite with a point."""
    n = V(n).normalized(); up = V(up); up = (up - n * up.dot(n)).normalized(); s = up.cross(n); P = []
    for i in range(40):
        a = i / 40 * math.tau
        if kite: x, y = math.sin(a), math.cos(a); x *= 0.82; y = y * 0.9 if y > 0 else y * 1.35; x *= 1 if y > -0.2 else max(0.0, 1 - ((-y - 0.2) / 1.15) ** 1.6)
        else: x, y = math.sin(a), math.cos(a)
        P.append((x * R, y * R))
    bm = bmesh.new(); f = lambda x, y, k: V(c) + s * x * k + up * y * k + n * (0.10 * (1 - k * k) * R * 2.2)
    rings = [[bm.verts.new(f(x, y, k)) for x, y in P] for k in (1.0, 0.8, 0.55, 0.28)]; m = bm.verts.new(f(0, 0, 0))
    for A, B in zip(rings, rings[1:]):
        for i in range(40): bm.faces.new((A[i], A[(i + 1) % 40], B[(i + 1) % 40], B[i]))
    for i in range(40): bm.faces.new((rings[-1][i], rings[-1][(i + 1) % 40], m))
    o = _add(bm, 'shield', front, smooth=True); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = 0.05; q.offset = -1; limb([f(x, y, 1.0) for x, y in P[::2]] + [f(*P[0], 1.0)], [0.032] * 21, rim, 8, 2); boss and blob(f(0, 0, 0) + n * 0.01, (0.10, 0.10, 0.06), boss, n.to_track_quat('Z', 'Y').to_euler(), n=18)
    if sun:
        for i in range(10): a = i / 10 * math.tau; d = s * math.sin(a) + up * math.cos(a); p = lambda k: f(0, 0, 0) + d * k * R - n * (0.22 * R * k * k) + n * 0.02; limb([p(0.16), p(0.34), p(0.52 if i % 2 else 0.42)], [0.030, 0.022, 0.0], sun, 6, 2, round_=False)
def blade(a, d, L, m, hilt, w=0.055): d = V(d).normalized(); a = V(a); s = d.cross(V((0, 0, 1))).normalized(); leaf([a + d * 0.12, a + d * 0.3, a + d * L * 0.86, a + d * L], [s * w, s * w, s * w * 0.8, s * 0.004], m, 0.022); limb([a - d * 0.16, a + d * 0.08], [0.028, 0.028], leather('strap', '#2a1c13', fold=0.2), 8, 1); limb([a + d * 0.10 - s * 0.16, a + d * 0.10 + s * 0.16], [0.028, 0.028], hilt, 8, 1); blob(a - d * 0.18, 0.045, hilt, n=12)
def hat(c, R, m, crown=(0.20, 0.20), curl=0.08, band=None, tri=False, plume=None, straw=False):
    """Broad brim, or a tricorne with its brim turned up on three sides."""
    bm = bmesh.new(); N_, G = 48, []
    for k, r, z in ((0, 0.0, crown[1]), (1, crown[0] * 0.75, crown[1] * 0.98), (2, crown[0] * 0.98, crown[1] * 0.72), (3, crown[0] * 1.04, 0.0), (4, R * 0.75, -0.02), (5, R, 0.0)):
        ring = []
        for i in range(N_):
            a = i / N_ * math.tau; rr, zz = r, z
            if k >= 4: up = max(0, math.cos(3 * (a - (0 if not tri else math.pi)))) if tri else abs(math.sin(a)) ** 2; lift = (0.22 if tri else curl) * up * ((k - 3) / 2) ** 1.5; rr = r * (1 - (0.42 if tri else 0.10) * up * ((k - 3) / 2)); zz = z + lift
            ring.append(bm.verts.new(V(c) + V((rr * math.cos(a), rr * math.sin(a) * 0.94, zz))))
        G.append(ring)
    for A, B in zip(G, G[1:]):
        for i in range(N_): bm.faces.new((A[i], A[(i + 1) % N_], B[(i + 1) % N_], B[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); o = _add(bm, 'hat', m, smooth=True); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = 0.02; u = o.modifiers.new('u', 'SUBSURF'); u.levels = u.render_levels = 1; o['smooth'] = False
    if band: limb([V(c) + V((crown[0] * 1.05 * math.cos(a), crown[0] * 1.0 * math.sin(a), 0.035)) for a in np.linspace(0, math.tau, 13)], [0.026] * 13, band, 8, 2)
    if plume: fluff([V(c) + V(p) for p in ((-0.02, 0.16, 0.12), (-0.18, 0.24, 0.24), (-0.38, 0.22, 0.22), (-0.55, 0.12, 0.08))], plume, 0.12)
def fluff(P, col, r, n=1600, seed=2):
    """A plume: soft barbs along a quill."""
    Q, _ = smoothed(P, [1] * len(P), 6); Q = [V(q) for q in Q]; R = np.random.default_rng(seed); B, D, L = [], [], []
    for _ in range(n): t = R.random(); i = min(len(Q) - 2, int(t * (len(Q) - 1))); d = (Q[i + 1] - Q[i]).normalized(); u = V(R.normal(size=3)); u = (u - d * u.dot(d)).normalized(); B.append(Q[i].lerp(Q[i + 1], R.random())); D.append(u + d * 0.9); L.append(r * (0.6 + 0.6 * R.random()) * (1 - 0.55 * t))
    strands(B, D, L, lin(col)[:3], 0.007)
def strands(P, D, L, hue=(0.10, 0.04, 0.02), w=0.007, name='strand', bend=0.0):
    n = len(P); s = np.linspace(0, 1, 4)[None, :, None]; P, D, L = np.array(P, float), np.array(D, float), np.array(L, float); D /= np.linalg.norm(D, axis=1, keepdims=True); Q = P[:, None] + D[:, None] * s * L[:, None, None] - np.array([0, 0, bend]) * s ** 2 * L[:, None, None]; h = bpy.data.hair_curves.new(name); h.add_curves([4] * n); h.attributes['position'].data.foreach_set('vector', Q.reshape(-1).astype(np.float32)); r = h.attributes.get('radius') or h.attributes.new('radius', 'FLOAT', 'POINT'); r.data.foreach_set('value', np.tile(w * np.linspace(1, 0.1, 4), n).astype(np.float32)); c = h.attributes.new('hue', 'FLOAT_COLOR', 'CURVE'); H = np.array(hue, float); H = np.tile(H, (n, 1)) if H.ndim == 1 else H; c.data.foreach_set('color', np.concatenate([H, np.ones((n, 1))], 1).astype(np.float32).ravel()); h.materials.append(hair('hair')); o = bpy.data.objects.new(name, h); bpy.context.collection.objects.link(o); HAIR.append(o); return o
