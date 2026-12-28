"""python render.py out_dir size samples look...  -> <look>.png: the map picture (3/4 view, transparent), all looks at one scale."""
import sys, os, math; sys.path.insert(0, os.path.dirname(__file__))
import bpy
from mathutils import Vector
import parts, tank, json
AZ, EL = math.radians(31), math.radians(30)      # camera: from the front right side, looking down
W, HH = 9.2, 6.7                                  # metres across the picture
def mirror_all():
    for o in parts.OBJ:
        if o['mirror']:
            md = o.modifiers.new('m', 'MIRROR'); md.use_axis = (False, True, False); e = bpy.data.objects.get('ORIGIN') or bpy.data.objects.new('ORIGIN', None); md.mirror_object = e; md.use_mirror_merge = False
        if o['smooth']:
            for p in o.data.polygons: p.use_smooth = True
            wn = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); wn.keep_sharp = True
            o.data.set_sharp_from_angle(angle=math.radians(38))
def scene(size, samples, shadow=False):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4
    sc.render.film_transparent = True; sc.render.resolution_x = size; sc.render.resolution_y = int(size * HH / W); sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard';
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = W; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    d = Vector((math.sin(AZ) * math.cos(EL), -math.cos(AZ) * math.cos(EL), math.sin(EL))); tgt = Vector((0.12, 0, 1.98)); co.location = tgt + d * 30; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    def sun(v, e, col, ang):
        l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = col; l.angle = ang; o = bpy.data.objects.new('s', l); sc.collection.objects.link(o); o.rotation_euler = (-Vector(v)).to_track_quat('-Z', 'Y').to_euler()
    sun((-0.75, -0.75, 1.25), 4.6, (1.0, 0.90, 0.74), 0.10); sun((1.2, 0.35, 0.55), 1.5, (0.62, 0.78, 1.0), 0.4); sun((0.3, -1.0, 0.25), 0.55, (1.0, 0.86, 0.72), 0.8)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.70, 0.78, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.30
    return co
if __name__ == '__main__':
    out, size, spp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    from bpy_extras.object_utils import world_to_camera_view as w2c
    for lk in sys.argv[4:]:
        info = tank.build(lk); mirror_all(); co = scene(size, spp); bpy.context.view_layer.update()
        u = w2c(bpy.context.scene, co, Vector(info['muzzle'])); f = w2c(bpy.context.scene, co, Vector((0, 0, 0)))
        json.dump({'muzzle': [u.x, 1 - u.y], 'foot': [f.x, 1 - f.y]}, open(f'{out}/{lk}.json', 'w'))
        bpy.context.scene.render.filepath = f'{out}/{lk}.png'; bpy.ops.render.render(write_still=True); 
        # glow alone, for the halo
        blk = bpy.data.materials.new('blk'); blk.use_nodes = True; blk.node_tree.nodes.clear(); e = blk.node_tree.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (0, 0, 0, 1); q = blk.node_tree.nodes.new('ShaderNodeOutputMaterial'); blk.node_tree.links.new(e.outputs[0], q.inputs[0])
        for o in parts.OBJ:
            if 'glow' not in o.data.materials[0]: o.data.materials[0] = blk
        sc = bpy.context.scene; sc.cycles.samples = 4; sc.cycles.use_denoising = False; sc.render.resolution_percentage = 50; sc.render.filepath = f'{out}/{lk}_glow.png'; bpy.ops.render.render(write_still=True); print('DONE', lk, flush=True)
