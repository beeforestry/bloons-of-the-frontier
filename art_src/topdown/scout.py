"""The Dart Scout from above, in three looks (0 leather vest, 1 blue scarf and bandolier, 2 sun armour) and three poses (0 ready, 1 arm drawn back, 2 dart let go).
Own model: big head, ears, tail and the throwing arm are what tells a monkey apart from high up. Original work, no third-party meshes, textures or photos."""
from topcam import *
from parts import *
V = Vector
def rz(p, a): return V((p[0] * math.cos(a) - p[1] * math.sin(a), p[0] * math.sin(a) + p[1] * math.cos(a), p[2]))
def dart(at, d, shaft, tip, vane, L=1.25, r=0.05):
    d = V(d).normalized(); at = V(at); a, b = at - d * L * 0.45, at + d * L * 0.42; limb([a, b], [r, r], shaft, 8, 1); limb([b, b + d * L * 0.10, b + d * L * 0.30], [r * 2.3, r * 1.9, 0.0], tip, 8, 1, round_=False)
    s = d.cross(V((0, 0, 1))).normalized()
    for w in (s, d.cross(s)): leaf([a - d * 0.16, a + d * 0.02, a + d * 0.30], [w * 0.17, w * 0.17, w * 0.04], vane, 0.03)
def build(look, pose):
    reset()
    F = paint('fur', '#9a6a40', '#6a4427', '#d9a870', rough=0.95, grime=0.25, wear=0.35, scale=1.6); FD = paint('furdark', '#6f4a2e', '#45291a', '#a9774c', rough=0.95, grime=0.3, wear=0.3, scale=1.6)
    SK = paint('skin', '#e2b583', '#bd8757', '#ffe0b8', rough=0.8, blotch=0.2, grime=0.12, wear=0.3)
    LE = paint('leather', *(('#5b3a22', '#372012', '#a87444'), ('#4d3a2c', '#2c2019', '#a5825c'), ('#4a3c33', '#2a211c', '#9a8570'))[look], rough=0.7, grime=0.4, wear=0.9); BL = paint('blue', '#2f6fc0', '#1b4482', '#9cc8f6', rough=0.85, grime=0.2, wear=0.5)
    ST = paint('steel', '#98a4b2', '#5d6876', '#f4f8ff', rough=0.35, metal=0.35, panel=0.55, grime=0.5, wear=0.9); BR = paint('brass', '#e0a030', '#91601a', '#ffe79a', rough=0.4, metal=0.3, grime=0.3, wear=0.9)
    WD = paint('wood', '#c08a4a', '#80562a', '#f0c88c', rough=0.8, grime=0.2, wear=0.4); IR = paint('iron', '#8f98a3', '#59616c', '#f4f8ff', rough=0.35, metal=0.4, grime=0.2, wear=0.9); RD = paint('vane', ('#d8402c', '#2f7fe0', '#ffcf3a')[look], ('#8c2418', '#1c4c94', '#b67c14')[look], '#ffffff', rough=0.8, grime=0.1, wear=0.3)
    K = paint('dark', '#1f1a18', '#120e0d', '#4a403a', rough=0.5, grime=0.1, wear=0.2); GL = glow('glow', '#ff9a10', '#ffe27a', 2.2)
    tw = (-0.10, -0.62, 0.50)[pose]; lean = (0.10, -0.05, 0.30)[pose]                         # the shoulders turn with the throw; the body leans into it
    S = lambda x, y, z: rz((x, y, z), tw) + V((lean * z / 2.0, 0, 0))                         # a point on the turned upper body
    # legs: feet apart, one ahead, toes showing
    for s, x in ((1, 0.72), (-1, -0.42)):
        limb([(0.0, s * 0.34, 1.05), (x * 0.6 + 0.18, s * 0.80, 0.66), (x, s * 0.92, 0.16)], [0.36, 0.31, 0.22], FD); blob((x + 0.26, s * 0.98, 0.13), (0.46, 0.25, 0.15), SK, (0, 0, s * 0.22))
        if look: limb([(x * 0.62 + 0.17, s * 0.82, 0.58), (x, s * 0.92, 0.22)], [0.33, 0.28], LE if look == 1 else ST, 10, 1)
    # tail: a long curl behind it
    limb([(-0.42, 0.0, 0.95), (-0.95, 0.12, 0.62), (-1.45, 0.50, 0.55), (-1.62, 1.02, 0.72), (-1.30, 1.34, 0.86), (-0.98, 1.16, 0.92), (-1.10, 0.90, 0.94)], [0.17, 0.15, 0.14, 0.13, 0.12, 0.10, 0.07], F, 10, 5)
    # body
    blob((0.0, 0, 1.05), (0.56, 0.60, 0.50), FD); blob(S(0.02, 0, 1.62), (0.56, 0.72, 0.62), F if not look else LE, (0, 0, tw)); blob(S(0.30, 0, 1.55), (0.34, 0.46, 0.46), SK if look == 0 else LE, (0, 0, tw))
    if look < 2: # vest or leather coat over shoulders and back
        blob(S(-0.10, 0, 1.70), (0.56, 0.80, 0.58), LE, (0, 0, tw)); 
        for s in (1, -1): blob(S(0.02, s * 0.66, 1.98), (0.36, 0.32, 0.24), LE, (0, 0, tw))
        for s in (1, -1): limb([S(-0.42, s * 0.62, 2.03), S(0.0, s * 0.86, 2.10), S(0.36, s * 0.60, 1.98)], [0.05, 0.055, 0.05], WD if not look else BL, 6)
    if look == 0: # a quiver of darts on the back
        limb([S(-0.62, 0.42, 1.10), S(-0.74, -0.10, 2.10)], [0.20, 0.24], LE, 12, 1); 
        for q in (-0.10, 0.06, 0.20): d = V((-0.10, -0.42 + q, 1.0)); dart(S(-0.74 + q * 0.4, -0.12 + q * 0.5, 2.25), -d, WD, IR, RD, 0.9, 0.04)
    if look == 1: # bandolier across the back, scarf with two loose ends
        limb([S(0.42, 0.62, 1.95), S(-0.10, 0.34, 2.24), S(-0.52, -0.16, 2.02), S(-0.50, -0.62, 1.50)], [0.10, 0.10, 0.10, 0.09], BL, 8)
        for q in range(5): t = q / 4; limb([S(0.18 - 0.62 * t, 0.46 - 0.66 * t, 2.32 - 0.16 * t + 0.10 * math.sin(t * 3.1)), S(0.10 - 0.62 * t, 0.36 - 0.66 * t, 2.32 - 0.16 * t + 0.10 * math.sin(t * 3.1))], [0.085, 0.085], IR, 8, 1)
        limb([S(0.45 * math.cos(a), 0.52 * math.sin(a), 2.16) for a in (0, 1.05, 2.1, 3.14, 4.19, 5.24, 6.28)], [0.15] * 7, BL, 8, 3)
        for s, q in ((0.28, 0.0), (-0.16, 0.35)): leaf([S(-0.40, s, 2.16), S(-0.85, s * 1.5, 1.98), S(-1.25, s * 2.6 + q * 0.3, 1.86), S(-1.62, s * 2.4, 1.78)], [(0, .13, .03), (0, .17, -.03), (0.03, .18, .04), (0.04, .13, 0)], BL, 0.05)
    if look == 2: # steel and brass plate, a sun on the back that shines
        blob(S(-0.06, 0, 1.72), (0.64, 0.80, 0.60), ST, (0, 0, tw))
        for s in (1, -1): blob(S(0.0, s * 0.86, 2.02), (0.46, 0.40, 0.28), ST, (s * -0.35, 0, tw)); limb([S(-0.42, s * 0.92, 1.96), S(-0.30, s * 1.18, 1.94), S(0.05, s * 1.26, 1.92), S(0.36, s * 1.12, 1.95), S(0.44, s * 0.90, 1.99)], [0.055] * 5, BR, 6); blob(S(0.0, s * 0.86, 2.28), 0.10, BR)
        c = S(-0.52, 0, 2.10); blob(c, (0.24, 0.24, 0.12), GL, (0, -0.55, tw)); 
        for q in range(8): a = q / 8 * math.tau; d = V((math.cos(a) * 0.85, math.sin(a), 0.55 * math.cos(a))); d = rz(d, tw); spike(c + d * 0.26, c + d * 0.46, 0.075, BR)
        limb([S(0.40 * math.cos(a), 0.48 * math.sin(a), 2.16) for a in (0, 1.05, 2.1, 3.14, 4.19, 5.24, 6.28)], [0.09] * 7, BR, 8, 3)
    # head: broad skull, pale face, ears out to the sides
    h = V((0.34 + lean * 1.25, 0.0, 2.52)); a = tw * 0.25; HS = 1.14; TIP = 0.42; H = lambda x, y, z: h + rz((HS * (x * math.cos(TIP) - z * math.sin(TIP)), HS * y, HS * (x * math.sin(TIP) + z * math.cos(TIP))), a)
    blob(h, (0.70, 0.68, 0.62), F, (0, -TIP, a)); blob(H(-0.12, 0, 0.12), (0.62, 0.60, 0.56), FD, (0, -TIP, a)); blob(H(0.34, 0, -0.03), (0.40, 0.50, 0.41), SK, (0, -TIP, a)); blob(H(0.62, 0, -0.18), (0.34, 0.38, 0.25), SK, (0, -TIP, a))
    for s in (1, -1):
        blob(H(-0.02, s * 0.64, 0.06), (0.20, 0.30, 0.32), F, (0, 0, a)); blob(H(0.05, s * 0.68, 0.08), (0.16, 0.22, 0.25), SK, (0, 0, a))
        blob(H(0.58, s * 0.20, 0.14), (0.13, 0.13, 0.13), paint('white', '#ffffff', '#d8d8d8', '#ffffff', grime=0, wear=0, blotch=0), (0, 0, a)); blob(H(0.655, s * 0.19, 0.17), (0.07, 0.08, 0.085), K, (0, 0, a)); blob(H(0.86, s * 0.08, -0.12), (0.03, 0.035, 0.03), K)
        limb([H(0.52, s * 0.05, 0.32), H(0.55, s * 0.22, 0.36), H(0.44, s * 0.38, 0.28)], [0.06, 0.07, 0.05], FD, 6)
    if look == 0: 
        for q in (-0.14, 0.0, 0.14): limb([H(0.05, q, 0.55), H(-0.12, q * 1.8, 0.80), H(-0.34, q * 2.2, 0.82)], [0.10, 0.07, 0.0], FD, 6)
    if look == 1:
        limb([H(0.52 * math.cos(q), 0.56 * math.sin(q), 0.28 + 0.05 * math.cos(q)) for q in (0, 1.05, 2.1, 3.14, 4.19, 5.24, 6.28)], [0.10] * 7, BL, 8, 3); blob(H(-0.58, 0, 0.26), 0.13, BL)
        for s in (1, -1): leaf([H(-0.60, s * 0.04, 0.26), H(-0.86, s * 0.20, 0.20), H(-1.14, s * 0.26, 0.12)], [(0.03, .10, 0), (0.02, .13, 0), (0, .10, 0)], BL, 0.05)
    if look == 2:
        blob(H(-0.10, 0, 0.18), (0.66, 0.64, 0.56), ST, (0, -TIP, a)); limb([H(0.40, 0, 0.48), H(0.05, 0, 0.74), H(-0.36, 0, 0.66), H(-0.64, 0, 0.36)], [0.06, 0.10, 0.10, 0.05], BR, 8)
        limb([H(0.50 * math.cos(q) - 0.04, 0.57 * math.sin(q), 0.27) for q in (0, 1.05, 2.1, 3.14, 4.19, 5.24, 6.28)], [0.07] * 7, BR, 8, 3); blob(H(0.50, 0, 0.36), (0.07, 0.11, 0.11), GL)
    # arms (the right one, on the screen's lower side when it faces right, throws)
    hand = (S(1.18, -0.62, 1.62), S(-0.72, -1.12, 2.48), S(1.66, -0.40, 1.72))[pose]; elbow = (S(0.52, -1.16, 1.50), S(-0.02, -1.46, 2.16), S(0.92, -0.86, 1.86))[pose]
    lh = (S(0.92, 0.66, 1.30), S(1.30, 0.62, 1.90), S(0.10, 1.26, 1.30))[pose]; le = (S(0.40, 1.12, 1.42), S(0.62, 1.10, 1.84), S(-0.10, 1.12, 1.62))[pose]
    for sh, e, w in ((S(0.02, -0.72, 1.96), elbow, hand), (S(0.02, 0.72, 1.96), le, lh)):
        limb([sh, e, w], [0.25, 0.20, 0.17], F, 10, 5); blob(w + (w - e).normalized() * 0.10, 0.20, SK); d = (w - e).normalized()
        if look: limb([e.lerp(w, 0.35), e.lerp(w, 0.85)], [0.245, 0.225], (LE, ST)[look - 1], 10, 1); limb([e.lerp(w, 0.80), e.lerp(w, 0.90)], [0.25, 0.25], (BL, BR)[look - 1], 10, 1)
        if look == 2 and not (pose == 2 and w is hand):
            sd = d.cross(V((0, 0, 1))).normalized()
            for q in (-0.17, 0.0, 0.17): p = e.lerp(w, 0.62) + V((0, 0, 0.27 - abs(q) * 0.4)) + sd * q; limb([p - d * 0.24, p + d * 0.24, p + d * 0.46], [0.065, 0.065, 0.0], BR, 7, 1, round_=False)
    if pose < 2: dart(hand + V((0.12, 0, 0.12)), (rz((1, 0.18, 0.05), 0) if pose == 0 else V((1, 0.12, 0.10))), WD if look < 2 else BR, IR if look < 2 else GL, RD, 1.45, 0.06)
    return parts.OBJ
W, MID = 7.0, -0.5
