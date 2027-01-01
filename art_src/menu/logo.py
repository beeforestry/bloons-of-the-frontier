"""python logo.py out.png px spp : the game's name as a thing in its own world. BALLOONS in cream enamel with two real balloons for its Os, FRONTIER in gun steel with brass edges,
and one dark backing round all of it (made from the picture's own outline) so it reads over any sky. Letters: Lilita One (OFL), the font the game already uses."""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'topdown'))
import bpy, bmesh
from mathutils import Vector, Matrix
import topcam, parts, real as RL
from parts import lin
out, px, spp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
parts.fresh() if hasattr(parts, 'fresh') else bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; F = bpy.data.fonts.load(os.path.abspath(os.path.join(HERE, '../../public/assets/fonts/LilitaOne-Regular.ttf')))
def mat(name, col, rough, metal=0.0, coat=0.0, sss=0.0, bump=0.0, var=0.0, dark=None, grad=None):
    """grad = (height at the foot, height at the top, colour at the foot): the letters grow darker and warmer downwards."""
    t = RL.NT(name); b = lin(col); c = b
    if grad: c = t.mix(t.ramp(t.sep.outputs[1], grad[0], grad[1]), lin(grad[2]), b); b = c
    if var: c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(2.2, 6, 0.62), 0.35, 0.68), var), c, lin(dark or '#2a1a10'))
    if dark: c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(5, 7, 0.72), 0.60, 0.70), 0.45), c, lin(dark))
    m = t.done(c, t.math('ADD', rough, t.math('MULTIPLY', t.ramp(t.noise(7, 6, 0.7), 0.3, 0.75), 0.18)) if var else rough, metal, [(t.noise(9, 5, 0.6), bump, 0.02)] if bump else (), coat=coat, sss=sss); return m
CREAM = mat('cream', '#ffeda6', 0.28, 0.30, coat=1.0, bump=0.04, grad=(0.05, 1.15, '#f58a0c'))
CRSIDE = mat('crside', '#7a3c12', 0.45, 0.6, var=0.3)
SAND = mat('sand', '#ffdf9a', 0.3, 0.2, coat=1.0)
STEEL = mat('steel', '#f4f9fb', 0.24, 0.8, coat=0.4, bump=0.05, dark='#5a4436', grad=(-1.15, -0.25, '#557585'))
STSIDE = mat('stside', '#20282e', 0.45, 0.8, var=0.3)
BRASS = mat('brass', '#d9952c', 0.24, 1.0, var=0.2)
def text(s, size, x, y, z, ext, bev, face, side, offset=0.0, rot=0.0, res=5):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.font = F; cu.size = size; cu.extrude = ext; cu.bevel_depth = bev; cu.bevel_resolution = res; cu.offset = offset; cu.resolution_u = 16; o = bpy.data.objects.new('t', cu); sc.collection.objects.link(o)
    bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); o = bpy.data.objects.new('m', me); sc.collection.objects.link(o)
    me.materials.clear(); me.materials.append(face); me.materials.append(side); zt = max(v.co.z for v in me.vertices)
    for p in me.polygons: p.material_index = 0 if p.center.z > zt - bev * 1.05 else 1; p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(40)); o.location = (x, y, z); o.rotation_euler = (0, 0, rot); return o
def width(s, size):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.font = F; cu.size = size; o = bpy.data.objects.new('t', cu); sc.collection.objects.link(o); bpy.context.view_layer.update(); b = o.bound_box; w = (b[0][0], b[6][0]); bpy.data.objects.remove(o); return w
OUT = []
def line(chars, size, y, gap, arc, ext, bev, face, side, rim=0.07, dx=0.0):
    """Letters one by one on a gentle arc; 'o' = room for a balloon. Returns the places of the balloons and the width."""
    R = [(c, width(c, size) if c != 'o' else (0, size * 0.62)) for c in chars]; W = sum(w[1] - w[0] for _, w in R) + gap * (len(R) - 1); x = -W / 2 + dx; B = []
    for c, w in R:
        cw = w[1] - w[0]; u = (x - dx + cw / 2) / (W / 2); dy = arc * (1 - u * u); rot = -arc * u * 0.35
        if c == 'o': B.append((x + cw / 2, y + dy, rot))
        else:
            px_, py_ = x - w[0], y + dy - rot * 0; text(c, size, px_, py_, 0, ext, bev, face, side, 0.0, rot); OUT.append((c, size, px_, py_, rot, rim))
        x += cw + gap
    return B, W
B, W = line(['B', 'A', 'L', 'L', 'o', 'o', 'N', 'S'], 1.62, 0.16, 0.05, 0.16, 0.13, 0.045, CREAM, CRSIDE)
w2 = width('FRONTIER', 1.0); _, W2 = line(list('FRONTIER'), 1.44, -1.13, 0.045, 0.12, 0.13, 0.042, STEEL, STSIDE, dx=0.34)
for s_, x, y in (('OF', -3.13, -0.47), ('THE', -3.27, -0.90)): text(s_, 0.46, x + 0.0, y, 0.05, 0.05, 0.016, SAND, CRSIDE, 0, 0.10)
for c, size, x, y, rot, rim in OUT:
    text(c, size, x, y, -0.16, 0.06, 0.03, BRASS, BRASS, 0.045, rot, 3)
# the two balloons: the game's own red and blue
def balloon(c, r, col, lean):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=40, radius=1.0)
    for v in bm.verts: z = v.co.y; k = 1 - 0.20 * max(0.0, -z) ** 1.6; v.co.x *= k; v.co.z *= k; v.co.y = z * (1.16 if z > 0 else 1.30)
    me = bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('b', me); sc.collection.objects.link(o); [setattr(p, 'use_smooth', True) for p in me.polygons]
    t = RL.NT('latex' + col); m = t.done(lin(col), 0.10, 0, (), coat=1.0, sss=0.25, sssc=(1.0, 0.3, 0.2)); me.materials.append(m); o.scale = (r, r, r * 0.8); o.location = c; o.rotation_euler = (0, 0, lean); M = Matrix.Rotation(lean, 3, 'Z'); q = Vector(c) + M @ Vector((0, -1.30 * r, 0))
    bm = bmesh.new(); bmesh.ops.create_cone(bm, segments=32, radius1=0.16 * r, radius2=0.06 * r, depth=0.22 * r, cap_ends=True); k = bpy.data.meshes.new('k'); bm.to_mesh(k); bm.free(); k.materials.append(m); ko = bpy.data.objects.new('k', k); sc.collection.objects.link(ko); ko.location = q; ko.rotation_euler = (-math.pi / 2, 0, lean); [setattr(p, 'use_smooth', True) for p in k.polygons]
    return q
import numpy as np
for (x, y, rot), col, lean in zip(B, ('#e0140c', '#0f5fd8'), (0.10, -0.10)): balloon((x, y + 0.66, 0.10), 0.535, col, lean)
# the studio: a sunset to mirror
topcam.setup(px, spp, 6, 0); rig = bpy.data.objects['rig']; RL.daylight(sc, rig)
for o in [o for o in bpy.data.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
def area(loc, size, e, col, size_y=None):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = e; l.color = col; l.size = size; l.shape = 'RECTANGLE'; l.size_y = size_y or size; o = bpy.data.objects.new('a', l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
area((-5, 5, 6), 3, 620, (1.0, 0.80, 0.56)); area((6, 2, 4), 2.5, 260, (1.0, 0.52, 0.22)); area((0, -6, 5), 5, 170, (0.42, 0.66, 0.95)); area((0, 7, 3), 8, 260, (1, 0.9, 0.78), 0.8)
w = sc.world.node_tree.nodes['Background']; w.inputs[1].default_value = 0.55
c = sc.camera; c.parent = None; c.data.type = 'PERSP'; c.data.lens = 85; c.location = (0, -1.6, 20.5); c.rotation_euler = (Vector((0, 0.10, 0)) - c.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.resolution_x = px; sc.render.resolution_y = int(px * 0.46); sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = -0.15; sc.cycles.max_bounces = 6; sc.cycles.denoising_quality = 'HIGH'
sc.render.filepath = out; bpy.ops.render.render(write_still=True)
# the backing: the outline of everything, grown evenly, with a thicker foot
from PIL import Image; from scipy import ndimage as ND
im = Image.open(out).convert('RGBA'); A = np.asarray(im).astype(float) / 255; a = A[..., 3] > 0.4; r = px / 1100 * 11; d = ND.distance_transform_edt(~a); g = lambda q: np.clip(q - d + 0.5, 0, 1)
O = g(r); foot = np.maximum.reduce([np.roll(O, int(k), 0) for k in np.linspace(0, px / 1100 * 9, 8)]); rim = np.clip(O - g(r * 0.72), 0, 1); H, Wd = a.shape
base = np.zeros((H, Wd, 4)); base[..., :3] = np.array([9, 15, 19]) / 255; base[..., 3] = foot; t_ = np.linspace(1, 0.25, H)[:, None, None]; base[..., :3] = base[..., :3] * (1 - rim[..., None]) + rim[..., None] * np.array([66, 84, 92]) / 255 * t_
al = A[..., 3:]; R = np.zeros_like(A); R[..., :3] = A[..., :3] * al + base[..., :3] * (1 - al); R[..., 3:] = al + base[..., 3:] * (1 - al); im = Image.fromarray((R * 255).round().astype(np.uint8)); im = im.crop(im.getbbox()); im.save(out); print('SIZE', im.size, W, W2)
