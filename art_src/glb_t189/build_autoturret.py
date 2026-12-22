"""t189: Frontier Autoturret (unsc_autoturret) hard-surface 3D model, built in Blender after our own sprites
public/assets/v3/turret_base_{0,1,2}.webp (octagonal armoured pedestal with the round socket) and
public/assets/v3/unsc_autoturret_head_{0,1,2}.webp (faceted olive ball turret; tier 2 = twin autocannon + amber optics).
Blender 4.3:  blender -b -P art_src/glb_t189/build_autoturret.py
Original project art. Blender Z-up, barrels point along +X (glTF: Y-up, +X forward, base on y = 0)."""
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

R = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(R, '..', '..'))
OUT = os.environ.get('OUT', os.path.join(REPO, 'public', 'assets', 'glb', 'tower_unsc_autoturret.glb'))

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(u / 12.92 if u <= 0.04045 else ((u + 0.055) / 1.055) ** 2.4 for u in c)

MATS = {}
def mat(name, hexcol, metal=0.0, rough=0.6, emit=None, emit_str=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    bs = m.node_tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value = (*srgb(hexcol), 1)
    bs.inputs['Metallic'].default_value = metal; bs.inputs['Roughness'].default_value = rough
    if emit:
        bs.inputs['Emission Color'].default_value = (*srgb(emit), 1); bs.inputs['Emission Strength'].default_value = emit_str
    MATS[name] = m; return m

def materials():
    return dict(
        olive=mat('Olive', '#6b7248', 0.25, 0.62),
        olive2=mat('OliveLight', '#7c8355', 0.25, 0.58),
        olived=mat('OliveDark', '#4d5336', 0.28, 0.65),
        grey=mat('ArmourGrey', '#5d6259', 0.35, 0.55),
        greyd=mat('DarkGrey', '#3a3e38', 0.40, 0.55),
        gun=mat('Gunmetal', '#555a55', 0.50, 0.45),
        dark=mat('Recess', '#22241f', 0.30, 0.70),
        steel=mat('BoltSteel', '#8b8f84', 0.50, 0.40),
        yellow=mat('HazardYellow', '#d9a62a', 0.15, 0.55),
        black=mat('HazardBlack', '#1d1e1a', 0.15, 0.60),
        amber=mat('AmberLens', '#ffb030', 0.10, 0.20, emit='#ff9a1a', emit_str=2.2),
        blue=mat('AccessPanel', '#3c5878', 0.25, 0.55),
        brass=mat('BrassRounds', '#c9a24a', 0.55, 0.40),
    )

OBJS = []
def put(ob, m, smooth):
    ob.data.materials.clear(); ob.data.materials.append(m)
    for p in ob.data.polygons: p.use_smooth = smooth
    OBJS.append(ob); return ob

def bevel(ob, w, seg=1):
    if w <= 0: return ob
    if max(ob.dimensions) < 0.12: return ob  # tiny bolts / ports / stripes: skip bevels to keep the file light
    md = ob.modifiers.new('bev', 'BEVEL'); md.width = w; md.segments = seg; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(30)
    return ob

def box(loc, size, m, rot=(0, 0, 0), bev=0.012):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.object; ob.scale = size
    bpy.ops.object.transform_apply(scale=True)
    put(ob, m, False); bevel(ob, bev); return ob

def cyl(loc, r, depth, m, verts=24, rot=(0, 0, 0), r2=None, bev=0.008, smooth=True):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=depth, location=loc, rotation=rot)
    ob = bpy.context.object; put(ob, m, smooth)
    if not smooth:
        for p in ob.data.polygons: p.use_smooth = abs(p.normal.z) < 0.9
    bevel(ob, bev); return ob

def octagon(loc, r, h, m, rot_z=math.pi / 8, r_top=None, bev=0.02):
    """8-sided armoured block (flat faces aligned to the axes like the sprite base)."""
    return cyl(loc, r, h, m, verts=8, rot=(0, 0, rot_z), r2=r_top, bev=bev, smooth=False)

def sphere(loc, scale, m, seg=24, rings=14):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=1, location=loc)
    ob = bpy.context.object; ob.scale = scale; bpy.ops.object.transform_apply(scale=True)
    return put(ob, m, True)

def torus(loc, R_, r, m, rot=(0, 0, 0), seg=32, mseg=8):
    bpy.ops.mesh.primitive_torus_add(major_segments=seg, minor_segments=mseg, major_radius=R_, minor_radius=r, location=loc, rotation=rot)
    return put(bpy.context.object, m, True)

AX = (0, math.pi / 2, 0)  # cylinder axis Z -> X

def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    M = materials()
    # ------------------------------------------------------------------ armoured octagonal pedestal (sprite turret_base)
    octagon((0, 0, 0.05), 1.24, 0.10, M['olived'], bev=0.02)                    # ground skirt, sits on z = 0
    octagon((0, 0, 0.30), 1.14, 0.42, M['olive'], r_top=1.08, bev=0.03)        # main armoured drum
    octagon((0, 0, 0.555), 1.12, 0.10, M['olive2'], r_top=1.05, bev=0.02)      # top lip
    for i in range(8):
        a = i * math.pi / 4
        nx, ny = math.cos(a), math.sin(a)
        side = i % 2 == 0  # faces pointing along axes
        # chamfered armour plate on each face
        if side:
            box((nx * 1.115, ny * 1.115, 0.30), (0.07, 0.62, 0.30) if nx else (0.62, 0.07, 0.30), M['grey' if i % 4 == 0 else 'olive2'], rot=(0, 0, 0), bev=0.015)
        else:
            box((nx * 1.10, ny * 1.10, 0.30), (0.07, 0.56, 0.30), M['olive2' if i % 4 == 1 else 'grey'], rot=(0, 0, a), bev=0.015)
        # vent grilles on the diagonal faces
        if not side:
            box((nx * 1.15, ny * 1.15, 0.30), (0.03, 0.30, 0.20), M['dark'], rot=(0, 0, a), bev=0.004)
            for k in range(4):
                box((nx * 1.168, ny * 1.168, 0.225 + k * 0.05), (0.02, 0.28, 0.018), M['greyd'], rot=(0, 0, a), bev=0.003)
        # corner gussets with hazard stripes (tier-2 base look)
        ca = a + math.pi / 8
        cx, cy = math.cos(ca) * 1.13, math.sin(ca) * 1.13
        box((cx, cy, 0.30), (0.16, 0.22, 0.40), M['olive'], rot=(0, 0, ca), bev=0.015)
        for k, zz in enumerate((0.16, 0.30, 0.44)):
            box((math.cos(ca) * 1.215, math.sin(ca) * 1.215, zz), (0.02, 0.20, 0.07), M['yellow' if k % 2 == 0 else 'black'], rot=(0, 0, ca), bev=0.003)
        # bolts on the top lip
        cyl((math.cos(ca) * 1.0, math.sin(ca) * 1.0, 0.612), 0.028, 0.02, M['steel'], 8, bev=0.004)
        # anchor feet flush on the ground
        box((math.cos(ca) * 1.22, math.sin(ca) * 1.22, 0.035), (0.20, 0.26, 0.07), M['greyd'], rot=(0, 0, ca), bev=0.012)
        cyl((math.cos(ca) * 1.27, math.sin(ca) * 1.27, 0.078), 0.03, 0.02, M['steel'], 8, bev=0.003)
    # front access hatch (blue-grey panel on the sprite) on the -X face, plus side handles
    box((-1.15, 0, 0.28), (0.06, 0.40, 0.22), M['blue'], bev=0.012)
    for s in (1, -1):
        box((-1.18, s * 0.26, 0.28), (0.05, 0.05, 0.16), M['greyd'], bev=0.006)
    # top deck plates around the socket
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        box((math.cos(a) * 0.86, math.sin(a) * 0.86, 0.615), (0.40, 0.26, 0.03), M['grey'], rot=(0, 0, a), bev=0.008)
        for s in (1, -1):
            bx = math.cos(a) * 0.86 - math.sin(a) * s * 0.15; by = math.sin(a) * 0.86 + math.cos(a) * s * 0.15
            cyl((bx, by, 0.635), 0.022, 0.015, M['steel'], 8, bev=0.003)
    # round socket ring the ball turret sits in
    cyl((0, 0, 0.60), 0.66, 0.10, M['greyd'], 28, bev=0.012)
    torus((0, 0, 0.66), 0.60, 0.055, M['steel'], seg=28, mseg=6)
    cyl((0, 0, 0.62), 0.55, 0.12, M['dark'], 28, bev=0.0)
    for i in range(12):
        a = i * math.pi / 6
        box((math.cos(a) * 0.665, math.sin(a) * 0.665, 0.665), (0.05, 0.07, 0.035), M['yellow'], rot=(0, 0, a), bev=0.004)

    # ------------------------------------------------------------------ faceted ball turret (sprite unsc_autoturret_head_2)
    HZ = 1.02
    sphere((0, 0, HZ), (0.60, 0.58, 0.52), M['olive'], 20, 12)
    cyl((0, 0, 0.70), 0.50, 0.16, M['olived'], 24, bev=0.01)                    # neck into the socket
    torus((0, 0, 0.76), 0.52, 0.035, M['greyd'], seg=24, mseg=6)
    # armour panels: top hatch, cheek plates, rear plate
    box((0.02, 0, HZ + 0.50), (0.52, 0.46, 0.07), M['olive2'], bev=0.02)
    box((-0.02, 0, HZ + 0.545), (0.30, 0.26, 0.04), M['olive'], bev=0.012)
    for s in (1, -1):
        box((-0.10, s * 0.555, HZ + 0.06), (0.46, 0.07, 0.34), M['olive2'], rot=(s * 0.12, 0, 0), bev=0.018)
        box((-0.16, s * 0.585, HZ - 0.16), (0.30, 0.05, 0.16), M['grey'], rot=(s * 0.25, 0, 0), bev=0.012)
        box((0.22, s * 0.50, HZ + 0.22), (0.22, 0.07, 0.16), M['grey'], rot=(s * -0.45, 0, 0), bev=0.012)
        # side ammo boxes with feed chutes toward the guns
        box((-0.30, s * 0.60, HZ - 0.12), (0.34, 0.20, 0.26), M['olived'], bev=0.015)
        box((-0.30, s * 0.705, HZ - 0.12), (0.28, 0.02, 0.20), M['olive'], bev=0.006)
        box((-0.06, s * 0.56, HZ - 0.10), (0.20, 0.14, 0.10), M['gun'], rot=(0, 0.25, 0), bev=0.008)
        for k in range(4):  # brass belt links
            box((-0.02 + k * 0.045, s * 0.50, HZ - 0.05 + k * 0.012), (0.03, 0.10, 0.035), M['brass'], bev=0.004)
    box((-0.575, 0, HZ + 0.02), (0.07, 0.42, 0.36), M['olive2'], bev=0.018)
    box((-0.61, 0, HZ + 0.02), (0.03, 0.22, 0.18), M['grey'], bev=0.008)
    for s in (1, -1):  # rear grab handles
        box((-0.60, s * 0.16, HZ - 0.22), (0.05, 0.03, 0.12), M['greyd'], bev=0.005)
    # panel bolts
    for s in (1, -1):
        for (bx, bz) in ((-0.28, 0.18), (0.08, 0.18), (-0.28, -0.06), (0.08, -0.06)):
            cyl((bx, s * 0.595, HZ + bz), 0.018, 0.014, M['steel'], 8, rot=(math.pi / 2, 0, 0), bev=0.002)

    # front mantlet / twin collar plate
    box((0.50, 0, HZ - 0.02), (0.16, 0.74, 0.46), M['olived'], bev=0.025)
    box((0.575, 0, HZ - 0.02), (0.04, 0.66, 0.38), M['grey'], bev=0.012)

    # twin autocannon barrels along +X
    for s in (1, -1):
        z = HZ - 0.02; y = s * 0.21
        cyl((0.64, y, z), 0.125, 0.16, M['gun'], 14, AX, bev=0.01)              # recoil collar
        cyl((0.80, y, z), 0.10, 0.20, M['greyd'], 14, AX, bev=0.008)
        cyl((1.08, y, z), 0.078, 0.40, M['olive'], 14, AX, bev=0.006)           # jacket
        for k in range(3):                                                     # cooling rings
            cyl((0.93 + k * 0.14, y, z), 0.088, 0.03, M['greyd'], 14, AX, bev=0.004)
        cyl((1.38, y, z), 0.058, 0.22, M['gun'], 12, AX, bev=0.005)             # barrel
        cyl((1.60, y, z), 0.052, 0.26, M['gun'], 12, AX, bev=0.004)
        cyl((1.80, y, z), 0.078, 0.20, M['greyd'], 12, AX, bev=0.008)           # muzzle brake
        for k in range(3):                                                     # brake ports
            for t in (1, -1):
                box((1.745 + k * 0.05, y + t * 0.07, z), (0.026, 0.03, 0.05), M['dark'], bev=0.003)
        cyl((1.905, y, z), 0.036, 0.012, M['dark'], 12, AX, bev=0.0)            # bore

    # top optical targeting pod with amber lens (tier-2 head)
    box((0.10, 0, HZ + 0.57), (0.30, 0.26, 0.10), M['greyd'], bev=0.015)
    cyl((0.14, 0, HZ + 0.66), 0.13, 0.10, M['olive2'], 14, bev=0.01)
    cyl((0.275, 0, HZ + 0.66), 0.085, 0.05, M['gun'], 14, AX, bev=0.006)
    cyl((0.302, 0, HZ + 0.66), 0.065, 0.012, M['amber'], 14, AX, bev=0.0)
    box((-0.18, 0.0, HZ + 0.56), (0.16, 0.18, 0.08), M['olive'], bev=0.012)

    # ------------------------------------------------------------------ join, apply, ground
    bpy.ops.object.select_all(action='DESELECT')
    for o in OBJS:
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        for md in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=md.name)
        o.select_set(False)
    for o in OBJS: o.select_set(True)
    bpy.context.view_layer.objects.active = OBJS[0]
    bpy.ops.object.join(); ob = bpy.context.object; ob.name = 'tower_unsc_autoturret'; ob.data.name = ob.name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # centre on X/Y footprint of the base, base exactly on z = 0
    vs = [v.co for v in ob.data.vertices]
    minz = min(v.z for v in vs)
    for v in ob.data.vertices: v.co.z -= minz
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02)
    bpy.ops.object.mode_set(mode='OBJECT')
    ob.data.calc_loop_triangles()
    tris = len(ob.data.loop_triangles)
    vs = [v.co for v in ob.data.vertices]
    bb = {k: (round(min(v[i] for v in vs), 3), round(max(v[i] for v in vs), 3)) for i, k in enumerate('xyz')}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True, export_image_format='NONE')
    print('EXPORTED', OUT, 'tris', tris, 'bytes', os.path.getsize(OUT), 'blender bbox', bb)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(R, 'tower_unsc_autoturret.blend'))

build()
