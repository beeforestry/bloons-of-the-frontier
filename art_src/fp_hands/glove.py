"""Dresses the open hand as a glove and a sleeve: shape, joints, and textures drawn in code. python glove.py [size]
Writes public/assets/glb/fp_hand.glb (+ _lite), public/assets/tex/fp_glove_{tac,plain}{,_n,_r}.webp, fp_sleeve_*.webp and joints.json for the pose fitter."""
import bpy, bmesh, sys, os, json, struct, numpy as np
from mathutils import Vector; from mathutils.bvhtree import BVHTree
from scipy.spatial import cKDTree; from scipy.ndimage import gaussian_filter, distance_transform_edt
from PIL import Image
import base
OUT = os.path.join(base.HERE, '../../public/assets'); N = int(sys.argv[1]) if len(sys.argv) > 1 else 1024
def ibm():
    d = open(os.path.join(base.HERE, 'generic_hand_right.glb'), 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); s = j['skins'][0]; a = j['accessors'][s['inverseBindMatrices']]; bv = j['bufferViews'][a['bufferView']]; o = 28 + n + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    M = np.frombuffer(d, np.float32, a['count'] * 16, o).reshape(-1, 4, 4).transpose(0, 2, 1); f = {j['nodes'][k]['name']: np.linalg.inv(m)[:3, :3] for k, m in zip(s['joints'], M)}
    G = np.array([[0, 0, 1], [1, 0, 0], [0, 1, 0.0]]); return np.array([G @ f[k] for k in base.SRC]) # columns: across, back of the hand, backwards along the bone
FR = ibm()
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); mix = lambda a, b, t: a + (b - a) * t
CH = [[1, 2, 3], [5, 6, 7], [9, 10, 11], [13, 14, 15], [17, 18, 19]]

# ---------------------------------------------------------------- shape
ob, P0, F0, W0, J, TIP = base.load(0)
def coords(P, W):
    """finger 0-4 (or -1: the hand), s along it (0 knuckle, 1, 2 joints, 3 tip; the thumb 0, 1, 2), angle around it (0 = back), radius"""
    n = len(P); fs = np.stack([W[:, c].sum(1) for c in CH], 1); fi = fs.argmax(1); S = np.zeros((n, 5)); PH = np.zeros((n, 5)); RR = np.zeros((n, 5))
    for i, c in enumerate(CH):
        Q = np.vstack([J[c], TIP[i] + (TIP[i] - J[c[-1]]) * 0.9 / 1.0]); bd = np.full(n, 9.0)
        for k in range(3):
            a, b = Q[k], Q[k + 1]; L = np.linalg.norm(b - a); d = (b - a) / L; t = ((P - a) @ d) / L; tt = np.clip(t, None if k == 0 else 0, None if k == 2 else 1); q = a + d * L * tt[:, None]; v = P - q; dist = np.linalg.norm(v, axis=1); up = FR[c[k]][:, 1]; up = up - d * (up @ d); up /= np.linalg.norm(up); sd = np.cross(d, up); m = dist < bd
            bd[m] = dist[m]; S[m, i] = k + tt[m]; PH[m, i] = np.arctan2(v[m] @ sd, v[m] @ up); RR[m, i] = dist[m]
    return fs, fi, S, PH, RR
# seam: the glove opens along the sides, into a back half and a palm half
ob.data.uv_layers.clear() if hasattr(ob.data.uv_layers, 'clear') else None
while ob.data.uv_layers: ob.data.uv_layers.remove(ob.data.uv_layers[0])
nrm = base.normals(P0, F0); fs, fi, S, PH, RR = coords(P0, W0); row = np.arange(len(P0))
side = np.where((fs[row, fi] > 0.5) & (S[row, fi] > 0.05), np.cos(PH[row, fi]) * 1.0, 0) ; hw = np.clip((fs[row, fi] - 0.3) * 2.5, 0, 1); side = side * hw + (nrm @ np.array([0.12, 1.0, 0.0])) * (1 - hw)
bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table(); cls = np.array([side[[v.index for v in f.verts]].mean() for f in bm.faces]) 
for _ in range(3): cls = np.array([(cls[f.index] * 2 + sum(cls[g.index] for e in f.edges for g in e.link_faces if g is not f)) / (2 + sum(len(e.link_faces) - 1 for e in f.edges)) for f in bm.faces])
lab = cls > 0
for _ in range(6): # no islands: whoever is surrounded changes sides
    for f in bm.faces:
        o = [lab[g.index] for e in f.edges for g in e.link_faces if g is not f]
        if o and sum(x != lab[f.index] for x in o) > len(o) / 2: lab[f.index] = not lab[f.index]
def comps(v):
    left = {f.index for f in bm.faces if lab[f.index] == v}; out = []
    while left:
        st = [left.pop()]; c = set(st)
        while st:
            for e in bm.faces[st.pop()].edges:
                for g in e.link_faces:
                    if g.index in left: left.discard(g.index); c.add(g.index); st.append(g.index)
        out.append(c)
    return sorted(out, key=len, reverse=True)
for v in (True, False):
    for c in comps(v)[1:]:
        for i in c: lab[i] = not v
for e in bm.edges: e.seam = bool(len(e.link_faces) == 2 and lab[e.link_faces[0].index] != lab[e.link_faces[1].index]); e.smooth = True
seamV = sorted({v.index for e in bm.edges if e.seam for v in e.verts}); seamE = [(e.verts[0].index, e.verts[1].index) for e in bm.edges if e.seam]
uvl = bm.loops.layers.uv.new('UVMap'); bm.to_mesh(ob.data); bm.free(); print('seam verts', len(seamV), 'back faces', int(lab.sum()), 'of', len(lab))
bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
try: bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', iterations=60, margin=0.004)
except Exception as x: print('unwrap', x); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0.004)
bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=0.012, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
def grab(me_ob):
    me = me_ob.data; me.calc_loop_triangles(); M = np.array(me_ob.matrix_world); P = np.array([v.co for v in me.vertices]) @ M[:3, :3].T + M[:3, 3]; P = (P - WR) @ base.R.T
    gi = {g.index: base.SRC.index(g.name) for g in me_ob.vertex_groups if g.name in base.SRC}; W = np.zeros((len(P), 20))
    for i, v in enumerate(me.vertices):
        for g in v.groups:
            if g.group in gi: W[i, gi[g.group]] += g.weight
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9); T = me.loop_triangles; F = np.array([t.vertices[:] for t in T]); L = np.array([t.loops[:] for t in T]); uv = np.array([l.uv[:] for l in me.uv_layers.active.data]); return P, F, W, uv[L]
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); WR = np.array(arm.matrix_world @ arm.data.bones['wrist'].head_local)
def level(sub, ratio=1.0):
    o = ob.copy(); o.data = ob.data.copy(); bpy.context.scene.collection.objects.link(o); o.modifiers.clear()
    if sub: m = o.modifiers.new('s', 'SUBSURF'); m.levels = sub; m.uv_smooth = 'PRESERVE_BOUNDARIES'
    if ratio < 1: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    return grab(o)
HI = level(2); FULL = level(1, 0.42); LITE = level(1, 0.15); print('tris', len(HI[1]), len(FULL[1]), len(LITE[1]))

# ---------------------------------------------------------------- atlas: the hand above, the cuff in a strip below
STRIP = 0.2
def place(uv): return np.stack([uv[..., 0], STRIP + 0.01 + uv[..., 1] * (0.985 - STRIP)], -1)
allu = HI[3].reshape(-1, 2); lo, hi = allu.min(0), allu.max(0); norm = lambda uv: (uv - lo) / (hi - lo) * 0.99 + 0.005
for q in (HI, FULL, LITE): q[3][...] = place(norm(q[3]))
def raster(P, F, A, UV, n=N):
    """per texel: triangle's interpolated attributes"""
    out = np.zeros((n, n, A.shape[1]), np.float32); hit = np.zeros((n, n), bool); T = UV * n
    for f, t in zip(F, T):
        x0, y0 = np.floor(t.min(0) - 0.5).astype(int); x1, y1 = np.ceil(t.max(0) + 0.5).astype(int); x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, n - 1), min(y1, n - 1)
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5); d = (t[1, 0] - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[2, 0] - t[0, 0]) * (t[1, 1] - t[0, 1])
        if abs(d) < 1e-9: continue
        b = ((X - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[2, 0] - t[0, 0]) * (Y - t[0, 1])) / d; c = ((t[1, 0] - t[0, 0]) * (Y - t[0, 1]) - (X - t[0, 0]) * (t[1, 1] - t[0, 1])) / d; m = (b >= -0.02) & (c >= -0.02) & (b + c <= 1.02)
        if not m.any(): continue
        v = A[f[0]] * (1 - b - c)[..., None] + A[f[1]] * b[..., None] + A[f[2]] * c[..., None]; out[y0:y1 + 1, x0:x1 + 1][m] = v[m]; hit[y0:y1 + 1, x0:x1 + 1] |= m
    return out, hit
P, F, W, UV = HI; nr = base.normals(P, F); BASEP = P.copy()
tree = BVHTree.FromPolygons([Vector(p) for p in P], [tuple(f) for f in F]); rng = np.random.default_rng(4); D = rng.normal(size=(40, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True)
Pc, Fc, Wc, _ = level(1); nc = base.normals(Pc, Fc); ao = np.zeros(len(Pc))
for i in range(len(Pc)):
    d = D * np.where(D @ nc[i] < 0, -1, 1)[:, None]; w = d @ nc[i]; o = Vector(Pc[i] + nc[i] * 0.0012); h = np.array([(lambda r: 0 if r[0] is None else 1 - r[3] / 0.045)(tree.ray_cast(o, Vector(q), 0.045)) for q in d]); ao[i] = 1 - (h * w).sum() / w.sum()
ao = ao[cKDTree(Pc).query(P)[1]]
sv = cKDTree(np.vstack([P0[a] * (1 - t) + P0[b] * t for a, b in seamE for t in np.linspace(0, 1, 6)]))
MAP, HIT = raster(P, F, np.hstack([P, nr, ao[:, None], W]), UV); ys, xs = np.nonzero(HIT); m = MAP[ys, xs]; p, n, a, w = m[:, :3].astype(float), m[:, 3:6].astype(float), m[:, 6].astype(float), m[:, 7:].astype(float); n /= np.linalg.norm(n, axis=1, keepdims=True); print('texels', len(p))
gp = p[rng.choice(len(p), 90000)] + rng.normal(size=(90000, 3)) * 2e-4; gd = cKDTree(gp).query(p, k=2)[0]; GRAIN = np.clip((gd[:, 1] - gd[:, 0]) / 0.0004, 0, 1) # leather: little cells with creases between them
def vnoise(q, f, seed):
    g = np.random.default_rng(seed).random((32, 32, 32)); x = q * f; i = np.floor(x).astype(int); t = x - i; t = t * t * (3 - 2 * t); r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1): r = r + g[(i[:, 0] + dx) % 32, (i[:, 1] + dy) % 32, (i[:, 2] + dz) % 32] * (t[:, 0] if dx else 1 - t[:, 0]) * (t[:, 1] if dy else 1 - t[:, 1]) * (t[:, 2] if dz else 1 - t[:, 2])
    return r * 2 - 1

def surface(p, n, w, tac, grain=1.0):
    """height (m) over the hand, colour, roughness"""
    fs, fi, S, PH, RR = coords(p, w); k = np.arange(len(p)); on = fs[k, fi]; s, ph, rr = S[k, fi], PH[k, fi], RR[k, fi]; th = fi == 0; fin = sm(0.35, 0.7, on) * sm(-0.02, 0.12, s + 0.05); aph = np.abs(ph); mm = 1e-3
    back = np.where(fin > 0.5, np.cos(ph), n[:, 1] + 0.12 * n[:, 0]); dorsal = sm(-0.05, 0.1, back); d_seam = sv.query(p)[0]; body = 1 - fin
    lng = np.where(th, 0.034, np.where(s < 1, 0.045, 0.026)); h = np.zeros(len(p)); C = lambda c: np.array([(c >> 16) / 255, (c >> 8 & 255) / 255, (c & 255) / 255])
    def stitch(d, along, on_, side=0): # a sewn seam at d = 0: a crease, and a run of thread beside it
        g = np.exp(-(d / (0.55 * mm)) ** 2); q = np.abs(np.abs(d) - 1.7 * mm if side == 0 else d - side * 1.7 * mm) / (0.42 * mm); r = np.abs((along / (3.1 * mm)) % 1 - 0.5) * 2; t = (1 - sm(0.6, 1.1, q)) * (1 - sm(0.62, 0.8, r)); return g * on_, t * on_, np.exp(-((np.abs(d) - 1.0 * mm) / (0.9 * mm)) ** 2) * on_
    crease = np.zeros(len(p)); thread = np.zeros(len(p)); puff = np.zeros(len(p))
    def sew(*z):
        nonlocal crease, thread, puff
        g, t, u = stitch(*z); crease = np.maximum(crease, g); thread = np.maximum(thread, t); puff = np.maximum(puff, u)
    end = np.where(th, 1.5, 2.36); along = s * lng
    for e in (68, 112): sew((aph - np.radians(e)) * np.maximum(rr, 0.006), along, fin * (s > 0.16) * (s < end)) # strips between the fingers
    sew((s - end) * 0.027, ph * rr, fin)                                                    # the finger-end cap
    sew(d_seam, p[:, 2] - p[:, 0] * 0.6, body * sm(0.3, 0.6, 1 - on) if False else body * (np.abs(n[:, 1]) < 0.75))
    # folds: across the inside of every joint, finer ones over the back of it
    for jn in (0.0, 1.0, 2.0):
        if True:
            use = fin * (aph > 1.2) * np.where(th & (jn > 1.5), 0, 1); q = (s - jn) * lng + 0.0012 * np.sin(ph * 2 + jn); h -= use * (0.9 * mm * np.exp(-(q / 0.0013) ** 2) + 0.5 * mm * np.exp(-((q - 0.0044) / 0.001) ** 2) + 0.45 * mm * np.exp(-((q + 0.0042) / 0.001) ** 2)) * sm(1.2, 2.0, aph)
            use = fin * (1 - sm(0.9, 1.4, aph)) * (jn > 0.5) * np.where(th & (jn > 1.5), 0, 1); h += use * 0.42 * mm * np.exp(-(q / 0.0055) ** 2) * np.sin(q / 0.00095 + 0.8 * np.sin(ph * 3)) 
    palm = body * (1 - dorsal); u = p[:, 0]; z = p[:, 2]
    for c, wd, on2 in ((-0.080 + 0.22 * u + 5 * u * u, 1.1, 1), (-0.066 + 0.10 * u + 9 * u * u, 1.2, sm(-0.03, -0.015, u))): h -= palm * on2 * 0.8 * mm * np.exp(-((z - c) / (wd * mm)) ** 2)
    q = np.hypot((u + 0.052), (z + 0.03) * 0.9) - 0.036; h -= palm * 1.0 * mm * np.exp(-(q / (1.2 * mm)) ** 2) # round the ball of the thumb
    web = body * np.exp(-((np.linalg.norm(p - np.array([-0.036, -0.014, -0.066]), axis=1) - 0.004) / 0.013) ** 2); h += web * 0.5 * mm * np.sin(np.linalg.norm(p - J[1], axis=1) / 0.0011 + 1.5 * vnoise(p, 60, 1))
    h += (vnoise(p, 75, 2) * 0.55 + vnoise(p, 160, 3) * 0.28) * mm * (0.35 + 0.65 * body) * (1.2 - 0.6 * dorsal)     # it's a bag of cloth, not a skin
    wv = np.where(fin > 0.5, np.sin(along * 2 * np.pi / (1.05 * mm)) * np.sin(ph * rr * 2 * np.pi / (1.05 * mm)), np.sin((u + z) * 2 * np.pi / (1.5 * mm)) * np.sin((u - z) * 2 * np.pi / (1.5 * mm)))
    if tac:
        leather = np.maximum.reduce([(1 - dorsal), fin * (s > end), fin * (aph > np.radians(112))]); four = fin * (aph > np.radians(68)) * (aph < np.radians(112)) * (s < end) * (s > 0.16); leather = leather * (1 - four)
        cap = fin * sm(end - 0.02, end + 0.02, s); col = mix(C(0x5b5d4f), mix(C(0x5d5844), C(0x2f302d), cap[:, None]), leather[:, None]); col = mix(col, C(0x45473c), four[:, None]); rough = mix(0.95, 0.74, leather); h += (1 - leather) * 0.06 * mm * wv + leather * 0.12 * mm * grain; shade = 1 - leather * (1 - grain) * 0.22 + (1 - leather) * 0.06 * wv
        # hard guard over the four knuckles, with a line pressed into it
        g = np.full(len(p), 9.0); rid = np.zeros(len(p))
        for i in range(1, 5):
            c = J[CH[i][0]]; ax = FR[CH[i][0]]; v = p - c; x = v @ ax[:, 0] + (0.003 if i == 4 else 0); y = v @ ax[:, 2] + 0.002; q = np.hypot(x / 1.0, np.maximum(np.abs(y) - 0.0062, 0)) - 0.0082; g = -np.log(np.exp(-g / 0.0011) + np.exp(-q / 0.0011)) * 0.0011; rid = np.maximum(rid, (1 - sm(0.0, 0.0078, np.abs(x))) * (np.abs(y) < 0.02))
        up = sm(0.1, 0.4, n[:, 1] * 0.92 + n[:, 0] * 0.35 * (u > 0.02)) * (p[:, 1] > -0.012); on_ = (1 - sm(-0.0004, 0.0004, g)) * up; dome = np.sqrt(np.clip(1 - np.clip((g + 0.0065) / 0.0068, 0, 1) ** 2, 0, 1)); h = h * (1 - on_) + on_ * (1.2 * mm + 2.2 * mm * dome + 0.7 * mm * rid) - on_ * 0.5 * mm * np.exp(-((g + 0.0026) / 0.00045) ** 2)
        h -= up * 0.5 * mm * np.exp(-((g - 0.0009) / 0.0006) ** 2); hard = on_.copy()
        # pads on the backs of the fingers, ribbed
        for a0, a1, hw_, hh in ((0.33, 0.80, 0.0068, 1.7), (1.24, 1.80, 0.0060, 1.4)):
            if True:
                L_ = np.where(a0 < 1, np.where(th, 0.034, 0.045), 0.026); c0 = np.where(th & (a0 > 1), 9, (a0 + a1) / 2); q = np.maximum(np.abs((s - c0) * L_) - (a1 - a0) / 2 * L_, np.abs(ph) * rr - hw_ * np.where(fi == 4, 0.86, 1)); q = q + 0.0016 - np.minimum(0, 0); r = np.hypot(np.maximum(np.abs((s - c0) * L_) - (a1 - a0) / 2 * L_ + 0.002, 0), np.maximum(np.abs(ph) * rr - hw_ * np.where(fi == 4, 0.86, 1) + 0.002, 0)) - 0.002; o = (1 - sm(-0.00035, 0.00035, r)) * fin * (aph < 1.4); rb = np.abs((((s - c0) * L_) / 0.0048) % 1 - 0.5) * 2
                h = h * (1 - o) + o * (hh * mm * np.sqrt(np.clip(1 - np.clip((r + 0.0042) / 0.0043, 0, 1) ** 2, 0.05, 1)) - 0.65 * mm * (1 - sm(0.0, 0.34, rb))); hard = np.maximum(hard, o)
        # quilted back: ribs that run from the guard towards the wrist
        zone = body * sm(0.35, 0.6, n[:, 1]) * sm(-0.0735, -0.0705, z) * (1 - sm(-0.017, -0.014, z)) * (np.abs(u - 0.006) < 0.0305); lx = (u - 0.006) * (1 + 3.2 * (z + 0.07) * 0) ; vv = z * 0.9 - np.abs(lx) * 0.55; r = np.abs((vv / 0.0092) % 1 - 0.5) * 2; pad = zone * sm(0.0, 0.42, r); h += pad * 1.5 * mm - zone * (1 - pad) * 0.2 * mm; edge = body * np.exp(-((np.maximum(np.abs(u - 0.006) - 0.0305, np.maximum(-0.0725 - z, z + 0.0155))) / (0.6 * mm)) ** 2) * sm(0.35, 0.6, n[:, 1]); crease = np.maximum(crease, edge * 0.8)
        col = mix(col, C(0x3d3f36), (zone * (1 - hard))[:, None]); col = mix(col, C(0x1b1c1e), hard[:, None]); rough = mix(rough, 0.5, hard); thread = thread * (1 - hard); crease = crease * (1 - hard); tcol = C(0x9a8f74); shade = mix(shade, 1 + 0.04 * vnoise(p, 400, 9), hard)
    else: # a leather glove: three raised points on the back; its colour comes from whoever wears it
        cap = fin * sm(end - 0.02, end + 0.02, s); col = np.tile(C(0xd2d2d2), (len(p), 1)) * (1 - 0.22 * cap[:, None]); rough = np.full(len(p), 0.66); h += 0.10 * mm * grain; shade = 1 - (1 - grain) * 0.10
        for i in (1.5, 2.5, 3.5):
            a_ = J[CH[int(i)][0]] * 0.5 + J[CH[int(i) + 1][0]] * 0.5; b_ = np.array([a_[0] * 0.35 + 0.004, 0, -0.022]); d2 = np.array([b_[0] - a_[0], b_[2] - a_[2]]); L_ = np.hypot(*d2); d2 /= L_; x = u - a_[0]; y = z - a_[2]; al = x * d2[0] + y * d2[1]; dd = x * -d2[1] + y * d2[0]; zone = body * sm(0.35, 0.6, n[:, 1]) * sm(0.006, 0.010, al) * (1 - sm(L_ - 0.002, L_, al)); h += zone * 1.0 * mm * np.exp(-(dd / (1.1 * mm)) ** 2); sew(dd, al, zone)
        tcol = C(0xe8e0cc); four = 0; hard = 0
    h += -0.75 * mm * crease + 0.3 * mm * thread + 0.25 * mm * puff
    wear = np.clip(vnoise(p, 45, 5) * 0.5 + vnoise(p, 120, 6) * 0.4, -1, 1); shade = shade * (1 + 0.10 * wear) * (1 - 0.5 * crease); col = mix(col, tcol, (thread * 0.85)[:, None]); return h, np.clip(col * shade[:, None], 0, 1), np.clip(rough + 0.06 * wear, 0.05, 1)

# ---------------------------------------------------------------- the cuff: a strip of its own, rolled hem, elastic, strap with its tab
CUFF = 0.058; RING = [0.0245, 0.0205]
def cuffshape(tac): # y along the arm (0 at the hem over the hand) -> how far it stands off
    return (lambda y: np.interp(y, [0, 0.0015, 0.004, 0.012, 0.020, 0.030, 0.050, 0.055, 0.058], [-0.0012, 0.0012, 0.0016, 0.0004, 0.0002, 0.0006, 0.0034, 0.0036, 0.0016]))
def cuffmesh(nu, nv):
    v = np.concatenate([[0, 0.0015, 0.004], np.linspace(0.009, 0.052, nv - 4), [0.056, 0.058]]); U = np.arange(nu + 1) / nu; V = []; uv = []; WT = []
    for y in v:
        t = U * 2 * np.pi; wd = 1 + 0.10 * (y / CUFF); o = cuffshape(True)(y); x = np.sin(t) * (RING[0] * wd + 0.0016 + o); yy = np.cos(t) * (RING[1] * wd + 0.0016 + o); tilt = (1 - y / CUFF) * 0.30; z = 0.0035 + y - np.cos(t) * 0.02 * tilt - 0.002; V.append(np.stack([x + 0.0005, yy + 0.0008, z], 1)); uv.append(np.stack([0.004 + U * 0.992, np.full(nu + 1, 0.004 + (STRIP - 0.012) * (1 - y / CUFF))], 1)); f = sm(0.004, 0.034, np.full(nu + 1, y)); q = np.zeros((nu + 1, 22)); q[:, 0] = 1 - f; q[:, 20] = f; WT.append(q)
    n1 = nu + 1; f = []
    for i in range(len(v) - 1):
        for j in range(nu): a, b = i * n1 + j, i * n1 + j + 1; f += [[a, a + n1, b], [b, a + n1, b + n1]]
    V, uv, WT, f = np.vstack(V), np.vstack(uv), np.vstack(WT), np.array(f); nn = base.normals(V, f)
    if ((nn * (V - V.mean(0))).sum(1).mean()) < 0: f = f[:, ::-1]; nn = -nn
    for i in range(len(v)): nn[i * n1] = nn[i * n1 + nu] = (nn[i * n1] + nn[i * n1 + nu]) / 2
    return V, f, WT, uv, nn
def cuffsurface(tac):
    H = int(round((STRIP - 0.012) * N)); y = (1 - (np.arange(H) + 0.5) / H) * CUFF; x = (np.arange(N) + 0.5) / N; X, Y = np.meshgrid(x, y); per = 0.150; mm = 1e-3; C = lambda c: np.array([(c >> 16) / 255, (c >> 8 & 255) / 255, (c & 255) / 255]); A = X * per
    n1 = gaussian_filter(np.random.default_rng(8).normal(size=X.shape), 9, mode='wrap'); n1 /= n1.std(); n2 = gaussian_filter(np.random.default_rng(9).normal(size=X.shape), 1.2, mode='wrap'); n2 /= n2.std()
    h = 0.2 * mm * n1; band = sm(0.0045, 0.006, Y) * (1 - sm(0.0165, 0.018, Y)); h += band * (0.7 * mm * np.abs(np.sin(A * np.pi / 0.0026)) - 0.6 * mm) # gathered elastic
    for yy in (0.0035, 0.0545): h -= 0.4 * mm * np.exp(-((Y - yy) / (0.5 * mm)) ** 2)
    r = np.abs((A / (3.1 * mm)) % 1 - 0.5) * 2; th = np.zeros_like(X)
    for yy in (0.0024, 0.0532, 0.0195): th = np.maximum(th, (1 - sm(0.3, 0.5, np.abs(Y - yy) / mm)) * (1 - sm(0.62, 0.8, r)))
    base_ = C(0x5b5d4f) if tac else C(0xc6c6c6); col = np.tile(base_, (H, N, 1)); rough = np.full(X.shape, 0.92 if tac else 0.74)
    s0, s1 = 0.0235, 0.0455; strap = sm(s0 - 0.0004, s0 + 0.0004, Y) * (1 - sm(s1 - 0.0004, s1 + 0.0004, Y))
    if tac:
        web = 0.12 * mm * np.sin(A * 2 * np.pi / 0.0016) * np.sin(Y * 2 * np.pi / 0.0011); h = h * (1 - strap) + strap * (1.5 * mm + web); col = mix(col, C(0x24262a), strap[..., None]); q = np.maximum(np.abs(((X - 0.56) % 1 - 0.5) * per) - 0.021, np.abs(Y - 0.0345) - 0.0095); tab = 1 - sm(-0.0004, 0.0004, np.hypot(np.maximum(np.abs(((X - 0.56) % 1 - 0.5) * per) - 0.018, 0), np.maximum(np.abs(Y - 0.0345) - 0.0065, 0)) - 0.003)
        h += tab * (1.1 * mm); col = mix(col, C(0x33363a), tab[..., None]); ed = np.exp(-((q + 0.0022) / 0.0004) ** 2) * tab; th = np.maximum(th * (1 - strap), ed * (((A + Y) / (2.6 * mm)) % 1 < 0.6)); rib = np.abs((((X - 0.56) % 1 - 0.5) * per / 0.003) % 1 - 0.5) * 2; h -= tab * (np.abs(((X - 0.56) % 1 - 0.5) * per - 0.0135) < 0.0045) * 0.5 * mm * (rib < 0.4); rough = mix(rough, 0.7, strap)
    else:
        q = np.abs(((X - 0.1) % 1 - 0.5) * per); st = 1 - sm(-0.0004, 0.0004, np.maximum(np.abs(Y - 0.034) - 0.0055, 0)); h += st * 1.1 * mm; col = col * (1 - 0.28 * st[..., None]); bt = np.hypot((X - 0.06) * per, Y - 0.034); b = 1 - sm(0.0032, 0.0036, bt); h += b * 1.2 * mm * np.sqrt(np.clip(1 - (bt / 0.0036) ** 2, 0, 1)); col = mix(col, C(0xf2e2b8), b[..., None]); rough = mix(rough, 0.35, b)
    h += 0.3 * mm * th; col = mix(col, C(0x9a8f74), (th * 0.8)[..., None]); hole = gaussian_filter(h, 5, mode='wrap') - h; col = np.clip(col * (1 + 0.07 * n2 + 0.05 * n1)[..., None] * np.clip(1 - np.maximum(hole, 0) / (0.9 * mm), 0.45, 1)[..., None], 0, 1)
    return h, col, np.clip(rough, 0, 1), per / N, CUFF / H

def save(a, name, q, size=None, alpha=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)[::-1]); 
    if size: im = im.resize((size, int(size * a.shape[0] / a.shape[1])), Image.LANCZOS)
    im.save(os.path.join(OUT, 'tex', name + '.webp'), quality=q, method=6); return os.path.getsize(os.path.join(OUT, 'tex', name + '.webp'))
def bleed(a, hit): # the colour at the edge runs on for a few texels, then one flat colour
    d, i = distance_transform_edt(~hit, return_indices=True); r = a[i[0], i[1]]; r[d > 9 * N / 1024] = a[hit].mean(0); return r
# scale of a texel in metres along u and v, for the slopes
PX = np.zeros((N, N, 3)); PX[ys, xs] = p; gu = np.zeros((N, N)); gv = np.zeros((N, N)); hu = np.zeros((N, N)); hv = np.zeros((N, N))
def slopes(Hm):
    ok = HIT & np.roll(HIT, 1, 1) & np.roll(HIT, -1, 1); dx = np.linalg.norm(np.roll(PX, -1, 1) - np.roll(PX, 1, 1), axis=2); su = np.where(ok & (dx < 4e-3), (np.roll(Hm, -1, 1) - np.roll(Hm, 1, 1)) / np.maximum(dx, 1e-5), 0)
    ok = HIT & np.roll(HIT, 1, 0) & np.roll(HIT, -1, 0); dy = np.linalg.norm(np.roll(PX, -1, 0) - np.roll(PX, 1, 0), axis=2); sv_ = np.where(ok & (dy < 4e-3), (np.roll(Hm, -1, 0) - np.roll(Hm, 1, 0)) / np.maximum(dy, 1e-5), 0); return su, sv_
size = 0
for tac in (True, False):
    h, col, ro = surface(p, n, w, tac, GRAIN); Hm = np.zeros((N, N)); Hm[ys, xs] = h; su, sv_ = slopes(Hm); Hb = bleed(Hm, HIT); cav = np.clip((gaussian_filter(Hb, N / 1024 * 5) - Hb) / 1.0e-3, -0.35, 1); A = np.zeros((N, N, 3)); A[ys, xs] = col * (0.42 + 0.58 * a[:, None]); A *= (1 - 0.55 * np.clip(cav, 0, 1) + 0.25 * np.clip(-cav, 0, 1))[..., None]; Rg = np.zeros((N, N)); Rg[ys, xs] = ro; A, Rg = bleed(A, HIT), bleed(Rg, HIT); su, sv_ = bleed(su, HIT), bleed(sv_, HIT)
    ch, cc, cr, tu, tv = cuffsurface(tac); K = ch.shape[0]; k0 = int(round(0.004 * N)); cu = (np.roll(ch, -1, 1) - np.roll(ch, 1, 1)) / (2 * tu); cv = np.gradient(ch, axis=0) / tv; top = int((STRIP - 0.003) * N)
    for M_, v_ in ((A, cc), (Rg, cr), (su, cu), (sv_, cv)): M_[:top] = v_[np.clip(np.arange(top) - k0, 0, K - 1)]
    NM = np.stack([-su, -sv_, np.ones((N, N))], -1); NM /= np.linalg.norm(NM, axis=2, keepdims=True); nm = 'fp_glove_' + ('tac' if tac else 'plain')
    size += save(A, nm, 82) + save(NM * 0.5 + 0.5, nm + '_n', 84) + save(np.stack([np.ones_like(Rg), Rg, np.zeros_like(Rg)], -1), nm + '_r', 70, N // 2) + save(A, nm + '_lite', 76, N // 2) + save(NM * 0.5 + 0.5, nm + '_n_lite', 78, N // 2)
print('textures', size)

# ---------------------------------------------------------------- the sleeve: gathered cloth from the glove to the elbow; bone 20 turns it, bone 21 (the elbow) stretches it
SL = 0.30
def sleevemesh(nu, nv):
    y = np.concatenate([[0.014, 0.0, 0.004, 0.016, 0.0185], np.linspace(0.024, SL, nv - 5)]); U = np.arange(nu + 1) / nu; t = U * 2 * np.pi; V = []; uv = []; WT = []
    for i, q in enumerate(y):
        r = 0.0318 if i == 0 else 0.0343 if i < 4 else 0.0332 if i == 4 else 0.0345 + 0.020 * np.sin(min(1, (q / SL) * 1.15) * np.pi / 2); fo = foldsf(U, np.full_like(U, q)) if i > 4 else 0; rr = r + fo; x = np.sin(t) * rr * 1.04; yy = np.cos(t) * rr * 0.95; V.append(np.stack([x, yy, 0.046 + q + 0 * x], 1)); uv.append(np.stack([U * 2, np.full(nu + 1, 1 - q / SL)], 1)); k = np.zeros((nu + 1, 22)); f = q / SL; k[:, 20] = 1 - f; k[:, 21] = f; WT.append(k)
    n1 = nu + 1; f = []
    for i in range(len(y) - 1):
        for j in range(nu): a, b = i * n1 + j, i * n1 + j + 1; f += [[a, a + n1, b], [b, a + n1, b + n1]]
    V, uv, WT, f = np.vstack(V), np.vstack(uv), np.vstack(WT), np.array(f); nn = base.normals(V, f)
    if ((nn * (V - V.mean(0)) * [1, 1, 0]).sum(1).mean()) < 0: f = f[:, ::-1]; nn = -nn
    for i in range(len(y)): nn[i * n1] = nn[i * n1 + nu] = (nn[i * n1] + nn[i * n1 + nu]) / 2
    return V, f, WT, uv, nn / np.linalg.norm(nn, axis=1, keepdims=True)
def foldsf(U, y): # rings of slack pushed up behind the cuff, sliding into slanting folds further up; periodic round the arm
    t = np.asarray(U) * 2 * np.pi; a = np.exp(-((y - 0.035) / 0.03) ** 2); r = 0.0021 * a * np.sin(y * 250 + 1.1 * np.sin(t + 0.5) + 0.7 * np.sin(2 * t + 1.7)); g = np.sin(y * 105 + 1.5 * np.sin(t + 2.1) + 1.1 * np.sin(2 * t + y * 18)); r = r + 0.0030 * (1 - a) * (np.sign(g) * np.abs(g) ** 1.5) * (0.55 + 0.45 * np.sin(t * 2 + y * 31 + 1)); return r
def sleevetex(n=512): # square = half way round (repeats twice), whole length
    rg = np.random.default_rng(12); H = n; y = (1 - (np.arange(H) + 0.5) / H) * SL; x = (np.arange(n) + 0.5) / n; X, Y = np.meshgrid(x, y); per = 0.14; mm = 1e-3; nz = lambda s, sd: (lambda q: q / q.std())(gaussian_filter(np.random.default_rng(sd).normal(size=(H, n)), s, mode='wrap'))
    tx = X * per; h = 0.42 * mm * nz((9, 26), 1) + 0.16 * mm * nz((5, 13), 2) + 0.05 * mm * nz(1.3, 3); warp = np.sin(tx * 2 * np.pi / (per / 64)); h += 0.05 * mm * warp * np.sin(Y * 2 * np.pi / 0.0022)
    hem = Y < 0.0185; h = np.where(hem, 0.12 * mm * nz(2.5, 4), h); g = np.exp(-((Y - 0.0185) / (0.7 * mm)) ** 2); h -= 0.8 * mm * g; th = np.zeros_like(X); r = np.abs((tx / (per / 44)) % 1 - 0.5) * 2
    for yy in (0.0035, 0.0145, 0.0165): th = np.maximum(th, (1 - sm(0.3, 0.6, np.abs(Y - yy) / mm)) * (1 - sm(0.6, 0.8, r))); h -= 0.35 * mm * np.exp(-((Y - yy) / (0.9 * mm)) ** 2)
    h += 0.25 * mm * th; cav = np.clip((gaussian_filter(h, 6, mode='wrap') - h) / (1.2 * mm), -0.4, 1); sh = 1 - 0.34 * np.clip(cav, 0, 1) + 0.15 * np.clip(-cav, 0, 1) + 0.018 * nz(0.9, 5); sh = sh * (1 - 0.35 * g) + 0.25 * th
    a1, a2, a3 = nz((13, 20), 21) + 0.45 * nz((5, 8), 22), nz((11, 18), 23) + 0.45 * nz((4, 7), 24), nz((9, 13), 25) + 0.5 * nz((4, 6), 26); camo = np.full((H, n, 3), [0.80, 0.80, 0.76]); camo[a1 > 0.35] = [0.58, 0.61, 0.51]; camo[a2 > 0.95] = [0.60, 0.51, 0.41]; camo[a3 > 1.35] = [0.33, 0.34, 0.31]; camo = gaussian_filter(camo, (0.7, 0.7, 0), mode='wrap')
    cu = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * per / n); cv = np.gradient(h, axis=0) / (SL / H); NM = np.stack([-cu, -cv, np.ones((H, n))], -1); NM /= np.linalg.norm(NM, axis=2, keepdims=True); return camo * sh[..., None], np.repeat((0.86 * sh)[..., None], 3, 2), NM
c1, c2, c3 = sleevetex(); print('sleeve tex', save(c1, 'fp_sleeve_camo', 80), save(c2, 'fp_sleeve_plain', 78), save(c3 * 0.5 + 0.5, 'fp_sleeve_n', 82))

# ---------------------------------------------------------------- files
def lod(L, tac):
    P, F, W, UV = L; nn = base.normals(P, F); h = np.zeros(len(P)); hh, _, _ = surface(P, nn, W, tac); lowf = np.clip(hh, -0.0006, 0.004); return P + nn * (0.0007 + lowf * 0.85)[:, None], nn
def weld(F, UV, W, *vert): # one vertex per (point, uv)
    key = np.hstack([F.reshape(-1, 1), np.round(UV.reshape(-1, 2) * 8192).astype(int)]); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); idx = F.reshape(-1)[first]; return inv.reshape(-1, 3), UV.reshape(-1, 2)[first], W[idx], [v[idx] for v in vert]
def top4(W): o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w /= w.sum(1, keepdims=True); q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); o[q == 0] = 0; return o.astype(np.uint8), q.astype(np.uint8)
def glb(path, prims, extras):
    buf = b''; views = []; acc = []
    def put(a, comp, typ, target, norm=False, mnmx=False):
        nonlocal buf; a = np.ascontiguousarray(a); buf += b'\0' * (-len(buf) % 4); v = {'buffer': 0, 'byteOffset': len(buf), 'byteLength': a.nbytes, 'target': target}; 
        if target == 34962: v['byteStride'] = a.strides[0]
        views.append(v); buf += a.tobytes(); c = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a), 'type': typ}
        if norm: c['normalized'] = True
        if mnmx: c['min'] = [float(x) for x in a.min(0)]; c['max'] = [float(x) for x in a.max(0)]
        acc.append(c); return len(acc) - 1
    meshes = []; nodes = []
    for name, F, uv, W, cols in prims:
        j, w = top4(W); at = {'JOINTS_0': put(j, 5121, 'VEC4', 34962), 'WEIGHTS_0': put(w, 5121, 'VEC4', 34962, True), 'TEXCOORD_0': put(uv.astype(np.float32), 5126, 'VEC2', 34962)}
        for k, a in cols.items():
            if 'NORMAL' in k: q = np.zeros((len(a), 4), np.int8); q[:, :3] = np.round(a / np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9) * 127); b = q; at[k] = put(b, 5120, 'VEC3', 34962, True); 
            else: at[k] = put(a.astype(np.float32), 5126, 'VEC3', 34962, mnmx=True)
        meshes.append({'name': name, 'primitives': [{'attributes': at, 'indices': put(F.reshape(-1).astype(np.uint16), 5123, 'SCALAR', 34963)}]}); nodes.append({'mesh': len(meshes) - 1, 'name': name})
    g = {'asset': {'version': '2.0', 'generator': 'art_src/fp_hands/glove.py', 'copyright': 'hand shape: WebXR Input Profiles generic hand, (c) 2019 Amazon, MIT'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes))), 'extras': extras}], 'nodes': nodes, 'meshes': meshes, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}]}
    js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); buf += b'\0' * (-len(buf) % 4); open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(buf)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + buf); print(path, os.path.getsize(path), [len(q[1]) for q in prims])
for name, L, cn, sn in (('fp_hand', FULL, (40, 14), (40, 40)), ('fp_hand_lite', LITE, (20, 8), (18, 15))):
    A1, n1 = lod(L, True); A2, _ = lod(L, False); W22 = np.hstack([L[2], np.zeros((len(L[2]), 2))]); f, uv, W_, (a1, a2, nn) = weld(L[1], L[3], W22, A1, A2, n1); V, cf, cw, cuv, cnn = cuffmesh(*cn); k = len(a1); f = np.vstack([f, cf + k]); uv = np.vstack([uv, cuv]); W_ = np.vstack([W_, cw]); a1 = np.vstack([a1, V]); a2 = np.vstack([a2, V]); nn = np.vstack([nn, cnn])
    s = sleevemesh(*sn); glb(os.path.join(OUT, 'glb', name + '.glb'), [('glove', f, uv, W_, {'POSITION': a1, 'NORMAL': nn, '_PLAIN': a2}), ('sleeve', s[1], s[3], s[2], {'POSITION': s[0], 'NORMAL': s[4]})], {})
rot = [FR[i].round(5).tolist() for i in range(20)]
json.dump({'parent': base.PARENT, 'joint': J.round(5).tolist(), 'axes': rot, 'tip': TIP.round(5).tolist(), 'V': FULL[0].round(5).tolist(), 'F': FULL[1].tolist(), 'W': FULL[2].round(4).tolist()}, open(os.path.join(base.HERE, 'joints.json'), 'w'))
