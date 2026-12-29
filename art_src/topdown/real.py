"""The photoreal finish: bodies grown over bones into one skin, real hair, cloth with folds, worn metal, chitin, and daylight from an open sky.
Used on top of topcam.py (same view, headings, sun direction). Original work, no third-party meshes, textures or photos.

bone(a, b, ra, rb, ...) collects a body; skin() melts the bones into one smooth surface; shell() cuts clothes out of the same body a little further out; fur() grows hair along the bones.
paint() here replaces parts.paint with the same arguments, so models built from hard parts (the tank) get real paint, chips, dust and streaks without being rebuilt."""
import math, numpy as np, bpy, bmesh
import parts, topcam
from parts import _add, lin
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
V = Vector

# ------------------------------------------------------------------ materials
class NT:
    """Short hand for building a material."""
    def __init__(s, name, rest=True):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.n = s.m.node_tree.nodes; s.l = s.m.node_tree.links; s.n.clear(); s.geo = s.nd('ShaderNodeNewGeometry')
        s.pos = s.geo.outputs['Position']; s.sep = s.nd('ShaderNodeSeparateXYZ'); s.l.new(s.pos, s.sep.inputs[0])
    def nd(s, t, **k):
        n = s.n.new(t)
        for a, v in k.items(): setattr(n, a, v)
        return n
    def put(s, v, sock):
        if hasattr(v, 'links') or hasattr(v, 'is_output'): s.l.new(v, sock)
        else: sock.default_value = v
    def math(s, op, a, b=0.0, clamp=False):
        n = s.nd('ShaderNodeMath', operation=op, use_clamp=clamp); s.put(a, n.inputs[0]); s.put(b, n.inputs[1]); return n.outputs[0]
    def mix(s, f, a, b, mode='MIX'):
        n = s.nd('ShaderNodeMix', data_type='RGBA', blend_type=mode, clamp_factor=True); s.put(f, n.inputs[0]); s.put(a, n.inputs[6]); s.put(b, n.inputs[7]); return n.outputs[2]
    def noise(s, sc, det=4.0, ro=0.55, stretch=None, dist=0.0):
        n = s.nd('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = det; n.inputs['Roughness'].default_value = ro; n.inputs['Distortion'].default_value = dist; v = s.pos
        if stretch: mp = s.nd('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; s.l.new(v, mp.inputs[0]); v = mp.outputs[0]
        s.l.new(v, n.inputs['Vector']); return n.outputs[0]
    def voro(s, sc, feature='F1', stretch=None):
        n = s.nd('ShaderNodeTexVoronoi', feature=feature); n.inputs['Scale'].default_value = sc; v = s.pos
        if stretch: mp = s.nd('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; s.l.new(v, mp.inputs[0]); v = mp.outputs[0]
        s.l.new(v, n.inputs['Vector']); return n.outputs['Distance']
    def ramp(s, v, a, b, lo=0.0, hi=1.0):
        n = s.nd('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); s.l.new(v, n.inputs[0]); n.inputs[1].default_value = a; n.inputs[2].default_value = b; n.inputs[3].default_value = lo; n.inputs[4].default_value = hi; return n.outputs[0]
    def ao(s, d=0.3):
        n = s.nd('ShaderNodeAmbientOcclusion', samples=8); n.inputs['Distance'].default_value = d; return n.outputs['AO']
    def edge(s, r=0.04):
        b = s.nd('ShaderNodeBevel', samples=5); b.inputs['Radius'].default_value = r; d = s.nd('ShaderNodeVectorMath', operation='DOT_PRODUCT'); s.l.new(b.outputs[0], d.inputs[0]); s.l.new(s.geo.outputs['Normal'], d.inputs[1]); return s.ramp(s.math('SUBTRACT', 1.0, d.outputs['Value']), 0.015, 0.12)
    def attr(s, name): return s.nd('ShaderNodeAttribute', attribute_name=name).outputs['Color']
    def done(s, col, rough, metal=0.0, bumps=(), sss=0.0, coat=0.0, alpha=None, sheen=0.0, spec=0.5, sssc=None):
        b = s.nd('ShaderNodeBsdfPrincipled'); s.put(col, b.inputs['Base Color']); s.put(rough, b.inputs['Roughness']); s.put(metal, b.inputs['Metallic']); b.inputs['Specular IOR Level'].default_value = spec
        if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Scale'].default_value = 0.08; b.inputs['Subsurface Radius'].default_value = sssc or (1.0, 0.35, 0.2)
        if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.18
        if sheen: b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Sheen Roughness'].default_value = 0.5
        if alpha is not None: s.put(alpha, b.inputs['Alpha'])
        nrm = None
        for h, st, d in bumps: p = s.nd('ShaderNodeBump'); p.inputs['Strength'].default_value = st; p.inputs['Distance'].default_value = d; s.l.new(h, p.inputs['Height']); nrm and s.l.new(nrm, p.inputs['Normal']); nrm = p.outputs[0]
        if nrm: s.l.new(nrm, b.inputs['Normal'])
        o = s.nd('ShaderNodeOutputMaterial'); s.l.new(b.outputs[0], o.inputs[0]); return s.m
dk = lambda c, f: tuple(v * f for v in c[:3]) + (1.0,)
def cached(f):
    d = (f.__defaults__ or ('',))[0]
    def g(name=d, *a, **k):
        if name not in parts._MATS: parts._MATS[name] = f(name, *a, **k)
        return parts._MATS[name]
    return g
@cached
def paint(name, col, dark, edge, rough=0.6, metal=0.0, panel=0.0, grime=0.5, wear=0.6, blotch=0.35, scale=1.0, line=0.018):
    """Real painted or bare metal: one honest colour, chips along the edges down to steel, dust on top, oil in the corners, runs down the sides."""
    if metal >= 0.25: return _steel(name, col, rough)
    t = NT(name); g = sum(lin(col)[:3]) / 3; base = tuple((0.62 if panel else 0.88) * (0.92 * v + 0.08 * g) for v in lin(col)[:3]) + (1.0,); H = []
    c = t.mix(t.ramp(t.noise(1.3, 6, 0.65), 0.35, 0.68), dk(base, 0.62), dk(base, 1.12))
    if panel: # big armour: a second tone sprayed on in patches, plates bolted together
        c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(0.62, 3, 0.5, None, 0.8), 0.52, 0.56), 0.62), c, dk(lin(dark), 0.85)); ns = t.nd('ShaderNodeSeparateXYZ'); t.l.new(t.geo.outputs['True Normal'], ns.inputs[0]); ax = [t.math('ABSOLUTE', ns.outputs[i]) for i in range(3)]
        def br(u, v, off):
            cb = t.nd('ShaderNodeCombineXYZ'); t.l.new(t.math('ADD', u, off), cb.inputs[0]); t.l.new(t.math('ADD', v, off * 0.37), cb.inputs[1]); b = t.nd('ShaderNodeTexBrick', offset=0.37, squash=1.6, squash_frequency=3); t.l.new(cb.outputs[0], b.inputs['Vector'])
            for k, q in (('Scale', 1.0), ('Brick Width', panel * 1.4), ('Row Height', panel * 0.8), ('Mortar Size', line * 0.7), ('Mortar Smooth', 0.4)): b.inputs[k].default_value = q
            return b.outputs['Fac']
        X, Y, Z = t.sep.outputs; f = lambda i, a, b: t.math('MULTIPLY', t.math('GREATER_THAN', ax[i], t.math('MAXIMUM', ax[a], ax[b])), br(*((Y, Z, 0.57), (X, Z, 0.83), (X, Y, 0.31))[i])); seam = t.math('ADD', t.math('ADD', f(0, 1, 2), f(1, 0, 2)), f(2, 0, 1), True)
        c = t.mix(t.math('MULTIPLY', seam, 0.8), c, dk(base, 0.16)); H.append((t.math('SUBTRACT', 1.0, seam), 0.6, 0.03))
    nz = t.nd('ShaderNodeSeparateXYZ'); t.l.new(t.geo.outputs['Normal'], nz.inputs[0]); up = t.ramp(nz.outputs[2], 0.35, 0.95)
    c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(5.0, 6, 0.72, (0.35, 1.6, 0.35)), 0.50, 0.68), 0.75 * grime), c, lin('#2b2117')) # oil and rain
    dust = t.math('MULTIPLY', t.math('MULTIPLY', up, t.ramp(t.noise(2.0, 7, 0.68), 0.42, 0.66)), 0.62 * grime); c = t.mix(dust, c, lin('#6f5d42'))
    sc = t.math('MULTIPLY', t.edge(0.06), t.ramp(t.noise(6.0, 6, 0.72), 0.42, 0.54)); chip = t.math('MAXIMUM', sc, t.math('MULTIPLY', t.ramp(t.noise(10.0, 6, 0.78), 0.66, 0.69), 0.8)); c = t.mix(t.math('MULTIPLY', chip, 0.9 * wear, True), c, lin('#4a443d'))
    occ = t.ramp(t.ao(0.5), 0.25, 1.0); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, occ), 0.80 + 0.2 * grime, True), c, lin('#100c09')); low = t.math('MULTIPLY', t.ramp(t.sep.outputs[2], 1.5, 0.2), t.ramp(t.noise(2.6, 6, 0.65), 0.28, 0.6)); c = t.mix(t.math('MULTIPLY', low, 0.95 * grime, True), c, lin('#574530'))
    r = t.math('ADD', t.math('MULTIPLY', t.ramp(t.noise(4.0, 6, 0.65), 0.3, 0.7), 0.28), max(0.42, rough - 0.10)); r = t.math('ADD', r, t.math('MULTIPLY', dust, 0.5), True); H.append((t.noise(30.0, 4, 0.6), 0.14, 0.012)); H.append((t.noise(3.0, 3), 0.12, 0.05)); H.append((chip, -0.25, 0.01)); return t.done(c, r, t.math('MULTIPLY', chip, 0.6), H)
@cached
def glow(name, col, core, strength, flat=False):
    """A lamp behind dirty glass: hot in the middle, its own colour at the rim. shoot() knows it by m['glow']."""
    t = NT(name); lw = t.nd('ShaderNodeLayerWeight'); lw.inputs[0].default_value = 0.35; f = t.math('MULTIPLY', t.math('SUBTRACT', 1.0, lw.outputs['Facing']), t.ramp(t.noise(4.5, 6, 0.7), 0.46, 0.66)); f = t.math('ADD', t.math('MULTIPLY', t.ramp(t.noise(2.0, 3), 0.2, 0.8), 0.22), 0.06) if flat else f; c = t.mix(f, dk(lin(col), 0.5 if flat else 0.30), lin(core)); e = t.nd('ShaderNodeEmission'); t.l.new(c, e.inputs[0]); e.inputs[1].default_value = 0.85 * strength; b = t.nd('ShaderNodeBsdfPrincipled'); b.inputs['Base Color'].default_value = dk(lin(col), 0.12); b.inputs['Roughness'].default_value = 0.2; a = t.nd('ShaderNodeAddShader'); t.l.new(e.outputs[0], a.inputs[0]); t.l.new(b.outputs[0], a.inputs[1]); o = t.nd('ShaderNodeOutputMaterial'); t.l.new(a.outputs[0], o.inputs[0]); t.m['glow'] = col; t.m['core'] = core; t.m['strength'] = strength; return t.m
def _steel(name, col, rough=0.35, ham=0.35):
    t = NT(name); b = lin(col); g = sum(b[:3]) / 3; b = tuple(0.55 * v + 0.45 * g for v in b[:3]) + (1.0,)
    c = t.mix(t.ramp(t.noise(3.0, 6, 0.65), 0.3, 0.72), dk(b, 0.70), dk(b, 1.15)); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(9.0, 5, 0.7), 0.60, 0.74), 0.40), c, lin('#3a2a1c')); c = t.mix(t.math('MULTIPLY', t.edge(0.05), 0.5), c, dk(b, 1.2)); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.25), 0.2, 0.95)), 0.8), c, lin('#0f0c0a'))
    r = t.math('ADD', t.math('MULTIPLY', t.ramp(t.noise(8.0, 6, 0.7), 0.3, 0.75), 0.30), max(0.22, rough - 0.08)); return t.done(c, r, 0.92, [(t.noise(5.0, 2), ham * 0.5, 0.05), (t.noise(60.0, 2, 0.6, (1, 1, 6)), 0.08, 0.006)])
@cached
def steel(name, col='#8f969c', rough=0.35, ham=0.35): return _steel(name, col, rough, ham)
@cached
def gold(name, col='#b98a3a', rough=0.32):
    t = NT(name); b = lin(col); b = (min(1, b[0] * 1.35), b[1] * 1.02, b[2] * 0.42, 1.0); c = t.mix(t.ramp(t.noise(4.0, 6, 0.65), 0.3, 0.7), dk(b, 0.62), dk(b, 1.1)); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.25), 0.2, 0.95)), 0.85), c, lin('#1c0e04')); return t.done(c, t.math('ADD', t.math('MULTIPLY', t.ramp(t.noise(9.0, 5, 0.7), 0.3, 0.75), 0.25), rough), 0.85, [(t.noise(6.0, 3), 0.15, 0.04)])
@cached
def leather(name, col, quilt=0.0, fold=0.5):
    t = NT(name); b = lin(col); c = t.mix(t.ramp(t.noise(2.0, 6, 0.6), 0.32, 0.7), dk(b, 0.62), dk(b, 1.12)); c = t.mix(t.math('MULTIPLY', t.edge(0.05), 0.5), c, dk(b, 2.4)); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(13, 4, 0.7), 0.58, 0.72), 0.45), c, dk(b, 2.0))
    H = [(t.voro(26.0, 'DISTANCE_TO_EDGE'), 0.22, 0.012), (t.noise(3.4, 3, 0.5, None, 1.2), fold, 0.10)]
    if quilt: # stitched diamonds
        X, Y, Z = t.sep.outputs; f = lambda s_: t.math('ABSOLUTE', t.math('SINE', t.math('MULTIPLY', t.math('ADD', t.math('ADD', X, t.math('MULTIPLY', Z, 0.7)), t.math('MULTIPLY', Y, s_)), math.pi / quilt))); q = t.math('MINIMUM', f(1.0), f(-1.0)); q = t.ramp(q, 0.0, 0.55); H.append((q, 0.9, 0.06)); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(q, 0.0, 0.35)), 0.75), c, dk(b, 0.22))
    c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.25), 0.2, 0.95)), 0.8), c, dk(b, 0.12)); return t.done(c, t.math('ADD', t.math('MULTIPLY', t.ramp(t.noise(6, 4), 0.3, 0.7), 0.22), 0.55), 0, H, spec=0.35)
@cached
def cloth(name, col, camo=None, fold=0.8, sc=4.0):
    t = NT(name); b = lin(col); c = b
    if camo:
        for i, (k, s_) in enumerate(camo): c = t.mix(t.ramp(t.noise(s_, 2.5, 0.5, None, 0.6 + i * 0.3), 0.515 + 0.015 * i, 0.545 + 0.015 * i), c, lin(k))
    c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(2.5, 6, 0.6), 0.35, 0.75), 0.45), c, dk(b, 0.45)); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(4.0, 5), 0.5, 0.8), 0.12), c, lin('#7d6d52'))
    c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.25), 0.2, 0.95)), 0.75), c, dk(b, 0.12)); return t.done(c, 0.92, 0, [(t.noise(sc, 3, 0.55, None, 1.5), fold, 0.10), (t.noise(70, 2), 0.12, 0.008)], sheen=0.25, spec=0.25)
@cached
def flesh(name, col='#9a7558', wrinkle=0.5):
    t = NT(name); a = t.attr('Col') if col is None else lin(col); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(7, 5), 0.4, 0.7), 0.35), a, dk(lin('#5a3626'), 0.8)); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.2), 0.2, 0.95)), 0.75), c, lin('#1b0f0a')); return t.done(c, 0.52, 0, [(t.noise(18, 4, 0.6, None, 0.8), wrinkle * 0.5, 0.03)], sss=0.15)
@cached
def chitin(name, col, dark, light, gloss=0.32, scale=1.0, bump=0.7):
    """Shell of a living thing: colour runs from dark joints to paler wear, pores, fine ridges, a waxy shine."""
    t = NT(name); b, d, l = lin(col), lin(dark), lin(light); c = t.mix(t.ramp(t.noise(2.2 * scale, 6, 0.62, None, 0.5), 0.30, 0.70), d, b); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(5.5 * scale, 6, 0.7), 0.54, 0.74), 0.6), c, l); c = t.mix(t.math('MULTIPLY', t.edge(0.06), 0.45), c, l); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(19 * scale, 3, 0.6), 0.58, 0.70), 0.55), c, dk(d, 0.45))
    c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.28), 0.15, 0.92)), 0.85), c, dk(d, 0.18)); r = t.math('ADD', t.math('MULTIPLY', t.ramp(t.noise(7 * scale, 5, 0.65), 0.3, 0.7), 0.30), gloss)
    return t.done(c, r, 0, [(t.noise(6 * scale, 6, 0.65, None, 0.4), bump, 0.07), (t.voro(30 * scale), 0.25, 0.012)], coat=0.35, sss=0.06)
@cached
def wood(name, col='#8a6338'): t = NT(name); b = lin(col); g_ = t.noise(5, 7, 0.65, (4.5, 0.45, 4.5), 0.4); c = t.mix(t.ramp(g_, 0.32, 0.68), dk(b, 0.50), dk(b, 1.15)); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.3), 0.2, 0.95)), 0.7), c, dk(b, 0.12)); return t.done(c, 0.62, 0, [(g_, 0.3, 0.03)], coat=0.1)
@cached
def plain(name, col, rough=0.5, metal=0.0, coat=0.0): t = NT(name); b = lin(col); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(8, 5), 0.35, 0.7), 0.5), b, dk(b, 0.5)); return t.done(c, rough, metal, (), coat=coat)
@cached
def hair(name, rough=0.42):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; n.clear(); a = n.new('ShaderNodeAttribute'); a.attribute_name = 'hue'; i = n.new('ShaderNodeHairInfo'); mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1.0; r = n.new('ShaderNodeMapRange'); r.inputs[3].default_value = 0.38; r.inputs[4].default_value = 1.45
    l.new(i.outputs['Intercept'], r.inputs[0]); l.new(a.outputs['Color'], mx.inputs[6]); l.new(r.outputs[0], mx.inputs[7]); d = n.new('ShaderNodeBsdfPrincipled'); l.new(mx.outputs[2], d.inputs['Base Color']); d.inputs['Roughness'].default_value = rough + 0.16; d.inputs['Specular IOR Level'].default_value = 0.35; tr = n.new('ShaderNodeBsdfTranslucent'); l.new(mx.outputs[2], tr.inputs[0]); ms = n.new('ShaderNodeMixShader'); ms.inputs[0].default_value = 0.22; l.new(d.outputs[0], ms.inputs[1]); l.new(tr.outputs[0], ms.inputs[2]); o = n.new('ShaderNodeOutputMaterial'); l.new(ms.outputs[0], o.inputs[0]); return m

# ------------------------------------------------------------------ bodies
class Body:
    """Bones with thickness. tag = what grows or lies there (used by the colour function)."""
    def __init__(s): s.b = []
    def bone(s, a, b, ra, rb, tag='', flow=None, flat=1.0): s.b.append((V(a), V(b), ra, rb, tag, V(flow) if flow else None, flat)); return s
    def chain(s, P, R, tag='', soft=4, flow=None):
        if soft > 1 and len(P) > 2: P, R = topcam.smoothed(P, R, soft)
        for i in range(len(P) - 1): s.bone(P[i], P[i + 1], R[i], R[i + 1], tag, flow)
        return s
    def ball(s, c, r, tag='', flow=(-1, 0, -0.2), rot=(0, 0, 0)): s.b.append((V(c), V(c), r if isinstance(r, tuple) else (r, r, r), rot, tag, V(flow), None)); return s
    def pieces(s, grow=0.0, tags=None):
        from mathutils import Euler; out = []
        for a, b, ra, rb, tag, flow, flat in s.b:
            if tags and tag not in tags: continue
            bm = bmesh.new()
            if flat is None: bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=1.0); bmesh.ops.scale(bm, vec=tuple(q + grow for q in ra), verts=bm.verts); M = Matrix.Translation(a) @ Euler(rb).to_matrix().to_4x4()
            else:
                d = b - a; L = max(d.length, 1e-4); n = 16; R = []; z = d / L
                for k in range(-4, 1): t = k / 4 * math.pi / 2; R.append((ra + grow, 0.0 + (ra + grow) * math.sin(t), math.cos(t)))
                prof = [(q[1], q[0] * q[2]) for q in R] + [(L + (rb + grow) * math.sin(k / 4 * math.pi / 2), (rb + grow) * math.cos(k / 4 * math.pi / 2)) for k in range(0, 5)]; rings = [[bm.verts.new((max(r, 1e-4) * math.cos(i / n * math.tau), max(r, 1e-4) * math.sin(i / n * math.tau), h)) for i in range(n)] for h, r in prof]
                for A, B in zip(rings, rings[1:]):
                    for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
                bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1]); M = Matrix.Translation(a) @ z.to_track_quat('Z', 'Y').to_matrix().to_4x4()
            bm.transform(M); out.append(bm)
        return out
    def near(s, P):
        """For points P (n, 3): index of the bone each belongs to and the way its hair runs."""
        D = np.full(len(P), 1e9); I = np.zeros(len(P), int); F = np.zeros((len(P), 3))
        for i, (a, b, ra, rb, tag, flow, flat) in enumerate(s.b):
            a_, d = np.array(a), np.array(b - a); L2 = max(float(d @ d), 1e-9); t = np.clip(((P - a_) @ d) / L2, 0, 1); r = (min(ra) if flat is None else ra + (rb - ra) * t); q = np.linalg.norm(P - a_ - t[:, None] * d, axis=1) / r if flat is not None else np.linalg.norm((P - a_) / np.array(ra), axis=1)
            w = q < D; D[w] = q[w] if np.ndim(q) else q; I[w] = i; F[w] = np.array(flow) if flow else d / math.sqrt(L2)
        return I, F
def melt(pieces, mat, voxel=0.035, smooth=6, name='skin', keep=None, thick=0.0, disp=0.0, seed=0):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    for p in pieces: t = bpy.data.meshes.new('t'); p.to_mesh(t); p.free(); bm.from_mesh(t); bpy.data.meshes.remove(t)
    ob = _add(bm, name, mat, smooth=True); r = ob.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = voxel; r.use_smooth_shade = True
    if smooth: q = ob.modifiers.new('q', 'SMOOTH'); q.factor = 0.6; q.iterations = smooth
    if disp: x = bpy.data.textures.new('f', 'CLOUDS'); x.noise_scale = 0.32; x.noise_depth = 2; y = ob.modifiers.new('d', 'DISPLACE'); y.texture = x; y.strength = disp; y.mid_level = 0.5; y.texture_coords = 'GLOBAL'
    dg = bpy.context.evaluated_depsgraph_get(); m2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); ob.data = m2; m2.materials.clear(); m2.materials.append(mat)
    if keep:
        bm = bmesh.new(); bm.from_mesh(m2); bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f.calc_center_median())], context='FACES'); bm.to_mesh(m2); bm.free()
        for _ in range(1): pass
    if thick: s = ob.modifiers.new('s', 'SOLIDIFY'); s.thickness = thick; s.offset = 1
    for p in ob.data.polygons: p.use_smooth = True
    return ob
def skin(body, mat, col=None, **k):
    ob = melt(body.pieces(), mat, **k)
    if col:
        P = np.empty(len(ob.data.vertices) * 3, np.float32); ob.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3); I, F = body.near(P); C = np.ones((len(P), 4), np.float32); C[:, :3] = col(P, [body.b[i][4] for i in I])[0]; a = ob.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', C.ravel())
    return ob
def fur(ob, body, col, n=30000, seed=1, width=0.008, lift=0.45, clump=18, seg=5, droop=0.25, name='fur', avoid=()):
    """col(P, tags) -> (colour n x 3 linear, length n, 0 = bald). Hair lies along the bones, in small tufts."""
    R = np.random.default_rng(seed); me = ob.data; me.calc_loop_triangles(); v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); N_ = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('normal', N_); N_ = N_.reshape(-1, 3); T = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', T); T = T.reshape(-1, 3)
    A = np.linalg.norm(np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]), axis=1); k = R.choice(len(T), n, p=A / A.sum()); a, b = R.random(n), R.random(n); f = a + b > 1; a[f], b[f] = 1 - a[f], 1 - b[f]; bc = np.stack([1 - a - b, a, b], 1)[..., None]
    P = (v[T[k]] * bc).sum(1); NN = (N_[T[k]] * bc).sum(1); NN /= np.linalg.norm(NN, axis=1, keepdims=True) + 1e-9; I, F = body.near(P); C, L = col(P, [body.b[i][4] for i in I]); L = L * R.uniform(0.7, 1.2, n); ok = L > 0.004
    if avoid: # nothing grows out through clothes
        for o in avoid: bv = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()); ok &= np.array([(not ok[i]) or bv.ray_cast(V(P[i]) - V(NN[i]) * 0.02, V(NN[i]), 0.16)[0] is None for i in range(n)])
    P, NN, F, C, L = P[ok], NN[ok], F[ok], C[ok], L[ok]; n = len(P); F = F - (F * NN).sum(1, keepdims=True) * NN; F /= np.linalg.norm(F, axis=1, keepdims=True) + 1e-6
    D = F * (1 - lift) + NN * lift + R.normal(0, 0.16, (n, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); s = np.linspace(0, 1, seg)[None, :, None]; Q = P[:, None] + D[:, None] * s * L[:, None, None] + (F[:, None] * 0.35 - np.array([0, 0, droop]) - NN[:, None] * 0.35) * (s ** 2) * L[:, None, None]
    if clump: # tips lean to the middle of their tuft
        from scipy.spatial import cKDTree; m = max(1, n // clump); c = R.choice(n, m, replace=False); _, j = cKDTree(P[c]).query(P); G = Q[c[j]]; Q = Q + (G - Q) * (0.45 * s ** 1.4); C = C * (0.80 + 0.40 * R.random(m))[j][:, None]
    C = np.clip(C * R.uniform(0.8, 1.2, (n, 1)), 0, 1); h = bpy.data.hair_curves.new(name); h.add_curves([seg] * n); h.attributes['position'].data.foreach_set('vector', Q.reshape(-1).astype(np.float32)); rd = h.attributes.get('radius') or h.attributes.new('radius', 'FLOAT', 'POINT'); rd.data.foreach_set('value', np.tile(width * np.linspace(1, 0.15, seg), n).astype(np.float32))
    ca = h.attributes.new('hue', 'FLOAT_COLOR', 'CURVE'); ca.data.foreach_set('color', np.concatenate([C, np.ones((n, 1))], 1).astype(np.float32).ravel()); h.materials.append(hair('hair')); o = bpy.data.objects.new(name, h); bpy.context.collection.objects.link(o); HAIR.append(o); return o
HAIR = []
def fresh(): parts.reset(); HAIR.clear()

# ------------------------------------------------------------------ daylight
def daylight(sc, rig):
    """An open sky over earth (metal needs something to mirror), a warm sun in the map's direction, film-like tones."""
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']: o.data.energy = 4.6 if o.data.angle < 0.1 else 0.0; o.data.angle = 0.035; o.data.color = (1.0, 0.93, 0.82)
    w = sc.world; n = w.node_tree.nodes; l = w.node_tree.links; tc = n.new('ShaderNodeTexCoord'); sp = n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Generated'], sp.inputs[0]); rp = n.new('ShaderNodeValToRGB'); mr = n.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -1; l.new(sp.outputs[2], mr.inputs[0]); l.new(mr.outputs[0], rp.inputs[0]); e = rp.color_ramp.elements
    e[0].position = 0.0; e[0].color = (0.085, 0.085, 0.045, 1); e[1].position = 1.0; e[1].color = (0.36, 0.44, 0.58, 1)
    for p, c in ((0.485, (0.10, 0.10, 0.06, 1)), (0.505, (0.72, 0.78, 0.84, 1)), (0.70, (0.56, 0.63, 0.74, 1))): q = e.new(p); q.color = c
    no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 2.2; no.inputs['Detail'].default_value = 4; l.new(tc.outputs['Generated'], no.inputs[0]); r2 = n.new('ShaderNodeMapRange'); r2.inputs[1].default_value = 0.48; r2.inputs[2].default_value = 0.66; l.new(no.outputs[0], r2.inputs[0]); up = n.new('ShaderNodeMath'); up.operation = 'MULTIPLY'; l.new(r2.outputs[0], up.inputs[0]); hi = n.new('ShaderNodeMapRange'); hi.inputs[1].default_value = 0.05; hi.inputs[2].default_value = 0.3; l.new(sp.outputs[2], hi.inputs[0]); l.new(hi.outputs[0], up.inputs[1])
    mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; l.new(up.outputs[0], mx.inputs[0]); l.new(rp.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (1.0, 1.0, 1.0, 1); l.new(mx.outputs[2], n['Background'].inputs[0]); n['Background'].inputs[1].default_value = 0.95
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - High Contrast'; sc.view_settings.exposure = 0.45; sc.cycles.max_bounces = 4; sc.cycles.denoising_prefilter = 'FAST'; sc.cycles.denoising_quality = 'FAST'; sc.cycles.transparent_max_bounces = 8; sc.cycles_curves.shape = 'RIBBONS' if hasattr(sc, 'cycles_curves') else None
