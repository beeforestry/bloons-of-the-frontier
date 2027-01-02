"""t134: tomb layout of the Santa Maria Magdalena de Pazzis cemetery, guided by the NOAA aerial (public domain) the map drapes.
The cemetery is a dense field of whitewashed / marble tombs in rows: E-W rows in the west and north, rows parallel to the
diagonal sea wall in the south-east, none on the round chapel plaza. Each grid cell gets a tomb only where the aerial shows
pale masonry (not grass, not a dark aisle). Some cells merge into 2-cell family mausoleums.
Writes src/data/morroCemetery.json: [[x, y, w, d, angle_deg, kind], ...] map px (El Morro 0.125 m/px);
kind 0 = low tomb, 1 = tall tomb / vault, 2 = mausoleum (gabled)."""
import json, math, random
import numpy as np
from PIL import Image

random.seed(134)
im = np.asarray(Image.open('public/assets/maps/morro/ground3.jpg').convert('RGB')).astype(np.float32)
L = im.mean(2); sat = im.max(2) - im.min(2); green = im[:, :, 1] - (im[:, :, 0] + im[:, :, 2]) / 2
CX, CY, PLAZA = 253, 2730, 132           # chapel + its round plaza (map px)
A, B = (700, 2777), (413, 2930)          # diagonal boundary wall (SE)
def inside(x, y):
    if y < 2536 or y > 2970 or x < 4 or x > 716: return False
    if (x - A[0]) * (B[1] - A[1]) - (y - A[1]) * (B[0] - A[0]) > -8: return False   # beyond the sea wall
    return math.hypot(x - CX, y - CY) > PLAZA
def pale(x, y, r=4):
    i, j = int(x / 2), int(y / 2); r = max(1, r // 2)
    p = L[j - r:j + r + 1, i - r:i + r + 1]; s = sat[j - r:j + r + 1, i - r:i + r + 1]; g = green[j - r:j + r + 1, i - r:i + r + 1]
    return p.size and p.mean() > 100 and s.mean() < 62 and g.mean() < 10
diag = math.degrees(math.atan2(B[1] - A[1], B[0] - A[0])) - 180          # ~ -28 deg
out = []
def field(angle, pick):
    t = math.radians(angle); ux, uy, vx, vy = math.cos(t), math.sin(t), -math.sin(t), math.cos(t)
    pitch_u, pitch_v = 13.0, 15.0                                       # 1.6 m along the row, 1.9 m row to row (aisle)
    for b in range(-80, 80):
        for a in range(-80, 80):
            if random.random() < 0.04: continue
            ox = 360 + ux * a * pitch_u + vx * b * pitch_v; oy = 2750 + uy * a * pitch_u + vy * b * pitch_v
            if not (inside(ox, oy) and pick(ox, oy) and pale(ox, oy)): continue
            k = 2 if random.random() < 0.08 else (1 if random.random() < 0.3 else 0)
            w = (21 if k == 2 else 10 + random.random() * 2.5); d = (13 if k == 2 else 8 + random.random() * 3)
            out.append([round(ox, 1), round(oy, 1), round(w, 1), round(d, 1), round(angle + (random.random() - 0.5) * 4, 1), k])
se = lambda x, y: y > 2655 + (x - 300) * 0.35 and x > 300
field(0, lambda x, y: not se(x, y))
field(diag, se)
# drop overlaps (mausoleums win)
out.sort(key=lambda r: -r[5]); keep = []
for r in out:
    if all(math.hypot(r[0] - q[0], r[1] - q[1]) > (max(r[2], r[3]) + max(q[2], q[3])) * 0.42 for q in keep[-400:]): keep.append(r)
json.dump(keep, open('src/data/morroCemetery.json', 'w'), separators=(',', ':'))
print(len(keep), 'tombs', sum(r[5] == 2 for r in keep), 'mausoleums')
