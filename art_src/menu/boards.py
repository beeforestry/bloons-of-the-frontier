"""python boards.py out_prefix px spp : the menu's buttons, a painted driftwood board with a rope through each end. _a sea green, _b sun yellow (one picture each, cut in three by CSS)."""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'topdown'))
import bpy, bmesh, numpy as np
import topcam, parts, real as RL
from scout import *
from mathutils import noise as mn
pre, px, spp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); W_, H_ = 5.6, 1.16
def painted(name, col, dark):
    t = NT(name); g = t.noise(2.2, 8, .68, (.16, 2.6, 1), .5); fine = t.noise(7, 6, .7, (.10, 3.2, 1)); wd = t.mix(t.ramp(g, .30, .70), lin('#6d4a2c'), lin('#d9b27c')); b = t.mix(t.ramp(g, .35, .68), dk(lin(col), .78), dk(lin(col), 1.10)); sp = t.nd('ShaderNodeSeparateXYZ'); t.l.new(t.geo.outputs['Position'], sp.inputs[0])
    ex = t.ramp(t.math('ABSOLUTE', sp.outputs[0]), W_ / 2 - .42, W_ / 2 - .02); ey = t.ramp(t.math('ABSOLUTE', sp.outputs[1]), H_ / 2 - .13, H_ / 2 - .0); e = t.math('ADD', t.math('MULTIPLY', ex, .34), t.math('MULTIPLY', ey, .36)); k = t.ramp(t.math('ADD', t.math('MULTIPLY', fine, .55), e), .50, .57); c = t.mix(k, b, wd); c = t.mix(t.math('MULTIPLY', t.ramp(fine, .30, .18), .6), c, lin(dark))
    return t.done(c, .48, 0, [(k, -.55, .025), (g, .55, .05), (fine, .35, .02)], coat=.25)
def rope(x):
    R_ = cloth('rope', '#dcb676'); [limb([(x + .050 * math.cos(s * 9 + p), s, .25 + .050 * math.sin(s * 9 + p)) for s in np.linspace(-.9, .9, 90)], [.052] * 90, R_, 8, 1, round_=False) for p in (0, 2.094, 4.189)]
def make(tag, col, dark):
    fresh(); m = painted('p' + tag, col, dark); bm = bmesh.new(); X, Y = np.linspace(-W_ / 2, W_ / 2, 161), np.linspace(-H_ / 2, H_ / 2, 41); rows = []
    for side in (1, -1):
        G = [[bm.verts.new((x + (.05 * mn.noise(V((y * 7, x, 3))) + .05 * mn.noise(V((y * 22, x, 5)))) * (abs(x) > W_ / 2 - .2), y + .016 * mn.noise(V((x * 1.1, y > 0, 1))) * (abs(y) > H_ / 2 - .1), side * .12)) for x in X] for y in Y]; rows.append(G); [bm.faces.new((a[i], a[i + 1], b[i + 1], b[i])) for a, b in zip(G, G[1:]) for i in range(160)]
    A, B = rows; ring = lambda G: G[0][:-1] + [r[-1] for r in G[:-1]] + G[-1][:0:-1] + [r[0] for r in G[:0:-1]]; a, b = ring(A), ring(B); [bm.faces.new((a[i], a[(i + 1) % len(a)], b[(i + 1) % len(b)], b[i])) for i in range(len(a))]
    parts._add(bm, 'board', m, .035, 3); ST = steel('nail', '#7d7468', .4); [rope(s * (W_ / 2 - .42)) for s in (1, -1)]; [blob((s * (W_ / 2 - .17), y, .13), (.05, .05, .03), ST) for s in (1, -1) for y in (.36, -.36)]
    topcam.mirror_all(); sc, rig = topcam.setup(px, spp, 6, 0); RL.daylight(sc, rig); [bpy.data.objects.remove(o) for o in [o for o in bpy.data.objects if o.type == 'LIGHT']]
    for v, e, c, an in (((.25, .9, .9), 3.3, (1, .90, .74), .06), ((-.4, -.6, 1), .8, (.66, .84, 1), 1)): l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = c; l.angle = an; o = bpy.data.objects.new('s', l); sc.collection.objects.link(o); o.rotation_euler = (-Vector(v)).to_track_quat('-Z', 'Y').to_euler()
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = 0; c = sc.camera; c.parent = None; c.data.type = 'ORTHO'; c.data.ortho_scale = W_ + .12; c.location = (0, 0, 10); c.rotation_euler = (0, 0, 0); sc.render.resolution_x, sc.render.resolution_y = px, round(px * (H_ + .12) / (W_ + .12)); sc.render.filepath = f'{pre}_{tag}.png'; sc.cycles.denoising_quality = 'HIGH'; bpy.ops.render.render(write_still=True)
make('a', '#125a66', '#08252b'); make('b', '#f2ae32', '#7a430c')
