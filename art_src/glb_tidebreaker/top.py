"""python top.py out_dir size samples step look...  -> <look>_<nn>.png + _glow + _sh and <look>.json: the ship seen almost from above, as the map is, in 16 headings
(heading n = n * 22.5 degrees clockwise on the screen, 0 = bow to the right). The sun stands still while the ship turns: it shines from the top of the map,
a little from the left, so shadows fall down the screen like those of the palms in the map photos. _sh = the ship's shadow on the sea, worked out from its shape."""
import sys, os, json, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from mathutils import Vector, Matrix
from PIL import Image, ImageDraw
import ship, parts, render as tr
EL = math.radians(70); N = 16; W = 20.4; MID = (0.6, -0.55)       # camera height; metres across a frame; what stands in its middle: metres along the ship, metres up the screen
COT, SIDE = 0.9, math.radians(20)                                 # a shadow is this much longer than the thing is high, and falls this far off straight down (to the right)
def setup(size, samples):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3; sc.render.use_persistent_data = True
    sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = size; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'Standard'
    rig = bpy.data.objects.new('rig', None); sc.collection.objects.link(rig); rig.location = (MID[0], 0, 0)
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = W; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; co.parent = rig
    d = Vector((0, -math.cos(EL), math.sin(EL))); up = Vector((0, math.sin(EL), math.cos(EL))); co.location = d * 40 + up * MID[1]; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    def sun(v, e, col, ang):
        l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = col; l.angle = ang; o = bpy.data.objects.new('s', l); sc.collection.objects.link(o); o.parent = rig; o.rotation_euler = (-Vector(v)).to_track_quat('-Z', 'Y').to_euler()
    sun((-math.sin(SIDE), math.cos(SIDE), 1 / COT), 4.3, (1.0, 0.92, 0.78), 0.05); sun((0.5, -1.0, 0.7), 1.0, (0.70, 0.82, 1.0), 0.6)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.72, 0.84, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.42
    return sc, rig
def tris():
    dg = bpy.context.evaluated_depsgraph_get(); out = []
    for o in parts.OBJ:
        e = o.evaluated_get(dg); m = e.to_mesh(); m.calc_loop_triangles(); v = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', v); v = v.reshape(-1, 3); M = np.array(o.matrix_world); v = v @ M[:3, :3].T + M[:3, 3]
        t = np.empty(len(m.loop_triangles) * 3, np.int32); m.loop_triangles.foreach_get('vertices', t); out.append(v[t.reshape(-1, 3)]); e.to_mesh_clear()
    return np.concatenate(out)
def shadow(T, a, size):
    q = 2; s = size * q; z = np.maximum(T[..., 2], 0); x, y = T[..., 0] - MID[0], T[..., 1]; X = x * math.cos(a) + y * math.sin(a); Y = -x * math.sin(a) + y * math.cos(a) # in the camera's frame: right, away
    X = X + z * COT * math.sin(SIDE); Y = Y - z * COT * math.cos(SIDE); k = s / W; px = s / 2 + X * k; py = s / 2 - (Y * math.sin(EL) - MID[1]) * k; im = Image.new('L', (s, s)); dr = ImageDraw.Draw(im)
    for t in np.stack([px, py], -1).reshape(-1, 6).tolist(): dr.polygon(t, fill=255)
    return im.resize((size, size), Image.LANCZOS)
if __name__ == '__main__':
    out, size, spp, step = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]); os.makedirs(out, exist_ok=True)
    for lk in sys.argv[5:]:
        info = ship.build(lk); tr.mirror_all(); sc, rig = setup(size, spp); bpy.context.view_layer.update(); T = tris(); json.dump({'muzzle': list(info['muzzle']), 'gun': list(info['gun']), 'tris': len(T)}, open(f'{out}/{lk}.json', 'w'))
        def go(tag):
            for i in range(0, N, step): rig.rotation_euler = (0, 0, i * math.tau / N); sc.render.filepath = f'{out}/{lk}_{i:02d}{tag}.png'; bpy.ops.render.render(write_still=True)
        for i in range(0, N, step): shadow(T, i * math.tau / N, size).save(f'{out}/{lk}_{i:02d}_sh.png')
        go('')
        blk = bpy.data.materials.new('blk'); blk.use_nodes = True; blk.node_tree.nodes.clear(); e = blk.node_tree.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (0, 0, 0, 1); q = blk.node_tree.nodes.new('ShaderNodeOutputMaterial'); blk.node_tree.links.new(e.outputs[0], q.inputs[0])
        for o in parts.OBJ:
            if 'glow' not in o.data.materials[0]: o.data.materials[0] = blk
        sc.cycles.samples = 4; sc.cycles.use_denoising = False; sc.render.resolution_percentage = 50; go('_glow'); print('DONE', lk, flush=True)
