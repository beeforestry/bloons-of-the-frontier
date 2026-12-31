#!/usr/bin/env python3
"""Where feet, tracks and claws leave marks (src/data/trackGround.ts): grass and sand, not paving, walls, rocks or the sea.

One cell per 8 x 8 map px (1 m). Roads, lots, brick walks, the fort and the graveyard are traced on the map photos below; sand is told from
grass by the photo's colour. Needs <dir>/<map>.h (float32 height over the water per cell) and <map>.s (softGround.ts per cell).
usage: track_ground.py <dir> [picture dir]
"""
import base64, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CELL, C, R = 8, 552, 372
ROADS = {
    'tropical': [
        (84, [(0, 380), (280, 660), (560, 930), (700, 1080), (800, 1215), (900, 1345), (1000, 1392), (1200, 1402), (1500, 1385), (1700, 1350), (1900, 1290), (2100, 1240), (2300, 1160), (2500, 1095), (2700, 1060), (2950, 1030), (3200, 1022), (3500, 1035), (3700, 1170), (3900, 1320), (4000, 1390), (4150, 1460), (4300, 1500), (4416, 1540)]),
        (72, [(3480, 1030), (3600, 910), (3700, 830), (3800, 790), (4000, 768), (4416, 735)]), (60, [(3560, 1010), (3700, 905), (3800, 835), (3950, 812), (4416, 790)]),
        (66, [(850, 1168), (2110, 1165)]), (60, [(1945, 1190), (1945, 1290)]),
        (26, [(2000, 1430), (2150, 1410), (2300, 1370), (2500, 1310), (2740, 1300)]), (26, [(2930, 1290), (3100, 1250), (3200, 1200), (3500, 1185), (3560, 1200), (3700, 1340), (3800, 1390), (3900, 1430), (4100, 1560), (4300, 1690), (4416, 1810)]),
    ],
    'morro': [
        (100, [(0, 1460), (600, 1505), (1300, 1545), (1850, 1578), (2350, 1610)]), (44, [(2010, 1620), (1900, 1840), (1780, 2090)]), (70, [(0, 215), (300, 250), (640, 280), (700, 130), (780, 0)]),
        (60, [(1640, 0), (1850, 90), (2080, 150), (2200, 260), (2300, 420), (2420, 700), (2560, 850), (2900, 1080), (3200, 1330), (3480, 1620), (3560, 1850)]),
    ],
}
LOTS = {
    'tropical': [[(3990, 1330), (4060, 1250), (4150, 1230), (4416, 1270), (4416, 1395), (4150, 1355)], [(4270, 1470), (4416, 1480), (4416, 1660), (4300, 1600)], [(180, 1380), (350, 1210), (530, 1390), (340, 1560)], [(2720, 1190), (3110, 1190), (3110, 1390), (2720, 1390)]],
    'morro': [[(1780, 1500), (1900, 1450), (2000, 1500), (2010, 1620), (1880, 1660), (1780, 1600)], [(0, 2340), (780, 2360), (900, 2620), (1140, 2720), (1640, 2470), (1700, 2510), (1160, 2810), (760, 2700), (520, 2976), (0, 2976)]],
}
# sand the photo shows and the heights call sea
BEACH = [[(820, 1015), (1300, 1035), (1900, 1000), (2150, 975), (2450, 965), (2700, 960), (2700, 1000), (2100, 1090), (820, 1090)], [(2790, 835), (3000, 825), (3200, 870), (3420, 810), (3560, 730), (3800, 700), (4416, 660), (4416, 720), (3700, 800), (3480, 960), (2790, 960)],
         [(760, 1500), (980, 1590), (1200, 1640), (1330, 1720), (1410, 1750), (1520, 1680), (1750, 1640), (2000, 1650), (2200, 1672), (2400, 1670), (2650, 1620), (2900, 1615), (3150, 1540), (3400, 1480), (3600, 1490), (3800, 1580), (4050, 1780), (4200, 1960), (4270, 2090), (4100, 2150), (4110, 2220), (4330, 2290), (4400, 2200), (4330, 1960), (4150, 1700), (3900, 1500), (3700, 1420), (3400, 1370), (3000, 1450), (2400, 1520), (760, 1480)]]
def runs(m):
    out, last, n = bytearray(), 0, 0
    def put(v):
        while True:
            b = v & 127; v >>= 7; out.append(b | (128 if v else 0))
            if not v: return
    for v in m.ravel():
        if v == last: n += 1
        else: put(n); last, n = v, 1
    put(n); return base64.b64encode(bytes(out)).decode()
def smooth(m, k=5): return np.array(Image.fromarray((m * 255).astype('u1')).filter(ImageFilter.MedianFilter(k))) > 127

def big_enough(m, n):
    m = m.copy(); seen = np.zeros_like(m)
    for j, i in zip(*np.nonzero(m)):
        if seen[j, i]: continue
        st, got = [(j, i)], []; seen[j, i] = True
        while st:
            y, x = st.pop(); got.append((y, x))
            for v, u in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= v < R and 0 <= u < C and m[v, u] and not seen[v, u]: seen[v, u] = True; st.append((v, u))
        if len(got) < n:
            for y, x in got: m[y, x] = False
    return m

def build(d, m):
    h = np.fromfile(f'{d}/{m}.h', '<f4').reshape(R, C); soft = np.fromfile(f'{d}/{m}.s', 'u1').reshape(R, C) > 0
    ph = Image.open(f'public/assets/maps/{m}.webp').convert('RGB'); big = np.asarray(ph, 'f4').reshape(R, CELL, C, CELL, 3); a = big.mean((1, 3)); lum = big.mean(-1); sd = lum.std((1, 3))
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; sat = (a.max(-1) - a.min(-1)) / np.maximum(1, a.max(-1))
    im = Image.new('L', (C, R)); q = ImageDraw.Draw(im); s = lambda P: [(x / CELL, y / CELL) for x, y in P]
    for w, P in ROADS[m]:
        q.line(s(P), fill=1, width=max(1, round(w / CELL)), joint='curve')
    for P in LOTS[m]: q.polygon(s(P), fill=1)
    paved = np.asarray(im) > 0; dry = h > 0.55
    if m == 'tropical':
        rock = smooth((sat < 0.2) & (sd > 17), 5); im = Image.new('L', (C, R)); [ImageDraw.Draw(im).polygon(s(P), fill=1) for P in BEACH]; beach = (np.asarray(im) > 0) & ~rock & (a.mean(-1) > 62); ok = (dry & ~rock | beach) & ~paved
    else:  # the crater ground, and besides it the green and sandy slopes round the fort
        y, x = np.mgrid[0:R, 0:C] * CELL; slope = ((x > 1700) & (x < 2480) & (y > 2230) & (y < 2860)) | ((x > 1000) & (x < 2300) & (y < 820)) | ((x < 60) & (y < 2340)); bank = np.hypot(*np.gradient(h)) < 1.1
        ok = dry & ~paved & (soft | (slope & bank & (sat > 0.22) & ~((x > 1660) & (x < 1910) & (y > 190) & (y < 660)) & ~((x < 480) & (y > 300) & (y < 800)) & ~((x < 860) & (y < 120))))
    ok = big_enough(smooth(ok, 3) & ~paved & (dry | (beach if m == 'tropical' else False)), 90); sand = ok & (smooth(r > g * (1.07 if m == 'tropical' else 1.03), 5) | (beach if m == 'tropical' else False)); return ok, sand, ph
if __name__ == '__main__':
    d = sys.argv[1]
    for m in ('morro', 'tropical'):
        ok, sand, ph = build(d, m); a, b = runs(ok.astype('u1')), runs(sand.astype('u1')); print(f"  {m}: ['{a}',\n    '{b}'],")
        print(m, len(a), len(b), round(ok.mean(), 3), round(sand.mean(), 3), file=sys.stderr)
        if len(sys.argv) > 2:
            p = np.asarray(ph.resize((C * 3, R * 3)), 'f4') * 1.3; k = lambda z: np.kron(z, np.ones((3, 3)))[..., None]; p = np.where(k(ok) > 0, np.where(k(sand) > 0, p * .55 + np.array([255, 210, 0]) * .45, p * .65 + np.array([0, 255, 60]) * .35), p); Image.fromarray(p.clip(0, 255).astype('u1')).save(f'{sys.argv[2]}/{m}_track.jpg')
