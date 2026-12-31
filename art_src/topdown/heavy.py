"""The anti-tank trooper, after Rafa's own two pictures: a big man in thick olive and sand plate, closed helmet with a red visor and breathing hoses, a square pack,
a six-tube rocket launcher on the right shoulder and an AK with orange wood in the left hand. 0 olive, 1 desert sand with an orange band and spare rockets, 2 dark steel with a rocket rack and red lamps.
Poses 0-5 one stride, 6 the AK firing, 7 the rockets leaving. Original work."""
from human import *
from mathutils import Euler
from parts import _add
REAL = True; W, MID = 6.6, -0.45
KIT = [dict(ar='#9c9a78', dk='#73765a', ln='#a5977a', pk='#8b8768', wb='#7a6248', mk=None, vis='#b3140c'),
       dict(ar='#b89c6c', dk='#8f7850', ln='#a88f62', pk='#9c8458', wb='#5f4836', mk='#d8641c', vis='#c02a0c'),
       dict(ar='#5b615f', dk='#434848', ln='#646966', pk='#4d5352', wb='#38302a', mk='#c02a1a', vis='#d01c10')]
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
def helmet(m, k, A, D, WB):
    hz = m.hz; h = Body(); h.ball(hz(-0.02, 0, 0.05), (0.285, 0.245, 0.235)); h.ball(hz(-0.12, 0, -0.04), (0.215, 0.225, 0.21)); h.bone(hz(0.02, 0.215, -0.10), hz(0.17, 0.10, -0.20), 0.07, 0.06); h.bone(hz(0.02, -0.215, -0.10), hz(0.17, -0.10, -0.20), 0.07, 0.06); melt(h.pieces(), A, 0.021, 2, 'helmet')
    limb([hz(0.235 * math.cos(q) + 0.025, 0.215 * math.sin(q), 0.085) for q in np.linspace(-1.25, 1.25, 7)], [0.040, 0.050, 0.056, 0.058, 0.056, 0.050, 0.040], A, 10, 3) # brow
    limb([hz(0.225 * math.cos(q) + 0.02, 0.200 * math.sin(q), -0.015) for q in (-1.05, -0.55, 0, 0.55, 1.05)], [0.050, 0.064, 0.068, 0.064, 0.050], plain('visor', k['vis'], 0.07, 0.25, 1.0), 12, 4)
    f = Body(); f.bone(hz(0.20, 0.07, -0.13), hz(0.20, -0.07, -0.13), 0.085, 0.085); f.bone(hz(0.24, 0, -0.10), hz(0.23, 0, -0.24), 0.075, 0.065); melt(f.pieces(), A, 0.02, 2, 'helmet'); lathe(tuple(hz(0.30, 0, -0.185)), [(0, 0.0), (0.0, 0.058), (0.035, 0.050), (0.035, 0.0)], D, 'X', 14)
    for s in (1, -1):
        lathe(tuple(hz(-0.03, s * 0.245, 0.0)), [(0, 0.10), (0.03, 0.10), (0.045, 0.07), (0.045, 0.0)] if s > 0 else [(0, 0.10), (-0.03, 0.10), (-0.045, 0.07), (-0.045, 0.0)], D, 'Y', 16); H_ = [hz(0.25, s * 0.09, -0.21), hz(0.20, s * 0.22, -0.27), hz(0.02, s * 0.285, -0.25), hz(-0.16, s * 0.27, -0.16)]; P_, R_ = smoothed(H_, [0.036] * 4, 6); limb(P_, [0.040 if i % 2 else 0.030 for i in range(len(P_))], plain('hose', '#33332f', 0.55), 9, 1)
    limb([hz(0.20, 0, 0.18), hz(0.02, 0, 0.283), hz(-0.20, 0, 0.21)], [0.050, 0.058, 0.045], A, 8, 4); box(hz(0.22, 0, 0.165), (0.07, 0.12, 0.07), D, 0.015); [limb([hz(0.17, s * 0.13, 0.165), hz(-0.02, s * 0.155, 0.225), hz(-0.20, s * 0.135, 0.165)], [0.016, 0.020, 0.016], A, 6, 3) for s in (1, -1)]
def antitank(look, pose):
    k = KIT[look]; m = Man(min(pose, 6), tw=-0.10, lean=0.17, wide=1.24, stride=0.60, swing=0.04)
    A = paint('armour', k['ar'], '#33301f', '#d9d3b4', rough=0.52, grime=0.65, wear=0.8); B = paint('armour2', k['dk'], '#26261c', '#c4c0a4', rough=0.55, grime=0.7, wear=0.75); PK = paint('packplate', k['pk'], '#2a281c', '#c8c0a0', rough=0.6, grime=0.75, wear=0.7); D = plain('gunmetal', '#2a2b2d', 0.40, 0.6); WB = cloth('web', k['wb'], None, 0.35); SU = cloth('suit', '#2b2e36', None, 0.35, 5.0); GL = leather('glove', '#1b1c1f'); SL = plain('slot', '#0d0d0c', 0.9); MK = paint('mark', k['mk'], '#222', '#fff', grime=0.45, wear=0.7) if k['mk'] else None
    grip, lp, _ = launcher(m, k, look, pose); aim = pose >= 6; sw = m.s_ * 0.05; l = V((0.74 + sw, 0.60 * m.w * 0.82, 2.06 + m.bob)) if aim else V((0.56 + sw, 0.66, 1.80 + m.bob)); tl = 0.03 if aim else -0.42; yw = 0.0 if aim else -0.12 # the AK level when it shoots, muzzle low on the march
    g = lambda x, y, z: l + V((0.02, 0, 0.12)) + rot((x * math.cos(tl) - z * math.sin(tl), y, x * math.sin(tl) + z * math.cos(tl)), yw); ak(g, look)
    m.hands(grip + V((0, 0, -0.02)), l, GL, ((0.25, -0.9, -1.0), (-0.45, 1.0, -0.5))); limb([grip + V((0, 0, 0.16)), grip + V((-0.02, 0, -0.10))], [0.045, 0.045], D, 10, 1); m.suit(SU, 0.03)
    # legs: thigh plates with pouches, square knees, ribbed shins, heavy boots
    m.boots(B, 0.0)
    for s in (1, -1):
        hj, kn, ft, up = m.leg[s]; q = m.w; tq = (kn - hj).to_track_quat('-Z', 'X').to_euler(); sq = (ft - kn).to_track_quat('-Z', 'X').to_euler(); out = V((0, s, 0)); fw = V((1, 0, 0))
        box(hj.lerp(kn, 0.55) + out * 0.215 * q + fw * 0.03, (0.36, 0.10, 0.52), A, 0.035, tq); box(hj.lerp(kn, 0.50) + fw * 0.235 * q + out * 0.05, (0.09, 0.30, 0.44), A, 0.03, tq); box(hj.lerp(kn, 0.52) + out * 0.29 * q, (0.22, 0.09, 0.32), WB, 0.025, tq); limb([hj.lerp(kn, 0.86), hj.lerp(kn, 0.93)], [0.215 * q, 0.205 * q], WB, 14, 1, round_=False)
        box(kn + fw * 0.13 + V((0, 0, 0.02)), (0.17, 0.30 * q, 0.30), B, 0.05, (0, sq[1] * 0.6, 0)); box(kn + fw * 0.225 + V((0, 0, 0.06)), (0.03, 0.17, 0.05), SL, 0.01, (0, sq[1] * 0.6, 0))
        a, b = kn.lerp(ft, 0.24), kn.lerp(ft, 0.88); limb([a - fw * 0.01, a.lerp(b, 0.5) - fw * 0.025, b - fw * 0.03], [0.220 * q, 0.222 * q, 0.192 * q], B, 16, 3); box(a.lerp(b, 0.5) + fw * 0.17 * q, (0.10, 0.27, 0.54), A, 0.035, sq); [box(a.lerp(b, t) + fw * 0.225 * q, (0.03, 0.18, 0.035), SL, 0.008, sq) for t in (0.25, 0.42, 0.59)]; box(a.lerp(b, 0.45) + out * 0.205 * q, (0.17, 0.09, 0.26), WB, 0.02, sq)
        box(ft + V((0.09, s * 0.02, -0.03)), (0.54, 0.31, 0.15), B, 0.05, (0, 0.45 * up, 0)); box(ft + V((0.12, s * 0.02, 0.055)), (0.32, 0.27, 0.11), A, 0.04, (0, 0.22 + 0.45 * up, 0)); box(ft + V((0.09, s * 0.02, -0.125)), (0.64, 0.35, 0.08), plain('sole', '#2c2d2e', 0.8), 0.02, (0, 0.45 * up, 0))
    # belly, belt, chest
    m.vest(B, 0.98, 0.0); [box(m.C(0.33 - i * 0.012, 0, -0.10 - i * 0.115), (0.10, 0.44 - i * 0.04, 0.10), B, 0.03, (0, 0.12, m.tw)) for i in range(3)]; m.belt(WB, 0.060); box(m.hip + V((0.40, 0, 0.10)), (0.07, 0.17, 0.15), D, 0.02); box(m.hip + V((0.33, 0, -0.14)), (0.10, 0.27, 0.30), A, 0.04)
    for a in (0.55, 1.0, 1.55, 2.2, -0.55, -1.0, -1.55, -2.2, math.pi): d = V((math.cos(a), math.sin(a), 0)); box(m.hip + V((d.x * 0.40, d.y * 0.47, 0.08)), (0.11, 0.17, 0.19), WB, 0.03, (0, 0, a))
    for s in (1, -1): box(m.C(0.335, s * 0.175, 0.17), (0.17, 0.34, 0.40), A, 0.06, (0, -0.10, m.tw + s * 0.22)); lathe(tuple(m.C(0.425, s * 0.235, 0.25)), [(0, 0.075), (0.045, 0.075), (0.045, 0.045), (0.03, 0.04), (0.03, 0.0)], D, 'X', 16); [box(m.C(0.27, s * (0.30 + 0.09 * i), -0.085 + 0.045 * i), (0.14, 0.10, 0.17), WB, 0.025, (s * 0.35, 0, m.tw + s * (0.5 + 0.25 * i))) for i in range(3)]; limb([m.C(0.30, s * 0.27, 0.36), m.C(0.10, s * 0.29, 0.50), m.C(-0.18, s * 0.28, 0.46)], [0.075, 0.085, 0.075], WB, 10, 4)
    box(m.C(0.42, 0, 0.13), (0.04, 0.27, 0.30), B, 0.02, (0, -0.10, m.tw)); [box(m.C(0.445, 0, 0.03 + i * 0.065), (0.02, 0.24, 0.026), SL, 0.005, (0, -0.10, m.tw)) for i in range(4)]; box(m.C(0.36, 0, 0.37), (0.12, 0.34, 0.09), A, 0.03, (0, -0.25, m.tw)); limb([m.neck + V((0.23 * math.cos(q) - 0.02, 0.26 * math.sin(q), -0.06)) for q in np.linspace(0, math.tau, 13)], [0.065] * 13, B, 8, 2)
    # arms: great round shoulder plates with a rim and vents, boxy forearms
    z = (0.38, 0.32, 0.32)
    for s in (1, -1):
        sh, e, w = m.arm[s]; c = m.C(0.02, s * 0.56, 0.26); r = (s * -0.42, 0, m.tw); blob(c, z, A, r, n=30); blob(c + rot((0, s * 0.045, -0.13), m.tw), (z[0] * 0.92, z[1] * 0.96, z[2] * 0.88), B, (s * -0.55, 0, m.tw), n=28)
        ring = lambda f, h, n=15: [c + Euler(r).to_matrix() @ V((z[0] * f * math.cos(q), z[1] * f * math.sin(q), z[2] * h)) for q in np.linspace(0, math.tau, n)]; limb(ring(1.0, -0.05), [0.036] * 15, A, 8, 2); arc = [c + Euler(r).to_matrix() @ V((z[0] * 1.03 * math.cos(q), 0, z[2] * 1.03 * math.sin(q))) for q in np.linspace(0.05, math.pi - 0.05, 11)]; limb([p - V((0, s * 0.10, 0)) for p in arc], [0.034] * 11, MK or A, 8, 2)
        n_ = Euler(r).to_matrix() @ V((0, s * 0.94, 0.20)); [box(c + V((n_.x * z[0], n_.y * z[1], n_.z * z[2])) + V((0, s * 0.012, 0.085 - i * 0.055)), (0.26, 0.03, 0.026), SL, 0.006, (s * -0.30, 0, m.tw)) for i in range(4)]; lathe(tuple(c + rot((z[0] * 0.90, s * 0.10, -0.05), m.tw)), [(0, 0.065), (0.04, 0.065), (0.04, 0.0)], D, 'X', 14)
        q_ = (w - e).to_track_quat('X', 'Z').to_euler(); mid = e.lerp(w, 0.44); box(mid, (0.50, 0.40, 0.40), A if s > 0 else B, 0.10, q_); box(mid + V((0, s * 0.19, 0.03)), (0.34, 0.06, 0.22), B if s > 0 else A, 0.02, q_); limb([e.lerp(w, 0.80), e.lerp(w, 0.88)], [0.165, 0.160], WB, 12, 1, round_=False); blob(e, 0.175, B, n=18)
    helmet(m, k, A, D, WB)
    # the pack: square, bolted, round vents on top, a roll of cable underneath
    pc = lambda x, y, z_: m.C(-0.46 + x, y, 0.14 + z_); e = (0, 0.04, m.tw); box(pc(0, 0, 0.02), (0.40, 0.66, 0.74), PK, 0.07, e); box(pc(-0.20, 0, 0.12), (0.08, 0.46, 0.44), PK, 0.03, e); box(pc(-0.20, 0, -0.26), (0.08, 0.36, 0.20), PK, 0.03, e); [box(pc(-0.245, 0, 0.02 + i * 0.05), (0.02, 0.26, 0.022), SL, 0.005, e) for i in range(3)]; box(pc(-0.03, 0, 0.42), (0.30, 0.44, 0.08), PK, 0.03, e)
    for s in (1, -1): box(pc(0.02, s * 0.28, 0.32), (0.34, 0.20, 0.26), PK, 0.05, e); [lathe(tuple(pc(0.02, s * 0.385, 0.33)), [(0, r0), (s * 0.02, r0), (s * 0.02, r1), (0, r1)], D if r0 < 0.09 else PK, 'Y', 18) for r0, r1 in ((0.095, 0.07), (0.055, 0.0))]; lathe(tuple(pc(0.02, s * 0.32, -0.33)), [(0, 0.10), (s * 0.06, 0.10), (s * 0.06, 0.0)], PK, 'Y', 16)
    if look:
        RK = paint('rocket', '#8a8f86' if look == 1 else '#33383a', '#222', '#eee', grime=0.4, wear=0.5); WH = paint('warhead', ('', '#c8b890', '#a02418')[look], '#333', '#fff', grime=0.4, wear=0.4)
        for i in range(2 if look == 1 else 4): a = pc(-0.12, 0.30 - i * 0.165 if look == 2 else 0.20 - i * 0.18, -0.10); b = a + V((-0.10, 0, 0.72)); limb([a, b], [0.062, 0.062], RK, 12, 1, round_=False); limb([b, b + V((-0.018, 0, 0.13)), b + V((-0.03, 0, 0.21))], [0.066, 0.05, 0.0], WH, 12, 2, round_=False)
        look == 2 and [blob(pc(-0.10, s * 0.33, 0.47), (0.05, 0.05, 0.03), glow('glow', '#ff3a18', '#ffc0a0', 1.4), n=12) for s in (1, -1)]
        look == 1 and limb([pc(0.0, 0.34, 0.40), pc(-0.10, 0.40, 0.85), pc(-0.22, 0.44, 1.15)], [0.016, 0.012, 0.007], plain('wire', '#161616', 0.5), 6, 3)
def build(key, pose): fresh(); antitank(int(key.rsplit('_', 1)[1]), pose); return parts.OBJ
