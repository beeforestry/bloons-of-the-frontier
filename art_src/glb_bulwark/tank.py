"""The Bulwark Battle Tank in ten looks: '0' as built, then three steps on each path:
s1-s3 Siege Gun (orange), h1-h3 Hunter Killer (mint), b1-b3 Rolling Bunker (blue). One hull, so it always reads as the same tank."""
import math
from parts import *

LOOKS = ['0', 's1', 's2', 's3', 'h1', 'h2', 'h3', 'b1', 'b2', 'b3']   # = map sprites unsc_tank_0..9 and glb/bulwark_0..9
PAL = {  # body, dark tone, worn edge
    '0': ('#857c48', '#4b4827', '#dccf94'),
    's1': ('#8f6f38', '#523c1e', '#ecc980'), 's2': ('#7d4726', '#432414', '#eeb070'), 's3': ('#473531', '#211817', '#c98a4c'),
    'h1': ('#6c7c46', '#3a4526', '#d2dd98'), 'h2': ('#3f6a4e', '#20382b', '#a6d9b0'), 'h3': ('#244a45', '#102524', '#76c9b0'),
    'b1': ('#737c6c', '#414839', '#d6ddc0'), 'b2': ('#4c6680', '#28384c', '#b4cfe6'), 'b3': ('#2f4672', '#172342', '#8fb2e6')}
GLOW = {'s': ('#f03000', '#ff9420'), 'h': ('#00c884', '#5affc8'), 'b': ('#1468ff', '#62b4ff')}
MARK = {'s': '#d9601c', 'h': '#2fae80', 'b': '#3a72cc'}
MARKD = {'s': '#7a2c0c', 'h': '#12583f', 'b': '#1b3a78'}

def octo(x0, x1, y, cf, cr, yf=None):
    """Turret outline seen from above: cut corners in front (cf) and behind (cr)."""
    yf = y if yf is None else yf
    return [(x1, -yf + cf), (x1, yf - cf), (x1 - cf * 1.5, yf), (x0 + cr, y), (x0, y - cr), (x0, -y + cr), (x0 + cr, -y), (x1 - cf * 1.5, -yf)]

def build(look):
    reset(); p, n = (look[0], int(look[1])) if look != '0' else ('', 0)
    S, H, B = (n if p == k else 0 for k in 'shb')
    col, dk, ed = PAL[look]
    P = paint('paint', col, dk, ed, panel=0.92, grime=0.55, wear=0.85)
    P2 = paint('paint2', dk, dk, ed, panel=0.6, grime=0.6, wear=0.7)
    D = paint('gunmetal', '#4a4a4c', '#2b2b2e', '#b9b6aa', rough=0.42, metal=0.35, grime=0.4, wear=0.9)
    K = paint('dark', '#2c2b2a', '#191817', '#8d8676', rough=0.6, metal=0.2, grime=0.5, wear=0.6)
    T = paint('track', '#55504a', '#2f2b27', '#cdbfa6', rough=0.6, metal=0.3, grime=0.9, wear=0.95)
    R = paint('rubber', '#33302d', '#1f1d1b', '#7d766a', rough=0.85, grime=0.9, wear=0.35)
    BR = paint('brass', '#b87a26', '#5e3a12', '#ffd982', rough=0.5, metal=0.25, grime=0.6, wear=0.95)
    CV = paint('canvas', '#a58d5c', '#6d5a37', '#d6c391', rough=0.95, grime=0.5, wear=0.3)
    WD = paint('wood', '#a8733c', '#6b4522', '#e2b272', rough=0.85, grime=0.5, wear=0.6)
    A = glow('lamp', '#ff9a1e', '#ffd878', 1.7)
    if p:
        GL = glow('glow', *GLOW[p], (0, 1.0, 1.25, 1.5)[n]); M = paint('mark', MARK[p], MARKD[p], '#fff4e0', rough=0.6, blotch=0.8, grime=1.0, wear=0.8)
    TR = (D, D, BR, BR)[n] if p else D                    # trim: steel first, brass from the second step
    top3 = n == 3

    # ================================================================= hull
    part('hull')
    # running gear, one side, mirrored
    y0, y1 = 1.06, 1.80; ym = (y0 + y1) / 2; wheels = [-1.98, -1.0, -0.02, 0.96, 1.94]
    path = []
    def arc(cx, cz, r, a0, a1, k): path.extend((cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / k)), cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / k))) for i in range(k + 1))
    arc(2.78, 0.82, 0.47, 88, -48, 6); arc(1.94, 0.47, 0.44, -62, -90, 1); arc(-1.98, 0.47, 0.44, -90, -122, 1); arc(-2.86, 0.80, 0.45, 226, 92, 6)
    L = [math.dist(path[i], path[(i + 1) % len(path)]) for i in range(len(path))]; tot = sum(L); N = 46; k = 0; acc = 0.0
    for i in range(N):
        d = tot * i / N
        while d > acc + L[k]: acc += L[k]; k += 1
        a, b = path[k], path[(k + 1) % len(path)]; t = (d - acc) / L[k]; x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t; th = math.atan2(b[1] - a[1], b[0] - a[0])
        box((x, ym, z), (tot / N * 0.90, y1 - y0, 0.10), T, 0.02, rot=(0, -th, 0), mirror=True, name='link')
        nx, nz = math.sin(th), -math.cos(th)
        box((x - nx * -0.07, ym, z - nz * -0.07), (0.07, y1 - y0 - 0.06, 0.08), T, 0.0, rot=(0, -th, 0), mirror=True, name='grouser')
    for x in wheels:
        lathe((x, y1 - 0.30, 0.49), [(-0.2, 0), (-0.2, 0.40), (0.16, 0.40), (0.20, 0.36), (0.20, 0.30)], R, 'Y', 18, True, 'tyre')
        lathe((x, y1 - 0.12, 0.49), [(-0.06, 0.31), (0.02, 0.31), (0.06, 0.27), (-0.01, 0.23), (-0.01, 0.15), (0.09, 0.12), (0.13, 0.08), (0.13, 0)], P, 'Y', 18, True, 'rim')
        bolts([(x + 0.19 * math.cos(q * math.tau / 6), y1 - 0.12, 0.49 + 0.19 * math.sin(q * math.tau / 6)) for q in range(6)], D, 0.03, 0.05, 'Y', True)
    for x, z, r in ((2.78, 0.82, 0.37), (-2.86, 0.80, 0.36)):
        lathe((x, y1 - 0.12, z), [(-0.45, 0), (-0.45, r), (0.04, r), (0.07, r - 0.05), (0.0, r - 0.11), (0.0, 0.15), (0.12, 0.11), (0.12, 0)], D, 'Y', 14, True, 'sprocket')
        bolts([(x + r * 0.6 * math.cos(q * math.tau / 7), y1 - 0.10, z + r * 0.6 * math.sin(q * math.tau / 7)) for q in range(7)], K, 0.05, 0.05, 'Y', True)
    for x in (-1.5, 0.0, 1.45): lathe((x, y1 - 0.3, 1.10), [(-0.2, 0), (-0.2, 0.12), (0.2, 0.12), (0.2, 0)], D, 'Y', 10, True, 'roller')
    # tub, deck, bow
    prism([(-3.0, 0.55), (-3.22, 0.95), (-3.12, 1.5), (2.2, 1.5), (3.15, 1.12), (2.95, 0.62), (2.5, 0.42), (-2.6, 0.42)], -1.06, 1.06, P2, 0.04, name='tub')
    loft([(1.34, [(3.02, -1.5), (3.02, 1.5), (2.2, 1.86), (-3.1, 1.86), (-3.26, 1.6), (-3.26, -1.6), (-3.1, -1.86), (2.2, -1.86)]),
          (1.52, [(2.7, -1.5), (2.7, 1.5), (2.0, 1.86), (-3.1, 1.86), (-3.3, 1.6), (-3.3, -1.6), (-3.1, -1.86), (2.0, -1.86)]),
          (1.84, [(1.35, -1.25), (1.35, 1.25), (1.1, 1.52), (-2.85, 1.52), (-3.05, 1.3), (-3.05, -1.3), (-2.85, -1.52), (1.1, -1.52)])], P, 0.045, name='deck')
    # mudguards over the track, front and back
    prism([(2.0, 1.36), (2.0, 1.5), (2.85, 1.47), (3.42, 1.18), (3.50, 0.92), (3.42, 0.90), (3.30, 1.08), (2.80, 1.34)], 1.03, 1.88, P, 0.025, True, 'guard')
    prism([(-2.9, 1.34), (-2.9, 1.5), (-3.25, 1.48), (-3.50, 1.22), (-3.52, 0.95), (-3.44, 0.95), (-3.38, 1.18), (-3.18, 1.36)], 1.03, 1.88, P, 0.025, True, 'guard')
    box((3.10, 1.455, 1.40), (0.05, 0.88, 0.05), TR, 0.012, (0, 0.46, 0), True, 'lip')
    # the bulwark: a layered shield bow with a sun boss
    plate([(3.24, -1.0, 0.72), (3.24, 1.0, 0.72), (2.55, 1.0, 1.60), (2.55, -1.0, 1.60)], 0.13, P, 0.03, name='bow')
    plate([(3.38, -0.62, 0.86), (3.38, 0.62, 0.86), (2.95, 0.74, 1.42), (2.95, -0.74, 1.42)], 0.10, P if not top3 else BR, 0.025, name='bow2')
    lathe((3.27, 0, 1.18), [(-0.02, 0.30), (0.05, 0.30), (0.08, 0.25), (0.05, 0.20), (0.13, 0.13), (0.16, 0.0)], BR, n=20, name='sun', rot=(0, math.radians(52), 0))
    for q in range(8):
        a = q / 8 * math.tau; box((3.27 + 0.06 - 0.36 * math.sin(a) * 0.62, 0.36 * math.cos(a), 1.18 + 0.05 + 0.36 * math.sin(a) * 0.79), (0.05, 0.13, 0.055), BR, 0.0, rot=(a, math.radians(-38), 0), name='ray')
    for s in (1,):
        box((2.62, 1.18, 1.62), (0.26, 0.30, 0.22), D, 0.03, mirror=True, name='lampbox'); lathe((2.74, 1.18, 1.63), [(0, 0.10), (0.05, 0.10), (0.05, 0)], A, n=14, mirror=True, name='lamp')
        tube([(2.50, 0.98, 1.52), (2.86, 0.98, 1.56), (2.86, 0.98, 1.82), (2.86, 1.38, 1.82), (2.86, 1.38, 1.54), (2.50, 1.38, 1.52)], 0.022, D, mirror=True)
    lathe((3.30, 0.80, 0.62), [(-0.12, 0.07), (0.12, 0.07), (0.12, 0)], D, 'Y', 10, True, 'towhook')
    # rear deck: grilles, exhausts
    for i in range(6): box((-2.78 + i * 0.13, 0.0, 1.875), (0.06, 1.9, 0.05), K, 0.0, (0, 0.5, 0), name='slat')
    if not H: 
        for s in (1,): lathe((-3.22, 0.86, 1.28), [(-0.22, 0.0), (-0.22, 0.13), (0.1, 0.13), (0.1, 0.09), (-0.02, 0.0)][::-1], D, n=12, mirror=True, name='exhaust', rot=(0, math.radians(-90), 0))
    # side of the hull: stowage boxes and a trim rail, or skirts
    bolts([(-2.9 + 0.42 * i, 1.875, 1.43) for i in range(12)], D if n < 2 else BR, 0.035, 0.04, 'Y', True)
    if not B:
        box((-2.35, 1.66, 1.66), (0.95, 0.34, 0.30), P2, 0.03, mirror=True, name='bin'); box((-2.35, 1.84, 1.66), (0.10, 0.03, 0.12), TR, 0.0, mirror=True, name='clasp')
        box((-1.25, 1.66, 1.64), (0.95, 0.34, 0.26), P, 0.03, mirror=True, name='bin')
    # small things a crew leaves on a hull: driver's hatch, tools, tow cable, vision blocks
    lathe((1.75, -0.55, 1.70), [(-0.02, 0.0), (-0.02, 0.33), (0.07, 0.33), (0.10, 0.28), (0.10, 0)], P2, 'Z', 16, name='driver', rot=(0, math.radians(18), 0)); box((2.10, -0.55, 1.72), (0.12, 0.36, 0.14), D, 0.02, (0, 0.3, 0), name='block')
    lathe((1.70, 0.60, 1.68), [(0, 0), (0, 0.22), (0.10, 0.22), (0.13, 0.17), (0.13, 0)], D, 'Z', 14, name='cap', rot=(0, math.radians(18), 0))
    if n < 3:
        tube([(-0.62, 1.72, 1.70), (0.2, 1.77, 1.66), (0.85, 1.74, 1.68), (1.06, 1.62, 1.79), (0.8, 1.50, 1.90), (0.2, 1.47, 1.90), (-0.62, 1.50, 1.90)], 0.04, WD, 6, True, 'cable')
        tube([(-0.55, -1.33, 1.88), (0.75, -1.33, 1.88)], 0.025, WD, 6, name='shaft'); box((0.88, -1.33, 1.88), (0.30, 0.22, 0.05), D, 0.02, name='spade')
    if look == '0':
        lathe((-2.55, -0.55, 2.0), [(-0.62, 0), (-0.62, 0.17), (0.62, 0.17), (0.62, 0)], CV, 'Y', 12, name='roll')
        for y in (-0.9, -0.2): lathe((-2.55, y, 2.0), [(-0.03, 0.18), (0.03, 0.18)], K, 'Y', 12, name='strap')
        box((-2.5, 0.75, 2.05), (0.5, 0.55, 0.42), WD, 0.02, name='crate')
        for z in (1.93, 2.17): box((-2.5, 0.75, z), (0.53, 0.58, 0.05), WD, 0.01, name='slat')
    # ---- second step on: brass rail along the deck and the bow
    if n >= 2:
        box((-0.45, 1.875, 1.52), (5.05, 0.06, 0.07), TR, 0.015, mirror=True, name='rail')
        plate([(3.26, -1.06, 0.66), (3.26, 1.06, 0.66), (3.20, 1.06, 0.76), (3.20, -1.06, 0.76)], 0.19, TR, 0.02, name='bowtrim')
        box((2.55, 0, 1.66), (0.09, 2.0, 0.08), TR, 0.02, name='bowtrim')
    if top3:
        box((-3.30, 0, 1.52), (0.08, 3.1, 0.09), BR, 0.02, name='rail'); prism([(2.75, 1.50), (3.45, 1.20), (3.54, 0.90), (3.44, 0.90), (3.36, 1.14), (2.72, 1.43)], 1.86, 1.93, BR, 0.012, True, 'guardtrim')

    if S:   # siege: track guards with orange flashes, spade legs, shells
        if S >= 2:
            for i, x in enumerate((-1.75, -0.45, 0.85)): prism([(x - 0.60, 1.36), (x + 0.60, 1.36), (x + 0.60, 1.05), (x + 0.45, 0.88), (x - 0.45, 0.88), (x - 0.60, 1.05)], 1.86, 1.95, P, 0.02, True, 'skirt')
            for x in (-1.75, -0.45, 0.85): box((x, 1.96, 1.12), (0.55, 0.03, 0.12), M, 0.0, mirror=True, name='flash')
        if S >= 3:
            for x in (-1.1, 0.2): box((x, 1.90, 1.25), (0.10, 0.10, 0.55), BR, 0.02, mirror=True, name='rib')
            prism([(-3.2, 1.35), (-3.75, 1.15), (-4.0, 0.30), (-4.14, 0.22), (-4.02, 0.12), (-3.78, 0.25), (-3.52, 1.0), (-3.2, 1.08)], 0.72, 1.0, D, 0.03, True, 'spade'); box((-4.02, 0.86, 0.22), (0.10, 0.75, 0.42), BR, 0.03, (0, 0.35, 0), True, 'blade')
            for i in range(4): box((-2.75 + i * 0.22, 0, 1.93), (0.10, 1.5, 0.06), GL, 0.0, name='vent')
    if H:
        if H >= 2:  # swept skirts, twin turbines
            prism([(-3.05, 1.40), (1.95, 1.40), (2.62, 1.18), (2.35, 0.98), (-2.55, 0.86), (-3.25, 1.05)], 1.86, 1.96, P, 0.025, True, 'skirt')
            prism([(-2.7, 1.10), (1.9, 1.16), (2.25, 1.10), (2.1, 1.05), (-2.6, 1.02)], 1.955, 1.985, GL if H >= 3 else M, 0.0, True, 'stripe')
            for s in (1,):
                lathe((-2.55, 0.80, 2.12), [(-0.95, 0.20), (-0.95, 0.27), (-0.7, 0.31), (0.35, 0.33), (0.55, 0.27), (0.55, 0.20), (0.35, 0.16), (0.3, 0.0)], D, n=18, mirror=True, name='turbine')
                lathe((-2.55, 0.80, 2.12), [(-0.90, 0.0), (-0.90, 0.21)], GL, n=18, mirror=True, name='jet')
                lathe((-2.55, 0.80, 2.12), [(-0.98, 0.21), (-0.98, 0.29), (-0.86, 0.29)], TR, n=18, mirror=True, name='jetring'); lathe((-2.55, 0.80, 2.12), [(0.2, 0.345), (0.32, 0.345)], TR, n=18, mirror=True, name='jetring')
                box((-2.5, 0.80, 1.86), (0.9, 0.3, 0.2), K, 0.02, mirror=True, name='mount')
            prism([(-3.35, 1.5), (-2.4, 1.5), (-3.05, 2.35), (-3.45, 2.42)], 1.60, 1.68, P, 0.02, True, 'fin'); prism([(-3.40, 2.2), (-2.93, 2.2), (-3.05, 2.36), (-3.46, 2.43)], 1.59, 1.69, TR if H < 3 else GL, 0.01, True, 'fintip')
        else:
            box((-2.35, 1.845, 1.66), (0.5, 0.03, 0.10), M, 0.0, mirror=True, name='flash')
    if B:   # bunker: thick bolted plates over the wheels, a toothed bow, then a sentry tower
        for i, x in enumerate((-2.45, -1.32, -0.19, 0.94)):
            z = 0.72 if B < 3 else 0.62
            prism([(x - 0.53, 1.66), (x + 0.53, 1.66), (x + 0.53, z + 0.1), (x + 0.43, z), (x - 0.43, z), (x - 0.53, z + 0.1)], 1.88, 2.03, P if (i % 2 or B > 1) else P2, 0.035, True, 'slab')
            bolts([(x + a, 2.045, zz) for a in (-0.42, 0.42) for zz in (0.88, 1.54)], TR if B > 1 else D, 0.05, 0.05, 'Y', True)
            if B >= 2:  # a shield on every plate
                sh = lambda k: [(x - 0.24 * k, 1.22 + 0.27 * k), (x, 1.22 + 0.33 * k), (x + 0.24 * k, 1.22 + 0.27 * k), (x + 0.22 * k, 1.22 - 0.06 * k), (x, 1.22 - 0.33 * k), (x - 0.22 * k, 1.22 - 0.06 * k)]
                prism(sh(1.0), 2.0, 2.06, TR, 0.012, True, 'badge'); prism(sh(0.74), 2.04, 2.085, M if B < 3 else GL, 0.0, True, 'badge')
        box((-0.75, 1.96, 1.70), (4.55, 0.22, 0.09), TR, 0.025, mirror=True, name='rail')
        if B == 1: box((1.0, 2.04, 1.17), (0.95, 0.03, 0.16), M, 0.0, mirror=True, name='flash'); box((-1.32, 2.04, 1.17), (0.95, 0.03, 0.16), M, 0.0, mirror=True, name='flash')
        plate([(3.42, 0.70, 0.74), (3.42, 1.06, 0.74), (2.74, 1.06, 1.60), (2.74, 0.70, 1.60)], 0.16, P, 0.03, True, 'slab')
        if B >= 2:  # the plate cracker's jaw
            prism([(3.20, 0.44), (3.62, 0.52), (3.74, 0.74), (3.62, 0.98), (3.30, 0.98)], -1.86, 1.86, D, 0.04, name='jaw')
            for y in (-1.55, -0.93, -0.31, 0.31, 0.93, 1.55):
                loft([(0, [(-.16, -.20), (.16, -.20), (.16, .20), (-.16, .20)]), (0.62, [(-.03, -.03), (.03, -.03), (.03, .03), (-.03, .03)])], BR if B == 3 else T, 0.015, loc=(3.60, y, 0.72), rot=(0, math.radians(78), 0), name='tooth')

    # ================================================================= turret
    part('turret'); zt = 1.86
    lathe((-0.35, 0, zt), [(-0.06, 0), (-0.06, 1.18), (0.08, 1.18), (0.08, 0)], D, 'Z', 28, name='ring')
    w = 1.32 + (0.08 if B else 0) - (0.06 if H else 0); h = 0.80 + (0.10 if S >= 2 else 0); x1 = 1.10 + (0.35 if H >= 2 else 0); xb = -1.95
    z0, z1, z2 = zt + 0.07, zt + 0.40, zt + h
    loft([(z0, octo(xb + 0.15, x1 - 0.15, w - 0.12, 0.62, 0.35)), (z1, octo(xb, x1, w, 0.66, 0.40)), (z2, octo(xb + 0.30, x1 - 0.62, w - 0.34, 0.45, 0.30))], P, 0.045, name='turret')
    box((-0.55, 0, z2 + 0.02), (1.7, 1.3, 0.07), P2, 0.02, name='roof')
    # armour laid on the turret's own faces (one side, mirrored); side 1 = front corner, 2 = flank, 3 = rear corner
    rings = [(z0, octo(xb + 0.15, x1 - 0.15, w - 0.12, 0.62, 0.35)), (z1, octo(xb, x1, w, 0.66, 0.40)), (z2, octo(xb + 0.30, x1 - 0.62, w - 0.34, 0.45, 0.30))]
    def facing(i, lay, u0, u1, v0, v1, thick, m, lift=0.0, bevel=0.025, name='armour'):
        (za, A_), (zb, B_) = rings[lay], rings[lay + 1]; j = (i + 1) % 8
        q = [Vector((*A_[i], za)), Vector((*A_[j], za)), Vector((*B_[i], zb)), Vector((*B_[j], zb))]
        at = lambda u, v: (q[0].lerp(q[1], u)).lerp(q[2].lerp(q[3], u), v)
        P4 = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]; nn = (P4[1] - P4[0]).cross(P4[2] - P4[0]).normalized()
        return plate([p_ + nn * lift for p_ in P4], thick, m, bevel, True, name)
    th = 0.07 + 0.07 * (B > 0) + 0.03 * (n >= 2)
    facing(1, 1, 0.06, 0.94, 0.06, 0.92, th, P, name='cheek'); facing(1, 0, 0.06, 0.94, 0.12, 0.94, th, P, name='cheek')
    if p: facing(1, 1, 0.24, 0.80, 0.30, 0.66, 0.03, M if not top3 else GL, th, 0.0, 'cheekmark')
    if n >= 2:
        for a_ in ((0.20, 0.84, 0.24, 0.31), (0.20, 0.84, 0.65, 0.72), (0.18, 0.25, 0.24, 0.72), (0.79, 0.86, 0.24, 0.72)): facing(1, 1, *a_, 0.05, TR, th, 0.01, 'frame')
    if n >= 2: facing(1, 1, 0.06, 0.94, 0.06, 0.16, 0.03, TR, th, 0.01, 'cheektrim'); facing(1, 1, 0.06, 0.94, 0.82, 0.92, 0.03, TR, th, 0.01, 'cheektrim')
    if B < 1: facing(2, 1, 0.06, 0.46, 0.12, 0.86, 0.05, P2, name='flank'); facing(2, 1, 0.52, 0.94, 0.12, 0.86, 0.05, P if not (p and n == 1) else M, name='flank')
    if n >= 2: tube([(x1 - 1.02, w + 0.02, z1), (xb + 0.42, w + 0.02, z1), (xb, w - 0.38, z1)], 0.035, TR, mirror=True)
    # hatch, periscope, vents, smoke pots
    lathe((-0.75, 0.42, z2 + 0.05), [(0, 0.36), (0.12, 0.36), (0.16, 0.31), (0.17, 0)], P, 'Z', 18, name='hatch'); lathe((-0.75, 0.42, z2 + 0.05), [(0.0, 0.41), (0.07, 0.41), (0.07, 0.35)], TR, 'Z', 18, name='hatchring')
    if not H >= 3: box((-0.12, 0.42, z2 + 0.14), (0.20, 0.30, 0.20), D, 0.03, name='sight'); box((-0.015, 0.42, z2 + 0.16), (0.03, 0.22, 0.10), A if not p else GL, 0.0, name='lens')
    for q in range(3): lathe((0.02 - 0.2 * q, w - 0.06 - 0.02 * q, z1 + 0.16), [(0, 0.0), (0, 0.075), (0.30, 0.075), (0.30, 0.05), (0.2, 0)], D, n=10, mirror=True, name='smoke', rot=(math.radians(-38), math.radians(40), 0))
    # bustle rack
    if B < 3 and not H:
        for z in (z0 + 0.12, z1 + 0.18): tube([(xb + 0.2, w - 0.2, z), (xb - 0.42, w - 0.42, z), (xb - 0.42, -w + 0.42, z), (xb + 0.2, -w + 0.2, z)], 0.028, D)
        lathe((xb - 0.18, 0.1, z0 + 0.34), [(-0.7, 0), (-0.7, 0.19), (0.7, 0.19), (0.7, 0)], CV, 'Y', 12, name='roll')
    if B < 3: tube([(-1.62, -0.72, z2 - 0.05), (-1.62, -0.72, z2 + 0.32)], 0.04, D); tube([(-1.62, -0.72, z2 + 0.30), (-1.78, -0.72, z2 + 1.35)], 0.014, K, 6)

    if S >= 2:  # shell racks on both flanks
        box((-0.80, w + 0.10, z0 + 0.10), (1.30, 0.30, 0.10), D, 0.02, mirror=True, name='rack')
        for q in range(4 if S == 2 else 3):
            r = 0.115 if S == 2 else 0.165; x = -1.28 + q * (0.32 if S == 2 else 0.46)
            lathe((x, w + 0.13, z0 + 0.15), [(0, 0), (0, r), (0.42, r), (0.46, r * 0.9)], BR, 'Z', 12, True, 'shell'); lathe((x, w + 0.13, z0 + 0.15), [(0.46, r * 0.9), (0.62, r * 0.55), (0.72, 0)], M if S == 2 else GL, 'Z', 12, True, 'tip')
    if S >= 3:  # breech furnace
        loft([(z2 - 0.05, octo(-1.7, 0.35, 0.72, 0.25, 0.25)), (z2 + 0.34, octo(-1.55, 0.05, 0.52, 0.2, 0.2))], P, 0.035, name='breech')
        for q in range(4): box((-1.25 + q * 0.32, 0, z2 + 0.36), (0.14, 0.72, 0.05), GL, 0.0, name='vent')
        for q in range(3): box((-1.15 + q * 0.42, 0.66, z2 + 0.13), (0.26, 0.10, 0.15), GL, 0.0, rot=(math.radians(-28), 0, 0), mirror=True, name='vent')
        for x in (-1.45, 0.1): box((x, 0, z2 + 0.19), (0.12, 1.42, 0.40), BR, 0.03, name='rib')
        lathe((-1.75, 0.85, z2 - 0.1), [(0, 0.13), (0.85, 0.12), (0.88, 0.16), (1.0, 0.16), (1.0, 0.10), (0.9, 0.0)], D, 'Z', 12, True, 'stack')

    if H >= 1:  # revolving magazine behind the turret
        cx = xb - 0.20; r = 0.46
        lathe((cx, 0, z0 + 0.42), [(-0.72, 0), (-0.72, r - 0.06), (-0.66, r), (0.66, r), (0.72, r - 0.06), (0.72, 0)], D, 'Y', 20, name='drum')
        for y in (-0.56, 0.0, 0.56): lathe((cx, y, z0 + 0.42), [(-0.05, r + 0.03), (0.05, r + 0.03)], TR if H > 1 else P2, 'Y', 20, name='band')
        for q in range(8):
            a = q / 8 * math.tau + 0.2; box((cx + (r + 0.015) * math.cos(a), 0.28, z0 + 0.42 + (r + 0.015) * math.sin(a)), (0.04, 0.30, 0.12), GL if (q % 2 or H > 1) else K, 0.0, rot=(0, -a, 0), mirror=True, name='chamber')
        box((cx + 0.35, 0.80, z0 + 0.42), (0.75, 0.10, 0.5), P, 0.03, mirror=True, name='arm')
    if H >= 2:
        prism([(-1.9, z2 - 0.1), (-0.9, z2 - 0.05), (-1.6, z2 + 0.42), (-2.05, z2 + 0.48)], 0.86, 0.93, P, 0.015, True, 'tfin'); prism([(-1.97, z2 + 0.32), (-1.45, z2 + 0.30), (-1.6, z2 + 0.43), (-2.06, z2 + 0.49)], 0.85, 0.94, GL if H == 3 else TR, 0.0, True, 'tfintip')
        prism([(x1 - 1.25, z2 - 0.02), (x1 - 0.72, z2 - 0.02), (x1 - 0.95, z2 + 0.15), (x1 - 1.2, z2 + 0.15)], -0.75, -0.25, D, 0.02, name='optic'); box((x1 - 0.80, -0.5, z2 + 0.08), (0.03, 0.40, 0.10), GL, 0.0, (0, 0.6, 0), name='lens')

    if B >= 1:
        plate([(-1.55, w + 0.02, z0 + 0.02), (0.25, w + 0.02, z0 + 0.02), (0.10, w - 0.02, z1 + 0.30), (-1.40, w - 0.02, z1 + 0.30)][::-1], 0.13, P, 0.03, True, 'tplate')
        bolts([(x, w + 0.16, z) for x in (-1.25, -0.65, -0.05) for z in (z0 + 0.14, z1 + 0.16)], TR if B > 1 else D, 0.045, 0.05, 'Y', True)
        if B < 3:
            for i, y in enumerate((-0.62, 0.0, 0.62)): box((xb - 0.10, y, z2 - 0.08), (0.34, 0.60, 0.24), CV, 0.09, name='sandbag')
    if B == 2: box((-0.65, w + 0.15, z1 - 0.02), (0.9, 0.04, 0.16), M, 0.0, mirror=True, name='flash')
    if B >= 3:  # sentry tower with a dome, like the lookouts on the old fort walls, plus a battlement
        for i in range(4):
            for s in (1,): box((-1.35 + i * 0.46, 0.98, z2 + 0.09), (0.28, 0.20, 0.30), P, 0.03, mirror=True, name='merlon')
        bx, by = -1.52, 0.0
        lathe((bx, by, z2 - 0.05), [(0, 0), (0, 0.72), (0.12, 0.74), (0.20, 0.60), (0.72, 0.56), (0.78, 0.69), (0.88, 0.69), (0.90, 0.58)], P, 'Z', 16, name='tower')
        lathe((bx, by, z2 + 0.83), [(0, 0.62), (0.05, 0.63), (0.20, 0.57), (0.36, 0.42), (0.48, 0.22), (0.54, 0.08), (0.56, 0)], BR, 'Z', 16, name='dome'); lathe((bx, by, z2 + 1.37), [(0, 0.05), (0.06, 0.05), (0.09, 0.10), (0.16, 0.12), (0.23, 0.10), (0.27, 0)], GL, 'Z', 10, name='orb')
        for q in range(6):
            a = q / 6 * math.tau; box((bx + 0.585 * math.cos(a), by + 0.585 * math.sin(a), z2 + 0.42), (0.05, 0.19, 0.26), GL, 0.0, rot=(0, 0, a), name='slit')
        for zz in (0.23, 0.62): lathe((bx, by, z2 + zz), [(-0.035, 0.63), (0.035, 0.63)], BR, 'Z', 16, name='band')
        tube([(-2.15, 0.78, z2 - 0.1), (-2.15, 0.78, z2 + 1.75)], 0.035, BR); bm = [(-2.15 - 0.16 * i, z2 + 1.70 - 0.03 * i + 0.05 * math.sin(i * 1.7)) for i in range(7)]
        for (xa, za), (xc, zc) in zip(bm, bm[1:]): 
            i = bm.index((xa, za)); ya, yc = 0.78 + 0.07 * math.sin(i * 1.3), 0.78 + 0.07 * math.sin((i + 1) * 1.3); hh = 0.52
            plate([(xa, ya, za - hh), (xc, yc, zc - hh + 0.02), (xc, yc, zc), (xa, ya, za)], 0.02, M, 0.0, name='flag')
        for s in (1,): lathe((-0.2, w + 0.14, z1 - 0.02), [(0, 0.30), (0.08, 0.30), (0.10, 0.22)], BR, 'Y', 16, True, 'emitter'); lathe((-0.2, w + 0.14, z1 - 0.02), [(0.04, 0.22), (0.10, 0.18), (0.14, 0)], GL, 'Y', 16, True, 'emitterlens')

    # ================================================================= gun (muzzle at the returned x)
    part('gun'); zg = z1 + 0.06; gx = x1 - 0.12
    def barrel(prof, m, n_=18, y=0.0, z=0.0, name='barrel'): return lathe((gx, y, zg + z), prof, m, n=n_, name=name)
    def bore(x, r, y=0.0, z=0.0, m=None): lathe((gx + x, y, zg + z), [(0, 0), (0, r)][::-1], m or K, n=16, name='bore')
    if not p:
        box((gx + 0.12, 0, zg), (0.42, 0.72, 0.52), P2, 0.07, name='mantlet')
        barrel([(0.1, 0), (0.1, 0.24), (0.45, 0.22), (0.5, 0.17), (0.95, 0.155), (0.95, 0.125), (2.1, 0.115), (2.1, 0.17), (2.4, 0.17), (2.42, 0.15), (2.42, 0.075), (2.2, 0.07), (2.2, 0)], D); end = 2.42
        lathe((gx, 0, zg), [(1.35, 0.165), (1.65, 0.16)], P2, n=16, name='sleeve')
    elif S == 1:
        box((gx + 0.14, 0, zg), (0.50, 0.84, 0.60), P2, 0.07, name='mantlet')
        barrel([(0.1, 0), (0.1, 0.30), (0.5, 0.28), (0.56, 0.22), (1.35, 0.20), (1.35, 0.16), (2.62, 0.145), (2.62, 0.25), (2.80, 0.25), (2.80, 0.17), (2.90, 0.17), (2.90, 0.25), (3.10, 0.24), (3.10, 0.10), (2.9, 0.09), (2.9, 0)], D); end = 3.10
        for x in (0.95, 1.65, 2.05): lathe((gx, 0, zg), [(x, 0.225 if x < 1.3 else 0.185), (x + 0.18, 0.225 if x < 1.3 else 0.185)], M, n=16, name='band')
    elif S == 2:
        box((gx + 0.16, 0, zg), (0.58, 1.0, 0.70), P, 0.08, name='mantlet')
        barrel([(0.1, 0), (0.1, 0.38), (0.6, 0.36), (0.66, 0.29), (1.5, 0.27), (1.5, 0.21), (2.45, 0.20), (2.45, 0.35), (2.68, 0.35), (2.68, 0.23), (2.80, 0.23), (2.80, 0.35), (3.06, 0.34), (3.06, 0.15), (2.8, 0.13), (2.8, 0)], D); end = 3.06
        for x in (0.75, 1.0, 1.25): lathe((gx, 0, zg), [(x, 0.32), (x + 0.12, 0.32)], BR, n=16, name='band')
        for x in (1.62, 1.86, 2.10): lathe((gx, 0, zg), [(x, 0.225), (x + 0.11, 0.225)], GL, n=16, name='heat')
        for s in (1,): lathe((gx + 0.1, 0.34, zg + 0.24), [(0, 0.09), (0.95, 0.09), (0.95, 0.055), (1.3, 0.055), (1.3, 0)], BR, n=12, mirror=True, name='recoil')
    elif S == 3:
        box((gx + 0.12, 0, zg + 0.05), (0.66, 1.32, 0.92), P, 0.10, name='mantlet'); box((gx + 0.40, 0, zg + 0.05), (0.12, 1.10, 1.02), BR, 0.04, name='mantletrim')
        barrel([(0.1, 0), (0.1, 0.52), (0.75, 0.50), (0.82, 0.42), (2.15, 0.40), (2.20, 0.54), (2.62, 0.56), (2.72, 0.50), (2.72, 0.34), (2.2, 0.30)], D, 24, z=0.05); bore(2.38, 0.33, z=0.05, m=GL); end = 2.72
        for x in (0.98, 1.28, 1.58, 1.88): lathe((gx, 0, zg + 0.05), [(x, 0.445), (x + 0.13, 0.445)], GL, n=22, name='heat'); 
        for x in (0.86, 1.15, 1.45, 1.75, 2.05): lathe((gx, 0, zg + 0.05), [(x - 0.03, 0.41), (x - 0.03, 0.50), (x + 0.08, 0.50), (x + 0.08, 0.41)], BR, n=22, name='hoop')
        lathe((gx, 0, zg + 0.05), [(2.66, 0.545), (2.76, 0.50), (2.76, 0.36), (2.70, 0.34)], BR, n=24, name='lip')
        box((gx + 1.56, 0, zg + 0.44), (0.20, 1.28, 0.16), D, 0.03, name='yoke'); lathe((gx + 0.1, 0.52, zg + 0.42), [(0, 0.12), (1.0, 0.12), (1.0, 0.075), (1.42, 0.075), (1.42, 0.13), (1.56, 0.13), (1.56, 0)], D, n=12, mirror=True, name='recoil')
    elif H == 1:
        box((gx + 0.14, 0, zg), (0.46, 0.76, 0.50), P2, 0.07, name='mantlet')
        barrel([(0.1, 0), (0.1, 0.22), (0.7, 0.20), (0.75, 0.15), (2.75, 0.115), (2.75, 0.175), (3.0, 0.175), (3.0, 0.08), (2.8, 0.07), (2.8, 0)], D); end = 3.0
        for x in (0.9, 2.5): lathe((gx, 0, zg), [(x, 0.17), (x + 0.16, 0.17)], GL, n=16, name='band')
    elif H == 2:
        prism([(gx - 0.2, zg - 0.28), (gx + 0.35, zg - 0.18), (gx + 0.5, zg), (gx + 0.35, zg + 0.18), (gx - 0.2, zg + 0.28)], -0.42, 0.42, P, 0.05, name='mantlet')
        barrel([(0.2, 0), (0.2, 0.24), (1.25, 0.21), (1.3, 0.14), (2.75, 0.12), (2.75, 0.20), (3.05, 0.18), (3.05, 0.08), (2.8, 0.07), (2.8, 0)], D); end = 3.05
        for x in (0.62, 0.82, 1.02): lathe((gx, 0, zg), [(x, 0.245), (x + 0.09, 0.24)], GL, n=16, name='coil')
        lathe((gx, 0, zg), [(1.24, 0.23), (1.38, 0.18)], BR, n=16, name='collar'); lathe((gx, 0, zg), [(2.72, 0.215), (2.80, 0.21)], BR, n=16, name='collar')
    elif H == 3:
        prism([(gx - 0.2, zg - 0.32), (gx + 0.35, zg - 0.22), (gx + 0.55, zg), (gx + 0.35, zg + 0.22), (gx - 0.2, zg + 0.32)], -0.64, 0.64, P, 0.05, name='mantlet')
        for y in (-0.30, 0.30):
            barrel([(0.2, 0), (0.2, 0.23), (1.35, 0.20), (1.4, 0.135), (2.85, 0.115), (2.85, 0.19), (3.15, 0.17), (3.15, 0.08), (2.9, 0.07), (2.9, 0)], D, 14, y=y)
            for x in (0.62, 0.86, 1.10): lathe((gx, y, zg), [(x, 0.235), (x + 0.12, 0.23)], GL, n=14, name='coil')
            for x in (1.33, 2.82): lathe((gx, y, zg), [(x, 0.215), (x + 0.10, 0.205)], BR, n=14, name='collar')
            lathe((gx, y, zg), [(1.75, 0.150), (2.45, 0.142)], GL, n=12, name='rail')
        box((gx + 1.36, 0, zg), (0.16, 0.86, 0.14), BR, 0.02, name='yoke'); end = 3.15
    elif B == 1:
        box((gx + 0.14, 0, zg), (0.60, 1.0, 0.66), P, 0.08, name='mantlet')
        barrel([(0.1, 0), (0.1, 0.27), (0.5, 0.26), (0.55, 0.19), (1.0, 0.18), (2.0, 0.165), (2.0, 0.23), (2.42, 0.23), (2.42, 0.10), (2.2, 0.09), (2.2, 0)], D); end = 2.42
        box((gx + 1.15, 0, zg), (0.80, 0.42, 0.42), P, 0.05, name='jacket'); box((gx + 1.15, 0, zg), (0.16, 0.45, 0.45), M, 0.02, name='jacketmark')
    else:
        big = B == 3
        box((gx + 0.14, 0, zg), (0.66, 1.16, 0.74), P, 0.08, name='mantlet')
        barrel([(0.1, 0), (0.1, 0.32), (2.05, 0.24), (2.05, 0.33), (2.5, 0.33), (2.55, 0.30), (2.55, 0.14), (2.3, 0.13), (2.3, 0)], D); end = 2.55
        box((gx + 1.15, 0, zg), (1.25, 0.60, 0.60), P, 0.07, name='jacket')
        for x in (0.66, 1.64): box((gx + x, 0, zg), (0.13, 0.67, 0.67), BR, 0.03, name='jacketrib')
        for s in (1,): box((gx + 1.15, 0.31, zg), (0.60, 0.03, 0.20), GL if big else M, 0.0, mirror=True, name='jacketmark')
        box((gx + 1.15, 0, zg + 0.31), (0.60, 0.20, 0.03), GL if big else M, 0.0, name='jacketmark'); lathe((gx, 0, zg), [(2.12, 0.35), (2.26, 0.35)], BR, n=18, name='hoop')

    # ================================================================= roof gunner (turns on his own)
    mg = None
    if H >= 3:
        part('mg'); cx, cy, cz = -0.62, 0.10, z2 + 0.05; mg = (cx, cy, cz)
        SK = paint('skin', '#c98f63', '#8a5836', '#f4cfa6', rough=0.7, blotch=0, grime=0.3, wear=0.2); UN = paint('uniform', '#5d7a68', '#33473c', '#b9d8c2', rough=0.9, grime=0.4, wear=0.3)
        lathe((cx, cy, cz), [(0, 0), (0, 0.62), (0.10, 0.62), (0.14, 0.54), (0.34, 0.50), (0.38, 0.46), (0.30, 0.40), (0.30, 0)], P, 'Z', 20, name='tub'); lathe((cx, cy, cz), [(0.02, 0.65), (0.09, 0.65)], BR, 'Z', 20, name='tubring')
        lathe((cx - 0.05, cy, cz), [(0.30, 0.25), (0.50, 0.28), (0.72, 0.27), (0.82, 0.16), (0.84, 0)], UN, 'Z', 12, name='body'); lathe((cx - 0.05, cy, cz + 0.80), [(0, 0.10), (0.05, 0.13), (0.16, 0.155), (0.26, 0.14), (0.30, 0)], SK, 'Z', 12, name='face')
        lathe((cx - 0.06, cy, cz + 0.93), [(0, 0.205), (0.03, 0.21), (0.10, 0.19), (0.18, 0.12), (0.21, 0)], P, 'Z', 14, name='helmet'); box((cx + 0.115, cy, cz + 0.93), (0.06, 0.24, 0.08), GL, 0.0, name='visor')
        for s in (-1, 1): tube([(cx - 0.05, cy + s * 0.27, cz + 0.70), (cx + 0.20, cy + s * 0.34, cz + 0.56), (cx + 0.46, cy + s * 0.14, cz + 0.62)], 0.075, UN, 8)
        for s in (-1, 1):
            plate([(cx + 0.72, cy + s * 0.12, cz + 0.36), (cx + 0.58, cy + s * 0.58, cz + 0.36), (cx + 0.50, cy + s * 0.56, cz + 0.98), (cx + 0.64, cy + s * 0.12, cz + 1.04)][::s], 0.05, P, 0.015, name='shield')
            tube([(cx + 0.58, cy + s * 0.58, cz + 0.36), (cx + 0.50, cy + s * 0.56, cz + 0.98), (cx + 0.64, cy + s * 0.12, cz + 1.04)], 0.025, BR, 6)
            lathe((cx + 0.45, cy + s * 0.075, cz + 0.62), [(0, 0), (0, 0.06), (0.45, 0.06), (0.5, 0.042), (1.25, 0.04), (1.25, 0.062), (1.40, 0.062), (1.40, 0)], D, n=10, name='mgun'); lathe((cx + 0.45, cy + s * 0.075, cz + 0.62), [(0.62, 0.052), (0.85, 0.052)], GL, n=10, name='mgcoil')
        box((cx + 0.60, cy - 0.32, cz + 0.52), (0.30, 0.18, 0.24), D, 0.02, name='ammo'); box((cx + 0.55, cy, cz + 0.45), (0.14, 0.14, 0.4), D, 0.02, name='post')
        part('turret'); tube([(-1.55, -0.62, z2), (-1.55, -0.62, z2 + 0.62)], 0.045, D); lathe((-1.55, -0.62, z2 + 0.70), [(0, 0), (0.02, 0.17), (0.09, 0.30), (0.13, 0.36), (0.15, 0.36), (0.10, 0.28), (0.05, 0.12), (0.05, 0)], P, n=16, name='dish', rot=(0, math.radians(62), 0)); lathe((-1.52, -0.62, z2 + 0.72), [(0, 0.03), (0.26, 0.03), (0.28, 0.06), (0.36, 0)], GL, n=8, name='horn', rot=(0, math.radians(62), 0))
    return {'turret': (-0.35, 0, zt), 'gun': (gx, 0, zg), 'mg': mg, 'muzzle': (gx + end, 0, zg + (0.05 if S == 3 else 0)), 'recoil': 0.30}
