"""Works out how the fingers lie on each weapon: closes every finger until the skin of the glove touches the gun's real shape, without going into it.
python fit.py <folder of weapon triangles as flat JSON, in the weapon's own space> [names]  -> src/fps/handPoses.ts  (needs numpy, scipy)"""
import json, sys, os, numpy as np
from multiprocessing import Pool
from scipy.ndimage import label, distance_transform_edt, map_coordinates, gaussian_filter
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as R
HERE = os.path.dirname(os.path.abspath(__file__)); Q = json.load(open(HERE + '/joints.json')); V = np.array(Q['V']); W = np.array(Q['W']); J = np.array(Q['joint']); A = np.array(Q['axes']); PAR = Q['parent']; TIP = np.array(Q['tip']); F = np.array(Q['F'])
nr = np.zeros_like(V); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
for k in range(3): np.add.at(nr, F[:, k], fn)
nr /= np.linalg.norm(nr, axis=1, keepdims=True); V = V + nr * 0.0008
CH = [[1, 2, 3], [5, 6, 7], [9, 10, 11], [13, 14, 15], [17, 18, 19]]; fs = np.stack([W[:, c].sum(1) for c in CH], 1); fi = np.where(fs.max(1) > 0.5, fs.argmax(1), -1); seg = np.array([[W[i, c].argmax() for c in CH][fi[i]] if fi[i] >= 0 else -1 for i in range(len(V))])
dom = np.array([CH[fi[i]][seg[i]] if fi[i] >= 0 else 0 for i in range(len(V))]); pal = (nr * A[dom][:, :, 1]).sum(1) < -0.45
rng = np.random.default_rng(1); keep = np.sort(rng.permutation(len(V))[:1100]); V4 = np.hstack([V, np.ones((len(V), 1))])[keep]; Wk = W[keep]; fik, sgk, plk = fi[keep], seg[keep], pal[keep]; nk = nr[keep]; vk = V[keep]
GR = {(f, s): np.nonzero((fik == f) & (sgk == s) & plk)[0] for f in range(5) for s in range(3)}; PALM = np.nonzero((fik == -1) & (nk[:, 1] < -0.6) & (vk[:, 2] < -0.035) & (vk[:, 2] > -0.088))[0]; PADS = np.nonzero((fik == -1) & (nk[:, 1] < -0.6) & (vk[:, 2] < -0.064) & (vk[:, 0] > -0.028))[0]
def M4(r, p): m = np.eye(4); m[:3, :3] = r; m[:3, 3] = p; return m
RW = [M4(A[i], J[i]) for i in range(20)]; RL = [RW[i] if PAR[i] < 0 else np.linalg.inv(RW[PAR[i]]) @ RW[i] for i in range(20)]; RI = np.array([np.linalg.inv(m) for m in RW]); TL = [np.linalg.inv(RW[c[-1]]) @ np.append(TIP[i], 1) for i, c in enumerate(CH)]
def rot(f, s=0, t=0): # Rz(t) Ry(s) Rx(-f)
    cx, sx, cy, sy, cz, sz = np.cos(-f), np.sin(-f), np.cos(s), np.sin(s), np.cos(t), np.sin(t); return np.array([[cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx, 0], [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx, 0], [-sy, cy * sx, cy * cx, 0], [0, 0, 0, 1]])
def fk(a):
    L = list(RL); L[1] = L[1] @ rot(a[0], a[1], a[2]); L[2] = L[2] @ rot(a[3]); L[3] = L[3] @ rot(a[4])
    for f in range(4): k = 5 + f * 4; j = 5 + f * 4; L[j] = L[j] @ rot(a[k + 1], a[k]); L[j + 1] = L[j + 1] @ rot(a[k + 2]); L[j + 2] = L[j + 2] @ rot(a[k + 3])
    B = []; 
    for i in range(20): B.append(L[i] if PAR[i] < 0 else B[PAR[i]] @ L[i])
    return np.array(B)
def skin(a, r, p, mir):
    B = fk(a); S = B @ RI; X = np.einsum('vb,bij,vj->vi', Wk, S, V4)[:, :3]; pts = np.array([[B[c[1]][:3, 3], B[c[2]][:3, 3], (B[c[2]] @ TL[i])[:3], B[c[0]][:3, 3]] for i, c in enumerate(CH)]); s = np.array([mir, 1, 1]); return (X * s) @ r.T + p, (pts * s) @ r.T + p
H = 0.001
def field(tri, at, ext=0.17, close=0):
    lo = np.array(at) - ext; n = int(2 * ext / H); occ = np.zeros((n, n, n), bool); T = np.array(tri).reshape(-1, 3, 3); T = T[(T.max(1) > lo).all(1) & (T.min(1) < lo + 2 * ext).all(1)]
    for t in T:
        e = max(np.linalg.norm(t[1] - t[0]), np.linalg.norm(t[2] - t[0]), np.linalg.norm(t[2] - t[1])); m = max(1, int(np.ceil(e / (H * 0.7)))); i, j = np.meshgrid(np.arange(m + 1), np.arange(m + 1)); k = i + j <= m; u, v = i[k] / m, j[k] / m; q = np.floor((t[0] + np.outer(u, t[1] - t[0]) + np.outer(v, t[2] - t[0]) - lo) / H).astype(int); q = q[((q >= 0) & (q < n)).all(1)]; occ[q[:, 0], q[:, 1], q[:, 2]] = True
    if close: occ |= distance_transform_edt(distance_transform_edt(~occ) <= close) > close # slots and vents count as solid
    lab, _ = label(~occ); ids = np.unique(np.concatenate([lab[0].ravel(), lab[-1].ravel(), lab[:, 0].ravel(), lab[:, -1].ravel(), lab[:, :, 0].ravel(), lab[:, :, -1].ravel()])); out = np.isin(lab, ids[ids > 0]); d = (distance_transform_edt(out) - distance_transform_edt(~out)).astype(np.float32) * H + 0.0003; d = gaussian_filter(d, 0.8)
    return lambda P: map_coordinates(d, ((P - lo) / H - 0.5).T, order=1, mode='nearest')
#            thumb: bend spread twist bend bend | index | middle | ring | little: spread bend bend bend
REL = np.array([0.15, 0, 0, 0.25, 0.25] + [0, 0.55, 0.6, 0.4] * 4); LO = np.array([-0.9, -0.8, -0.9, -0.35, -0.3] + [-0.28, -0.35, 0, 0] * 4); HI = np.array([1.0, 0.9, 0.9, 1.0, 1.25] + [0.28, 1.55, 1.8, 1.25] * 4)
unit = lambda v: np.array(v, float) / np.linalg.norm(v)
def fit(job):
    name, tri, o = job; mir = -1 if o['side'] == 'L' else 1; at = np.array(o['at'], float); sdf = field(tri, at, close=o.get('close', 0)); ax = unit(o['thumb'])
    if 'arm' in o: Z = unit(o['arm']); ax = unit(ax - Z * (ax @ Z)); X = -ax if mir > 0 else ax; up = np.cross(Z, X)
    else: up = np.array(o['back'], float); up = unit(up - ax * (up @ ax)); X = -ax if mir > 0 else ax; Z = np.cross(X, up)
    r0 = np.stack([X, up, Z], 1); p0 = at + up * (o['r'] + 0.020) + Z * o.get('reach', 0.082) + ax * o.get('slide', 0); e = np.array(o['elbow'], float); a0 = REL.copy(); 
    for k, v in o.get('a', {}).items(): a0[int(k)] = v
    if 'init' in o: k0, sh = o['init']; k0 = json.load(open(HERE + '/poses.json'))[k0]; r0 = R.from_quat(k0['q']).as_matrix(); p0 = np.array(k0['p']) + sh; a0 = np.array(k0['a'])
    trig = o.get('trigger'); wc = np.array(o.get('touch', [[0.3, 0.7, 1]] + [[0.5, 0.8, 1]] * 4), float); wa = np.array([1.2, 1.2, 1.5, 0.8, 0.8] + [4, 0.7, 0.5, 0.8] * 4)
    if trig is not None: wc[1] = 0.0; wa[5:9] = [0.8, 0.5, 0.5, 0.6]
    for f in o.get('free', []): wc[f] = 0; wa[slice(0, 5) if f == 0 else slice(1 + 4 * f, 5 + 4 * f)] = 4
    def res(x, st=1.0):
        r = R.from_rotvec(x[3:6]).as_matrix() @ r0; p = p0 + x[:3] * 0.01; a = x[6:]; P, D = skin(a, r, p, mir); d = sdf(P) * 1000; out = [3.2 * st * np.minimum(d, 0), (a - a0) * wa * 0.55, x[:3] * np.array(o.get('hold', [0.5] * 3)), x[3:6] / np.radians(o.get('turn', 16))]
        c = []
        for f in range(5):
            for s in range(3):
                if wc[f, s]: g = np.sort(d[GR[f, s]])[:5].mean(); c.append(wc[f, s] * 0.7 * np.sign(g) * min(abs(g), 40) ** 0.8)
        g = np.sort(d[PALM])[:max(4, len(PALM) // 4)].mean(); c.append(o.get('palm', 1.0) * 0.6 * np.sign(g) * min(abs(g), 30) ** 0.8); g = np.sort(d[PADS])[:8].mean(); c.append(o.get('palm', 1.0) * np.sign(g) * min(abs(g), 30) ** 0.8); out.append(np.array(c))
        q = []
        for f in range(1, 4):
            for k in range(3): q.append(max(0, 0.0172 - np.linalg.norm(D[f, k] - D[f + 1, k])) * 700)
        out.append(np.array(q)); out.append(np.array([(a[5 + 4 * f + 3] - 0.62 * a[5 + 4 * f + 2]) * 1.2 for f in range(4)])); out.append(np.array([(a[5 + 4 * f + 2] - a[9 + 4 * f + 2]) * 0.8 for f in range(1, 3)]))
        if trig is not None: out.append((D[1, 2] - np.array(trig)) * 260)
        if 'thumbtip' in o: out.append((D[0, 2] - np.array(o['thumbtip'])) * o.get('tk', 90))
        if 'web' in o: out.append((0.5 * (D[0, 3] + D[1, 3]) - np.array(o['web'])) * o.get('wk', 110)) # the fork of thumb and finger, high behind the grip
        if 'ceil' in o: out.append(np.maximum(0, P[:, 1] - o['ceil']) * 260) # nothing in front of the sights
        arm = unit(e - p); ang = np.degrees(np.arccos(np.clip(arm @ r[:, 2], -1, 1))); out.append(np.array([max(0, ang - 26) * 0.28])); return np.concatenate(out)
    x = np.zeros(27); x[6:] = np.clip(a0, LO + 1e-3, HI - 1e-3); lb = np.concatenate([[-6] * 3, [-0.9] * 3, LO]); ub = np.concatenate([[6] * 3, [0.9] * 3, HI])
    for st, n in ((0.4, 22), (1.3, 28)): x = least_squares(res, np.clip(x, lb + 1e-4, ub - 1e-4), bounds=(lb, ub), args=(st,), max_nfev=n, diff_step=1e-3, x_scale=1.0).x
    r = R.from_rotvec(x[3:6]).as_matrix() @ r0; p = p0 + x[:3] * 0.01; P, D = skin(x[6:], r, p, mir); d = sdf(P) * 1000; tips = [round(float(np.sort(d[GR[f, 2]])[:4].mean()), 1) for f in range(5)]; arm = unit(e - p)
    return name, {'p': p.round(4).tolist(), 'q': R.from_matrix(r).as_quat().round(4).tolist(), 'a': x[6:].round(3).tolist(), 'e': o['elbow']}, f"{name:18s} deepest {d.min():5.1f} mm, tips {tips}, palm {np.sort(d[PALM])[:6].mean():4.1f}, wrist bend {np.degrees(np.arccos(np.clip(arm @ r[:, 2], -1, 1))):3.0f}"
def own(front, r, mag, mz, start=None): # carbine, marksman, heavy: grip, fore-end, magazine
    lz = front; return {
        'grip': dict(side='R', at=[0, -0.058, 0.055], thumb=[0, 1, -0.30], arm=[0.22, -0.2, 0.93], r=0.016, elbow=[0.15, -0.24, 0.42], trigger=[-0.003, -0.022, -0.001], slide=0.004, web=[0.004, -0.018, 0.081], thumbtip=[-0.0285, -0.028, 0.014], tk=110),
        'fore': dict(side='L', at=[0, 0.03, lz], thumb=[0, 0, -1], arm=[-0.62, -0.33, 0.69], r=r, elbow=[-0.22, -0.24, lz + 0.33], thumbtip=[-r - 0.007, 0.036, lz - 0.070], tk=70, ceil=0.057, close=7, **({'init': start} if start else {})),
        'mag': dict(side='L', at=mag, thumb=[0, 1, 0.1], arm=[-0.35, -0.3, 0.9], r=mz, elbow=[-0.21, -0.30, 0.20])}
def jobs(d):
    g = lambda n: json.load(open(os.path.join(d, n + '.json'))); out = []
    for n, o in (('carbine', own(-0.245, 0.024, [0, -0.125, -0.066], 0.012)), ('marksman', own(-0.29, 0.024, [0, -0.115, -0.063], 0.012, ('carbine.fore', [0, 0, -0.045]))), ('heavy', own(-0.235, 0.029, [0, -0.118, -0.062], 0.03))): t = g(n); out += [(n + '.' + k, t, v) for k, v in o.items()]
    for n, L in (('rifle', None), ('sniper', None), ('smg', None), ('shotgun', None)):
        t = g(n); P = np.array(t).reshape(-1, 3); k = (P[:, 2].max() - P[:, 2].min()) / 0.86; cx = -0.0065 * k; rx, ry, rz = cx, 0.067 * k, 0.255 * k; out += [(n + '.grip', t, dict(side='R', at=[rx, 0.068 * k, 0.262 * k], thumb=[0, 1, -0.25], arm=[0.25, -0.15, 0.95], r=0.013 * k, elbow=[rx + 0.17, 0.068 * k - 0.21, 0.262 * k + 0.37], trigger=[cx + 0.002, 0.066 * k, 0.197 * k], web=[rx + 0.004, 0.090 * k + 0.004, 0.262 * k + 0.014], wk=70, thumbtip=[cx - 0.020, 0.094 * k + 0.002, 0.215 * k], tk=70)), (n + '.fore', t, dict(side='L', at=[cx, 0.092 * k, 0.035 * k], thumb=[0, 0, -1], arm=[-0.62, -0.33, 0.69], r=0.018 * k, elbow=[cx - 0.22, 0.1 * k - 0.27, 0.055 * k + 0.33], ceil=0.121 * k, thumbtip=[cx - 0.026, 0.108 * k, -0.035 * k - 0.01], tk=50))]
    t = g('pistol'); out.append(('pistol.grip', t, dict(side='R', at=[0, 0.043, 0.068], thumb=[0, 1, -0.25], arm=[0.2, -0.2, 0.95], r=0.016, elbow=[0.15, -0.19, 0.45], trigger=[0.0, 0.074, 0.017], web=[0.003, 0.084, 0.093], thumbtip=[-0.026, 0.080, 0.03], tk=70, init=('carbine.grip', [0, 0.100, 0.010]))))
    t = g('bow'); out.append(('bow.grip', t, dict(side='L', at=[0, -0.008, 0.002], thumb=[0, 1, 0.05], arm=[-0.30, -0.22, 0.93], r=0.018, elbow=[-0.23, -0.27, 0.52], reach=0.078)))
    t = g('musket'); out += [('musket.grip', t, dict(side='R', at=[0, -0.018, 0.085], thumb=[0, 1, -0.2], arm=[0.3, -0.2, 0.93], r=0.016, elbow=[0.24, -0.34, 0.62], trigger=[0.002, -0.036, 0.004], web=[0.004, 0.012, 0.100], wk=60, thumbtip=[-0.026, 0.020, 0.045], tk=70)), ('musket.fore', t, dict(side='L', at=[0, 0.02, -0.33], thumb=[0, 0, -1], arm=[-0.62, -0.33, 0.69], r=0.018, elbow=[-0.32, -0.36, 0.16], ceil=0.05, thumbtip=[-0.027, 0.03, -0.42], tk=50))]
    for q in out:
        if q[2].get('trigger', 0) is None: del q[2]['trigger']
    if os.path.exists(os.path.join(d, 'sword.json')): t = g('sword'); out += [('sword.grip', t, dict(side='R', at=[0, 0, 0], thumb=[0, 1, 0], back=[-0.45, 0, 0.9], r=0.016, elbow=[-0.26, -0.22, 0.03]))]
    return out
def byhand(side, a, thumb, arm, elbow, what, at):
    """a hand whose own point `what(joints)` is to sit at `at`"""
    Z = unit(arm); ax = unit(np.array(thumb, float) - Z * (np.array(thumb, float) @ Z)); X = -ax if side == 'R' else ax; r = np.stack([X, np.cross(Z, X), Z], 1); _, D = skin(np.array(a, float), r, np.zeros(3), 1 if side == 'R' else -1); p = np.array(at) - what(D)
    return {'p': p.round(4).tolist(), 'q': R.from_matrix(r).as_quat().round(4).tolist(), 'a': list(a), 'e': elbow}
def free():
    hook = lambda D: (D[1, :3].mean(0) + D[2, :3].mean(0)) / 2 # inside the crook of first and second finger, the arrow between them
    return {'bow.draw': byhand('R', [0.55, -0.35, 0, 0.5, 0.5, 0.05, 0.12, 1.45, 0.75, 0.02, 0.10, 1.5, 0.8, -0.03, 0.12, 1.5, 0.8, 0, 0.7, 1.5, 0.9], [0, 1, 0.05], [0.42, -0.10, 0.9], [0.24, -0.10, 0.36], hook, [0.0, 0.0, 0.001]),
            'musket.rod': byhand('R', [0.55, -0.15, 0, 0.55, 0.6, 0, 0.95, 1.35, 0.7, 0, 1.0, 1.4, 0.7, 0, 1.05, 1.4, 0.7, 0, 1.1, 1.4, 0.7], [0, 0.1, -1], [0.72, -0.55, 0.42], [1.05, -1.75, 1.25], lambda D: D[2, :4].mean(0), [-0.012, -0.030, 0.03])}
if __name__ == '__main__':
    js = jobs(sys.argv[1]); want = sys.argv[2:]; js = [j for j in js if not want or any(j[0].startswith(w) for w in want)]; res = {}; C = HERE + '/poses.json'
    if os.path.exists(C): res = json.load(open(C))
    for part in ([j for j in js if 'init' not in j[2]], [j for j in js if 'init' in j[2]]): # some start from another gun's hold
        with Pool(4) as pool:
            for n, p, info in pool.imap_unordered(fit, part): res[n] = p; print(info, flush=True)
        json.dump(res, open(C, 'w'), indent=0)
    res.update(free()); json.dump(res, open(C, 'w'), indent=0); q = lambda v: json.dumps(v).replace(' ', '')
    open(HERE + '/../../src/fps/handPoses.ts', 'w').write("// How the hands lie on every weapon, worked out by art_src/fp_hands/fit.py from the weapons' own shapes. Don't edit by hand.\nimport type { HandPose } from './fpHands';\nexport const POSES: Record<string, HandPose> = {\n" + ''.join(f"  '{k}': {{ p: {q(v['p'])}, q: {q(v['q'])}, a: {q(v['a'])}, e: {q(v['e'])} }},\n" for k, v in sorted(res.items())) + '};\n')
