"""python rockets.py out_dir samples -> fx_missile.webp and fx_nuke.webp: the destroyer's two rockets, nose to the right, in seven pitches from falling (tail towards you) to climbing (nose towards you)."""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
import ship, render as tr
from parts import *
from mathutils import Matrix, Vector
out, spp = sys.argv[1], int(sys.argv[2]); os.makedirs(out, exist_ok=True)
PITCH = (-70, -45, -20, 0, 20, 45, 70)   # degrees out of the picture: + = the nose comes towards you (climbing, seen from above), - = you see its tail (falling)
def shoot(name, w, h, px):
    from PIL import Image
    tr.mirror_all(); tr.W, tr.HH = w, h; co = tr.scene(px, spp); sc = bpy.context.scene; d0 = Vector((0, -0.80, 0.60)); X = Vector((1, 0, 0)); fr = []
    for p in PITCH:
        a = math.radians(p); d = d0 * math.cos(a) + X * math.sin(a); xc = (X - d * X.dot(d)).normalized(); yc = d.cross(xc); co.matrix_world = Matrix((xc, yc, d)).transposed().to_4x4() ; co.location = d * 30
        sc.render.filepath = f'{out}/{name}_{p}.png'; bpy.ops.render.render(write_still=True); im = Image.open(sc.render.filepath); fr.append(im.resize((im.width // 2, im.height // 2), Image.LANCZOS))
    o = Image.new('RGBA', (fr[0].width * len(fr), fr[0].height)); [o.paste(f, (i * f.width, 0)) for i, f in enumerate(fr)]; o.save(f'{out}/{name}.webp', quality=88, method=6); print(name, o.size, flush=True)
def mats():
    return (paint('round', '#dfe3e2', '#a4acae', '#ffffff', rough=0.45, blotch=0.25, grime=0.4, wear=0.4, panel=0.9, line=0.012, scale=2), paint('nose', '#d23a24', '#7c1c10', '#ffb49a', rough=0.45, blotch=0.3, grime=0.3, wear=0.5), paint('gunmetal', '#4a4e55', '#25282d', '#c6c8c4', rough=0.4, metal=0.35, grime=0.4, wear=0.9), paint('hazard', '#f0b41c', '#a06c0c', '#fff0b0', rough=0.6, blotch=0.3, grime=0.5, wear=0.7), paint('dark', '#25272b', '#141518', '#8d8f90', rough=0.6, grime=0.4, wear=0.6))
def fin(x0, x1, x2, x3, r0, r1, a, m, th=0.05):
    ca, sa = math.cos(a), math.sin(a); f = lambda x, r, s: (x, r * ca - s * sa * th / 2, r * sa + s * ca * th / 2); pts = [(x0, r0), (x1, r0), (x2, r1), (x3, r1)]; bm = bmesh.new(); A = [bm.verts.new(f(x, r, 1)) for x, r in pts]; B = [bm.verts.new(f(x, r, -1)) for x, r in pts]; bm.faces.new(A); bm.faces.new(B[::-1])
    for i in range(4): bm.faces.new((A[i], B[i], B[(i + 1) % 4], A[(i + 1) % 4]))
    ship._add(bm, 'fin', m, 0.008)
# the missile: long grey body, dark seeker nose with a red collar, small wings amidships, tail fins, booster and nozzle
reset(); BO, RE, GM, YE, KK = mats(); B = lambda p, m, n=28: lathe((0, 0, 0), p, m, n=n)
B([(-2.0, 0), (-2.0, 0.27), (1.35, 0.27)], BO); B([(1.35, 0.27), (1.70, 0.245), (2.05, 0.17), (2.28, 0.08), (2.36, 0)], GM); B([(1.16, 0.285), (1.36, 0.285)], RE); B([(-0.62, 0.283), (-0.50, 0.283)], RE); B([(-1.36, 0.285), (-1.28, 0.285)], GM); B([(-2.02, 0.285), (-1.80, 0.285)], KK); B([(-2.24, 0.20), (-2.0, 0.13), (-2.0, 0)], GM)
for q in range(4): a = q * math.pi / 2 + math.pi / 4; fin(-1.95, -1.25, -1.72, -2.10, 0.24, 0.72, a, GM); fin(-0.35, 0.55, 0.02, -0.40, 0.24, 0.58, a, RE if q % 2 else GM)
shoot('fx_missile', 4.9, 1.75, 320)
# the nuke: fat, white, hazard bands and the trefoil
reset(); BO, RE, GM, YE, KK = mats(); r = 0.62
B([(-2.0, 0), (-2.0, r * 0.9), (-1.85, r), (0.9, r)], BO); B([(0.9, r), (1.45, r * 0.95), (1.95, r * 0.72), (2.32, r * 0.40), (2.52, r * 0.12), (2.56, 0)], RE)
for x in (-1.45, 0.66): B([(x, r * 1.03), (x + 0.24, r * 1.03)], YE); B([(x - 0.06, r * 1.035), (x, r * 1.035)], KK); B([(x + 0.24, r * 1.035), (x + 0.30, r * 1.035)], KK)
B([(-2.42, r * 0.62), (-2.0, r * 0.45), (-2.0, 0)], GM)
for q in range(4): fin(-1.95, -0.95, -1.62, -2.25, r * 0.92, r * 1.95, q * math.pi / 2 + math.pi / 4, RE, 0.08)
al = math.atan2(0.60, -0.80); cen = lambda u, v, o: (-0.40 + u, (r + o) * math.cos(al + v / r), (r + o) * math.sin(al + v / r))
def patch(poly, o, m, th):
    bm = bmesh.new(); bm.faces.new([bm.verts.new(cen(u, v, o)) for u, v in poly]); x = ship._add(bm, 'mark', m); md = x.modifiers.new('s', 'SOLIDIFY'); md.thickness = th
for s in range(24):
    a0, a1 = s / 24 * math.tau, (s + 1) / 24 * math.tau
    for r0, r1 in zip((0.02, 0.12, 0.22, 0.31, 0.39), (0.12, 0.22, 0.31, 0.39, 0.46)): patch([(r0 * math.cos(a0), r0 * math.sin(a0)), (r1 * math.cos(a0), r1 * math.sin(a0)), (r1 * math.cos(a1), r1 * math.sin(a1)), (r0 * math.cos(a1), r0 * math.sin(a1))], 0.010, YE, 0.01) # in rings, so that it follows the round body
for q in range(3):
    for s in range(5):
        a0 = q * math.tau / 3 + math.pi / 2 - 0.52 + s * 0.208; a1 = a0 + 0.208
        for r0, r1 in ((0.12, 0.21), (0.21, 0.29), (0.29, 0.37)): patch([(r0 * math.cos(a0), r0 * math.sin(a0)), (r1 * math.cos(a0), r1 * math.sin(a0)), (r1 * math.cos(a1), r1 * math.sin(a1)), (r0 * math.cos(a1), r0 * math.sin(a1))], 0.020, KK, 0.01)
for s in range(12): a0, a1 = s / 12 * math.tau, (s + 1) / 12 * math.tau; patch([(0, 0), (0.07 * math.cos(a0), 0.07 * math.sin(a0)), (0.07 * math.cos(a1), 0.07 * math.sin(a1))], 0.018, KK, 0.01)
shoot('fx_nuke', 5.3, 2.7, 520)
