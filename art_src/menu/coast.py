"""python coast.py out.png width spp : El Morro across the channel, seen from Isla de Cabras on a clear late afternoon: the far half of the main menu's picture, 16:9.
Also writes out_mask.png (red = sea, green = sky, black = land) for the parts that move. Original work; the walls follow the real fort's stepped batteries loosely."""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'topdown'))
import bpy, bmesh, numpy as np
import flora, parts, real as RL, topcam
from scout import *
from flora import *
from mathutils import noise as mn
out, px, spp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); fresh(); LAND, SEA, CLOUD = [], [], []
def stone(name, col, dark, moss):
    t = NT(name); b = lin(col); c = t.mix(t.ramp(t.noise(.06, 6, .62), .32, .70), dk(b, .62), dk(b, 1.12)); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(.35, 7, .7, (1, 1, .10)), .50, .72), .62), c, lin(dark)); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(.16, 7, .72, (1, 1, .4)), .60, .70), moss), c, lin('#7c8a3e'))
    br = t.nd('ShaderNodeSeparateXYZ'); t.l.new(t.geo.outputs['Position'], br.inputs[0]); row = t.math('ABSOLUTE', t.math('SUBTRACT', t.math('FRACT', t.math('MULTIPLY', br.outputs[2], .62)), .5)); c = t.mix(t.math('MULTIPLY', t.ramp(row, .44, .5), .35), c, dk(b, .35))
    c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(3.0), .25, .95)), .7), c, dk(b, .2)); return t.done(c, .9, 0, [(t.noise(.5, 7, .7), .8, .5)], spec=.2)
def green():
    t = NT('slope'); nz = t.nd('ShaderNodeSeparateXYZ'); t.l.new(t.geo.outputs['Normal'], nz.inputs[0]); g = t.mix(t.ramp(t.noise(.12, 7, .7), .32, .68), lin('#5d8a34'), lin('#a5c456')); r = t.mix(t.ramp(t.noise(.22, 7, .72, (1, 1, .5)), .35, .68), lin('#6d5a44'), lin('#c19c70')); k = t.ramp(t.math('ADD', nz.outputs[2], t.math('MULTIPLY', t.noise(.09, 6, .7), .7)), .72, .92)
    c = t.mix(k, r, g); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(4.0), .2, .95)), .75), c, lin('#2c2a1c')); return t.done(c, .92, 0, [(t.noise(.3, 8, .75), 1.0, 1.0)], spec=.2)
ST, ST2, GR = stone('fort', '#dcb37c', '#7d6248', .35), stone('fort2', '#cda577', '#6f5a46', .6), green()
def tier(P, z0, z1, m, batter=.13, merlon=2.6, gap=1.1, h=1.7):
    """One battery: leaning walls on a plan P [(x, y)], a rounded string course, a parapet cut by gun ports."""
    P = [V((x, y, 0)) for x, y in P]; n = len(P); area = sum(P[i].x * P[(i + 1) % n].y - P[(i + 1) % n].x * P[i].y for i in range(n)); sg = 1 if area > 0 else -1; T = []
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]; d1, d2 = (b - a).normalized(), (c - b).normalized(); n1, n2 = V((-d1.y, d1.x, 0)) * sg, V((-d2.y, d2.x, 0)) * sg; k = (n1 + n2); k = k / max(.3, k.dot(n1)); T.append(b + k * batter * (z1 - z0))
    bm = bmesh.new(); A = [bm.verts.new(p + V((0, 0, z0))) for p in P]; B = [bm.verts.new(p + V((0, 0, z1))) for p in T]; [bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i])) for i in range(n)]; bm.faces.new(B); parts._add(bm, 'tier', m); limb([p + V((0, 0, z1)) for p in T + T[:1]], [.42] * (n + 1), m, 8, 1, round_=False)
    for i in range(n):
        a, b = T[i], T[(i + 1) % n]; L = (b - a).length; u = (b - a).normalized(); q = max(1, int(L / (merlon + gap))); w = L / q
        for j in range(q): c = a + u * (w * (j + .5)) + V((0, 0, z1 + h / 2)); box(c, (w - gap, 1.5, h), m, .12, (0, 0, math.atan2(u.y, u.x)))
        box((a + b) / 2 + V((0, 0, z1 + .35)), (L, 1.4, .7), m, .05, (0, 0, math.atan2(u.y, u.x)))
    return T
def garita(x, y, z, s=1.0): # a sentry box hanging off a corner
    c = V((x, y, z)); lathe(c, [(-4.6 * s, 0.1), (-3.2 * s, .7 * s), (-1.6 * s, 1.25 * s), (-.2 * s, 1.55 * s), (0, 1.75 * s), (.3 * s, 1.75 * s), (.35 * s, 1.35 * s), (4.0 * s, 1.35 * s), (4.05 * s, 1.75 * s), (4.4 * s, 1.75 * s), (4.5 * s, 1.5 * s), (5.3 * s, 1.25 * s), (6.0 * s, .7 * s), (6.3 * s, .2 * s), (6.5 * s, .35 * s), (6.9 * s, .3 * s), (7.1 * s, 0)], ST, 'Z', 28); [box(c + V((1.25 * s * math.cos(a), 1.25 * s * math.sin(a), 2.3 * s)), (.5 * s, .5 * s, 1.5 * s), plain('slit', '#241a12', .9), 0, (0, 0, a)) for a in (-1.2, -2.3, -.2)]
def faro(x, y, z, s=1.0, turn=-28): # the real lighthouse: grey brick, white cornices and turrets, black lantern (the game's own model, src/fps/faro.ts)
    t = NT('brick'); p_ = t.nd('ShaderNodeSeparateXYZ'); t.l.new(t.geo.outputs['Position'], p_.inputs[0]); row = t.math('ABSOLUTE', t.math('SUBTRACT', t.math('FRACT', t.math('MULTIPLY', p_.outputs[2], 2.2 / s)), .5))
    c = t.mix(t.ramp(t.noise(.5, 5, .6), .3, .7), lin('#7d8689'), lin('#949c9d')); c = t.mix(t.math('MULTIPLY', t.ramp(row, .36, .5), .30), c, lin('#4c5356')); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(2.0), .25, .95)), .6), c, lin('#3a4043'))
    M = {'foot': ST, 'brick': t.done(c, .85, 0, [], spec=.2), 'white': plain('faro_white', '#f7f2e8', .7), 'shutter': plain('faro_shut', '#22282c', .7), 'dark': plain('faro_dark', '#14181b', .7), 'iron': plain('faro_iron', '#23282b', .5), 'glass': glow('lampglass', '#ffd98a', '#fff6d0', 2.2), 'dome': plain('faro_dome', '#3b3a33', .6)}
    vs, g = [], {}; k = None; a = math.radians(turn); ca, sa = math.cos(a), math.sin(a)
    for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'faro.obj')):
        q = l.split()
        if q[0] == 'v': u, h, w = map(float, q[1:]); w = -w; vs.append(V((x + (u * ca - w * sa) * s, y + (u * sa + w * ca) * s, z + h * s)))
        elif q[0] == 'g': k = g.setdefault(q[1], [])
        elif q[0] == 'f': k.append([int(i) - 1 for i in q[1:]])
    for n, F in g.items():
        bm = bmesh.new(); at = {}
        for f in F:
            for i in f: at[i] = at.get(i) or bm.verts.new(vs[i])
            try: bm.faces.new([at[i] for i in f])
            except ValueError: pass
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); parts._add(bm, 'faro', M[n])
# the headland
def land():
    X, Y = np.linspace(-190, 60, 300), np.linspace(-22, 150, 190); bm = bmesh.new(); G = []
    for y in Y:
        row = []
        for x in X:
            e = 34 * (1 - math.exp(-max(0, 46 - x) / 46)) ** .9; shore = 46 - 1.05 * max(0, abs(y - 26) - 10) + 6 * mn.fractal(V((x * .03, y * .03, 1)), 1, 2, 4); inside = min(shore - x, (y + 14 + 5 * mn.fractal(V((x * .035, 0, 7)), 1, 2, 4)) * 1.0, 300)
            k = min(1, max(0, inside / 17)); k = k * k * (3 - 2 * k); z = -3 + (e + 3) * k ** .8 * .80 + (2.6 * mn.fractal(V((x * .06, y * .06, 3)), .9, 2, 6)) * min(1, k * 2); row.append(bm.verts.new((x, y, z)))
        G.append(row)
    for a, b in zip(G, G[1:]): [bm.faces.new((a[i], a[i + 1], b[i + 1], b[i])) for i in range(len(a) - 1)]
    parts._add(bm, 'land', GR, smooth=True); R = np.random.default_rng(2); RK = stone('shore', '#a58f72', '#4d4236', .2)
    for i in range(190): t = R.random(); x = -150 + 196 * t; y = -15 - 5 * mn.fractal(V((x * .035, 0, 7)), 1, 2, 4) + R.normal(0, 1.6) if x < 30 else R.uniform(-10, 50); x = x if x < 30 else 47 - 1.05 * max(0, abs(y - 26) - 10) + R.normal(0, 2); s = R.uniform(.8, 2.8); boulder((x, y, R.uniform(-.4, .6)), (s * 1.4, s, s * .9), RK, i, 8)
land()
tier([(-8, 2), (20, -3), (38, 14), (39, 30), (24, 44), (-10, 44)], 2, 12.5, ST2); tier([(-62, 2), (-34, -6), (-20, 4), (3, 0), (17, 17), (10, 46), (-62, 46)], 6, 25, ST); tier([(-190, 12), (-118, 12), (-104, 2), (-80, 4), (-70, 14), (-44, 12), (-28, 4), (-14, 20), (-22, 60), (-190, 60)], 16, 41, ST2); tier([(-96, 22), (-62, 20), (-46, 26), (-46, 50), (-96, 50)], 38, 49, ST)
garita(38.2, 15, 13.2, .95); garita(2.2, 1.6, 25.8, 1.0); garita(-28.5, 7.0, 42, 1.1); garita(-103, 5, 42, 1.1); garita(-34, -3.6, 25.8, .9); faro(-60, 36, 49, 1.3)
for x, y, z in ((-85, 30, 49), (-37, 30, 41.5)): limb([(x, y, z), (x, y, z + 13)], [.14, .08], plain('pole', '#e9e4d8'), 6, 1); leaf([(x + .1, y, z + 11.6), (x + 1.8, y - .2, z + 11.9), (x + 3.6, y + .2, z + 11.4), (x + 5.4, y, z + 11.8)], [(0, 0, 1.15)] * 4, plain('flag' + str(x), '#d8442f' if x < -50 else '#f0b638', .8), .03)
def tree(c, s, seed): R = np.random.default_rng(seed); [lump(V(c) + V((R.normal(0, .6) * s, R.normal(0, .5) * s, R.uniform(.1, .9) * s)), (s * R.uniform(.5, .9),) * 2 + (s * R.uniform(.45, .7),), M_, .35, seed + i, .5, .08, 0, 'tree', .5) for i in range(5)]
t_ = NT('trees'); M_ = t_.done(t_.mix(t_.ramp(t_.noise(.9, 6, .7), .35, .68), lin('#3f6b2a'), lin('#8fb64a')), .9, 0, [(t_.noise(1.3, 7, .75), 1.0, .6)], spec=.2); R = np.random.default_rng(5)
for i in range(64):
    x = R.uniform(-150, 30); y = -11 - 5 * mn.fractal(V((x * .035, 0, 7)), 1, 2, 4) + R.uniform(0, 7); z_, s_ = 2.5 + .55 * (y + 14) + R.uniform(0, 1), R.uniform(1.2, 3.0)
    if x < -22: tree((x, y, z_), s_, i) # the slope under the batteries is the battlefield
# ---- the battle: the game's own troops on the walls, the hive and two of its bosses coming out of the sea
import units
from units import put
from mathutils.bvhtree import BVHTree
bpy.context.view_layer.update(); g_ = bpy.data.objects[[o.name for o in parts.OBJ if o.name.startswith('land')][0]]; GROUND = BVHTree.FromPolygons([v.co[:] for v in g_.data.vertices], [p.vertices[:] for p in g_.data.polygons]); WAR = []
def high(x, y): h = GROUND.ray_cast(V((x, y, 200)), V((0, 0, -1)))[0]; return max(-.4, h.z) if h else -.4
def war(n, at, yaw, s, **k): o = put(n, at, yaw, s, **k); WAR.append(o); return o
def line(a, b, z, who, s=3.1, back=2.6, yaw=-38):
    a, b = V((*a, 0)), V((*b, 0)); u = (b - a).normalized(); n = V((-u.y, u.x, 0)); R = np.random.default_rng(len(WAR) + 3)
    for i, w in enumerate(who):
        if w: p = a.lerp(b, (i + .5) / len(who)) + n * back; war(w, (p.x, p.y, z), yaw + R.normal(0, 14), s * R.uniform(.96, 1.04))
line((-20, 4), (3, 0), 25, ('line_watch_2', 'marine_1', 'paladin_2', None, 'ranger_2'), 3.2); line((3, 0), (17, 17), 25, (None, None, 'line_watch_2'), 3.0)
line((-8, 2), (20, -3), 12.5, (None, 'marine_1', None, 'line_watch_2', None, 'paladin_2'), 3.1); line((20, -3), (38, 14), 12.5, ('spartan_1', None, 'marine_2'), 3.1)
line((-34, -6), (-20, 4), 25, ('marine_1', None, 'line_watch_2'), 3.1); line((-62, 2), (-34, -6), 25, ('ranger_2', None, 'marine_1', None), 3.1); line((-44, 12), (-28, 4), 41, ('marine_1', None, None), 3.1)
war('bulwark_3', (3, 10, 25.2), -30, 1.25); war('unsc_flak_2', (-30, 14, 41.2), -20, 2.3)
# the bay is deep: who comes by water is sunk to the shell or the chest. (x, y, how wide the water is stirred). One in the middle, one each side: a phone sees the left one, a computer the right one
war('boss_leviathan', (7.5, -44, -7.9), 207, 8.1); war('bug_titan', (-36, -42, -5.6), 318, 5.6); war('bug_titan', (69, -46, -5.0), 236, 5.0); WADE = ((7.5, -44, 13), (-36, -42, 9.5), (69, -46, 9))
war('boss_scarab', (-3, -4.5, 20), 74, 6.6, roll=72); war('boss_dreadnought', (-77, -1.5, 24), 62, 5.4, pitch=-14) # two bosses climb the walls
for x, y, s_ in ((2, -11, 78), (27, -13, 120), (-24, -14.5, 70)): war('bug_hunter', (x, y, high(x, y) + .1), s_, 4.0, pitch=18) # on the rocks, never on the water
for x, y, z, t in ((-28, -2.2, 15.5, 84), (29, 5.2, 7.4, 42)): war('bug_hunter', (x, y, z), t, 3.4, roll=78) # up the walls
LAND = list(parts.OBJ) + WAR
# the sea, with surf round the rocks; hills of the main island far away
def sea():
    bm = bmesh.new(); a = [bm.verts.new(p) for p in ((-9000, -200, 0), (9000, -200, 0), (9000, 14000, 0), (-9000, 14000, 0))]; bm.faces.new(a); t = NT('sea'); cd = t.nd('ShaderNodeCameraData'); far = t.ramp(cd.outputs['View Distance'], 120, 900); c = t.mix(far, lin('#1d8f97'), lin('#2f86ad')); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(.02, 5, .6, (.35, 1, 1)), .42, .66), .5), c, lin('#3fb9b0'))
    ps = t.nd('ShaderNodeSeparateXYZ'); t.l.new(t.geo.outputs['Position'], ps.inputs[0]); near = t.math('MULTIPLY', t.ramp(ps.outputs[1], -34, -17), t.ramp(ps.outputs[0], 64, 46)); f = t.math('MULTIPLY', near, t.ramp(t.noise(.28, 8, .75, (.6, 1, 1)), .46, .62)); c = t.mix(t.math('MULTIPLY', f, .9), c, (1, 1, 1, 1))
    rip = 0.0
    for x, y, w_ in WADE: # round whoever wades: rings running out, a dark body under the surface, foam where it breaks through
        d = t.nd('ShaderNodeVectorMath'); d.operation = 'DISTANCE'; t.l.new(t.geo.outputs['Position'], d.inputs[0]); d.inputs[1].default_value = (x, y, 0); d = t.math('ADD', d.outputs['Value'], t.math('MULTIPLY', t.noise(.16, 4, .6), 5.0)); near_ = t.ramp(d, w_ * 2.3, w_ * .75)
        rip = t.math('ADD', rip, t.math('MULTIPLY', t.math('SINE', t.math('MULTIPLY', d, 1.55)), near_)); c = t.mix(t.math('MULTIPLY', t.ramp(d, w_ * 1.15, w_ * .45), .55), c, lin('#0c4a55')); c = t.mix(t.math('MULTIPLY', t.math('MULTIPLY', near_, t.ramp(t.noise(.45, 7, .72, (.5, 1, 1)), .50, .64)), .75), c, (.86, .96, .96, 1))
    c = t.mix(t.math('MULTIPLY', t.ramp(t.math('SUBTRACT', 1.0, t.ao(3.2)), .05, .20), t.ramp(t.noise(.8, 6, .7), .24, .44)), c, (1, 1, 1, 1))
    m = t.done(c, .16, 0, [(t.noise(.10, 7, .62, (.45, 1, 1)), .55, 1.3), (t.noise(.9, 4, .6, (.5, 1, 1)), .35, .18), (rip, .8, .6)], spec=.5); SEA.append(parts._add(bm, 'sea', m))
sea()
def hills():
    t = NT('hills'); m = t.done(t.mix(t.ramp(t.noise(.002, 6, .6), .35, .65), lin('#4f7f4a'), lin('#6f9a58')), .95)
    for y, h, sd, x0, x1 in ((5200, 330, 1, 200, 5200), (3600, 150, 5, 900, 4600), (2300, 46, 9, 420, 2600)):
        bm = bmesh.new(); X = np.linspace(x0, x1, 260); a = []; b = []
        for x in X: k = min(1, (x - x0) / (.25 * (x1 - x0))); z = h * k * (.55 + .55 * mn.fractal(V((x / (h * 5), sd, 0)), .9, 2, 6)); a.append(bm.verts.new((x, y, -5))); b.append(bm.verts.new((x, y + h, max(-5, z))))
        [bm.faces.new((a[i], a[i + 1], b[i + 1], b[i])) for i in range(len(X) - 1)]; LAND.append(parts._add(bm, 'hill', m, smooth=True))
hills()
# fair-weather clouds: heaps of balls with a flat foot, lit by the same sun
def clouds():
    t = NT('cloud'); m = t.done((.90, .90, .91, 1), 1.0, 0, [], sss=0.0); n_ = m.node_tree.nodes; p = [n for n in n_ if n.type == 'BSDF_PRINCIPLED'][0]; p.inputs['Emission Color'].default_value = (.72, .84, 1, 1); p.inputs['Emission Strength'].default_value = .22; R = np.random.default_rng(14)
    for j, (x, y, z, w, h) in enumerate(((-1900, 3600, 1150, 1100, 420), (-150, 4200, 1500, 760, 200), (1500, 3900, 1720, 1100, 250), (2300, 4200, 880, 1000, 330), (700, 5600, 620, 900, 190), (-700, 5200, 620, 1300, 420), (3500, 5600, 520, 1500, 330), (1750, 6400, 470, 1000, 150), (-3000, 5200, 800, 1300, 420))):
        bm = bmesh.new(); H_ = lambda u: max(0, 1 - u * u) ** .7 * (.50 + .55 * (mn.noise(V((u * 2.6, j * 5.3, 0))) + .5))
        for i in range(260): # big heaps first, then ever smaller puffs on their skin
            q = (i / 260) ** .8; u = max(-.98, min(.98, R.normal(0, .46))); top = H_(u); a_ = R.uniform(0, math.pi); rad = h * (.34 - .27 * q) * (.55 + .6 * top); v = max(.03, top * (math.sin(a_) if q > .12 else .35)); dy = math.cos(a_) * top * h * .5 * (-1 if R.random() < .75 else 1); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=rad, matrix=Matrix.Translation((u * w * .55, -abs(dy), v * h)) @ Matrix.Scale(.82, 4, (0, 0, 1)))
        for v_ in bm.verts: v_.co.z = v_.co.z if v_.co.z > 0 else v_.co.z * .18
        o = parts._add(bm, 'cloud', m, smooth=True, loc=(x, y, z)); md = o.modifiers.new('r', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = h / 42; md.use_smooth_shade = True; sm = o.modifiers.new('s', 'SMOOTH'); sm.factor = .5; sm.iterations = 5
        CLOUD.append(o)
clouds()
topcam.mirror_all(); sc, rig = topcam.setup(px, spp, 6, 0); RL.daylight(sc, rig); [bpy.data.objects.remove(o) for o in [o for o in bpy.data.objects if o.type == 'LIGHT']]
def sun(v, e, col, ang): l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = col; l.angle = ang; o = bpy.data.objects.new('s', l); sc.collection.objects.link(o); o.rotation_euler = (-Vector(v)).to_track_quat('-Z', 'Y').to_euler()
sun((.85, -.55, .50), 4.4, (1, .80, .55), .02); sun((-.3, -1, .6), .5, (.66, .82, 1), 1.2)
w = sc.world.node_tree; N_, L_ = w.nodes, w.links; N_.clear(); o = N_.new('ShaderNodeOutputWorld'); b = N_.new('ShaderNodeBackground'); tc = N_.new('ShaderNodeTexCoord'); sp = N_.new('ShaderNodeSeparateXYZ'); rp = N_.new('ShaderNodeValToRGB'); L_.new(tc.outputs['Generated'], sp.inputs[0]); L_.new(sp.outputs[2], rp.inputs[0]); L_.new(rp.outputs[0], b.inputs[0]); L_.new(b.outputs[0], o.inputs[0]); e = rp.color_ramp.elements
SKY = ((0.0, '#ffe3bd'), (.05, '#fbe6cc'), (.13, '#d3e9ec'), (.27, '#9dd3ec'), (.48, '#5fb3e3'), (1.0, '#2f86cf')); e[0].position, e[0].color = SKY[0][0], lin(SKY[0][1]); e[1].position, e[1].color = SKY[-1][0], lin(SKY[-1][1])
for p, c in SKY[1:-1]: q = e.new(p); q.color = lin(c)
b.inputs[1].default_value = 1.0
# air: everything fades towards the light of the horizon
for m in bpy.data.materials:
    if not m.node_tree: continue
    n, l = m.node_tree.nodes, m.node_tree.links; oo = [x for x in n if x.type == 'OUTPUT_MATERIAL']
    if not oo or not oo[0].inputs[0].links: continue
    src = oo[0].inputs[0].links[0].from_socket; cd = n.new('ShaderNodeCameraData'); mx = n.new('ShaderNodeMixShader'); em = n.new('ShaderNodeEmission'); em.inputs[0].default_value = lin('#cfe6ea'); em.inputs[1].default_value = 1.0; f = n.new('ShaderNodeMath'); f.operation = 'MULTIPLY'; f.inputs[1].default_value = -1 / (3200 if '_' in m.name and m.name.rsplit('_', 1)[0] in units.USED else 900 if m.name.split('.')[0] not in ('cloud', 'sea') else 9000 if 'cloud' in m.name else 1500)
    x = n.new('ShaderNodeMath'); x.operation = 'EXPONENT'; y = n.new('ShaderNodeMath'); y.operation = 'SUBTRACT'; y.inputs[0].default_value = 1; l.new(cd.outputs['View Distance'], f.inputs[0]); l.new(f.outputs[0], x.inputs[0]); l.new(x.outputs[0], y.inputs[1]); l.new(y.outputs[0], mx.inputs[0]); l.new(src, mx.inputs[1]); l.new(em.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], oo[0].inputs[0])
    for q in n:
        if q.type in ('AMBIENT_OCCLUSION', 'BEVEL'): q.samples = 4
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = float(os.environ.get('EXP', 0)); sc.cycles.denoising_quality = 'HIGH'; sc.cycles.denoising_prefilter = 'ACCURATE'; sc.cycles.max_bounces = 4; sc.render.film_transparent = False
H = round(px * 9 / 16); sc.render.resolution_x, sc.render.resolution_y = px, H; c = sc.camera; c.parent = None; c.data.type = 'PERSP'; c.data.sensor_fit = 'HORIZONTAL'; c.data.lens = 31; c.data.clip_end = 40000; c.data.shift_y = .105; c.location = (-4, -196, 13); c.rotation_euler = (math.radians(90), 0, 0); sc.render.filepath = out
if os.environ.get('REGION'): sc.render.use_border, sc.render.use_crop_to_border = True, False; sc.render.border_min_x, sc.render.border_min_y, sc.render.border_max_x, sc.render.border_max_y = map(float, os.environ['REGION'].split(',')) # only one corner of the picture (fractions, from the bottom left), to patch it
bpy.ops.render.render(write_still=True); sc.render.use_border = False
# where everybody stands in the picture (fractions of it), for the shots that src/ui/mainMenu.ts draws
from bpy_extras.object_utils import world_to_camera_view as wcv
import json; bpy.context.view_layer.update(); W_ = []
for o in WAR:
    b_ = [o.matrix_world @ V(c_) for c_ in o.bound_box]; m_ = sum(b_, V((0, 0, 0))) / 8; gun = o.matrix_world @ V((1.05, 0, 1.38 if o.name[:2] in ('ma', 'li', 'od', 'sp') else 1.5)); q_ = [wcv(sc, c, p) for p in (gun, m_)]; W_.append([o.name.split('.')[0]] + [round(v, 4) for p in q_ for v in (p.x, 1 - p.y)])
json.dump(W_, open(os.path.splitext(out)[0] + '_points.json', 'w'))
# the mask
def flat(n, c): m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = c; o = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(e.outputs[0], o.inputs[0]); return m
K, RD = flat('k', (0, 0, 0, 1)), flat('r', (1, 0, 0, 1))
for o in LAND: o.data.materials.clear(); o.data.materials.append(K)
for o in SEA: o.data.materials.clear(); o.data.materials.append(RD)
for o in CLOUD: bpy.data.objects.remove(o)
N_.clear(); o = N_.new('ShaderNodeOutputWorld'); b = N_.new('ShaderNodeBackground'); b.inputs[0].default_value = (0, 1, 0, 1); L_.new(b.outputs[0], o.inputs[0]); sc.view_settings.exposure = 0; sc.cycles.samples = 8; sc.cycles.use_denoising = False; sc.render.resolution_x, sc.render.resolution_y = 640, 360; sc.render.filepath = out.replace('.png', '_mask.png'); bpy.ops.render.render(write_still=True)
