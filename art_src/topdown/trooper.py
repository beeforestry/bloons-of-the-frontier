"""Troopers from above: the Frontier Marine in three looks. Frames 0-5 = one stride, 6 = standing and aiming. Own model, original work."""
from topcam import *
from parts import *
V = Vector; W, MID = 7.0, -0.5
def build(look, pose):
    reset(); walk = pose < 6; ph = pose / 6 * math.tau; st = math.sin(ph) if walk else 0.45; bob = 0.06 * abs(math.cos(ph)) if walk else 0
    A = paint('armour', *(('#9a9c5c', '#626538', '#f0eebc'), ('#8c9a66', '#56623e', '#eaf2c4'), ('#5b626c', '#343a43', '#c4d0de'))[look], rough=0.55, grime=0.4, wear=0.9, panel=0.7)
    U = paint('cloth', *(('#5f6238', '#3b3e22', '#a0a468'), ('#555a3a', '#343824', '#9aa070'), ('#383c42', '#212429', '#7c848e'))[look], rough=0.95, grime=0.4, wear=0.3); K = paint('gun', '#3c4046', '#212428', '#a8b0ba', rough=0.45, metal=0.3, grime=0.2, wear=0.9); P = paint('pack', *(('#6a5a38', '#443820', '#b8a470'), ('#4f5c40', '#303a28', '#a4b48c'), ('#2f3338', '#1a1d21', '#7a8490'))[look], rough=0.8, grime=0.4, wear=0.6)
    M = paint('mark', *(('#e8e2c8', '#b0a888', '#ffffff'), ('#2f86dc', '#174a86', '#a8d8ff'), ('#f08a1e', '#9a4a0a', '#ffd08a'))[look], rough=0.6, grime=0.2, wear=0.4); VZ = glow('glow', *(('#ff9a1e', '#ffe08a'), ('#ff9a1e', '#ffe08a'), ('#1e9aff', '#a8e4ff'))[look], 1.9)
    for s in (1, -1): # legs
        q = st * s; x = q * 0.80; up = 0.30 * max(0, math.cos(ph) * s) if walk else 0
        limb([(0.0, s * 0.32, 1.35 + bob), (x * 0.55 + 0.20 + up * 0.5, s * 0.46, 0.80 + up * 0.6), (x, s * 0.50, 0.24 + up)], [0.32, 0.27, 0.21], U); blob((x * 0.55 + 0.32 + up * 0.5, s * 0.47, 0.82 + up * 0.6), (0.20, 0.22, 0.24), A); box((x + 0.16, s * 0.52, 0.16 + up), (0.72, 0.36, 0.30), K, 0.09)
    tw = -0.42 + (0.10 * math.sin(ph) if walk else 0); S = lambda x, y, z: V((x * math.cos(tw) - y * math.sin(tw) + 0.08, x * math.sin(tw) + y * math.cos(tw), z + bob))
    blob(S(0, 0, 1.45), (0.44, 0.54, 0.40), U); blob(S(0.04, 0, 1.98), (0.50, 0.68, 0.54), A, (0, 0, tw)); 
    box(S(-0.62, 0, 2.05), (0.46, 0.92, 0.86), P, 0.10, (0, 0, tw)); box(S(-0.60, 0, 2.52), (0.36, 0.62, 0.16), A if look else P, 0.06, (0, 0, tw)); 
    limb([S(-0.62, -0.62, 2.46), S(-0.62, 0.62, 2.46)], [0.15, 0.15], paint('roll', '#a89868', '#6e6040', '#d8cca0', rough=0.95, grime=0.4, wear=0.3), 10, 1) if look == 0 else None
    if look: limb([S(-0.80, 0.36, 2.4), S(-0.98, 0.44, 3.35)], [0.035, 0.018], K, 6, 1)
    if look == 2: 
        for s in (1, -1): lathe(S(-0.62, s * 0.30, 2.40), [(0, 0.0), (0, 0.17), (0.28, 0.17), (0.32, 0.12), (0.32, 0)], A, 'Z', 12); lathe(S(-0.62, s * 0.30, 2.72), [(0, 0.10), (0.03, 0.0)], VZ, 'Z', 10)
    for s in (1, -1): # shoulder plates with the squad's colour
        c = S(0.06, s * 0.80, 2.34); blob(c, (0.38, 0.32, 0.25), A, (s * -0.4, 0, tw)); limb([S(-0.24, s * 0.96, 2.42), S(0.06, s * 1.04, 2.46), S(0.34, s * 0.94, 2.42)], [0.06, 0.065, 0.06], M, 6)
        if look == 2: blob(S(0.06, s * 0.74, 2.50), (0.26, 0.22, 0.16), A, (0, 0, tw))
    h = S(0.18, 0.04, 2.86); blob(h, (0.46, 0.41, 0.40), A); limb([h + V((-0.42, 0, 0.12)), h + V((0, 0, 0.40)), h + V((0.36, 0, 0.24))], [0.05, 0.085, 0.05], A if look < 2 else M, 6); limb([h + V((0.46 * math.cos(q), 0.42 * math.sin(q), 0.02)) for q in (-1.9, -1.2, 1.2, 1.9)][:2], [0.07, 0.07], K, 6, 1)
    limb([h + V((0.46 * math.cos(q), 0.42 * math.sin(q), 0.10)) for q in (-1.1, -0.5, 0, 0.5, 1.1)], [0.11, 0.15, 0.16, 0.15, 0.11], VZ, 8, 3); limb([h + V((0.32 * math.cos(q), 0.35 * math.sin(q), 0.30)) for q in (-1.3, -0.6, 0, 0.6, 1.3)], [0.07, 0.09, 0.10, 0.09, 0.07], A, 8, 3)
    # rifle: held across the chest, pointing where it looks
    g = lambda x, y, z: V((x, -0.42 + y, 2.12 + z + bob)); box(g(0.95, 0, 0), (0.95, 0.20, 0.28), K, 0.04); box(g(0.30, 0, -0.04), (0.50, 0.16, 0.24), K, 0.04); limb([g(1.3, 0, 0.03), g(2.15, 0, 0.03)], [0.065, 0.06], K, 8, 1, round_=False); limb([g(2.02, 0, 0.03), g(2.24, 0, 0.03)], [0.095, 0.095], K, 8, 1, round_=False); box(g(0.88, 0, 0.20), (0.46, 0.10, 0.13), K, 0.02); box(g(1.08, 0, -0.24), (0.18, 0.12, 0.30), K, 0.02)
    if look: box(g(0.88, 0, 0.29), (0.20, 0.13, 0.08), VZ if look == 2 else M, 0.01)
    for sh, e, w in ((S(0.06, -0.76, 2.18), V((0.34, -1.12, 1.86 + bob)), g(0.72, -0.04, -0.12)), (S(0.06, 0.76, 2.18), V((0.86, 0.52, 1.84 + bob)), g(1.45, 0.05, -0.06))):
        limb([sh, e, w], [0.24, 0.20, 0.16], U, 10, 4); limb([V(e).lerp(V(w), 0.2), V(e).lerp(V(w), 0.75)], [0.225, 0.20], A, 10, 1); blob(w, 0.17, K)
    return parts.OBJ
