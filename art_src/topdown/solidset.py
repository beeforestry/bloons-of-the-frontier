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
MAN = 1.86 / 3.02 # one soldier's scale: the Marine's 1.8 m
def man_joints(last): m = last['man']; return {k: (m.leg[k][0], m.leg[k][1], m.leg[k][2] + V((-0.05, 0, 0.06))) for k in (1, -1)}
def monkey_joints(last): r = last['rig']; return {k: (r.hipj[k], r.knee[k], r.foot[k] + V((-0.08, 0, 0.06))) for k in (1, -1)}
def marine_joints(last):
    from human import ik; hip = V((-0.08, 0, 1.56)); o = {}
    for k in (1, -1): q = 0.62 if k > 0 else -0.75; ft = V((q * 0.75 - 0.02, k * 0.36, 0.16)); hj = hip + V((0, k * 0.17, -0.10)); o[k] = (hj, ik(hj, ft + V((-0.05, 0, 0.06)), 0.78, 0.80, (1, k * 0.25, 0)), ft + V((-0.05, 0, 0.06)))
    return o
def root_joints(last): return {k: (V((0, k * 0.26, 0.95)), V((0.10, k * 0.32, 0.55)), V((0, k * 0.32, 0.14))) for k in (1, -1)}
def spec(key):
    base, l = (key.rsplit('_', 1) + ['0'])[:2] if key[-1].isdigit() else (key, '0'); l = int(l); D = dict(kind='tower', tris=6000, tex=1024, groups=[('foot', None, None, 0)])
    def one(mod, look, pose=0, group='head', **k): D.update(groups=[(group, mod, look, pose)], **k); return D
    if base == 'dart_monkey': return one('scout', l, fit=scale(0.56), tris=6200)
    if base in MONKEYS: return one('monkeys', key, group='foot' if base == 'money_monkey' else 'head', fit=scale({'super_monkey': 0.56, 'ninja_monkey': 0.60, 'boomerang_monkey': 0.60, 'wizard_monkey': 0.62, 'glue_slinger': 0.60, 'sniper_monkey': 0.60}.get(base, 0.56), 0 if base == 'super_monkey' else None), tris=6800, tufts=900)
    if base in HEAD:
        if key == 'chomper_2': return one('plants', key, fit=scale(0.80), tris=7000)
        D.update(groups=[('foot', 'plants', key, 0), ('head', 'plants', key + '_head', 0)], fit=scale(0.80), tris=6500); return D
    if base in ('star_emperor', 'frost_wallnut_bastion', 'sunflower', 'hypno_shroom'): return one('plants', key, group='head' if base == 'sunflower' and 0 else 'foot', fit=scale({'star_emperor': 0.80, 'frost_wallnut_bastion': 0.82, 'sunflower': 0.86, 'hypno_shroom': 0.74}[base]), tris=6500)
    if base in ('wallnut_barrier', 'cherry_pod'): return one('plants', key, group='foot', kind='still', fit=scale(0.70), tris=3000)
    if base[5:] in GUNS and base.startswith('unsc_'): D.update(groups=[('foot', 'bases', f'turret_base_{l}', 0), ('head', 'bases', f'{key}_head', 0)], fit=scale(1.05, 0), tris=6000, soft=0.52); return D
    if base in WIDE: return one('bases', key, group='foot', fit=wide(WIDE[base]) if WIDE[base] else high((8.6, 9.8, 11.0)[l]) if base == 'unsc_beacon' else scale(0.62), tris=6500, soft=0.52, both=True)
    if base in ('hq', 'supply', 'reactor', 'barracks'): return one('bases', key, group='foot', kind='still', fit=wide(2.3 if base == 'hq' else 1.65), tris=8000, soft=0.52, both=True)
    if base == 'marine': return one('trooper', l, 6, kind='walker', fit=scale(MAN, None, (-0.06, 0)), joints=marine_joints, tris=5200)
    if base in ('odst', 'spartan', 'paladin', 'ranger', 'line_watch', 'apiarist'): return one('troops', key if base != 'apiarist' else 'apiarist', 6, kind='walker', fit=scale(MAN * (1.04 if base == 'spartan' else 1), None, (-0.06, 0)), joints=man_joints, tris=5400, thick=0.40)
    if base == 'farmhand': return one('troops', key, 6, kind='walker', fit=scale(0.60), joints=root_joints, tris=6500, eye=(0.5, 0, 1.9))
    if base == 'monkey_soldier': return one('monkeys', key, 6, kind='walker', fit=scale(0.52), joints=monkey_joints, tris=5600, tufts=700, eye=(0.8, 0, 2.5), thick=0.44, lean=0.02)
    raise KeyError(key)
