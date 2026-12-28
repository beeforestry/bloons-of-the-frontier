"""Bulwark Battle Tank: geometry helpers and painted materials (Blender 5, bpy). Original work, no third-party meshes, textures or photos.
Metres, front = +X, up = +Z, ground at z = 0. A part belongs to 'hull', 'turret' (turns), 'gun' (slides back on a shot) or 'mg' (roof gunner)."""
import bpy, bmesh, math
from mathutils import Vector, Matrix, Euler

OBJ = []            # every part made for the current look
_part = ['hull']

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); OBJ.clear(); _MATS.clear(); _part[0] = 'hull'
def part(name): _part[0] = name

def _add(bm, name, m, bevel=0.0, seg=1, smooth=False, mirror=False, loc=(0, 0, 0), rot=(0, 0, 0)):
    me = bpy.data.meshes.new(name); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); me.materials.append(m)
    ob.matrix_world = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4()
    ob['part'] = _part[0]; ob['mirror'] = bool(mirror)
    if bevel:
        md = ob.modifiers.new('b', 'BEVEL'); md.width = bevel; md.segments = seg; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(28); md.harden_normals = False
    if smooth:
        for p in me.polygons: p.use_smooth = True
    ob['smooth'] = bool(smooth or bevel)
    OBJ.append(ob); return ob

def box(c, s, m, bevel=0.03, rot=(0, 0, 0), mirror=False, name='box'):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    return _add(bm, name, m, min(bevel, min(s) * 0.3), mirror=mirror, loc=c, rot=rot)

def cyl(c, r, L, m, axis='X', n=16, r2=None, bevel=0.0, mirror=False, rot=None, name='cyl', smooth=True):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=L)
    R = {'X': (0, math.pi / 2, 0), 'Y': (math.pi / 2, 0, 0), 'Z': (0, 0, 0)}[axis] if rot is None else rot
    return _add(bm, name, m, bevel, smooth=smooth, mirror=mirror, loc=c, rot=R)

def lathe(c, prof, m, axis='X', n=20, mirror=False, name='lathe', rot=None):
    """prof: [(along, radius)] turned round the axis; closed at both ends when the radius is 0."""
    bm = bmesh.new(); rings = []
    for a, r in prof:
        if r <= 1e-5: rings.append([bm.verts.new((0, 0, a))])
        else: rings.append([bm.verts.new((r * math.cos(i / n * math.tau), r * math.sin(i / n * math.tau), a)) for i in range(n)])
    for A, B in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            q = [A[i % len(A)], A[j % len(A)], B[j % len(B)], B[i % len(B)]]; u = []
            for v in q:
                if v not in u: u.append(v)
            if len(u) > 2: bm.faces.new(u)
    R = {'X': (0, math.pi / 2, 0), 'Y': (-math.pi / 2, 0, 0), 'Z': (0, 0, 0)}[axis] if rot is None else rot
    return _add(bm, name, m, smooth=True, mirror=mirror, loc=c, rot=R)

def prism(prof, y0, y1, m, bevel=0.03, mirror=False, name='prism'):
    """Side view polygon [(x, z)] pushed from y0 to y1."""
    bm = bmesh.new(); a = [bm.verts.new((x, y0, z)) for x, z in prof]; b = [bm.verts.new((x, y1, z)) for x, z in prof]; n = len(prof)
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(n): bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
    return _add(bm, name, m, bevel, mirror=mirror)

def loft(layers, m, bevel=0.03, mirror=False, name='loft', loc=(0, 0, 0), rot=(0, 0, 0)):
    """layers: [(z, [(x, y), ...])] with the same number of points: sloped armour."""
    bm = bmesh.new(); L = [[bm.verts.new((x, y, z)) for x, y in P] for z, P in layers]; n = len(L[0])
    bm.faces.new(L[0][::-1]); bm.faces.new(L[-1])
    for A, B in zip(L, L[1:]):
        for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
    return _add(bm, name, m, bevel, mirror=mirror, loc=loc, rot=rot)

def plate(pts, thick, m, bevel=0.025, mirror=False, name='plate'):
    """A flat armour plate through 3D points (one plane), pushed `thick` along its normal."""
    P = [Vector(p) for p in pts]; nrm = (P[1] - P[0]).cross(P[2] - P[0]).normalized()
    bm = bmesh.new(); a = [bm.verts.new(p) for p in P]; b = [bm.verts.new(p + nrm * thick) for p in P]; n = len(P)
    bm.faces.new(a[::-1]); bm.faces.new(b)
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    return _add(bm, name, m, bevel, mirror=mirror)

def tube(pts, r, m, n=8, mirror=False, name='tube'):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = max(0, n // 4 - 1); cu.use_fill_caps = True
    s = cu.splines.new('POLY'); s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts): p.co = (*q, 1)
    tmp = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg)); bpy.data.objects.remove(tmp)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    return _add(bm, name, m, smooth=True, mirror=mirror)

def bolts(pts, m, r=0.045, h=0.035, axis='Y', mirror=False, rot=None):
    """Rows of rivets as one object."""
    bm = bmesh.new(); R = Euler(rot or {'X': (0, math.pi / 2, 0), 'Y': (math.pi / 2, 0, 0), 'Z': (0, 0, 0)}[axis]).to_matrix().to_4x4()
    for p in pts: bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=r, radius2=r * 0.7, depth=h, matrix=Matrix.Translation(p) @ R)
    return _add(bm, 'bolts', m, mirror=mirror)

# ------------------------------------------------------------------ painted materials
_MATS = {}
def lin(h):
    h = h.lstrip('#'); f = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)

def paint(name, col, dark, edge, rough=0.6, metal=0.0, panel=0.0, grime=0.5, wear=0.6, blotch=0.35, scale=1.0, line=0.018):
    """Hand-painted metal: two tones in soft strokes, panel seams, bright worn edges, dirt in the corners and towards the ground.
    The finished colour also goes to the node 'OUT_COLOR', so the same look can be baked for the 3D model."""
    if name in _MATS: return _MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links; N.clear()
    def nd(t, **k):
        n = N.new(t)
        for a, v in k.items(): setattr(n, a, v)
        return n
    geo = nd('ShaderNodeNewGeometry'); sep = nd('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'], sep.inputs[0])
    def math_(op, a, b=0.0, clamp=False):
        n = nd('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L.new(v, n.inputs[i])
        return n.outputs[0]
    def mix(f, a, b, mode='MIX'):
        n = nd('ShaderNodeMix', data_type='RGBA', blend_type=mode, clamp_factor=True)
        for i, v in ((0, f), (6, a), (7, b)):
            if isinstance(v, (int, float, tuple)): n.inputs[i].default_value = v
            else: L.new(v, n.inputs[i])
        return n.outputs[2]
    def noise(sc, detail=3.0, rough_=0.55, stretch=None):
        n = nd('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough_
        if stretch:
            mp = nd('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; L.new(geo.outputs['Position'], mp.inputs[0]); L.new(mp.outputs[0], n.inputs['Vector'])
        else: L.new(geo.outputs['Position'], n.inputs['Vector'])
        return n.outputs['Fac'] if 'Fac' in n.outputs else n.outputs[0]
    def ramp(v, a, b):
        n = nd('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); L.new(v, n.inputs['Value']); n.inputs['From Min'].default_value = a; n.inputs['From Max'].default_value = b; return n.outputs[0]
    # two tones, brushed
    c = mix(ramp(noise(1.3 * scale, 4), 0.35, 0.68), lin(col), lin(dark)) if blotch > 0 else lin(col)
    c = mix(blotch, lin(col), c) if blotch > 0 else c
    streak = ramp(noise(5.0, 4, 0.6, (1.0, 1.0, 0.16)), 0.52, 0.8); c = mix(math_('MULTIPLY', streak, 0.28 * grime + 0.05), c, lin(dark), 'MIX')
    speck = ramp(noise(26.0 * scale, 2), 0.56, 0.72); c = mix(math_('MULTIPLY', speck, 0.10), c, lin(edge)); pit = ramp(noise(17.0 * scale, 3, 0.7), 0.60, 0.74); c = mix(math_('MULTIPLY', pit, 0.45 * grime + 0.05), c, tuple(v * 0.45 for v in lin(dark)[:3]) + (1,))
    bump_h = None
    if panel > 0:
        # seams on the side each face looks at
        nsep = nd('ShaderNodeSeparateXYZ'); L.new(geo.outputs['True Normal'], nsep.inputs[0]); ax = [math_('ABSOLUTE', nsep.outputs[i]) for i in range(3)]
        def br(u, v, off):
            cb = nd('ShaderNodeCombineXYZ'); L.new(math_('ADD', u, off), cb.inputs[0]); L.new(math_('ADD', v, off * 0.37), cb.inputs[1])
            b = nd('ShaderNodeTexBrick', offset=0.37, squash=1.6, squash_frequency=3); L.new(cb.outputs[0], b.inputs['Vector']); b.inputs['Scale'].default_value = 1.0
            b.inputs['Brick Width'].default_value = panel; b.inputs['Row Height'].default_value = panel * 0.52; b.inputs['Mortar Size'].default_value = line; b.inputs['Mortar Smooth'].default_value = 0.25
            b.inputs['Color1'].default_value = (0, 0, 0, 1); b.inputs['Color2'].default_value = (1, 1, 1, 1); return b.outputs['Fac'], b.outputs['Color']
        X, Y, Z = sep.outputs
        top, topc = br(X, Y, 0.31); side, sidec = br(X, Z, 0.83); fr, frc = br(Y, Z, 0.57)
        isx = math_('GREATER_THAN', ax[0], math_('MAXIMUM', ax[1], ax[2])); isy = math_('GREATER_THAN', ax[1], math_('MAXIMUM', ax[0], ax[2]))
        seam = mix(isx, mix(isy, top, side), fr); tone = mix(isx, mix(isy, topc, sidec), frc)
        c = mix(0.16, c, tone, 'OVERLAY'); c = mix(math_('MULTIPLY', seam, 0.85), c, tuple(v * 0.16 for v in lin(dark)[:3]) + (1,)); bump_h = seam
    # worn edges
    bev = nd('ShaderNodeBevel', samples=6); bev.inputs['Radius'].default_value = 0.06; dt = nd('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L.new(bev.outputs[0], dt.inputs[0]); L.new(geo.outputs['Normal'], dt.inputs[1])

    brk = ramp(noise(9.0, 4, 0.65), 0.30, 0.58)
    ew = math_('MULTIPLY', ramp(math_('SUBTRACT', 1.0, dt.outputs['Value']), 0.012, 0.10), math_('ADD', math_('MULTIPLY', brk, 0.6), 0.4), True)
    c = mix(math_('MULTIPLY', ew, wear), c, lin(edge))
    # dirt in the corners, dust near the ground
    ao = nd('ShaderNodeAmbientOcclusion', samples=16); ao.inputs['Distance'].default_value = 0.42
    occ = ramp(ao.outputs['AO'], 0.25, 0.95); c = mix(math_('MULTIPLY', math_('SUBTRACT', 1.0, occ), 0.62 + 0.3 * grime, True), c, tuple(v * 0.13 for v in lin(dark)[:3]) + (1,))
    low = ramp(sep.outputs[2], 1.0, 0.1); c = mix(math_('MULTIPLY', math_('MULTIPLY', low, ramp(noise(3.0, 4), 0.35, 0.7)), 0.42 * grime), c, lin('#8a7350'))
    b = nd('ShaderNodeBsdfPrincipled'); L.new(c, b.inputs['Base Color']); b.inputs['Metallic'].default_value = metal
    r = math_('ADD', math_('MULTIPLY', ew, -0.22 * wear), rough); r = math_('ADD', r, math_('MULTIPLY', speck, 0.1)); L.new(r, b.inputs['Roughness'])
    if bump_h is not None:
        bp = nd('ShaderNodeBump', invert=True); bp.inputs['Strength'].default_value = 0.55; bp.inputs['Distance'].default_value = 0.02; L.new(bump_h, bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal'])
    o = nd('ShaderNodeOutputMaterial'); L.new(b.outputs[0], o.inputs[0])
    em = nd('ShaderNodeEmission', name='OUT_COLOR'); L.new(c, em.inputs[0]); m['rough'] = rough; m['metal'] = metal
    _MATS[name] = m; return m

def glow(name, col, core, strength):
    if name in _MATS: return _MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links; N.clear()
    lw = N.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = 0.45; mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.2; nz.inputs['Detail'].default_value = 3; g_ = N.new('ShaderNodeNewGeometry'); L.new(g_.outputs['Position'], nz.inputs['Vector'])
    mr = N.new('ShaderNodeMapRange'); L.new(nz.outputs[0], mr.inputs[0]); mr.inputs[1].default_value = 0.36; mr.inputs[2].default_value = 0.62; ad = N.new('ShaderNodeMath'); ad.operation = 'MAXIMUM'; L.new(mr.outputs[0], ad.inputs[0]); L.new(lw.outputs['Facing'], ad.inputs[1])
    L.new(ad.outputs[0], mx.inputs[0]); mx.inputs[6].default_value = lin(core); mx.inputs[7].default_value = lin(col)
    e = N.new('ShaderNodeEmission'); L.new(mx.outputs[2], e.inputs[0]); e.inputs[1].default_value = strength; o = N.new('ShaderNodeOutputMaterial'); L.new(e.outputs[0], o.inputs[0])
    e2 = N.new('ShaderNodeEmission'); e2.name = 'OUT_COLOR'; L.new(mx.outputs[2], e2.inputs[0]); m['glow'] = col; m['core'] = core; m['strength'] = strength; _MATS[name] = m; return m
