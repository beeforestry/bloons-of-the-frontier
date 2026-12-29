"""Leaves, bark, soil, vines, moss: what plants (plants.py), the farmhand, the ghillie suit and the old stones are made of. Original work, no third-party meshes, textures or photos."""
from topcam import *
from parts import *
from real import *
from parts import _add
def leafmat(name='leafmat', rough=0.42, trans=0.30, coat=0.15):
    """Colour per leaf (attribute Col), veins from the leaf's own coordinates, light that comes through."""
    if name in parts._MATS: return parts._MATS[name]
    t = NT(name); a = t.attr('Col'); uv = t.nd('ShaderNodeUVMap'); uv.uv_map = 'leaf'; sp = t.nd('ShaderNodeSeparateXYZ'); t.l.new(uv.outputs[0], sp.inputs[0]); u, v = sp.outputs[0], sp.outputs[1]; mid = t.math('ABSOLUTE', t.math('SUBTRACT', u, 0.5)); rib = t.ramp(mid, 0.0, 0.05); side = t.math('ABSOLUTE', t.math('SINE', t.math('MULTIPLY', t.math('ADD', v, t.math('MULTIPLY', mid, -0.55)), 26.0))); side = t.ramp(side, 0.0, 0.25)
    c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, rib), 0.45), a, (0.42, 0.52, 0.20, 1)); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, side), 0.22), c, (0.30, 0.42, 0.14, 1)); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(6, 5, 0.65), 0.45, 0.72), 0.45), c, (0.16, 0.13, 0.04, 1)); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.35), 0.15, 0.95)), 0.75), c, (0.012, 0.02, 0.006, 1))
    m = t.done(c, rough, 0, [(side, 0.25, 0.015), (rib, 0.4, 0.02)], coat=coat); N_, L_ = m.node_tree.nodes, m.node_tree.links; b = [n for n in N_ if n.type == 'BSDF_PRINCIPLED'][0]; o = [n for n in N_ if n.type == 'OUTPUT_MATERIAL'][0]; tr = N_.new('ShaderNodeBsdfTranslucent'); L_.new(c, tr.inputs[0]); x = N_.new('ShaderNodeMixShader'); x.inputs[0].default_value = trans; L_.new(b.outputs[0], x.inputs[1]); L_.new(tr.outputs[0], x.inputs[2]); L_.new(x.outputs[0], o.inputs[0]); parts._MATS[name] = m; return m
def shape(t, kind):
    """Half width of a leaf at t (0 stalk - 1 tip)."""
    return {'leaf': math.sin(math.pi * min(1, t * 0.93 + 0.05)) ** 0.75 * (1 - 0.25 * t), 'petal': (0.35 + 0.75 * math.sin(math.pi * min(1, t * 0.80 + 0.08))) * (1 - max(0, (t - 0.72) / 0.28) ** 2 * 0.97), 'blade': (1 - t) ** 0.7 * (0.6 + 0.6 * t), 'scale': (1 - max(0, (t - 0.45) / 0.55) ** 1.7) * 0.95}[kind]
def leaves(L, mat=None, kind='leaf', nl=9, nw=4, name='leaves'):
    """L = [(root, direction, up, length, width, bend, colour, fold)]: one mesh of many leaves. bend = how far it droops (rad), fold = V along the rib."""
    vs, fs, uv, cs = [], [], [], []; mat = mat or leafmat(); R = np.random.default_rng(len(L) + 7)
    for root, d, up, ln, wd, bend, col, fold in L:
        d = V(d).normalized(); up = V(up); s = d.cross(up); s = s.normalized() if s.length > 1e-4 else d.orthogonal().normalized(); up = s.cross(d); p = V(root); b0 = len(vs); th = 0.0; wv = R.random() * 6
        c = np.clip(np.array(lin(col)[:3]) * R.uniform(0.78, 1.22) + R.normal(0, 0.006, 3), 0, 1)
        for i in range(nl + 1):
            t = i / nl; dd = d * math.cos(th) - up * math.sin(th); uu = up * math.cos(th) + d * math.sin(th); w = max(0.004, shape(t, kind)) * wd * 0.5
            for j in range(nw + 1): q = j / nw * 2 - 1; vs.append(p + s * w * q + uu * (abs(q) * w * fold + 0.05 * wd * math.sin(t * 9 + wv + q * 2) * abs(q))); cs.append((*(c * (0.82 + 0.3 * t)), 1)); uv.append((j / nw, t))
            p = p + dd * ln / nl; th += bend / nl
        for i in range(nl):
            for j in range(nw): a = b0 + i * (nw + 1) + j; fs.append((a, a + 1, a + nw + 2, a + nw + 1))
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.materials.append(mat); a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.array(cs, np.float32).ravel()); ul = me.uv_layers.new(name='leaf'); li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); ul.data.foreach_set('uv', np.array(uv, np.float32)[li].ravel()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o['part'] = parts._part[0]; o['mirror'] = False; o['smooth'] = False; parts.OBJ.append(o); return o
@cached
def bark(name, col='#5c4430', dark='#2a1c12', moss=0.0, sc=1.0, lava=None):
    t = NT(name); b, d = lin(col), lin(dark); r = t.voro(5.0 * sc, 'DISTANCE_TO_EDGE', (1, 1, 0.28)); c = t.mix(t.ramp(r, 0.02, 0.22), d, b); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(4 * sc, 6, 0.65), 0.4, 0.72), 0.6), c, dk(b, 1.8)); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(12 * sc, 5, 0.7), 0.5, 0.7), 0.5), c, dk(d, 0.6)); nz = t.nd('ShaderNodeSeparateXYZ'); t.l.new(t.geo.outputs['Normal'], nz.inputs[0])
    if moss: c = t.mix(t.math('MULTIPLY', t.math('MULTIPLY', t.ramp(nz.outputs[2], 0.1, 0.8), t.ramp(t.noise(2.2, 6, 0.7), 0.62 - 0.35 * moss, 0.70 - 0.30 * moss)), 0.95), c, lin('#56682a'))
    c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.3), 0.2, 0.95)), 0.8), c, dk(d, 0.3)); m = t.done(c, 0.86, 0, [(r, 0.9, 0.08), (t.noise(16 * sc, 6, 0.7), 0.6, 0.04)], spec=0.25)
    if lava: # fire in the cracks
        N_, L_ = m.node_tree.nodes, m.node_tree.links; p = [n for n in N_ if n.type == 'BSDF_PRINCIPLED'][0]; k = t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(r, 0.0, 0.05)), t.ramp(t.noise(1.8, 4), 0.42, 0.58)); p.inputs['Emission Color'].default_value = lin(lava); L_.new(t.math('MULTIPLY', k, 5.0), p.inputs['Emission Strength'])
    return m
@cached
def stem(name, col='#5f7f34', rib=1.0):
    t = NT(name); b = lin(col); c = t.mix(t.ramp(t.noise(3, 5, 0.6), 0.35, 0.7), dk(b, 0.6), dk(b, 1.15)); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(14, 4, 0.7), 0.56, 0.7), 0.5), c, lin('#6a5a2a')); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.3), 0.2, 0.95)), 0.8), c, dk(b, 0.12)); return t.done(c, 0.42, 0, [(t.noise(22, 3, 0.6, (1, 1, 0.15)), 0.35 * rib, 0.03), (t.noise(6, 4), 0.25, 0.05)], coat=0.2, sss=0.08, sssc=(0.4, 1.0, 0.2))
@cached
def soil(name='soil', col='#3f2c1c'):
    t = NT(name); b = lin(col); c = t.mix(t.ramp(t.noise(7, 8, 0.75), 0.35, 0.7), dk(b, 0.45), dk(b, 1.5)); c = t.mix(t.ramp(t.voro(16), 0.10, 0.02), c, lin('#8a7a62')); return t.done(c, 0.95, 0, [(t.noise(8, 8, 0.75), 1.0, 0.12), (t.voro(12), 0.6, 0.05)], spec=0.2)
@cached
def rock(name, col='#77736a', moss=0.35, sc=1.0, blocks=0.0, light=1.5):
    t = NT(name); b = lin(col); c = t.mix(t.ramp(t.noise(1.8 * sc, 8, 0.7), 0.35, 0.68), dk(b, 0.50), dk(b, 1.15)); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(9 * sc, 6, 0.75), 0.52, 0.70), 0.7), c, dk(b, light)); c = t.mix(t.math('MULTIPLY', t.edge(0.07), 0.45), c, dk(b, light * 1.1)); cr = t.voro(1.6 * sc, 'DISTANCE_TO_EDGE'); H = [(t.noise(3 * sc, 9, 0.72), 0.9, 0.16), (t.noise(24 * sc, 5, 0.7), 0.35, 0.02)]; c = t.mix(t.math('MULTIPLY', t.ramp(cr, 0.03, 0.0), 0.55), c, dk(b, 0.12)); H.append((t.ramp(cr, 0.0, 0.04), 0.6, 0.05))
    nz = t.nd('ShaderNodeSeparateXYZ'); t.l.new(t.geo.outputs['Normal'], nz.inputs[0])
    if moss: k = t.math('MULTIPLY', t.ramp(nz.outputs[2], 0.05, 0.8), t.ramp(t.noise(1.5, 7, 0.72), 0.66 - 0.4 * moss, 0.72 - 0.34 * moss)); g = t.mix(t.ramp(t.noise(9, 5, 0.7), 0.35, 0.7), lin('#3c4a1a'), lin('#7d8f38')); c = t.mix(k, c, g); H.append((t.math('MULTIPLY', k, t.noise(30, 4, 0.7)), 0.8, 0.06))
    c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.6), 0.15, 0.95)), 0.8), c, dk(b, 0.10)); return t.done(c, 0.88, 0, H, spec=0.3)
@cached
def ice(name='ice', col='#7fb8e0', deep='#1f5f9a'):
    t = NT(name); b, d = lin(col), lin(deep); lw = t.nd('ShaderNodeLayerWeight'); lw.inputs[0].default_value = 0.4; c = t.mix(lw.outputs['Facing'], d, b); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(5, 7, 0.7), 0.5, 0.72), 0.75), c, (0.85, 0.93, 1.0, 1)); c = t.mix(t.math('MULTIPLY', t.edge(0.07), 0.8), c, (0.92, 0.97, 1.0, 1)); return t.done(c, 0.12, 0, [(t.noise(4, 6, 0.65), 0.5, 0.10), (t.voro(7, 'DISTANCE_TO_EDGE'), 0.25, 0.03)], coat=0.6, sss=0.35, sssc=(0.3, 0.7, 1.0))
def lump(c, r, mat, disp=0.25, seed=0, rough=0.18, voxel=0.05, flat=0.0, name='lump', noise=0.6):
    """A boulder, clod or nut: a ball pushed in and out."""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1.0); from mathutils import noise as mn; o_ = V((seed * 3.7, seed * 1.3, seed * 2.1)); R = V(r if isinstance(r, tuple) else (r, r, r))
    for v in bm.verts: n = v.co.normalized(); k = 1 + disp * mn.fractal(n * (1.0 / noise) + o_, 1.0, 2.1, 3) + rough * 0.4 * mn.fractal(n * 4 + o_, 0.8, 2.1, 3); v.co = V((n.x * R.x * k, n.y * R.y * k, max(-flat if flat else -9, n.z * R.z * k)))
    return _add(bm, name, mat, smooth=True, loc=c)
def boulder(c, r, mat, seed=0, cuts=14, name='boulder'):
    """A rock with broken faces: a ball cut by planes, then worn."""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1.0); R = np.random.default_rng(seed); from mathutils import noise as mn; P = [(V(q).normalized(), R.uniform(0.68, 0.94)) for q in R.normal(size=(cuts, 3))]; s = V(r if isinstance(r, tuple) else (r, r, r)); o_ = V((seed * 2.3, seed, 0))
    for v in bm.verts:
        n = v.co.normalized(); k = 1.0
        for p, d in P: q = n.dot(p); k = min(k, d / q) if q > 1e-3 else k
        k *= 1 + 0.07 * mn.fractal(n * 3 + o_, 0.9, 2.1, 4); v.co = V((n.x * s.x * k, n.y * s.y * k, n.z * s.z * k))
    o = _add(bm, name, mat, loc=c); [setattr(p, 'use_smooth', True) for p in o.data.polygons]; return o
def scatter(n, r0, r1, seed=0): R = np.random.default_rng(seed); a = R.random(n) * math.tau; q = np.sqrt(R.uniform(r0 * r0, r1 * r1, n)); return [(q[i] * math.cos(a[i]), q[i] * math.sin(a[i])) for i in range(n)]
def mound(R=1.5, h=0.32, mat=None, seed=1, pebbles=26):
    """The heap of earth a plant stands in, thinning out into the grass."""
    from mathutils import noise as mn; bm = bmesh.new(); G = [[] for _ in range(15)]
    for i in range(15):
        t = i / 14
        for j in range(64): a = j / 64 * math.tau; e = 1 + 0.16 * mn.noise(V((math.cos(a) * 1.7, math.sin(a) * 1.7, seed * 3))); q = t * R * e; z = h * (1 - t ** 1.6) + 0.10 * mn.fractal(V((q * math.cos(a), q * math.sin(a), seed)) * 3.0, 0.8, 2.1, 4) * (1 - t * 0.7) - 0.03 * (t > 0.99); G[i].append(bm.verts.new((q * math.cos(a), q * math.sin(a), max(z, -0.03))))
    for A, B in zip(G, G[1:]):
        for j in range(64): bm.faces.new((A[j], A[(j + 1) % 64], B[(j + 1) % 64], B[j]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); m = mat or soil(); o = _add(bm, 'mound', m, smooth=True); Q = np.random.default_rng(seed); 
    for x, y in scatter(pebbles, 0.3, R * 1.05, seed): s = Q.uniform(0.03, 0.09); lump((x, y, h * (1 - min(1, math.hypot(x, y) / R) ** 1.6) + s * 0.3), (s * 1.3, s, s * 0.8), m if Q.random() < 0.7 else rock('pebble', '#8a8274', 0), 0.3, int(Q.integers(99)))
    return o
def rosette(n, L, W_, col, z=0.2, r=0.15, lift=0.6, bend=1.2, seed=0, kind='leaf', rows=2, mat=None):
    """A wreath of broad leaves round the foot of a plant."""
    R = np.random.default_rng(seed); Q = []
    for k in range(rows):
        for i in range(n): a = (i + 0.5 * k + R.uniform(-0.18, 0.18)) / n * math.tau; d = V((math.cos(a), math.sin(a), 0)); e = lift + 0.35 * k + R.uniform(-0.12, 0.12); f = 1 - 0.22 * k; dd = d * math.cos(e) + V((0, 0, math.sin(e))); Q.append((d * r + V((0, 0, z + 0.05 * k)), dd, V((0, 0, 1)) * math.cos(e) - d * math.sin(e), L * f * R.uniform(0.85, 1.12), W_ * f, bend, col, 0.28))
    return leaves(Q, mat, kind)
def vine(P, r, m, leaf=None, n=8, seed=0, L=0.22): limb(P, [r] * len(P), m, 8, 5); Q, _ = smoothed(P, [1] * len(P), 6); R = np.random.default_rng(seed); leaf and leaves([(V(Q[i]), V(R.normal(size=3)) + V((0, 0, 0.8)), (0, 0, 1), L * R.uniform(0.7, 1.2), L * 0.6, 0.8, leaf, 0.2) for i in R.integers(0, len(Q), n)])
