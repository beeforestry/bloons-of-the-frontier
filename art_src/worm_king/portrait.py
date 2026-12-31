"""python portrait.py worm_dir out.png : his card in the class and monster pickers (assets/v3/boss_worms.webp), from the same model."""
from stage import *
d, out = sys.argv[1:3]; clean(); M = load(d); mats = {k: material(d, k) for k in ('skin', 'head')}; rg = np.random.default_rng(4)
for (H, R, b, op, cr, si, up) in ((4.7, 0.56, (0.1, 0), 0.60, 1, -0.55, 1.95), (3.3, 0.41, (-0.2, -1.35), 0.95, 0, -0.75, 1.75), (3.0, 0.37, (-0.5, 1.45), 0.42, 0, -0.2, 1.9)):
    P, S = neck(H, R, base=b, side=si, up0=up); B = bones(frames(P, S, (-1, 0, 0)), op); obj('skin', M['skin'], B, mats['skin']); obj('head', M['head'], B, mats['head']); obj('spines', M['spines'], B, mats['head']); cr and obj('crown', M['crown'], B, mats['head'])
keep = M['skin']['p'][:, 2] >= 0
for i in range(60): # the heap: small ones in the same hide
    a, r = rg.random() * math.tau, 0.9 + 1.25 * math.sqrt(rg.random()); c = np.array([math.cos(a) * r, math.sin(a) * r, 0.08 + 0.42 * rg.random() * (1.5 - r / 2.2)]); t = rg.random() * 6; k = rg.choice([-1, 1]) * rg.uniform(1.2, 2.8); L = rg.uniform(0.75, 1.15); P = [c]
    for j in range(RINGS): q = t + k * j / RINGS; P.append(P[-1] + np.array([math.cos(q), math.sin(q), 0.35 * math.cos(j * 0.4 + i)]) * L / RINGS)
    s = np.linspace(0, 1, RINGS + 1); S = 0.075 * np.sin(np.pi * np.clip(s * 0.92 + 0.06, 0, 1)) ** 0.5 * rg.uniform(0.9, 1.3); obj('w', M['skin_lo'], bones(frames(P, S, (0, 0, 1)), 0.0), mats['skin'])
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = 640; sc.render.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = 0.5
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.66, 0.85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.55
def sun(v, e, col): l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.angle = 0.05; l.color = col; o = bpy.data.objects.new('s', l); sc.collection.objects.link(o); o.rotation_euler = (-Vector(v)).to_track_quat('-Z', 'Y').to_euler()
sun((0.6, -0.9, 1), 4.2, (1, 0.93, 0.82)); sun((-0.8, 0.9, 0.5), 2.5, (0.7, 0.82, 1))
c = bpy.data.cameras.new('c'); c.lens = 50; co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co; e = Vector((6.6, -7.4, 3.2)); co.location = e; co.rotation_euler = (Vector((0.35, -0.35, 1.72)) - e).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = out; bpy.ops.render.render(write_still=True)
