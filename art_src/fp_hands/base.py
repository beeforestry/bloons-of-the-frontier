"""Reads the open hand (WebXR generic hand, MIT) into plain arrays, in the frame the game uses:
origin at the wrist joint, fingers along -Z, back of the hand +Y, thumb towards -X (a right hand), metres."""
import bpy, os, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
FING = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']
# our bones: 0 wrist, then thumb 1-3, index 4-7, middle 8-11, ring 12-15, pinky 16-19 (metacarpal first; the thumb has no intermediate bone), 20 forearm, 21 elbow
SRC = ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal'] + [f'{f}-{p}' for f in FING[1:] for p in ('metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal')]
PARENT = [-1, 0, 1, 2] + sum([[0, 4 + 4 * i, 5 + 4 * i, 6 + 4 * i] for i in range(4)], [])
R = np.array([[0, -1, 0], [1, 0, 0], [0, 0, 1.0]])
def load(sub=0):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, 'generic_hand_right.glb'))
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ob = next(o for o in bpy.data.objects if o.type == 'MESH' and 'hand' in o.name.lower())
    head = {b.name: np.array(arm.matrix_world @ b.head_local) for b in arm.data.bones}; w0 = head['wrist']; tips = np.array([R @ (head[f'{f}-tip'] - w0) for f in FING]); J = np.array([R @ (head[n] - w0) for n in SRC])
    import bmesh; bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    zmax = max((ob.matrix_world @ v.co).z for v in bm.verts); cap = [f for f in bm.faces if all((ob.matrix_world @ v.co).z > zmax - 0.02 for v in f.verts) and abs((ob.matrix_world.to_3x3() @ f.normal).normalized().z) > 0.8]
    bmesh.ops.delete(bm, geom=cap, context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(ob.data); bm.free()
    if sub:
        ob.modifiers.clear(); m = ob.modifiers.new('s', 'SUBSURF'); m.levels = sub; bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier='s')
    ob.data.calc_loop_triangles(); M = np.array(ob.matrix_world); P = np.array([v.co for v in ob.data.vertices]) @ M[:3, :3].T + M[:3, 3]; P = (P - w0) @ R.T
    gi = {g.index: SRC.index(g.name) for g in ob.vertex_groups if g.name in SRC}; W = np.zeros((len(P), len(SRC)))
    for i, v in enumerate(ob.data.vertices):
        for g in v.groups:
            if g.group in gi: W[i, gi[g.group]] += g.weight
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    F = np.array([t.vertices[:] for t in ob.data.loop_triangles]); return ob, P, F, W, J, tips
def normals(P, F):
    n = np.zeros_like(P); f = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    for k in range(3): np.add.at(n, F[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
if __name__ == '__main__':
    ob, P, F, W, J, T = load(); print(P.shape, F.shape, P.min(0), P.max(0)); print(np.round(J, 4)); print(np.round(T, 4)); print((W > .01).sum(1).max(), W.sum(1).min())
    from collections import Counter; e = Counter(tuple(sorted((f[i], f[(i + 1) % 3]))) for f in F for i in range(3)); b = [k for k, c in e.items() if c == 1]; v = sorted({x for k in b for x in k}); print('boundary', len(v)); print(np.round(P[v], 3)[:40]); n = normals(P, F); print('outward?', (n * (P - P.mean(0))).sum(1).mean())
