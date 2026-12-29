"""python bake.py out_dir texture_px samples index... -> bulwark_<i>.glb for first person: the same tank and the same paint as the map picture,
baked into one texture. MODEL=ship with ../glb_tidebreaker on PYTHONPATH bakes the destroyer (tidebreaker). Nodes: hull, turret (turns), turret/gun (slides back, its end is 'muzzle'), turret/mg (roof gunner, h3 only)."""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh, numpy as np
from mathutils import Vector, Matrix
import importlib, parts
tank = importlib.import_module(os.environ.get('MODEL', 'tank'))   # or ship: any module with LOOKS and build(look)
out, TEX, SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
SKIP = {'grouser', 'post'}                      # too small to see from the ground up
METAL = {'gunmetal', 'dark', 'brass', 'track'}
def only(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def one(i):
    lk = tank.LOOKS[i]; info = tank.build(lk); obs = []
    for o in parts.OBJ:
        if o.name.split('.')[0] in SKIP: bpy.data.objects.remove(o); continue
        only(o)
        for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
        obs.append(o)
    parts.OBJ[:] = obs
    # one mesh; every face remembers its part, whether it has a twin on the other side, and its surface
    PARTS = ['hull', 'turret', 'gun', 'mg']
    for o in obs:
        me = o.data; me.transform(o.matrix_world); o.matrix_world = Matrix()
        n = o.data.materials[0]; kind = 2 if 'glow' in n else 1 if n.name in METAL else 0
        a = me.attributes.new('tag', 'INT', 'FACE'); a.data.foreach_set('value', [PARTS.index(o['part']) * 10 + kind + (100 if o['mirror'] else 0)] * len(me.polygons))
        for p in me.polygons: p.use_smooth = o['smooth']
        if o['smooth']: me.set_sharp_from_angle(angle=math.radians(38))
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); ob = bpy.context.object; ob.name = 'ATLAS'; me = ob.data
    # the twin half stands there while baking, so corners get their shade
    tw = bpy.data.meshes.new('twin'); bm = bmesh.new(); bm.from_mesh(me); lay = bm.faces.layers.int['tag']; bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[lay] < 100], context='FACES')
    bmesh.ops.scale(bm, vec=(1, -1, 1), verts=bm.verts); bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(tw); bm.free(); to = bpy.data.objects.new('twin', tw); bpy.context.collection.objects.link(to); tw.materials.append(bpy.data.materials.new('plain'))
    # drop what nobody can see: faces buried in other parts
    dg = bpy.context.evaluated_depsgraph_get(); sc = bpy.context.scene; dirs = [Vector(d).normalized() for d in ((0, 0, 1), (.8, 0, .6), (-.8, 0, .6), (0, .8, .6), (0, -.8, .6), (.7, .7, .1), (-.7, .7, .1), (.7, -.7, .1), (-.7, -.7, .1), (0, 1, .02), (0, -1, .02), (1, 0, .02), (-1, 0, .02), (.6, .7, .5), (-.6, .7, .5), (.6, -.7, .5), (-.6, -.7, .5), (.3, .9, -.05), (-.3, .9, -.05))]
    hide = []
    for p in me.polygons:
        c, nn = p.center, p.normal; pts = [c] + [c.lerp(me.vertices[v].co, 0.85) for v in p.vertices]; seen = False
        for q in pts:
            for d in dirs:
                if d.dot(nn) > 0.03 and not sc.ray_cast(dg, q + nn * 0.004, d, distance=20)[0]: seen = True; break
            if seen: break
        if not seen: hide.append(p.index)
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); n0 = len(bm.faces); bmesh.ops.delete(bm, geom=[bm.faces[j] for j in hide], context='FACES'); bm.to_mesh(me); bm.free()
    only(ob)
    while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name='UVMap'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0015, area_weight=0.2, correct_aspect=True)
    try: bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, margin=0.0018, shape_method='AABB')
    except Exception as e: print('pack', e)
    bpy.ops.object.mode_set(mode='OBJECT')
    img = bpy.data.images.new('bake', TEX, TEX, alpha=False); img.colorspace_settings.name = 'sRGB'
    for m in me.materials:
        nt = m.node_tree; L = nt.links; t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; nt.nodes.active = t
        o = next(x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL'); L.new(nt.nodes['OUT_COLOR'].outputs[0], o.inputs[0])
    sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = False; sc.render.bake.margin = 6; sc.view_settings.view_transform = 'Standard'
    # each moving part is baked with the others out of the way: a turret's shade must not stay on the deck when it turns
    names = ['hull', 'turret', 'gun', 'mg']; pcs = []; to.hide_render = True
    for k in range(4):
        q = ob.copy(); q.data = me.copy(); bpy.context.collection.objects.link(q); bm = bmesh.new(); bm.from_mesh(q.data); lay = bm.faces.layers.int['tag']; bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f[lay] % 100) // 10 != k], context='FACES'); nf = len(bm.faces); bm.to_mesh(q.data)
        tw = bpy.data.meshes.new('t'); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[lay] < 100], context='FACES'); bmesh.ops.scale(bm, vec=(1, -1, 1), verts=bm.verts); bm.to_mesh(tw); bm.free(); t2 = bpy.data.objects.new('t', tw); bpy.context.collection.objects.link(t2)
        if nf: pcs.append((q, t2))
        else: q.hide_render = t2.hide_render = True
    ob.hide_render = True
    for j, (q, t2) in enumerate(pcs):
        for x, y in pcs: x.hide_render = y.hide_render = x is not q
        only(q); bpy.ops.object.bake(type='EMIT', margin=5, use_clear=j == 0)
    # the painter's finish, as on the map pictures: a little more contrast and crisper strokes
    from scipy import ndimage as nd
    a = np.empty(TEX * TEX * 4, np.float32); img.pixels.foreach_get(a); a = a.reshape(TEX, TEX, 4); g = lambda s: np.stack([nd.gaussian_filter(a[..., j], s) for j in range(3)], -1)
    a[..., :3] = np.clip(a[..., :3] * 1.10 + 0.55 * (g(0.5) - g(1.6)), 0, 1); img.pixels.foreach_set(a.ravel()); img.update()
    # split into the moving parts; twins get their other half
    bm = bmesh.new(); bm.from_mesh(me); lay = bm.faces.layers.int['tag']
    tw = [f for f in bm.faces if f[lay] >= 100]; r = bmesh.ops.duplicate(bm, geom=list({v for f in tw for v in f.verts}) + list({e for f in tw for e in f.edges}) + tw); nf = [x for x in r['geom'] if isinstance(x, bmesh.types.BMFace)]; nv = [x for x in r['geom'] if isinstance(x, bmesh.types.BMVert)]
    for v in nv: v.co.y = -v.co.y
    bmesh.ops.reverse_faces(bm, faces=nf); full = bpy.data.meshes.new('full'); bm.to_mesh(full); bm.free()
    mats = []
    for nme, rough, met in (('bulwark_paint', 0.62, 0.05), ('bulwark_metal', 0.42, 0.45), ('bulwark_glow', 0.5, 0.0)):
        m = bpy.data.materials.new(nme); m.use_nodes = True; m.use_backface_culling = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = met
        if nme.endswith('glow'): b.inputs['Base Color'].default_value = (0.02, 0.02, 0.02, 1); nt.links.new(t.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1.9
        else: nt.links.new(t.outputs[0], b.inputs['Base Color'])
        mats.append(m)
    piv = {'hull': (0, 0, 0), 'turret': info['turret'], 'gun': info['gun'], 'mg': info['mg']}; nodes = {}
    for k, nme in enumerate(PARTS):
        if piv[nme] is None: continue
        bm = bmesh.new(); bm.from_mesh(full); lay = bm.faces.layers.int['tag']; bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f[lay] % 100) // 10 != k], context='FACES')
        bmesh.ops.translate(bm, vec=-Vector(piv[nme]), verts=bm.verts); m2 = bpy.data.meshes.new(nme + '_mesh'); bm.to_mesh(m2); bm.free(); m2.materials.clear()
        for m in mats: m2.materials.append(m)
        m2.polygons.foreach_set('material_index', [d.value % 10 for d in m2.attributes['tag'].data]); m2.update()
        m2.attributes.remove(m2.attributes['tag']); o = bpy.data.objects.new(nme, m2); bpy.context.collection.objects.link(o); nodes[nme] = o
    nodes['turret'].location = piv['turret']
    for c in ('gun', 'mg'):
        if c in nodes: nodes[c].parent = nodes['turret']; nodes[c].location = Vector(piv[c]) - Vector(piv['turret'])
    mz = bpy.data.objects.new('muzzle', None); bpy.context.collection.objects.link(mz); mo = info.get('muzzle_on', 'gun'); mz.parent = nodes[mo]; mz.location = Vector(info['muzzle']) - Vector(piv[mo])
    img.pack(); bpy.ops.object.select_all(action='DESELECT')
    for o in [*nodes.values(), mz]: o.select_set(True)
    f = f'{out}/raw_{i}.glb'
    bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_tangents=False, export_image_format='WEBP', export_image_quality=82)
    tris = sum(len(p.vertices) - 2 for o in nodes.values() for p in o.data.polygons); img.filepath_raw = f'{out}/tex_{i}.png'; img.file_format = 'PNG'; img.save()
    print('GLB', i, lk, 'tris', tris, 'hidden', len(hide), 'of', n0, 'bytes', os.path.getsize(f), flush=True)
for a in sys.argv[4:]: one(int(a))
