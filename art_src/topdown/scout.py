"""The Dart Scout: 0 leather vest, 1 quilted coat with blue trim, scarf and bandolier, 2 worn plate with a sun; poses 0 ready, 1 drawn back, 2 let go."""
from monkey import *
W, MID, REAL = 7.0, -0.35, True
POSE = [dict(tw=-0.15, lean=0.05, rh=(1.30, -0.78, 1.62), lh=(1.05, 0.80, 1.28)), dict(tw=-0.75, lean=-0.05, rh=(-0.80, -1.15, 2.62), lh=(1.25, 0.55, 2.0), look=0.0), dict(tw=0.55, lean=0.22, rh=(1.85, -0.25, 1.85), lh=(0.0, 1.35, 1.35))]
def dart(at, d, L=1.5, tip=None, vane='#d9d2c4', band='#8c2f22', lit=False):
    d = V(d).normalized(); at = V(at); a, b = at - d * L * 0.42, at + d * L * 0.40; limb([a, b], [0.026, 0.026], wood('shaft', '#a9814f'), 8, 1, round_=False); ST = steel('tip', '#a9b0b6', 0.25); s = d.cross(V((0, 0, 1))).normalized()
    limb([b - d * 0.05, b + d * 0.05], [0.036, 0.036], leather('wrap', '#3a281a'), 8, 1, round_=False)
    for w in (s, d.cross(s)): leaf([b + d * 0.02, b + d * 0.12, b + d * 0.36], [w * 0.025, w * 0.082, w * 0.002], tip or ST, 0.018)
    for i in range(3): w = s * math.cos(i * 2.094) + d.cross(s) * math.sin(i * 2.094); leaf([a + d * 0.02 + w * 0.06, a + d * 0.14 + w * 0.075, a + d * 0.36 + w * 0.035], [w * 0.055, w * 0.065, w * 0.012], plain('vane' + band, vane if i else band, 0.8), 0.008)
def build(look, pose):
    fresh(); r = Rig(**POSE[pose]); LE = leather('leather', '#74492a'); BLK = leather('strap', '#2a1c13', fold=0.2); BR = gold('brass'); BLUE = cloth('blue', '#2f66a6')
    def dress(b, body):
        q = lambda p: rz(p - r.C(0, 0, 0), -r.tw); out = []
        if look == 0: # an old open vest: no sleeves, front open, short
            v = melt(b.pieces(0.075, ('back', 'arm')), LE, 0.035, 5, 'vest', lambda p: (lambda c: abs(c.y) < 0.60 and c.x < 0.30 and p.z > 1.02 and p.x > -0.80 and (p - r.neck).length > 0.36)(q(p)), 0.03, 0.05); out.append(v)
            limb([r.C(-0.30, 0.42, 0.16), r.C(-0.52, 0.02, -0.02), r.C(-0.42, -0.44, -0.30)], [0.035] * 3, BLK, 8, 4) # quiver strap
            a, c = r.C(-0.62, 0.34, -0.62), r.C(-0.46, -0.28, 0.44); limb([a, c], [0.135, 0.165], LE, 16, 1, round_=False); limb([c.lerp(a, 0.04), c.lerp(a, 0.10)], [0.18, 0.18], BLK, 16, 1, round_=False); limb([c.lerp(a, 0.62), c.lerp(a, 0.70)], [0.16, 0.158], BLK, 16, 1, round_=False); d = (c - a).normalized()
            for i in range(6): u = rz((0.10 * math.cos(i * 1.05), 0.10 * math.sin(i * 1.05), 0), 0); dart(c + u * 0.8 - d * (0.12 + 0.05 * (i % 3)), -(d + u * 0.6), 1.0)
        else:
            tags = ('back', 'arm', 'chest', 'leg') if look == 1 else ('back', 'chest'); QU = leather('quilt', '#6f4c32', 0.17, 0.35) if look == 1 else steel('plate', '#9da4ab', 0.38)
            v = melt(b.pieces(0.075, tags), QU, 0.035, 5, 'coat', lambda p: p.z > (0.62 if look == 1 else 1.10) and (p - r.neck).length > 0.34 and all((p - r.elbow[k]).length > 0.24 for k in (1, -1)), 0.03, 0.03 if look == 1 else 0.0); out.append(v)
        if look == 1:
            for k in (1, -1): e, w = r.elbow[k], r.hand[k]; bracer = limb([e.lerp(w, 0.22), e.lerp(w, 0.80)], [0.205, 0.15], LE, 16, 1, round_=False); out.append(bracer); [limb([e.lerp(w, t), e.lerp(w, t + 0.07)], [0.218 - 0.08 * t] * 2, BLUE, 16, 1, round_=False) for t in (0.24, 0.72)]; s0, s1 = r.sh[k], r.elbow[k]; limb([s0.lerp(s1, 0.62), s0.lerp(s1, 0.74)], [0.285, 0.265], BLUE, 16, 1, round_=False); kn, ft = r.knee[k], r.foot[k]; out.append(limb([kn.lerp(ft, 0.15), kn.lerp(ft, 0.8)], [0.235, 0.17], LE, 14, 1, round_=False)); blob(s0 + V((0, 0, 0.13)), (0.33, 0.30, 0.20), leather('quilt', '#6f4c32'), (k * -0.35, 0, r.tw))
            P = [r.C(0.42, 0.40, 0.18), r.C(0.05, 0.30, 0.50), r.C(-0.34, 0.02, 0.42), r.C(-0.56, -0.32, 0.02), r.C(-0.44, -0.52, -0.40)]; Q, _ = smoothed(P, [1] * 5, 6); limb(P, [0.115] * 5, BLK, 10, 5) # bandolier with steel darts
            for i in range(3, len(Q) - 3, 2): t = (Q[i + 1] - Q[i - 1]).normalized(); n = (Q[i] - r.C(0, 0, -0.1)).normalized(); s = t.cross(n); c = Q[i] + n * 0.125; limb([c - s * 0.13, c + s * 0.08, c + s * 0.20], [0.032, 0.032, 0.004], steel('tip', '#a9b0b6', 0.25), 8, 1, round_=False)
            b2 = Body(); b2.chain([r.neck + rz((0.30 * math.cos(q), 0.34 * math.sin(q), -0.05 - 0.05 * math.cos(q)), r.tw * 0.5) for q in np.linspace(0, math.tau, 9)], [0.12] * 9, 'scarf', 3); b2.ball(r.neck + rz((-0.32, 0.10, 0.0), r.tw), 0.11); out.append(melt(b2.pieces(), BLUE, 0.03, 3, 'scarf', disp=0.10))
            for s, L in ((0.16, 1.0), (0.04, 0.72)): c = lambda x, y, z: r.neck + rz((x, y, z), r.tw); leaf([c(-0.34, s, 0.0), c(-0.62, s * 1.8, -0.04), c(-0.62 - 0.35 * L, s * 2.6 + 0.05, -0.10), c(-0.62 - 0.72 * L, s * 3.0, -0.26)], [(0.01, .10, 0), (0.02, .17, .03), (0.02, .20, -.03), (0.03, .15, .02)], BLUE, 0.02)
        if look == 2:
            PL = steel('plate', '#9da4ab', 0.38)
            for k in (1, -1):
                s0, e, w = r.sh[k], r.elbow[k], r.hand[k]; ax = (0.62 * k * -1, 0, r.tw)
                for i, (dz, sc_) in enumerate(((0.16, 1.0), (0.05, 1.10), (-0.07, 1.16))): c = s0 + rz((-0.02, k * (0.02 + i * 0.09), dz), r.tw); o = blob(c, (0.36 * sc_, 0.30 * sc_, 0.22), PL, (k * -(0.25 + i * 0.28), 0, r.tw), n=28); limb([c + rz((0.36 * sc_ * math.cos(q), k * 0.30 * sc_ * math.sin(q), -0.03 - 0.10 * math.sin(q)), r.tw) for q in np.linspace(-0.2, 3.34, 9)], [0.022] * 9, BR, 6, 3)
                out.append(limb([e.lerp(w, 0.12), e.lerp(w, 0.86)], [0.225, 0.155], PL, 18, 1, round_=False)); [limb([e.lerp(w, t), e.lerp(w, t + 0.05)], [0.238 - 0.085 * t] * 2, BR, 18, 1, round_=False) for t in (0.13, 0.80)]; d = (w - e).normalized(); sd = d.cross(V((0, 0, 1))).normalized(); up = sd.cross(d)
                for i in range(4): p = e.lerp(w, 0.55) + up * (0.20 - 0.03 * abs(i - 1.5)) + sd * (i - 1.5) * 0.085; limb([p - d * 0.22, p + d * 0.18, p + d * 0.36], [0.034, 0.034, 0.003], BR if i % 2 else steel('tip', '#a9b0b6', 0.25), 10, 1, round_=False)
                h0, kn, ft = r.hipj[k], r.knee[k], r.foot[k]; out.append(limb([h0.lerp(kn, 0.3), kn], [0.34, 0.25], PL, 16, 1)); out.append(limb([kn.lerp(ft, 0.15), kn.lerp(ft, 0.85)], [0.235, 0.155], PL, 16, 1, round_=False)); blob(kn + V((0.06, 0, 0.05)), (0.22, 0.21, 0.21), PL, n=20)
            G = glow('glow', '#ffb020', '#fff0b0', 3.0); c = r.C(-0.46, 0, 0.34); n = V(rz((-0.62, 0, 0.80), r.tw)).normalized(); u = n.orthogonal().normalized(); v = n.cross(u); lathe(c + n * 0.0, [(-0.05, 0.0), (-0.05, 0.25), (0.02, 0.25), (0.05, 0.21), (0.05, 0.0)], BR, n=28, rot=n.to_track_quat('Z', 'Y').to_euler()); blob(c + n * 0.06, (0.14, 0.14, 0.05), G, n.to_track_quat('Z', 'Y').to_euler())
            for i in range(12): d = u * math.cos(i * math.tau / 12) + v * math.sin(i * math.tau / 12); spike(c + d * 0.22 + n * 0.02, c + d * (0.42 if i % 2 else 0.35) + n * 0.02, 0.045, BR)
            limb([r.neck + rz((0.33 * math.cos(q), 0.37 * math.sin(q), -0.02), r.tw * 0.5) for q in np.linspace(0, math.tau, 13)], [0.065] * 13, PL, 10, 3); limb([r.neck + rz((0.34 * math.cos(q), 0.38 * math.sin(q), 0.05), r.tw * 0.5) for q in np.linspace(0, math.tau, 13)], [0.022] * 13, BR, 8, 3)
        return out
    monkey(r, seed=3 + pose, dress=dress, bald=((), ('back', 'leg', 'chest'), ('back', 'leg', 'chest'))[look], dens=(1.0, 0.7, 0.55)[look]); HD = flesh('skindark', '#4a362a')
    aim = V((1, 0.10, 0.05)) if pose == 0 else V((1, 0.12, -0.10)); grip(r.hand[-1], V((0.3, 0.9, 0)) if pose == 0 else V((0.5, 0.8, 0.2)) if pose == 1 else V((1, 0.3, -0.2)), (0, 0, 1), HD, pose == 2); grip(r.hand[1], (1, -0.2, -0.2) if pose < 2 else (0.3, 0.9, -0.3), (0, 0, 1), HD, True)
    if pose < 2: dart(r.hand[-1] + V((0.10, 0.10, 0.06)), aim, 1.55)
    return parts.OBJ
