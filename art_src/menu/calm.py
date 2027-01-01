"""python calm.py front|branch|bloons out.png width spp : the quiet half of the main menu's picture, made from the game's own models (../topdown).
front = a dart monkey in a straw pava, sitting on the old wall of El Canuelo with a kerosene lantern, sea grape and croton round it. branch = the flamboyan that hangs in from above.
Transparent PNG. Original work, no third-party meshes, textures or photos."""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'topdown'))
import bpy, bmesh, numpy as np
import flora, parts, real as RL, topcam
from scout import *
from flora import *
from things import tufts
what, out, px, spp = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
_shape = flora.shape; flora.shape = lambda t, k: (math.sqrt(max(0.0, 1 - (2 * min(1, t + 0.03) - 1) ** 2)) * (1.0 - 0.10 * t) if k == 'round' else _shape(t, k))
def group(n0, h0, loc, turn, scale=1.0):
    e = bpy.data.objects.new('grp', None); bpy.context.scene.collection.objects.link(e); bpy.context.view_layer.update()
    for o in parts.OBJ[n0:] + RL.HAIR[h0:]: o.parent = e
    e.rotation_euler = (0, 0, turn); e.location = loc; e.scale = (scale,) * 3; return e

def straw():
    t = NT('straw'); c = t.mix(t.ramp(t.noise(7, 6, 0.7), 0.3, 0.7), lin('#b98a45'), lin('#f0d592')); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.08), 0.2, 0.9)), 0.75), c, lin('#5e3c16')); return t.done(c, 0.62, 0, [(t.noise(40, 4, 0.6), 0.5, 0.012)])
def pava(r):
    """The straw hat of the Puerto Rican countryside: plaited rings, a soft crown, a brim with a frayed edge."""
    S = straw(); c = r.H(-0.13, 0, 0.285); R = np.random.default_rng(4); tilt = -0.34
    def at(a, rad, z): x, y = rad * math.cos(a), rad * math.sin(a); z = z + tilt * -x; return c + rz((x, y, z), r.look)
    def ring(rad, z, w, ph=0.0, wob=0.0):
        n = 64
        for s in (0, 1): limb([at(i / n * math.tau, rad + 0.010 * math.sin(i * math.pi / 2 + s * math.pi) + wob * 0.4 * math.sin(i / n * math.tau * 3 + 1), z + 0.012 * math.cos(i * math.pi / 2 + s * math.pi) + wob * math.sin(i / n * math.tau * 2 + 0.6)) for i in range(n + 1)], [w] * (n + 1), S, 6, 1, round_=False)
    for i in range(9): t = i / 8; ring(0.395 * math.cos(t * 1.25) ** 0.55 + 0.005, 0.02 + 0.34 * math.sin(t * 1.5) , 0.030) # crown
    lathe(c + V((0, 0, 0.0)), [(0.0, 0.385), (0.16, 0.37), (0.29, 0.26), (0.345, 0.10), (0.35, 0.0)], S, 'Z', 40)
    for i in range(12): t = i / 11; ring(0.41 + 0.47 * t, 0.0 - 0.10 * t ** 1.6, 0.027, wob=0.055 * t ** 2)
    Q = []
    for i in range(330): a = R.random() * math.tau; rad = 0.86 + R.uniform(-0.03, 0.02); z = -0.10 + 0.055 * math.sin(a * 2 + 0.6); p = at(a, rad, z); d = rz((math.cos(a + R.normal(0, 0.35)), math.sin(a + R.normal(0, 0.35)), R.uniform(-0.5, 0.15)), r.look); Q.append((p, d, (0, 0, 1), R.uniform(0.05, 0.15), 0.014, R.uniform(0.2, 1.0), ('#e3c47c', '#c89b52', '#f2dc9c')[i % 3], 0.0))
    leaves(Q, leafmat('fray', 0.6, 0.3, 0), 'blade', 3, 2); b = Body(); b.chain([at(i / 16 * math.tau, 0.405, 0.055) for i in range(17)], [0.040] * 17, 'band', 2); melt(b.pieces(), cloth('blue', '#1f6f86'), 0.016, 3, 'band')

def sitter():
    fresh(); G = 0.74 # the stone it sits on
    r = Rig(tw=-0.10, lean=-0.20, look=-0.10, nod=-0.10, rh=(0.52, -0.52, 1.52), lh=(1.18, 0.62, 2.36), rf=(0.92, -0.50, G + 0.13), lf=(0.62, 0.42, G + 0.13), tail=[(-0.80, -0.05, 1.00), (-1.16, -0.12, 0.84), (-1.50, -0.40, G + 0.08), (-1.44, -0.88, G + 0.07), (-1.02, -1.16, G + 0.07), (-0.62, -1.18, G + 0.10), (-0.42, -1.02, G + 0.16), (-0.52, -0.88, G + 0.15)])
    LE = leather('leather', '#8a5730'); BLK = leather('strap', '#2e1e14', fold=0.2)
    def dress(b, body):
        q = lambda p: rz(p - r.C(0, 0, 0), -r.tw); v = melt(b.pieces(0.075, ('back', 'arm')), LE, 0.030, 5, 'vest', lambda p: (lambda c: abs(c.y) < 0.60 and c.x < 0.28 and p.z > 1.08 and p.x > -0.86 and (p - r.neck).length > 0.36)(q(p)), 0.03, 0.05)
        limb([r.C(0.40, 0.30, 0.10), r.C(0.05, 0.34, 0.44), r.C(-0.34, 0.10, 0.36), r.C(-0.56, -0.20, -0.02)], [0.04] * 4, BLK, 8, 4)
        a, c = r.C(-0.72, 0.10, -0.92), r.C(-0.62, -0.34, 0.20); limb([a, c], [0.15, 0.185], LE, 18, 1, round_=False); [limb([c.lerp(a, t), c.lerp(a, t + 0.08)], [0.205 - 0.03 * t] * 2, BLK, 18, 1, round_=False) for t in (0.03, 0.62)]; d = (c - a).normalized()
        for i in range(7): u = rz((0.11 * math.cos(i * 0.9), 0.11 * math.sin(i * 0.9), 0), 0); dart(c + u * 0.8 + d * (0.10 - 0.05 * (i % 3)), -(d + u * 0.9), 1.15, band=('#c23b22', '#1f6f86', '#d99a2b')[i % 3])
        return [v]
    monkey(r, {'cap': '#5d3f2a', 'back': '#a8713d', 'arm': '#cf965a', 'fore': '#8a603f', 'leg': '#a8713d', 'tail': '#a8713d', 'cheek': '#f6dcb2', 'chest': '#eec592'}, seed=5, dress=dress, dens=1.5); HD = flesh('skindark', '#5a4232')
    grip(r.hand[-1], (0.8, 0.2, -0.45), (0.3, 0, 1), HD, True); grip(r.hand[1], (0.55, -0.35, 0.75), (-0.75, 0, 0.55), HD); pava(r); return r, G

LAMP = []
def lantern(c, s=1.0):
    """A kerosene lantern: brass tank, glass, two side pipes, a bail."""
    n0 = len(parts.OBJ); BR = gold('brass', '#c08a35'); DK = steel('lanternsteel', '#3c5a5e', 0.42, 0.5); z = lambda p: [(a * s, r * s) for a, r in p]; c = V(c)
    lathe(c, z([(0, 0), (0, .40), (.05, .42), (.16, .42), (.24, .34), (.28, .20), (.34, .19), (.36, .24), (.40, .24)]), DK, 'Z', 40); lathe(c, z([(.395, .25), (.43, .26), (.45, .22), (.46, 0)]), BR, 'Z', 40)
    lathe(c, z([(1.06, .17), (1.09, .24), (1.13, .25), (1.15, .18), (1.28, .17), (1.31, .26), (1.35, .25), (1.43, .12), (1.45, 0)]), DK, 'Z', 40); lathe(c, z([(1.045, .2), (1.065, .26), (1.085, .2)]), BR, 'Z', 40)
    for k in (1, -1): limb([c + V((k * .24 * s, 0, .20 * s)), c + V((k * .44 * s, 0, .26 * s)), c + V((k * .45 * s, 0, .75 * s)), c + V((k * .42 * s, 0, 1.20 * s)), c + V((k * .20 * s, 0, 1.23 * s))], [.032 * s] * 5, DK, 10, 5)
    for z_ in (.62, .88): limb([c + V((.30 * s * math.cos(a), .30 * s * math.sin(a), z_ * s)) for a in np.linspace(0, math.tau, 33)], [.011 * s] * 33, BR, 6, 1)
    limb([c + V((-.43 * s, 0, 1.12 * s)), c + V((-.50 * s, -.02, 1.55 * s)), c + V((-.22 * s, -.05, 1.90 * s)), c + V((.22 * s, -.05, 1.90 * s)), c + V((.50 * s, -.02, 1.55 * s)), c + V((.43 * s, 0, 1.12 * s))], [.016 * s] * 6, DK, 8, 6)
    g = bpy.data.materials.new('glass'); g.use_nodes = True; N_, L_ = g.node_tree.nodes, g.node_tree.links; N_.clear(); o = N_.new('ShaderNodeOutputMaterial'); m1 = N_.new('ShaderNodeMixShader'); tr = N_.new('ShaderNodeBsdfTransparent'); tr.inputs[0].default_value = (1, .93, .80, 1); gl = N_.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = .05; lw = N_.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .30; ad = N_.new('ShaderNodeAddShader'); em = N_.new('ShaderNodeEmission'); em.inputs[0].default_value = (1, .55, .16, 1); em.inputs[1].default_value = .55
    L_.new(lw.outputs['Fresnel'], m1.inputs[0]); L_.new(tr.outputs[0], m1.inputs[1]); L_.new(gl.outputs[0], m1.inputs[2]); L_.new(m1.outputs[0], ad.inputs[0]); L_.new(em.outputs[0], ad.inputs[1]); L_.new(ad.outputs[0], o.inputs[0])
    lathe(c, z([(.45, .20), (.55, .27), (.70, .30), (.85, .285), (.98, .22), (1.07, .17)]), g, 'Z', 40)
    lathe(c + V((0, 0, .46 * s)), z([(0, .05), (.05, .085), (.13, .10), (.24, .065), (.36, .02), (.42, 0)]), glow('flame', '#ff8a1c', '#fff3b8', 9.0), 'Z', 20)
    LAMP.append((c + V((0, 0, .72 * s)), 150 * s))

def sandstone(name, col, seed=0.0):
    t = NT(name); b = lin(col); big = t.noise(.9, 5, .6); c = t.mix(t.ramp(big, .32, .70), dk(b, .66), dk(b, 1.12)); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(3.4, 7, .72), .50, .74), .55), c, lin('#8d6a48')); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(2.3, 6, .7, (1, 1, .25)), .58, .76), .5), c, lin('#6b6a4a')); c = t.mix(t.math('MULTIPLY', t.ramp(t.voro(26), .16, .05), .45), c, lin('#7c5a3a'))
    nz = t.nd('ShaderNodeSeparateXYZ'); t.l.new(t.geo.outputs['Normal'], nz.inputs[0]); c = t.mix(t.math('MULTIPLY', t.ramp(nz.outputs[2], .55, .95), t.ramp(t.noise(1.1, 6, .7), .55, .66)), c, lin('#8ea047')); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(.30), .25, .95)), .8), c, dk(b, .16))
    return t.done(c, .86, 0, [(t.noise(2.6, 7, .7), .9, .10), (t.noise(13, 6, .75), .7, .03)], spec=.25)
def wall(G):
    """The top of an old sandstone wall: worn blocks, grass in the joints, the far end broken away in steps."""
    R = np.random.default_rng(8); ST = sandstone('wallstone', '#e2bd85'); ST2 = sandstone('wallstone2', '#cfa672', 2.0); J = []
    from mathutils import noise as mn
    def block(c, s, m, k):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); bmesh.ops.scale(bm, vec=s, verts=bm.verts); bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.035, segments=2, affect='EDGES'); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=5, use_grid_fill=True)
        for v in bm.verts: q = (v.co + V(c)) * 1.6; n = V((mn.noise(q), mn.noise(q + V((9, 2, 5))), mn.noise(q + V((3, 7, 1))))); v.co += n * 0.05 + n.normalized() * 0.018 * mn.noise(q * 5)
        parts._add(bm, 'block', m, smooth=True, loc=c, rot=(R.normal(0, .012), R.normal(0, .012), R.normal(0, .02)))
    x0, x1 = -5.6, 2.75
    for row in range(13): # courses going down from the top
        z1 = G - row * 0.62; x = x0 + (0.45 if row % 2 else 0); end = x1 + (0.0, 0.40, 0.25, 0.75, .6, 1.0, .9, 1.25, 1.2, 1.5, 1.5, 1.7, 1.7)[row]
        while x < end - 0.2:
            w = R.uniform(0.95, 1.55); w = min(w, end - x) if end - x < 1.9 else w
            for iy, y in enumerate((-1.45, -0.20, 1.05)) if row == 0 else ((0, -1.50),): d = 1.24 if row == 0 else 1.35; block((x + w / 2, y + R.normal(0, .03), z1 - 0.31 + (R.uniform(-.03, .012) if row == 0 else 0)), (w - 0.012, d - 0.01, 0.612), ST if R.random() < .6 else ST2, 0); J.append((x, y - d / 2 + R.random() * d, z1 - 0.02))
            x += w
    box((-1.6, -.1, G - 4.3), (9.3, 3.9, 8.5), sandstone('mortar', '#a98f6c', 1.0), .05)
    R2 = np.random.default_rng(3); tufts([J[i] for i in R2.choice(len(J), 16, replace=False)], 2, 1.25, ('#86a83a', '#9dbb4c', '#6c9030'))
    tufts([(x, -2.10 + R2.uniform(-.1, .1), G - 0.05) for x in (-3.9, -3.1, 1.2, 1.35, 2.9, 3.1, -1.9)], 5, 1.9, ('#86a83a', '#a8c456', '#6c9030')); tufts([(2.85 + R2.uniform(-.25, .25), R2.uniform(-1.7, .4), G - 0.05 - 0.5 * (i % 2)) for i in range(9)], 6, 2.2, ('#86a83a', '#a8c456', '#6c9030'))
    return ST

def bush(c, R_, n, size, cols, seed, kind='round', eye=V((0, -1, .35)), up=.55, bend=.5, fold=.12, mat=None, red=0.0, wd=.98):
    """A rounded shrub: leaves face outwards, layer on layer, older and darker inside."""
    Rn = np.random.default_rng(seed); Q = []; c = V(c); S = V(R_)
    for i in range(n):
        v = V(Rn.normal(size=3)).normalized(); v.z = abs(v.z) * 1.0 - .22; 
        if v.dot(eye) < -.35: continue
        q = Rn.uniform(.62, 1.02); p = c + V((v.x * S.x, v.y * S.y, v.z * S.z)) * q; d = (V(Rn.normal(size=3)) * .55 + v * .5 + V((0, 0, .1))).normalized(); col = cols[int(Rn.integers(len(cols)))]; k = .45 + .55 * min(1, max(0, (q - .62) / .34)); rgb = np.array([int(col[j:j + 2], 16) for j in (1, 3, 5)]) * k; 
        if Rn.random() < red: rgb = np.array((196, 92, 44)) * k
        col = '#%02x%02x%02x' % tuple(int(x) for x in np.clip(rgb, 0, 255)); s = size * Rn.uniform(.7, 1.15); Q.append((p, d, v * up + V((0, 0, .6)) + eye * .5, s, s * wd, Rn.uniform(.1, bend), col, fold))
    return leaves(Q, mat or leafmat('grape', .30, .32, .5), kind, 8, 6)
def croton(c, n, L, seed, lean=(0, 0, 0)):
    """Crotons: long glossy leaves in green, yellow and red from one stem."""
    R = np.random.default_rng(seed); Q = []; c = V(c); pal = ('#c4321f', '#e0571f', '#f0a21e', '#a3203a', '#7c9a22', '#d8402a', '#f2c033')
    for i in range(n): t = i / n; a = i * 2.4 + R.normal(0, .15); e = .15 + 1.05 * t + R.normal(0, .1); d = V((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))) + V(lean); Q.append((c + V((0, 0, .55 * L * t)) + d * .05, d, (0, 0, 1), L * R.uniform(.75, 1.1) * (1 - .25 * t), L * .30, R.uniform(.5, 1.1), pal[int(R.integers(len(pal)))], .25))
    return leaves(Q, leafmat('croton', .28, .30, .6), 'leaf', 9, 4)

def flower(c, n, s, seed, col='#ef3b1c'):
    """One flamboyan blossom: five spoon petals, one of them pale, and long stamens."""
    R = np.random.default_rng(seed); n = V(n).normalized(); u = n.orthogonal().normalized(); v = n.cross(u); Q = []
    for i in range(5): a = i * math.tau / 5 + R.normal(0, .08); d = u * math.cos(a) + v * math.sin(a); Q.append((V(c), d + n * .55, n, s, s * .72, .9, '#ffd9a0' if i == 0 else col, .1))
    for i in range(6): a = i * math.tau / 6; Q.append((V(c), n + (u * math.cos(a) + v * math.sin(a)) * .35, u, s * .8, s * .05, .5, '#ffb07a', 0))
    return Q
def flamboyan():
    fresh(); R = np.random.default_rng(11); BK_ = bark('fbark', '#8a7460', '#4a3a2c'); W_ = []; P = []
    def arm(a, b, r0, r1, sag=.25, k=5, seed=0):
        a, b = V(a), V(b); q = [a.lerp(b, t) + V((0, 0, sag * 4 * t * (1 - t))) + V(np.random.default_rng(seed + i).normal(0, .07, 3)) * (0 < t < 1) for i, t in enumerate(np.linspace(0, 1, k))]; limb(q, list(np.linspace(r0, r1, k)), BK_, 10, 5); return q
    M = arm((-5.6, .3, 3.6), (.3, -.2, 1.7), .34, .09, .45, 7, 1); M2 = arm((-5.6, .5, 1.6), (-2.1, -.3, -.6), .22, .06, .35, 6, 7); M3 = arm((-3.9, .2, 3.6), (.9, .1, 3.0), .2, .05, .25, 7, 21)
    for B, n in ((M, 17), (M2, 9), (M3, 15)):
        L, _ = smoothed(B, [1] * len(B), 6)
        for i in range(n): q = L[int((.12 + .88 * (i + R.random() * .6) / n) * (len(L) - 1))]; e = q + V((R.uniform(-.5, 1.1), R.uniform(-.9, .5), R.uniform(-.75, .45))); limb([q, q.lerp(e, .5) + V((0, 0, .08)), e], [.045, .03, .016], BK_, 6, 3); P.append(e)
    Lf, Fl = [], []; g = ('#7fae2e', '#96c23c', '#5f9228', '#adcf52')
    for j, e in enumerate(P):
        for _ in range(7): # feathery fronds: pairs of side stalks, each with two rows of tiny leaves
            a = R.random() * math.tau; d = V((math.cos(a), math.sin(a) * .9 - .25, R.uniform(-.25, .5))).normalized(); Ls = R.uniform(.9, 1.35); s = d.cross(V((0, 0, 1))).normalized(); c = g[int(R.integers(4))]
            for t in np.linspace(.12, 1, 11):
                p = e + d * Ls * t - V((0, 0, .42 * t * t))
                for k in (1, -1):
                    sd = (s * k + d * .55 - V((0, 0, .22))).normalized(); ln = .34 * math.sin(math.pi * min(1, t * .82 + .12)) + .07; up = sd.cross(s * k).normalized()
                    for h in np.linspace(.15, 1, 7): w = d * .9 if 1 else 0; Lf.append((p + sd * ln * h, d + sd * .35, (0, -.3, 1), .115, .056, .2, c, 0)); Lf.append((p + sd * ln * h, -d + sd * .35, (0, -.3, 1), .115, .056, .2, c, 0))
        if R.random() < .95:
            for i in range(int(R.integers(7, 13))): v = V(R.normal(size=3)).normalized() + V((0, -.8, .35)); Fl += flower(e + v.normalized() * R.uniform(.12, .36), v, R.uniform(.17, .24), j * 31 + i, ('#f2401c', '#e62d18', '#ff5a24')[i % 3])
    leaves(Lf, leafmat('frond', .5, .45, .1), 'leaf', 2, 1); leaves(Fl, leafmat('bloom', .45, .40, .1), 'petal', 6, 4)

def shoot(W, H, eye, look, lens, shift=0.0):
    topcam.mirror_all(); sc, rig = topcam.setup(px, spp, 6, 0); RL.daylight(sc, rig)
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
    def sun(v, e, col, ang): l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = col; l.angle = ang; o = bpy.data.objects.new('s', l); sc.collection.objects.link(o); o.rotation_euler = (-Vector(v)).to_track_quat('-Z', 'Y').to_euler()
    sun((.85, -.42, .62), 4.6, (1, .80, .55), .03); sun((-.5, 1, .55), 1.9, (1, .86, .66), .10); sun((-.3, -1, .5), 1.1, (.62, .80, 1), 1.2)
    for c, e in LAMP: l = bpy.data.lights.new('lamp', 'POINT'); l.energy = e; l.color = (1, .50, .16); l.shadow_soft_size = .12; o = bpy.data.objects.new('lamp', l); sc.collection.objects.link(o); o.location = c
    b = sc.world.node_tree.nodes['Background']; b.inputs[1].default_value = 1.5; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = float(os.environ.get('EXP', .5)); sc.cycles.denoising_quality = 'HIGH'; sc.cycles.denoising_prefilter = 'ACCURATE'; sc.cycles.max_bounces = 6
    for mt in bpy.data.materials:
        for n in mt.node_tree.nodes if mt.node_tree else []:
            if n.type in ('AMBIENT_OCCLUSION', 'BEVEL'): n.samples = 4
    sc.render.resolution_x, sc.render.resolution_y = px, round(px * H / W); c = sc.camera; c.parent = None; c.data.type = 'PERSP'; c.data.lens = lens; c.data.sensor_fit = 'HORIZONTAL'; c.data.shift_y = shift; c.data.clip_end = 500; c.location = eye; c.rotation_euler = (V(look) - V(eye)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = out; bpy.ops.render.render(write_still=True)

if what == 'front':
    r, G = sitter(); group(0, 0, (-.50, -.45, G - G * 1.22), -.80, 1.22); wall(G); lantern((1.62, -1.15, G), 1.05)
    g = ('#7fae42', '#98c456', '#b0d468', '#67963c', '#c6e07c')
    bush((-4.1, 1.9, .2), (1.6, .9, 1.35), 480, .54, g, 1, red=.05); bush((-2.3, 1.9, .1), (1.5, .8, 1.15), 420, .50, g, 2, red=.05); bush((.7, 1.9, .55), (1.4, .8, 1.15), 430, .46, g, 3, red=.06); bush((2.0, 1.5, .25), (.9, .7, .85), 260, .38, g, 4, red=.08); bush((-4.8, -.2, .9), (1.2, .9, 1.7), 380, .56, g, 5, red=.06)
    for i, (x, y, z, n, L) in enumerate(((-3.9, -2.0, .55, 34, 1.15), (-3.15, -2.3, .10, 30, .95), (-4.5, -2.2, -.3, 30, 1.1), (-2.6, -2.35, -.30, 22, .66), (2.95, -1.75, -.75, 22, .60), (-4.1, -2.4, -3.2, 30, 1.0), (3.6, -2.0, -3.3, 30, .9), (-3.9, -2.4, -5.2, 30, 1.1), (3.7, -2.0, -5.6, 30, 1.1))): croton((x, y, z), n, L, i + 20)
    shoot(8, 11.6, (-.35, -14, 3.3), (-.35, 0, 2.0), 62, -.335)
elif what == 'trooper': # the Anti-Tank Trooper on a rocky point in the channel, launcher up, rifle towards the water
    import heavy; heavy.build('antitank_1', 6); o_ = bpy.data.objects.get('ORIGIN') or bpy.data.objects.new('ORIGIN', None); e = group(0, 0, (0, 0, 0), math.radians(float(os.environ.get('YAW', -66)))); bpy.context.scene.collection.objects.link(o_) if not o_.users_collection else 0; o_.parent = e
    RK = sandstone('point', '#b99d78', 1.0); [boulder(c_, r_, RK, i, 15) for i, (c_, r_) in enumerate((((0, .1, -.62), (1.45, 1.15, .68)), ((-1.35, -.1, -1.0), (.95, .8, .62)), ((1.4, .1, -1.0), (.95, .85, .66)), ((-.5, -.75, -1.25), (1.1, .6, .6)), ((.75, -.8, -1.3), (.85, .55, .5)), ((2.15, -.2, -1.45), (.6, .5, .4)), ((-2.1, -.1, -1.45), (.6, .5, .4))))]
    R_ = np.random.default_rng(4); tufts([(R_.uniform(-1.9, 1.9), R_.uniform(-.9, -.3), -.12 - .42 * abs(x_)) for x_ in R_.uniform(0, 1, 12)], 3, 1.5, ('#86a83a', '#a8c456', '#6c9030'))
    shoot(5.4, 5.6, (0, -19, 2.3), (0, 0, 1.0), 36 * 19 / 5.4)
elif what == 'dragon': # Cinderwyrm coming at El Morro: eight moments of a wing beat, four to a row
    import units; fresh(); units._M.clear()
    for i in range(8): units.put('boss_dragon_fly', (i % 4 * 2, 0, -(i // 4) * 2 + .06 * math.sin(i / 8 * math.tau)), 207, .98, pitch=4, roll=-16, bend=units.wingbeat(i / 8))
    for m in bpy.data.materials:
        for n in m.node_tree.nodes if m.node_tree and m.name.startswith('boss_dragon_fly') else []:
            if n.type == 'HUE_SAT': n.inputs['Value'].default_value = 2.6; x = m.node_tree.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[7].default_value = (1, .92, .95, 1); p_ = [q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'][0]; m.node_tree.links.new(n.outputs[0], x.inputs[6]); m.node_tree.links.new(x.outputs[2], p_.inputs['Base Color'])
    shoot(8, 4, (3, -90, 5.5), (3, 0, -.45), 36 * 90 / 8)
elif what == 'bloons': # five party balloons in a row, no strings (CSS draws those)
    fresh()
    for i, col in enumerate(('#ee1c12', '#ffb416', '#1f7fe8', '#33b53a', '#ff4f9a')):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=40, radius=1.0)
        for v in bm.verts: z = v.co.z; k = 1 - .20 * max(0.0, -z) ** 1.6; v.co.x *= k; v.co.y *= k; v.co.z = z * (1.12 if z > 0 else 1.28)
        t = NT('latex%d' % i); m = t.done(lin(col), .42, 0, (), coat=.25, sss=.35, sssc=(1, .4, .3)); x = (i - 2) * 2.3; parts._add(bm, 'b', m, smooth=True, loc=(x, 0, 0)); lathe((x, 0, -1.25), [(.06, 0), (.05, .06), (-.02, .05), (-.10, .17), (-.13, .15), (-.10, 0)], m, 'Z', 28)
    shoot(11.5, 2.8, (0, -60, 2), (0, 0, -.09), 188)
else: flamboyan(); shoot(8.4, 4.9, (-1.0, -12, .6), (-1.0, 0, 1.75), 49)
