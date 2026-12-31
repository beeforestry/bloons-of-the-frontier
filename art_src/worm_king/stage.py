"""Poses the worm of model.py and lights it in Blender (python with bpy). Used by sheet.py (the map's pictures) and portrait.py.
posed(M, spine) bends the meshes exactly as src/fps/wormKing.ts does: one bone a ring, a hinge and a tip for each jaw."""
import sys, os, math, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '..', 'topdown'))
import bpy
from mathutils import Vector, Matrix
from model import RINGS, PITCH, BODY, SPLIT, PETAL, JAWS
def load(d): Z = np.load(os.path.join(d, 'worm.npz')); M = {}; [M.setdefault(k.split('.')[0], {}).__setitem__(k.split('.')[1], Z[k]) for k in Z.files]; return M
def frames(P, R, back):
    """P = 25 points tail to head, R = thickness there, back = which way its back looks at the tail. -> 3x4 matrices per bone (columns N, B, T, place)."""
    P = np.asarray(P, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); N = np.asarray(back, float); out = []
    for j in range(len(P)): N = N - T[j] * N.dot(T[j]); N = N / np.linalg.norm(N); B = np.cross(T[j], N); out.append(np.column_stack([N * R[j], B * R[j], T[j] * R[j], P[j]]))
    return np.array(out)
def rot(a, ax): c, s = math.cos(a), math.sin(a); x, y, z = ax; K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + s * K + (1 - c) * K @ K
def bones(F, open_, curl=None):
    """All 33 bones: F from frames(); open_ 0..1 per jaw or for all."""
    B = [np.column_stack([f[:, :3], f[:, 3] - f[:, 2] * (j * PITCH)]) for j, f in enumerate(F)]; H = B[-1]; op = np.broadcast_to(open_, 4)
    for k, m in enumerate(JAWS):
        ax = np.array([-math.sin(m), math.cos(m), 0]); a = op[k]; c = np.array([math.cos(m), math.sin(m), 0]); h = c * 1.14 + [0, 0, BODY + SPLIT]; Q = rot(-0.10 + a * 1.55, ax); q = c * 0.80 + [0, 0, BODY + SPLIT + PETAL * 0.72]; Q2 = rot(-0.05 - a * 0.55 if curl is None else curl, ax)
        J1 = np.column_stack([Q, h - Q @ h]); J2 = np.column_stack([Q2, q - Q2 @ q]); J12 = np.column_stack([J1[:, :3] @ J2[:, :3], J1[:, :3] @ J2[:, 3] + J1[:, 3]])
        for J in (J1, J12): B.append(np.column_stack([H[:, :3] @ J[:, :3], H[:, :3] @ J[:, 3] + H[:, 3]]))
    return np.array(B)
def skinned(m, B):
    P = np.zeros_like(m['p']); N = P.copy(); h = np.concatenate([m['p'], np.ones((len(P), 1))], 1)
    for k in range(4): A = B[m['j'][:, k]]; w = m['w'][:, k:k + 1]; P += w * np.einsum('nij,nj->ni', A, h); N += w * np.einsum('nij,nj->ni', A[:, :, :3], m['n'])
    return P, N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9)
def obj(name, m, B, mat, keep=None):
    P, N = skinned(m, B); f = m['f'] if keep is None else m['f'][keep[m['f']].all(1)]; me = bpy.data.meshes.new(name); me.from_pydata(P.tolist(), [], f.tolist()); uv = me.uv_layers.new(name='uv'); u = m['u'][f.ravel()].copy(); u[:, 1] = 1 - u[:, 1]; uv.data.foreach_set('uv', u.ravel()); me.polygons.foreach_set('use_smooth', [True] * len(f)); me.update(); me.normals_split_custom_set_from_vertices(N.tolist()); o = bpy.data.objects.new(name, me); o.data.materials.append(mat); bpy.context.collection.objects.link(o); return o
def material(d, k, sss=0.22, bump=1.0):
    m = bpy.data.materials.new(k); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear(); b = n.new('ShaderNodeBsdfPrincipled'); o = n.new('ShaderNodeOutputMaterial'); l.new(b.outputs[0], o.inputs[0])
    def tex(q, raw): t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{d}/{k}_{q}.png'); t.image.colorspace_settings.name = 'Non-Color' if raw else 'sRGB'; return t
    c = tex('col', 0); r = tex('orm', 1); h = tex('nrm', 1); nm = n.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = bump; l.new(h.outputs[0], nm.inputs['Color']); s = n.new('ShaderNodeSeparateColor'); l.new(r.outputs[0], s.inputs[0]); l.new(c.outputs[0], b.inputs['Base Color']); l.new(s.outputs[1], b.inputs['Roughness']); l.new(nm.outputs[0], b.inputs['Normal'])
    b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Scale'].default_value = 0.10; b.inputs['Subsurface Radius'].default_value = (1.0, 0.25, 0.15); b.inputs['Coat Weight'].default_value = 0.5; b.inputs['Coat Roughness'].default_value = 0.12; return m
def neck(H=4.6, R=0.5, lean=0.0, side=0.0, base=(0, 0), droop=1.95, up0=1.72, taper=(1.18, 0.42)):
    """The idle curve of a giant (x ahead, y aside, z up), metres."""
    L = H / RINGS; p = np.array([base[0], base[1], -0.35]); P = [p]; S = [taper[0]]
    for j in range(1, RINGS + 1): s = j / RINGS; u = up0 - droop * s ** 1.9 + lean * s; a = side * s; p = p + np.array([math.cos(u) * math.cos(a), math.cos(u) * math.sin(a), math.sin(u)]) * L; P.append(p); S.append(taper[0] - taper[1] * s)
    return np.array(P), np.array(S) * R
def clean(): bpy.ops.wm.read_factory_settings(use_empty=True)
