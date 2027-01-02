"""What solid.py makes for first person: for every look its builders, its size in the game's metres (as large as the model it takes over from), how many corners and pixels it gets, and how it moves.
kind: tower (stands; a group called 'foot' never turns, 'head' aims), walker (two legs, trooper3d.ts), bug (many legs, wings; creature.ts), still (nothing moves in the mesh)."""
import math
from mathutils import Vector as V
HEAD = ('solar_pea_fusion', 'gatling_cherry_bomber', 'flame_melon_mortar', 'repeater_gatling', 'chomper'); GUNS = ('autoturret', 'rail', 'flak')
MONKEYS = ('ninja_monkey', 'boomerang_monkey', 'wizard_monkey', 'super_monkey', 'sniper_monkey', 'glue_slinger', 'money_monkey')
# half as wide as today's models (m): what stands on a pad or a plot keeps its plot
WIDE = {'unsc_firebase': 2.1, 'unsc_depot': 1.42, 'unsc_beacon': None, 'stone_wall': 1.62, 'tesla_coil': 1.17, 'arcane_obelisk': 1.10, 'langstrom_beebox': None, 'banana_drop': 1.2}
def wide(half):
    def f(lo, hi, co): r = max(abs(lo[0]), abs(hi[0]), abs(lo[1]), abs(hi[1])); return half / r, V((0, 0, lo[2]))
    return f
def scale(k, z=None, at=(0, 0)): return lambda lo, hi, co: (k, V((at[0], at[1], lo[2] if z is None else z)))
def high(h): return lambda lo, hi, co: (h / (hi[2] - lo[2]), V((0, 0, lo[2])))
def long(L, centre=False): return lambda lo, hi, co: (L / (hi[0] - lo[0]), V(((lo[0] + hi[0]) / 2, 0, (lo[2] + hi[2]) / 2 if centre else lo[2])))
def along(x0, x1, centre=False):
    """As long as today's model, from its tail to its nose."""
    def f(lo, hi, co): k = (x1 - x0) / (hi[0] - lo[0]); return k, V((lo[0] - x0 / k, 0, (lo[2] + hi[2]) / 2 if centre else lo[2]))
    return f
ENV = {'env_bunker': 1.45, 'env_garita': 1.2, 'env_ruins': 1.2, 'env_watchtower': 1.3, 'obs_rock': 1.0, 'obs_log': 1.0}
BUG = {'bug_hunter': (-1.08, 1.22), 'bug_charger': (-0.84, 0.98), 'bug_brood': (-0.97, 0.87), 'bug_ironback': (-0.76, 0.88), 'bug_warden': (-0.74, 0.86), 'bug_mender': (-0.78, 0.86), 'bug_changa': (-1.10, 0.98), 'bug_titan': (-2.27, 2.27), 'boss_scarab': (-1.60, 1.60), 'boss_leviathan': (-2.0, 2.0)}
def titan_legs(): return [[V((x, s * y * 0.7, 1.15)), V((x + q * 0.4, s * (y + 0.30), 0.80)), V((x + q + 0.12, s * (y + 0.42), 0.12))] for i, (x, y) in enumerate(((0.95, 0.80), (-1.15, 0.85))) for s in (1, -1) for q in (-0.26 if (i + (s > 0)) % 2 else 0.26,)]
MAST, TAIL = V((-0.1, 0, 2.95)), V((-4.95, 0.2, 2.60)) # the gunship's two rotors
def blades(l):
    def f(g): # the map draws the big rotor itself; here it is a real one
        n = 5 if l == 2 else 4; from bases import DK, GM, YL, box, lathe
        lathe(tuple(MAST - V((0, 0, 0.12))), [(0, 0.0), (0, 0.20), (0.10, 0.24), (0.20, 0.16), (0.24, 0.0)], GM(), 'Z', 18)
        for i in range(n):
            a = i / n * math.tau; at = lambda r, z=0.0: tuple(MAST + V((r * math.cos(a), r * math.sin(a), z))); box(at(0.42), (0.55, 0.12, 0.07), GM(), 0.02, (0, 0, a)); box(at(2.30, 0.02), (3.40, 0.27, 0.035), DK(), 0.012, (0.07, 0, a)); box(at(4.02, 0.02), (0.14, 0.275, 0.037), YL(), 0.01, (0.07, 0, a))
    return f
MAN = 1.86 / 3.02 # one soldier's scale: the Marine's 1.8 m
def man_joints(last): m = last['man']; return {k: (m.leg[k][0], m.leg[k][1], m.leg[k][2] + V((-0.05, 0, 0.06))) for k in (1, -1)}
def monkey_joints(last): r = last['rig']; return {k: (r.hipj[k], r.knee[k], r.foot[k] + V((-0.08, 0, 0.06))) for k in (1, -1)}
def marine_joints(last):
    from human import ik; hip = V((-0.08, 0, 1.56)); o = {}
    for k in (1, -1): q = 0.62 if k > 0 else -0.75; ft = V((q * 0.75 - 0.02, k * 0.36, 0.16)); hj = hip + V((0, k * 0.17, -0.10)); o[k] = (hj, ik(hj, ft + V((-0.05, 0, 0.06)), 0.78, 0.80, (1, k * 0.25, 0)), ft + V((-0.05, 0, 0.06)))
    return o
def root_joints(last): return {k: (V((0, k * 0.26, 0.95)), V((0.10, k * 0.32, 0.55)), V((0, k * 0.32, 0.14))) for k in (1, -1)}
def arma_bone(n, c, q): import armadillo as A; return min((b for b in A.BONES if b[-1] != 'L'), key=lambda b: (A.SPREAD[b] - c).length)
def spec(key):
    base, l = key.rsplit('_', 1) if key[-1].isdigit() else (key, '0'); l = int(l); D = dict(kind='tower', tris=6000, tex=1024, groups=[('foot', None, None, 0)])
    def one(mod, look, pose=0, group='head', **k): D.update(groups=[(group, mod, look, pose)], **k); return D
    if base == 'dart_monkey': return one('scout', l, fit=scale(0.56), tris=6200)
    if base in MONKEYS: return one('monkeys', key, group='foot' if base == 'money_monkey' else 'head', fit=scale({'super_monkey': 0.56, 'ninja_monkey': 0.60, 'boomerang_monkey': 0.60, 'wizard_monkey': 0.62, 'glue_slinger': 0.60, 'sniper_monkey': 0.60}.get(base, 0.56), 0 if base == 'super_monkey' else None), tris=6800, tufts=900)
    if base in HEAD:
        if key == 'chomper_2': return one('plants', key, fit=scale(0.80, 0), tris=7000)
        D.update(groups=[('foot', 'plants', key, 0), ('head', 'plants', key + '_head', 0)], fit=scale(0.80, 0), tris=6500); return D
    if base in ('star_emperor', 'frost_wallnut_bastion', 'sunflower', 'hypno_shroom'): return one('plants', key, group='head' if base == 'sunflower' and 0 else 'foot', fit=scale({'star_emperor': 0.80, 'frost_wallnut_bastion': 0.82, 'sunflower': 0.86, 'hypno_shroom': 0.74}[base], 0), tris=6500)
    if base in ('wallnut_barrier', 'cherry_pod'): return one('plants', key, group='foot', kind='still', fit=scale(0.70, 0), tris=3000)
    if base[5:] in GUNS and base.startswith('unsc_'): D.update(groups=[('foot', 'bases', f'turret_base_{l}', 0), ('head', 'bases', f'{key}_head', 0)], fit=scale(1.05, 0), tris=6000, soft=0.52, sharp=34); return D
    if base == 'arcane_obelisk' and l: D.update(split=lambda n, c, q: ('float' if math.hypot(c.x, c.y) < 0.3 else 'float_ring') if q['mat'].startswith('crys') or q['mat'].startswith('rune') and c.z > 2.2 and math.hypot(c.x, c.y) < 0.05 else None, pivot={'float': V((0, 0, 3.5)), 'float_ring': V((0, 0, 2.5))})
    if base == 'langstrom_beebox': D.update(split=lambda n, c, q: 'spin_bees' if q['mat'].startswith('bee') else None)
    if base in WIDE: return one('bases', key, group='foot', tall={'tesla_coil': 1.6, 'arcane_obelisk': 1.45}.get(base, 1), fit=wide(WIDE[base]) if WIDE[base] else high((8.6, 9.8, 11.0)[l]) if base == 'unsc_beacon' else scale(0.62), tris=6500, soft=0.52, sharp=34, both=True)
    if base in ('hq', 'supply', 'reactor', 'barracks'): return one('bases', key, group='foot', kind='still', tall=1.2, fit=wide(4.4 if base == 'hq' else 3.8), tris=11000, tex=1536, soft=0.52, sharp=34, both=True)
    if base == 'marine': return one('trooper', l, 6, kind='walker', fit=scale(MAN, None, (-0.06, 0)), joints=marine_joints, tris=5200)
    if base in ('odst', 'spartan', 'paladin', 'ranger', 'line_watch', 'apiarist'): return one('troops', key if base != 'apiarist' else 'apiarist', 6, kind='walker', fit=scale(MAN * (1.04 if base == 'spartan' else 1), None, (-0.06, 0)), joints=man_joints, tris=5400, thick=0.40)
    if base == 'antitank': return one('heavy', key, 6, kind='walker', fit=scale(MAN * 1.10, None, (-0.06, 0)), joints=man_joints, tris=5600, tex=1152, shoe=0.29, least=12, rim=True, flat=9, far=0.72, soft=0.74, packing='CONCAVE', whole=lambda q: q['name'] in ('plate', 'pack', 'box', 'housing') or q['name'] == 'helmet' and q['mat'].startswith(('armour', 'mark', 'visor')), gap=0.0016, bright=1.08, care=lambda q: 4.0 if q['name'] == 'lathe' and q['mat'].startswith('gunmetal') else 2.6 if q['mat'].split('.')[0] in ('gunmetal', 'akwood', 'bakelite', 'barrel', 'grip') else 1.6 if q['name'] == 'helmet' else 1, thick=0.46, sharp=44)
    if base == 'fp_bracer': return one('heavy', key, group='arm', kind='still', fit=lambda lo, hi, co: (0.16, V((0, 0, 0))), tris=1800, tex=1024, least=12, flat=7, far=0.8, soft=0.8, bright=0.88, gap=0.002, sharp=44, under=-1.1, tiny=0.022, whole=lambda q: q['name'] in ('plate', 'box'), split=lambda n, c, q: 'hand' if c.y > 0 else None)
    if base == 'farmhand': return one('troops', key, 6, kind='walker', fit=scale(0.60), joints=root_joints, tris=6500, eye=(0.5, 0, 1.9))
    if base == 'monkey_soldier': return one('monkeys', key, 8, kind='walker', fit=scale(0.52), joints=monkey_joints, tris=5600, tufts=700, eye=(0.8, 0, 2.5), thick=0.44, lean=0.02)
    if key == 'bug_scavenger': return one('bugs', 0, kind='bug', fit=lambda lo, hi, co: (1.72 / (hi[1] - lo[1]), V(((lo[0] + hi[0]) / 2, 0, lo[2]))), tris=5200)
    if key == 'bug_gargoyle': return one('bugs', 1, 3, kind='bug', fit=along(-0.67, 0.78, True), tris=4800, under=-1.1, both=True, wing=lambda p, q: q['name'].startswith('wing') or q['name'] == 'limb' and not q['leg'] and abs(p.y) > 0.32 and p.z > 0.2, root=(0.0, 0.20, 0.27))
    if key in BUG: return one('foes', key, kind='bug', fit=along(*BUG[key]), tris=9000 if key[:4] == 'boss' or key == 'bug_titan' else 5600, tex=1024, **(dict(legs=titan_legs(), drop=()) if key == 'bug_titan' else {}))
    if key == 'boss_dreadnought': return one('foes', key, 4, kind='walker', fit=high(3.25), joints=man_joints, tris=9500, thick=0.62, arms=True, flip=True, eye=(0.75, 0, 2.9), lean=0.04)
    if key == 'bloon_moab': return one('foes', key, group='foot', kind='still', fit=along(-2.05, 2.05, True), tris=4500, under=-1.1)
    if key == 'boss_zeppelin': return one('foes', key, group='foot', kind='still', fit=along(-2.6, 2.6, True), tris=8000, under=-1.1)
    if base == 'warthog': D.update(groups=[('foot', 'vehicles', key, 0), ('head', 'vehicles', key + '_gun', 0, V((-1.05, 0, 0)))], kind='still', fit=long(4.6), tris=9000, sharp=34, both=True, pivot={'head': V((-1.05, 0, 0))}); return D
    if base == 'heli': return one('vehicles', key, group='foot', kind='still', fit=long((11, 12, 13.2)[l]), tris=11000, sharp=40, both=True, under=-1.1, extra=blades(l), split=lambda n, c, q: 'rotor' if c.z > 2.80 and abs(c.x) < 4.5 and (c.z > 2.86 or abs(c.x + 0.1) + abs(c.y) > 0.3) else 'tail' if c.y > 0.12 and (c - TAIL).length < 0.95 else None, pivot={'rotor': MAST, 'tail': TAIL})
    if key == 'bug_armadillo': return one('armadillo', 0, -1, group='chest', kind='still', fit=lambda lo, hi, co: (1, V((0, 0, 0))), tris=8600, tex=1280, under=-1.1, both=True, split=arma_bone, far=0.4, packing='CONCAVE', gap=0.002) # t269: piece by piece, spread out; fps/arma3d.ts puts them on their bones
    if key == 'bug_chupacabra': return one('chupa', 0, -1, group='skin', kind='still', fit=lambda lo, hi, co: (1, V((0, 0, 0))), tris=10500, tex=1536, under=-1.1, both=True, far=0.42, gap=0.002, least=14, care=lambda q: 2.4 if q['name'] in ('skull', 'jaw') else 0.45 if q['name'] in ('claw', 'limb', 'vein') else 1) # t288: one skin as he was made; fps/chupa3d.ts hangs it on his bones
    if key == 'bee_drone': return one('vehicles', key, kind='bug', fit=along(-0.30, 0.24, True), tris=1100, tex=256, wing=lambda p, q: bool(q['grid']), root=(0.0, 0.20, 0.97), under=-1.1, both=True)
    if key == 'drop_pod': return one('vehicles', key, group='foot', kind='still', fit=high(2.4), tris=1800, tex=512)
    if key[:6] == 'bloon_' or key == 'vine_bomb': R = 0.65 if key in ('bloon_lead', 'bloon_ceramic') else 0.54; return one('foes', key, group='foot', kind='still', dropmat=('fire',), fit=(lambda lo, hi, co: (0.241, V((0, 0.10, 1.444)))) if key == 'vine_bomb' else (lambda lo, hi, co: (R, V((0, 0.10, 1.9)))), tris=1700 if key != 'vine_bomb' else 2600, tex=512, under=-1.1)
    if key == 'hive_nest': return one('things', key, group='foot', kind='still', fit=scale(1.0, 0), tris=6500)
    if key in ENV: return one('things', key, group='foot', kind='still', fit=scale(ENV[key], 0), tris=6500, soft=0.52, both=True)
    if key == 'rift_carrier': return one('foes', key, 0, group='foot', kind='still', fit=lambda lo, hi, co: (1.65, V((0, 0, 1.5))), tris=6000, sharp=34, under=-1.1, both=True)
    if key == 'bug_lancer': return one('foes', key, 6, kind='walker', fit=high(2.25), joints=man_joints, tris=6500, thick=0.42)
    raise KeyError(key)
