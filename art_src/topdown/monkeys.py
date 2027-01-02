"""All the other monkeys (the Dart Scout is scout.py), dressed for their work, on the same body (monkey.py). Throwers and casters: poses 0 ready, 1 drawn back, 2 let go; gunners stand and aim (one pose);
monkey soldiers: 0-5 one stride, 6 ready, 7 the throw; the money monkey sits at its desk. Original work, no third-party meshes, textures or photos."""
from monkey import *
from human import hat, strands, fluff, quiver, rot
from flora import leaves, leafmat
from scout import dart, POSE
from trooper import rifle
from parts import _add
REAL = True; W, MID = 7.0, -0.35; SIZE = {'super_monkey': (7.4, 0.3), 'money_monkey': (7.8, 0.0), 'monkey_soldier': (6.2, -0.35), 'wizard_monkey': (7.4, -0.2)}; NOD = -0.30; NH = {'money_monkey': [108]}
FP = False # True for the first-person models (solid.py)
def Q(r): return lambda p: rz(p - r.C(0, 0, 0), -r.tw)
def suit(b, m, tags=('back', 'arm', 'chest', 'leg'), grow=0.075, z0=0.62, elbows=0.24, neck=0.34, disp=0.03, r=None, thick=0.03, cut=None):
    return melt(b.pieces(grow, tags), m, 0.035, 5, 'coat', lambda p: p.z > z0 and (p - r.neck).length > neck and all((p - r.elbow[k]).length > elbows for k in (1, -1)) and (cut is None or cut(p)), thick, disp)
def sleeves(r, m, t0=0.10, t1=0.84, a=0.215, b=0.15): return [limb([r.elbow[k].lerp(r.hand[k], t0), r.elbow[k].lerp(r.hand[k], t1)], [a, b], m, 16, 1, round_=False) for k in (1, -1)]
def shins(r, m, t0=0.12, t1=0.84, a=0.235, b=0.165): return [limb([r.knee[k].lerp(r.foot[k], t0), r.knee[k].lerp(r.foot[k], t1)], [a, b], m, 14, 1, round_=False) for k in (1, -1)]
def bands(r, m, at=(0.2, 0.75), part='arm', w=0.06, a=0.23, b=0.16):
    for k in (1, -1): p, q = (r.elbow[k], r.hand[k]) if part == 'arm' else (r.knee[k], r.foot[k]); [limb([p.lerp(q, t), p.lerp(q, t + w)], [a + (b - a) * t] * 2, m, 16, 1, round_=False) for t in at]
def boots_(r, m):
    for k in (1, -1): ft = r.foot[k]; f = Body(); f.chain([ft + V((-0.12, 0, 0.0)), ft + V((0.14, 0, 0.0)), ft + V((0.48, 0.08 * k, -0.01))], [0.15, 0.15, 0.13], '', 3); f.bone(ft + V((-0.10, 0, 0.0)), ft + V((-0.08, 0, 0.30)), 0.14, 0.155); melt(f.pieces(), m, 0.03, 3, 'boot')
def gloves(r, m):
    for k in (1, -1): f = Body(); f.ball(r.hand[k], (0.19, 0.17, 0.13)); f.bone(r.hand[k], r.hand[k].lerp(r.elbow[k], 0.22), 0.13, 0.155); melt(f.pieces(), m, 0.026, 3, 'glove')
def cap_(r, m, grow=0.045, keep=None, disp=0.0, thick=0.015):
    H = r.H; b = Body(); e = (0, r.nod, r.look); b.ball(H(-0.06, 0, 0.06), (0.41 + grow, 0.35 + grow, 0.34 + grow), rot=e); return melt(b.pieces(), m, 0.03, 3, 'cap', keep, thick, disp)
def local(r): # a point into the head's own space
    def f(p): q = rz(p - r.head, -r.look); return V((q.x * math.cos(r.nod) - q.z * math.sin(r.nod), q.y, q.x * math.sin(r.nod) + q.z * math.cos(r.nod)))
    return f
def robe(r, m, L=1.75, R=0.85, wave=0.0, trim=None, front=None):
    """A long robe from the chest to the ground, in folds."""
    bm = bmesh.new(); G = []; n = 72
    for i in range(15):
        t = i / 14; z = 1.95 - t * L * 1.08; q = 0.52 + (R + 0.10 - 0.52) * t ** 0.75; ring = []
        for j in range(n): a = j / n * math.tau; f = 1 + 0.10 * t * math.sin(a * 11 + 1.5 * math.sin(a * 2)) + 0.05 * t * math.sin(a * 5 + 2); c = r.hip.lerp(r.C(0, 0, 0), max(0, 1 - t * 2.2)); ring.append(bm.verts.new((c.x + math.cos(a) * q * f - 0.10 * t, c.y + math.sin(a) * q * f * 1.04, max(0.03, z))))
        G.append(ring)
    if FP: # first person: the cloth lies over the knees and hangs from them; from above they hide under the sleeves
        S = [r.hipj[k].lerp(r.knee[k], t) for k in (1, -1) for t in np.linspace(0.2, 1, 9)] + [r.knee[k].lerp(r.foot[k] + V((-0.10, 0, 0.12)), t) for k in (1, -1) for t in np.linspace(0.1, 0.85, 7)]
        for i, ring in enumerate(G):
            t = i / 14; c = r.hip.lerp(r.C(0, 0, 0), max(0, 1 - t * 2.2)); add = np.zeros(n)
            for j, v in enumerate(ring):
                u = V((v.co.x - c.x, v.co.y - c.y, 0)); d = u.length; u /= d; need = d
                for P_ in S:
                    dz = max(0.0, v.co.z - P_.z); e = V((P_.x - c.x, P_.y - c.y, 0)); al = e.dot(u); w = 0.36 ** 2 - (e - u * al).length_squared - dz * dz
                    if w > 0 and al > 0: need = max(need, al + math.sqrt(w))
                add[j] = need - d
            add = np.maximum(add, np.convolve(np.r_[add[-6:], add, add[:6]], np.hanning(13) / np.hanning(13).sum(), 'same')[6:-6] * 1.15)
            for j, v in enumerate(ring): u = V((v.co.x - c.x, v.co.y - c.y, 0)).normalized(); v.co += u * float(add[j])
    for A, B in zip(G, G[1:]):
        for j in range(n): bm.faces.new((A[j], A[(j + 1) % n], B[(j + 1) % n], B[j]))
    o = _add(bm, 'robe', m, smooth=True); o['smooth'] = False; s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = 0.03
    if trim: P = [v.co.copy() for v in o.data.vertices][-n:]; limb([p + V((0, 0, 0.03)) for p in P[::2]] + [P[0] + V((0, 0, 0.03))], [0.045] * (n // 2 + 1), trim, 6, 1)
    return o
def cape(r, m, L=1.5, w=0.62, out=0.9, thick=0.03, ph=0.0, drop=0.5):
    """A cape blown back from the shoulders."""
    rows, cols = 16, 37; bm = bmesh.new(); G = []
    for i in range(rows):
        t = i / (rows - 1); q = []
        for j in range(cols): u = j / (cols - 1) * 2 - 1; y = u * w * (0.95 + 0.75 * t ** 0.8) + 0.05 * t * math.sin(t * 5 + ph); LL = L * (1 - 0.20 * u * u + 0.05 * math.sin(u * 8.5 + ph) + 0.03 * math.sin(u * 15)); x = -0.30 - 0.18 * (1 - u * u) - t * LL * out; z = 0.52 - 0.30 * u * u * (1 - t) - 0.10 * t - t * t * L * drop + 0.075 * t ** 0.5 * math.sin(u * 8.5 + 2.2 * t * 3 + ph) + 0.03 * math.sin(u * 19 + t * 5); p = r.C(x, y, z); p.z = max(0.08, p.z); q.append(bm.verts.new(p))
        G.append(q)
    for a, b in zip(G, G[1:]):
        for j in range(cols - 1): bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
    o = _add(bm, 'cape', m, smooth=True); o['smooth'] = False; s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = thick; limb([r.C(-0.20 + 0.40 * abs(q), q * 0.62, 0.50 - 0.16 * q * q) for q in np.linspace(-1, 1, 9)], [0.085] * 9, m, 8, 3); return o
def pads(r, m, trim=None, n=3, size=1.0, lames=True):
    for k in (1, -1):
        s0 = r.sh[k]
        for i in range(n): c = s0 + rz((-0.02, k * (0.02 + i * 0.10), 0.15 - i * 0.12), r.tw); g = size * (1 + 0.07 * i); blob(c, (0.35 * g, 0.28 * g, 0.19), m, (k * -(0.25 + i * 0.28), 0, r.tw), n=28); trim and limb([c + rz((0.355 * g * math.cos(q), k * 0.285 * g * math.sin(q), -0.03 - 0.10 * math.sin(q)), r.tw) for q in np.linspace(-0.2, 3.34, 11)], [0.020] * 11, trim, 6, 3)
def star4(c, d, R, m, n=4, thick=0.03):
    """A throwing star lying in the plane d x up."""
    d = V(d).normalized(); s = d.cross(V((0, 0, 1))).normalized(); bm = bmesh.new(); top, bot = bm.verts.new(c + V((0, 0, thick))), bm.verts.new(c - V((0, 0, thick))); P = [bm.verts.new(c + (d * math.cos(a) + s * math.sin(a)) * (R if i % 2 == 0 else R * 0.34)) for i, a in enumerate(np.linspace(0, math.tau, 2 * n + 1)[:-1])]
    for i in range(2 * n): bm.faces.new((P[i], P[(i + 1) % (2 * n)], top)); bm.faces.new((P[(i + 1) % (2 * n)], P[i], bot))
    return _add(bm, 'star', m)
def scarf(r, m, R=0.12, ends=((0.16, 1.0), (0.04, 0.72)), wide=1.0):
    b2 = Body(); b2.chain([r.neck + rz((0.30 * math.cos(q), 0.34 * math.sin(q), -0.05 - 0.05 * math.cos(q)), r.tw * 0.5) for q in np.linspace(0, math.tau, 9)], [R] * 9, 'scarf', 3); o = melt(b2.pieces(), m, 0.03, 3, 'scarf', disp=0.10); c = lambda x, y, z: r.neck + rz((x, y, z), r.tw)
    for s, L in ends: P = [c(-0.30 - 0.95 * L * t, s * (1 + 2.6 * t) + 0.05 * math.sin(t * 9), -0.02 - 0.30 * t * t) for t in np.linspace(0, 1, 10)]; leaf(P, [V((0.02, (0.07 + 0.10 * min(1, t * 3)) * wide, 0.03 * math.sin(t * 8 + s * 9))) for t in np.linspace(0, 1, 10)], m, 0.02)
    return o
def ninja(look, pose):
    r = Rig(**{**POSE[pose], 'nod': NOD}); BK = cloth('garb', ('#2b2c30', '#2a3556', '#3a1e1c')[look], None, 0.9, 4.5); GI = leather('strap', '#1d1714', fold=0.2); PL = (lambda: None, lambda: paint('lacquer', '#27365e', '#121a30', '#8fa4d0', rough=0.35, grime=0.35, wear=0.7), lambda: paint('lacquer', '#8e2418', '#3c0c08', '#e8a070', rough=0.32, grime=0.35, wear=0.8))[look](); GD = gold('brass'); SC = cloth('scarf', ('#1f2024', '#2a3558', '#922a20')[look], None, 0.9, 5.0); ST = steel('star', '#8d949c', 0.3) if look < 2 else gold('stargold', '#d8a030')
    def dress(b, body):
        out = [suit(b, BK, r=r, z0=0.55, elbows=0.0, neck=0.30), *sleeves(r, BK if not look else GI), *shins(r, BK)]; L = local(r)
        out.append(cap_(r, BK, 0.05, lambda p: not (L(p).x > 0.10 and abs(L(p).y) < 0.24 and -0.06 < L(p).z < 0.17), 0.03) if look < 2 else limb([r.H(0.43 * math.cos(q) - 0.06, 0.37 * math.sin(q), 0.16) for q in np.linspace(0, math.tau, 17)], [0.055] * 17, SC, 8, 2)); out.append(scarf(r, SC, 0.125, ((0.18, 1.25), (0.02, 0.95)), 1.2))
        limb([r.hip + V((0.46 * math.cos(q), 0.46 * math.sin(q), 0.10)) for q in np.linspace(0, math.tau, 17)], [0.075] * 17, GI if not look else SC, 8, 2)
        for k in ((-1,) if not look else (1, -1)): # swords across the back
            a, c = r.C(-0.60, k * 0.42, -0.66), r.C(-0.50, k * -0.30, 0.52); d = (c - a).normalized(); limb([a, c], [0.045, 0.05], plain('scabbard', '#17181c' if look < 2 else '#4a120c', 0.3, coat=0.6), 12, 1); limb([c + d * 0.03, c + d * 0.40], [0.040, 0.036], GI, 10, 1); blob(c + d * 0.02, (0.085, 0.085, 0.02), GD if look == 2 else ST, d.to_track_quat('Z', 'Y').to_euler(), n=16); [limb([c + d * (0.09 + i * 0.07), c + d * (0.12 + i * 0.07)], [0.046, 0.046], GD if look == 2 else BK, 10, 1, round_=False) for i in range(4)]
        if look:
            pads(r, PL, GD if look == 2 else None, 4, 1.02); out += sleeves(r, PL, 0.18, 0.76, 0.225, 0.17); out += shins(r, PL, 0.18, 0.76, 0.245, 0.18); bands(r, GD if look == 2 else GI)
            for i in range(5): z = 0.30 - i * 0.17; limb([r.C(-0.53 * math.cos(q) * (1 - 0.02 * i) - 0.02, 0.60 * math.sin(q), z) for q in np.linspace(-1.25, 1.25, 11)], [0.085] * 11, PL, 8, 2); look == 2 and limb([r.C(-0.60 * math.cos(q) - 0.02, 0.66 * math.sin(q), z - 0.07) for q in np.linspace(-1.2, 1.2, 11)], [0.018] * 11, GD, 6, 2)
        return out
    monkey(r, {'cap': '#4a3526'} if look == 2 else None, seed=5 + pose, dress=dress, bald=('back', 'arm', 'leg', 'chest', 'fore') if look < 2 else ('back', 'leg', 'chest', 'fore', 'arm'), dens=0.7); HD = flesh('skindark', '#4a362a'); grip(r.hand[-1], V((0.4, 0.9, 0)) if pose < 2 else V((1, 0.3, -0.2)), (0, 0, 1), HD, pose == 2); grip(r.hand[1], (1, -0.2, -0.1), (0, 0, 1), HD, look < 2)
    if pose < 2: star4(r.hand[-1] + V((0.16, 0.20, 0.12)), (1, 0.4, 0.1), 0.36 if look < 2 else 0.44, ST, 4 if look < 2 else 5)
    if look != 1: star4(r.hand[1] + V((0.20, 0.0, 0.10)), (1, -0.4, 0.1), 0.24 if not look else 0.44, ST, 4 if not look else 5)
def boomerang(c, d, L, m, wrap=None, turn=0.0):
    d = V(d).normalized(); s = d.cross(V((0, 0, 1))).normalized(); P = [c + d * (0.34 * L * math.cos(a) - 0.10) + s * (L * 0.62 * math.sin(a)) for a in np.linspace(-1.35, 1.35, 9)]; o = limb(P, [0.055, 0.075, 0.085, 0.09, 0.095, 0.09, 0.085, 0.075, 0.055], m, 10, 3); o.scale = (1, 1, 1); wrap and [limb([V(P[i]).lerp(V(P[i + 1]), 0.3), V(P[i]).lerp(V(P[i + 1]), 0.7)], [0.10, 0.10], wrap, 12, 1, round_=False) for i in (1, 6)]
def glaive(look, pose):
    r = Rig(**{**POSE[pose], 'nod': NOD}); LE = leather('leather', ('#5e432c', '#5b3f28', '#5b3f28')[look]); GI = leather('strap', '#2a1c13', fold=0.2); BL = cloth('blue', '#2f4f7c'); BZ = _bronze(); G = glow('glow', '#ff9a18', '#fff0b0', 2.4)
    def dress(b, body):
        q = Q(r); out = []
        if look == 0:
            v = melt(b.pieces(0.075, ('back', 'arm')), LE, 0.035, 5, 'vest', lambda p: (lambda c: abs(c.y) < 0.60 and c.x < 0.30 and p.z > 1.02 and p.x > -0.80 and (p - r.neck).length > 0.36)(q(p)), 0.03, 0.05); out.append(v); limb([r.C(-0.20, 0.50, 0.26), r.C(-0.52, 0.10, 0.0), r.C(-0.40, -0.46, -0.30)], [0.05] * 3, GI, 8, 4); WD = wood('boom', '#8a5a30'); boomerang(r.C(-0.64, 0.10, 0.06), rz((0.2, 1, 0.3), r.tw), 0.70, WD)
        else:
            out.append(suit(b, leather('quilt', '#6a4a30', 0.17, 0.35) if look == 1 else BZ, ('back', 'arm', 'chest', 'leg') if look == 1 else ('back', 'chest', 'leg'), r=r, disp=0.03 if look == 1 else 0.0)); out += sleeves(r, LE if look == 1 else BZ); out += shins(r, LE if look == 1 else BZ); pads(r, LE if look == 1 else BZ, None if look == 1 else gold('brass'), 3, 1.0)
            if look == 1:
                bands(r, BL); limb([r.C(0.42, 0.40, 0.18), r.C(0.05, 0.30, 0.50), r.C(-0.34, 0.02, 0.44), r.C(-0.58, -0.32, 0.02), r.C(-0.46, -0.52, -0.40)], [0.10] * 5, GI, 10, 5); out.append(scarf(r, BL, 0.11, ((0.10, 0.6),))); hat(r.H(-0.05, 0, 0.27), 0.66, leather('felt', '#5a3d26', fold=0.6), crown=(0.33, 0.27), curl=0.16, band=GI)
                for i in range(5): p = r.C(-0.04 - 0.11 * i, 0.27 - 0.13 * i, 0.60 - 0.055 * i ** 1.3); limb([p, p + V((0, 0, 0.0)) + rz((-0.10, -0.10, 0.10), r.tw)], [0.04, 0.03], gold('brass'), 8, 1)
            else:
                bands(r, gold('brass')); c = r.C(-0.46, 0, 0.36); n = V(rz((-0.62, 0, 0.80), r.tw)).normalized(); blob(c + n * 0.07, (0.15, 0.15, 0.05), G, n.to_track_quat('Z', 'Y').to_euler()); lathe(c, [(-0.05, 0.0), (-0.05, 0.25), (0.04, 0.24), (0.07, 0.18), (0.06, 0.0)], gold('brass'), n=28, rot=n.to_track_quat('Z', 'Y').to_euler()); limb([r.neck + rz((0.33 * math.cos(a), 0.37 * math.sin(a), -0.02), r.tw * 0.5) for a in np.linspace(0, math.tau, 13)], [0.075] * 13, BZ, 10, 3)
        return out
    monkey(r, seed=8 + pose, dress=dress, bald=((), ('back', 'leg', 'chest', 'arm'), ('back', 'leg', 'chest'))[look], dens=(1.0, 0.7, 0.65)[look]); HD = flesh('skindark', '#4a362a'); grip(r.hand[-1], V((0.4, 0.9, 0)) if pose < 2 else V((1, 0.3, -0.2)), (0, 0, 1), HD, pose == 2); grip(r.hand[1], (1, -0.2, -0.1), (0, 0, 1), HD, look < 2)
    M = (wood('boom', '#8a5a30'), steel('blade', '#9aa2a8', 0.28), G)[look]
    if pose < 2: boomerang(r.hand[-1] + V((0.16, 0.12, 0.14)), (1, 0.45, 0.08), (0.86, 1.10, 1.0)[look], M, GI if look < 2 else gold('brass'))
    if look == 2: boomerang(r.hand[1] + V((0.18, 0.0, 0.12)), (1, -0.5, 0.05), 0.85, M, gold('brass'))
@cached
def _br(name): return real._steel(name, '#a8703a', 0.34, 0.3)
def _bronze(): return _br('bronze')
CAST = [dict(tw=-0.12, lean=0.0, rh=(1.05, -0.82, 1.55), lh=(0.98, 0.74, 1.50)), dict(tw=-0.55, lean=-0.06, rh=(0.35, -1.10, 2.10), lh=(1.20, 0.50, 1.95)), dict(tw=0.35, lean=0.20, rh=(1.62, -0.42, 1.95), lh=(1.35, 0.72, 1.75))]
def wizard(look, pose):
    r = Rig(**{**CAST[pose], 'nod': NOD}); C0 = cloth('robe', ('#45566e', '#46365e', '#c6bba8')[look], None, 0.9, 3.5); C1 = cloth('robe2', ('#3a4a62', '#4e3c6c', '#4e4068')[look], None, 0.9, 3.5); GI = leather('strap', '#3a2616', fold=0.2); GD = gold('brass'); SV = steel('silver', '#a8aeb8', 0.3); CR = glow('glow', '#8a3cff', '#e6c8ff', 2.6); WD = wood('staff', '#4c3424')
    def dress(b, body):
        out = [robe(r, C0, 1.75, 0.86, trim=None if not look else (SV if look == 1 else GD)), suit(b, C1, ('back', 'arm', 'chest'), 0.09, 1.25, 0.0, 0.30, 0.06, r)]
        for k in (1, -1): e, w = r.elbow[k], r.hand[k]; out.append(limb([e.lerp(w, -0.05), e.lerp(w, 0.45), e.lerp(w, 0.86)], [0.21, 0.25, 0.33], C1, 20, 3, round_=False)); look and limb([e.lerp(w, 0.83), e.lerp(w, 0.88)], [0.345, 0.345], SV if look == 1 else GD, 20, 1, round_=False)
        limb([r.hip + V((0.52 * math.cos(q), 0.53 * math.sin(q), 0.22)) for q in np.linspace(0, math.tau, 17)], [0.05] * 17, GI if look < 2 else GD, 8, 2)
        if look == 0: # the pointed hat, bent at its tip
            HT = cloth('hat', '#3a4c68', None, 0.8, 5.0); hat(r.H(-0.06, 0, 0.24), 0.78, HT, crown=(0.36, 0.16), curl=0.05, band=GI); limb([r.H(-0.06, 0, 0.30), r.H(-0.14, 0.02, 0.62), r.H(-0.34, 0.05, 0.92), r.H(-0.62, 0.10, 1.08)], [0.35, 0.24, 0.12, 0.02], HT, 20, 5)
        else:
            col = Body(); col.chain([r.neck + rz((0.36 * math.cos(q) - 0.05, 0.42 * math.sin(q), 0.02 + 0.08 * (math.cos(q) < 0)), r.tw * 0.5) for q in np.linspace(0.6, math.tau - 0.6, 11)], [0.10] * 11, '', 2); out.append(melt(col.pieces(), C1, 0.03, 3, 'collar')); limb([r.neck + rz((0.38 * math.cos(q) - 0.05, 0.44 * math.sin(q), 0.12 + 0.08 * (math.cos(q) < 0)), r.tw * 0.5) for q in np.linspace(0.6, math.tau - 0.6, 11)], [0.026] * 11, SV if look == 1 else GD, 8, 3)
            for i in range(9): # runes sewn down the back
                a = (i % 3 - 1) * 0.24; z = 0.34 - (i // 3) * 0.34; p = r.C(-0.56 + 0.10 * abs(i % 3 - 1), a, z); limb([p + V((0, -0.05, 0.05)), p + V((0, 0.05, 0)), p + V((0, -0.05, -0.06))], [0.014] * 3, SV if look == 1 else GD, 5, 1)
            if look == 2:
                out.append(cape(r, C1, 1.25, 0.55, 0.42, ph=1.0, drop=0.95)); T = [r.H(0.36 * math.cos(q) - 0.06, 0.32 * math.sin(q), 0.24) for q in np.linspace(0, math.tau, 17)]; limb(T, [0.05] * 17, GD, 8, 2)
                for i in range(0, 16, 2): p = V(T[i]); d = (p - r.H(-0.06, 0, 0.0)).normalized(); limb([p, p + d * 0.12 + V((0, 0, 0.14)), p + d * 0.12 + V((0, 0, 0.32 if i % 4 == 0 else 0.22))], [0.045, 0.04, 0.0], GD, 7, 2, round_=False)
                blob(r.H(0.30, 0, 0.30), 0.055, CR)
        return out
    monkey(r, {'cap': '#4a3526'} if look else None, seed=11 + pose, dress=dress, bald=('back', 'arm', 'leg', 'chest', 'fore'), dens=0.65); HD = flesh('skindark', '#4a362a'); R_ = r.hand[-1]; L_ = r.hand[1]; grip(R_, (0.6, 0.6, 0), (0, 0, 1), HD); grip(L_, (1, -0.2, 0.2), (0, 0, 1), HD, True)
    d = (V((0.30, -0.05, 1.0)), V((0.05, -0.25, 1.0)), V((1.0, 0.18, 0.42)))[pose].normalized(); a, t = R_ - d * (1.2 if pose < 2 else 1.0), R_ + d * (1.05 if pose < 2 else 1.0); a.z = max(a.z, 0.05); s = d.cross(V((0.3, 1, 0))).normalized(); limb([a, a.lerp(t, 0.35) + s * 0.03, a.lerp(t, 0.7) - s * 0.03, t], [0.045, 0.05, 0.05, 0.055], WD if look < 2 else SV, 10, 5)
    for i in range(3 if look < 2 else 4): q = i * math.tau / (3 if look < 2 else 4); o = s * math.cos(q) + d.cross(s) * math.sin(q); limb([t - d * 0.05, t + o * 0.13 + d * 0.10, t + o * 0.11 + d * 0.28, t + o * 0.02 + d * 0.36], [0.035, 0.034, 0.028, 0.0], WD if not look else (SV if look == 1 else GD), 7, 3, round_=False)
    k = (1.0, 1.25, 1.4)[look] * (1.0 if pose < 2 else 1.15); lathe(t + d * 0.18, [(-0.16 * k, 0.0), (-0.04 * k, 0.095 * k), (0.06 * k, 0.085 * k), (0.24 * k, 0.0)], CR, n=6, rot=d.to_track_quat('Z', 'Y').to_euler())
    if look == 1: # the open book
        c = L_ + V((0.20, 0.06, 0.10)); PG = plain('page', '#d9cdb0', 0.9)
        for k_ in (1, -1): box(c + V((0, k_ * 0.19, 0.02)), (0.46, 0.36, 0.03), leather('cover', '#3a1c4c'), 0.01, (k_ * 0.22, 0, 0)); box(c + V((0, k_ * 0.18, 0.055)), (0.42, 0.32, 0.05), PG, 0.01, (k_ * 0.22, 0, 0)); [limb([c + V((-0.15 + i * 0.07, k_ * 0.06, 0.085 + 0.014)), c + V((-0.15 + i * 0.07, k_ * 0.30, 0.085 + 0.066))], [0.007, 0.007], CR if i == 2 else plain('ink', '#4a3a30', 0.9), 4, 1) for i in range(5)]
FLY = [dict(tw=-0.10, lean=0.16, rh=(0.85, -0.95, 1.65), lh=(0.90, 0.95, 1.60)), dict(tw=-0.35, lean=0.10, rh=(0.35, -1.05, 1.95), lh=(1.45, 0.55, 1.95)), dict(tw=0.10, lean=0.26, rh=(1.85, -0.40, 2.05), lh=(1.75, 0.55, 2.0))]
def super_(look, pose):
    """Flies: legs trail behind, the cape streams back."""
    r = Rig(**{**FLY[pose], 'rf': (-1.72, -0.30, 1.30) if FP else (-1.55, -0.36, 1.35), 'lf': (-1.58, 0.34, 0.86) if FP else (-1.20, 0.42, 0.85), 'nod': NOD, 'tail': [(-0.78, 0, 1.12), (-1.15, -0.10, 0.92), (-1.65, -0.35, 0.85), (-2.05, -0.72, 0.92), (-2.0, -1.10, 1.0), (-1.70, -1.18, 1.05)]}); G = glow('glow', *(('#ff4a20', '#ffd0a0'), ('#30b4ff', '#d8f4ff'), ('#ffb020', '#fff2c0'))[look], 2.2); GD = gold('brass', '#c99a3c'); RD = cloth('red', '#8e2826', None, 0.6, 5.0)
    M = (cloth('blue', '#2e4064', None, 0.35, 6.0), paint('tech', '#1c2c4c', '#0c1424', '#90a8d0', rough=0.3, grime=0.25, wear=0.5), steel('plate', '#a8a69c', 0.34))[look]; CP = cloth('capecloth', ('#8e2826', '#26406e', '#b08838')[look], None, 0.9, 3.0)
    def dress(b, body):
        out = [suit(b, M, ('back', 'arm', 'chest', 'leg'), 0.06, 0.2, 0.0, 0.32, 0.015 if look == 0 else 0.0, r), *sleeves(r, RD if not look else M, 0.0, 0.88), *shins(r, RD if not look else M, 0.0, 0.9), cape(r, CP, 1.85, 0.50, 0.92, ph=pose * 2.0, drop=0.42)]
        if look == 0: pads(r, RD, None, 1, 0.88); limb([r.hip + V((0.47 * math.cos(q), 0.47 * math.sin(q), 0.08)) for q in np.linspace(0, math.tau, 17)], [0.06] * 17, GD, 8, 2)
        else:
            pads(r, M, GD if look == 2 else None, 3, 0.98); bands(r, G if look == 1 else GD, (0.15, 0.78), w=0.05); bands(r, G if look == 1 else GD, (0.15, 0.78), 'leg', 0.05, 0.25, 0.185); L = local(r)
            for k in (1, -1): limb([r.C(-0.05, k * 0.58, 0.40), r.C(-0.45, k * 0.30, 0.36), r.C(-0.62, k * 0.16, -0.05)], [0.022] * 3, G if look == 1 else GD, 6, 4); limb([r.sh[k].lerp(r.elbow[k], 0.35) + V((0, 0, 0.23)), r.sh[k].lerp(r.elbow[k], 0.9) + V((0, 0, 0.19))], [0.024, 0.02], G if look == 1 else GD, 6, 1)
            out.append(cap_(r, M, 0.05, lambda p: not (L(p).x > 0.12 and abs(L(p).y) < 0.25 and L(p).z < 0.16))); limb([r.H(0.40, 0, 0.24), r.H(0.0, 0, 0.47), r.H(-0.40, 0, 0.30)], [0.03, 0.045, 0.03], G if look == 1 else GD, 8, 4)
        return out
    monkey(r, seed=14 + pose, dress=dress, bald=('back', 'arm', 'leg', 'chest', 'fore'), dens=0.65, fat=0.80 if FP else 1.0); HD = flesh('skindark', '#4a362a')
    for k in (1, -1):
        blob(r.H(0.385, k * 0.10, 0.05), 0.046, G)
        if look == 2: d = (r.hand[k] - r.elbow[k]).normalized(); w = r.hand[k]; limb([w - d * 0.36, w + d * 0.10, w + d * 0.22], [0.235, 0.265, 0.235], M, 20, 1, round_=False); [limb([w + d * t, w + d * (t + 0.05)], [0.28, 0.28], GD, 20, 1, round_=False) for t in (-0.30, 0.12)]; blob(w + d * 0.23, 0.15, G, n=16)
        elif look == 1: f = Body(); f.ball(r.hand[k] + V((0.06, 0, 0)), (0.19, 0.17, 0.14)); melt(f.pieces(), M, 0.026, 3, 'fist'); blob(r.hand[k] + V((0.24, 0, 0.02)), (0.05, 0.08, 0.06), G)
        else: grip(r.hand[k], (1, 0, 0), (0, 0, 1), HD)
GUN = dict(tw=-0.62, lean=0.12, rh=(1.02, -0.40, 1.90), lh=(1.72, -0.12, 1.92), look=-0.06, nod=-0.10)
def long_rifle(g, look):
    GM = plain('gunmetal', '#2b2d30', 0.40, 0.6); GD = steel('barrel', '#5a5d60', 0.36); WD = wood('stock', '#6a4326'); BD = WD if not look else plain('polymer', '#4a4634' if look == 1 else '#26272a', 0.6)
    limb([g(-0.72, 0, -0.10), g(-0.35, 0, -0.03), g(0.10, 0, 0.0), g(0.75, 0, 0.0)], [0.11, 0.075, 0.075, 0.06], BD, 10, 3); box(g(0.05, 0, 0.05), (0.55, 0.10, 0.13), GM, 0.02); limb([g(0.3, 0, 0.06), g(2.0, 0, 0.06)], [0.042, 0.034], GD, 12, 1, round_=False); limb([g(1.92, 0, 0.06), g(2.14, 0, 0.06)], [0.062, 0.062], GM, 12, 1, round_=False); limb([g(-0.22, 0, 0.21), g(0.42, 0, 0.21)], [0.055, 0.055], GM, 14, 1, round_=False); [limb([g(x, 0, 0.21), g(x + 0.10, 0, 0.21)], [0.078, 0.078], GM, 14, 1, round_=False) for x in (-0.28, 0.38)]; blob(g(0.485, 0, 0.21), (0.01, 0.06, 0.06), plain('lens', '#7a2f12', 0.05, 0.4, 1.0), n=12); limb([g(0.02, -0.07, 0.07), g(0.02, -0.18, 0.07)], [0.016, 0.022], GM, 6, 1)
    if look: box(g(0.12, 0, -0.14), (0.16, 0.07, 0.20), GM, 0.02); [limb([g(1.05, 0, 0.0), g(1.18, k * 0.22, -0.46)], [0.022, 0.018], GM, 6, 1) for k in (1, -1)]
    if look == 2: H = glow('glow', '#ff3a18', '#ffd8b0', 2.0); [limb([g(x, 0, 0.06), g(x + 0.10, 0, 0.06)], [0.058, 0.058], H, 12, 1, round_=False) for x in (0.95, 1.25, 1.55)]; blob(g(2.16, 0, 0.06), (0.03, 0.045, 0.045), H)
def sniper(look, pose):
    r = Rig(**GUN, rf=(-0.75, -0.62, 0.1), lf=(0.62, 0.55, 0.1)); GH = cloth('ghillie', '#4c5330', (('#33391f', 2.4), ('#6d6a42', 3.2)), 1.0, 6.0); CM = cloth('camo', '#6d6448', (('#4a4a2e', 2.2), ('#8b8059', 3.1), ('#34301f', 2.7)), 0.9, 5.0); AR = paint('armour', '#3a3d40', '#1c1d1f', '#b0b4b8', rough=0.5, grime=0.45, wear=0.7); GL = leather('glove', '#26221d'); GI = leather('strap', '#2a1c13', fold=0.2); R = np.random.default_rng(3)
    def dress(b, body):
        out = [suit(b, (GH, CM, cloth('dark', '#33363a', None, 0.8))[look], r=r, z0=0.45, elbows=0.0, neck=0.32), *sleeves(r, (GH, CM, AR)[look]), *shins(r, (GH, CM, AR)[look])]; L = local(r)
        if look == 0: # the ghillie: strips of cloth and leaves from the head down the back
            out.append(cap_(r, GH, 0.06, lambda p: not (L(p).x > 0.16 and abs(L(p).y) < 0.24 and L(p).z < 0.14))); P, D, Ln, H, Lf = [], [], [], [], []; cols = [lin(c)[:3] for c in ('#5a6a30', '#7a8040', '#4a4a28', '#8a7a4a', '#3c4a22')]; dg = bpy.context.evaluated_depsgraph_get()
            for o in (out[0], out[-1], *out[1:3]):
                v = [(o.matrix_world @ q.co, q.normal) for q in o.data.vertices]
                for i in R.integers(0, len(v), 4200 if o is out[0] else 1500 if o is out[-1] else 500): p, n = v[i]; n = V(n); P.append(p); D.append(n * 0.55 + V((-0.35, 0, -0.55)) + V(R.normal(0, 0.28, 3))); Ln.append(R.uniform(0.10, 0.30)); H.append(cols[R.integers(5)])
                for i in R.integers(0, len(v), 120 if o is out[0] else 50): p, n = v[i]; Lf.append((p, V(n) * 0.5 + V((-0.4, 0, -0.35)) + V(R.normal(0, 0.35, 3)), n, R.uniform(0.18, 0.32), 0.12, 0.6, ('#5f7a2c', '#7d8a3c', '#8a7a40', '#46602a')[R.integers(4)], 0.2))
            strands(P, D, Ln, np.array(H), 0.014, bend=0.5); leaves(Lf)
        elif look == 1:
            b2 = Body(); b2.chain([r.neck + rz((0.33 * math.cos(q) - 0.04, 0.37 * math.sin(q), -0.02), r.tw * 0.5) for q in np.linspace(0, math.tau, 9)], [0.15] * 9, '', 3); out.append(melt(b2.pieces(), CM, 0.03, 3, 'hood', disp=0.08)); box(r.C(-0.58, 0, 0.02), (0.30, 0.62, 0.70), cloth('packc', '#5c5638', None, 0.7), 0.10, (0, 0.1, r.tw)); [limb([r.C(-0.42, k * 0.24, 0.42), r.C(-0.76, k * 0.20, 0.30), r.C(-0.76, k * 0.20, -0.30)], [0.03] * 3, GI, 8, 3) for k in (1, -1)]
        else:
            pads(r, AR, None, 3, 0.95); c = Body(); c.ball(r.C(-0.05, 0, 0.0), (0.56, 0.66, 0.52), rot=(0, 0, r.tw)); out.append(melt(c.pieces(), AR, 0.03, 3, 'plate', lambda p: p.z > 1.15 and (p - r.neck).length > 0.36, 0.02)); bands(r, plain('trim', '#c86a1c', 0.5), (0.3,), w=0.04); box(r.C(-0.62, 0, 0.05), (0.20, 0.50, 0.56), AR, 0.07, (0, 0.1, r.tw))
        limb([r.hip + V((0.50 * math.cos(q), 0.50 * math.sin(q), 0.06)) for q in np.linspace(0, math.tau, 17)], [0.06] * 17, GI, 8, 2); return out
    monkey(r, seed=20, dress=dress, bald=('back', 'arm', 'leg', 'chest', 'fore') + (('cap',) if look == 0 else ()), dens=0.6 if look else 0.45); g = lambda x, y, z: V((1.10 + x, -0.36 + y, 2.02 + z)); long_rifle(g, look); HD = GL if look else flesh('skindark', '#4a362a')
    grip(r.hand[-1], (0.9, 0.2, -0.1), (0, 0, 1), HD); grip(r.hand[1], (0.7, -0.5, 0.2), (0, 0, 1), HD)
    if look == 0: # sandbags to rest the rifle on
        sandbags([(1.75 + 0.05 * (i % 2), -0.95 + i * 0.52, 0.17, 0.1 * (-1) ** i) for i in range(4)] + [(1.72, -0.72 + i * 0.54, 0.47, 0.08) for i in range(3)] + [(2.2, -0.7 + i * 0.52, 0.16, -0.1) for i in range(3)])
def sandbags(L, col='#9a8258', s=1.0):
    """[(x, y, z, turn)]: filled bags, sagging, laid like bricks (long side across x)."""
    m = cloth('burlap', col, (('#7a6440', 1.4),), 0.6, 7.0)
    for i, (x, y, z, a) in enumerate(L):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2.0); bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=5, use_grid_fill=True); from mathutils import noise as mn
        for v in bm.verts: p = v.co; e = 3.2; k = (abs(p.x) ** e + abs(p.y) ** e + abs(p.z) ** e) ** (1 / e); q = p / k; q.x *= 0.17 * s * (1 - 0.18 * abs(q.y) ** 4); q.y *= 0.29 * s; q.z *= 0.155 * s * (1 - 0.35 * abs(q.y) ** 5); q *= 1 + 0.10 * mn.noise(q * 7 + V((i, 0, 0))); v.co = q
        _add(bm, 'bag', m, smooth=True, loc=(x, y, z), rot=(0, 0, a))
def glue(look, pose):
    THROW = [dict(tw=-0.10, lean=0.05, rh=(1.10, -0.55, 1.80), lh=(1.35, 0.30, 1.95)), dict(tw=-0.55, lean=0.0, rh=(0.15, -0.95, 2.05), lh=(1.45, 0.15, 2.05)), dict(tw=0.10, lean=0.12, rh=(1.05, -0.60, 1.85), lh=(1.48, 0.30, 2.0))]
    r = Rig(**(THROW[pose] if look == 0 else dict(tw=-0.42, lean=0.10, rh=(0.95, -0.48, 1.55), lh=(1.55, 0.02, 1.62))), nod=NOD if look < 2 else 0.0); GI = leather('strap', '#4a3020', fold=0.3); GR = glow('glow', '#5ad81c', '#e4ffb0', 1.7); YL = plain('amberglue', '#d89018', 0.12, 0.0, 1.0); GM = steel('gunsteel', '#6d7276', 0.36); DK = plain('gunmetal', '#2b2d30', 0.42, 0.55); HD = flesh('skindark', '#4a362a')
    def dress(b, body):
        out = []; belt = lambda m: limb([r.hip + V((0.49 * math.cos(q), 0.49 * math.sin(q), 0.06)) for q in np.linspace(0, math.tau, 17)], [0.06] * 17, m, 8, 2)
        if look == 0:
            belt(GI); [box(r.hip + V((0.10 * k, 0.50 * k, -0.04)), (0.26, 0.16, 0.24), GI, 0.05) for k in (1, -1)]; limb([r.C(0.30, 0.48, 0.20), r.C(-0.30, 0.18, 0.40), r.C(-0.54, -0.28, -0.05), r.C(-0.40, -0.50, -0.45)], [0.05] * 4, GI, 8, 4)
            c = r.C(-0.72, 0.10, -0.15); WD = wood('stave', '#86603a'); limb([c + V((0, 0, -0.42)), c + V((0, 0, 0.24))], [0.26, 0.31], WD, 18, 1, round_=False); [limb([c + V((0, 0, z)), c + V((0, 0, z + 0.06))], [0.285 + (z + 0.42) * 0.07] * 2, DK, 18, 1, round_=False) for z in (-0.32, 0.08)]; blob(c + V((0, 0, 0.22)), (0.29, 0.29, 0.07), YL, n=24); [limb([c + V((0.29 * math.cos(q), 0.29 * math.sin(q), 0.22)), c + V((0.32 * math.cos(q), 0.32 * math.sin(q), 0.05)), c + V((0.31 * math.cos(q), 0.31 * math.sin(q), -0.05 - 0.1 * (q % 1)))], [0.05, 0.045, 0.03], YL, 8, 3) for q in (0.6, 2.2, 3.4, 4.9)]
        elif look == 1:
            AP = leather('apron', '#33302c', fold=0.5); q = Q(r); out.append(melt(b.pieces(0.085, ('back', 'chest', 'leg')), AP, 0.035, 5, 'apron', lambda p: q(p).x > 0.02 and p.z > 0.55 and (p - r.neck).length > 0.38, 0.03, 0.04)); belt(AP); [limb([r.C(0.30, k * 0.34, 0.30), r.C(-0.05, k * 0.42, 0.50), r.C(-0.45, k * 0.10, 0.20), r.C(-0.55, -k * 0.20, -0.20)], [0.045] * 4, AP, 8, 4) for k in (1, -1)]; limb([r.H(0.36 * math.cos(a) + 0.02, 0.36 * math.sin(a), 0.10) for a in np.linspace(0, math.tau, 17)], [0.035] * 17, GI, 8, 2); [blob(r.H(0.40, k * 0.12, 0.10), (0.06, 0.10, 0.09), plain('goggle', '#2a3a2c', 0.06, 0.2, 1.0), n=16) for k in (1, -1)]
        else:
            HZ = plain('hazmat', '#c08e1c', 0.42, 0.0, 0.25); HZ2 = cloth('hazcloth', '#b8881e', None, 0.55, 5.0); out.append(suit(b, HZ2, r=r, z0=0.3, elbows=0.0, neck=0.0, disp=0.08, grow=0.11)); out += sleeves(r, HZ2, -0.05, 0.86, 0.235, 0.185); out += shins(r, HZ2, -0.05, 0.86, 0.27, 0.20); h = Body(); h.ball(r.H(-0.03, 0, 0.03), (0.56, 0.52, 0.50)); L = local(r); out.append(melt(h.pieces(), HZ, 0.035, 3, 'hood', lambda p: not (L(p).x > 0.22 and abs(L(p).y) < 0.36 and -0.22 < L(p).z < 0.30), 0.02)); V_ = NT('visorg'); v = Body(); v.ball(r.H(0.0, 0, 0.03), (0.545, 0.50, 0.48)); melt(v.pieces(), parts._MATS.setdefault('visorg', V_.done(lin('#8aa0a8'), 0.05, 0, alpha=0.35, coat=1.0)), 0.035, 3, 'visor', lambda p: L(p).x > 0.20 and abs(L(p).y) < 0.38 and -0.24 < L(p).z < 0.32); belt(DK)
            for k in (1, -1): a, c = r.C(-0.70, k * 0.24, -0.62), r.C(-0.62, k * 0.24, 0.42); limb([a, c], [0.21, 0.21], DK if k > 0 else GM, 20, 1); [limb([a.lerp(c, t), a.lerp(c, t + 0.05)], [0.225, 0.225], GM if k > 0 else DK, 20, 1, round_=False) for t in (0.15, 0.80)]; limb([c + V((0, 0, 0.18)), c + V((0, 0, 0.30))], [0.05, 0.05], GM, 10, 1); limb([c + V((0, 0, 0.26)), r.C(-0.30, k * 0.70, 0.30), r.C(0.40, k * 0.60, -0.10), r.hand[-1] + V((-0.2, 0.1, 0))], [0.04] * 4, plain('hose', '#17181a', 0.5), 8, 6)
        return out
    monkey(r, seed=24 + pose, dress=dress, bald=((), (), ('back', 'arm', 'leg', 'chest', 'fore'))[look], dens=(1.0, 0.95, 0.5)[look]); look == 2 and (gloves(r, DK), boots_(r, DK))
    if look == 0: # the slingshot, its rubber drawn back with a lump of glue
        grip(r.hand[1], (0.6, -0.6, 0), (0, 0, 1), HD); grip(r.hand[-1], (0.9, 0.3, 0), (0, 0, 1), HD); c = r.hand[1] + V((0.05, -0.06, 0.10)); WD = wood('fork', '#7a5230'); limb([c - V((0, 0, 0.30)), c + V((0.02, 0, 0.10))], [0.05, 0.055], WD, 10, 1); T = [c + V((0.10, k * 0.22, 0.42)) for k in (1, -1)]; [limb([c + V((0.02, 0, 0.08)), c + V((0.06, k * 0.17, 0.20)), t], [0.052, 0.048, 0.042], WD, 10, 4) for k, t in zip((1, -1), T)]; po = r.hand[-1] + V((0.10, 0.05, 0.10)) if pose < 2 else c + V((0.35, 0, 0.36)); [limb([t, po], [0.016, 0.020], plain('rubber', '#7a2a1c', 0.6), 6, 1) for t in T]; pose < 2 and blob(po, 0.10, YL, n=16)
    else:
        w = r.hand[-1]; g = lambda x, y, z: w + rz((x, y, z), 0.42 * 0 + 0.0) + V((0.05, 0.02, 0.10)); grip(r.hand[-1], (0.9, 0.2, 0), (0, 0, 1), HD) if look == 1 else None; look == 1 and grip(r.hand[1], (0.8, -0.4, 0), (0, 0, 1), HD)
        if look == 1: lathe(g(0.40, 0.18, 0.0), [(-0.38, 0.0), (-0.38, 0.17), (-0.30, 0.21), (0.25, 0.21), (0.36, 0.14), (0.55, 0.075), (0.75, 0.065), (0.75, 0.0)], GM, n=22, rot=(0, math.pi / 2, 0)); [limb([g(0.40 + x, 0.18, 0), g(0.46 + x, 0.18, 0)], [0.225, 0.225], DK, 20, 1, round_=False) for x in (-0.28, 0.14)]; blob(g(0.42, 0.18, 0.19), (0.13, 0.06, 0.06), GR, n=14); blob(g(1.16, 0.18, 0), (0.05, 0.055, 0.055), GR); limb([g(1.18, 0.18, 0), g(1.26, 0.18, -0.10), g(1.28, 0.18, -0.30)], [0.05, 0.035, 0.012], GR, 8, 3)
        else: lathe(g(0.55, 0.22, 0.02), [(-0.75, 0.0), (-0.75, 0.20), (-0.60, 0.27), (0.05, 0.27), (0.12, 0.33), (0.62, 0.33), (0.72, 0.40), (0.92, 0.40), (0.92, 0.30)], GM, n=26, rot=(0, math.pi / 2, 0)); [limb([g(0.55 + x, 0.22, 0.02), g(0.63 + x, 0.22, 0.02)], [q, q], DK, 24, 1, round_=False) for x, q in ((-0.55, 0.285), (-0.10, 0.285), (0.20, 0.345), (0.50, 0.345))]; blob(g(1.44, 0.22, 0.02), (0.17, 0.30, 0.30), GR, n=22); [box(g(0.55 + x, 0.22, 0.30), (0.14, 0.09, 0.05), GR, 0.01) for x in (-0.35, 0.05)]; box(g(0.35, 0.22, 0.36), (0.50, 0.08, 0.06), DK, 0.02); [limb([g(0.10 + x, 0.22, 0.28), g(0.10 + x, 0.22, 0.36)], [0.03, 0.03], DK, 8, 1) for x in (0.05, 0.45)]
def monkey_soldier(look, pose):
    """Runs bent forward, a dart in the fist: 0 field cap, 1 bandana and quiver, 2 dark plate, goggles and grenades. Pose 8 (the 3D body): the dart raised beside the head, held the way you throw one."""
    s = math.sin(pose / 6 * math.tau) if pose < 6 else 0; c = math.cos(pose / 6 * math.tau); f = {}
    for k in (1, -1): q = s * k if pose < 6 else (0.7 if k > 0 else -0.6); f[k] = (-0.15 + q * 0.95, k * 0.42, 0.10 + (0.45 * max(0, c * k) if pose < 6 else 0))
    P = dict(tw=-0.10 + 0.22 * s, lean=0.22, rh=(0.95 - 0.55 * s, -0.80, 1.60), lh=(0.90 + 0.55 * s, 0.80, 1.55)) if pose < 6 else POSE[0] if pose == 6 else POSE[2]; AT, YAW = V((1.10, -1.00, 2.66)), 0.06
    if pose == 8: P = {**POSE[0], 'rh': AT + rz(WRIST, YAW)}
    r = Rig(**P, rf=f[-1], lf=f[1], nod=NOD, tail=[(-0.78, 0, 1.12), (-1.2, 0.04 + 0.1 * s, 1.0), (-1.7, 0.18 + 0.2 * s, 1.05), (-2.1, 0.45 + 0.2 * s, 1.25), (-2.2, 0.80 + 0.1 * s, 1.40), (-1.95, 0.98, 1.45)]); pose == 8 and r.elbow.update({-1: r.joint(r.sh[-1], r.hand[-1], 0.86, 0.84, V((0.15, -0.42, -1.0)))}); VS = cloth('vestc', ('#5f6038', '#5f6038', '#3a3d40')[look], (('#454a2a', 2.4), ('#7c7850', 3.2)) if look < 2 else None, 0.7, 5.0); WB = cloth('web', '#4a452e', None, 0.15); AR = paint('armour', '#3f4246', '#1c1d1f', '#b8bcc0', rough=0.45, grime=0.4, wear=0.7); GI = leather('strap', '#2a1c13', fold=0.2); OL = cloth('capc', '#59603a', (('#454a2a', 2.6),) if look else None, 0.6, 6.0)
    def dress(b, body):
        q = Q(r); out = []; L = local(r); inside = lambda p: (lambda c: abs(c.y) < 0.60 and p.z > 1.0 and p.x > -0.80 and (p - r.neck).length > 0.36)(q(p)); out.append(melt(b.pieces(0.08, ('back', 'arm', 'chest')), VS if look < 2 else AR, 0.035, 5, 'vest', inside, 0.03, 0.04 if look < 2 else 0.0)); [limb([r.C(0.30, k * 0.30, 0.30), r.C(-0.05, k * 0.34, 0.52), r.C(-0.46, k * 0.30, 0.24), r.C(-0.54, k * 0.26, -0.40)], [0.055] * 4, WB, 8, 4) for k in (1, -1)]; [box(r.C(-0.60, -0.26 + i * 0.26, -0.22), (0.14, 0.20, 0.26), WB, 0.04, (0, 0.1, r.tw)) for i in range(3)]; limb([r.hip + V((0.49 * math.cos(a), 0.49 * math.sin(a), 0.06)) for a in np.linspace(0, math.tau, 17)], [0.055] * 17, WB, 8, 2)
        if look == 0: out.append(cap_(r, OL, 0.055, lambda p: L(p).z > 0.12, 0.03)); b2 = Body(); b2.chain([r.H(0.36 * math.cos(a) + 0.10, 0.33 * math.sin(a), 0.16 - 0.05 * math.cos(a)) for a in np.linspace(-1.1, 1.1, 7)], [0.045] * 7, '', 2); b2.chain([r.H(0.46 * math.cos(a) + 0.12, 0.30 * math.sin(a), 0.12) for a in np.linspace(-0.9, 0.9, 7)], [0.035] * 7, '', 2); melt(b2.pieces(), OL, 0.024, 2, 'peak')
        if look == 1:
            out.append(cap_(r, OL, 0.05, lambda p: L(p).z > 0.08 + 0.10 * (L(p).x > 0), 0.05)); blob(r.H(-0.50, 0, 0.10), 0.09, OL); [leaf([r.H(-0.52, k * 0.03, 0.10), r.H(-0.74, k * 0.14, 0.04), r.H(-0.95, k * 0.18, -0.06)], [(0.02, .06, 0), (0.02, .09, 0.02), (0, .06, 0)], OL, 0.02) for k in (1, -1)]; a, d = r.C(-0.66, 0.36, -0.55), r.C(-0.52, -0.22, 0.50); quiver(a, d, GI, band='#5a6a3a', r=0.13); out += sleeves(r, GI)
        if look == 2:
            out.append(cap_(r, AR, 0.05, lambda p: L(p).z > 0.10)); limb([r.H(0.40 * math.cos(a) - 0.02, 0.38 * math.sin(a), 0.13) for a in np.linspace(0, math.tau, 17)], [0.035] * 17, GI, 8, 2); limb([r.H(0.40 * math.cos(a) + 0.02, 0.34 * math.sin(a), 0.12) for a in np.linspace(-0.75, 0.75, 7)], [0.075] * 7, plain('goggle', '#d8801c', 0.06, 0.4, 1.0), 10, 3); pads(r, AR, None, 2, 0.92); out += sleeves(r, AR); out += shins(r, AR); [limb([r.hip + V((0.10 - i * 0.18, k * 0.52, -0.06)), r.hip + V((0.10 - i * 0.18, k * 0.52, 0.12))], [0.075, 0.075], plain('grenade', '#8a2a1c', 0.45), 12, 1) for i in range(2) for k in (1, -1)]
        return out
    monkey(r, seed=30, dress=dress, bald=('back', 'chest'), dens=0.75); HD = flesh('skindark', '#4a362a'); pinch(AT, YAW, HD) if pose == 8 else grip(r.hand[-1], V((0.4, 0.9, 0)) if pose < 7 else V((1, 0.3, -0.2)), (0, 0, 1), HD, pose == 7); grip(r.hand[1], (1, -0.2, -0.2), (0, 0, 1), HD)
    if pose != 7: dart(AT - rz((0.09, 0, 0.004), YAW) if pose == 8 else r.hand[-1] + V((0.10, 0.10, 0.06)), rz((1, 0, 0.05), YAW) if pose == 8 else (1, 0.15, 0.15), 1.25, glow('glow', '#ffb020', '#fff0b0', 2.0) if look == 2 else None, band='#5a6a3a' if look < 2 else '#8c2f22')
def coin(c, m, r=0.10, tilt=(0, 0)): lathe(c, [(0, 0.0), (0, r), (0.035, r), (0.035, r * 0.82), (0.026, r * 0.78), (0.026, 0.0)], m, n=20, rot=(tilt[0], tilt[1], 0))
def money(look, pose):
    """Behind its desk, seen from its left front: 0 a laptop, 1 shirt and tie, two screens, a sack; 2 a suit, three screens, a server, a safe and a heap of gold."""
    r = Rig(tw=0.0, lean=0.05, rh=(0.92, -0.42, 1.72), lh=(0.92, 0.42, 1.72), rf=(0.3, -0.5, 0.1), lf=(0.3, 0.5, 0.1), nod=-0.45); WD = wood('desk', ('#5a3c26', '#4f3220', '#3d2618')[look]); GD = gold('coin', '#d8a838', 0.28); DK = plain('gunmetal', '#26282b', 0.42, 0.3); R = np.random.default_rng(1)
    for o in (r.hand, r.foot): pass
    def dress(b, body):
        if not look: return []
        SH = cloth('shirt', '#d8d6cc' if look == 1 else '#24262c', None, 0.7, 4.0); out = [suit(b, SH, ('back', 'arm', 'chest'), 0.07, 0.95, 0.0, 0.33, 0.04, r), *sleeves(r, SH, -0.05, 0.86, 0.205, 0.15)]; TI = cloth('tie', '#22283a' if look == 1 else '#c08a2c', None, 0.4); leaf([r.neck + V((0.24, 0, -0.10)), r.C(0.50, 0, -0.05), r.C(0.56, 0, -0.40)], [(0, .05, 0), (0, .085, 0), (0, .03, 0)], TI, 0.02); return out
    monkey(r, {'cap': '#33241b', 'back': '#b89468', 'arm': '#b89468', 'chest': '#d8bc90'}, seed=33, dress=dress, bald=() if not look else ('back', 'arm', 'chest', 'fore'), dens=1.0 if not look else 0.7); HD = flesh('skindark', '#4a362a'); [grip(r.hand[k], (1, 0, -0.1), (0, 0, 1), HD, True) for k in (1, -1)]
    cw = (1.55, 1.75, 1.75)[look]; X = 1.45; top = 1.52; box((X, 0, top), (1.25, cw * 2, 0.10), WD, 0.03); box((X, 0, top - 0.10), (1.10, cw * 2 - 0.2, 0.12), WD, 0.02)
    for k in (1, -1): box((X, k * (cw - 0.38), 0.75), (1.05, 0.62, 1.36), WD, 0.03); [box((X + 0.54, k * (cw - 0.38), 0.32 + i * 0.42), (0.04, 0.52, 0.34), WD, 0.02) for i in range(3)]
    LC = leather('chair', '#5a3420' if look < 2 else '#22201f'); box((-0.95, 0, 1.55), (0.16, 0.95, 1.30), LC, 0.10, (0, -0.15, 0)); box((-0.40, 0, 0.80), (0.95, 0.95, 0.18), LC, 0.08); [limb([(-0.95, k * 0.40, 1.05), (-0.35, k * 0.56, 1.18)], [0.06, 0.06], WD, 8, 1) for k in (1, -1)]
    def screen(x, y, a, w=0.80, h=0.50):
        up = V((0, 0, 1)); f = V((-math.cos(a), -math.sin(a), 0)); s = V((-math.sin(a), math.cos(a), 0)); c = V((x, y, top + 0.48)); box(c, (0.06, w, h), DK, 0.02, (0, 0, a)); g = glow('screen', '#0c3a2a', '#1c6a4a', 0.5); box(c + f * 0.035, (0.01, w * 0.92, h * 0.88), g, 0.0, (0, 0, a)); P = [c + f * 0.045 + s * (w * 0.42 * (i / 5 - 1)) + up * (h * 0.30 * math.sin(i * 1.9 + a) * 0.6 + i * 0.012 - 0.06) for i in range(11)]; limb(P, [0.010] * 11, glow('graph', '#38ff90', '#c8ffe0', 1.6), 4, 1); limb([c - up * h * 0.5, V((x, y, top + 0.05))], [0.035, 0.035], DK, 8, 1); box((x, y, top + 0.065), (0.24, 0.34, 0.03), DK, 0.01, (0, 0, a))
    if look == 0: box((1.30, -0.05, top + 0.07), (0.52, 0.80, 0.04), DK, 0.015); box((1.60, -0.05, top + 0.32), (0.04, 0.80, 0.52), DK, 0.015, (0, 0.28, 0)); box((1.575, -0.05, top + 0.325), (0.01, 0.72, 0.44), glow('screen', '#1c4a6a', '#a8d8f0', 0.7), 0, (0, 0.28, 0)); [box((1.16 + i * 0.075, -0.05, top + 0.095), (0.05, 0.66, 0.012), plain('keys', '#3c3f44', 0.6), 0.003) for i in range(4)]
    elif look == 1: screen(1.70, -0.45, 0.10); screen(1.68, 0.48, -0.12); box((1.25, 0, top + 0.07), (0.26, 0.72, 0.03), DK, 0.01)
    else: screen(1.68, 0, 0); screen(1.55, -0.92, 0.42); screen(1.55, 0.92, -0.42); box((1.20, 0, top + 0.07), (0.26, 0.72, 0.03), DK, 0.01)
    stacks = ((1.35, 1.10, 5), (1.55, 1.22, 3), (1.25, 1.32, 4)) if look < 2 else ((1.55, 1.45, 6), (1.35, 1.52, 4)); [coin((x + R.uniform(-.01, .01), y + R.uniform(-.01, .01), top + 0.05 + i * 0.037), GD) for x, y, n in stacks for i in range(n)]
    if look == 1: SK = cloth('sack', '#a98a58', None, 0.8, 5.0); b = Body(); b.ball((1.50, -1.35, top + 0.28), (0.28, 0.30, 0.27)); b.bone((1.50, -1.35, top + 0.45), (1.50, -1.35, top + 0.66), 0.13, 0.10); melt(b.pieces(), SK, 0.026, 3, 'sack', disp=0.08); limb([(1.50 + 0.12 * math.cos(a), -1.35 + 0.12 * math.sin(a), top + 0.55) for a in np.linspace(0, math.tau, 11)], [0.026] * 11, leather('rim', '#5a3c20'), 6, 2); [coin((1.28 + 0.12 * i, -1.02 + 0.03 * i, top + 0.05), GD) for i in range(3)]
    if look == 2:
        box((-0.75, -1.85, 1.45), (0.95, 0.95, 2.85), DK, 0.04); [box((-0.27, -1.85, 0.35 + i * 0.24), (0.03, 0.80, 0.18), plain('rack', '#15171a', 0.5, 0.4), 0.01) for i in range(11)]; [blob((-0.25, -2.12 + 0.07 * j, 0.35 + i * 0.24), 0.020, glow('led', '#30ff70', '#d0ffe0', 2.0) if (i + j) % 3 else glow('led2', '#ff7a20', '#ffe0b0', 2.0), n=6) for i in range(11) for j in range(4)]; [box((-0.95 + 0.17 * i, -1.85, 2.885), (0.10, 0.75, 0.02), plain('rack', '#15171a', 0.5, 0.4), 0.0) for i in range(4)]
        SF = gold('safe', '#c89838', 0.4); box((0.35, 2.15, 0.55), (0.95, 0.95, 1.05), SF, 0.06); box((0.84, 2.15, 0.55), (0.05, 0.80, 0.90), SF, 0.03); limb([(0.86, 2.15, 0.60), (0.95, 2.15, 0.60)], [0.13, 0.13], DK, 18, 1)
        for i in range(260): a, q = R.random() * math.tau, R.random() ** 0.6; z = 0.62 * (1 - q) ** 1.1 * R.uniform(0.75, 1.0); coin((2.55 + 0.62 * q * math.cos(a), 0.75 + 1.10 * q * math.sin(a), z), GD, 0.105, (R.normal(0, 0.45), R.normal(0, 0.45)))
        for sx in range(5): [coin((2.25 + 0.05 * sx, -0.75 - 0.24 * sx, 0.02 + 0.037 * i), GD) for i in range(4 + sx * 2 % 5)]
def build(key, pose):
    fresh(); n, l = key.rsplit('_', 1); {'ninja_monkey': ninja, 'boomerang_monkey': glaive, 'wizard_monkey': wizard, 'super_monkey': super_, 'sniper_monkey': sniper, 'glue_slinger': glue, 'monkey_soldier': monkey_soldier, 'money_monkey': money}[n](int(l), pose); return parts.OBJ
