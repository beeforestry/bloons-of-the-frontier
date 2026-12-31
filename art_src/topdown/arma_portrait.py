"""python arma_portrait.py out.webp : the Boulder Armadillo for cards and lists, standing, on nothing (t269)."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from armadillo import *
from PIL import Image
import real
build('armadillo', 16); sc, rig = setup(900, int(os.environ.get('SPP', 48)), 5.0, 1.3); real.daylight(sc, rig); co = sc.camera; e = D2(12); d = V((0, -math.cos(e), math.sin(e))); co.location = d * 40 + V((-0.45, 0, 1.45)); co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); rig.rotation_euler = (0, 0, D2(-318)); sc.render.film_transparent = True
for o in bpy.data.objects: o.is_shadow_catcher = False
sc.render.filepath = '/tmp/arma_portrait.png'; bpy.ops.render.render(write_still=True); im = Image.open(sc.render.filepath).convert('RGBA'); im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()); k = 236 / im.width; im = im.resize((236, round(im.height * k)), Image.LANCZOS); im.save(sys.argv[1], quality=88, method=6); print(im.size)
