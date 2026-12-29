"""The map's own view for any unit: seen from 70 degrees up in 16 headings (heading n = n * 22.5 degrees clockwise on the screen, 0 = facing right), one sun that
stands still while the unit turns, and the unit's shadow worked out from its shape. Same camera and sun as ../glb_tidebreaker/top.py, so everything on the map agrees.
Helpers for soft bodies (limb, blob) that ../glb_bulwark/parts.py (hard armour) does not have. Units face +X, up = +Z, ground z = 0."""
import sys, os, json, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'glb_bulwark')); sys.path.insert(0, HERE)
import bpy, bmesh, numpy as np
from mathutils import Vector, Matrix
from PIL import Image, ImageDraw
import parts
from parts import _add
EL = math.radians(70); N = 16; COT, SIDE = 0.9, math.radians(20)

def blob(c, r, m, rot=(0, 0, 0), mirror=False, n=16, name='blob'):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=max(6, n * 2 // 3), radius=1.0); bmesh.ops.scale(bm, vec=r if isinstance(r, tuple) else (r, r, r), verts=bm.verts)
    return _add(bm, name, m, smooth=True, mirror=mirror, loc=c, rot=rot)
def smoothed(P, R, k=4):
    """Catmull-Rom through the joints, so limbs bend instead of breaking."""
    P = [Vector(p) for p in P]; Q = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; o, r = [], []
    for i in range(1, len(Q) - 2):
        a, b, c, d = Q[i - 1:i + 3]
        for j in range(k): t = j / k; o.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)); r.append(R[i - 1] + (R[i] - R[i - 1]) * t)
    return o + [P[-1]], r + [R[-1]]
def limb(P, R, m, n=10, soft=4, mirror=False, name='limb', round_=True):
    """A tapered tube through the points, round at both ends (radius 0 = a point)."""
    if soft > 1 and len(P) > 2: P, R = smoothed(P, R, soft)
    P = [Vector(p) for p in P]; T = [((P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()) for i in range(len(P))]
    if round_:
        def cap(p, t, r, s): return [(p + t * s * r * math.sin(a), r * math.cos(a)) for a in (0.5, 1.0, 1.4)]
        A = [(q, r, T[0]) for q, r in cap(P[0], T[0], R[0], -1)][::-1] if R[0] > 1e-3 else []; B = [(q, r, T[-1]) for q, r in cap(P[-1], T[-1], R[-1], 1)] if R[-1] > 1e-3 else []
        L = A + list(zip(P, R, T)) + B
    else: L = list(zip(P, R, T))
    bm = bmesh.new(); u = T[0].orthogonal().normalized(); rings = []
    for p, r, t in L:
        u = (u - t * u.dot(t)); u = u.normalized() if u.length > 1e-5 else t.orthogonal().normalized(); v = t.cross(u); r = max(r, 1e-3)
        rings.append([bm.verts.new(p + (u * math.cos(k / n * math.tau) + v * math.sin(k / n * math.tau)) * r) for k in range(n)])
    for a, b in zip(rings, rings[1:]):
        for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1]); return _add(bm, name, m, smooth=True, mirror=mirror)
def spike(a, b, r, m, n=7, mirror=False): return limb([a, b], [r, 0.0], m, n, 1, mirror, 'spike', False)
def leaf(P, W, m, thick=0.03, name='leaf'):
    """A flat strip (cape, wing, scarf, leaf) through points P with half width vectors W."""
    bm = bmesh.new(); L = []
    for p, w in zip(P, W): p, w = Vector(p), Vector(w); L.append([bm.verts.new(p - w), bm.verts.new(p + w)])
    n = None
    for a, b in zip(L, L[1:]): bm.faces.new((a[0], a[1], b[1], b[0]))
    o = _add(bm, name, m, smooth=True); md = o.modifiers.new('s', 'SOLIDIFY'); md.thickness = thick; md.offset = 0; return o

def mirror_all():
    for o in parts.OBJ:
        if o['mirror']:
            md = o.modifiers.new('m', 'MIRROR'); md.use_axis = (False, True, False); e = bpy.data.objects.get('ORIGIN') or bpy.data.objects.new('ORIGIN', None); md.mirror_object = e; md.use_mirror_merge = False
        if o['smooth']:
            for p in o.data.polygons: p.use_smooth = True
            if any(k.type == 'BEVEL' for k in o.modifiers): wn = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); wn.keep_sharp = True
            o.data.set_sharp_from_angle(angle=math.radians(50))
def setup(size, samples, W, mid):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3; sc.render.use_persistent_data = True
    if os.environ.get('THREADS'): sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ['THREADS'])
    sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = size; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'Standard'
    rig = bpy.data.objects.new('rig', None); sc.collection.objects.link(rig)
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = W; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; co.parent = rig
    d = Vector((0, -math.cos(EL), math.sin(EL))); up = Vector((0, math.sin(EL), math.cos(EL))); co.location = d * 40 + up * mid; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    def sun(v, e, col, ang):
        l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = col; l.angle = ang; o = bpy.data.objects.new('s', l); sc.collection.objects.link(o); o.parent = rig; o.rotation_euler = (-Vector(v)).to_track_quat('-Z', 'Y').to_euler()
    sun((-math.sin(SIDE), math.cos(SIDE), 1 / COT), 4.3, (1.0, 0.92, 0.78), 0.05); sun((0.5, -1.0, 0.7), 1.2, (0.70, 0.82, 1.0), 0.6)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.72, 0.84, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.55
    return sc, rig
def tris(objs):
    dg = bpy.context.evaluated_depsgraph_get(); out = []
    for o in objs:
        e = o.evaluated_get(dg); m = e.to_mesh(); m.calc_loop_triangles(); v = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', v); v = v.reshape(-1, 3); M = np.array(o.matrix_world); v = v @ M[:3, :3].T + M[:3, 3]
        t = np.empty(len(m.loop_triangles) * 3, np.int32); m.loop_triangles.foreach_get('vertices', t); out.append(v[t.reshape(-1, 3)]); e.to_mesh_clear()
    return np.concatenate(out)
def shadow(T, a, size, W, mid, floor=0.0, lift=0.0):
    """floor = the height the shadow falls on; lift = how high the unit flies above what its model says."""
    q = 2; s = size * q; z = np.maximum(T[..., 2] - floor, 0) + lift; x, y = T[..., 0], T[..., 1]; X = x * math.cos(a) + y * math.sin(a); Y = -x * math.sin(a) + y * math.cos(a)
    X = X + z * COT * math.sin(SIDE); Y = Y - z * COT * math.cos(SIDE); k = s / W; px = s / 2 + X * k; py = s / 2 - (Y * math.sin(EL) + floor * math.cos(EL) - mid) * k; im = Image.new('L', (s, s)); dr = ImageDraw.Draw(im)
    for t in np.stack([px, py], -1).reshape(-1, 6).tolist(): dr.polygon(t, fill=255)
    return im.resize((size, size), Image.LANCZOS)
def shoot(out, size, spp, W, mid, objs=None, hide=(), step=1, glow=True, sh=None, real=False, heads=None):
    """Pictures of what was built: <out>_<nn>.png, _glow (what shines) and _sh (its shadow). hide = parts that only throw a shadow here."""
    for m in bpy.data.materials:
        for n in m.node_tree.nodes if m.node_tree else []:
            if n.type == 'AMBIENT_OCCLUSION': n.samples = 3
            if n.type == 'BEVEL': n.samples = 3
    mirror_all(); sc, rig = setup(size, spp, W, mid)
    if real: import real as RL; RL.daylight(sc, rig)
    bpy.context.view_layer.update(); objs = parts.OBJ if objs is None else objs; T = tris(objs if sh is None else sh)
    for o in parts.OBJ: o.hide_render = o not in objs
    AT = [(i, i * math.tau / N) for i in range(0, N, step)] if heads is None else [(i, math.radians(h)) for i, h in enumerate(heads)] # heads = degrees clockwise on the screen, for what never turns
    for i, a in AT: shadow(T, a, size // 2, W, mid).save(f'{out}_{i:02d}_sh.png')
    def go(tag):
        for i, a in AT:
            X = T[..., 0] * math.cos(a) + T[..., 1] * math.sin(a); Y = (-T[..., 0] * math.sin(a) + T[..., 1] * math.cos(a)) * math.sin(EL) + T[..., 2] * math.cos(EL) - mid; f = lambda v, q: min(1.0, max(0.0, 0.5 + (v + q) / W)); r = sc.render; r.use_border = True; r.use_crop_to_border = False # only where the unit is
            r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = f(X.min(), -0.22), f(X.max(), 0.22), f(Y.min(), -0.22), f(Y.max(), 0.22); rig.rotation_euler = (0, 0, a); sc.render.filepath = f'{out}_{i:02d}{tag}.png'; bpy.ops.render.render(write_still=True)
    go(''); shines = [o for o in objs if 'glow' in o.data.materials[0]]
    if glow and shines:
        for o in bpy.data.objects:
            if o.type == 'CURVES': o.hide_render = True
        sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = 0
        blk = bpy.data.materials.new('blk'); blk.use_nodes = True; blk.node_tree.nodes.clear(); e = blk.node_tree.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (0, 0, 0, 1); q = blk.node_tree.nodes.new('ShaderNodeOutputMaterial'); blk.node_tree.links.new(e.outputs[0], q.inputs[0])
        for o in objs:
            if o not in shines: o.data.materials[0] = blk
        sc.cycles.samples = 4; sc.cycles.use_denoising = False; sc.render.resolution_percentage = 50; go('_glow'); sc.render.resolution_percentage = 100
