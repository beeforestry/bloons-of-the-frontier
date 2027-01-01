"""The Chupacabra (t289), our own, after the legend of Canovanas and the kind of picture Rafa sent: a gaunt, hairless night hunter on four long limbs, ribs showing, a saw of quills down his back,
a folded bat's nose, ears like sails, ember eyes, fangs, black claws and a ringed tail. One skin, made once as he stands in REST; how he moves comes from the game itself
(chupa_poses.json, written by chupa_dump.ts from src/game/chupaPose.ts), so his pictures and his 3D model bend alike. Pose -1 = as he was made, for solid.py.
Units: 0.6 m; ahead = +X, left = +Y, up = +Z. Original work, no third-party meshes, textures or photos."""
import json
from topcam import *
from parts import *
from real import *
from parts import _add
import parts, real
REAL = True; FP = False; W, MID = 7.6, 0.3; SIZE = {'chupa': (W, MID)}; HERE_ = os.path.dirname(os.path.abspath(__file__)); D2 = math.radians
J = json.load(open(os.path.join(HERE_, 'chupa_poses.json'))); BONES = J['bones']; C3 = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))); C3I = C3.inverted() # the game's y-up into Blender's z-up
mat4 = lambda m: Matrix([[m[c * 4 + r] for c in range(4)] for r in range(4)])
F0 = {b: C3 @ mat4(m) @ C3I for b, m in zip(BONES, J['rest'])}
def L(b, x, y=0.0, z=0.0): return F0[b] @ V((x, y, z)) # a spot in a bone's own axes: along it, to his left, up its back
# ------------------------------------------------------------------ skin, painted where it was made so that nothing swims when he moves
def own(name):
    t = NT(name); a = t.nd('ShaderNodeAttribute', attribute_name='rest'); t.pos = a.outputs['Vector']; t.l.new(t.pos, t.sep.inputs[0]); return t
def hide(name='hide'):
    """Bare hide: blotched, veined, creased over the bones, a waxy shine where it is stretched thin."""
    if name in parts._MATS: return parts._MATS[name]
    t = own(name); c = t.attr('Col'); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(2.6, 6, 0.66, None, 0.7), 0.42, 0.70), 0.55), c, lin('#2a2620')); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(5.5, 6, 0.7, None, 0.3), 0.52, 0.72), 0.40), c, lin('#a29a84')); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(15, 4, 0.7), 0.58, 0.72), 0.5), c, lin('#1d1a17'))
    vein = t.ramp(t.voro(4.6, 'DISTANCE_TO_EDGE', (1, 1, 0.7)), 0.035, 0.0); c = t.mix(t.math('MULTIPLY', vein, 0.22), c, lin('#4a2f34')); e = t.edge(0.05); c = t.mix(t.math('MULTIPLY', e, 0.30), c, lin('#b9ac94')); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.30), 0.18, 0.92)), 0.82), c, lin('#0f0c0a'))
    crease = t.noise(9, 5, 0.6, (0.45, 1.6, 1.6), 0.9); r = t.math('ADD', t.math('MULTIPLY', t.ramp(t.noise(7, 5, 0.65), 0.3, 0.7), 0.24), 0.40)
    m = t.done(c, r, 0, [(crease, 0.55, 0.035), (t.noise(26, 4, 0.65), 0.35, 0.012), (t.voro(34), 0.20, 0.008)], coat=0.12, sss=0.05); parts._MATS[name] = m; return m
def smooth(name, col, dark, light, rough=0.36, scale=1.0, coat=0.25):
    if name in parts._MATS: return parts._MATS[name]
    t = own(name); b, d, l = lin(col), lin(dark), lin(light); c = t.mix(t.ramp(t.noise(3 * scale, 6, 0.62, None, 0.5), 0.3, 0.7), d, b); c = t.mix(t.math('MULTIPLY', t.ramp(t.noise(8 * scale, 6, 0.7), 0.5, 0.74), 0.6), c, l); c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1.0, t.ramp(t.ao(0.2), 0.15, 0.92)), 0.8), c, dk(d, 0.3))
    m = t.done(c, t.math('ADD', t.math('MULTIPLY', t.ramp(t.noise(9, 5), 0.3, 0.7), 0.25), rough), 0, [(t.noise(14 * scale, 5, 0.65), 0.35, 0.02)], coat=coat, sss=0.05); parts._MATS[name] = m; return m
CL = lambda: smooth('claw', '#1c1815', '#080706', '#5a5046', 0.22, 1.6, 0.5); QU = lambda: smooth('quill', '#3a2019', '#130c0a', '#8a5a3e', 0.30, 1.4, 0.35); EA = lambda: smooth('ear', '#4c463c', '#262019', '#8a7f6a', 0.5, 1.0, 0.1); IE = lambda: smooth('inear', '#8a5a4c', '#4c2a24', '#b58472', 0.5, 1.0, 0.1)
GU = lambda: smooth('gum', '#6e1f20', '#2c0a0c', '#a84a44', 0.25, 1.5, 0.6); TO = lambda: smooth('tooth', '#e6dcc0', '#a08c60', '#fff8e4', 0.20, 1.5, 0.6); EY = lambda: glow('emberglow', '#ff2a08', '#ff8a20', 2.2); NO = lambda: plain('nostril', '#060303', 0.9); PU = lambda: plain('pupil', '#0a0302', 0.05, 0.0, 1.0); LI = lambda: smooth('lid', '#2c2622', '#120e0c', '#5a5046', 0.4, 1.5)
# ------------------------------------------------------------------ his colours: slate along the back, olive grey on the flanks, pale and bluish below, sooty hands, feet and muzzle, rings on the tail
hx = lambda h: np.array(lin(h)[:3]); SL, OL, PA, SO, RG = (hx(h) for h in ('#383a3a', '#5a4f3e', '#7a6a58', '#231f1c', '#a08f72'))
def coat(P, tags):
    n = len(P); C = np.zeros((n, 3)); x, y, z = P.T; T = np.array(tags)
    sp = np.interp(x, [-1.3, -0.85, -0.46, -0.04, 0.37, 0.87, 1.33, 1.9], [1.50, 1.60, 1.76, 1.79, 1.71, 1.74, 2.03, 1.95]); up = np.clip((z - sp + 0.34) / 0.42, 0, 1)[:, None]; C = PA * (1 - up) + OL * up; top = np.clip((z - sp - 0.02) / 0.16, 0, 1)[:, None]; C = C * (1 - top) + SL * top
    for tag, a, b, c in (('arm', 'fore', 0.9, SO), ('leg', 'shin', 0.9, SO)):
        w = np.isin(T, [tag]); k = np.clip((1.45 - z) / 1.30, 0, 1)[:, None] ** 1.3; D_ = OL * (1 - k) + SO * k; C = np.where(w[:, None], D_, C)
    w = T == 'paw'; C[w] = SO * 0.9; w = T == 'tail'; t = np.clip((-1.05 - x) / 2.3, 0, 1); ring = np.clip(np.sin(t * 2.3 * math.tau / 0.36) * 2.2 + 0.1, 0, 1)[:, None]; R_ = OL * (1 - t[:, None]) + SL * t[:, None]; C = np.where(w[:, None], (R_ * 0.62) * (1 - ring * 0.9) + RG * 0.95 * ring * 0.9, C)
    w = np.isin(T, ['head', 'jaw']); q = (P - np.array(F0['head'].translation)) @ np.array(F0['head'])[:3, 0]; k = np.clip((q - 0.22) / 0.34, 0, 1)[:, None]; C = np.where(w[:, None], (OL * 0.92) * (1 - k) + SO * 1.35 * k, C); w = T == 'socket'; C[w] = SO * 0.7; w = T == 'rib'; C[w] = C[w] * 0.74 + RG * 0.24; return np.clip(C, 0, 1), None
# ------------------------------------------------------------------ the body, in one piece
TR = np.array([(-1.15, .12, 1.56, .14), (-.95, .195, 1.58, .21), (-.70, .195, 1.63, .20), (-.46, .160, 1.72, .170), (-.20, .185, 1.72, .195), (.05, .245, 1.67, .265), (.30, .285, 1.60, .335), (.55, .280, 1.565, .350), (.80, .205, 1.60, .28), (.95, .15, 1.68, .20)])
trunk = lambda x: tuple(float(np.interp(x, TR[:, 0], TR[:, i])) for i in (1, 2, 3)) # half as wide, middle, half as high
def torso(b):
    for x in np.linspace(-1.15, 0.92, 30): hw, zc, hh = trunk(x); b.ball((x, 0, zc), (0.115, hw, hh))
    b.chain([L('pelvis', -0.24, 0, 0.05), L('pelvis', 0.05, 0, 0.08), L('spine1', 0.0, 0, 0.11), L('spine2', 0.0, 0, 0.13), L('chest', 0.0, 0, 0.15), L('chest', 0.36, 0, 0.15), L('neck1', 0.1, 0, 0.08), L('neck2', 0.15, 0, 0.08)], [0.10, 0.105, 0.095, 0.095, 0.10, 0.10, 0.09, 0.08])
    for i in range(17): # every joint of the spine shows
        t = i / 16; x = np.interp(t, [0, 1], [-1.18, 0.95]); z = float(np.interp(x, [-1.1, -0.85, -0.46, -0.04, 0.37, 0.87, 1.0], [1.60, 1.70, 1.875, 1.925, 1.87, 1.85, 1.92])); b.ball((x, 0, z + 0.05), (0.048, 0.042, 0.050))
    for s in (1, -1):
        for i in range(9): # ribs, just under the hide: each leans back on its way down
            x0 = 0.60 - i * 0.112; P = []
            for a in np.linspace(0.45, 2.50 - 0.10 * max(0, i - 4), 10): x = x0 - 0.16 * (1 - math.cos(a)) * (0.7 + 0.05 * i); hw, zc, hh = trunk(x); P.append(V((x, s * (hw - 0.004) * math.sin(a), zc + (hh - 0.004) * math.cos(a))))
            b.chain(P, [0.018, 0.024, 0.028, 0.030, 0.031, 0.031, 0.030, 0.028, 0.024, 0.014], 'rib', 1)
        b.ball(L('pelvis', 0.04, s * 0.150, 0.09), (0.16, 0.060, 0.07), rot=(0, D2(-20), 0)); b.ball(L('pelvis', -0.22, s * 0.11, 0.0), (0.10, 0.09, 0.09)) # hip bones
        b.ball(L('chest', 0.06, s * 0.235, 0.07), (0.25, 0.055, 0.17), rot=(s * 0.35, D2(-38), 0)); b.chain([L('chest', 0.22, s * 0.19, 0.18), L('chest', 0.06, s * 0.28, 0.06), L('chest', -0.10, s * 0.27, -0.10)], [0.035, 0.040, 0.03]) # shoulder blade
        b.chain([L('chest', 0.44, s * 0.05, -0.38), L('chest', 0.40, s * 0.20, -0.18), L('chest', 0.24, s * 0.33, -0.08)], [0.03, 0.035, 0.04]) # collar bone
    b.chain([L('chest', 0.34, 0, -0.10), L('neck1', 0.06, 0, -0.02), L('neck2', 0.0, 0, 0), L('neck2', 0.24, 0, 0.0)], [0.215, 0.165, 0.140, 0.135]); [b.chain([L('chest', 0.42, s * 0.10, -0.30), L('neck1', 0.16, s * 0.11, -0.10), L('neck2', 0.16, s * 0.105, 0.0)], [0.035, 0.040, 0.035]) for s in (1, -1)]
def limbs(b):
    for s, q in ((1, 'L'), (-1, 'R')):
        a = lambda n, x, y=0.0, z=0.0: L(n + q, x, s * y, z)
        # arms: a round shoulder, a stringy upper arm, a knob of an elbow, two bones showing in the forearm
        b.chain([a('arm', -0.04, -0.02, 0), a('arm', 0.20, 0, 0.02), a('arm', 0.52, 0, 0.0), a('arm', 0.80, 0, 0)], [0.155, 0.125, 0.085, 0.080], 'arm'); b.chain([a('arm', 0.12, 0.0, 0.024), a('arm', 0.32, 0.0, 0.06), a('arm', 0.52, 0.0, 0.018)], [0.039, 0.07, 0.035], 'arm'); b.ball(a('arm', 0.80, 0, -0.03), (0.082, 0.078, 0.082), 'arm')
        b.chain([a('fore', 0.0), a('fore', 0.22, 0, 0.015), a('fore', 0.55), a('fore', 0.86)], [0.080, 0.088, 0.055, 0.056], 'arm'); b.chain([a('fore', 0.06, 0.04, -0.02), a('fore', 0.45, 0.032, -0.015), a('fore', 0.84, 0.035, 0)], [0.045, 0.028, 0.034], 'arm'); b.chain([a('fore', 0.10, -0.04, 0.02), a('fore', 0.50, -0.03, 0.01), a('fore', 0.84, -0.035, 0)], [0.04, 0.026, 0.034], 'arm')
        b.ball(a('hand', 0.08, 0, -0.01), (0.12, 0.095, 0.052), 'paw'); b.ball(a('hand', -0.01, 0, 0), (0.07, 0.072, 0.062), 'paw')
        for i, y in enumerate((-0.085, -0.03, 0.03, 0.085)): l = (0.25, 0.30, 0.29, 0.23)[i]; b.chain([a('hand', 0.12, y, 0.0), a('hand', 0.12 + l * 0.45, y * 1.45, 0.045), a('hand', 0.12 + l, y * 1.75, -0.035)], [0.036, 0.031, 0.027], 'paw', 3); b.ball(a('hand', 0.12 + l * 0.48, y * 1.47, 0.04), 0.036, 'paw')
        b.chain([a('hand', 0.03, -0.08, -0.01), a('hand', 0.12, -0.155, -0.01), a('hand', 0.20, -0.175, -0.05)], [0.036, 0.029, 0.025], 'paw', 3)
        # legs: a long lean thigh, a knee cap, a calf that ends in one sinew, the long foot of something that leaps
        b.chain([a('thigh', 0.00, -0.03, 0.05), a('thigh', 0.24, 0, 0.02), a('thigh', 0.55, 0, 0.0), a('thigh', 0.86)], [0.165, 0.175, 0.118, 0.090], 'leg'); b.chain([a('thigh', 0.12, 0.01, -0.028), a('thigh', 0.39, 0.01, -0.07), a('thigh', 0.66, 0.01, -0.021)], [0.052, 0.095, 0.048], 'leg'); b.chain([a('thigh', 0.1, 0.03, 0.028), a('thigh', 0.36, 0.03, 0.07), a('thigh', 0.62, 0.03, 0.021)], [0.047, 0.085, 0.043], 'leg'); b.ball(a('thigh', 0.87, 0, 0.02), (0.095, 0.088, 0.095), 'leg')
        b.chain([a('shin', 0.0), a('shin', 0.25, 0, -0.01), a('shin', 0.60), a('shin', 0.90)], [0.088, 0.088, 0.052, 0.052], 'leg'); b.chain([a('shin', 0.05, 0.0, -0.026), a('shin', 0.27, 0.0, -0.065), a('shin', 0.48, 0.0, -0.019)], [0.034, 0.062, 0.031], 'leg'); b.chain([a('shin', 0.42, 0, -0.07), a('shin', 0.72, 0, -0.075), a('shin', 0.95, 0, -0.07)], [0.032, 0.020, 0.030], 'leg'); b.ball(a('meta', 0.0, 0, 0), (0.066, 0.060, 0.072), 'leg')
        b.chain([a('meta', 0.0), a('meta', 0.28), a('meta', 0.52)], [0.056, 0.043, 0.054], 'leg'); b.ball(a('foot', 0.04, 0, -0.01), (0.12, 0.100, 0.055), 'paw')
        for i, y in enumerate((-0.075, 0.0, 0.075)): l = (0.25, 0.31, 0.25)[i]; b.chain([a('foot', 0.06, y, 0.0), a('foot', 0.06 + l * 0.5, y * 1.7, 0.05), a('foot', 0.06 + l, y * 2.1, -0.035)], [0.046, 0.039, 0.034], 'paw', 3); b.ball(a('foot', 0.06 + l * 0.52, y * 1.7, 0.045), 0.044, 'paw')
        b.chain([a('meta', 0.36, 0, -0.03), a('meta', 0.46, 0, -0.10), a('meta', 0.52, 0, -0.17)], [0.030, 0.026, 0.02], 'paw', 3)
def tail(b):
    P = [L('pelvis', -0.12, 0, 0.04)] + [L(f'tail{i}', 0) for i in range(1, 6)] + [L('tail5', 0.46)]; b.chain(P, [0.150, 0.100, 0.070, 0.052, 0.040, 0.030, 0.012], 'tail', 6); Q, R = smoothed(P, [0.150, 0.100, 0.070, 0.052, 0.040, 0.030, 0.012], 5); [b.ball(q + V((0, 0, r * 0.62)), (0.040, r * 0.5, r * 0.62), 'tail') for q, r in list(zip(Q, R))[3:-3:2]]
HK = 1.20 # how much larger his head is than it was drawn
H = lambda x, y=0.0, z=0.0: L('head', x * HK, y * HK, z * HK)
JW = lambda x, y=0.0, z=0.0: L('jaw', x * HK, y * HK, z * HK)
def skull(b):
    n0 = len(b.b)
    b.ball(H(0.13, 0, 0.055), (0.215, 0.180, 0.180), 'head'); b.ball(H(-0.03, 0, 0.0), (0.17, 0.150, 0.155), 'head'); b.chain([H(0.20, 0, -0.005), H(0.36, 0, -0.015), H(0.455, 0, -0.030)], [0.150, 0.118, 0.088], 'head'); b.ball(H(0.28, 0, -0.060), (0.235, 0.140, 0.050), 'head')
    for s in (1, -1):
        b.chain([H(0.335, s * 0.020, 0.085), H(0.345, s * 0.070, 0.105), H(0.300, s * 0.150, 0.150), H(0.19, s * 0.205, 0.165), H(0.09, s * 0.185, 0.13)], [0.030, 0.042, 0.044, 0.036, 0.02], 'head') # the brow: low in the middle, up at the ends
        b.chain([H(0.345, s * 0.105, 0.000), H(0.24, s * 0.185, 0.005), H(0.08, s * 0.170, 0.0)], [0.030, 0.040, 0.03], 'head'); b.chain([H(0.40, s * 0.10, -0.02), H(0.30, s * 0.155, -0.045), H(0.16, s * 0.165, -0.06)], [0.020, 0.024, 0.018], 'head') # cheek bone, the crease of a snarl
        for k in range(3): b.chain([H(0.24 - k * 0.075, s * 0.012, 0.215 + 0.010 * (k == 1)), H(0.27 - k * 0.08, s * 0.065, 0.205), H(0.22 - k * 0.07, s * 0.130, 0.180)], [0.012, 0.020, 0.010], 'head', 3) # furrows
        for k in range(3): b.chain([H(0.335 + k * 0.042, s * 0.030, 0.095 - k * 0.018), H(0.350 + k * 0.042, s * 0.070, 0.060 - k * 0.018), H(0.345 + k * 0.040, s * 0.105, 0.010 - k * 0.012)], [0.013, 0.017, 0.010], 'head', 3) # wrinkles over the muzzle
        # the nose: a horseshoe of skin round each nostril, a folded leaf standing over them
        b.chain([H(0.535, s * 0.014, -0.050), H(0.530, s * 0.066, -0.066), H(0.505, s * 0.118, -0.030), H(0.495, s * 0.112, 0.026), H(0.510, s * 0.062, 0.060), H(0.525, s * 0.020, 0.030)], [0.016, 0.021, 0.024, 0.022, 0.020, 0.014], 'head', 4)
        b.chain([H(0.500, s * 0.050, 0.062), H(0.470, s * 0.085, 0.100), H(0.435, s * 0.060, 0.150), H(0.415, s * 0.012, 0.195)], [0.017, 0.019, 0.016, 0.010], 'head', 4)
        b.chain([H(0.500, s * 0.040, -0.098), H(0.455, s * 0.110, -0.096), H(0.30, s * 0.150, -0.088), H(0.10, s * 0.145, -0.06)], [0.024, 0.027, 0.026, 0.02], 'head') # lip
    b.ball(H(0.465, 0, 0.100), (0.016, 0.062, 0.075), 'head', rot=(0, D2(-28), 0)); b.chain([H(0.520, 0, -0.02), H(0.505, 0, 0.05), H(0.455, 0, 0.13), H(0.415, 0, 0.19)], [0.014, 0.018, 0.016, 0.008], 'head')
    larger(b, n0)
def larger(b, n0): # the thickness of what was drawn in the head's own size
    for i in range(n0, len(b.b)): a, c, ra, rb, t, f, fl = b.b[i]; b.b[i] = (a, c, tuple(v * HK for v in ra), rb, t, f, fl) if fl is None else (a, c, ra * HK, rb * HK, t, f, fl)
def jaw(b):
    j = JW
    for s in (1, -1): b.chain([j(-0.08, s * 0.105, 0.085), j(-0.03, s * 0.122, 0.02), j(0.12, s * 0.135, -0.03), j(0.28, s * 0.105, -0.035), j(0.395, s * 0.04, -0.03)], [0.062, 0.060, 0.044, 0.036, 0.036], 'jaw')
    b.ball(j(0.16, 0, -0.055), (0.22, 0.10, 0.035), 'jaw'); b.ball(j(0.395, 0, -0.045), (0.045, 0.055, 0.042), 'jaw')
    larger(b, 0)
def horned(P, r, m, n=9): return limb(P, list(np.linspace(r, 0.0, len(P))), m, n, 4, round_=False, name='claw')
def grid(P, m, thick, name):
    bm = bmesh.new(); v = [[bm.verts.new(p) for p in r] for r in P]
    for A, B in zip(v, v[1:]):
        for i in range(len(A) - 1): bm.faces.new((A[i], A[i + 1], B[i + 1], B[i]))
    o = _add(bm, name, m, smooth=True); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = thick; s.offset = 0; return o
def ear(q, s):
    n, k = 20, 13; U = np.linspace(0, 1, n); Q = np.linspace(-1, 1, k); w = lambda u: float(np.interp(u, [0, 0.10, 0.25, 0.42, 0.60, 0.78, 0.92, 1], [0.13, 0.205, 0.245, 0.225, 0.155, 0.080, 0.035, 0.008])); rag = lambda u, c: -0.030 * max(0, math.sin(u * 23 + c)) * (u > 0.25) # bitten edges
    def p(u, c, d=0.0): a = c * 1.15 * (1 - 0.35 * u); ww = w(u) + (rag(u, s) if abs(c) > 0.9 else 0); bend = 0.16 * u ** 2.2; return L('ear' + q, u * 1.04 - 0.08, s * (ww * math.sin(a) / math.sin(1.15) - 0.12 * u * u), 0.14 * (1 - math.cos(a)) * (1 - 0.5 * u) * 1.5 - 0.02 - bend + d) # opens forward and out, the tip bent back
    grid([[p(u, c) for c in Q] for u in U], EA(), 0.020, 'ear'); grid([[p(u, c * 0.86, 0.016) for c in Q] for u in U[1:-3]], IE(), 0.006, 'ear')
    for c in (-0.55, -0.1, 0.35): limb([p(u, c * (1 - 0.5 * u), 0.016) for u in np.linspace(0.05, 0.80, 7)], list(np.linspace(0.016, 0.004, 7)), IE(), 6, 1, name='vein')
    limb([p(u, -1) for u in U], [0.017] * (n - 1) + [0.006], EA(), 7, 1); limb([p(u, 1) for u in U], [0.017] * (n - 1) + [0.006], EA(), 7, 1)
def face():
    for s in (1, -1):
        e = H(0.268, s * 0.126, 0.072); d = (F0['head'].to_3x3() @ V((0.80, s * 0.60, 0.10))).normalized(); blob(tuple(e), 0.060 * HK, EY(), n=18, name='eyeball'); blob(tuple(e + d * 0.053 * HK), (0.017, 0.017, 0.040), PU(), n=10, name='pupil')
        u = F0['head'].to_3x3() @ V((0, 0, 1)); t = d.cross(u).normalized(); u = t.cross(d).normalized(); rim = lambda a: e + d * (0.030 + 0.008 * math.cos(2 * a)) * HK + (t * math.cos(a) + u * math.sin(a) * 0.78) * 0.060 * HK; limb([rim(a) for a in np.linspace(0, math.tau, 21)], [0.017] * 21, LI(), 7, 1, name='lid')
        blob(tuple(H(0.502, s * 0.064, -0.004)), (0.030, 0.040, 0.044), NO(), n=12, name='nostril')
        horned([H(0.440, s * 0.098, -0.085), H(0.465, s * 0.108, -0.19), H(0.435, s * 0.100, -0.315)], 0.032, TO()); [horned([H(x, s * y, -0.090), H(x, s * y * 1.01, -0.090 - l)], 0.015, TO(), 7) for x, y, l in ((0.505, 0.030, 0.06), (0.395, 0.118, 0.075), (0.335, 0.135, 0.06), (0.275, 0.145, 0.05), (0.215, 0.148, 0.04))]
        j = JW; horned([j(0.365, s * 0.060, 0.0), j(0.375, s * 0.066, 0.08), j(0.355, s * 0.062, 0.155)], 0.024, TO()); [horned([j(x, s * y, 0.0), j(x, s * y, l)], 0.014, TO(), 7) for x, y, l in ((0.405, 0.022, 0.05), (0.30, 0.098, 0.065), (0.24, 0.115, 0.05), (0.18, 0.124, 0.04))]
    blob(tuple(H(0.27, 0, -0.082)), (0.26, 0.135, 0.026), GU(), n=18, name='gum'); limb([JW(0.02, 0, 0.0), JW(0.18, 0, 0.022), JW(0.32, 0, 0.012), JW(0.395, 0, 0.022)], [0.060, 0.058, 0.045, 0.018], GU(), 10, 4, name='tongue'); blob(tuple(JW(0.16, 0, -0.028)), (0.24, 0.112, 0.034), GU(), n=16, name='gum')
def quills():
    X = np.linspace(-1.12, 1.16, 21)
    for i, x in enumerate(X):
        z = float(np.interp(x, [-1.1, -0.85, -0.46, -0.04, 0.37, 0.87, 1.10, 1.3], [1.64, 1.75, 1.92, 1.97, 1.91, 1.90, 2.02, 2.20])); l = 0.16 + 0.42 * math.exp(-((x - 0.25) / 0.62) ** 2) + (0.05 if i % 2 else 0); back = 0.62 * l; r = 0.030 + 0.022 * l
        for s in ((0,) if i % 2 == 0 else (0.055, -0.055)): k = 1.0 if s == 0 else 0.72; horned([(x + 0.02, s, z - 0.05), (x - back * 0.22 * k, s * 1.8, z + l * 0.50 * k), (x - back * k, s * 2.6, z + l * k)], r, QU(), 8)
def claws():
    for s, q in ((1, 'L'), (-1, 'R')):
        a = lambda n, x, y=0.0, z=0.0: L(n + q, x, s * y, z)
        for i, y in enumerate((-0.085, -0.03, 0.03, 0.085)): l = 0.12 + (0.25, 0.30, 0.29, 0.23)[i] - 0.03; horned([a('hand', l, y * 1.72, -0.018), a('hand', l + 0.10, y * 1.95, 0.0), a('hand', l + 0.19, y * 2.1, -0.06), a('hand', l + 0.235, y * 2.1, -0.15)], 0.031, CL())
        horned([a('hand', 0.18, -0.172, -0.035), a('hand', 0.26, -0.185, -0.05), a('hand', 0.30, -0.18, -0.13)], 0.026, CL())
        for i, y in enumerate((-0.075, 0.0, 0.075)): l = 0.06 + (0.25, 0.31, 0.25)[i] - 0.03; horned([a('foot', l, y * 2.05, -0.015), a('foot', l + 0.10, y * 2.3, 0.01), a('foot', l + 0.19, y * 2.45, -0.03), a('foot', l + 0.23, y * 2.45, -0.095)], 0.037, CL())
        horned([a('meta', 0.50, 0, -0.155), a('meta', 0.54, 0, -0.22), a('meta', 0.62, 0, -0.25)], 0.022, CL())
# ------------------------------------------------------------------ the same rule as chupaSkin in src/game/chupaPose.ts
RA = np.array([np.array(m).reshape(4, 4) for m in J['rest']]); TH = np.array(J['thick'])
def weights(P): # P in the game's axes
    O, X = RA[:, 3, :3], RA[:, 0, :3]; d = P[:, None] - O[None]; t = np.clip((d * X[None]).sum(-1), 0, TH[None, :, 0]); D = np.linalg.norm(d - X[None] * t[..., None], axis=-1) - TH[None, :, 1]; b = D.argmin(1); s = np.minimum(TH[b, 2][:, None], TH[None, :, 2]); k = np.clip(1 - (D - D.min(1)[:, None]) / s, 0, None) ** 2
    cut = np.sort(k, 1)[:, -4][:, None]; k = np.where(k >= cut, k, 0); return k / k.sum(1)[:, None]
def bend(pose):
    S = np.array([np.array(m).reshape(4, 4).T for m in J['poses'][pose]])
    for o in parts.OBJ:
        me = o.data; n = len(me.vertices); v = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); G = np.stack([v[:, 0], v[:, 2], -v[:, 1], np.ones(n)], 1); out = np.empty((n, 3))
        for i in range(0, n, 40000): w = weights(G[i:i + 40000, :3]); out[i:i + 40000] = np.einsum('nb,bij,nj->ni', w, S, G[i:i + 40000], optimize=True)[:, :3]
        me.vertices.foreach_set('co', np.stack([out[:, 0], -out[:, 2], out[:, 1]], 1).astype(np.float32).ravel()); me.update()
def build(look, pose):
    fresh(); vx = 0.020 if FP else 0.018; b = Body(); torso(b); limbs(b); tail(b); skin(b, hide(), coat, voxel=vx, smooth=3, name='skin', disp=0.012); b = Body(); skull(b); skin(b, hide(), coat, voxel=0.011, smooth=1, name='skull', disp=0.004); b = Body(); jaw(b); skin(b, hide(), coat, voxel=0.013, smooth=2, name='jaw', disp=0.004)
    [ear(q, s) for s, q in ((1, 'L'), (-1, 'R'))]; face(); quills(); claws(); bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    for o in parts.OBJ: # everything as plain corners where it was made
        M = o.matrix_world.copy()
        if o.modifiers: me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
        o.data.transform(M); o.matrix_world = Matrix(); n = len(o.data.vertices); v = np.empty(n * 3, np.float32); o.data.vertices.foreach_get('co', v); a = o.data.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', v); [setattr(p, 'use_smooth', True) for p in o.data.polygons]
    if pose >= 0: bend(pose)
    bpy.context.view_layer.update(); return parts.OBJ
if __name__ == '__main__': # python chupa.py look out.png px pose[@heading,elevation[,zoom,x,z]] ... : a quick look from anywhere
    out, px = sys.argv[2], int(sys.argv[3]); ims = []
    for q in sys.argv[4:]:
        p, _, v = q.partition('@'); v = [float(x) for x in (v or '-30,12').split(',')]; hd, el = v[:2]; zo, cx, cz = (v[2:] + [5.4, -0.5, 1.35][len(v) - 2:])[:3]; build('chupa', int(p)); mirror_all(); sc, rig = setup(px, int(os.environ.get('SPP', 24)), zo, 1.3); real.daylight(sc, rig); co = sc.camera; e = D2(el); d = V((0, -math.cos(e), math.sin(e))); R = Matrix.Rotation(D2(hd), 3, 'Z'); rig.rotation_euler = (0, 0, D2(hd)); co.location = d * 40 + R.inverted() @ V((cx, 0, cz)); co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=14); g = _add(bm, 'floor', plain('floor', '#a08a6a', 0.9)); sc.render.filepath = f'/tmp/chupa_{os.getpid()}_{len(ims)}.png'; bpy.ops.render.render(write_still=True); ims.append(Image.open(sc.render.filepath).convert('RGB').copy())
    o = Image.new('RGB', (px * len(ims), px)); [o.paste(m, (i * px, 0)) for i, m in enumerate(ims)]; o.save(out)
