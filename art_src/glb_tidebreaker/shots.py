"""python shots.py out_dir width samples look...  -> <look>.png + <look>_glow.png + <look>.json: the map picture (3/4 view, transparent), all looks at one scale.
The camera, lights and mirror step are the tank's (../glb_bulwark/render.py)."""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
import ship, parts, render as tr
from bpy_extras.object_utils import world_to_camera_view as w2c
tr.W, tr.HH = 15.6, 10.6; AIM = Vector((0.55, 0, 2.95))
if __name__ == '__main__':
    out, size, spp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    for lk in sys.argv[4:]:
        info = ship.build(lk); tr.mirror_all(); co = tr.scene(size, spp); co.location += AIM - Vector((0.12, 0, 1.98)); bpy.context.view_layer.update(); sc = bpy.context.scene
        at = lambda p: (lambda u: [u.x, 1 - u.y])(w2c(sc, co, Vector(p)))
        json.dump({'muzzle': at(info['muzzle']), 'foot': at((0, 0, 0)), 'gun': at((info['gun'][0] + 1.6, 0, info['gun'][2])), 'fore': at((1, 0, 0)), 'side': at((0, 1, 0))}, open(f'{out}/{lk}.json', 'w'))
        sc.render.filepath = f'{out}/{lk}.png'; bpy.ops.render.render(write_still=True)
        blk = bpy.data.materials.new('blk'); blk.use_nodes = True; blk.node_tree.nodes.clear(); e = blk.node_tree.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (0, 0, 0, 1); q = blk.node_tree.nodes.new('ShaderNodeOutputMaterial'); blk.node_tree.links.new(e.outputs[0], q.inputs[0])
        for o in parts.OBJ:
            if 'glow' not in o.data.materials[0]: o.data.materials[0] = blk
        sc.cycles.samples = 4; sc.cycles.use_denoising = False; sc.render.resolution_percentage = 50; sc.render.filepath = f'{out}/{lk}_glow.png'; bpy.ops.render.render(write_still=True); print('DONE', lk, flush=True)
