"""The heap of earth of first person (t300, src/fps/dig3d.ts): python heap3d.py picture.webp mesh.ts   -> what it looks like from straight above, in even light, and a light mesh to lay it over. Original work."""
import sys, base64; import heap as H; from heap import *
out, ts = sys.argv[1:3]; SEED, W3, PX3 = 5, 2.7, 400
H.heap(SEED) # builds it (and leaves it in the scene)
for o in list(bpy.data.objects):
    if o.type in ('LIGHT', 'CAMERA', 'EMPTY'): bpy.data.objects.remove(o)
sc = bpy.context.scene; w = bpy.data.worlds.new('even'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
cd = bpy.data.cameras.new('top'); cd.type = 'ORTHO'; cd.ortho_scale = W3; co = bpy.data.objects.new('top', cd); co.location = (0, 0, 10); sc.collection.objects.link(co); sc.camera = co; r = sc.render; r.use_border = False; r.resolution_x = r.resolution_y = PX3; r.resolution_percentage = 100; r.film_transparent = True; sc.cycles.samples = 64; sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = 0.55; r.filepath = '/tmp/heap3.png'
for o in parts.OBJ: o.hide_render = False
bpy.ops.render.render(write_still=True); im = np.array(Image.open('/tmp/heap3.png').convert('RGBA')).astype(float)
# under the edges: the colour runs on, so that no light seam shows
a = im[..., 3:] / 255; mean = (im[..., :3] * a).sum((0, 1)) / a.sum(); im[..., :3] = im[..., :3] * a + mean * (1 - a); im[..., 3] = 255; Image.fromarray(im.astype(np.uint8)).convert('RGB').save(out, quality=86, method=6)
# the mesh: rings over the heap itself, then the largest clods
O = [o for o in parts.OBJ if o.name.startswith('heap')][0]; from mathutils.bvhtree import BVHTree
me = O.data; T = BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons]); P, F = [], []; RN, SN = 7, 20
def top(x, y): h = T.ray_cast(V((x, y, 5)), V((0, 0, -1))); return h[0].z if h[0] else None
P.append((0, 0, top(0, 0)))
for i in range(1, RN + 1):
    for j in range(SN):
        q = (j + 0.5 * (i % 2)) / SN * math.tau; rim = next(d for d in np.linspace(1.24, 0.3, 90) if top(math.cos(q) * d, math.sin(q) * d) is not None); d = rim * min(1, i / (RN - 0.35)) ** 0.8; x, y = math.cos(q) * d, math.sin(q) * d; P.append((x, y, -0.10 if i == RN else top(x, y) or 0.0))
for j in range(SN): F.append((0, 1 + j, 1 + (j + 1) % SN))
for i in range(RN - 1):
    for j in range(SN):
        A, B = 1 + i * SN, 1 + (i + 1) * SN; k = (j + 1) % SN; F += [(A + j, B + j, B + k), (A + j, B + k, A + k)] if i % 2 == 0 else [(A + j, B + j, A + k), (A + k, B + j, B + k)]
C = sorted([o for o in parts.OBJ if o.name.startswith('clod')], key=lambda o: -max(o.dimensions))[:16]; ico = bmesh.new(); bmesh.ops.create_icosphere(ico, subdivisions=1, radius=1); ico.verts.ensure_lookup_table(); iv = [v.co.copy() for v in ico.verts]; jf = [tuple(v.index for v in f.verts) for f in ico.faces]
for o in C:
    Q = np.array([v.co[:] for v in o.data.vertices]); c = Q.mean(0); n0 = len(P)
    for d in iv: k = Q[np.argmax((Q - c) @ np.array(d))]; P.append(tuple(k))
    F += [tuple(n0 + i for i in f) for f in jf]
P = np.array(P); q = np.round(P / 1.5 * 32767).clip(-32767, 32767).astype('<i2'); b = lambda x: base64.b64encode(x.tobytes()).decode(); F = np.array(F).astype('<u2')
open(ts, 'w').write(f"// made by art_src/topdown/heap3d.py: a heap of broken earth. Points x, y, up (times 1.5 / 32767), and which make a face; its picture lies over it from above, {W3} wide.\nexport const HEAP = {{ wide: {W3}, pos: '{b(q)}', face: '{b(F)}' }};\n"); print(len(P), 'points', len(F), 'faces', os.path.getsize(out), os.path.getsize(ts))
