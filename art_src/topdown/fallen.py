"""The bosses' last moments, from above. Each is built once as foes.py makes it, frozen into plain meshes whose paint stays where it was, and bent by the same code that bends its
first-person model (src/game/bossFall.ts, run by fallen_warp.ts).
python fallen.py build dir key          -> dir/key.blend, dir/key.pts
python fallen.py warp dir key           -> the bent points of every frame (needs node, and the repo's own packages)
python fallen.py shoot dir key frame    -> its pictures (env SPP, PX for a quick look)
python fallen.py pack dir webp_dir json key...   -> the sheets and their entries: top.json gets <key>_fall"""
import sys, os, json, math, subprocess
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '..', 'glb_bulwark'))
import make
HEADS = [0, 60, 120, 180, 240, 300]; GROW = 1.35  # the frame is wider than the living one's: it sprawls
def n_frames(d, key): return json.load(open(f'{d}/{key}.json'))['frames']
if __name__ == '__main__':
    mode, d = sys.argv[1:3]; os.makedirs(d, exist_ok=True)
    if mode == 'build':
        key = sys.argv[3]
        from topcam import *
        m, W, MID = make.frame(key, 0); m.build(make.UNITS[key][1], 0); mirror_all(); bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); new = []
        for o in list(parts.OBJ):
            e = o.evaluated_get(dg); me = bpy.data.meshes.new_from_object(e, preserve_all_data_layers=True, depsgraph=dg); me.transform(o.matrix_world); q = bpy.data.objects.new('B', me); q['part'] = o['part']; q['mirror'] = False; q['smooth'] = False; new.append(q)
        hair = [o for o in bpy.data.objects if o.type == 'CURVES']
        names = {o.name for o in hair + new}; [bpy.data.objects.remove(bpy.data.objects[n]) for n in [o.name for o in bpy.data.objects] if n not in names]
        for q in new: bpy.context.collection.objects.link(q)
        P = []
        for i, o in enumerate(new + hair):
            a = o.data.attributes; pos = a['position']; n = len(pos.data); v = np.empty(n * 3, np.float32); pos.data.foreach_get('vector', v); M = np.array(o.matrix_world) if i >= len(new) else np.eye(4); w = v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
            if i >= len(new): o.matrix_world = Matrix.Identity(4); pos.data.foreach_set('vector', w.reshape(-1).astype(np.float32))
            (a.get('rest') or a.new('rest', 'FLOAT_VECTOR', 'POINT')).data.foreach_set('vector', w.reshape(-1).astype(np.float32)); o.name = f'B{i:03d}'; P.append(w)
        for mt in bpy.data.materials: # paint that knows where it was
            if not mt.node_tree: continue
            nt = mt.node_tree
            for g in [q for q in nt.nodes if q.type == 'NEW_GEOMETRY']:
                L = [k.to_socket for k in g.outputs['Position'].links]
                if L: at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'rest'; [nt.links.new(at.outputs['Vector'], s) for s in L]
        A = np.concatenate(P).astype(np.float32); A.tofile(f'{d}/{key}.pts'); print(key, len(new), 'parts', len(hair), 'hair', len(A), 'points', A.min(0).round(2), A.max(0).round(2), flush=True); bpy.ops.wm.save_as_mainfile(filepath=f'{os.path.abspath(d)}/{key}.blend')
    elif mode == 'warp': subprocess.run(['npx', 'tsx', f'{HERE}/fallen_warp.ts', d, sys.argv[3]], check=True, cwd=os.path.join(HERE, '..', '..'))
    elif mode == 'shoot':
        key, k = sys.argv[3], int(sys.argv[4])
        import topcam; from topcam import *
        bpy.ops.wm.open_mainfile(filepath=f'{os.path.abspath(d)}/{key}.blend'); J = json.load(open(f'{d}/{key}.json')); F = np.fromfile(f'{d}/{key}_{k}.pts', np.float32).reshape(-1, 3); parts.OBJ.clear(); at = 0
        for o in sorted((o for o in bpy.data.objects if o.name.startswith('B')), key=lambda o: o.name):
            pos = o.data.attributes['position']; n = len(pos.data); v = F[at:at + n]; rest = np.empty(n * 3, np.float32); o.data.attributes['rest'].data.foreach_get('vector', rest); pos.data.foreach_set('vector', v.reshape(-1)); at += n
            if o.type == 'MESH':
                parts.OBJ.append(o); far = np.linalg.norm(v, axis=1) # faces torn open: one edge here, one there
                if J.get('tear') is not None:
                    bm = bmesh.new(); bm.from_mesh(o.data); R = rest.reshape(-1, 3); S = R[:, 0] > J['tear'] + 0.10 * np.sin(np.arctan2(R[:, 2] - J['axis'], R[:, 1]) * 7); bm.verts.ensure_lookup_table(); cut = [f for f in bm.faces if len({bool(S[q.index]) for q in f.verts}) > 1]; bmesh.ops.delete(bm, geom=cut, context='FACES'); bm.to_mesh(o.data); bm.free()
                o.data.update()
        m, W, MID = make.frame(key, 0); W *= 1.6 if J['frames'] == 10 else GROW; ppu = make.UNITS[key][3]; px = int(round(W * ppu * make.SHARP)); S = int(os.environ.get('PX', int(px * 1.15) // 2 * 2)); shoot(f'{d}/{key}_fall_{k}', S, int(os.environ.get('SPP', 12)), W, MID, None, real=True, heads=[float(h) for h in os.environ['HEADS'].split(',')] if os.environ.get('HEADS') else HEADS); print('DONE', key, k, flush=True)
    elif mode == 'pack':
        sys.path.insert(0, HERE); sys.modules.pop('post', None); import post; post.SMALL['quality'], post.BIG['quality'] = 54, 32 # (it moves, and is gone in seconds)
        web, js = sys.argv[3:5]; D = json.load(open(js))
        for key in sys.argv[5:]:
            post.SMALL['quality'] = 40 if key == 'boss_leviathan' else 54
            mod, look, poses, ppu, st = make.UNITS[key]; m, W, MID = make.frame(key, 0); W *= 1.6 if n_frames(d, key) == 10 else GROW; name = key + '_fall'; post.WU[name] = W; D[name] = post.sheet(web, name, [f'{d}/{key}_fall_{k}' for k in range(n_frames(d, key))], int(round(W * ppu * make.SHARP)), MID, round(ppu * make.SHARP, 3), 74, st, n=len(HEADS))
        json.dump(D, open(js, 'w'), separators=(',', ':'))
