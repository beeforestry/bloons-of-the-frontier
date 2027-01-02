"""python make.py out_dir key [part/parts]  -> renders every picture of a unit look. python make.py pack out_dir webp_dir json key...  -> its sheet."""
import sys, os, json, importlib
T3 = lambda name, mod, poses, ppu, st=0.5, looks=3: {f'{name}_{l}': (mod, f'{name}_{l}', poses, ppu, st) for l in range(looks)}
UNITS = { # key: module, look, poses, map px per unit, glow  (a module's SIZE or W, MID = units across the frame, height of its middle; NH = headings, 1 = never turns)
    **{f'dart_monkey_{l}': ('scout', l, 3, 20, 0.6) for l in range(3)}, **{f'marine_{l}': ('trooper', l, 7, 18, 0.5) for l in range(3)},
    'bug_scavenger': ('bugs', 0, 6, 11.5, 0.5), 'bug_gargoyle': ('bugs', 1, 4, 16, 0.4), **{f'bulwark_{l}': ('tank_top', l, 2, 13.5, 0.3 + 0.18 * (l and (l - 1) % 3 + 1)) for l in range(10)},
    **T3('odst', 'troops', 7, 18), **T3('spartan', 'troops', 7, 19), **T3('paladin', 'troops', 8, 18.5), **T3('ranger', 'troops', 8, 18), **{f'line_watch_{l}': ('troops', f'line_watch_{l}', 8 if l < 2 else 7, 18, 0.4) for l in range(4)}, **T3('farmhand', 'troops', 7, 18, looks=2), 'bug_apiarist': ('troops', 'apiarist', 7, 19, 0.5), **T3('antitank', 'heavy', 8, 19.5, 0.4),
    **{f'{n}_{l}': ('monkeys', f'{n}_{l}', p[l] if isinstance(p, tuple) else p, ppu, st) for n, p, ppu, st in (('ninja_monkey', 3, 20, .5), ('boomerang_monkey', 3, 20, .6), ('wizard_monkey', 3, 20, .8), ('super_monkey', 3, 20, .7), ('sniper_monkey', 1, 20, .6), ('glue_slinger', (3, 1, 1), 20, .6), ('monkey_soldier', 8, 14, .4), ('money_monkey', 1, 20, .5)) for l in range(3)},
    **{f'{n}_{l}{h}': ('plants', f'{n}_{l}{h}', (p if h or (n, l) == ('chomper', 2) else 1), 20, .6) for n, p in (('solar_pea_fusion', 1), ('gatling_cherry_bomber', 1), ('flame_melon_mortar', 2), ('repeater_gatling', 1), ('chomper', 2)) for l in range(3) for h in ('', '_head') if (n, l, h) != ('chomper', 2, '_head')},
    **{f'{n}_{l}': ('plants', f'{n}_{l}', 1, 20, .6) for n in ('star_emperor', 'frost_wallnut_bastion', 'sunflower', 'hypno_shroom') for l in range(3)}, 'wallnut_barrier_0': ('plants', 'wallnut_barrier_0', 1, 17, .3), 'cherry_pod_0': ('plants', 'cherry_pod_0', 1, 17, .5),
    **{f'{n}_{l}': ('bases', f'{n}_{l}', 1, ppu, .7) for n, ppu in (('turret_base', 20), ('unsc_firebase', 20), ('unsc_depot', 20), ('unsc_beacon', 20), ('stone_wall', 20), ('tesla_coil', 20), ('arcane_obelisk', 20), ('langstrom_beebox', 20), ('banana_drop', 20), ('hq', 30), ('supply', 23), ('reactor', 23), ('barracks', 23)) for l in range(3)},
    **{f'unsc_{n}_{l}_head': ('bases', f'unsc_{n}_{l}_head', 1, 20, .8) for n in ('autoturret', 'rail', 'flak') for l in range(3)}, 'pad_0': ('bases', 'pad_0', 1, 20, .3), 'pad_1': ('bases', 'pad_1', 1, 23, .3),
    **{f'warthog_{l}{g}': ('vehicles', f'warthog_{l}{g}', 1, 18, .6) for l in range(3) for g in ('', '_gun')}, **T3('heli', 'vehicles', 1, 15), 'bee_drone': ('vehicles', 'bee_drone', 2, 14, .3), 'drop_pod': ('vehicles', 'drop_pod', 1, 14, .3),
    **{f'ship_{l}': ('vehicles', f'ship_{l}', 1, 11.5, .6) for l in range(10)},
    # who attacks: the px here are the sheet's own; topArt.ts says how large they stand on the map
    **{f'bloon_{c}': ('foes', f'bloon_{c}', 1, 18 if c in ('lead', 'ceramic') else 15, .2) for c in ('red', 'blue', 'green', 'yellow', 'pink', 'lead', 'ceramic')}, 'vine_bomb': ('foes', 'vine_bomb', 1, 15, .5), 'bloon_moab': ('foes', 'bloon_moab', 1, 20, .3), 'boss_zeppelin': ('foes', 'boss_zeppelin', 1, 22, .3),
    **{k: ('foes', k, n, ppu, .6) for k, n, ppu in (('bug_hunter', 6, 13), ('bug_charger', 6, 18), ('bug_brood', 6, 18), ('bug_ironback', 6, 18), ('bug_warden', 6, 18), ('bug_mender', 6, 18), ('bug_changa', 6, 18), ('bug_titan', 4, 24), ('boss_scarab', 4, 25), ('boss_leviathan', 6, 22), ('boss_dreadnought', 4, 26), ('boss_weaver', 4, 26), ('bug_bramble', 2, 20), ('bug_lancer', 6, 20), ('rift_carrier', 2, 17))},
    'bug_armadillo': ('armadillo', 'armadillo', 16, 18, .4), # poses from src/game/armaPose.ts
    'bug_chupacabra': ('chupa', 'chupa', 18, 18, .5), # poses from src/game/chupaPose.ts
    **{k: ('things', k, n, ppu, .6) for k, n, ppu in (('vine_wall', 2, 18), ('hive_nest', 1, 24), ('env_bunker', 1, 22), ('env_garita', 1, 22), ('env_ruins', 1, 22), ('env_watchtower', 1, 22), ('obs_log', 1, 20), ('obs_rock', 1, 20), ('prop_barrier', 1, 22), ('prop_fuel', 1, 22), ('prop_sandbags', 1, 22), ('prop_supply', 1, 22), ('prop_tent', 1, 22))},
}
SHARP = 2.1  # picture px per map px
def frame(key, pose):
    mod, look, n, ppu, st = UNITS[key]; m = importlib.import_module(mod); S = getattr(m, 'SIZE', {}); W, MID = S.get(pose if mod == 'tank_top' else look, S.get(str(look).rsplit('_', 1)[0], (m.W, m.MID))); return m, W, MID
def heads(m, look): return getattr(m, 'NH', {}).get(look, getattr(m, 'NH', {}).get(str(look).rsplit('_', 1)[0])) # degrees, or None = all 16
if __name__ == '__main__' and sys.argv[1] != 'pack':
    from topcam import *
    out, key = sys.argv[1:3]; i, n = map(int, (sys.argv[3] if len(sys.argv) > 3 else '0/1').split('/')); os.makedirs(out, exist_ok=True); mod, look, poses, ppu, st = UNITS[key]
    for p in range(i, poses, n):
        m, W, MID = frame(key, p); m.build(look, p); px = int(round(W * ppu * SHARP)); ob = m.objs(p) if hasattr(m, 'objs') else None
        if key.startswith('bulwark') and p: # the turret's shadow on the hull's deck
            bpy.context.view_layer.update()
        shoot(f'{out}/{key}_{p}', int(px * 1.5) // 2 * 2, 40 if key == 'bug_gargoyle' else 18, W, MID, ob, real=True, heads=heads(m, look))
        if key.startswith('bulwark') and p:
            T = tris([o for o in ob if o['part'] != 'gun'])
            for h in range(N): shadow(T, h * math.tau / N, px, W, MID, floor=m.DECK).save(f'{out}/{key}_{p}_{h:02d}_deck.png')
        print('DONE', key, p, flush=True)
elif __name__ == '__main__':
    import post
    out, web, js = sys.argv[2:5]; D = json.load(open(js)) if os.path.exists(js) else {}
    for key in sys.argv[5:]:
        mod, look, poses, ppu, st = UNITS[key]
        def one(name, ps, under=None): m, W, MID = frame(key, ps[0]); post.WU[name] = W; D[name] = post.sheet(web, name, [f'{out}/{key}_{p}' for p in ps], int(round(W * ppu * SHARP)), MID, round(ppu * SHARP, 3), 74, st, under=under, thin=False, n=len(heads(m, look) or range(16)))
        if mod == 'tank_top': one(key, [0]); one(key.replace('bulwark', 'bulwarkgun'), [1], 'deck')
        else: one(key, range(poses))
    json.dump(D, open(js, 'w'), separators=(',', ':'))
