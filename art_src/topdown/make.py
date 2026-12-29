"""python make.py out_dir key [part/parts]  -> renders every picture of a unit look. python make.py pack out_dir webp_dir json key...  -> its sheet."""
import sys, os, json, importlib
UNITS = { # key: module, look, poses, units across the frame + height of its middle, map px per unit, glow
    **{f'dart_monkey_{l}': ('scout', l, 3, 17.5, 0.6) for l in range(3)}, **{f'marine_{l}': ('trooper', l, 7, 11.5, 0.5) for l in range(3)},
    'bug_scavenger': ('bugs', 0, 6, 11.5, 0.5), 'bug_gargoyle': ('bugs', 1, 4, 14.0, 0.4), **{f'bulwark_{l}': ('tank_top', l, 2, 13.5, 0.3 + 0.18 * (l and (l - 1) % 3 + 1)) for l in range(10)}}
SHARP = 2.1  # picture px per map px
def frame(key, pose):
    mod, look, n, ppu, st = UNITS[key]; m = importlib.import_module(mod); W, MID = getattr(m, 'SIZE', {}).get(pose if mod == 'tank_top' else look, (m.W, m.MID)); return m, W, MID
if __name__ == '__main__' and sys.argv[1] != 'pack':
    from topcam import *
    out, key = sys.argv[1:3]; i, n = map(int, (sys.argv[3] if len(sys.argv) > 3 else '0/1').split('/')); os.makedirs(out, exist_ok=True); mod, look, poses, ppu, st = UNITS[key]
    for p in range(i, poses, n):
        m, W, MID = frame(key, p); m.build(look, p); px = int(round(W * ppu * SHARP)); ob = m.objs(p) if hasattr(m, 'objs') else None
        if key.startswith('bulwark') and p: # the turret's shadow on the hull's deck
            bpy.context.view_layer.update()
        shoot(f'{out}/{key}_{p}', int(px * (1.4 if key.startswith('marine') else 1.5)) // 2 * 2, 40 if key == 'bug_gargoyle' else 9, W, MID, ob)
        if key.startswith('bulwark') and p:
            T = tris([o for o in ob if o['part'] != 'gun'])
            for h in range(N): shadow(T, h * math.tau / N, px, W, MID, floor=m.DECK).save(f'{out}/{key}_{p}_{h:02d}_deck.png')
        print('DONE', key, p, flush=True)
elif __name__ == '__main__':
    import post
    out, web, js = sys.argv[2:5]; D = json.load(open(js)) if os.path.exists(js) else {}
    for key in sys.argv[5:]:
        mod, look, poses, ppu, st = UNITS[key]
        def one(name, ps, under=None): m, W, MID = frame(key, ps[0]); post.WU[name] = W; D[name] = post.sheet(web, name, [f'{out}/{key}_{p}' for p in ps], int(round(W * ppu * SHARP)), MID, round(ppu * SHARP, 3), 74, st, under=under, thin=key == 'bug_gargoyle')
        if mod == 'tank_top': one(key, [0]); one(key.replace('bulwark', 'bulwarkgun'), [1], 'deck')
        else: one(key, range(poses))
    json.dump(D, open(js, 'w'), separators=(',', ':'))
