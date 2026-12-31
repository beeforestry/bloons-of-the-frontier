"""The Worm King from above, as the map draws him: not whole animations but pieces, one ring of body and the head, seen from 70 degrees up in 16 headings and every
slope. The game strings the rings along the same moving spine the first person view bends its model with (src/game/kingPose.ts), back to front.
python sheet.py worm_dir out_dir : king_top.png (packed) and king_top.json. Light and view are those of ../topdown/topcam.py."""
import sys, json; from stage import *; from PIL import Image
d, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True); PX = int(os.environ.get('PX', 16)); SPP = int(os.environ.get('SPP', 24)) # PX = picture px per unit (a body's radius)
N = 16; EL = math.radians(70); BODYP = [-67.5 + 22.5 * i for i in range(9)]; HEADP = [-67.5 + 22.5 * i for i in range(8)]; OPEN = (0.12, 0.5, 1.0); M = load(d)
def frame(pitch, h): p, a = math.radians(pitch), math.radians(-h * 360 / N); R = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]]); T = R @ [math.cos(p), 0, math.sin(p)]; Nn = R @ [-math.sin(p), 0, math.cos(p)]; return np.column_stack([Nn, np.cross(T, Nn), T])
def shot(name, rows, cell, place):
    """One picture with every piece on a grid. rows = pitches (and jaws), place(row, heading, origin, mats) builds a piece there."""
    clean(); mats = {k: material(d, k) for k in ('skin', 'head')}; [setattr(m.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'], 'default_value', 0.22) for m in mats.values()]; g = mats['cap'] = bpy.data.materials.new('cap'); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.055, 0.006, 0.007, 1); g.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1; g.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0; sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4; sc.render.film_transparent = True; W, H = N * cell, len(rows) * cell
    sc.render.resolution_x, sc.render.resolution_y = int(W * PX), int(H * PX); sc.render.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = 0.7
    back = np.array([0, -math.cos(EL), math.sin(EL)]); up = np.array([0, math.sin(EL), math.cos(EL)]); c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = max(W, H); co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co; co.location = back * 60; co.rotation_euler = Vector(-back).to_track_quat('-Z', 'Y').to_euler(); c.clip_end = 200
    def sun(v, e, col, ang): l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = col; l.angle = ang; o = bpy.data.objects.new('s', l); sc.collection.objects.link(o); o.rotation_euler = (-Vector(v)).to_track_quat('-Z', 'Y').to_euler()
    q = math.radians(20); sun((-math.sin(q), math.cos(q), 1 / 0.9), 4.3, (1.0, 0.92, 0.78), 0.05); sun((0.5, -1.0, 0.7), 1.0, (0.70, 0.82, 1.0), 0.6); w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.72, 0.84, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.5
    for i, r in enumerate(rows):
        for h in range(N): place(r, h, np.array([1.0, 0, 0]) * ((h + 0.5) * cell - W / 2) + up * (H / 2 - (i + 0.5) * cell), mats)
    sc.render.filepath = f'{out}/{name}.png'; bpy.ops.render.render(write_still=True); return np.array(Image.open(f'{out}/{name}.png').convert('RGBA')), int(cell * PX)
def cap(B, z, r, mat): # closes a cut tube with a low dome, so nothing shows through between two rings
    P, F = [], []; n = 28
    for i, q in enumerate((1.0, 0.8, 0.5, 0.0)): P += [(r * q * math.cos(k / n * math.tau), r * q * math.sin(k / n * math.tau), z + 0.10 * (1 - q * q)) for k in range(n)]
    for i in range(3): F += [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for k in range(n)]
    P = np.array(P) @ B[:, :3].T + B[:, 3]; me = bpy.data.meshes.new('cap'); me.from_pydata(P.tolist(), [], F); me.polygons.foreach_set('use_smooth', [True] * len(F)); o = bpy.data.objects.new('cap', me); o.data.materials.append(mat); bpy.context.collection.objects.link(o); return o
def at(F, o, mid): return np.column_stack([F, o - F[:, 2] * mid])
RB = np.array([np.eye(3, 4)] * 33)
def ring_piece(r, h, o, mats): # ring 10, hanging a little over its neighbours so bends show no gap
    F = at(frame(r, h), o, 10.5 * PITCH); B = np.array([F] * 33); cap(F, 11.1 * PITCH, 1.0, mats['cap']); cap(F, 9.3 * PITCH, 0.99, mats['cap']); m = M['skin']; z = m['p'][:, 2] / PITCH; obj('s', m, B, mats['skin'], (z > 9.2) & (z < 11.15)); b = M['head']; zb = b['p'][:, 2] / PITCH; obj('b', b, B, mats['head'], (b['j'][:, 0] == 10) & (zb < 11.5) & (zb > 9))
def head_piece(only_crown):
    def f(r, h, o, mats):
        F = at(frame(r[0], h), o, BODY + 0.9); B = bones(np.array([np.column_stack([F[:, :3], F[:, 3] + F[:, 2] * j * PITCH]) for j in range(RINGS + 1)]), r[1]); m = M['head']; a = obj('h', m, B, mats['head'], (m['j'][:, 0] >= RINGS) & (m['p'][:, 2] > BODY - 0.2)); q = cap(np.column_stack([F[:, :3], F[:, 3]]), BODY - 0.32, 0.98, mats['cap']); z = M['skin']['p'][:, 2]; s = obj('s', M['skin'], B, mats['skin'], z > BODY - PITCH * 1.1)
        if only_crown: a.is_holdout = s.is_holdout = q.is_holdout = True; obj('c', M['crown'], B, mats['head'])
    return f
def soil(): # the broken ground he stands in: heaped earth with clods, 3.7 units of 2 to a side
    from model import fbm, ss
    def place(r, h, o, mats):
        if h: return
        n = 240; u = np.linspace(-1, 1, n) * 6.6; X, Y = np.meshgrid(u, u); q = np.hypot(X, Y); a, b, c = fbm(n, n, 5, 5), fbm(n, n, 6, 14), fbm(n, n, 7, 40, 1.6); rr = q + 0.55 * a + 0.35 * b; H = ss(-rr, -6.0, -4.2) * (0.35 + 0.65 * ss(rr, 1.6, 4.4)) * (0.45 + 0.30 * a + 0.26 * b + 0.12 * c); H = np.where(rr > 5.7, -9, H); P = np.stack([X, Y, np.maximum(H, -0.02)], -1).reshape(-1, 3) + o
        F = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(n - 1) for j in range(n - 1) if H[i, j] > -5 and H[i + 1, j + 1] > -5 and H[i, j + 1] > -5 and H[i + 1, j] > -5]; g = bpy.data.materials.new('g'); g.use_nodes = True; N_, L_ = g.node_tree.nodes, g.node_tree.links; t = N_.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 1.6; t.inputs['Detail'].default_value = 8; m = N_.new('ShaderNodeMix'); m.data_type = 'RGBA'; m.inputs[6].default_value = (0.030, 0.018, 0.010, 1); m.inputs[7].default_value = (0.150, 0.095, 0.052, 1); L_.new(t.outputs[0], m.inputs[0]); L_.new(m.outputs[2], N_['Principled BSDF'].inputs['Base Color']); N_['Principled BSDF'].inputs['Roughness'].default_value = 0.95
        me = bpy.data.meshes.new('soil'); me.from_pydata(P.tolist(), [], F); me.polygons.foreach_set('use_smooth', [True] * len(F)); ob = bpy.data.objects.new('soil', me); ob.data.materials.append(g); bpy.context.collection.objects.link(ob); rg = np.random.default_rng(3)
        for i in range(150):
            w = rg.random() * math.tau; d_ = rg.uniform(2.2, 6.3); s_ = rg.uniform(0.08, 0.34) * (1.2 - d_ / 9); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=s_, location=(o[0] + d_ * math.cos(w), o[1] + d_ * math.sin(w), o[2] + 0.35 * (d_ < 5) + s_ * 0.3)); k = bpy.context.object; k.data.materials.append(g); k.scale = (1, rg.uniform(0.6, 1), rg.uniform(0.5, 0.9)); k.rotation_euler = tuple(rg.random(3) * 6); v = k.data.vertices; [setattr(q_, 'co', q_.co * rg.uniform(0.78, 1.15)) for q_ in v]
    global N; N = 1; shot('soil', [0], 15.0, place)
JOBS = {'soil': soil, 'ring': lambda: shot('ring', BODYP, 3.4, ring_piece), 'head': lambda: shot('head', [(p, q) for q in OPEN for p in HEADP], 8.8, head_piece(False)), 'crown': lambda: shot('crown', [(p, OPEN[1]) for p in HEADP], 8.8, head_piece(True))}
if len(sys.argv) > 3: JOBS[sys.argv[3]](); sys.exit()
def rich(q): # the hide a little redder than the light leaves it, so he reads from far
    a = q[..., :3].astype(float) / 255; g = a.mean(-1, keepdims=True); a = np.clip(g + (a - g) * 1.32, 0, 1); a = np.clip(a * 1.06 - 0.015, 0, 1); return np.concatenate([(a * 255 + 0.5).astype(np.uint8), q[..., 3:]], -1)
def shady(q, i): # rings that stand upright are the feet of him, down between the others where little sky gets in
    d = np.interp(BODYP[i], [-90, -45, 22, 45, 67, 90, 112], [0.8, 0.95, 1.0, 0.9, 0.7, 0.5, 0.6]); a = q.astype(float); a[..., 0] *= d; a[..., 1] *= d * d; a[..., 2] *= d * d; return a.astype(np.uint8)
cells = {}
for k, cell in (('ring', 3.4), ('head', 8.8), ('crown', 8.8), ('soil', 15.0)):
    im = np.array(Image.open(f'{out}/{k}.png').convert('RGBA')); im = im if k == 'soil' else rich(im); c = int(cell * PX); rows = im.shape[0] // c
    for i in range(rows):
        for h in range(N if k != 'soil' else 1):
            q = im[i * c:(i + 1) * c, h * c:(h + 1) * c]; a = q[..., 3] > 10
            if not a.any(): cells[k, i, h] = None; continue
            y = np.where(a.any(1))[0]; x = np.where(a.any(0))[0]; y0, y1, x0, x1 = y[0], y[-1] + 1, x[0], x[-1] + 1; cells[k, i, h] = (shady(q, i) [y0:y1, x0:x1] if k == 'ring' else q[y0:y1, x0:x1], x0 - c / 2, y0 - c / 2)
W = 2048; x = y = sh = 1; sheet = np.zeros((6000, W, 4), np.uint8); J = dict(u=PX, n=N, ring=[], head=[], crown=[], soil=[]); pos = {}
for key, v in sorted(((k, v) for k, v in cells.items() if v), key=lambda q: -q[1][0].shape[0]):
    h, w = v[0].shape[:2]
    if x + w + 2 > W: x = 1; y += sh + 2; sh = 0
    sheet[y:y + h, x:x + w] = v[0]; pos[key] = [x, y, w, h, round(float(v[1]), 1), round(float(v[2]), 1)]; x += w + 2; sh = max(sh, h)
for (k, i, h) in cells: J[k] += pos.get((k, i, h), [0, 0, 0, 0, 0, 0])
# the small worms' ring: 16 headings lying flat, 28 px each, for the heap and for the swarms that tear off it
im = Image.fromarray(rich(np.array(Image.open(f'{out}/ring.png').convert('RGBA')))); c = int(3.4 * PX); mini = Image.new('RGBA', (28 * N, 28))
for h in range(N): q = im.crop((h * c, 3 * c, h * c + c, 4 * c)).crop((c // 2 - 20, c // 2 - 20, c // 2 + 20, c // 2 + 20)).resize((28, 28), Image.LANCZOS); a = np.array(q).astype(float); m = (a[..., :3] * a[..., 3:]).sum((0, 1)) / max(1, a[..., 3].sum()); a[..., :3] = np.clip(m * 1.12 + (a[..., :3] - m) * 0.62, 0, 255); mini.paste(Image.fromarray(a.astype(np.uint8)), (28 * h, 0))
mini.save(f'{out}/worm_ring.png')
H = y + sh + 1; Image.fromarray(sheet[:H]).save(f'{out}/king_top.png'); json.dump(J, open(f'{out}/king_top.json', 'w'), separators=(',', ':')); print(W, H, len(pos))
