"""python chupa_portrait.py out.webp [pose heading elevation] : the Chupacabra for cards and lists, on nothing (t289)."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from chupa import *
from PIL import Image
import real
p, hd, el = [float(v) for v in (sys.argv[2:5] or (15, -40, 10))]
build('chupa', int(p)); mirror_all(); sc, rig = setup(900, int(os.environ.get('SPP', 48)), 5.4, 1.3); real.daylight(sc, rig); co = sc.camera; e = D2(el); d = V((0, -math.cos(e), math.sin(e))); R = Matrix.Rotation(D2(hd), 3, 'Z'); rig.rotation_euler = (0, 0, D2(hd)); co.location = d * 40 + R.inverted() @ V((-0.3, 0, 1.35)); co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); sc.render.film_transparent = True
for o in bpy.data.objects: o.is_shadow_catcher = False
sc.render.filepath = f'/tmp/chupa_portrait_{os.getpid()}.png'; bpy.ops.render.render(write_still=True); im = Image.open(sc.render.filepath).convert('RGBA'); im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()); k = 236 / im.width; im = im.resize((236, round(im.height * k)), Image.LANCZOS); im.save(sys.argv[1], quality=88, method=6); print(im.size)
