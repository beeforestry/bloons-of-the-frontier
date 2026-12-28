"""Bramblehead: every texture of the 3D enemy, its walls, bombs and lanes, cut out of the user's paintings (transparent PNGs).
Usage: python3 art_src/bramble_skin.py SPRITE_DIR   -> public/assets/v3/bramble_{mob,bomb,wall,shield,road,arrow}.webp
The skull is un-projected: the painting is seen as a photo of a solid of revolution (PROF) turned YAW to the side and PITCH from above,
and that photo is rolled out into angle x height. src/fps/bramble3d.ts holds the same numbers and the same atlas boxes."""
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as N
V = sys.argv[1]; out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'v3'); rs = np.random.default_rng(5)
def load(f):  # rgb with the colours bled out under the edge (so mip-maps show no rim), alpha separately
    a = np.array(Image.open(os.path.join(V, f)).convert('RGBA')).astype(float); al = a[..., 3]
    m = N.binary_erosion(al > 200, iterations=2); i = N.distance_transform_edt(~m, return_distances=False, return_indices=True); return a[..., :3][i[0], i[1]], al
def samp(im, x, y, order=3):
    if im.ndim == 2: return N.map_coordinates(im, [y, x], order=1, mode='nearest')
    return np.clip(np.dstack([N.map_coordinates(im[..., c], [y, x], order=order, mode='nearest') for c in range(3)]), 0, 255)
def crisp(a, k=0.7, s=2.2): return np.clip(a + k * (a - N.gaussian_filter(a, (s, s, 0))), 0, 255)
def lift(a, g=0.82, k=1.0): return np.clip(255 * k * (np.maximum(a, 0) / 255) ** g, 0, 255)
def strip(im, pts, hw, w, h):  # straighten a painted vine: along the polyline, hw px to each side (hw may taper)
    from scipy.interpolate import CubicSpline
    p = np.array(pts, float); d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; c = CubicSpline(d, p); t = np.linspace(0, d[-1], h); q = c(t); n = c(t, 1); n /= np.hypot(*n.T)[:, None]
    r = np.interp(t, np.linspace(0, d[-1], len(np.atleast_1d(hw))), np.atleast_1d(hw))[:, None] * np.linspace(-1, 1, w)[None]
    return samp(im, q[:, :1] - n[:, 1:] * r, q[:, 1:] + n[:, :1] * r)
def quad(im, q, w, h):  # perspective-free view of a painted quad: corners tl, tr, br, bl
    u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); q = [np.array(k, float) for k in q]
    f = lambda i: q[0][i] * (1 - u) * (1 - v) + q[1][i] * u * (1 - v) + q[2][i] * u * v + q[3][i] * (1 - u) * v; return samp(im, f(0), f(1))
class Atlas:
    def __init__(s, w, h): s.a = np.zeros((h, w, 4)); s.m = np.zeros((h, w), bool)
    def put(s, x, y, rgb, al=None): h, w = rgb.shape[:2]; s.a[y:y + h, x:x + w, :3] = rgb; s.a[y:y + h, x:x + w, 3] = 255 if al is None else al; s.m[y:y + h, x:x + w] = True
    def save(s, name, q=84, alpha=True):
        i = N.distance_transform_edt(~s.m, return_distances=False, return_indices=True); a = s.a.copy(); a[..., :3] = a[..., :3][i[0], i[1]]
        im = Image.fromarray(a.clip(0, 255).astype('uint8')); im = im if alpha else im.convert('RGB'); p = os.path.join(out, name); im.save(p, quality=q, method=6, **({'exact': True} if alpha else {})); print(name, im.size, os.path.getsize(p) // 1024, 'KB')
mob, mobA = load('mob_idle.png'); lane, laneA = load('lane_redirect.png'); bomb, bombA = load('bomb_balloon.png'); wall, wallA = load('wall_wide.png'); dam, damA = load('wall_damaged.png')
# ---- vines: four straightened strands, the claw, leaves
STR = [([(88, 150), (110, 139), (140, 145), (165, 158), (190, 175), (215, 192), (240, 203), (262, 207)], 9), ([(34, 392), (37, 365), (48, 342), (70, 326), (92, 310), (102, 295), (103, 280), (97, 268)], 9),
       ([(264, 134), (285, 148), (305, 165), (325, 180), (345, 187), (370, 184), (390, 173)], 8), ([(50, 172), (52, 198), (75, 224), (85, 245), (78, 264), (58, 280), (40, 298), (29, 318)], 6)]
strands = [lift(crisp(strip(lane, p, w, 64, 512)), 0.86) for p, w in STR]
t_ = np.linspace(0, 1, 256)[:, None, None]; claw = strands[1][100:356] * (0.92 + 0.3 * t_) * (1 - 0.62 * sum(np.exp(-((t_ * 256 - y) / 2.6) ** 2) for y in (34, 78, 118, 150))); claw = claw * (1 - 0.35 * t_ ** 3) + np.array([190, 180, 110.]) * 0.35 * t_ ** 3  # knuckle rings, paler horn tip
def leaf(im, al, box, poly=None, key=False):
    x0, y0, x1, y1 = box; X, Y = np.meshgrid(np.linspace(x0, x1, 128), np.linspace(y0, y1, 128)); c = samp(im, X, Y); a = samp(al, X, Y)
    if poly: m = Image.new('L', (128, 128)); ImageDraw.Draw(m).polygon([((x - x0) / (x1 - x0) * 128, (y - y0) / (y1 - y0) * 128) for x, y in poly], fill=255); a = np.minimum(a, np.array(m))
    if key: a = N.gaussian_filter(np.where(c[..., 1] > c[..., 0] * 1.0, 255., 0.), 1.5)
    i = N.distance_transform_edt(~N.binary_erosion(a > 150, iterations=3), return_distances=False, return_indices=True); c = c[i[0], i[1]]; return lift(crisp(c, 0.4), 0.8), a
L1 = leaf(lane, laneA, (178, 104, 209, 135), [(207, 104), (178, 110), (177, 123), (181, 129), (198, 131), (208, 122)]); L2 = leaf(lane, laneA, (13, 264, 42, 293), [(13, 293), (15, 278), (23, 268), (36, 264), (42, 272), (38, 284), (28, 290)])
# ---- the skull rolled out: x = angle around it (-180..180, 0 = the nose, + = its left), y = height (px of the painting)
AX, Y0, YAW, PITCH = 254, 150, np.radians(24), np.radians(12); CP, SP = np.cos(PITCH), np.sin(PITCH)
PROF = np.array([(9, 0), (11, 14), (16, 28), (24, 37), (33, 43), (40, 45), (43, 43), (50, 46), (54, 53), (62, 56), (67, 54), (69, 54), (73, 62), (80, 74), (95, 88), (115, 95), (135, 96), (155, 93), (175, 86), (195, 74), (215, 58), (235, 38), (246, 20), (250, 0)], float)
PH = (Y0 - PROF[:, 0]) / CP; TOP, BOT = PH[0], PH[-1]; W, H = 1024, 440
def unroll(im, th, h):
    R = np.interp(h, PH[::-1], PROF[::-1, 1]); a = th + YAW; return samp(im, AX + R * np.sin(a), Y0 - (h * CP - R * np.cos(a) * SP))
yy, xx = np.mgrid[0:mob.shape[0], 0:mob.shape[1]]; hole = np.zeros(mob.shape[:2]); hole[np.hypot(xx - 256.5, yy - 158.5) < 20.5] = 1  # eyeball and teeth are modelled: leave dark pits
mouth = Image.new('L', (512, 437)); ImageDraw.Draw(mouth).polygon([(256, 199), (272, 196), (290, 195), (307, 199), (306, 210), (298, 224), (288, 229), (274, 227), (260, 220), (252, 214)], fill=255); hole = np.maximum(N.gaussian_filter(np.array(mouth) / 255., 0.7), hole)
th, h = np.meshgrid(np.radians((np.arange(W) + .5) / W * 360 - 180), TOP + (np.arange(H) + .5) / H * (BOT - TOP)); deg = np.degrees(th); front = unroll(mob, th, h)
# the side nobody painted: plain canvas (colour of each height, grain of the forehead, the cap's own bands) and the painted vines and patches laid over it again
green = N.gaussian_filter((N.binary_dilation((front[..., 1] > front[..., 0] * 0.9) & (front[..., 1] > 42), iterations=4)).astype(float), 1.6); ok = green < 0.05; cl = slice(330, 560); rows = np.array([np.median(front[y, cl][ok[y, cl]], 0) if ok[y, cl].sum() > 12 else (np.nan,) * 3 for y in range(H)])
for c in range(3): rows[:, c] = N.gaussian_filter1d(np.interp(np.arange(H), np.where(~np.isnan(rows[:, c]))[0], rows[~np.isnan(rows[:, c]), c]), 1.2)
rows[190:] = N.gaussian_filter1d(rows, 25, axis=0)[190:]; hi = front[104:186, 440:560]; hi = hi - N.gaussian_filter(hi, (14, 14, 0)); grain = np.zeros((H, W, 3)); ws = np.zeros((H, W, 1)) + 1e-3; win = np.outer(np.hanning(82), np.hanning(120))[..., None]
for _ in range(420): y, x = int(rs.integers(-40, H - 40)), int(rs.integers(W)); ys = np.arange(82) + y; k = (ys >= 0) & (ys < H); X_ = (np.arange(120) + x) % W; p = hi[:, ::rs.choice([-1, 1])]; w_ = win ** 3; grain[np.ix_(ys[k], X_)] += (p * w_)[k]; ws[np.ix_(ys[k], X_)] += w_[k]
back = rows[:, None] + 1.5 * grain / ws + (N.gaussian_filter(rs.normal(size=(H, W)), (16, 30), mode=('nearest', 'wrap')) * 160)[..., None]
capx = 455 + np.abs((np.arange(W) + 60) % 200 - 100); capk = np.clip((98 - np.arange(H)) / 5, 0, 1)[:, None, None]; back = back * (1 - capk) + front[:, capx] * capk
for x0 in (0, 168, 858, 1010): # stitched seams down the canvas
    for y in range(100, 430): x = int(x0 + 5 * np.sin(y * 0.021 + x0)) % W; back[y, x] *= 0.35; back[y, (x + 1) % W] *= 0.5; back[y, (x + 2) % W] *= 1.15
    for y in range(112, 420, 22):
        for d in range(-9, 11): x = int(x0 + 5 * np.sin(y * 0.021 + x0)) + d; back[y + d // 5:y + d // 5 + 3, x % W] *= np.array([1.25, .5, .45])[:, None]
def decal(x0, x1, y0, y1, dx, dy, flip, key=True):
    a = green[y0:y1, x0:x1] if key else np.ones((y1 - y0, x1 - x0)); e = np.minimum(np.arange(x1 - x0), np.arange(x1 - x0)[::-1]); a = (a * np.clip(e / 6, 0, 1)[None] * np.clip(np.minimum(np.arange(y1 - y0), np.arange(y1 - y0)[::-1]) / 5, 0, 1)[:, None])[..., None]; p = front[y0:y1, x0:x1]
    if flip: a, p = a[:, ::-1], p[:, ::-1]
    X_ = (np.arange(x1 - x0) + dx) % W; Y_ = np.arange(y1 - y0) + dy; back[np.ix_(Y_, X_)] = back[np.ix_(Y_, X_)] * (1 - a) + p * a
for dx, dy, f in ((60, 72, 0), (905, 80, 1), (690, 66, 0)): decal(330, 428, 72, 372, dx, dy, f)
for dx, dy, f in ((975, 140, 0), (172, 250, 1), (800, 235, 0)): decal(576, 650, 124, 192, dx, dy, f, False)
for dx, f in ((40, 0), (180, 1), (740, 0), (900, 1)): decal(300, 420, 4, 98, dx, 4, f)
k = np.clip((deg - 46) / 6, 0, 1) + np.clip((-74 - deg) / 9, 0, 1); k = (k * k * (3 - 2 * k))[..., None]
def level(a): lum = a.mean(2); big = N.gaussian_filter(lum, (18, 30), mode=('nearest', 'wrap')); m = N.gaussian_filter1d(big[:, 330:640].mean(1), 20)[:, None]; return a * ((np.maximum(m, 1) / big) ** 0.75 * (m.max() * 0.9 / np.maximum(m, 40)) ** 0.35)[..., None]  # take out the painted light: the game has its own
skull = level(front) * (1 - k) + level(back) * k
skull = lift(crisp(skull, 0.9, 2.5) + N.gaussian_filter(rs.normal(size=(H, W)), (0.7, 0.7))[..., None] * 9, 0.84)
hk = unroll(hole, th, h)[..., None] * (1 - k); my = unroll(yy.astype(float), th, h); skull = skull * (1 - hk) + hk * (np.array([20, 11, 8.]) + np.clip((my - 206) / 22, 0, 1)[..., None] * np.array([44, 14, 10.]))
A = Atlas(1024, 1024); A.put(0, 0, skull)
for i, s in enumerate(strands): A.put(i * 66, 448, s)
A.put(264, 448, claw)
X, Y = np.meshgrid(np.linspace(235, 278, 160), np.linspace(137, 180, 160)); A.put(340, 448, lift(crisp(samp(mob, X, Y)), 0.85))
X, Y = np.meshgrid(np.linspace(291.5, 298, 64), np.linspace(197.5, 204.5, 64)); A.put(264, 712, lift(crisp(samp(mob, X, Y)), 0.7))
for i, (c, a) in enumerate((L1, L2)): A.put(340, 616 + i * 132, c, a)
def rag(box, poly, flip=False):  # torn cloth: a polygon out of the painted skirt, everything green in it turned to cloth
    x0, y0, x1, y1 = box; X, Y = np.meshgrid(np.linspace(x0, x1, 240), np.linspace(y0, y1, 280)); c = samp(mob, X, Y); m = Image.new('L', (960, 1120)); ImageDraw.Draw(m).polygon([((x - x0) / (x1 - x0) * 960, (y - y0) / (y1 - y0) * 1120) for x, y in poly], fill=255); a = np.array(m.resize((240, 280), Image.LANCZOS)).astype(float)
    ok = (c[..., 0] > c[..., 1] * 1.17) & (c.sum(2) > 110) & (a > 200); ok = N.binary_erosion(ok, iterations=2); bad = N.gaussian_filter((~ok).astype(float), 1.5)[..., None]
    gx, gy = 181 + np.abs((X - 181) % 32 - 16), 270 + np.abs((Y - 270) % 72 - 36); f = samp(mob, gx, gy) * 0.7 + 8
    c = c * (1 - bad) + f * bad; return lift(crisp(c, 0.8), 0.72, 1.05), a
A.put(512, 448, *rag((140, 243, 224, 333), [(186, 243), (222, 243), (222, 300), (219, 316), (216, 311), (211, 318), (207, 312), (203, 326), (198, 319), (193, 324), (190, 318), (184, 329), (180, 331), (177, 320), (179, 305), (174, 292), (169, 295), (163, 289), (157, 297), (153, 291), (149, 297), (144, 303), (138, 303), (149, 292), (143, 290), (150, 281), (145, 279), (155, 272), (163, 262), (172, 252)]))
A.put(760, 448, *rag((172, 240, 224, 333), [(178, 240), (222, 240), (223, 296), (219, 316), (216, 311), (211, 318), (207, 312), (203, 326), (198, 319), (193, 324), (190, 318), (184, 329), (180, 331), (177, 320), (179, 300), (173, 288), (176, 270), (174, 256)]))
cu = lift(crisp(quad(mob, [(163, 185), (178, 181), (184, 216), (171, 217)], 160, 96)), 0.8); A.put(512, 736, cu * 0.35 + cu.mean(2, keepdims=True) * np.array([1.08, .95, .72]) * 0.65); A.put(680, 736, lift(quad(mob, [(170, 262), (190, 262), (190, 282), (170, 282)], 96, 96)))
A.save('bramble_mob.webp')
# ---- the bomb: the balloon is a solid of revolution seen from straight ahead; its good middle (+-60 deg) goes around three times, mirrored
BP = np.array([(56, 22), (64, 34), (74, 41), (88, 46.5), (104, 48.5), (118, 46.5), (130, 41), (142, 32), (152, 22), (160, 11)], float); w, hh = 512, 288
t, y = np.meshgrid((np.arange(w) + .5) / w * 360, np.linspace(56, 160, hh)); q = t % 240; q = np.where(q > 120, 240 - q, q) - 60; R = np.interp(y, BP[:, 0], BP[:, 1])
bal = samp(bomb, 61.5 + R * np.sin(np.radians(q)), y); g = N.gaussian_filter(bal.mean(2), (25, 14), mode=('nearest', 'wrap')); bal *= ((g.mean(1, keepdims=True) / g) ** 0.6)[..., None]
B = Atlas(512, 512); B.put(0, 0, lift(crisp(bal, 0.8), 0.8))
X, Y = np.meshgrid(np.linspace(44, 78, 160), np.linspace(208, 244, 96)); B.put(0, 296, lift(samp(bomb, X, Y), 0.72)); B.put(0, 400, lift(quad(bomb, [(47, 50), (76, 50), (76, 56), (47, 56)], 160, 32), 0.75))
B.put(0, 440, lift(crisp(quad(bomb, [(46, 174), (77, 175), (77, 181), (46, 181)], 160, 32)), 0.75)); B.put(168, 296, strands[3][::2, ::2][:216]); B.put(208, 296, strands[0][::2, ::2][:216])
for i, (c, a) in enumerate((L1, L2)): B.put(248 + i * 68, 296, c[::2, ::2], a[::2, ::2])
X, Y = np.meshgrid(np.linspace(57, 76.5, 96), np.linspace(7, 37, 144)); fc, fa = samp(bomb, X, Y), samp(bombA, X, Y); fa = np.where((Y > 30.5) & (fc[..., 0] < 170), 0, fa); B.put(248, 364, fc, fa)
B.put(352, 364, np.full((32, 32, 3), 14.)); B.save('bramble_bomb.webp')
# ---- the wall: one bay whole and broken, the three stones, a spike, wood, strands and leaves
Q = [(77, 142.5), (236, 122), (236, 228), (78, 258)]; Wl = Atlas(1024, 1024); g = lambda a: lift(crisp(a, 0.6), 0.76)
pan = quad(wall, Q, 640, 400); Wl.put(0, 0, g(pan))
D = [(77, 143.5), (238, 123), (238, 231), (78, 260)]; Wl.put(0, 404, g(quad(dam, D, 640, 400)), quad(np.dstack([damA] * 3), D, 640, 400)[..., 0])
for i, q in enumerate(([(34, 122), (74, 118), (74, 162), (35, 168)], [(35, 169), (76, 164), (76, 217), (36, 225)], [(34, 226), (81, 220), (83, 268), (34, 278)])): Wl.put(648, i * 164, g(quad(wall, q, 200, 160)))
Wl.put(852, 0, g(quad(wall, [(20, 111), (56, 107), (73, 118), (36, 125)], 168, 160)))
for i, s in enumerate(strands[1:]): Wl.put(852 + i * 58, 164, s[:, 6:58])
X, Y = np.meshgrid(np.linspace(128, 148, 96), np.linspace(101, 134, 160)); Wl.put(648, 496, g(quad(wall, [(133, 118), (143, 118), (147, 131), (129, 132)], 96, 160)))
for i, (c, a) in enumerate((L1, L2)): Wl.put(648 + i * 132, 684, c, a)
Wl.put(752, 496, g(quad(wall, [(100, 145), (138, 139), (138, 160), (100, 166)], 96, 160))); Wl.save('bramble_wall.webp', 82)
# ---- shield glow
s = Image.open(os.path.join(V, 'wall_shield_fx.png')).convert('RGBA').crop((78, 40, 712, 270)).resize((512, 256), Image.LANCZOS); s.save(os.path.join(out, 'bramble_shield.webp'), quality=72, method=6); print('shield', os.path.getsize(os.path.join(out, 'bramble_shield.webp')) // 1024, 'KB')
# ---- the lane: a tileable mat woven from the painted strands (left half), and the arrow itself (right half)
for i, q in enumerate(strands): e = np.clip(np.arange(512) / 90, 0, 1)[:, None, None]; strands[i] = q * e + q[::-1] * (1 - e)  # ends meet
T = 1024; mat = np.zeros((T, T, 3)) + (20, 17, 8)
def lay(x0, x1, w, st, amp, ph, dark):  # one vine running the full height, wrapping round both ways
    y = np.arange(T); f = 2 * np.pi * y / T; c = x0 + amp * np.sin(f + ph) + amp * 0.45 * np.sin(2 * f + ph * 2.3); s = np.roll(np.r_[strands[st], strands[st]], int(rs.integers(512)), 0); cos = 1 / np.sqrt(1 + (np.gradient(c)) ** 2)
    for dx in range(-int(w * 1.7), int(w * 1.7) + 1):
        t = dx * cos / w; X = (np.round(c + dx).astype(int)) % T; sh = np.abs(t) > 1; k = np.where(sh, 0.45 + 0.5 * np.clip((np.abs(t) - 1) / 0.5, 0, 1), 1)[:, None]
        col = s[y, np.clip((t * 0.5 + 0.5) * 63, 0, 63).astype(int)] * dark * (1 - 0.45 * np.clip(np.abs(t), 0, 1)[:, None] ** 4); mat[y, X] = np.where(sh[:, None], mat[y, X] * k, col)
for n, (lo_w, hi_w, d) in ((26, (15, 20, 0.5)), (20, (13, 19, 0.72)), (15, (11, 17, 0.95)), (8, (5, 8, 1.05))):
    for i in range(n): lay((i + rs.random() * 0.7) * T / n, 0, rs.uniform(lo_w, hi_w) * 2, int(rs.integers(4)), rs.uniform(36, 124), rs.uniform(0, 6.28), d)
R = Atlas(512, 512); mat = mat.reshape(512, 2, 512, 2, 3).mean((1, 3)); R.put(0, 0, crisp(mat, 0.3, 1.2)); R.save('bramble_road.webp', 78, False); R = Atlas(640, 512)  # beside the arrow: two single vines for the edges
for i, q in enumerate(strands[:2]): R.put(516 + i * 62, 0, lift(q[:, 2:62], 0.9))
X, Y = np.meshgrid(np.linspace(198, 506, 504), np.linspace(4, 340, 512)); ac, aa = samp(lane, X, Y), samp(laneA, X, Y); rag_ = 214 + 9 * np.sin(Y * 0.16) + 6 * np.sin(Y * 0.41 + 1); aa = aa * np.clip((X - rag_) / 3, 0, 1); R.put(4, 0, lift(crisp(ac, 0.6), 0.7), aa); R.save('bramble_arrow.webp', 80)
