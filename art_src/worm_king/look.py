import sys; sys.argv = sys.argv; from stage import *
d, out = sys.argv[1], sys.argv[2]; clean(); M = load(d); mats = {k: material(d, k) for k in ('skin', 'head')}; lo = '_lo' if len(sys.argv) > 3 and sys.argv[3] == 'lo' else ''
for (H, R, b, op, cr) in ((4.6, 0.56, (0.1, 0), 0.52, 1), (3.3, 0.40, (-0.4, 1.35), 0.4, 0), (3.0, 0.37, (-0.3, -1.4), 0.95, 0)):
    P, S = neck(H, R, base=b, side=0.25 * np.sign(b[1])); F = frames(P, S, (-1, 0, 0)); F[:, :, 2] = F[:, :, 2]; 
    B = bones(F, op); obj('skin', M['skin' + lo], B, mats['skin']); obj('head', M['head' + lo], B, mats['head']); obj('spines', M['spines' + lo], B, mats['head']); cr and obj('crown', M['crown' + lo], B, mats['head'])
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 1100, 800; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
bpy.ops.mesh.primitive_plane_add(size=60); g = bpy.data.materials.new('g'); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (0.13, 0.10, 0.06, 1); bpy.context.object.data.materials.append(g)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.68, 0.9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
l = bpy.data.lights.new('s', 'SUN'); l.energy = 4; l.angle = 0.02; l.color = (1, 0.93, 0.82); o = bpy.data.objects.new('s', l); sc.collection.objects.link(o); o.rotation_euler = (-Vector((0.5, -0.6, 1))).to_track_quat('-Z', 'Y').to_euler()
c = bpy.data.cameras.new('c'); c.lens = 42; co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co
for i, (e, t) in enumerate([((7.5, -3.6, 1.8), (0.9, 0.1, 1.9)), ((-3.5, -6.5, 3.2), (0.7, 0, 1.8)), ((4.4, -1.6, 2.6), (1.7, 0.0, 2.7))]):
    co.location = e; co.rotation_euler = (Vector(t) - Vector(e)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{out}_{i}.png'; bpy.ops.render.render(write_still=True)
