"""python hero.py out.png key pose yaw px spp [pitch] : one of the map's own photoreal models (../topdown) seen from the front, lit like the sunset of the main menu's picture.
yaw = degrees the unit is turned (0 = it faces right, 180 = left, 270 = towards the eye). Prints the box it fills. Transparent PNG, no shadow."""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'topdown'))
import importlib, math, bpy, numpy as np
from mathutils import Vector
import topcam, parts, real as RL, make
def light(sc, rig, warm=1.0, fill=1.0):
    """A low orange sun behind the left shoulder of the eye's view, storm blue from the other side, a hot rim from behind."""
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
    def sun(v, e, col, ang):
        l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = col; l.angle = ang; o = bpy.data.objects.new('s', l); sc.collection.objects.link(o); o.parent = rig; o.rotation_euler = (-Vector(v)).to_track_quat('-Z', 'Y').to_euler()
    sun((-1.0, 0.18, 0.34), 7.5 * warm, (1.0, 0.50, 0.19), 0.05); sun((0.75, 1.0, 0.75), 2.6 * warm, (1.0, 0.70, 0.45), 0.12); sun((0.35, -1.0, 0.9), 0.75 * fill, (0.50, 0.70, 0.85), 1.2)
def main():
    out, key, pose, yaw, px, spp = sys.argv[1], sys.argv[2], int(sys.argv[3]), float(sys.argv[4]), int(sys.argv[5]), int(sys.argv[6]); pitch = math.radians(float(sys.argv[7]) if len(sys.argv) > 7 else 7)
    mod, look, *_ = make.UNITS[key]; m = importlib.import_module(mod); m.build(look, pose)
    for mt in bpy.data.materials:
        for n in mt.node_tree.nodes if mt.node_tree else []:
            if n.type in ('AMBIENT_OCCLUSION', 'BEVEL'): n.samples = 4
    topcam.mirror_all(); sc, rig = topcam.setup(px, spp, 6, 0); RL.daylight(sc, rig); light(sc, rig); sc.world.node_tree.nodes['Background'].inputs[1].default_value = float(os.environ.get('SKY', 0.22))
    sc.view_settings.exposure = float(os.environ.get('EXP', 0.5)); sc.cycles.denoising_quality = 'HIGH'; sc.cycles.denoising_prefilter = 'ACCURATE'; sc.cycles.max_bounces = 5
    rig.rotation_euler = (0, 0, -math.radians(yaw)); bpy.context.view_layer.update(); T = topcam.tris(parts.OBJ).reshape(-1, 3)
    c = sc.camera; c.data.type = 'PERSP'; c.data.lens = 70; a = -math.radians(yaw); mid = (T.min(0) + T.max(0)) / 2; H = float(np.ptp(T[:, 2])); R = max(H, float(np.ptp(T[:, :2], 0).max()) * 0.9)
    # the eye stands on the rig's -Y side and looks at the middle of the unit
    d = Vector((0, -math.cos(pitch), math.sin(pitch))); rig.location = (float(mid[0]), float(mid[1]), 0); c.location = Vector((0, 0, float(mid[2]))) + d * R * 2.9; c.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = out; bpy.ops.render.render(write_still=True); from PIL import Image; print('BOX', key, Image.open(out).getbbox(), flush=True)
main()
