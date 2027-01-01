"""The game's own first-person models in Blender: node unglb.mjs writes them as plain arrays, load() makes one mesh of each, put() stands copies in a scene.
Game axes (+X front, +Y up) become Blender's (+X front, +Z up)."""
import json, os, math, bpy, numpy as np
from mathutils import Vector
DIR = os.environ.get('GLB', '/tmp/glb'); _M, USED = {}, set()
def _mat(n, img, metal):
    m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .62; b.inputs['Metallic'].default_value = metal
    if img:
        f = os.path.join(DIR, os.path.splitext(img)[0] + '.png')
        if not os.path.exists(f): from PIL import Image; Image.open(os.path.join(DIR, img)).convert('RGB').save(f)
        i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f); g = t.nodes.new('ShaderNodeHueSaturation'); g.inputs['Saturation'].default_value = 1.1; g.inputs['Value'].default_value = float(os.environ.get('LIFT', 2.1)); t.links.new(i.outputs[0], g.inputs['Color']); t.links.new(g.outputs[0], b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value = (.9, .35, .1, 1)
    return m
def load(name, bend=None, metal=.0, skip=()):
    """The mesh of a model; bend maps an (n, 3) array of its points (Blender axes) to new places."""
    if (name, bend) in _M: return _M[name, bend]
    P, F, U, S, mats = [], [], [], [], []; n0 = 0
    for p in json.load(open(os.path.join(DIR, name + '.json'))):
        if p.get('node') in skip: continue
        v = np.array(p['pos'], dtype=np.float64).reshape(-1, 3)[:, [0, 2, 1]] * (1, -1, 1); f = np.array(p['idx'], dtype=np.int64).reshape(-1, 3); k = p.get('img')
        if k not in mats: mats.append(k)
        u = np.array(p['uv'], dtype=np.float64).reshape(-1, 2) if p.get('uv') else np.zeros((len(v), 2)); P.append(bend(v) if bend else v); F.append(f + n0); U.append(u); S += [mats.index(k)] * len(f); n0 += len(v)
    P, F, U = np.concatenate(P), np.concatenate(F), np.concatenate(U); me = bpy.data.meshes.new(name); me.from_pydata(P.tolist(), [], F.tolist()); l = np.zeros(len(me.loops), dtype=np.int64); me.loops.foreach_get('vertex_index', l)
    uv = me.uv_layers.new().data; w = U[l]; w[:, 1] = 1 - w[:, 1]; uv.foreach_set('uv', w.ravel()); me.polygons.foreach_set('material_index', np.array(S)); me.polygons.foreach_set('use_smooth', np.ones(len(S), dtype=bool)); [me.materials.append(_mat(f'{name}_{i}', k, metal)) for i, k in enumerate(mats)]; me.update(); _M[name, bend] = me; USED.add(name); return me
def put(name, at, yaw=0.0, s=1.0, pitch=0.0, roll=0.0, **k):
    """yaw in degrees: 0 = faces right (+X), 90 = away from the eye, 270 = towards it; pitch > 0 = nose up."""
    o = bpy.data.objects.new(name, load(name, **k)); bpy.context.scene.collection.objects.link(o); o.rotation_mode = 'ZYX'; o.rotation_euler = (math.radians(roll), -math.radians(pitch), math.radians(yaw)); o.location = at; o.scale = (s,) * 3; return o
def wingbeat(u):
    """The dragon's wing beat at u (0..1), the same hinges and timing as src/fps/dragon3d.ts: wings turn at the root, the tips trail."""
    u %= 1; q = u / .42 * .5 if u < .42 else .5 + (u - .42) / .58 * .5; a = q * math.tau; c, l = math.cos(a), math.cos(a - 1.05); flap, tip = c * .66 - .36, (l - c) * .5; st = lambda e0, e1, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - e0) / (e1 - e0), 0, 1))
    def turn(s, z, a): k, j = np.cos(a), np.sin(a); return k * s - j * z, j * s + k * z
    def bend(v):
        v = v.copy(); sd = np.where(v[:, 1] < 0, -1.0, 1.0); s = np.abs(v[:, 1]) - .10; w = s > 0; x, z = s[w], v[w, 2] - .42; e, oz = .32, .42 * .55
        a_, b_ = turn(x - e, z - oz, tip * st(e - .14, e + .2, x)); a_, b_ = turn(a_ + e, b_ + oz, flap * st(0, .09, x)); v[w, 1] = sd[w] * (a_ + .10); v[w, 2] = .42 + b_; return v
    return bend
