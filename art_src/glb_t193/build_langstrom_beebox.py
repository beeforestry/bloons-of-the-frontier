import bpy, bmesh, math, os, sys
from mathutils import Vector, Euler

ROOT = "/workspace/wt_t193_beebox"
GLB_DIR = os.path.join(ROOT, "public/assets/glb")
ART_DIR = os.path.join(ROOT, "art_src/glb_t193")
RAW_DIR = os.path.join(ART_DIR, "raw_renders")
os.makedirs(GLB_DIR, exist_ok=True)
os.makedirs(RAW_DIR, exist_ok=True)

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def make_mat(name, col, rough=0.65, metal=0.0, emit=None, emit_str=0.0, noise_scale=0.0, noise_mix=0.0, col2=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*col, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit is not None and emit_str > 0:
        bsdf.inputs["Emission Color"].default_value = (*emit, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_str
    # Subtle procedural weathering/wood grain for Cycles sprite renders (GLB export uses Principled base color cleanly)
    if noise_scale > 0 and noise_mix > 0 and col2 is not None:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        ns = nt.nodes.new("ShaderNodeTexNoise")
        ns.inputs["Scale"].default_value = noise_scale
        ns.inputs["Detail"].default_value = 6.0
        ns.inputs["Roughness"].default_value = 0.6
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = 'RGBA'
        mix.inputs["Factor"].default_value = noise_mix
        mix.inputs[6].default_value = (*col, 1.0)
        mix.inputs[7].default_value = (*col2, 1.0)
        nt.links.new(tc.outputs["Object"], ns.inputs["Vector"])
        # Modulate mix factor by noise
        mul = nt.nodes.new("ShaderNodeMath")
        mul.operation = 'MULTIPLY'
        mul.inputs[1].default_value = noise_mix
        nt.links.new(ns.outputs["Fac"], mul.inputs[0])
        nt.links.new(mul.outputs["Value"], mix.inputs["Factor"])
        nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    return m

def build_materials(for_render=False):
    k = 1.0 if for_render else 0.0
    return {
        "wood_table": make_mat("wood_table", (0.42, 0.24, 0.11), rough=0.76, noise_scale=14.0*k, noise_mix=0.45*k, col2=(0.24, 0.13, 0.06)),
        "wood_plank": make_mat("wood_plank", (0.50, 0.29, 0.14), rough=0.72, noise_scale=18.0*k, noise_mix=0.42*k, col2=(0.30, 0.17, 0.08)),
        "wood_dark":  make_mat("wood_dark",  (0.25, 0.14, 0.06), rough=0.84, noise_scale=12.0*k, noise_mix=0.35*k, col2=(0.14, 0.07, 0.03)),
        "wood_trim":  make_mat("wood_trim",  (0.58, 0.38, 0.19), rough=0.68, noise_scale=16.0*k, noise_mix=0.35*k, col2=(0.38, 0.22, 0.10)),
        "hive_white": make_mat("hive_white", (0.89, 0.86, 0.78), rough=0.60, noise_scale=10.0*k, noise_mix=0.28*k, col2=(0.74, 0.69, 0.59)),
        "hive_weath": make_mat("hive_weath", (0.78, 0.73, 0.63), rough=0.70, noise_scale=12.0*k, noise_mix=0.30*k, col2=(0.62, 0.56, 0.45)),
        "hive_super": make_mat("hive_super", (0.93, 0.88, 0.72), rough=0.56, noise_scale=10.0*k, noise_mix=0.26*k, col2=(0.78, 0.70, 0.52)),
        "hive_gold":  make_mat("hive_gold",  (0.86, 0.62, 0.18), rough=0.45),
        "metal_lid":  make_mat("metal_lid",  (0.60, 0.64, 0.68), rough=0.38, metal=0.68, noise_scale=20.0*k, noise_mix=0.22*k, col2=(0.45, 0.49, 0.53)),
        "metal_rim":  make_mat("metal_rim",  (0.42, 0.45, 0.49), rough=0.44, metal=0.74),
        "entrance":   make_mat("entrance",   (0.05, 0.03, 0.02), rough=0.95),
        "honey":      make_mat("honey",      (0.95, 0.60, 0.06), rough=0.22, emit=(0.95, 0.60, 0.06), emit_str=0.14),
        "bee_yellow": make_mat("bee_yellow", (0.99, 0.78, 0.05), rough=0.34, emit=(0.99, 0.78, 0.05), emit_str=0.10),
        "bee_black":  make_mat("bee_black",  (0.05, 0.04, 0.03), rough=0.38),
        "bee_wing":   make_mat("bee_wing",   (0.88, 0.95, 1.00), rough=0.18, emit=(0.88, 0.95, 1.00), emit_str=0.20),
        "eye_white":  make_mat("eye_white",  (1.00, 1.00, 1.00), rough=0.10, emit=(1.0, 1.0, 1.0), emit_str=0.40),
        "leaf":       make_mat("leaf",       (0.18, 0.50, 0.14), rough=0.60),
        "leaf_hi":    make_mat("leaf_hi",    (0.30, 0.64, 0.18), rough=0.56),
    }

OBJS = []

def add_box(loc, size, mat, rot=(0, 0, 0), bev=0.007, seg=1):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bev > 0:
        md = o.modifiers.new("Bevel", "BEVEL")
        md.width = min(bev, min(size) * 0.28)
        md.segments = seg
        md.limit_method = 'ANGLE'
    o.data.materials.append(mat)
    OBJS.append(o)
    return o

def add_cyl(loc, rad, depth, mat, verts=12, rot=(0, 0, 0), bev=0.0, smooth=False):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=rad, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    if smooth:
        bpy.ops.object.shade_smooth()
    if bev > 0:
        md = o.modifiers.new("Bevel", "BEVEL")
        md.width = min(bev, rad * 0.3, depth * 0.3)
        md.segments = 1
    o.data.materials.append(mat)
    OBJS.append(o)
    return o

def add_sphere(loc, scale, mat, seg=10, ring=7, rot=(0, 0, 0), smooth=True):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=ring, radius=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if smooth:
        bpy.ops.object.shade_smooth()
    o.data.materials.append(mat)
    OBJS.append(o)
    return o

def add_mini_bee(loc, M, yaw=0.0, scale=1.0):
    c, s = math.cos(yaw), math.sin(yaw)
    def p(dx, dy, dz):
        return (loc[0] + (dx * c - dy * s) * scale,
                loc[1] + (dx * s + dy * c) * scale,
                loc[2] + dz * scale)
    add_sphere(p(0, 0, 0), (0.045*scale, 0.030*scale, 0.028*scale), M["bee_yellow"], 8, 6, (0, 0, yaw))
    add_cyl(p(-0.008, 0, 0), 0.031*scale, 0.012*scale, M["bee_black"], 8, (0, math.pi/2, yaw), smooth=True)
    add_cyl(p(0.012, 0, 0), 0.029*scale, 0.011*scale, M["bee_black"], 8, (0, math.pi/2, yaw), smooth=True)
    add_sphere(p(0.038, 0, 0.004), (0.020*scale, 0.021*scale, 0.020*scale), M["bee_black"], 7, 5, (0, 0, yaw))
    for side in (-1, 1):
        add_sphere(p(0.002, side * 0.028, 0.030), (0.026*scale, 0.036*scale, 0.005*scale), M["bee_wing"], 7, 5, (side * 0.45, -0.15, yaw))

def add_leaf_tuft(loc, M, count=5, scale=1.0):
    for i in range(count):
        ang = (i / count) * math.tau + 0.3
        r = 0.09 * scale
        lx = loc[0] + math.cos(ang) * r
        ly = loc[1] + math.sin(ang) * r
        lz = loc[2] + 0.045 * scale
        mat = M["leaf"] if i % 2 == 0 else M["leaf_hi"]
        add_sphere((lx, ly, lz), (0.11*scale, 0.042*scale, 0.014*scale), mat, 7, 5, (0.12, -0.35, ang))

def add_table(M, depth_x, width_y, height_z, reinforced=False, has_shelf=False):
    leg_w = 0.095 if reinforced else 0.082
    plank_t = 0.055 if reinforced else 0.046
    apron_h = 0.095 if reinforced else 0.075
    leg_h = height_z - plank_t

    lx = depth_x * 0.5 - leg_w * 0.85
    ly = width_y * 0.5 - leg_w * 0.85

    y_legs = [-ly, 0.0, ly] if reinforced else [-ly, ly]
    for sx in (-lx, lx):
        for sy in y_legs:
            add_box((sx, sy, leg_h * 0.5), (leg_w, leg_w, leg_h), M["wood_table"], bev=0.006)
            add_box((sx, sy, 0.032), (leg_w * 1.14, leg_w * 1.14, 0.064), M["wood_dark"], bev=0.005)
            if reinforced:
                add_box((sx, sy, leg_h - 0.045), (leg_w * 1.12, leg_w * 1.12, 0.055), M["metal_rim"], bev=0.003)

    apron_z = leg_h - apron_h * 0.5
    add_box((0,  ly, apron_z), (depth_x - leg_w, 0.042, apron_h), M["wood_dark"], bev=0.004)
    add_box((0, -ly, apron_z), (depth_x - leg_w, 0.042, apron_h), M["wood_dark"], bev=0.004)
    add_box(( lx, 0, apron_z), (0.042, width_y - leg_w, apron_h), M["wood_dark"], bev=0.004)
    add_box((-lx, 0, apron_z), (0.042, width_y - leg_w, apron_h), M["wood_dark"], bev=0.004)

    st_z = 0.22
    add_box((0,  ly, st_z), (depth_x - leg_w, 0.045, 0.055), M["wood_table"], bev=0.004)
    add_box((0, -ly, st_z), (depth_x - leg_w, 0.045, 0.055), M["wood_table"], bev=0.004)
    add_box(( lx, 0, st_z), (0.045, width_y - leg_w, 0.055), M["wood_table"], bev=0.004)
    add_box((-lx, 0, st_z), (0.045, width_y - leg_w, 0.055), M["wood_table"], bev=0.004)

    if has_shelf:
        n_sh = 4
        sh_gap = 0.014
        sh_w = (depth_x - 0.14 - sh_gap * (n_sh - 1)) / n_sh
        for i in range(n_sh):
            px = -(depth_x - 0.14) * 0.5 + sh_w * 0.5 + i * (sh_w + sh_gap)
            add_box((px, 0, st_z + 0.036), (sh_w, width_y - 0.16, 0.026), M["wood_plank"], bev=0.003)

    if reinforced:
        for sx in (-lx, lx):
            for sy in (-ly, ly):
                sign_y = -1 if sy > 0 else 1
                add_box((sx, sy + sign_y * 0.14, leg_h - 0.14), (0.045, 0.26, 0.045), M["wood_dark"],
                        rot=(sign_y * 0.78, 0, 0), bev=0.003)

    n_planks = 5 if depth_x < 1.05 else 6
    gap = 0.012
    pw = (depth_x - gap * (n_planks - 1)) / n_planks
    top_z = height_z - plank_t * 0.5
    for i in range(n_planks):
        px = -depth_x * 0.5 + pw * 0.5 + i * (pw + gap)
        mat = M["wood_plank"] if i % 2 == 0 else M["wood_table"]
        add_box((px, 0, top_z), (pw, width_y, plank_t), mat, bev=0.006)
    add_box(( depth_x * 0.5 + 0.012, 0, top_z), (0.024, width_y + 0.02, plank_t * 0.92), M["wood_trim"], bev=0.004)
    add_box((-depth_x * 0.5 - 0.012, 0, top_z), (0.024, width_y + 0.02, plank_t * 0.92), M["wood_trim"], bev=0.004)

def add_langstroth_hive(cx, cy, base_z, M, supers=0, yaw=0.0, honey_accent=False):
    c, s = math.cos(yaw), math.sin(yaw)
    def p(dx, dy, dz):
        return (cx + dx * c - dy * s, cy + dx * s + dy * c, base_z + dz)

    bx, by = 0.54, 0.45

    bb_h = 0.055
    add_box(p(0.02, 0, bb_h * 0.5), (bx + 0.09, by + 0.02, bb_h), M["wood_trim"], (0, 0, yaw), bev=0.005)
    add_box(p(bx * 0.5 + 0.075, 0, 0.022), (0.085, by * 0.94, 0.028), M["wood_plank"], (0, 0.14, yaw), bev=0.003)
    add_box(p(bx * 0.5 + 0.002, 0, bb_h + 0.018), (0.035, by * 0.56, 0.034), M["entrance"], (0, 0, yaw), bev=0.0)
    for sy in (-1, 1):
        add_box(p(bx * 0.5 - 0.002, sy * by * 0.38, bb_h + 0.018), (0.038, by * 0.22, 0.036), M["wood_dark"], (0, 0, yaw), bev=0.002)

    cur_z = bb_h
    brood_h = 0.34
    add_box(p(0, 0, cur_z + brood_h * 0.5), (bx, by, brood_h), M["hive_white"], (0, 0, yaw), bev=0.008)
    add_box(p(0, 0, cur_z + 0.018), (bx + 0.008, by + 0.008, 0.026), M["hive_weath"], (0, 0, yaw), bev=0.0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for k in range(3):
                jz = cur_z + 0.065 + k * 0.105
                add_box(p(sx * (bx * 0.5 + 0.002), sy * (by * 0.5 + 0.002), jz),
                        (0.026, 0.026, 0.042), M["hive_weath"], (0, 0, yaw), bev=0.0)
    grip_z = cur_z + brood_h * 0.68
    for sx in (-1, 1):
        add_box(p(sx * (bx * 0.5 + 0.006), 0, grip_z), (0.016, 0.16, 0.036), M["hive_weath"], (0, 0, yaw), bev=0.002)
        add_box(p(sx * (bx * 0.5 + 0.014), 0, grip_z + 0.018), (0.022, 0.17, 0.016), M["wood_trim"], (0, 0, yaw), bev=0.002)
    for sy in (-1, 1):
        add_box(p(0, sy * (by * 0.5 + 0.006), grip_z), (0.17, 0.016, 0.036), M["hive_weath"], (0, 0, yaw), bev=0.002)
        add_box(p(0, sy * (by * 0.5 + 0.014), grip_z + 0.018), (0.18, 0.022, 0.016), M["wood_trim"], (0, 0, yaw), bev=0.002)

    cur_z += brood_h

    for si in range(supers):
        add_box(p(0, 0, cur_z + 0.004), (bx + 0.006, by + 0.006, 0.009), M["wood_dark"], (0, 0, yaw), bev=0.0)
        sup_h = 0.22
        sup_mat = M["hive_super"] if si % 2 == 0 else M["hive_white"]
        add_box(p(0, 0, cur_z + 0.008 + sup_h * 0.5), (bx, by, sup_h), sup_mat, (0, 0, yaw), bev=0.007)
        add_box(p(0, 0, cur_z + 0.008 + sup_h * 0.22), (bx + 0.009, by + 0.009, 0.034), M["hive_gold"], (0, 0, yaw), bev=0.0)
        sgz = cur_z + 0.008 + sup_h * 0.65
        for sx in (-1, 1):
            add_box(p(sx * (bx * 0.5 + 0.012), 0, sgz), (0.020, 0.15, 0.020), M["wood_trim"], (0, 0, yaw), bev=0.002)
        for sy in (-1, 1):
            add_box(p(0, sy * (by * 0.5 + 0.012), sgz), (0.15, 0.020, 0.020), M["wood_trim"], (0, 0, yaw), bev=0.002)
        if honey_accent and si == 0:
            add_sphere(p(bx * 0.5 + 0.006, 0.09, cur_z + 0.008), (0.016, 0.028, 0.032), M["honey"], 7, 5)
            add_sphere(p(bx * 0.5 + 0.005, 0.05, cur_z - 0.012), (0.012, 0.018, 0.022), M["honey"], 7, 5)
        cur_z += sup_h + 0.008

    ic_h = 0.026
    add_box(p(0, 0, cur_z + ic_h * 0.5), (bx + 0.012, by + 0.012, ic_h), M["wood_trim"], (0, 0, yaw), bev=0.003)
    cur_z += ic_h

    lid_h = 0.072
    add_box(p(0, 0, cur_z + lid_h * 0.42), (bx + 0.075, by + 0.075, lid_h), M["metal_lid"], (0, 0, yaw), bev=0.008)
    add_box(p(0, 0, cur_z + 0.008), (bx + 0.082, by + 0.082, 0.022), M["metal_rim"], (0, 0, yaw), bev=0.003)
    add_box(p(0, 0, cur_z + lid_h * 0.85), (bx + 0.03, by + 0.03, 0.016), M["metal_lid"], (0, 0, yaw), bev=0.004)
    return cur_z + lid_h

def join_and_ground(name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in OBJS:
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        for md in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=md.name)
        o.select_set(False)
    for o in OBJS:
        o.select_set(True)
    bpy.context.view_layer.objects.active = OBJS[0]
    bpy.ops.object.join()
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    vs = [v.co for v in ob.data.vertices]
    minz = min(v.z for v in vs)
    cx = (min(v.x for v in vs) + max(v.x for v in vs)) * 0.5
    cy = (min(v.y for v in vs) + max(v.y for v in vs)) * 0.5
    for v in ob.data.vertices:
        v.co.x -= cx
        v.co.y -= cy
        v.co.z -= minz

    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02)
    bpy.ops.object.mode_set(mode='OBJECT')

    ob.data.calc_loop_triangles()
    tris = len(ob.data.loop_triangles)
    vs = [v.co for v in ob.data.vertices]
    bb = {k: (round(min(v[i] for v in vs), 3), round(max(v[i] for v in vs), 3)) for i, k in enumerate('xyz')}
    return ob, bb, tris

def export_glb(ob, name, tris, bb):
    out_glb = os.path.join(GLB_DIR, f"{name}.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format='GLB',
        export_apply=True,
        export_yup=True,
        export_image_format='NONE',
    )
    print(f"EXPORTED {name}.glb | tris={tris} | bytes={os.path.getsize(out_glb)} | bbox={bb}")

def setup_sprite_render(ob, bb, out_png, cam_az=0.68, cam_el=0.42, res=512, ortho_pad=1.18):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in scene.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Standard'
    scene.view_settings.exposure = 0.05

    world = bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.72, 0.84, 0.96, 1.0)
    bg.inputs[1].default_value = 0.48

    def add_light(name, ltype, energy, color, loc, rot):
        ld = bpy.data.lights.new(name, ltype)
        ld.energy = energy
        ld.color = color
        if ltype == 'SUN':
            ld.angle = 0.16
        elif ltype == 'AREA':
            ld.size = 2.8
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        lo.rotation_euler = rot
        bpy.context.collection.objects.link(lo)

    add_light("KeySun", "SUN", 2.5, (1.0, 0.92, 0.78), (4, -3, 6), (0.68, 0.14, 0.74))
    add_light("FillArea", "AREA", 48.0, (0.76, 0.88, 1.0), (-3.5, 2.5, 3.0), (1.05, 0.0, -2.2))
    add_light("RimArea", "AREA", 38.0, (1.0, 0.84, 0.52), (-2.8, -2.8, 3.2), (1.0, 0.0, -0.78))

    cx = (bb['x'][0] + bb['x'][1]) * 0.5
    cy = (bb['y'][0] + bb['y'][1]) * 0.5
    cz = (bb['z'][0] + bb['z'][1]) * 0.5
    dx = bb['x'][1] - bb['x'][0]
    dy = bb['y'][1] - bb['y'][0]
    dz = bb['z'][1] - bb['z'][0]
    diag = math.sqrt(dx*dx + dy*dy + dz*dz)

    dist = 6.0
    cam_pos = Vector((
        cx + dist * math.cos(cam_el) * math.cos(cam_az),
        cy + dist * math.cos(cam_el) * math.sin(cam_az),
        cz + dist * math.sin(cam_el),
    ))
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = max(diag * 0.76, max(dx, dy, dz) * ortho_pad)
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    cam_obj.location = cam_pos
    direction = Vector((cx, cy, cz)) - cam_pos
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED {out_png}")

def populate_tier(tier, M):
    if tier == 0:
        th = 0.78
        add_table(M, depth_x=0.92, width_y=1.02, height_z=th, reinforced=False, has_shelf=False)
        add_langstroth_hive(0.0, 0.0, th, M, supers=0, yaw=0.0)
        add_mini_bee((0.36, 0.14, th + 0.16), M, yaw=0.4, scale=1.05)
        add_mini_bee((0.38, -0.15, th + 0.28), M, yaw=-0.3, scale=0.95)
        add_leaf_tuft((-0.34, -0.40, 0.0), M, count=5, scale=0.95)
    elif tier == 1:
        th = 0.80
        add_table(M, depth_x=0.98, width_y=1.54, height_z=th, reinforced=False, has_shelf=True)
        add_langstroth_hive(0.0, -0.34, th, M, supers=0, yaw=0.03)
        add_langstroth_hive(0.0,  0.34, th, M, supers=0, yaw=-0.04)
        add_mini_bee((0.37, -0.22, th + 0.18), M, yaw=0.25, scale=1.05)
        add_mini_bee((0.40,  0.04, th + 0.34), M, yaw=-0.20, scale=1.0)
        add_mini_bee((0.36,  0.42, th + 0.20), M, yaw=0.35, scale=0.95)
        add_leaf_tuft((-0.38, -0.66, 0.0), M, count=6, scale=1.05)
        add_leaf_tuft(( 0.36,  0.66, 0.0), M, count=5, scale=0.85)
    elif tier == 2:
        th = 0.82
        add_table(M, depth_x=1.08, width_y=2.04, height_z=th, reinforced=True, has_shelf=True)
        add_langstroth_hive(0.0, -0.64, th, M, supers=1, yaw=0.04, honey_accent=True)
        add_langstroth_hive(0.02, 0.00, th, M, supers=2, yaw=0.00, honey_accent=True)
        add_langstroth_hive(0.0,  0.64, th, M, supers=1, yaw=-0.04, honey_accent=True)
        for jy in (-0.35, -0.18):
            add_cyl((0.18, jy, 0.34), 0.055, 0.12, M["honey"], 10, bev=0.005, smooth=True)
            add_cyl((0.18, jy, 0.41), 0.048, 0.024, M["metal_lid"], 10, smooth=True)
        add_mini_bee((0.40, -0.55, th + 0.22), M, yaw=0.30, scale=1.05)
        add_mini_bee((0.42, -0.18, th + 0.62), M, yaw=-0.25, scale=1.10)
        add_mini_bee((0.44,  0.14, th + 0.84), M, yaw=0.20, scale=1.05)
        add_mini_bee((0.39,  0.52, th + 0.38), M, yaw=-0.35, scale=1.00)
        add_mini_bee((0.36,  0.74, th + 0.18), M, yaw=0.15, scale=0.95)
        add_leaf_tuft((-0.44, -0.90, 0.0), M, count=6, scale=1.15)
        add_leaf_tuft(( 0.42,  0.90, 0.0), M, count=6, scale=1.05)

def build_tier(tier):
    global OBJS
    # 1. Clean GLB export (pure PBR base colors, lightweight)
    clear_scene()
    OBJS = []
    M = build_materials(for_render=False)
    populate_tier(tier, M)
    ob, bb, tris = join_and_ground(f"tower_langstrom_beebox_{tier}")
    export_glb(ob, f"tower_langstrom_beebox_{tier}", tris, bb)

    # 2. Painterly sprite render with procedural wood grain & tropical weathering
    clear_scene()
    OBJS = []
    MR = build_materials(for_render=True)
    populate_tier(tier, MR)
    ob, bb, _ = join_and_ground(f"tower_langstrom_beebox_{tier}_r")
    az = [0.66, 0.62, 0.58][tier]
    el = [0.40, 0.42, 0.40][tier]
    pad = [1.22, 1.18, 1.15][tier]
    setup_sprite_render(ob, bb, os.path.join(RAW_DIR, f"langstrom_beebox_{tier}.png"), cam_az=az, cam_el=el, ortho_pad=pad)

def build_bee_drone_sprite():
    global OBJS
    clear_scene()
    OBJS = []
    M = build_materials(for_render=False)
    add_sphere((0.0, 0.0, 0.0), (0.48, 0.34, 0.33), M["bee_yellow"], 28, 20, smooth=True)
    add_cyl((-0.18, 0.0, 0.0), 0.328, 0.11, M["bee_black"], 28, (0, math.pi/2, 0), bev=0.015, smooth=True)
    add_cyl(( 0.02, 0.0, 0.0), 0.348, 0.11, M["bee_black"], 28, (0, math.pi/2, 0), bev=0.015, smooth=True)
    add_cyl(( 0.22, 0.0, 0.0), 0.316, 0.09, M["bee_black"], 28, (0, math.pi/2, 0), bev=0.015, smooth=True)
    bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.085, radius2=0.0, depth=0.22,
                                    location=(-0.54, 0.0, -0.02), rotation=(0, -math.pi/2, 0))
    st = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    st.data.materials.append(M["bee_black"])
    OBJS.append(st)
    add_sphere((0.46, 0.0, 0.04), (0.24, 0.24, 0.23), M["bee_yellow"], 24, 18, smooth=True)
    for sy in (-1, 1):
        add_sphere((0.62, sy * 0.12, 0.09), (0.075, 0.075, 0.085), M["bee_black"], 16, 12, smooth=True)
        add_sphere((0.67, sy * 0.14, 0.13), (0.028, 0.028, 0.032), M["eye_white"], 10, 8, smooth=True)
        add_cyl((0.55, sy * 0.09, 0.27), 0.022, 0.18, M["bee_black"], 10, (sy * -0.25, 0.35, 0), smooth=True)
        add_sphere((0.61, sy * 0.13, 0.36), (0.038, 0.038, 0.038), M["bee_black"], 10, 8, smooth=True)
    for sy in (-1, 1):
        add_sphere((0.06, sy * 0.26, 0.36), (0.22, 0.34, 0.045), M["bee_wing"], 20, 12, (sy * 0.42, -0.18, sy * -0.15), smooth=True)
        add_sphere((-0.10, sy * 0.20, 0.28), (0.14, 0.22, 0.035), M["bee_wing"], 16, 10, (sy * 0.32, -0.28, sy * -0.25), smooth=True)

    ob, bb, _ = join_and_ground("bee_drone_r")
    setup_sprite_render(ob, bb, os.path.join(RAW_DIR, "bee_drone.png"), cam_az=0.95, cam_el=0.45, res=256, ortho_pad=1.22)

for t in (0, 1, 2):
    build_tier(t)
build_bee_drone_sprite()
print("ALL BEEBOX GLBS + RAW SPRITES DONE")
