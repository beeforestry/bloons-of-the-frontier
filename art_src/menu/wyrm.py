"""python wyrm.py out_dir : the black dragon of the menu as one small file, wyrm.bin, and its picture wyrm.webp. src/ui/menuDragon.ts draws it, so it can fly a real loop.
wyrm.bin: u32 points, u32 corners, then i16 x y z (x 16000), i8 normal + u8 light from around (4 bytes), u16 u v (x 65535) per point, then u16 corners. Axes are the game's: nose +x, up y, right z. GLB = where unglb.mjs wrote boss_dragon_fly."""
import sys, os, bpy, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import units
from PIL import Image
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
O, TRIS = sys.argv[1], int(os.environ.get('TRIS', 3800))
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
o = units.put('boss_dragon_fly', (0, 0, 0)); bpy.context.view_layer.objects.active = o; o.select_set(True)
w = o.modifiers.new('w', 'WELD'); w.merge_threshold = 1e-4; d = o.modifiers.new('d', 'DECIMATE'); d.ratio = TRIS / len(o.data.polygons); me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles()
co = np.array([v.co[:] for v in me.vertices]); nr = np.array([v.normal[:] for v in me.vertices]); uv = np.array([u.uv[:] for u in me.uv_layers[0].data])
T = BVHTree.FromPolygons([V(c) for c in co], [p.vertices[:] for p in me.polygons]); R = np.random.default_rng(1); S = R.normal(size=(96, 3)); S /= np.linalg.norm(S, axis=1)[:, None]
ao = np.array([np.mean([0 if T.ray_cast(V(c) + V(n) * .008, V(s if s @ n > 0 else -s), .45)[0] else 1 for s in S]) for c, n in zip(co, nr)]) # how open each point is
seen, P, I = {}, [], []
for t in me.loop_triangles:
    for l in t.loops:
        v = me.loops[l].vertex_index; k = (v, round(uv[l][0], 4), round(uv[l][1], 4))
        if k not in seen: seen[k] = len(P); P.append((v, *uv[l]))
        I.append(seen[k])
P = np.array(P); i = P[:, 0].astype(int); ax = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); rec = np.zeros(len(P), dtype=[('p', '<i2', 3), ('n', 'i1', 3), ('a', 'u1'), ('u', '<u2', 2)])
rec['p'] = np.round(ax(co[i]) * 16000); rec['n'] = np.round(ax(nr[i]) * 127); rec['a'] = np.round(ao[i] * 255); rec['u'] = np.round(np.clip(np.stack([P[:, 1], 1 - P[:, 2]], 1), 0, 1) * 65535)
open(os.path.join(O, 'wyrm.bin'), 'wb').write(np.array([len(P), len(I)], '<u4').tobytes() + rec.tobytes() + np.array(I, '<u2').tobytes()); Image.open(os.path.join(units.DIR, 'boss_dragon_fly_0.png')).convert('RGB').resize((512, 512), Image.LANCZOS).save(os.path.join(O, 'wyrm.webp'), quality=72, method=6)
print(len(P), 'points', len(I) // 3, 'triangles', co.min(0), co.max(0), [(f, os.path.getsize(os.path.join(O, f))) for f in ('wyrm.bin', 'wyrm.webp')])
