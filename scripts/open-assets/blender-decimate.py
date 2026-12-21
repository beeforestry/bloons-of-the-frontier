# Called by scripts/fetch-open-assets.mjs when an asset sets "blenderDecimate": true and meshoptimizer
# could not reach the triangle budget (it preserves UV / normal seams, so textured scans stop early).
#   blender -b -P blender-decimate.py -- in.glb out.glb ratio
import bpy, sys
src, dst, ratio = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    for mod in list(o.modifiers):
        o.modifiers.remove(mod)
    m = o.modifiers.new('dec', 'DECIMATE')
    m.ratio = float(ratio)
    m.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='dec')
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='AUTO', export_yup=True)
