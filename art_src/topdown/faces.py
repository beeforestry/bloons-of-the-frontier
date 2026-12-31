"""Real-looking heads for the troops who show their face in first person: skin, eyes, brows, hair and beards.
The two men in heads.npz are shaped from the MakeHuman base body and its targets (CC0 1.0, makehumancommunity.org); see heads_shape.py. Everything on them is painted here. Units there: tenths of a metre, y up, z forward."""
import os
from topcam import *
from parts import *
from real import *
from parts import _add
from human import strands
S = 0.176 # tenths of a metre to the models' units
_D = {}
def data():
    if not _D: _D.update(np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'heads.npz')))
    return _D
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)) if b != a else (x > a) * 1.0
bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2)
LOOK = dict( # skin, eyes, brows
    ranger=dict(skin='#ae8263', red='#a0573f', iris='#4a5f4c', brow='#2c1d12', thick=1.0, arch=0.0),
    musketeer=dict(skin='#bd8e6d', red='#b05c46', iris='#6b4526', brow='#2a1c13', thick=1.15, arch=0.03))
@cached
def skin(name):
    t = NT(name); a = t.attr('Col'); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(26, 5, 0.6), 0.45, 0.72), 0.30), a, dk(lin('#6b3a26'), 0.9)); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(60, 3, 0.6), 0.60, 0.72), 0.25), c, lin('#5a3020')); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.05), 0.25, 0.9)), 0.45), c, lin('#3a1a10'))
    return t.done(c, t.math('ADD', 0.44, t.math('MULTIPLY', t.noise(30, 3), 0.16)), 0, [(t.voro(150), 0.25, 0.0025), (t.noise(45, 5, 0.65), 0.30, 0.005)], sss=0.12)
@cached
def eyeball(name): t = NT(name); return t.done(t.attr('Col'), 0.08, 0, (), coat=1.0)
def paint(me, C, name='Col'): a = me.color_attributes.get(name) or me.color_attributes.new(name, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([C, np.ones((len(C), 1))], 1).astype(np.float32).ravel())
def hair_line(z): return np.interp(z, (-0.9, -0.3, 0.15, 0.25, 0.60, 0.66, 0.80, 0.86, 1.02, 1.18, 1.32), (7.20, 7.15, 7.45, 7.70, 7.85, 7.80, 7.80, 8.32, 8.50, 8.76, 8.82))
def face(m, who, hair_=None, beard=None, style='full', tufts=0):
    """m = the Man; who = 'ranger' or 'musketeer'; style = 'full' beard, 'goatee' with a curled moustache, or 'stubble'; tufts = locks that stand off the light copy."""
    d = data(); L = dict(LOOK[who]); bh = hair_ or L['brow']; L['brow'] = '#' + ''.join('%02x' % int(int(bh[i:i + 2], 16) * 0.72) for i in (1, 3, 5)); W = lambda p: np.stack([(p[:, 2] - 0.42) * S, p[:, 0] * S, (p[:, 1] - 0.12) * S + 0.01], 1) + np.array(m.hd)
    v = d[who + '_v'] / 3000.0; me = bpy.data.meshes.new('head'); me.from_pydata(v.tolist(), [], [list(dict.fromkeys(q)) for q in d['f'].tolist()]); n = len(v)
    uv = me.uv_layers.new(name='face'); k = 0; U = d['uv'] / 65535.0
    for p, q, u in zip(me.polygons, d['f'], U):
        s = {int(a): b for a, b in zip(q[::-1], u[::-1])}
        for l in p.loop_indices: uv.data[l].uv = s[me.loops[l].vertex_index]
    for a in ('lipu', 'lipl', 'nose', 'cheek', 'bag', 'ear'): me.attributes.new(a, 'FLOAT', 'POINT').data.foreach_set('value', (d[a] / 255.0).astype(np.float32))
    me.attributes.new('ref', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', (d['ref'] / 3000.0).astype(np.float32).ravel())
    o = bpy.data.objects.new('head', me); bpy.context.collection.objects.link(o); q = o.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = 2; bpy.context.view_layer.update(); hi = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()), preserve_all_data_layers=True, depsgraph=bpy.context.evaluated_depsgraph_get()); bpy.data.objects.remove(o)
    n = len(hi.vertices); get = lambda a, w=1: (lambda b: (hi.attributes[a].data.foreach_get('vector' if w == 3 else 'value', b), b.reshape(n, w) if w > 1 else b)[1])(np.empty(n * w, np.float32)); R = get('ref', 3).astype(float); x, y, z = R.T; y = y + 8.0; ax = abs(x); Z = {a: get(a).astype(float) for a in ('lipu', 'lipl', 'nose', 'cheek', 'bag', 'ear')}
    P = np.empty(n * 3, np.float32); hi.vertices.foreach_get('co', P); P = P.reshape(n, 3).astype(float); NO = np.empty(n * 3, np.float32); hi.vertices.foreach_get('normal', NO); NO = NO.reshape(n, 3).astype(float); rn = np.random.default_rng(7)
    # where things grow
    earm = sm(0.10, 0.3, Z['ear']) * sm(0.70, 0.76, ax); scalp = sm(-0.05, 0.07, y - hair_line(z)) * (1 - earm); lips = np.clip(sm(0.12, 0.55, Z['lipu']) + sm(0.12, 0.55, Z['lipl']), 0, 1) * sm(0.32, 0.26, ax)
    cheekline = np.interp(z, (0.5, 0.72, 0.88, 1.10, 1.30, 1.45), (7.9, 7.86, 7.66, 7.46, 7.50, 7.56)); jaw = sm(0.04, -0.06, y - cheekline) * sm(6.90, 7.02, y) * sm(0.50, 0.64, z) * (1 - earm); mouth = np.exp(-((x / 0.34) ** 2 + ((y - 7.385) / 0.085) ** 2) ** 2) # nothing grows on the lips
    tache = sm(0.46, 0.34, ax) * sm(7.44, 7.49, y + 0.25 * np.maximum(0, ax - 0.16)) * sm(7.60, 7.545, y) * sm(1.15, 1.3, z); chin = sm(0.34, 0.20, ax) * sm(7.27, 7.20, y) * sm(1.12, 1.27, z) * sm(6.92, 7.0, y); soul = sm(0.10, 0.05, ax) * sm(7.31, 7.27, y) * sm(7.15, 7.2, y) * sm(1.2, 1.3, z)
    full = np.clip(jaw * (1 - mouth) + tache, 0, 1); goat = np.clip(tache * sm(0.42, 0.34, ax) + chin + soul, 0, 1) * (1 - mouth * (1 - tache)); grow = dict(full=full, goatee=goat, stubble=full * 0)[style] * (beard is not None); shade = full * (1 - grow)
    by = 8.295 + 0.07 * sm(0.12, 0.36, ax) - 0.10 * sm(0.40, 0.66, ax) + L['arch'] * sm(0.2, 0.45, ax); brow = sm(0.038 * L['thick'], 0.008, abs(y - by) * (1 + 0.8 * sm(0.4, 0.62, ax))) * sm(0.07, 0.13, ax) * sm(0.64, 0.56, ax) * sm(0.8, 1.0, z)
    # skin
    E = d[who + '_eye'].astype(float); ec = E[:, :3] - np.array([0, 8, 0]); er = E[0, 3]; de = np.min([np.linalg.norm(P - c, axis=1) for c in ec], 0) / er; up = np.min([np.where(np.linalg.norm(P - c, axis=1) / er < 2.2, 1, 9) * 1.0 for c in ec], 0); above = np.max([np.where(np.linalg.norm(P - c, axis=1) / er < 2.0, P[:, 1] - c[1], -9) for c in ec], 0)
    c = np.tile(np.array(lin(L['skin'])[:3]), (n, 1)); mix = lambda c, h, w: c + (np.array(lin(h)[:3]) - c) * np.clip(w, 0, 1)[:, None]
    red = 0.55 * sm(0.05, 0.6, Z['nose']) + 0.40 * bump(ax, 0.48, 0.20) * bump(y, 7.78, 0.17) * sm(0.8, 1.0, z) + 0.45 * earm + 0.20 * bump(y, 7.10, 0.10) * sm(1.2, 1.4, z) * sm(0.3, 0.1, ax); c = mix(c, L['red'], red); c = mix(c, '#c79f76', 0.35 * sm(8.4, 8.6, y) * (1 - scalp)); c = mix(c, '#7c4a3a', 0.20 * sm(1.75, 1.15, de) + 0.12 * sm(0.2, 0.8, Z['bag'])); c = mix(c, '#8f4d40', 0.75 * lips); c = mix(c, '#4a1f18', 0.8 * bump(y, 7.395, 0.012) * sm(0.29, 0.26, ax) * sm(1.3, 1.4, z)); c = mix(c, '#8a5f45', 0.35 * sm(6.98, 6.85, y))
    c = mix(c, '#1a0f0a', 0.85 * sm(1.13, 1.04, de) * sm(-0.02, 0.05, above) + 0.35 * sm(1.10, 1.02, de)); c = mix(c, '#5f4a40', 0.50 * shade); c = mix(c, L['brow'], 0.78 * brow)
    # hair: the scalp and the beard swell into locks
    def locks(freq, u, w): return 0.5 + 0.5 * np.sin(freq * u + 2.2 * np.sin(3.1 * w) + 1.3 * np.sin(7.3 * w + 2 * u))
    ang = np.arctan2(x, 0.5 - z + 1e-6); lk = 0.6 * locks(26, ang * 0.55 + 0.4 * y, y) + 0.4 * locks(61, ang * 0.5 + 0.3 * y, z + y); lb = 0.6 * locks(38, x * 1.1 + 0.25 * y, y * 2) + 0.4 * locks(90, x + 0.3 * y, y * 3); hh = scalp * (hair_ is not None)
    P = P + NO * (hh * (0.09 + 0.10 * lk) * (0.55 + 0.45 * sm(0, 0.4, y - hair_line(z))) + grow * (0.035 + 0.055 * lb + 0.05 * sm(7.15, 7.0, y)) * (0.6 if style == 'goatee' else 1 - 0.45 * tache) + brow * 0.012)[:, None]; P[:, 1] -= grow * sm(7.25, 7.0, y) * (0.15 * bump(x, 0, 0.30) - 0.02)
    if style == 'full': P[:, 2] -= grow * sm(7.25, 6.95, y) * sm(1.05, 1.45, z) * 0.16; P[:, 1] -= grow * sm(7.2, 7.0, y) * sm(1.45, 1.1, z) * bump(x, 0, 0.4) * 0.07 # rounded under the chin
    HG = 1.75 # (the paint darkens what lies between the locks)
    if hair_: hcol = np.array(lin(hair_)[:3]) * HG; c = c + (hcol * (0.22 + 0.9 * lk)[:, None] - c) * (hh ** 0.7)[:, None]
    if beard: bcol = np.array(lin(beard)[:3]) * HG; c = c + (bcol * (0.40 + 1.0 * lb)[:, None] - c) * np.clip(grow * 1.15, 0, 0.96)[:, None]
    r_ = np.hypot(P[:, 0], P[:, 2] - 0.22); lim = np.interp(P[:, 1], (-1.6, -1.25, -1.0, -0.9), (0.47, 0.53, 0.72, 9.0)); k_ = np.minimum(1, lim / np.maximum(r_, 1e-6)); P[:, 0] *= k_; P[:, 2] = 0.22 + (P[:, 2] - 0.22) * k_ # the neck goes down into the collar, not out over the shoulders
    w = W(P); hi.vertices.foreach_set('co', w.astype(np.float32).ravel()); paint(hi, c); hi.materials.clear(); hi.materials.append(skin('face')); o = bpy.data.objects.new('head', hi); bpy.context.collection.objects.link(o); o['smooth'] = False; o['mirror'] = False
    for p in hi.polygons: p.use_smooth = True
    hi.update(); parts_obj(o)
    # eyes
    for j, e in enumerate(ec):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=48, radius=er * 0.985 * S); eo = _add(bm, 'eyeball', eyeball('eyes'), smooth=True); em = eo.data; co = np.array([q.co for q in em.vertices]) / (er * 0.985 * S); a = np.degrees(np.arccos(np.clip(co[:, 2], -1, 1))); th = np.arctan2(co[:, 1], co[:, 0])
        ec_ = np.tile(np.array(lin('#d8cdc2')[:3]), (len(co), 1)); mixe = lambda c, h, w: c + (np.array(lin(h)[:3]) - c) * np.clip(w, 0, 1)[:, None]; ec_ = mixe(ec_, '#a8705f', 0.5 * sm(40, 65, a)); ec_ = mixe(ec_, L['iris'], sm(31, 29, a)); ec_ = mixe(ec_, '#d0b070', 0.25 * sm(29, 16, a) * (0.5 + 0.5 * np.sin(th * 17))); ec_ = mixe(ec_, '#140d09', 0.75 * bump(a, 29.5, 3.0)); ec_ = mixe(ec_, '#050303', sm(13.5, 12, a)); g = V((-0.10, 0.17, 1)).normalized(); ec_ = mixe(ec_, '#ffffff', sm(6.5, 4.0, np.degrees(np.arccos(np.clip(co @ np.array(g), -1, 1)))))
        paint(em, np.clip(ec_ * 1.7, 0, 1)); M = Matrix(((0, 0, 1), (1, 0, 0), (0, 1, 0))).to_4x4(); em.transform(M); eo.location = V(W(e[None])[0])
    # strands: each lies along the skin and away from the parting
    me_ = hi; T = np.array([list(p.vertices)[:3] for p in me_.polygons]); cen = w[T].mean(1); fn = np.empty(len(me_.polygons) * 3, np.float32); me_.polygons.foreach_get('normal', fn); fn = fn.reshape(-1, 3); ar = np.empty(len(me_.polygons), np.float32); me_.polygons.foreach_get('area', ar)
    def grow_(mask, count, dirf, ln, col, wd, lift, keepn, jit=0.16):
        pr = mask[T].mean(1) * ar; pr[mask[T].mean(1) < 0.25] = 0
        if pr.sum() <= 0: return
        i = rn.choice(len(pr), count, p=pr / pr.sum()); b = rn.dirichlet((1, 1, 1), count); p = (w[T[i]] * b[:, :, None]).sum(1); N_ = fn[i]; r = (R[T[i]] * b[:, :, None]).sum(1); D = dirf(r) + rn.normal(0, jit, (count, 3)); D = D - N_ * (D * N_).sum(1, keepdims=True); D /= np.linalg.norm(D, axis=1, keepdims=True) + 1e-6; D = D + N_ * lift; hue = np.array(lin(col)[:3]) * HG * (0.45 + 1.25 * rn.random((count, 1)) ** 1.4); hue = np.where(rn.random((count, 1)) < 0.04, hue * 0.5 + 0.10, hue); s = strands(p + N_ * 0.001, D, ln * (0.6 + 0.7 * rn.random(count)), hue, wd / 2); s['wide'] = wd; s['tufts'] = keepn; return s
    bd = lambda r: np.stack([-0.15 * np.ones(len(r)), np.sign(r[:, 0]) * 0.9, np.where(np.abs(r[:, 0]) > 0.45, -0.7, 0.35 - 0.5 * np.maximum(0, np.abs(r[:, 0]) - 0.3))], 1)
    grow_(brow, 420, bd, 0.015, L['brow'], 0.0028, 0.05, 0)
    if hair_: grow_(hh, 9000, lambda r: np.stack([-1.0 - 0 * r[:, 0], r[:, 0] * 0.8, -0.35 - 0.9 * sm(0.4, -0.3, r[:, 2])], 1), 0.050, hair_, 0.0032, -0.02, tufts, 0.12)
    if beard: grow_(grow, 7000 if style == 'full' else 3000, lambda r: np.stack([0.25 * np.ones(len(r)), np.sign(r[:, 0]) * (0.9 * ((r[:, 1] + 8 > 7.42) & (np.abs(r[:, 0]) < 0.46))) , np.where((r[:, 1] + 8 > 7.42) & (np.abs(r[:, 0]) < 0.46), -0.65 + (1.5 if style == 'goatee' else 0) * sm(0.2, 0.36, np.abs(r[:, 0])), -1.0)], 1), 0.024, beard, 0.0028, 0.16, tufts // 2)
    return o
def parts_obj(o): import parts; o['part'] = parts._part[0]; parts.OBJ.append(o)
