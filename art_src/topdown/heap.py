"""Heaps of freshly broken earth, seen as the map sees everything (t300, src/render/digFx.ts): python heap.py public/assets/v3/dig_heaps.webp   -> four of them side by side, each with its shadow. Original work."""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'glb_bulwark'))
import numpy as np
from topcam import *
from mathutils import noise, Vector as V
import parts
from PIL import Image
N_, PX_, W_ = 4, 168, 3.0
def earth(name, base, wet, dry):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 0.95; co = t.nodes.new('ShaderNodeTexCoord'); lin = lambda h: tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)) + (1,)
    a = t.nodes.new('ShaderNodeTexNoise'); a.inputs['Scale'].default_value = 3.2; a.inputs['Detail'].default_value = 9; a.inputs['Roughness'].default_value = 0.72; r = t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = 0.32; r.color_ramp.elements[0].color = lin(wet); r.color_ramp.elements[1].position = 0.72; r.color_ramp.elements[1].color = lin(dry); e = r.color_ramp.elements.new(0.52); e.color = lin(base)
    f = t.nodes.new('ShaderNodeTexNoise'); f.inputs['Scale'].default_value = 26; f.inputs['Detail'].default_value = 8; bp = t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.7; bp.inputs['Distance'].default_value = 0.05
    for q in (a, f): t.links.new(co.outputs['Object'], q.inputs['Vector'])
    t.links.new(a.outputs['Fac'], r.inputs[0]); t.links.new(r.outputs[0], b.inputs['Base Color']); t.links.new(f.outputs['Fac'], bp.inputs['Height']); t.links.new(bp.outputs[0], b.inputs['Normal']); return m
def put(bm, m, name):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); [setattr(p, 'use_smooth', True) for p in me.polygons]; o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(m); o['part'] = name; o['mirror'] = False; o['smooth'] = False; parts.OBJ.append(o); return o
def heap(seed):
    bpy.ops.wm.read_factory_settings(use_empty=True); parts.OBJ.clear(); R = np.random.default_rng(seed); E = earth('soil', '#4e3520', '#2c1b0f', '#7d5d3b'); off = V((seed * 7.3, seed * 3.1, 0))
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=110, y_segments=110, size=1.25)
    for v in list(bm.verts):
        x, y = v.co.x, v.co.y; r = math.hypot(x, y); edge = 0.92 + 0.22 * noise.noise(V((x * 1.6, y * 1.6, 0)) / max(r, 0.2) + off); h = max(0.0, 1 - (r / edge) ** 2); z = 0.42 * h ** 0.7 + h ** 0.3 * (0.13 * noise.noise(V((x, y, 0)) * 3.1 + off) + 0.09 * noise.noise(V((x, y, 0)) * 7 + off) + 0.05 * noise.noise(V((x, y, 0)) * 16 + off)); v.co.z = z if h > 0 else -0.2
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.co.z < 0.004 for v in f.verts)], context='FACES'); top = {}; put(bm, E, 'heap')
    for i in range(95): # clods, the small ones farther out
        a = R.uniform(0, math.tau); d = 1.12 * math.sqrt(R.uniform(0, 1)); s = R.uniform(0.035, 0.15) * (1.15 - 0.55 * d); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1); o = V(R.uniform(-50, 50, 3)); sq = V((R.uniform(0.8, 1.25), R.uniform(0.7, 1.1), R.uniform(0.6, 0.9)))
        for v in bm.verts: n = v.co.normalized(); k = 1 + 0.42 * noise.noise(n * 1.5 + o) + 0.20 * noise.noise(n * 4 + o) + 0.08 * noise.noise(n * 9 + o); v.co = V((n.x * k * sq.x, n.y * k * sq.y, n.z * k * sq.z)) * s
        q = put(bm, E, 'clod'); q.location = (math.cos(a) * d, math.sin(a) * d, max(0, 0.42 * max(0, 1 - d * d) ** 0.7) + s * 0.35); q.rotation_euler = tuple(R.uniform(0, 6, 3)); M = q.rotation_euler.to_matrix(); q.data.transform(M.to_4x4()); q.data.transform(Matrix.Translation(q.location)); q.location = (0, 0, 0); q.rotation_euler = (0, 0, 0)
    shoot(f'/tmp/heap_{seed}', PX_ * 2, 48, W_, 0.0, None, glow=False, real=True, heads=[0])
    im = Image.open(f'/tmp/heap_{seed}_00.png').convert('RGBA').resize((PX_, PX_), Image.LANCZOS); sh = np.array(Image.open(f'/tmp/heap_{seed}_00_sh.png').convert('L').resize((PX_, PX_), Image.LANCZOS)).astype(float); A = np.zeros((PX_, PX_, 4)); A[..., 3] = sh * 0.5; B = np.array(im).astype(float); B[..., :3] = np.minimum(255, 255 * (B[..., :3] / 255) ** 0.84 * 1.12); im = Image.fromarray(B.astype(np.uint8)); o = Image.fromarray(A.astype(np.uint8)); o.alpha_composite(im); return o
if __name__ == '__main__':
    S = Image.new('RGBA', (PX_ * N_, PX_)); [S.paste(heap(3 + i), (i * PX_, 0)) for i in range(N_)]; S.save(sys.argv[1], quality=82, method=6); print(os.path.getsize(sys.argv[1]))
