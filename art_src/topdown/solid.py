"""python solid.py key out_dir [tris] [tex_px] [samples] : a light 3D version of a map picture's own model, for first person.
The detailed model (every seam, hair and rivet) is looked at from outside and painted onto a light copy of itself: one mesh per moving group, four pictures (colour, relief, roughness + metal, glow).
key = a unit look from solidset.py. Writes raw_<key>.glb (+ pictures) with the walking marks (_ASK, _RIG, _RIGB) the game's shaders read; packsolid.mjs makes the files the game loads. Original work."""
import sys, os, math, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from topcam import *
from parts import *
from real import *
import parts, real, importlib, topcam
from mathutils.bvhtree import BVHTree
from scipy import ndimage as nd
from solidset import spec
key, out = sys.argv[1:3]; SP = spec(key); BUD, TEX, SPP = [int(v) for v in sys.argv[3:6]] + [SP['tris'], SP['tex'], 4][len(sys.argv) - 3:]; os.makedirs(out, exist_ok=True); import time; T0_ = time.time(); say = lambda *a: print('%4d s' % (time.time() - T0_), *a, flush=True)
def sel(*obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[-1]
def area(me): return sum(p.area for p in me.polygons)
def tris_of(me): return sum(len(p.vertices) - 2 for p in me.polygons)
# ------------------------------------------------------------------ 1. the model, standing as the shaders expect it
TAG, GRID, LAST = {}, {}, {} # leg points of an object; leaf grid of an object; the last body built
def hook(M):
    """Remember what the builders do: which pieces are legs, how leaves are laid out, where the joints are."""
    for q in {id(v): v for v in list(sys.modules.values()) if getattr(v, '__file__', None) and os.path.dirname(os.path.abspath(v.__file__)) == os.path.dirname(os.path.abspath(__file__))}.values():
        if hasattr(q, 'leaves') and not getattr(q.leaves, 'tagged', 0):
            src = q.leaves
            def leaves(L, mat=None, kind='leaf', nl=9, nw=4, name='leaves', src=src): o = src(L, mat, kind, nl, nw, name); o['grid'] = (nl, nw); return o
            leaves.tagged = 1; q.leaves = leaves
        if hasattr(q, 'leg') and q.__name__ in ('bugs', 'foes') and not getattr(q.leg, 'tagged', 0):
            s2 = q.leg
            def leg(P, R, *a, src=s2, **k): n0 = len(parts.OBJ); r = src(P, R, *a, **k); P = [V(p) for p in P]; [TAG.__setitem__(o.name, P) for o in parts.OBJ[n0:]]; return r
            leg.tagged = 1; q.leg = leg
        if hasattr(q, 'walk') and q.__name__ == 'foes' and not getattr(q.walk, 'tagged', 0): # stand still, feet on the ground
            s3 = q.walk
            def walk(k, n, hips, m, j, *a, src=s3, **kw):
                kw.update(sw=0.0, lift=0.0); n0 = len(parts.OBJ); src(0, n, hips, m, j, *a, **kw); L = [(o, TAG[o.name]) for o in parts.OBJ[n0:] if o.name in TAG]
                for o in parts.OBJ[n0:]: # claws and spikes go with the leg they grow on
                    if o.name not in TAG and L: c = sum((o.matrix_world @ v.co for v in o.data.vertices), V()) / len(o.data.vertices); TAG[o.name] = min(L, key=lambda q: min((c - p).length for p in q[1]))[1]
            walk.tagged = 1; q.walk = walk
for n_ in ('human', 'monkey'): importlib.import_module(n_)
import human, monkey
human.FPW = 0.84; human.FP = True
_i = human.Man.__init__
def _init(s, *a, **k): _i(s, *a, **k); LAST['man'] = s
human.Man.__init__ = _init; _r = monkey.Rig.__init__
def _rinit(s, *a, **k): _r(s, *a, **k); LAST['rig'] = s
monkey.Rig.__init__ = _rinit
H, HAIRS = [], [] # (detailed mesh, what is known of it), hair
keep_ = bpy.data.collections
def grab(group, mod, look, pose, at=None):
    """Build one group and keep it as plain meshes, high and light."""
    M = importlib.import_module(mod); M.FP = True; hook(M); got = []
    if H: # a second group: fresh() would wipe the first one, so it is stored on disk between
        store()
    M.build(look, pose); extra = SP.get('extra'); extra and extra(globals()); bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    for o in list(parts.OBJ):
        if o.name.split('.')[0] in SP.get('drop', ()) or o.data.materials and o.data.materials[0].name.split('.')[0] in SP.get('dropmat', ()): continue
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); off = [m for m in o.modifiers if m.type in ('BEVEL', 'SUBSURF')]; bare = me
        if off and len(o.data.polygons) < 400:
            vis = [(m, m.show_viewport) for m in off]; [setattr(m, 'show_viewport', False) for m in off]; bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); bare = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bare.transform(o.matrix_world); [setattr(m, 'show_viewport', v) for m, v in vis]; bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
        if SP.get('tall', 1) != 1: [q.transform(Matrix.Diagonal((1, 1, SP['tall'], 1))) for q in {id(me): me, id(bare): bare}.values()] # drawn flat for the map, as tall here as it always stood in first person
        if o['mirror'] if 'mirror' in o else False:
            for q in {id(me): me, id(bare): bare}.values(): bm = bmesh.new(); bm.from_mesh(q); g = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])['geom']; [setattr(v.co, 'y', -v.co.y) for v in g if isinstance(v, bmesh.types.BMVert)]; bmesh.ops.reverse_faces(bm, faces=[f for f in g if isinstance(f, bmesh.types.BMFace)]); bm.to_mesh(q); bm.free()
        if at:
            for q in {id(me): me, id(bare): bare}.values(): q.transform(Matrix.Translation(at))
        if SP.get('flip'):
            for q in {id(me): me, id(bare): bare}.values(): q.transform(Matrix.Scale(-1, 4, (0, 1, 0))); q.flip_normals()
        for p in me.polygons: p.use_smooth = True
        o['smooth'] and me.set_sharp_from_angle(angle=math.radians(50)); o['smooth'] or name_smooth(o, me)
        h = bpy.data.objects.new('h', me); bpy.context.collection.objects.link(h); got.append(dict(h=h, bare=bare, name=o.name.split('.')[0], leg=TAG.get(o.name), grid=tuple(o['grid']) if 'grid' in o else None, group=group, mat=o.data.materials[0].name if o.data.materials else ''))
    for o in bpy.context.collection.objects:
        if o.type == 'CURVES' and all(h['o'] is not o for h in HAIRS): HAIRS.append(dict(o=o, group=group))
    H.extend(got)
def name_smooth(o, me):
    if o.name.split('.')[0] in ('box', 'loft', 'prism', 'plate', 'star', 'boulder'):
        for p in me.polygons: p.use_smooth = False
def store():
    """parts.reset() empties the file, so from the second group on it only forgets its lists."""
    def soft(): parts.OBJ.clear(); parts._part[0] = 'hull'; real.HAIR.clear(); [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name.split('.')[0] != 'h' and o.type != 'CURVES']
    for q in list(sys.modules.values()):
        if getattr(q, 'fresh', None) and getattr(q, '__file__', None): q.fresh = soft
for g_ in SP['groups']: grab(*g_)
NAMES = [g_[0] for g_ in SP['groups']]
def middle(q): v = q['h'].data.vertices; return sum((p.co for p in v), V()) / max(1, len(v))
if SP.get('split'): # rotors, wheels, arms: what turns on its own gets a mesh of its own
    for q in H: q['group'] = SP['split'](q['name'], middle(q), q) or q['group']; q['group'] in NAMES or NAMES.append(q['group'])
if SP.get('legs'): # legs built without foes.leg: hip, knee, foot
    for q in H:
        c = middle(q); P = min(SP['legs'], key=lambda P: (P[2] - c).length + (P[1] - c).length)
        if q['name'] == 'leg' or c.z < 0.3 and (P[2] - c).length < 0.8: q['leg'] = P
for o in parts.OBJ: o.hide_render = True
say('objects', len(H), 'hair', len(HAIRS), 'faces', sum(len(q['h'].data.polygons) for q in H))
# ------------------------------------------------------------------ 2. the light copy
co = np.concatenate([np.array([v.co for v in q['h'].data.vertices]) for q in H]); lo_, hi_ = co.min(0), co.max(0); SPAN = float(np.linalg.norm(hi_ - lo_)); tot = sum(area(q['h'].data) for q in H)
def small(q):
    b = np.array([v.co for v in q['h'].data.vertices]); d = float(np.linalg.norm(b.max(0) - b.min(0))); return q['name'] in ('bolts', 'fence') or d < SPAN * SP.get('tiny', 0.016)
LOW = [q for q in H if not small(q)]; LV = [q for q in LOW if q['grid']]; OT = [q for q in LOW if not q['grid']]
nleaf = sum(len(q['h'].data.polygons) // (q['grid'][0] * q['grid'][1]) for q in LV); per = min(16, max(4, int(BUD * 0.55 / max(1, nleaf)))); BL = BUD - nleaf * (16 if per >= 16 else 8 if per >= 8 else 6 if per >= 6 else 4)
wt = [max(area(q['h'].data), 1e-4) ** 0.72 for q in OT]; S = sum(wt) or 1; T_ = []
for q in LV: # a leaf = a strip of a few quads along its rib
    nl, nw = q['grid']; me = q['h'].data; n = len(me.vertices) // ((nl + 1) * (nw + 1)); C = np.array([v.co for v in me.vertices]).reshape(n, nl + 1, nw + 1, 3); R_ = (0, max(1, nl // 4), nl * 5 // 9, nl * 8 // 9, nl) if per >= 8 else (0, nl // 3, 2 * nl // 3, nl) if per >= 6 else (0, nl // 2, nl); W_ = (0, nw // 2, nw) if per >= 16 else (0, nw); C = C[:, R_][:, :, W_]; r, w = len(R_), len(W_); vs = C.reshape(-1, 3).tolist(); fs = [(i * r * w + a * w + b, i * r * w + a * w + b + 1, i * r * w + (a + 1) * w + b + 1, i * r * w + (a + 1) * w + b) for i in range(n) for a in range(r - 1) for b in range(w - 1)]
    m2 = bpy.data.meshes.new('l'); m2.from_pydata(vs, [], fs); l = bpy.data.objects.new('l', m2); bpy.context.collection.objects.link(l); q['l'] = l
for q, w in zip(OT, wt):
    me = q['bare'].copy(); l = bpy.data.objects.new('l', me); bpy.context.collection.objects.link(l); n = tris_of(me); want = max(SP.get('least', 8), BL * 1.5 * w / S * SP.get('care', lambda q: 1)(q)); want = 1500 if 'face' in me.uv_layers else 70 if q['name'] == 'eyeball' else want # (a face needs its corners)
    if SP.get('whole', lambda q: False)(q): # cut plates keep their outline: only what lies in one plane is joined
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(SP.get('flat', 5)), verts=bm.verts[:], edges=bm.edges[:]); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free(); want = 1e9
    if n > want: d = l.modifiers.new('d', 'DECIMATE'); d.ratio = want / n; d.use_collapse_triangulate = True; sel(l); bpy.ops.object.modifier_apply(modifier='d')
    q['l'] = l
def nearest(tree, P): r = [tree.find_nearest(V(p)) for p in P]; return np.array([tuple(q[1]) for q in r]), [q[2] for q in r]
def bvh(obs):
    vs, fs, n = [], [], 0
    for o in obs: vs += [tuple(v.co) for v in o.data.vertices]; fs += [tuple(i + n for i in p.vertices) for p in o.data.polygons]; n = len(vs)
    return BVHTree.FromPolygons(vs, fs)
def ribbons(h, base, pick=None, wide=None, long=1.0, tuft=False):
    """Hairs as little flat blades lying along the skin: thin ones to paint from, a few broad ones that stay on the light copy."""
    wide = wide or h.get('wide', 0.012); d = h.data; n = len(d.curves); m = d.curves[0].points_length; P = np.empty(n * m * 3, np.float32); d.attributes['position'].data.foreach_get('vector', P); P = P.reshape(n, m, 3); C = np.empty(n * 4, np.float32); d.attributes['hue'].data.foreach_get('color', C); C = C.reshape(n, 4)
    if pick is not None: P, C = P[pick], C[pick]; n = len(P)
    if tuft: P = P[:, [0, m // 2, m - 1]]; m = 3
    P = P[:, :1] + (P - P[:, :1]) * long; N, fi = nearest(base, P[:, 0]); D = P[:, -1] - P[:, 0]; S = np.cross(D, N); S /= np.linalg.norm(S, axis=1, keepdims=True) + 1e-9; w = np.linspace(1, 0.12, m)[None, :, None] * wide / 2; A = P - S[:, None] * w; B = P + S[:, None] * w; Q = np.stack([A, B], 2).reshape(-1, 3)
    f = [(i * 2 * m + 2 * k, i * 2 * m + 2 * k + 1, i * 2 * m + 2 * k + 3, i * 2 * m + 2 * k + 2) for i in range(n) for k in range(m - 1)]; me = bpy.data.meshes.new('hair'); me.from_pydata(Q.tolist(), [], f); me.update(); o = bpy.data.objects.new('h', me); bpy.context.collection.objects.link(o)
    a = me.color_attributes.new('hue', 'FLOAT_COLOR', 'POINT'); g = np.repeat(np.linspace(0.55, 1.18, m)[None, :, None], 2, 2).reshape(1, -1, 1); a.data.foreach_set('color', np.concatenate([np.clip(C[:, None, :3] * g, 0, 1), np.ones((n, 2 * m, 1))], 2).astype(np.float32).ravel()); return o, fi, m, P[:, 0]
for h in HAIRS:
    n = len(h['o'].data.curves); base = bvh([q['h'] for q in H if q['group'] == h['group'] and q['name'] != 'hair']); o, _, _, _ = ribbons(h['o'], base, None if n < 45000 else np.sort(np.random.default_rng(1).choice(n, 45000, replace=False))); o.data.materials.append(h['o'].data.materials[0]); h['o'].hide_render = True; h['kind'] = h['o'].name.split('.')[0]; h['n'] = n; H.append(dict(h=o, name='hair', group=h['group'], leg=None, grid=None))
T = bvh([q['l'] for q in LOW]); D = []
for i in range(36): z = 1 - 2 * (i + .5) / 36; a = i * 2.39996; r = math.sqrt(1 - z * z); D.append(V((r * math.cos(a), r * math.sin(a), z)))
D = [d for d in D if d.z > SP.get('under', -0.5)]; cut = 0
for q in OT:
    l = q['l']; bm = bmesh.new(); bm.from_mesh(l.data); bad = []
    for f in bm.faces:
        c = f.calc_center_median(); n = f.normal; seen = False
        if SP['kind'] == 'tower' and max(v.co.z for v in f.verts) < -0.02: bad.append(f); continue # under the ground
        m = max(e.calc_length() for e in f.edges); W3 = [v.co for v in f.verts]; k_ = min(7, int(m / 0.16)); more = [W3[0] * (i / k_) + W3[t] * (j / k_) + W3[t + 1] * (1 - (i + j) / k_) for t in range(1, len(W3) - 1) for i in range(1, k_) for j in range(1, k_ - i)] if k_ > 2 else [] # a long face can show between the things in front of it
        for p in [c] + [c.lerp(v.co, 0.85) for v in f.verts] + more:
            for d in D:
                if d.dot(n) > 0.05 and T.ray_cast(p + n * 0.006, d, 14)[0] is None: seen = True; break
            if seen: break
        seen or bad.append(f)
    cut += len(bad); bmesh.ops.delete(bm, geom=bad, context='FACES'); bm.to_mesh(l.data); bm.free()
LOW = [q for q in LOW if len(q['l'].data.polygons)]
# ------------------------------------------------------------------ 3. size, and the walking marks in the game's own metres (forward x, up y, right z)
SC, OFF = SP['fit'](lo_, hi_, co); G = lambda p: V(((p[0] - OFF.x) * SC, (p[2] - OFF.z) * SC, -(p[1] - OFF.y) * SC)); KIND = SP['kind']; rig, JOINT = None, None
if KIND == 'walker': # legs with a hip, a knee and an ankle (trooper3d.ts)
    JOINT = SP['joints'](LAST); g = lambda p: [round(float(c), 4) for c in G(p)]; rig = {n: [g(JOINT[-1][i]), g(JOINT[1][i])] for i, n in enumerate('HKA')}; sole = lo_[2]
    rig.update(fd=[[1, 0, 0]] * 2, fu=[[0, 1, 0]] * 2, ha=round((JOINT[1][2].z - OFF.z) * SC, 4), ball=round(0.38 * SC, 4), heel=round(0.14 * SC, 4), twist=0.05, lean=SP.get('lean', 0.05), eye=g(SP.get('eye', (0.62, 0, 2.95))))
    ln = min((JOINT[k][1] - JOINT[k][0]).length + (JOINT[k][2] - JOINT[k][1]).length for k in (1, -1)) * SC; rig['drop'] = round(min(0.09, max(-0.04, rig['H'][0][1] - (math.sqrt(max(0.01, ln * ln - 0.16)) + rig['ha'] + 0.056))), 4); HZ = JOINT[1][0].z
def seg(p, a, b): d = b - a; t = max(0, min(1, (p - a).dot(d) / d.length_squared)); return (p - a - d * t).length, t
STAY = ('pack', 'packbag', 'roll', 'cape', 'shield', 'strand', 'hat', 'tail', 'glove', 'hand', 'helm', 'helmet', 'head', 'hood', 'blason', 'quiver'); LEGS = {}; ARMS = LAST['man'].arm if SP.get('arms') else None
if ARMS: # shoulder, elbow, hand and what it holds: bent by the game (giant.ts)
    if SP.get('flip'): ARMS = {-k: tuple(V((p.x, -p.y, p.z)) for p in P) for k, P in ARMS.items()}
    rig['arm'] = dict(S=[g(ARMS[-1][0]), g(ARMS[1][0])], E=[g(ARMS[-1][1]), g(ARMS[1][1])], W=[g(ARMS[-1][2]), g(ARMS[1][2])], a=[0, 0])
def arm(p, q):
    nm = q['name']; k = 1 if p.y > 0 else -1; S_, E_, W_ = ARMS[k]; d1, t1 = seg(p, S_, E_); d2, t2 = seg(p, E_, W_)
    if q.get('held') is None: c = middle(q); q['held'] = c.x > max(ARMS[1][2].x, ARMS[-1][2].x) - 0.05 and c.z > HZ - 0.2 or nm in ('glove', 'hand')
    if q['held']: return (1, 1, 0, -1.0 * k)
    if nm in ('suit', 'limb', 'blob') and min(d1, d2) < SP.get('armr', 0.34) and abs(p.y) > abs(S_.y) - 0.22: return (min(1, max(0, (t1 - 0.05) / 0.4)) if d1 <= d2 else 1.0, 0.0 if d1 < d2 else min(1, max(0, (t2 + 0.02) / 0.2)), 0, -1.0 * k)
    return None
for q in LOW:
    if q['leg'] and id(q['leg']) not in LEGS: LEGS[id(q['leg'])] = q['leg']
ph_ = {}
for a, P in LEGS.items(): X = sorted({round(Q[0].x, 3) for Q in LEGS.values()}, reverse=True); i = X.index(round(P[0].x, 3)); ph_[a] = 1.0001 + ((0.0 if (i % 2 == 0) == (P[0].y < 0) else 0.5) + i * 0.04) % 1
def mark(p, q):
    """One corner: (_ASK) or (_RIG, _RIGB)."""
    if rig:
        nm = q['name']
        if ARMS:
            r = arm(p, q)
            if r: return r, (0, 0, 0, 0)
        if nm in STAY or p.z > HZ + 0.06: return (0, 0, 0, 0), (0, 0, 0, 0)
        k = min((1, -1), key=lambda s: min(seg(p, JOINT[s][0], JOINT[s][1])[0], seg(p, JOINT[s][1], JOINT[s][2])[0])); h_, kn, an = JOINT[k]; dt, tt = seg(p, h_, kn); ds, ts = seg(p, kn, an)
        if nm == 'leaf' and q['mat'] not in ('boot',): u = min(1, max(0, (HZ - p.z) / 0.5)); return (0.55 * u, 0, 0, -0.5 * (1 if p.y > 0 else -1)) if u > 0.02 else (0, 0, 0, 0), (0, 0, 0, 0) # coat tails swing half as far
        if min(dt, ds) > SP.get('thick', 0.36) and p.z > 0.5: return (0, 0, 0, 0), (0, 0, 0, 0)
        foot = 1 - min(1, max(0, (p.z - lo_[2] - SP.get('shoe', 0.17)) / 0.12)); u = (p - kn).dot((an - h_).normalized()) / 0.14; sh = min(1, max(0, u * 0.5 + 0.5)); up = min(1, max(0, (HZ + 0.04 - p.z) / 0.30)); return ((1 - sh) * (1 - foot) * up, sh * (1 - foot), foot, -0.5 * k) if up > 0.02 or sh > 0 else (0, 0, 0, 0), (0, 0, 0, 0)
    P = q['leg']
    if P: # an insect's leg: turns at the hip, folds at the knee
        j = max(range(1, len(P) - 1), key=lambda i: P[i].z); ds = [seg(p, P[i], P[i + 1])[0] for i in range(len(P) - 1)]; i = int(np.argmin(ds)); return (*G(P[0]), ph_[id(P)]), (*G(P[j]), 1.0 if i >= j else 0.0)
    w = SP.get('wing')
    if w and w(p, q): r = SP['root']; return (*G((r[0], r[1] if p.y > 0 else -r[1], r[2])), -2.0 if p.y < 0 else -1.0), (0, 0, 0, 0)
    return (0, 0, 0, 0), (0, 0, 0, 0)
RIGGED = KIND in ('walker', 'bug')
def put(me, A, B):
    for n, X in (('_ASK', A),) if rig else (('_RIG', A), ('_RIGB', B)): a = me.attributes.new(n, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.array(X, np.float32).ravel())
for q in LOW:
    me = q['l'].data
    if RIGGED: Z = [mark(v.co, q) for v in me.vertices]; put(me, [z[0] for z in Z], [z[1] for z in Z])
    for p in me.polygons: p.use_smooth = True
    a = me.attributes.new('grp', 'INT', 'FACE'); a.data.foreach_set('value', [NAMES.index(q['group'])] * len(me.polygons)); a = me.attributes.new('hard', 'INT', 'FACE'); a.data.foreach_set('value', [int(bool(q['grid']))] * len(me.polygons)); a = me.attributes.new('fine', 'INT', 'FACE'); a.data.foreach_set('value', [1 if 'face' in me.uv_layers else 2 if q['name'] == 'eyeball' else 3 if SP.get('care', lambda q: 1)(q) > 1 else 0] * len(me.polygons))
names = NAMES; sel(*[q['l'] for q in LOW]); bpy.ops.object.join(); low = bpy.context.view_layer.objects.active; me = low.data
FU = None
if 'face' in me.uv_layers: FU = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['face'].data.foreach_get('uv', FU); FU = FU.reshape(-1, 2); FC = np.array((0.872, 0.483)); FR = FU - FC; FU = FC + FR * (1 + 1.1 * np.exp(-(FR ** 2).sum(1, keepdims=True) / 0.105 ** 2)) # the face itself twice as fine as the neck and the hair
while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
me.set_sharp_from_angle(angle=math.radians(SP.get('sharp', 62))); me.uv_layers.new(name='UVMap'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0015, area_weight=0.3)
if FU is not None: # a face keeps its own unfolding, and gets finer paint than the clothes
    bpy.ops.object.mode_set(mode='OBJECT'); me = low.data; fine = np.empty(len(me.polygons), np.int32); me.attributes['fine'].data.foreach_get('value', fine); ul = me.uv_layers['UVMap']; U = np.empty(len(me.loops) * 2, np.float32); ul.data.foreach_get('uv', U); U = U.reshape(-1, 2); lf = np.repeat(fine, [len(p.loop_indices) for p in me.polygons])
    def ua(W, on): return sum(abs(sum(W[a][0] * W[b][1] - W[b][0] * W[a][1] for a, b in zip(p.loop_indices, list(p.loop_indices)[1:] + [p.loop_indices[0]]))) / 2 for p in me.polygons if fine[p.index] == on)
    ar = lambda on: sum(p.area for p in me.polygons if fine[p.index] == on); k = math.sqrt(ua(U, 0) / ar(0)); f1 = SP.get('finer', 2.7) * k * math.sqrt(ar(1) / ua(FU, 1)); U[lf == 1] = FU[lf == 1] * f1 + 2.0
    for on, z in ((2, 5.0),): U[lf == on] = U[lf == on] * z + 5.0
    ul.data.foreach_set('uv', U.ravel()); me.update(); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, margin=SP.get('gap', 0.0025), shape_method=SP.get('packing', 'AABB')); bpy.ops.object.mode_set(mode='OBJECT'); say('light copy', tris_of(me), 'faces; buried', cut)
# ------------------------------------------------------------------ 4. paint: colour as it is, closed-in places darker, relief, how rough and metallic, what shines
def src_of(nt, s): return s.links[0].from_socket if s.links else s.default_value
for m in bpy.data.materials:
    nt = m.node_tree
    if not nt: continue
    b = next((x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'), None); o = next((x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL'), None); em = next((x for x in nt.nodes if x.type == 'EMISSION'), None)
    if not o: continue
    for x in nt.nodes: # hair has no root and tip once it is a mesh
        if x.type == 'MAP_RANGE' and x.inputs[0].links and x.inputs[0].links[0].from_node.type == 'HAIR_INFO': nt.links.remove(x.inputs[0].links[0]); x.inputs[0].default_value = 0.62
        if x.type == 'AMBIENT_OCCLUSION': x.samples = 4
        if x.type == 'BEVEL': x.samples = 3
    keep = o.inputs[0].links[0].from_socket if o.inputs[0].links else None; shine = 'glow' in m; col = src_of(nt, em.inputs[0]) if shine and em else src_of(nt, b.inputs['Base Color']) if b else (0.5, 0.5, 0.5, 1); ro = src_of(nt, b.inputs['Roughness']) if b else 0.6; mt = src_of(nt, b.inputs['Metallic']) if b else 0.0
    def put_(v, sock):
        if hasattr(v, 'links') or hasattr(v, 'is_output'): nt.links.new(v, sock)
        else: sock.default_value = v if hasattr(sock.default_value, '__len__') or not hasattr(v, '__len__') else v[0]
    es = b.inputs['Emission Strength'] if b else None; part = not shine and b and (es.links or es.default_value > 0.01); e1 = nt.nodes.new('ShaderNodeEmission'); e2 = nt.nodes.new('ShaderNodeEmission'); cc = nt.nodes.new('ShaderNodeCombineColor')
    if part: # fire in cracks, painted light: its own colour where it shines
        cl = nt.nodes.new('ShaderNodeClamp'); put_(src_of(nt, es), cl.inputs[0]); mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; nt.links.new(cl.outputs[0], mx.inputs[0]); put_(col, mx.inputs[6]); put_(src_of(nt, b.inputs['Emission Color']), mx.inputs[7]); nt.links.new(mx.outputs[2], e1.inputs[0]); nt.links.new(cl.outputs[0], cc.inputs[0])
    else: put_(col, e1.inputs[0]); cc.inputs[0].default_value = 1.0 if shine else 0.0
    put_(ro, cc.inputs[1]); put_(mt, cc.inputs[2]); nt.links.new(cc.outputs[0], e2.inputs[0]); m['swap'] = True; m['e'] = (e1.name, e2.name)
    if keep: m['keepn'], m['keeps'] = keep.node.name, keep.name
def wear(which):
    for m in bpy.data.materials:
        if 'swap' not in m: continue
        n, l = m.node_tree.nodes, m.node_tree.links; o = next(x for x in n if x.type == 'OUTPUT_MATERIAL'); s = n[m['e'][which]].outputs[0] if which is not None else n[m['keepn']].outputs[m['keeps']]; l.new(s, o.inputs[0])
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.use_denoising = False; sc.view_settings.view_transform = 'Standard'; sc.world = sc.world or bpy.data.worlds.new('w'); sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('THREADS', 1)); sc.world.light_settings.distance = SPAN * 0.12
pm = bpy.data.materials.new('solid'); pm.use_nodes = True; tn_ = pm.node_tree.nodes.new('ShaderNodeTexImage'); pm.node_tree.nodes.active = tn_; me.materials.clear(); me.materials.append(pm)
for p in me.polygons: p.material_index = 0
LG = []
for i, g in enumerate(names): # one light mesh per moving group, all in one picture
    c = low.copy(); c.data = me.copy(); c.name = g; bpy.context.collection.objects.link(c); bm = bmesh.new(); bm.from_mesh(c.data); L_ = bm.faces.layers.int['grp']; bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[L_] != i], context='FACES'); bm.to_mesh(c.data); bm.free(); LG.append(c)
bpy.data.objects.remove(low); EX = SP.get('cage', 0.10 if any(h['kind'] == 'fur' for h in HAIRS) else 0.06)
if len(H) > 300 and not HAIRS: # hundreds of small parts: one mesh per group is painted from many times faster
    for g in names:
        hs = [q['h'] for q in H if q['group'] == g]; sel(*hs); bpy.ops.object.join(); j = bpy.context.view_layer.objects.active; H = [q for q in H if q['group'] != g] + [dict(h=j, name='all', group=g, leg=None, grid=None)]
def bake(kind, tex, cs, spp, only=lambda q: True):
    out_ = np.zeros((tex, tex, 4), np.float32); sc.cycles.samples = spp
    for i, (g, c) in enumerate(zip(names, LG)):
        hs = [q['h'] for q in H if q['group'] == g and only(q)]
        if not hs or not len(c.data.polygons): continue
        for o in bpy.data.objects:
            if o.type in ('MESH', 'CURVES'): o.hide_render = not (o is c or any(o is h for h in hs))
        im = bpy.data.images.new('b', tex, tex, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color' if cs == 'Non-Color' else 'Linear Rec.709'; tn_.image = im; sel(*hs, c); bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=EX, max_ray_distance=EX * 3.2, margin=0, use_clear=True); a = np.empty(tex * tex * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(tex, tex, 4); w = a[..., 3] > 0.5; out_[w] = a[w]; bpy.data.images.remove(im)
    say('baked', kind, tex, cs, round(float((out_[..., 3] > .5).mean()), 3)); return out_
def spread(a):
    """Fill what no corner uses with its nearest neighbour, so that smaller copies of the picture don't bleed."""
    w = a[..., 3] > 0.5; i = nd.distance_transform_edt(~w, return_distances=False, return_indices=True); return a[i[0], i[1]][..., :3]
s2l = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4); l2s = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)
wear(0); C = l2s(np.clip(spread(bake('EMIT', TEX, 'col', SPP)), 0, 1)); wear(1); K = spread(bake('EMIT', TEX // 4, 'Non-Color', SPP)); wear(None); A = spread(bake('AO', TEX // 2, 'Non-Color', 10)); furry = any(h['kind'] == 'fur' for h in HAIRS); N = spread(bake('NORMAL', TEX // 2, 'Non-Color', SPP, (lambda q: True) if furry else (lambda q: q['name'] != 'hair')))
from PIL import Image
up2 = lambda a, k: np.repeat(np.repeat(a, k, 0), k, 1); A = nd.zoom(nd.gaussian_filter(A[..., 0], 1.0), 2, order=1)[..., None]; E = nd.zoom(K[..., 0], 4, order=1)[..., None]; E = np.clip(E, 0, 1); g_ = lambda a, s: np.stack([nd.gaussian_filter(a[..., j], s) for j in range(3)], -1); flat = SP.get('soft', 0.46); C0 = C; C = C * (E + (1 - E) * (flat + (1.04 - flat) * A)); C = np.clip(C + 0.28 * (C - g_(C, 1.2)), 0, 1); gr = C.mean(-1, keepdims=True); C = np.clip(gr + (C - gr) * SP.get('vivid', 1.08), 0, 1) * SP.get('bright', 1.0)
png = lambda a, n: Image.fromarray((np.clip(a[::-1], 0, 1) * 255 + .5).astype(np.uint8)).save(f'{out}/{key}_{n}.png')
png(C, 'col'); png(N, 'nrm'); png(np.stack([np.ones_like(K[..., 1]), np.clip(K[..., 1], 0.12, 1), np.clip(K[..., 2], 0, 1)], -1), 'orm'); SHINE = float(E.max()) > 0.3
if SHINE: e_ = C0[::4, ::4] * np.clip(K[..., :1] * 1.15 - 0.1, 0, 1); png(e_, 'emi')
# ------------------------------------------------------------------ 5. a few hundred tufts that stand off the fur, coloured like the hair under them
for h in HAIRS:
    if h['kind'] not in ('fur', 'strand') or KIND == 'bug': continue # (a bug's bristles are only painted: loose blades would not follow its legs)
    i = names.index(h['group']); c = LG[i]; n = h['n']; most = h['o'].get('tufts', 1e9) and SP.get('tufts', 1100) if h['kind'] == 'fur' else int(min(260, n // 6, h['o'].get('tufts', 260)))
    if not most: continue
    rr = np.random.default_rng(5); pick = np.sort(rr.choice(n, min(n, most), replace=False)); o, fi, m, root = ribbons(h['o'], bvh([c]), pick, 0.060 if h['kind'] == 'fur' else 0.022 if 'tufts' in h['o'] else 0.045, 1.12, True); mc = c.data; uv = mc.uv_layers['UVMap'].data; at = [np.mean([uv[l].uv[:] for l in mc.polygons[f].loop_indices], 0) for f in fi]
    o.data.uv_layers.new(name='UVMap'); u = o.data.uv_layers['UVMap']; o.data.color_attributes.remove(o.data.color_attributes['hue']); o.data.materials.append(pm); per_ = (m - 1) * 4; u.data.foreach_set('uv', np.repeat(np.array(at, np.float32), per_, 0).ravel())
    if RIGGED: Z = [mark(V(p), dict(name='tail' if h['kind'] == 'strand' else 'fur', leg=None, mat='')) for p in root]; put(o.data, np.repeat(np.array([z[0] for z in Z]), 2 * m, 0), np.repeat(np.array([z[1] for z in Z]), 2 * m, 0))
    for p in o.data.polygons: p.use_smooth = True
    sel(o, c); bpy.ops.object.join(); LG[i] = bpy.context.view_layer.objects.active
obs, total = [], 0
for g, c in zip(names, LG):
    if not len(c.data.polygons): continue
    if FU is not None: # a face keeps most of its corners in the light version too
        fv = np.ones(len(c.data.vertices)); [fv.__setitem__(list(p.vertices), 0.06) for p in c.data.polygons if c.data.attributes['fine'].data[p.index].value]; vg = c.vertex_groups.new(name='far'); [vg.add(np.nonzero(fv == w)[0].tolist(), float(w), 'REPLACE') for w in (1.0, 0.06)]
    elif SP.get('care'): fv = np.ones(len(c.data.vertices)); [fv.__setitem__(list(p.vertices), 0.3) for p in c.data.polygons if c.data.attributes['fine'].data[p.index].value]; vg = c.vertex_groups.new(name='far'); [vg.add(np.nonzero(fv == w)[0].tolist(), float(w), 'REPLACE') for w in (1.0, 0.3)] # what is looked at first keeps more corners
    for n in ('grp', 'hard', 'fine'):
        if n in c.data.attributes: c.data.attributes.remove(c.data.attributes[n])
    pv = V(SP['pivot'][g]) if g in SP.get('pivot', {}) else OFF; c.data.transform(Matrix.Translation(-pv)); c.data.transform(Matrix.Scale(SC, 4)); c.location = (pv - OFF) * SC; c.name = g; total += tris_of(c.data); l = c.copy(); l.data = c.data.copy(); l.name = 'lo_' + g; bpy.context.collection.objects.link(l); t_ = tris_of(c.data)
    if SP.get('rim'): # the far copy loses the thin side walls of its plates first: their outlines stay whole
        bm = bmesh.new(); bm.from_mesh(l.data); Lr = bm.faces.layers.int['rim']; bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[Lr]], context='FACES'); bm.to_mesh(l.data); bm.free(); say('without rims', t_, tris_of(l.data)); t_ = tris_of(l.data)
    for x in (c, l):
        if 'rim' in x.data.attributes: x.data.attributes.remove(x.data.attributes['rim'])
    d = l.modifiers.new('d', 'DECIMATE'); d.ratio = SP.get('far', 0.34 if FU is None else (0.38 * (t_ - 1640) + 1450) / t_); d.vertex_group = 'far' if FU is not None or SP.get('care') else ''; sel(l); bpy.ops.object.modifier_apply(modifier='d'); obs += [c, l]
if rig: obs[0]['rig'] = json.loads(json.dumps(rig, default=float))
nodes = SP.get('nodes') and SP['nodes'](G, SC, OFF); 
for n, p in (nodes or {}).items(): e = bpy.data.objects.new(n, None); e.location = ((V(p) - OFF) * SC); bpy.context.collection.objects.link(e); obs.append(e)
nt = pm.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 0.7
def tex(n, cs): im = bpy.data.images.load(f'{out}/{key}_{n}.png'); im.colorspace_settings.name = cs; t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; return t
nt.links.new(tex('col', 'sRGB').outputs[0], b.inputs['Base Color']); nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tex('nrm', 'Non-Color').outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal']); s = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(tex('orm', 'Non-Color').outputs[0], s.inputs[0]); nt.links.new(s.outputs[1], b.inputs['Roughness']); nt.links.new(s.outputs[2], b.inputs['Metallic'])
if SHINE: nt.links.new(tex('emi', 'sRGB').outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = SP.get('shine', 1.6)
nt.nodes.remove(tn_); pm.use_backface_culling = not (LV or HAIRS or SP.get('both')); sel(*obs[::-1]); f = f'{out}/raw_{key}.glb'; bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', use_selection=True, export_yup=True, export_attributes=True, export_extras=True, export_image_format='AUTO'); bb = [((V(c) - OFF) * SC) for c in (lo_, hi_)]; print('GLB', key, total, 'tris', os.path.getsize(f) // 1024, 'KB', 'size', ' '.join(f'{v:.2f}' for v in (bb[0].x, bb[1].x, bb[0].z, bb[1].z, -bb[1].y, -bb[0].y)), 'scale', round(SC, 3))
