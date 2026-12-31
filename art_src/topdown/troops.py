"""Every trooper on foot but the Marines (trooper.py), in all their looks: drop troopers, Aegis, paladins, rangers, the Line Watch, the beekeeper. Poses 0-5 one stride, 6 ready, 7 the blow (melee and bows)."""
from human import *
import human
from trooper import rifle
from flora import leaves, leafmat, stem
from parts import _add
REAL = True; W, MID = 6.0, -0.45
SIZE = {}
def gunner(m, look, kind, yaw=0.10, gl=None):
    walk = m.walk; gx = V((0.50, -0.30 * m.w, 2.42 + m.bob - (0.10 if walk else -0.10))); tilt = -0.10 if walk else 0.0; yw = yaw if walk else 0.0; g = lambda x, y, z: gx + rot((x * math.cos(tilt), y, z + x * math.sin(tilt)), yw); kind(g, look); m.hands(g(-0.08, -0.02, -0.14), g(0.60, 0.03, -0.10), gl); return g
def shell_helmet(m, A, VS, mark=None, jaw='#22231f', back=1.0, crest=False):
    hz = m.hz; h = Body(); h.ball(hz(-0.02, 0, 0.04), (0.275, 0.235, 0.225)); h.ball(hz(-0.12, 0, -0.02), (0.21, 0.215, 0.20)); h.chain([hz(0.21 * math.cos(q) + 0.02, 0.225 * math.sin(q), 0.055) for q in (-1.2, -0.6, 0, 0.6, 1.2)], [0.05, 0.055, 0.06, 0.055, 0.05], '', 2); h.bone(hz(0.02, 0.21, -0.12), hz(0.20, 0.08, -0.17), 0.06, 0.055); h.bone(hz(0.02, -0.21, -0.12), hz(0.20, -0.08, -0.17), 0.06, 0.055); melt(h.pieces(), A, 0.022, 2, 'helmet')
    limb([hz(0.225 * math.cos(q) + 0.015, 0.205 * math.sin(q), -0.05) for q in (-1.15, -0.6, 0, 0.6, 1.15)], [0.068, 0.082, 0.088, 0.082, 0.068], VS, 12, 4)
    for k in (1, -1): box(hz(-0.03, k * 0.240, 0.0), (0.17, 0.045, 0.10), plain('rail', '#24241f', 0.5), 0.015); limb([hz(0.16, k * 0.10, 0.17), hz(-0.02, k * 0.13, 0.235), hz(-0.20, k * 0.12, 0.17)], [0.014, 0.018, 0.014], A, 6, 3)
    if mark: limb([hz(0.19, 0, 0.185), hz(0.0, 0, 0.252), hz(-0.21, 0, 0.185)], [0.026, 0.030, 0.024], mark, 8, 4)
def odst(look, pose):
    """Orbital drop troopers: black shock armour, jump pack; 1 blue visor and radio, 2 red visor and twin thrusters."""
    m = Man(pose, wide=1.06); A = paint('armour', ('#4a4d50', '#474d58', '#4e4a46')[look], '#1c1d1f', '#b8bcc0', rough=0.5, grime=0.45, wear=0.7); CL = cloth('cloth', '#33363a', (('#222427', 2.4),), 0.9, 5.0); GL = leather('glove', '#1d1f22'); VS = plain('visor', ('#5d666e', '#2f6ad0', '#c8321c')[look], 0.06, 0.5, 1.0); MK = paint('mark', ('#9aa0a4', '#2c6cc8', '#c43a1c')[look], '#222', '#fff', grime=0.4, wear=0.7); GM = plain('gunmetal', '#2b2d30', 0.42, 0.55)
    gunner(m, 1 if look < 2 else 2, rifle, gl=GL); m.suit(CL); m.boots(GL, 0.35); m.greaves(A, thigh=True); m.bracers(A); m.pauldrons(A, MK, (0.29, 0.25, 0.20)); m.vest(A); m.belt(GM); shell_helmet(m, A, VS, MK if look else None)
    for i in range(4): box(m.C(0.37, -0.27 + i * 0.18, -0.14), (0.10, 0.14, 0.20), GM, 0.03, (0, 0, m.tw))
    pc = lambda x, y, z: m.C(-0.42 + x, y, 0.10 + z); box(pc(0, 0, 0.02), (0.30, 0.56, 0.62), A, 0.07, (0, 0.05, m.tw)); box(pc(-0.05, 0, 0.34), (0.24, 0.34, 0.08), GM, 0.03, (0, 0, m.tw))
    for k in (1, -1):
        r = (0.11, 0.115, 0.14)[look]; a, b = pc(-0.10, k * 0.22, -0.34), pc(-0.08, k * 0.22, 0.34); limb([a, b], [r, r], A if look != 1 else GM, 16, 1); limb([b - V((0, 0, 0.03)), b + V((0, 0, 0.05))], [r * 0.7, r * 0.5], GM, 12, 1); limb([a, a - V((0.02, 0, 0.13))], [r * 0.75, r * 1.05], GM, 14, 1, round_=False)
        look == 2 and blob(b + V((0, 0, 0.055)), (r * 0.5, r * 0.5, 0.02), glow('glow', '#ff4a18', '#ffc070', 1.4))
    if look: limb([pc(0.0, 0.34, 0.30), pc(-0.12, 0.42, 0.85), pc(-0.26, 0.46, 1.2)], [0.016, 0.012, 0.007], plain('wire', '#161616', 0.5), 6, 3)
def spartan(look, pose):
    """The Aegis operative, a head taller: green power armour; 1 a hard light shield on the arm, 2 a beam cannon."""
    m = Man(pose, wide=1.20, stride=0.68); A = paint('armour', ('#5d6644', '#4f6058', '#5a5a40')[look], '#23281a', '#d6d2b4', rough=0.42, grime=0.4, wear=0.75); CL = plain('undersuit', '#1f2124', 0.7); GL = leather('glove', '#1d1f22'); VS = plain('visor', ('#d08a1c', '#d08a1c', '#2fb0d8')[look], 0.05, 0.7, 1.0); GD = gold('brass', '#b98a3a'); GM = plain('gunmetal', '#2b2d30', 0.42, 0.55); G = glow('glow', *(('#2f9aff', '#c8ecff') if look < 2 else ('#ff3a18', '#ffd0a0')), 1.6)
    def cannon(g, k):
        limb([g(-0.55, 0, 0.0), g(0.1, 0, 0.0), g(0.75, 0, 0.0), g(1.45, 0, 0.0)], [0.10, 0.145, 0.125, 0.12], A, 16, 1); limb([g(1.40, 0, 0), g(1.60, 0, 0)], [0.145, 0.145], GM, 16, 1, round_=False); blob(g(1.61, 0, 0), (0.03, 0.095, 0.095), G); [limb([g(x, 0, 0), g(x + 0.06, 0, 0)], [0.158, 0.158], GD, 16, 1, round_=False) for x in (0.15, 0.55, 0.95)]; box(g(0.2, 0, 0.17), (0.34, 0.09, 0.09), GM, 0.02)
    g = gunner(m, 1, cannon if look == 2 else rifle, gl=GL); m.suit(CL, 0.02); m.boots(A, 0.55); m.greaves(A, thigh=True); m.bracers(A, r=1.12); m.pauldrons(A, GD if look == 2 else None, (0.33, 0.28, 0.24), 3, GD if look else None); m.vest(A, 1.04, 0.0); m.belt(GM, 0.055); shell_helmet(m, A, VS)
    limb([m.hz(0.28, 0, 0.12), m.hz(0.05, 0, 0.29), m.hz(-0.22, 0, 0.20)], [0.03, 0.045, 0.03], A, 8, 4)
    box(m.C(-0.36, 0, 0.16), (0.22, 0.52, 0.52), A, 0.08, (0, 0.05, m.tw)); limb([m.C(-0.47, -0.16, 0.30), m.C(-0.47, 0.16, 0.30)], [0.05, 0.05], GM, 12, 1); blob(m.C(-0.48, 0, 0.10), (0.03, 0.07, 0.07), G, (0, 0, m.tw))
    if look == 1:
        c = m.arm[1][2] + V((0.24, 0.30, 0.10)); H = glow('hard', '#1a6ad8', '#a8dcff', 1.1); n = V((0.75, 0.62, 0.55)).normalized(); s = n.cross(V((0, 0, 1))).normalized(); u = s.cross(n); P = [s * math.cos(a) * r * 0.46 + u * math.sin(a) * r * 0.62 for a, r in zip(np.linspace(0, math.tau, 9)[:-1], (1, .8, 1.15, .8, 1, .8, 1.15, .8))]
        for i in range(8): limb([c + P[i], c + P[(i + 1) % 8]], [0.022, 0.022], H, 6, 1)
        bm = bmesh.new(); bm.faces.new([bm.verts.new(c + p) for p in P]); t = NT('pane'); al = t.math('ADD', t.math('MULTIPLY', t.ramp(t.noise(3, 3), 0.3, 0.7), 0.25), 0.30); mt = parts._MATS.setdefault('pane', t.done(lin('#6fb8f0'), 0.1, 0, alpha=al, coat=0.6)); _add(bm, 'pane', mt)
def helm(m, S, trim=None, plume=None, open_=False):
    hz = m.hz; h = Body(); h.ball(hz(-0.02, 0, 0.03), (0.235, 0.205, 0.235)); h.ball(hz(0.05, 0, -0.10), (0.19, 0.165, 0.17)); h.bone(hz(0.10, 0, 0.05), hz(0.235, 0, -0.10), 0.07, 0.055); melt(h.pieces(), S, 0.02, 2, 'helm'); D = plain('slit', '#0a0a0a', 0.9)
    for k in (1, -1): limb([hz(0.218, k * 0.04, 0.015), hz(0.165, k * 0.15, 0.02)], [0.020, 0.018], D, 6, 1)
    limb([hz(0.24, 0, -0.02), hz(0.10, 0, 0.23), hz(-0.12, 0, 0.245), hz(-0.24, 0, 0.09)], [0.018, 0.026, 0.026, 0.016], trim or S, 8, 4)
    if plume: fluff([hz(0.10, 0, 0.25), hz(-0.10, 0, 0.36), hz(-0.32, 0, 0.30), hz(-0.50, 0, 0.06)], plume, 0.17, 2600)
def paladin(look, pose):
    """Paladin captains: plate and hammer; 1 blue kite with a sun, 2 the same in white and gold, hammer alight."""
    m = Man(pose, tw=-0.15 if pose != 7 else 0.55, wide=1.10, lean=0.20 if pose != 7 else 0.42); S = steel('plate', '#8e959c', 0.36); GD = gold('brass', '#c0913f'); T = GD if look else S; BL = cloth('tabard', ('#2f456e', '#2f4a7a', '#e6dcc2')[look], None, 0.7, 5.0); GL = leather('glove', '#3a2c20'); sw = m.s_ * 0.10
    r = V((0.62 + sw, -0.62, 1.75)) if pose < 7 else V((1.12, -0.20, 2.02)); l = V((0.60 - sw, 0.50, 2.00)) if pose < 7 else V((0.30, 0.72, 2.0)); m.hands(r, l, GL); m.suit(CLT := cloth('gambeson', '#4a4036', None, 0.6)); m.boots(S, 0.6); m.greaves(S, thigh=True); m.bracers(S, r=1.1); m.pauldrons(S, None, (0.29, 0.245, 0.19), 3, GD if look else S); m.vest(S, 1.03, 0.0); m.belt(GL, 0.05); m.skirt(BL, 6, 0.75, 1.0); helm(m, S, T, (None, '#2a56b0', '#f0ece0')[look])
    o = m.C(-0.10, 0, 0.42); limb([m.neck + V((0.24 * math.cos(q) - 0.02, 0.26 * math.sin(q), -0.03)) for q in np.linspace(0, math.tau, 13)], [0.05] * 13, S, 8, 2)
    if look: m.cape(BL, 1.15, 0.42)
    G = glow('glow', '#ffb020', '#fff2c0', 2.2); d = (V((1.0, -0.35, 0.10)) if pose < 7 else V((1.0, 0.55, -0.25))).normalized(); limb([r - d * 0.42, r + d * 0.80], [0.034, 0.034], wood('haft', '#5d3f26'), 10, 1); hc = r + d * 0.86; e = d.to_track_quat('X', 'Z').to_euler(); box(hc, (0.26, 0.52, 0.27), S if look < 2 else G, 0.05, e); [box(hc + d.cross(V((0, 0, 1))).normalized() * k * 0.25, (0.30, 0.06, 0.31), T, 0.02, e) for k in (1, -1)]; blob(r - d * 0.44, 0.05, T, n=12)
    n = (V((0.80, 0.55, 0.42)) if pose < 7 else V((0.35, 0.9, 0.35))); c = l + V((0.16, 0.14, 0.02)); WD = wood('board', '#7a4f30')
    shield(c, n, (0, 0, 1), 0.46 if not look else 0.50, WD if not look else paint('blason', ('#2f456e', '#2f4a7a', '#e8e0c8')[look], '#16264a', '#cfd8ea', rough=0.5, grime=0.5, wear=0.7), T if look else S, S if not look else GD, bool(look), GD if look == 1 else G if look == 2 else None)
def bow(at, d, L, m, pull, WD):
    """A longbow held at `at`, arrow along d, string drawn back by pull."""
    d = V(d).normalized(); u = V((-d.y, d.x, 0)).normalized() * 0.75 + V((0, 0, 0.66)); u = (u - d * u.dot(d)).normalized(); P = [at + u * L * t - d * (0.34 * abs(t) ** 1.8 - 0.05) * L for t in np.linspace(-1, 1, 11)]; limb(P, [0.014, 0.022, 0.03, 0.034, 0.037, 0.042, 0.037, 0.034, 0.03, 0.022, 0.014], WD, 8, 2); nock = at - d * pull; ST = plain('string', '#d8d0bc', 0.7)
    limb([P[0], nock, P[-1]], [0.006, 0.006, 0.006], ST, 5, 1); tip = nock + d * 1.02; limb([nock, tip], [0.012, 0.012], wood('shaft', '#a9814f'), 6, 1, round_=False); s = d.cross(u); leaf([tip, tip + d * 0.05, tip + d * 0.16], [s * 0.012, s * 0.045, s * 0.002], steel('tip', '#a9b0b6', 0.25), 0.012)
    for j in range(3): w = u * math.cos(j * 2.09) + s * math.sin(j * 2.09); leaf([nock + d * 0.04 + w * 0.03, nock + d * 0.18 + w * 0.03], [w * 0.026, w * 0.02], plain('fletch', '#d9d2c4', 0.8), 0.006)
def collar(m, mat):
    """First person only: what the neck goes down into."""
    if human.FP: limb([m.neck + V((0.15 * math.cos(q), 0.15 * math.sin(q), -0.03 - 0.02 * math.cos(q))) for q in np.linspace(0, math.tau, 13)], [0.058] * 13, mat, 10, 3)
def ranger(look, pose):
    """Frontier rangers: 0 hooded cloak, 1 leather and quiver, 2 a green captain with a feathered tricorne. The bow is drawn at 6 and loosed at 7."""
    m = Man(pose, tw=-0.95 if pose > 5 else -0.45, lean=0.14, wide=0.94); LE = leather('jerkin', ('#5a3d28', '#5c4029', '#345238')[look], fold=0.5); GR = cloth('cloak', ('#4b5a34', '#6b5236', '#34593a')[look], None, 0.8, 4.0); CL = cloth('cloth', ('#4a4634', '#5c4c36', '#4a4a34')[look], None, 0.8, 5.0); GL = leather('glove', '#3a281a'); GD = gold('brass'); WD = wood('bow', '#6e4524') if look < 2 else gold('bowgold', '#b98a3a')
    if pose > 5: l = V((1.12, 0.10, 2.50 + m.bob)); r = l + V((-0.98 if pose == 6 else -0.62, -0.10 if pose == 6 else -0.30, 0.02)); m.hands(r, l, GL, ((-0.6, -1.0, 0.25), (0.2, 0.8, -0.8)))
    else: l = V((0.62 - m.s_ * 0.12, 0.42, 1.95)); r = V((0.35 + m.s_ * 0.16, -0.62, 1.62)); m.hands(r, l, GL)
    m.suit(CL); m.boots(GL, 0.62); m.vest(LE, 1.0, 0.05); m.belt(GL); m.bracers(LE, False); m.skirt(LE, 8, 0.42)
    for k in (1, -1): blob(m.C(0.02, k * 0.50, 0.30), (0.23, 0.20, 0.14), LE, (k * -0.55, 0, m.tw), n=20)
    if pose > 5: bow(l + V((0.06, 0, 0)), (1, 0, 0.0), 0.86, WD, 1.0 if pose == 6 else 0.16, WD)
    else: d = V((0.85, 0.5, 0.0)).normalized(); P = [l + d * t * 0.86 + V((0, 0, 0.10 - 0.26 * abs(t) ** 1.8)) for t in np.linspace(-1, 1, 11)]; limb(P, [0.014, 0.022, 0.03, 0.034, 0.037, 0.042, 0.037, 0.034, 0.03, 0.022, 0.014], WD, 8, 2); limb([P[0], P[-1]], [0.006, 0.006], plain('string', '#d8d0bc', 0.7), 5, 1)
    quiver(m.C(-0.40, 0.18, -0.42), m.C(-0.34, -0.24, 0.36), LE if look < 2 else GL, band=('#5a6a3a', '#7a2a20', '#d8c070')[look])
    if look == 0:
        m.cape(GR, 1.25, 0.52); m.face(hair_='#3a2a1c', beard='#4a3524', who='ranger'); collar(m, GR); h = Body(); h.ball(m.hz(-0.07, 0, 0.07), (0.25, 0.235, 0.235)); h.chain([m.hz(0.10, 0.20, -0.08), m.hz(0.12, 0.13, 0.17), m.hz(0.14, 0, 0.25), m.hz(0.12, -0.13, 0.17), m.hz(0.10, -0.20, -0.08)], [0.045] * 5); h.bone(m.hz(-0.25, 0, 0.05), m.hz(-0.38, 0, -0.10), 0.14, 0.09); melt(h.pieces(), GR, 0.022, 3, 'hood', keep=lambda p: not (p.x > m.hd.x + 0.05 and abs(p.y - m.hd.y) < 0.135 and p.z < m.hd.z + 0.16), disp=0.04)
    elif look == 1: m.face(hair_='#3a2618', beard='#3a2618', who='ranger'); limb([m.neck + V((0.17 * math.cos(q), 0.18 * math.sin(q), -0.02)) for q in np.linspace(0, math.tau, 9)], [0.07] * 9, GR, 8, 3)
    else: m.cape(GR, 1.2, 0.50); m.face(hair_='#7a5a34', who='ranger'); collar(m, GR); hat(m.hz(0, 0, 0.12), 0.40, cloth('felt', '#35533a', None, 0.4), tri=True, band=GD, plume='#e8e2cc'); [blob(m.C(0.02, k * 0.52, 0.36), (0.13, 0.13, 0.05), GD, (k * -0.5, 0, 0)) for k in (1, -1)]
def musket(g, fancy):
    WD = wood('stock', '#6a4024' if not fancy else '#5a3018'); S = steel('barrel', '#8a9094', 0.3) if not fancy else gold('brass', '#c89a44'); P = [(-0.62, -0.10), (-0.30, -0.04), (0.05, 0.0), (0.55, 0.02), (1.05, 0.03)]; limb([g(x, 0, z) for x, z in P], [0.085, 0.060, 0.050, 0.042, 0.034], WD, 10, 3); limb([g(0.02, 0, 0.065), g(1.42, 0, 0.065)], [0.032, 0.028], S, 10, 1, round_=False); [limb([g(x, 0, 0.05), g(x + 0.05, 0, 0.05)], [0.052, 0.052], gold('brass', '#c89a44'), 10, 1, round_=False) for x in (0.45, 0.80, 1.02)]; box(g(0.02, -0.05, 0.06), (0.16, 0.05, 0.09), S, 0.015); limb([g(-0.02, -0.06, 0.10), g(-0.08, -0.06, 0.18)], [0.018, 0.012], S, 6, 1); fancy and limb([g(1.40, 0, 0.065), g(1.50, 0, 0.065)], [0.034, 0.060], S, 14, 1, round_=False)
def line_watch(look, pose):
    """The Line Watch: 0 militia with a round shield, 1 a knight, 2 a musketeer, 3 the captain in blue and gold."""
    gun = look > 1; hit = pose == 7 and not gun; m = Man(pose, tw=(-0.50 if gun else -0.10) if not hit else 0.55, lean=0.18 if not hit else 0.36, wide=(1.0, 1.06, 0.96, 0.98)[look]); LE = leather('jerkin', '#61452c', fold=0.5); S = steel('plate', '#8e959c', 0.36); GD = gold('brass'); GL = leather('glove', '#3a281a'); BL = cloth('coat', ('#5c4a34', '#3a3c40', '#38465f', '#2c3f68')[look], None, 0.8, 4.5); CL = cloth('cloth', ('#5a4a36', '#3c3630', '#4a3a2a', '#2a2c34')[look], None, 0.8, 5.0)
    if gun:
        gunner(m, 0, lambda g, k: musket(g, look == 3), gl=GL); m.suit(BL); m.boots(GL, 0.66); m.vest(LE if look == 2 else BL, 1.0, 0.04); m.belt(GL, 0.05); m.skirt(BL, 8, 0.62, 1.2); limb([m.C(0.32, 0.30, -0.10), m.C(0.10, 0.10, 0.46), m.C(-0.32, -0.22, 0.20), m.C(-0.30, -0.36, -0.25)], [0.045] * 4, GL if look == 2 else GD, 8, 4); m.face(hair_='#33241a' if look == 2 else '#5a3a22', beard='#33241a', who='musketeer', style='goatee')
        hat(m.hz(0, 0, 0.12), 0.46 if look == 2 else 0.44, leather('felt', '#4a3322', fold=0.6) if look == 2 else cloth('felt', '#1f2f58', None, 0.4), tri=look == 3, band=GL if look == 2 else GD, plume='#b03a2a' if look == 2 else '#f2eee2', curl=0.10)
        for k in (1, -1): blob(m.C(0.02, k * 0.50, 0.32), (0.22, 0.19, 0.12), LE if look == 2 else GD, (k * -0.55, 0, m.tw), n=20); w, e = m.arm[k][2], m.arm[k][1]; limb([w.lerp(e, 0.12), w.lerp(e, 0.36)], [0.135, 0.165], LE if look == 2 else GD, 14, 1)
        collar(m, BL)
        if look == 3: m.cape(cloth('cape', '#7a1f22', None, 0.8), 0.95, 0.42)
        return
    r = V((0.66 + m.s_ * 0.10, -0.60, 1.72)) if not hit else V((1.15, -0.15, 2.0)); l = V((0.62 - m.s_ * 0.08, 0.50, 1.98)) if not hit else V((0.28, 0.70, 2.0)); m.hands(r, l, GL); m.suit(CL if look == 0 else cloth('mail', '#6a6e72', None, 0.3, 20.0)); m.boots(GL if not look else S, 0.62); m.vest(LE if not look else S, 1.02, 0.05 if not look else 0); m.belt(GL, 0.05); m.skirt(LE if not look else BL, 8, 0.45); m.bracers(LE if not look else S)
    if look: m.greaves(S, thigh=True); m.pauldrons(S, None, (0.29, 0.25, 0.21), 3, S); helm(m, S)
    else:
        for k in (1, -1): blob(m.C(0.02, k * 0.50, 0.30), (0.24, 0.21, 0.14), LE, (k * -0.55, 0, m.tw), n=20)
        m.face(hair_='#5a3a22', beard='#5a3a22', who='musketeer'); collar(m, CL); hat(m.hz(-0.01, 0, 0.09), 0.295, S, crown=(0.205, 0.185), curl=-0.03)
    d = V((1, -0.25, 0.12)) if not hit else V((1, 0.7, -0.15)); blade(r, d, 1.12, steel('blade', '#c4cacf', 0.22), GD); n = V((0.80, 0.55, 0.42)) if not hit else V((0.35, 0.9, 0.35)); shield(l + V((0.16, 0.14, 0.02)), n, (0, 0, 1), 0.47, wood('board', '#7a4f30') if not look else paint('blason', '#2f4f8c', '#16264a', '#cfd8ea', rough=0.5, grime=0.5, wear=0.7), S, S if not look else None, bool(look))
def apiarist(look, pose):
    """The futuristic beekeeper: a pale sealed suit, a mesh helmet, a smoker in the hand and tanks on the back."""
    m = Man(pose, tw=-0.12, lean=0.16, wide=1.04, swing=0.16); SU = cloth('suit', '#c2baa6', (('#a89f8a', 2.0),), 0.9, 5.0); A = paint('armour', '#a8a493', '#4a483e', '#efeadb', rough=0.5, grime=0.6, wear=0.6); GL = leather('glove', '#55402a'); GM = plain('gunmetal', '#3a3d40', 0.42, 0.5); s = m.s_
    r = V((0.55 - 0.36 * s, -0.62, 1.70)) if pose < 6 else V((1.05, -0.35, 2.15)); l = V((0.40 + 0.36 * s, 0.62, 1.62)); m.hands(r, l, GL, sleeve=1.12); m.suit(SU, 0.09); m.boots(GL, 0.40); m.vest(A, 0.98, 0.02); m.belt(GL, 0.05); m.greaves(A); m.bracers(A); m.pauldrons(A, None, (0.24, 0.20, 0.16), 1)
    h = Body(); h.ball(m.hz(-0.02, 0, 0.03), (0.32, 0.29, 0.28)); melt(h.pieces(), A, 0.024, 2, 'helmet'); blob(m.hz(0.10, 0, -0.01), (0.235, 0.235, 0.21), plain('glass', '#1a1d20', 0.08, 0.2, 1.0), n=24); [limb([m.hz(0.10 + 0.24 * math.cos(a), 0.245 * math.sin(a), 0.10 * (q - 1)) for a in np.linspace(-1.3, 1.3, 7)], [0.013] * 7, GM, 6, 2) for q in (0, 1, 2)]; limb([m.hz(-0.05 + 0.30 * math.cos(a), 0.30 * math.sin(a), -0.17) for a in np.linspace(0, math.tau, 13)], [0.045] * 13, GM, 8, 2); limb([m.hz(0.16, 0, 0.24), m.hz(-0.1, 0, 0.31), m.hz(-0.28, 0, 0.18)], [0.02, 0.03, 0.02], A, 8, 3)
    box(m.C(-0.42, 0, 0.10), (0.28, 0.50, 0.66), A, 0.06, (0, 0, m.tw)); G = glow('glow', '#ffae20', '#ffe9a0', 1.6)
    for k in (1, -1): a, b = m.C(-0.52, k * 0.20, -0.20), m.C(-0.52, k * 0.20, 0.44); limb([a, b], [0.125, 0.125], GM if k > 0 else A, 16, 1); blob(b + V((0, 0, 0.10)), (0.05, 0.05, 0.05), G, n=12); limb([m.C(-0.42, k * 0.30, 0.38), m.C(-0.15, k * 0.38, 0.50), m.C(0.12, k * 0.22, 0.42)], [0.03] * 3, GM, 8, 4)
    c = r + V((0.22, 0, -0.02)); limb([c - V((0.12, 0, 0)), c + V((0.16, 0, 0))], [0.12, 0.12], GM, 16, 1); limb([c + V((0.16, 0, 0)), c + V((0.28, 0, 0.06)), c + V((0.42, 0, 0.12))], [0.10, 0.06, 0.045], steel('tip', '#a9b0b6', 0.25), 12, 2, round_=False); blob(c + V((0.02, 0, 0.12)), (0.07, 0.05, 0.03), G)
def farmhand(look, pose):
    """The Sprout Farmhand: a walking bush with a basket; 0 a straw hat, 1 a hard hat, orange vest and a wrench."""
    st = math.sin(pose / 6 * math.tau) if pose < 6 else 0; up = [max(0, math.cos(pose / 6 * math.tau) * k) * 0.22 if pose < 6 else 0 for k in (1, -1)]; RT = stem('root', '#7a5c3a', 1.4); bob = 0.04 * abs(st); R = np.random.default_rng(4)
    for i, k in enumerate((1, -1)):
        x = st * k * 0.40; limb([(0, k * 0.26, 0.95), (x * 0.6 + 0.10, k * 0.32, 0.55 + up[i] * 0.5), (x, k * 0.32, 0.12 + up[i])], [0.17, 0.13, 0.11], RT, 10, 4); [limb([(x, k * 0.32, 0.12 + up[i]), (x + 0.20, k * 0.32 + q * 0.10, 0.10 + up[i]), (x + 0.36, k * 0.32 + q * 0.18, 0.02 + up[i])], [0.075, 0.055, 0.0], RT, 8, 3) for q in (-1, 0, 1)]
        h = V((0.42 - st * k * 0.25, k * 0.86, 1.05 + bob)) if k > 0 or pose != 6 else V((0.80, -0.55, 1.45)); limb([(0.05, k * 0.52, 1.75 + bob), (0.12, k * 0.92, 1.35 + bob), h], [0.12, 0.10, 0.085], RT, 10, 4); [limb([h, h + V((0.14, q * 0.07, -0.05)), h + V((0.20, q * 0.10, -0.16))], [0.045, 0.036, 0.02], RT, 7, 3) for q in (-1, 0, 1)]
        if look and k < 0: W_ = steel('wrench', '#8c9298', 0.3); limb([h - V((0.10, 0, 0)), h + V((0.62, 0, 0.10))], [0.04, 0.045], W_, 8, 1); [limb([h + V((0.62, 0, 0.10)), h + V((0.74, q * 0.10, 0.12)), h + V((0.88, q * 0.07, 0.14))], [0.05, 0.05, 0.035], W_, 8, 2) for q in (-1, 1)]
    blob((0, 0, 1.45 + bob), (0.50, 0.56, 0.72), stem('core', '#33481c'), n=20); L = []
    for i in range(420):
        n = V(R.normal(size=3)).normalized(); p = V((n.x * 0.50, n.y * 0.57, 1.45 + bob + min(n.z, 0.62) * 0.74)); L.append((p, n * 0.55 + V((0, 0, -0.75 if n.z < 0.5 else -0.35)) + V(R.normal(0, 0.15, 3)), n, R.uniform(0.24, 0.40), 0.20, 0.5, ('#5f8a2c', '#4a7226', '#7a9c38', '#3c5f20')[i % 4], 0.25))
    leaves(L); BK = wood('wicker', '#a37a42'); c = V((-0.62, 0.30, 1.35 + bob)); 
    for i in range(9): z = -0.34 + i * 0.085; rr = 0.27 + 0.10 * (i / 8); limb([c + V((rr * math.cos(a), rr * math.sin(a), z + 0.018 * math.sin(a * 9 + i * math.pi))) for a in np.linspace(0, math.tau, 37)], [0.045] * 37, BK, 6, 1)
    limb([c + V((0.38 * math.cos(a), 0.38 * math.sin(a), 0.38)) for a in np.linspace(0, math.tau, 17)], [0.05] * 17, leather('rim', '#5a3c20'), 8, 2); leaves([(c + V((R.uniform(-.2, .2), R.uniform(-.2, .2), 0.25)), V(R.normal(size=3)) + V((0, 0, 1.0)), (0, 0, 1), 0.34, 0.20, 0.9, ('#6f9a34', '#8db04a')[i % 2], 0.25) for i in range(46)]); limb([(-0.40, 0.45, 1.95 + bob), (0.05, 0.40, 2.05 + bob), (0.42, 0.05, 1.60 + bob)], [0.045] * 3, leather('rim', '#5a3c20'), 8, 4); hd = V((0.08, 0, 2.12 + bob))
    if look == 0:
        ST = NT('straw'); b = lin('#c49a4e'); X, Y, Z = ST.sep.outputs; rad = ST.math('SQRT', ST.math('ADD', ST.math('POWER', ST.math('SUBTRACT', X, 0.08), 2.0), ST.math('POWER', Y, 2.0))); w = ST.math('ABSOLUTE', ST.math('SINE', ST.math('MULTIPLY', rad, 62.0))); q = ST.mix(ST.ramp(w, 0.0, 0.6), dk(b, 0.35), b); q = ST.mix(ST.math('MULTIPLY', ST.ramp(ST.noise(16, 4, 0.7), 0.4, 0.7), 0.5), q, dk(b, 0.5)); hat(hd, 0.74, ST.done(q, 0.75, 0, [(w, 0.8, 0.03)]), crown=(0.29, 0.24), curl=-0.05, band=leather('rim', '#5a3c20')); leaves([(hd + V((0, 0, 0.24)), V((0.7, k * 0.8, 0.6)), (0, 0, 1), 0.42, 0.28, 1.0, '#7fae3c', 0.3) for k in (1, -1)])
    else:
        Y_ = paint('hardhat', '#e8a80c', '#8a5a08', '#fff0b0', rough=0.35, grime=0.18, wear=0.3); blob(hd + V((0, 0, 0.06)), (0.40, 0.36, 0.30), Y_, n=30); limb([hd + V((0.44 * math.cos(a) + 0.05, 0.38 * math.sin(a), -0.01)) for a in np.linspace(0, math.tau, 25)], [0.035] * 25, Y_, 8, 1); limb([hd + V((0.36, 0, 0.16)), hd + V((0, 0, 0.375)), hd + V((-0.36, 0, 0.16))], [0.035, 0.045, 0.035], Y_, 8, 5)
        OV = cloth('hivis', '#d8641c', None, 0.6); RS = plain('reflect', '#d8dcd0', 0.3); b = Body(); b.ball((0, 0, 1.55 + bob), (0.56, 0.62, 0.50)); melt(b.pieces(), OV, 0.035, 3, 'vest', keep=lambda p: p.z < 1.95 + bob and abs(p.y) > 0.16 or p.x < -0.1, thick=0.02, disp=0.05); [limb([(0.58 * math.cos(a), 0.64 * math.sin(a), 1.62 + bob) for a in np.linspace(s0, s0 + 2.2, 9)], [0.045] * 9, RS, 6, 2) for s0 in (0.4, 3.7)]
def build(key, pose):
    fresh(); n, l = key.rsplit('_', 1) if key[-1].isdigit() else (key, 0); globals()[n](int(l), pose); return parts.OBJ
