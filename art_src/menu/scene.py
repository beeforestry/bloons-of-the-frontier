"""python scene.py renders_dir public/assets/menu : the main menu's picture and the things that move in front of it.
The place is the game's own key art (public/assets/campaign/last-signal.webp). The tiltrotor is lifted out of it (so it can hover), the sky behind it is healed,
a garrison of the map's own troops stands on the wall, and the heroes, airship, ship and balloons come from hero.py, the title from logo.py.
Needs pillow, numpy, scipy, opencv-python-headless. Coordinates are the key art's own pixels (1420 x 799)."""
import sys, os
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ND
R, OUT = sys.argv[1:3]; HERE = os.path.dirname(os.path.abspath(__file__)); os.makedirs(OUT, exist_ok=True)
key = np.asarray(Image.open(os.path.join(HERE, '../../public/assets/campaign/last-signal.webp')).convert('RGB')); H, W = key.shape[:2]
S = 900 / H # the picture's own size in the game: 1600 x 900
def cut(f): i = Image.open(os.path.join(R, f + '.png')).convert('RGBA'); return i.crop(i.getbbox())
def save(im, name, q=82): p = os.path.join(OUT, name + '.webp'); im.save(p, quality=q, method=6, alpha_quality=88, exact=False); print(name, im.size, os.path.getsize(p) // 1000, 'kB')
# ---- the tiltrotor out, sky over the hole
m = np.zeros((H, W), np.uint8)
cv2.fillPoly(m, [np.array([(852, 165), (880, 138), (920, 118), (985, 118), (990, 132), (1012, 128), (1060, 108), (1006, 110), (1008, 88), (1070, 70), (1140, 46), (1162, 56), (1104, 84), (1116, 110), (1126, 140), (1110, 158), (1068, 162), (1074, 188), (1040, 208), (940, 212), (913, 198), (908, 168), (860, 186)])], 255); m = cv2.dilate(m, np.ones((5, 5)))
sh = cv2.warpAffine(key, np.float32([[1, 0, 180], [0, 1, 40]]), (W, H), borderMode=cv2.BORDER_REFLECT); ys, xs = np.where(m > 0)
sky = cv2.seamlessClone(sh, key.copy(), m.copy(), (int(xs.min() + xs.max()) // 2, int(ys.min() + ys.max()) // 2), cv2.NORMAL_CLONE)
d = np.abs(key.astype(float) - sky.astype(float)).max(2); a = np.clip((ND.gaussian_filter(sky.astype(float).mean(2) - key.astype(float).mean(2), 0.7) - 15) / 42, 0, 1); body = ND.binary_closing(ND.binary_opening(d > 46), iterations=5); body = ND.binary_fill_holes(body); lab, n = ND.label(body); big = np.isin(lab, [i + 1 for i, c in enumerate(ND.sum(body, lab, range(1, n + 1))) if c > 250]); near = ND.gaussian_filter(ND.binary_dilation(big, iterations=34).astype(float), 6)
a = np.maximum(a * near, ND.gaussian_filter((ND.binary_erosion(big, iterations=1)).astype(float), 0.8)) * ND.gaussian_filter((m > 0).astype(float), 1.5)
c = (key - sky * (1 - a[..., None])) / np.maximum(a[..., None], 0.05); heli = Image.fromarray(np.dstack([c.clip(0, 255), (a * 255).clip(0, 255)]).astype(np.uint8)).crop((850, 40, 1166, 216)); heli = heli.resize((int(heli.width * 1.5), int(heli.height * 1.5)), Image.LANCZOS)
# ---- the picture, a little larger, with a garrison on the wall
big_ = Image.fromarray(sky).resize((int(W * S * 2), 1800), Image.LANCZOS).convert('RGBA'); K = S * 2; clean = big_.copy()
def put(f, x, top, h, dim=1.0, flip=False):
    i = cut(f); i = i.resize((max(1, int(i.width * h * K / i.height)), int(h * K)), Image.LANCZOS); i = i.transpose(0) if flip else i; q = np.asarray(i).astype(float); q[..., :3] = q[..., :3] * dim + np.array([40, 30, 28]) * (1 - dim) * 0.6; i = Image.fromarray(q.clip(0, 255).astype(np.uint8)); big_.alpha_composite(i, (int(x * K - i.width / 2), int(top * K)))
for f, x, h in (('ranger_2_6_175', 1008, 50), ('marine_1_6_180', 1052, 52), ('line_watch_2_6_185', 1098, 52), ('marine_1_6_180', 1186, 52), ('paladin_2_6_200', 1222, 54), ('line_watch_2_6_185', 1330, 52), ('marine_1_6_180', 1384, 53)): put(f, x, 397 - h * 0.74 - (x - 1000) * 0.012, h, 0.92)
wall = Image.new('L', big_.size, 0); ImageDraw.Draw(wall).polygon([(int(x * K), int(y * K)) for x, y in ((960, 399), (1100, 393), (1230, 391), (1420, 388), (1420, 799), (960, 799))], fill=255); big_.paste(clean, (0, 0), wall.filter(ImageFilter.GaussianBlur(1)))
mast = Image.new('L', big_.size, 0); ImageDraw.Draw(mast).polygon([(int(x * K), int(y * K)) for x, y in ((1230, 300), (1276, 300), (1276, 400), (1230, 400))], fill=255); big_.paste(clean, (0, 0), mast)
pic = big_.convert('RGB').resize((int(round(W * S)), 900), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 60, 2)); save(pic, 'scene', 80)
# ---- what moves where in the picture (menuScene.ts): red = sea, green = clouds, blue = grass
M = np.zeros((H, W, 3), np.uint8)
def area(ch, pts): z = np.zeros((H, W), np.uint8); cv2.fillPoly(z, [np.array(pts)], 255); M[..., ch] = np.maximum(M[..., ch], z)
area(0, [(0, 505), (440, 505), (520, 545), (640, 590), (730, 615), (700, 640), (610, 690), (520, 715), (440, 770), (330, 799), (0, 799)])
area(1, [(0, 0), (1420, 0), (1420, 330), (1180, 335), (1150, 300), (990, 360), (860, 300), (850, 385), (700, 395), (540, 430), (450, 470), (0, 480)])
area(2, [(620, 799), (760, 730), (900, 690), (1000, 640), (1110, 560), (1420, 440), (1420, 799)])
for p, r in (((917, 305), 92), ((1258, 200), 105), ((1160, 322), 40)): z = np.zeros((H, W), np.uint8); cv2.circle(z, p, r, 255, -1); M[..., 1][z > 0] = 0
M[40:440, 1225:1300, 1] = 0; M[420:690, 1090:1400, 2] = np.minimum(M[420:690, 1090:1400, 2], 90)
Image.fromarray(np.dstack([ND.gaussian_filter(M[..., i].astype(float), 11) for i in range(3)]).clip(0, 255).astype(np.uint8)).resize((240, 135), Image.LANCZOS).save(os.path.join(OUT, 'flow.webp'), quality=70, method=6)
# ---- heroes: the picture's colours, feet in the grass
def hero(f, name, h, q=84, grass=0.0, warm=(1.06, 0.97, 0.86), seed=1, lift=1.0):
    i = cut(f); i = i.resize((int(i.width * h / i.height), h), Image.LANCZOS); A = np.asarray(i).astype(float); v = A[..., :3] / 255; l = v.mean(2, keepdims=True); v = (v * np.array(warm) * lift + np.array([0.010, 0.018, 0.022]) * (1 - l)).clip(0, 1); al = A[..., 3] / 255
    if grass: # blades of the picture's own grass stand in front of the feet
        g = np.zeros((h, i.width), np.uint8); r = np.random.default_rng(seed)
        for _ in range(int(i.width * 1.1)):
            x = r.uniform(-20, i.width + 20); L = h * grass * r.uniform(0.25, 1.0) ** 1.3; b = r.normal(-0.25, 0.35) * L; w = r.uniform(1.5, 4) * h / 700; P = [(x + b * t * t, h - L * t) for t in np.linspace(0, 1, 7)]
            for (p, q_), (s_, u), t in zip(P, P[1:], np.linspace(1, 0.15, 6)): cv2.line(g, (int(p), int(q_)), (int(s_), int(u)), 255, max(1, int(w * t * 2)), cv2.LINE_AA)
        al = al * (1 - g / 255.0); y = np.linspace(0, 1, h)[:, None]; v = v * (1 - 0.55 * np.clip((y - (1 - grass * 1.5)) / (grass * 1.5), 0, 1))[..., None]
    save(Image.fromarray((np.dstack([v, al]) * 255).clip(0, 255).astype(np.uint8)), name, q)
hero('antitank_1_6_162', 'trooper', 720, 82, 0.11); hero('dart_monkey_2_1_168', 'monkey', 420, 82, 0.0, (1.0, 0.95, 0.88)); hero('boss_zeppelin_0_205', 'zeppelin', 230, 84, 0, (1.1, 0.95, 0.85), lift=1.25); hero('ship_6_0_165', 'ship', 120, 82, 0, (0.95, 0.95, 0.95)); save(heli, 'heli', 84)
# the boulder the monkey stands on, for the upright phone picture, where he stands elsewhere
rk = np.asarray(pic.crop((int(505 * S), int(690 * S), int(725 * S), 900))).astype(float); hh, ww = rk.shape[:2]; rm = np.zeros((hh, ww), np.uint8); cv2.fillPoly(rm, [np.array([(int((x - 505) * S), int((y - 690) * S)) for x, y in ((505, 799), (512, 772), (532, 748), (560, 722), (590, 706), (625, 700), (655, 708), (668, 722), (690, 742), (716, 772), (725, 799))])], 255); save(Image.fromarray(np.dstack([rk, ND.gaussian_filter(rm.astype(float), 2.2) * np.clip((hh - np.arange(hh)) / 26, 0, 1)[:, None]]).clip(0, 255).astype(np.uint8)), 'rock', 80)
hero('front_b', 'card_trooper', 330, 84, 0, (1, 1, 1), lift=1.12)
b = [cut(f'bloon_{k}_0_250') for k in ('red', 'yellow', 'blue', 'green', 'pink')]; w, h = b[0].size; strip = Image.new('RGBA', (w * 5, h)); [strip.paste(i.resize((w, h)), (w * k, 0)) for k, i in enumerate(b)]; save(strip, 'bloons', 86)
lg = Image.open(os.path.join(R, 'logo2.png')); save(lg.resize((1000, int(lg.height * 1000 / lg.width)), Image.LANCZOS), 'logo', 86)
