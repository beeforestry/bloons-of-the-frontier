"""python solid.py key out_dir tris tex_px samples : a light 3D version of a map picture's own model (trial, first person).
The detailed model (every seam, every hair) is looked at from outside and painted onto a light copy of itself: one mesh, one colour picture, one relief picture.
key = dart_monkey_l | marine_l | bug_scavenger | bug_gargoyle. Writes raw_<key>.glb with the walking marks (_ASK, _RIG) the game's shaders read. Original work."""
import sys, os, math, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from topcam import *
from parts import *
from real import *
import parts, real, importlib
from mathutils.bvhtree import BVHTree
key, out, BUD, TEX, SPP = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]); os.makedirs(out, exist_ok=True)
look = int(key[-1]) if key[-1].isdigit() else 0; TAG = {}
def sel(*obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[-1]
def area(me): return sum(p.area for p in me.polygons)
# 1. the model, standing as the shaders expect it
if key.startswith('dart'): import scout as M; M.build(look, 0)
elif key.startswith('marine'):
    import trooper as M; M.build(look, 6)
else:
    import bugs as M; src = M.leg
    def leg(P, R, *a, **k):
        n0 = len(parts.OBJ); r = src(P, R, *a, **k); P = [V(p) for p in P]; TAG.update({id(o): P for o in parts.OBJ[n0:]}); return r
    M.leg = leg; M.build(1 if 'garg' in key else 0, 0)
bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); H, L = [], []
for o in list(parts.OBJ):
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); h = bpy.data.objects.new('h_' + o.name, me); bpy.context.collection.objects.link(h); H.append((h, o))
hair = []
for o in bpy.context.collection.objects:
    if o.type == 'CURVES': hair.append(o)
print('objects', len(H), 'hair', len(hair), 'faces', sum(len(h.data.polygons) for h, _ in H), flush=True)
# 2. the light copy: each piece thinned by how much of it there is to see, then every buried face dropped
wt = [max(area(h.data), 1e-4) ** 0.72 for h, _ in H]; S = sum(wt)
for (h, o), w in zip(H, wt):
    me = h.data.copy(); l = bpy.data.objects.new('l', me); bpy.context.collection.objects.link(l); n = sum(len(p.vertices) - 2 for p in me.polygons); want = max(10, BUD * 1.45 * w / S)
    if n > want: q = l.modifiers.new('d', 'DECIMATE'); q.ratio = want / n; q.use_collapse_triangulate = True; sel(l); bpy.ops.object.modifier_apply(modifier='d')
    P = TAG.get(id(o)); a = l.data.attributes.new('own', 'INT', 'FACE'); a.data.foreach_set('value', [len(L)] * len(l.data.polygons)); L.append((l, P))
def nearest(tree, P): r = [tree.find_nearest(V(p)) for p in P]; return np.array([tuple(q[1]) for q in r]), [q[2] for q in r]
def ribbons(h, base, pick=None, wide=0.012, long=1.0, tuft=False):
    """Hairs as little flat blades lying along the skin: thin ones to paint from, a few broad ones that stay on the light copy."""
    d = h.data; n = len(d.curves); m = d.curves[0].points_length; P = np.empty(n * m * 3, np.float32); d.attributes['position'].data.foreach_get('vector', P); P = P.reshape(n, m, 3); C = np.empty(n * 4, np.float32); d.attributes['hue'].data.foreach_get('color', C); C = C.reshape(n, 4)
    if pick is not None: P, C = P[pick], C[pick]; n = len(P)
    if tuft: P = P[:, [0, m // 2, m - 1]]; m = 3
    P = P[:, :1] + (P - P[:, :1]) * long; N, fi = nearest(base, P[:, 0]); D = P[:, -1] - P[:, 0]; S = np.cross(D, N); S /= np.linalg.norm(S, axis=1, keepdims=True) + 1e-9; w = np.linspace(1, 0.12, m)[None, :, None] * wide / 2; A = P - S[:, None] * w; B = P + S[:, None] * w; Q = np.stack([A, B], 2).reshape(-1, 3)
    f = [(i * 2 * m + 2 * k, i * 2 * m + 2 * k + 1, i * 2 * m + 2 * k + 3, i * 2 * m + 2 * k + 2) for i in range(n) for k in range(m - 1)]; me = bpy.data.meshes.new('hair'); me.from_pydata(Q.tolist(), [], f); me.update(); o = bpy.data.objects.new('hair', me); bpy.context.collection.objects.link(o)
    a = me.color_attributes.new('hue', 'FLOAT_COLOR', 'POINT'); g = np.repeat(np.linspace(0.55, 1.18, m)[None, :, None], 2, 2).reshape(1, -1, 1); a.data.foreach_set('color', np.concatenate([np.clip(C[:, None, :3] * g, 0, 1), np.ones((n, 2 * m, 1))], 2).astype(np.float32).ravel()); return o, fi, m
for h in hair:
    skin_ = [q for q, o in H if o is not None]; o, _, _ = ribbons(h, BVHTree.FromPolygons(*(lambda V_, F_: (V_, F_))(*(lambda L_: ([tuple(v.co) for q in L_ for v in q.data.vertices], [tuple(i + b for i in p.vertices) for q, b in zip(L_, np.cumsum([0] + [len(q.data.vertices) for q in L_[:-1]]).tolist()) for p in q.data.polygons]))(skin_)))); o.data.materials.append(h.data.materials[0]); H.append((o, None)); h.hide_render = True; print('hair blades', len(o.data.polygons), flush=True)
def bvh(obs): 
    from mathutils.bvhtree import BVHTree; vs, fs, n = [], [], 0
    for o in obs: vs += [tuple(v.co) for v in o.data.vertices]; fs += [tuple(i + n for i in p.vertices) for p in o.data.polygons]; n = len(vs)
    return BVHTree.FromPolygons(vs, fs)
T = bvh([l for l, _ in L]); R = np.random.default_rng(3); D = []
for i in range(40): z = 1 - 2 * (i + .5) / 40; a = i * 2.39996; r = math.sqrt(1 - z * z); D.append(V((r * math.cos(a), r * math.sin(a), z)))
D = [d for d in D if d.z > -0.75]; cut = 0
for l, P in L:
    bm = bmesh.new(); bm.from_mesh(l.data); bad = []
    for f in bm.faces:
        c = f.calc_center_median(); n = f.normal; pts = [c] + [c.lerp(v.co, 0.8) for v in f.verts]
        if not any(d.dot(n) > 0.05 and T.ray_cast(p + n * 0.006, d, 12)[0] is None for p in pts for d in D): bad.append(f)
    cut += len(bad); bmesh.ops.delete(bm, geom=bad, context='FACES'); bm.to_mesh(l.data); bm.free()
L = [(l, P) for l, P in L if len(l.data.polygons)]
# 3. walking marks, per corner of the mesh, in the game's own metres (forward x, up y, right z)
co = np.concatenate([np.array([v.co for v in h.data.vertices]) for h, o in H if o is not None]); lo_, hi_ = co.min(0), co.max(0)
if key.startswith('dart'): SC, OFF = 1.62 / (hi_[2] - lo_[2]), V((0, 0, lo_[2]))
elif key.startswith('marine'): SC, OFF = 1.86 / (max(v for v in co[np.abs(co[:, 1]) < 0.12][:, 2]) - lo_[2]), V((-0.06, 0, lo_[2]))
elif 'scav' in key: SC, OFF = 0.55, V((0, 0, lo_[2]))
else: SC, OFF = 0.50, V((0, 0, 0))
G = lambda p: V(((p[0] - OFF.x) * SC, (p[2] - OFF.z) * SC, -(p[1] - OFF.y) * SC))
rig = None
if key.startswith('marine'):
    hip = V((-0.08, 0, 1.56)); leg_ = {}
    for k in (1, -1): q = 0.62 if k > 0 else -0.75; ft = V((q * 0.75 - 0.02, k * 0.36, 0.16)); hj = hip + V((0, k * 0.17, -0.10)); leg_[k] = (hj, M.ik(hj, ft + V((-0.05, 0, 0.06)), 0.78, 0.80, (1, k * 0.25, 0)), ft + V((-0.05, 0, 0.06)))
    g = lambda p: [round(float(c), 4) for c in G(p)]; rig = {n: [g(leg_[-1][i]), g(leg_[1][i])] for i, n in enumerate('HKA')}; rig.update(fd=[[1, 0, 0]] * 2, fu=[[0, 1, 0]] * 2, ha=round((leg_[1][2].z - OFF.z) * SC, 4), ball=round(0.38 * SC, 4), heel=round(0.14 * SC, 4), twist=0.05, lean=0.05, eye=g((0.62, 0, 2.95)))
    ln = min((leg_[k][1] - leg_[k][0]).length + (leg_[k][2] - leg_[k][1]).length for k in (1, -1)) * SC; rig['drop'] = round(min(0.09, max(-0.04, rig['H'][0][1] - (math.sqrt(ln * ln - 0.16) + rig['ha'] + 0.056))), 4)
def seg(p, a, b): d = b - a; t = max(0, min(1, (p - a).dot(d) / d.length_squared)); return (p - a - d * t).length, t
def marks(l, P, name):
    n = len(l.data.vertices); A = np.zeros((n, 4), np.float32); B = np.zeros((n, 4), np.float32)
    for i, v in enumerate(l.data.vertices):
        p = v.co
        if rig:
            if p.z > 1.62 or name in ('pack', 'roll'): continue
            k = min((1, -1), key=lambda s: min(seg(p, leg_[s][0], leg_[s][1])[0], seg(p, leg_[s][1], leg_[s][2])[0])); h_, kn, an = leg_[k]; dt, tt = seg(p, h_, kn); ds, ts = seg(p, kn, an)
            if min(dt, ds) > 0.36 and p.z > 0.5: continue
            foot = 1 - min(1, max(0, (p.z - 0.17) / 0.12)); u = (p - kn).dot((an - h_).normalized()) / 0.14; sh = min(1, max(0, u * 0.5 + 0.5)); up = min(1, max(0, (1.60 - p.z) / 0.30)); A[i] = ((1 - sh) * (1 - foot) * up, sh * (1 - foot), foot, -0.5 * k) if up > 0.02 or sh > 0 else (0, 0, 0, 0)
        elif P: # an insect's leg: turns at the hip, folds at the knee
            j = 1 + max(range(1, len(P) - 1), key=lambda q: P[q].z) - 1; w = sum(1 for q in range(1, len(P)) if False); ds = [seg(p, P[q], P[q + 1])[0] for q in range(len(P) - 1)]; q = int(np.argmin(ds)); g0, g1 = G(P[0]), G(P[j]); i_ = list(TAGI).index(id(P)); s = 1 if P[0].y > 0 else 0; A[i] = (*g0, PH[id(P)]); B[i] = (*g1, 1.0 if q >= j else 0.0)
        elif name == 'wing' or (wing and abs(p.y) > 0.36 and p.z > 0.05): A[i] = (*G((0.08, 0.20 if p.y > 0 else -0.20, 0.27)), -2.0 if p.y < 0 else -1.0)
    return A, B
wing = 'garg' in key; TAGI, PH = {}, {}
for l, P in L:
    if P and id(P) not in TAGI: TAGI[id(P)] = P
for a, P in TAGI.items():
    i = sorted({round(Q[0].x, 3) for Q in TAGI.values()}, reverse=True).index(round(P[0].x, 3)); s = P[0].y < 0; PH[a] = 1.0001 + ((0.0 if (i % 2 == 0) == s else 0.5) + i * 0.04) % 1
for l, P in L:
    nm = next(o.name.split('.')[0] for h, o in H if o is not None and h.data.materials and o.name) if False else l.data.materials[0].name; A, B = marks(l, P, 'wing' if nm.startswith('wing') else nm)
    for n, X in (('_ASK', A),) if rig else (('_RIG', A), ('_RIGB', B)) if not key.startswith('dart') else (): a = l.data.attributes.new(n, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', X.ravel())
    for p in l.data.polygons: p.use_smooth = True
sel(*[l for l, _ in L]); bpy.ops.object.join(); low = bpy.context.view_layer.objects.active; low.name = 'near'; me = low.data
while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
me.set_sharp_from_angle(angle=math.radians(62)); me.uv_layers.new(name='UVMap'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0015, area_weight=0.3)
bpy.ops.uv.pack_islands(rotate=True, margin=0.002, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT'); tris_ = sum(len(p.vertices) - 2 for p in me.polygons); print('light copy', tris_, 'faces; buried', cut, flush=True)
# 4. paint: colour as it is, closed-in places darker, relief
for m in bpy.data.materials:
    if not m.use_nodes: continue
    nt = m.node_tree; b = next((x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'), None); o = next((x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL'), None)
    if not b or not o: continue
    for x in nt.nodes: # hair has no root and tip once it is a mesh
        if x.type == 'MAP_RANGE' and x.inputs[0].links and x.inputs[0].links[0].from_node.type == 'HAIR_INFO': nt.links.remove(x.inputs[0].links[0]); x.inputs[0].default_value = 0.62
    e = nt.nodes.new('ShaderNodeEmission'); s = b.inputs['Base Color']; es = b.inputs['Emission Strength'].default_value
    if es > 0.01: s = b.inputs['Emission Color']
    if s.links: nt.links.new(s.links[0].from_socket, e.inputs[0])
    else: e.inputs[0].default_value = s.default_value
    e['x'] = 1; m['bsdf'] = b.name; m['emi'] = e.name; m['out'] = o.name
def lit(on):
    for m in bpy.data.materials:
        if 'emi' in m: n = m.node_tree.nodes; m.node_tree.links.new(n[m['emi'] if on else m['bsdf']].outputs[0], n[m['out']].inputs[0])
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = False; sc.view_settings.view_transform = 'Standard'; sc.world = sc.world or bpy.data.worlds.new('w'); sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('THREADS', 1))
pm = bpy.data.materials.new('solid'); pm.use_nodes = True; t = pm.node_tree.nodes.new('ShaderNodeTexImage'); pm.node_tree.nodes.active = t; me.materials.clear(); me.materials.append(pm)
for p in me.polygons: p.material_index = 0
for o in bpy.data.objects:
    if o.type in ('MESH', 'CURVES'): o.hide_render = not (o is low or any(o is h for h, _ in H)); 
def bake(kind, name, hs, cs, ext):
    im = bpy.data.images.new(name, TEX, TEX, alpha=False, float_buffer=False); im.colorspace_settings.name = cs; t.image = im; sel(*hs, low); bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=ext, max_ray_distance=ext * 3, margin=5, use_clear=True); a = np.empty(TEX * TEX * 4, np.float32); im.pixels.foreach_get(a); print('baked', name, flush=True); return a.reshape(TEX, TEX, 4)[..., :3]
hs = [h for h, _ in H]; bald_ = [h for h, o in H if o is not None and h.data.name.split('.')[0] != 'bristle']; EX = 0.10 if key.startswith('dart') else 0.05
lit(True); C = bake('EMIT', 'col', hs, 'sRGB', EX); lit(False); sc.world.light_settings.distance = 0.6; sc.cycles.samples = max(8, SPP); A = bake('AO', 'ao', hs, 'Non-Color', EX); N = bake('NORMAL', 'nrm', hs if key.startswith('dart') else bald_, 'Non-Color', EX)
from scipy import ndimage as nd
from PIL import Image
A = nd.gaussian_filter(A[..., :1], (0.8, 0.8, 0)); g = lambda a, s: np.stack([nd.gaussian_filter(a[..., j], s) for j in range(3)], -1); C = np.clip(C * ((0.80 + 0.22 * A) if wing else (0.42 + 0.62 * A)), 0, 1); C = np.clip(C + 0.30 * (C - g(C, 1.2)), 0, 1); gr = C.mean(-1, keepdims=True); C = np.clip(gr + (C - gr) * 1.06, 0, 1)
Image.fromarray((C[::-1] * 255 + .5).astype(np.uint8)).save(f'{out}/{key}_col.png'); Image.fromarray((N[::-1] * 255 + .5).astype(np.uint8)).save(f'{out}/{key}_nrm.png')
# 5. a few hundred tufts that stand off the fur, coloured like the hair under them
for h in hair if key.startswith('dart') else (): # (a bug's bristles are only painted: loose blades would not follow its legs)
    n = len(h.data.curves); rr = np.random.default_rng(5); pick = np.sort(rr.choice(n, min(n, int(os.environ.get('TUFTS', 1800))), replace=False)); tr = bvh([low]); o, fi, m = ribbons(h, tr, pick, 0.056, 1.12, True); uv = me.uv_layers['UVMap'].data; at = [np.mean([uv[l].uv[:] for l in me.polygons[f].loop_indices], 0) for f in fi]
    u = o.data.uv_layers.new(name='UVMap'); o.data.color_attributes.remove(o.data.color_attributes['hue']); o.data.materials.append(pm); per = (m - 1) * 4; u.data.foreach_set('uv', np.repeat(np.array(at, np.float32), per, 0).ravel())
    for p in o.data.polygons: p.use_smooth = True
    sel(o, low); bpy.ops.object.join(); low = bpy.context.view_layer.objects.active; me = low.data; tris_ = sum(len(p.vertices) - 2 for p in me.polygons)
def write(ob, name): 
    me = ob.data; me.transform(Matrix.Translation(-OFF)); me.transform(Matrix.Scale(SC, 4)); return ob
write(low, 'near'); obs = [low]
if not key.startswith('dart'):
    lo = low.copy(); lo.data = low.data.copy(); lo.name = 'lo'; bpy.context.collection.objects.link(lo); q = lo.modifiers.new('d', 'DECIMATE'); q.ratio = 0.33; sel(lo); bpy.ops.object.modifier_apply(modifier='d'); obs.append(lo)
if rig: low['rig'] = json.loads(json.dumps(rig, default=float))
nt = pm.node_tree; b = nt.nodes['Principled BSDF']; c = bpy.data.images.load(f'{out}/{key}_col.png'); t.image = c; nt.links.new(t.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.7; ni = bpy.data.images.load(f'{out}/{key}_nrm.png'); ni.colorspace_settings.name = 'Non-Color'; tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = ni; nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal'])
sel(*obs[::-1]); f = f'{out}/raw_{key}.glb'; bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', use_selection=True, export_yup=True, export_attributes=True, export_extras=True, export_image_format='WEBP', export_image_quality=78); print('GLB', key, tris_, os.path.getsize(f) // 1024, 'KB', flush=True)
