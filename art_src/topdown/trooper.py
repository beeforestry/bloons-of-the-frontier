"""Frontier Marine, real proportions: 0 olive field kit with a bedroll, 1 the blue squad's plates and radio, 2 dark heavy armour with an orange mark. Poses 0-5 one stride, 6 aiming."""
from topcam import *
from parts import *
from real import *
W, MID, REAL = 5.6, -0.45, True
KIT = [dict(col='#66623a', camo=(('#474a2e', 2.2), ('#8b8059', 3.1), ('#2f2d20', 2.7)), arm='#6c6a3c', pack='#6b6142', mark='#d8d2bd', vis='#c98a2a'), dict(col='#566040', camo=(('#3f4a35', 2.2), ('#7f866a', 3.1), ('#282e22', 2.7)), arm='#56663f', pack='#4d5741', mark='#1f64b0', vis='#c98a2a'), dict(col='#565b61', camo=(('#383c41', 2.4),), arm='#5a626b', pack='#33373b', mark='#d0600c', vis='#3f9ad0')]
def rot(p, a): return V((p[0] * math.cos(a) - p[1] * math.sin(a), p[0] * math.sin(a) + p[1] * math.cos(a), p[2]))
def ik(a, b, l1, l2, hint): d = b - a; L = min(d.length, (l1 + l2) * 0.995); u = d.normalized(); x = (l1 * l1 - l2 * l2 + L * L) / (2 * L); h = math.sqrt(max(0.0, l1 * l1 - x * x)); n = V(hint); n = n - u * n.dot(u); return a + u * x + n.normalized() * h
def rifle(g, look):
    """g(x, y, z) = a point of the weapon: x forward from the grip."""
    GM = plain('gunmetal', '#2b2d30', 0.42, 0.55); GP = plain('polymer', '#26272a' if look else '#3b3a30', 0.62); GD = steel('barrel', '#5a5d60', 0.38)
    box(g(0.10, 0, 0.0), (0.62, 0.105, 0.19), GP, 0.03); box(g(-0.40, 0, -0.03), (0.42, 0.085, 0.17), GP, 0.03); box(g(-0.60, 0, -0.05), (0.05, 0.095, 0.25), plain('rubber', '#1b1b1c', 0.8), 0.015); box(g(0.62, 0, 0.0), (0.52, 0.12, 0.15), GM, 0.025); limb([g(0.85, 0, 0.01), g(1.36, 0, 0.01)], [0.032, 0.030], GD, 10, 1, round_=False); limb([g(1.27, 0, 0.01), g(1.44, 0, 0.01)], [0.048, 0.048], GM, 10, 1, round_=False)
    for i in range(6): box(g(0.42 + i * 0.075, 0, 0.082), (0.035, 0.075, 0.03), GM, 0.006)
    box(g(0.20, 0, 0.125), (0.26, 0.07, 0.07), GM, 0.012); box(g(0.24, 0, 0.18), (0.16, 0.085, 0.09), GM, 0.02); blob(g(0.325, 0, 0.18), (0.012, 0.03, 0.03), plain('lens', '#7a2f12' if look < 2 else '#1f5f8a', 0.05, 0.4, 1.0), n=10); box(g(0.16, 0, -0.20), (0.13, 0.075, 0.28), GM, 0.02, (0, -0.15, 0)); box(g(-0.08, 0, -0.17), (0.09, 0.075, 0.20), GP, 0.02, (0, 0.3, 0)); box(g(0.60, 0.085, 0.0), (0.16, 0.05, 0.05), GM, 0.01)
    if look: limb([g(0.62, 0, -0.12), g(0.98, 0, -0.12)], [0.055, 0.055], GM, 10, 1, round_=False)
def build(look, pose):
    fresh(); k_ = KIT[look]; CL = cloth('cloth', k_['col'], k_['camo'], 0.9, 5.0); AR = paint('armour', k_['arm'], '#2a2a1c', '#c8c4ac', rough=0.6, grime=0.75, wear=0.65); PK = cloth('pack', k_['pack'], None, 0.6, 5.0); WB = cloth('web', '#3f3b2a' if look < 2 else '#22252a', None, 0.15); BT = leather('boot', '#2c251e' if look < 2 else '#1c1d1f', fold=0.35); GL = leather('glove', '#2e2b26' if look < 2 else '#1d1f22'); MK = paint('mark', k_['mark'], '#222222', '#ffffff', rough=0.6, grime=0.5, wear=0.8); VS = plain('visor', k_['vis'], 0.06, 0.55, 1.0)
    walk = pose < 6; ph = pose / 6 * math.tau; s_ = math.sin(ph) if walk else 0; bob = 0.035 * math.cos(2 * ph) if walk else -0.06; tw = -0.50; lean = 0.24 if walk else 0.30
    hip = V((-0.08, 0, 1.62 + bob)); C = lambda x, y, z: hip + V((lean + 0.02, 0, 0.72)) + rot((x, y, z), tw + (0.06 * s_ if walk else 0)); neck = C(0.08, 0, 0.44); hd = neck + V((0.10, 0.02, 0.26))
    b = Body(); b.ball(hip, (0.27, 0.34, 0.25)); b.chain([hip, C(0, 0, -0.30), C(0, 0, 0.10)], [0.28, 0.30, 0.33]); b.ball(C(0, 0, 0.12), (0.30, 0.44, 0.33), rot=(0, 0, tw)); b.bone(C(0, 0, 0.30), neck, 0.17, 0.13); foot = {}
    for k in (1, -1): # legs
        q = s_ * k if walk else (0.62 if k > 0 else -0.75); up = 0.34 * max(0, math.cos(ph) * k) if walk else 0; ft = V((q * (0.62 if walk else 0.75) - 0.02, k * (0.24 if walk else 0.36), 0.16 + up)); hj = hip + V((0, k * 0.17, -0.10)); kn = ik(hj, ft + V((-0.05, 0, 0.06)), 0.78, 0.80, (1, k * 0.25, 0)); foot[k] = (kn, ft)
        b.chain([hj, hj.lerp(kn, 0.5), kn], [0.245, 0.215, 0.165], '', 3); b.chain([kn, kn.lerp(ft, 0.4) + V((-0.03, 0, 0)), ft + V((-0.05, 0, 0.12))], [0.165, 0.165, 0.125], '', 3)
        f = Body(); tl = -0.45 * up; f.bone(ft + V((-0.06, 0, 0.12)), ft + V((-0.06, 0, -0.02)), 0.13, 0.115); f.chain([ft + V((-0.10, 0, -0.06)), ft + V((0.12, k * 0.02, -0.06 + tl * 0.4)), ft + V((0.30, k * 0.05, -0.08 + tl))], [0.10, 0.115, 0.09], '', 2); melt(f.pieces(), BT, 0.028, 3, 'boot'); blob(kn + V((0.07, 0, 0.0)), (0.13, 0.155, 0.19), AR, (0, -0.5, 0)); limb([kn.lerp(ft, 0.25) + V((0.07, 0, 0)), kn.lerp(ft, 0.75) + V((0.06, 0, 0))], [0.14, 0.11], AR, 12, 1)
        if k < 0: box(hj.lerp(kn, 0.45) + V((0, k * 0.24, 0)), (0.24, 0.10, 0.34), WB, 0.03)
    gx = V((0.50, -0.30, 2.42 + bob - (0.10 if walk else -0.10))); tilt = (-0.10 if walk else 0.0); yaw = 0.10 if walk else 0.0; g = lambda x, y, z: gx + rot((x * math.cos(tilt) - z * math.sin(tilt) * 0, y, z + x * math.sin(tilt)), yaw); rifle(g, look)
    for k, w in ((-1, g(-0.08, -0.02, -0.14)), (1, g(0.60, 0.03, -0.10))): # arms to the grip and the hand guard
        sh = C(0.02, k * 0.47, 0.24); e = ik(sh, w, 0.62, 0.62, (-0.3, k * 1.0, -0.8)); b.chain([sh, sh.lerp(e, 0.5), e], [0.185, 0.165, 0.135], '', 3); b.chain([e, e.lerp(w, 0.45), w], [0.135, 0.135, 0.095], '', 3); d = (w - e).normalized()
        h = Body(); h.ball(w + d * 0.03, (0.105, 0.09, 0.075), rot=d.to_track_quat('X', 'Z').to_euler())
        for i in range(4): q = w + d * 0.08 + V((0, 0, 0)) + d.cross(V((0, 0, 1))).normalized() * (i - 1.5) * 0.045; h.chain([q, q + d * 0.08, q + d * 0.09 + V((0, 0, -0.07))], [0.032, 0.03, 0.026], '', 2)
        melt(h.pieces(), GL, 0.02, 2, 'glove'); limb([w.lerp(e, 0.10), w.lerp(e, 0.20)], [0.115, 0.125], GL, 12, 1); limb([w.lerp(e, 0.30), w.lerp(e, 0.78)], [0.145, 0.165], AR, 14, 1); blob(e, (0.15, 0.15, 0.15), AR)
        c = C(0.02, k * 0.53, 0.30); sz = (0.27, 0.22, 0.19) if look < 2 else (0.32, 0.27, 0.22); blob(c, sz, AR, (k * -0.55, 0, tw), n=26); blob(c + rot((0, k * 0.06, -0.10), tw), (sz[0] * 0.92, sz[1] * 0.95, sz[2] * 0.9), AR, (k * -0.75, 0, tw), n=26)
        limb([c + rot((sz[0] * 1.02 * math.cos(q), k * (0.02 + sz[1] * 0.70 * math.sin(q)), sz[2] * (0.92 - 0.62 * math.sin(q)) * 0.88), tw) for q in np.linspace(0.35, 2.8, 8)], [0.030 if look else 0.022] * 8, MK, 8, 3)
    melt(b.pieces(), CL, 0.032, 4, 'suit', disp=0.07); v = Body(); v.ball(C(0.0, 0, 0.08), (0.34, 0.46, 0.36), rot=(0, 0, tw)); v.ball(C(0.02, 0, -0.16), (0.33, 0.40, 0.26), rot=(0, 0, tw)); melt(v.pieces(), AR if look == 2 else PK, 0.03, 3, 'vest', disp=0.03)
    for k in (1, -1): limb([C(0.30, k * 0.22, 0.05), C(0.18, k * 0.24, 0.42), C(-0.12, k * 0.24, 0.45), C(-0.36, k * 0.22, 0.25)], [0.05] * 4, WB, 8, 4)
    for i in range(4): box(C(0.36, -0.27 + i * 0.18, -0.16), (0.12, 0.15, 0.24), WB, 0.03, (0, 0, tw))
    for i in range(3): box(hip + rot((0.02, -0.34 + i * 0.34, -0.02), 0) + V((-0.24 if i == 1 else 0, 0, 0)), (0.16, 0.14, 0.18), WB, 0.03)
    # pack: soft bag with a lid, side pouches, straps, and each look's own load
    p = Body(); pc = lambda x, y, z: C(-0.44 + x, y, 0.08 + z); [p.bone(pc(-0.02, y0, z0), pc(-0.02, y1, z1), r_, r_) for y0, z0, y1, z1, r_ in ((-0.18, -0.26, -0.18, 0.20, 0.17), (0.18, -0.26, 0.18, 0.20, 0.17), (-0.18, 0.18, 0.18, 0.18, 0.18), (-0.18, -0.26, 0.18, -0.26, 0.17))]; [p.bone(pc(0.02, k * 0.38, -0.22), pc(0.02, k * 0.38, 0.06), 0.105, 0.105) for k in (1, -1)]; melt(p.pieces(), PK, 0.028, 3, 'packbag', disp=0.06); box(pc(-0.02, 0, 0.36), (0.36, 0.54, 0.09), PK, 0.04, (0, -0.12, tw))
    for y in (-0.15, 0.15): limb([pc(0.18, y, 0.40), pc(-0.04, y, 0.425), pc(-0.23, y, 0.34), pc(-0.225, y, -0.10)], [0.022] * 4, WB, 6, 3); box(pc(-0.14, y, 0.425), (0.06, 0.07, 0.03), plain('buckle', '#1d1d1c', 0.4), 0.008, (0, 0, tw))
    if look == 0: a, q = pc(-0.10, -0.42, 0.48), pc(-0.10, 0.42, 0.48); RL = cloth('roll', '#a39468', None, 0.7, 6.0); limb([a, a.lerp(q, 0.5), q], [0.115, 0.12, 0.115], RL, 18, 6); [limb([a.lerp(q, t), a.lerp(q, t + 0.05)], [0.13, 0.13], WB, 16, 1, round_=False) for t in (0.24, 0.70)]
    if look: box(pc(-0.05, 0.12, 0.44), (0.24, 0.24, 0.12), plain('radio', '#33382c' if look == 1 else '#26282b', 0.55), 0.02, (0, 0, tw)); limb([pc(-0.08, 0.22, 0.46), pc(-0.20, 0.30, 0.95), pc(-0.34, 0.36, 1.35)], [0.016, 0.012, 0.007], plain('wire', '#161616', 0.5), 6, 3)
    if look == 2: [lathe(pc(-0.06, k * 0.20, 0.36), [(0, 0.0), (0, 0.105), (0.20, 0.105), (0.24, 0.07), (0.24, 0)], AR, 'Z', 18) for k in (-1,)]; lathe(pc(-0.06, -0.20, 0.61), [(0, 0.055), (0.01, 0.0)], glow('glow', '#2f9aff', '#c8ecff', 1.6), 'Z', 14)
    # helmet: shell, brim, side rails, visor, cloth band or crest
    hz = lambda x, y, z: hd + rot((x, y, z), -0.04); h = Body(); h.ball(hz(-0.02, 0, 0.04), (0.265, 0.225, 0.215)); h.ball(hz(-0.10, 0, -0.03), (0.20, 0.21, 0.19)); h.chain([hz(0.20 * math.cos(q) + 0.02, 0.215 * math.sin(q), 0.045) for q in (-1.2, -0.6, 0, 0.6, 1.2)], [0.05, 0.05, 0.055, 0.05, 0.05], '', 2); melt(h.pieces(), AR, 0.022, 3, 'helmet')
    limb([hz(0.215 * math.cos(q) + 0.015, 0.195 * math.sin(q), -0.055) for q in (-1.15, -0.6, 0, 0.6, 1.15)], [0.065, 0.078, 0.082, 0.078, 0.065], VS, 12, 4); f = Body(); f.ball(hz(0.10, 0, -0.16), (0.15, 0.13, 0.11)); melt(f.pieces(), GL if look else flesh('face', '#8a5f45'), 0.022, 2, 'jaw')
    for k in (1, -1): box(hz(-0.02, k * 0.228, 0.0), (0.18, 0.045, 0.09), plain('rail', '#24241f', 0.5), 0.015)
    if look == 0: limb([hz(0.262 * math.cos(q) - 0.02, 0.228 * math.sin(q), 0.055) for q in np.linspace(0.9, math.tau - 0.9, 11)], [0.026] * 11, WB, 8, 2); box(hz(-0.02, 0, 0.25), (0.10, 0.07, 0.03), WB, 0.01)
    if look: limb([hz(0.19, 0, 0.175), hz(0.0, 0, 0.245), hz(-0.20, 0, 0.18)], [0.026, 0.028, 0.024], MK, 8, 4); box(hz(0.20, 0, 0.17), (0.07, 0.09, 0.05), plain('mount', '#1d1e1f', 0.45), 0.012)
    return parts.OBJ
