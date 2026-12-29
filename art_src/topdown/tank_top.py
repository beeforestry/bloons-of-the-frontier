"""The Bulwark Battle Tank from above in its ten looks: pose 0 = hull, 1 = turret with its gun, standing on its own axis (the game turns them apart)."""
from topcam import *
import real
parts.paint, parts.glow = real.paint, real.glow # the same tank in real paint
import tank
LOOKS = tank.LOOKS; W, MID = 10.4, -0.25; SIZE = {0: (10.4, -0.25), 1: (11.6, 0.35)}; REAL = True; AXIS = -0.35; DECK = 1.86
def build(look, pose):
    tank.build(LOOKS[look]); return parts.OBJ
def objs(pose):
    if pose:
        for o in parts.OBJ: o.location.x -= AXIS
    bpy.context.view_layer.update(); return [o for o in parts.OBJ if (o['part'] == 'hull') == (pose == 0)]
