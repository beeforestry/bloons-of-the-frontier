"""Hive bugs from above. 0 = Scavenger (eight legs, frames = one stride), 1 = Hive Gargoyle (a flying wasp, frames = one wing beat).
Own models. Original work, no third-party meshes, textures or photos."""
from topcam import *
from parts import *
V = Vector; W, MID = 4.6, -0.2
SIZE = {0: (4.6, -0.25), 1: (6.0, -0.2)}
def scavenger(k):
    C = paint('chitin', '#cf6428', '#87340f', '#ffc07a', rough=0.5, grime=0.5, wear=0.95, scale=1.4); D = paint('chitindark', '#7c3012', '#43170a', '#e08a4c', rough=0.5, grime=0.5, wear=0.9); B = paint('bone', '#e6c08a', '#a8743c', '#fff0cc', rough=0.5, grime=0.3, wear=0.8); G = glow('glow', '#ff7a00', '#ffe07a', 2.4)
    for i in range(4): # four pairs; neighbours step in turn
        x0 = 0.42 - i * 0.30; fan = (0.95, 0.30, -0.35, -1.0)[i]
        for s in (1, -1):
            ph = (k / 6 + (0.5 if (i + (s > 0)) % 2 else 0)) % 1; sw = math.cos(ph * math.tau) * 0.30; up = max(0, math.sin(ph * math.tau)) * 0.30
            hip = (x0, s * 0.34, 0.62); knee = (x0 + fan * 0.42 + sw * 0.5, s * 0.98, 1.18 + up * 0.5); foot = (x0 + fan * 0.78 + sw, s * (1.62 - abs(fan) * 0.22), 0.02 + up)
            limb([hip, knee], [0.12, 0.095], D, 8, 1); limb([knee, foot], [0.10, 0.0], C, 8, 1, round_=False); blob(knee, 0.115, C, n=8); spike(knee, V(knee) + V((-0.05, s * 0.12, 0.26)), 0.06, B, 6)
    bob = 0.04 * math.sin(k / 6 * math.tau * 2)
    blob((-0.62, 0, 0.74 + bob), (0.78, 0.62, 0.46), C); blob((0.18, 0, 0.72 + bob), (0.50, 0.46, 0.38), C); blob((0.74, 0, 0.62 + bob), (0.34, 0.32, 0.25), D)
    for x, r in ((-1.10, 0.42), (-0.78, 0.56), (-0.44, 0.60), (-0.10, 0.53), (0.24, 0.44)): # plates over the back, one over the next
        limb([(x - 0.05, r * math.sin(a), 0.74 + bob + 0.50 * (r / 0.6) ** 0.5 * math.cos(a)) for a in (-1.35, -0.7, 0, 0.7, 1.35)], [0.055, 0.075, 0.085, 0.075, 0.055], D, 8, 3)
    for x, y, h in ((-1.0, 0.0, .40), (-0.62, 0.0, .52), (-0.24, 0.0, .48), (0.14, 0.0, .40), (0.36, 0.20, .26), (0.36, -0.20, .26), (-0.82, 0.32, .36), (-0.42, 0.38, .40), (0.0, 0.32, .32), (-0.82, -0.32, .36), (-0.42, -0.38, .40), (0.0, -0.32, .32)):
        z = 0.74 + 0.44 * math.sqrt(max(0.05, 1 - (y / 0.62) ** 2 - ((x + 0.45) / 1.0) ** 2)); spike((x, y, z + bob - 0.05), (x - 0.16, y * 1.35, z + h + bob), 0.095, B if not y else C, 7)
    for s in (1, -1): limb([(0.92, s * 0.18, 0.56 + bob), (1.26, s * 0.34, 0.52 + bob), (1.44, s * 0.08, 0.48 + bob)], [0.10, 0.085, 0.0], B, 8, 4, round_=False); blob((0.92, s * 0.17, 0.80 + bob), (0.085, 0.075, 0.075), G); limb([(0.86, s * 0.1, 0.82), (1.2, s * 0.42, 1.0), (1.55, s * 0.62, 0.86)], [0.035, 0.028, 0.0], D, 6, 4)
def wasp(k):
    O = paint('orange', '#f08a1e', '#b04a0c', '#ffd890', rough=0.45, grime=0.3, wear=0.8, scale=1.3); K = paint('black', '#3a211a', '#1c0f0c', '#b0602c', rough=0.4, grime=0.2, wear=0.9); R = paint('red', '#b23a16', '#6e1c0a', '#ff9a54', rough=0.45, grime=0.4, wear=0.8); G = glow('glow', '#ff5a00', '#ffd060', 1.8); E = paint('eye', '#151016', '#0a070a', '#6a5a7a', rough=0.15, grime=0, wear=0.3)
    seg = [(-0.30, 0.20, 0.0), (-0.62, 0.36, 0.02), (-0.96, 0.42, 0.02), (-1.30, 0.38, -0.04), (-1.62, 0.30, -0.14), (-1.90, 0.19, -0.28)]
    for i, (x, r, z) in enumerate(seg): blob((x, 0, z), (0.27, r, r * 0.9), O if i % 2 else K); 
    for i, (x, r, z) in enumerate(seg[1:5]): limb([(x - 0.13, r * 0.97 * math.sin(a), z + r * 0.92 * math.cos(a)) for a in (-1.4, -0.7, 0, 0.7, 1.4)], [0.035] * 5, R, 6, 3)
    limb([(-2.0, 0, -0.32), (-2.40, 0, -0.55)], [0.09, 0.0], K, 8, 1, round_=False)
    blob((0.08, 0, 0.06), (0.44, 0.40, 0.38), K); blob((0.10, 0, 0.20), (0.32, 0.25, 0.30), R); blob((0.70, 0, 0.02), (0.31, 0.40, 0.29), O)
    for s in (1, -1):
        blob((0.76, s * 0.29, 0.08), (0.24, 0.17, 0.22), E); limb([(0.92, s * 0.10, 0.16), (1.30, s * 0.34, 0.34), (1.72, s * 0.40, 0.20)], [0.045, 0.035, 0.015], R, 6, 4); limb([(0.95, s * 0.10, -0.08), (1.14, s * 0.12, -0.16), (1.16, 0.0, -0.18)], [0.07, 0.055, 0.0], K, 6, 3, round_=False)
        for i, x in enumerate((0.30, 0.05, -0.18)): limb([(x, s * 0.26, -0.18), (x + 0.20 - i * 0.22, s * 0.66, -0.36), (x + 0.12 - i * 0.40, s * 0.86, -0.78)], [0.06, 0.05, 0.02], K, 6, 3)
    a = (0.62, 0.22, -0.30, 0.10)[k]; wm = wing()
    for s in (1, -1):
        for L, w, sweep, da, x in ((2.35, 0.40, 0.42, 0.0, 0.18), (1.55, 0.30, 0.95, -0.12, -0.10)):
            d = V((-math.sin(sweep), s * math.cos(sweep), 0)); up = V((0, 0, 1)); b = a + da; d = d * math.cos(b) + up * math.sin(b); fw = V((math.cos(sweep), s * math.sin(sweep), 0)); r0 = V((x, s * 0.22, 0.28))
            P = [r0 + d * L * t for t in (0.0, 0.10, 0.28, 0.5, 0.72, 0.9, 1.0)]; WD_ = [fw * w * q for q in (0.10, 0.35, 0.72, 0.98, 1.0, 0.70, 0.18)]; leaf([p - fw * w * 0.35 * t for p, t in zip(P, (0, .1, .28, .5, .72, .9, 1))], WD_, wm, 0.02, 'wing')
            limb([p + q - fw * w * 0.35 * t for p, q, t in zip(P, WD_, (0, .1, .28, .5, .72, .9, 1))], [0.045, 0.045, 0.04, 0.035, 0.03, 0.025, 0.02], R, 6, 2)
            for f in (0.3, -0.35): limb([r0 + d * L * 0.05, P[3] + WD_[3] * f - fw * w * 0.17, P[5] + WD_[5] * f * 1.5 - fw * w * 0.3], [0.025, 0.018, 0.012], R, 5, 3)
def wing():
    m = bpy.data.materials.new('wing'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = lin('#fff0d0'); b.inputs['Roughness'].default_value = 0.35; b.inputs['Alpha'].default_value = 0.55; return m
def build(look, pose): reset(); (scavenger, wasp)[look](pose); return parts.OBJ
