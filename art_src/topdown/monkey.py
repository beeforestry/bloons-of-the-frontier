"""The monkey every monkey tower wears: a macaque's build with real proportions, bent forward on bent knees, long arms, long tail. Pose = where hands, feet and tail go; clothes come on top.
Rig(pose...) -> points; Monkey(...) builds skin, face, hands, feet and fur. Original work, no third-party meshes, textures or photos."""
from topcam import *
from parts import *
from real import *
import real
FUR = {'cap': '#6b4d38', 'back': '#a57a4c', 'arm': '#c4965c', 'fore': '#7a5a40', 'leg': '#8d6644', 'tail': '#9c744c', 'cheek': '#ecd2a8', 'chest': '#d8b284'}
def rz(p, a): return V((p[0] * math.cos(a) - p[1] * math.sin(a), p[0] * math.sin(a) + p[1] * math.cos(a), p[2]))
class Rig:
    """tw = turn of the shoulders, lean = forward bend, look = turn of the head. Hands and feet are points in the unit's own space."""
    def __init__(s, tw=0.0, lean=0.0, look=0.0, rh=(1.2, -0.7, 1.5), lh=(1.0, 0.75, 1.3), rf=(-0.35, -0.72, 0.1), lf=(0.55, 0.62, 0.1), tail=None, nod=0.0):
        s.tw, s.look = tw, look; s.hip = V((-0.42, 0, 1.18)); s.C = lambda x, y, z: V((0.12 + lean, 0, 1.92 - lean * 0.35)) + rz((x, y, z), tw); s.neck = V((0.52 + lean * 1.25, 0, 2.24 - lean * 0.45)); s.head = s.neck + rz((0.30, 0, 0.27), look); s.nod = nod
        s.H = lambda x, y, z: s.head + rz((x * math.cos(nod) + z * math.sin(nod), y, -x * math.sin(nod) + z * math.cos(nod)), look); s.sh = {1: s.C(0.10, 0.60, 0.06), -1: s.C(0.10, -0.60, 0.06)}; s.hand = {1: V(lh), -1: V(rh)}; s.foot = {1: V(lf), -1: V(rf)}
        s.elbow = {k: s.joint(s.sh[k], s.hand[k], 0.86, 0.84, V((-0.55, k * 1.0, -0.35))) for k in (1, -1)}; s.hipj = {k: V((-0.40, k * 0.30, 1.08)) for k in (1, -1)}; s.knee = {k: s.joint(s.hipj[k], s.foot[k] + V((-0.10, 0, 0.12)), 0.74, 0.72, V((1.0, k * 0.55, 0.3))) for k in (1, -1)}
        s.tail = tail or [(-0.78, 0, 1.10), (-1.15, 0.05, 0.74), (-1.62, 0.22, 0.42), (-2.05, 0.60, 0.34), (-2.12, 1.05, 0.40), (-1.80, 1.28, 0.50), (-1.50, 1.12, 0.56), (-1.55, 0.88, 0.58)]
    @staticmethod
    def joint(a, b, l1, l2, hint):
        d = b - a; L = min(d.length, (l1 + l2) * 0.995); u = d.normalized(); x = (l1 * l1 - l2 * l2 + L * L) / (2 * L); h = math.sqrt(max(0.0, l1 * l1 - x * x)); n = hint - u * hint.dot(u); return a + u * x + n.normalized() * h
def grip(at, d, up, m, open_=False):
    """A hand: palm, four fingers curled (or open) and a thumb. d = where the fingers go."""
    d = V(d).normalized(); up = V(up); s = d.cross(up).normalized(); up = s.cross(d); b = Body(); b.ball(V(at), (0.15, 0.13, 0.09), 'hand', rot=d.to_track_quat('X', 'Z').to_euler())
    for i in range(4):
        q = (i - 1.5) * 0.066; r = V(at) + d * 0.11 + s * q; k = (0.24, 0.28, 0.27, 0.22)[i]
        if open_: b.chain([r, r + d * k * 0.55 + s * q * 0.5, r + d * k + s * q * 1.1 - up * 0.04], [0.038, 0.034, 0.028], 'hand', 2)
        else: b.chain([r, r + d * k * 0.45 - up * 0.05, r + d * k * 0.35 - up * 0.17, r + d * 0.02 - up * 0.15], [0.040, 0.037, 0.034, 0.028], 'hand', 2)
    b.chain([V(at) - s * 0.09 - d * 0.02, V(at) - s * 0.16 + d * 0.09 - up * 0.05, V(at) - s * 0.08 + d * 0.17 - up * 0.10], [0.045, 0.040, 0.030], 'hand', 2); return melt(b.pieces(), m, 0.022, 3, 'hand')
# a raised hand with a dart between the thumb and the first two fingertips: joints from the wrist out, from the pinch (src/fps/handPoses.ts 'dart.pinch', x ahead, y left, z up)
PINCH = [[(-.170, -.107, -.298), (-.153, -.020, -.185), (-.082, -.003, -.125), (-.019, .026, -.056), (.023, .040, -.030)], [(-.170, -.107, -.298), (-.177, -.059, -.036), (-.079, -.057, .052), (-.017, -.027, .046), (.038, -.008, .040)], [(-.170, -.107, -.298), (-.163, -.123, -.033), (-.045, -.076, .030), (.027, -.046, .040), (.078, -.020, .036)], [(-.170, -.107, -.298), (-.129, -.167, -.057), (-.024, -.119, -.013), (.022, -.071, -.062), (.033, -.040, -.108)], [(-.170, -.107, -.298), (-.089, -.201, -.092), (-.010, -.150, -.059), (.018, -.112, -.105), (.017, -.080, -.150)]]
WRIST = V(PINCH[0][0])
def pinch(at, yaw, m):
    """The hand of whoever is about to throw a dart; the dart goes through `at`."""
    b = Body(); p = lambda q: V(at) + rz(q, yaw)
    for i, c in enumerate(PINCH): b.chain([p(q) for q in c], [0.070] + ([0.058, 0.046, 0.040, 0.034] if i == 0 else [0.050, 0.040, 0.036, 0.030]), 'hand', 2)
    b.ball(p((-.150, -.120, -.150)), (0.055, 0.105, 0.125), 'hand'); return melt(b.pieces(), m, 0.016, 2, 'hand')
def monkey(r, fur_=None, seed=1, dens=1.0, bald=(), avoid=lambda: (), fat=1.0, length=1.0, dress=None):
    """bald = body regions under clothes. dress(b) is called with the bare body so clothes can be cut from it; what it returns keeps the hair in."""
    F = {k: np.array(lin(v)[:3]) for k, v in {**FUR, **(fur_ or {})}.items()}; b = Body(); SK = flesh('skin', '#a37d60'); SD = flesh('skindark', '#4a362a')
    b.ball(r.hip, (0.43 * fat, 0.42 * fat, 0.40), 'back', (-1, 0, -0.4)); b.chain([r.hip, r.hip.lerp(r.C(0, 0, 0), 0.5) + V((-0.05, 0, 0.10)), r.C(0, 0, 0)], [0.40 * fat, 0.45 * fat, 0.47 * fat], 'back', 3, (-1, 0, -0.25)); b.ball(r.C(0.02, 0, -0.02), (0.46, 0.60, 0.44), 'back', (-1, 0, -0.2), (0, 0, r.tw)); b.ball(r.C(0.26, 0, -0.20), (0.30, 0.42, 0.34), 'chest', (0, 0, -1), (0, 0, r.tw)); b.bone(r.C(0.18, 0, 0.16), r.neck, 0.33, 0.27, 'cap', (-1, 0, -0.1))
    for k in (1, -1):
        b.ball(r.sh[k], (0.27, 0.27, 0.25), 'arm', (0, k, -0.5)); e, w = r.elbow[k], r.hand[k]; m = r.sh[k].lerp(e, 0.5); b.chain([r.sh[k], m + V((0, 0, 0.02)), e], [0.235, 0.205, 0.155], 'arm', 3); m = e.lerp(w, 0.35); b.chain([e, m, w], [0.155, 0.165, 0.095], 'fore', 3)
        kn, ft = r.knee[k], r.foot[k]; b.chain([r.hipj[k], r.hipj[k].lerp(kn, 0.5), kn], [0.31 * fat, 0.27, 0.19], 'leg', 3); an = ft + V((-0.10, 0, 0.12)); b.chain([kn, kn.lerp(an, 0.4) + V((-0.04, 0, 0)), an], [0.185, 0.165, 0.095], 'fore', 3)
        t = 0.18 * k; f = Body(); f.chain([an, ft + V((0.12, 0, 0.0)), ft + V((0.34, 0.34 * t, -0.02))], [0.10, 0.10, 0.085], 'foot', 3)
        for i in range(4): q = (i - 1.5) * 0.075; o = ft + V((0.36, 0.36 * t + q, -0.02)); f.chain([o, o + V((0.13, 0.13 * t + q * 0.3, 0.03)), o + V((0.24, 0.24 * t + q * 0.5, -0.03))], [0.042, 0.038, 0.030], 'foot', 2)
        f.chain([ft + V((0.10, -k * 0.06, 0)), ft + V((0.22, -k * 0.18, 0.02)), ft + V((0.34, -k * 0.20, -0.02))], [0.05, 0.045, 0.035], 'foot', 2); melt(f.pieces(), SD, 0.026, 3, 'foot')
    b.chain(r.tail, [0.13, 0.095, 0.075, 0.065, 0.058, 0.052, 0.046, 0.036][:len(r.tail)], 'tail', 5)
    # head: long low skull, brow, cheeks, muzzle
    H, a, e = r.H, r.look, lambda y=0.0: (0, r.nod + y, r.look); b.ball(H(-0.06, 0, 0.06), (0.41, 0.35, 0.34), 'cap', (-1, 0, -0.1), e()); b.ball(H(0.12, 0, -0.03), (0.30, 0.295, 0.275), 'face', (-0.4, 0, 0.6), e()); b.bone(H(0.27, 0.13, 0.10), H(0.27, -0.13, 0.10), 0.075, 0.075, 'face', (-1, 0, 0.6)); b.ball(H(0.34, 0, -0.10), (0.215, 0.165, 0.14), 'face', (0, 0, 1), e(0.12))
    for k in (1, -1): b.ball(H(0.10, k * 0.19, -0.10), (0.18, 0.11, 0.17), 'cheek', (-1, k * 0.8, -0.3), e())
    def col(P, tags):
        q = P - np.array(r.head); c_, s_ = math.cos(a), math.sin(a); x, y, z = q[:, 0] * c_ + q[:, 1] * s_, -q[:, 0] * s_ + q[:, 1] * c_, q[:, 2]; x, z = x * math.cos(r.nod) - z * math.sin(r.nod), x * math.sin(r.nod) + z * math.cos(r.nod); C = np.zeros((len(P), 3)); L = np.zeros(len(P))
        ln = {'cap': .13, 'back': .20, 'arm': .19, 'fore': .13, 'leg': .17, 'tail': .10, 'cheek': .15, 'chest': .15, 'face': .06}
        for t in ln: w = np.array([u == t for u in tags]); C[w] = F.get(t, F['cheek']); L[w] = 0.0 if t in bald else ln[t] * length
        f = np.array([u in ('face', 'cap', 'cheek') for u in tags]) & (np.abs(q).max(1) < 0.62)
        if f.any(): # face mask: bare skin round eyes and muzzle, a pale ring, a dark cap that comes to a point on the brow
            u = x + 0.35 * np.abs(y) - 0.25 * (z - 0.05); mask = (x > 0.25 - 0.08 * (z < 0)) & (z < 0.13) & (np.abs(y) < 0.18); pale = (x > 0.10 - 0.10 * np.clip(-z / 0.1, 0, 1)) & (z < 0.20 - 0.12 * np.exp(-(y / 0.06) ** 2)); C[f & pale] = F['cheek']; L[f & pale] = 0.085 * length; L[f & mask] = 0.0; C[f & ~pale] = F['cap']
        C = C * (0.86 + 0.28 * np.clip(np.sin(P[:, :1] * 3.1 + P[:, 1:2] * 4.7) * 0.5 + 0.5, 0, 1)); return C, L
    body = melt(b.pieces(), SK, 0.032, 5, 'skin', disp=0.03); P = np.empty(len(body.data.vertices) * 3, np.float32); body.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3); I, _ = b.near(P); cc, ll = col(P, [b.b[i][4] for i in I]); C = np.ones((len(P), 4), np.float32); under = ll > 0; C[:, :3] = np.where(under[:, None], cc * 0.45, np.array(lin('#a37d60')[:3])); at = body.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', C.ravel()); mt = flesh('hide', None); body.data.materials.clear(); body.data.materials.append(mt)
    EY = plain('eye', '#2a1408', 0.08, coat=1.0); NO = flesh('nose', '#3b2620')
    for k in (1, -1):
        blob(H(0.365, k * 0.100, 0.045), 0.048, EY, n=12); blob(H(0.545, k * 0.032, -0.065), (0.018, 0.016, 0.016), NO, n=8); q = Body(); q.ball(H(-0.03, k * 0.355, 0.02), (0.095, 0.05, 0.13), rot=(0, 0, a + k * 0.5)); melt(q.pieces(), SK, 0.02, 2, 'ear')
    limb([H(0.42, 0.10, -0.165), H(0.52, 0, -0.150), H(0.42, -0.10, -0.165)], [0.012, 0.014, 0.012], NO, 6)
    cl = dress(b, body) if dress else []; fur(body, b, col, int(42000 * dens), seed, width=0.0068, clump=12, avoid=cl or ()); return b, body
