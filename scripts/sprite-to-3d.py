#!/usr/bin/env python3
"""sprite-to-3d.py - free, offline 2D sprite -> 3D GLB (no GPU, no AI model, no account, no quota).

  python3 scripts/sprite-to-3d.py SPRITE.(webp|png) OUT.glb [--mode lathe|inflate] [--height M] [--grid N]
          [--segments N] [--depth F] [--tex PX] [--yaw DEG]

Two geometric methods that turn our own sprite art into a textured, game-ready mesh (pure Python: Pillow + NumPy + SciPy):

  lathe    For round things seen from the front (tesla coil, reactor, obelisk, mortar, barrels, towers, plants in pots):
           each row of the sprite's silhouette becomes a ring whose radius is that row's half-width, revolved around the
           vertical axis. The sprite is projected onto it from the front and the back, so it reads correctly from every side.
  inflate  For flat-ish or irregular shapes (signs, banners, crates seen front-on, characters, pickups, foliage cards):
           the silhouette is "inflated" like a balloon - thickness grows with the distance from the edge - with the
           sprite on the front and back. Edges stay thin, the centre bulges.

Output: one mesh, base on y=0, centred on X/Z, front facing +X (the game's convention), metres (--height), PBR material
with the sprite as base colour (JPEG, ~100-250 KB). Loads with GLTFLoader like every other asset; drop it in
public/assets/glb/ under the name TOWER_GLB_NEXT / BUILDING_GLB expects and the game picks it up on the next build.

The result is derived only from the input sprite, so it carries the sprite's licence (our own art -> ours; note it in
CREDITS_military.md if the sprite came from elsewhere). It is a quick, honest 2.5D-to-3D: thin details (antennas, arcs)
get thicker, hidden sides are guessed. For the hero towers TRELLIS.2 (scripts/trellis2-generate.py) gives richer shapes;
this one is the always-available fallback and is good enough for props and pads.
"""
import argparse, io, json, math, struct, sys

import numpy as np
from PIL import Image
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument('sprite'); ap.add_argument('out')
ap.add_argument('--mode', choices=['lathe', 'inflate'], default='lathe')
ap.add_argument('--height', type=float, default=3.0, help='model height in metres')
ap.add_argument('--grid', type=int, default=None, help='geometry rows (lathe) / longest side in cells (inflate)')
ap.add_argument('--segments', type=int, default=28, help='lathe: segments around')
ap.add_argument('--depth', type=float, default=0.35, help='inflate: max thickness per side, as a fraction of the width')
ap.add_argument('--tex', type=int, default=512, help='texture size (longest side)')
ap.add_argument('--yaw', type=float, default=0.0, help='extra rotation around Y in degrees')
ap.add_argument('--alpha', type=float, default=0.5, help='alpha threshold of the silhouette')
a = ap.parse_args()
if a.grid is None: a.grid = 110 if a.mode == 'lathe' else 72

# ------------------------------------------------------------------ load + crop the sprite
img = Image.open(a.sprite).convert('RGBA')
bb = img.getchannel('A').point(lambda v: 255 if v > a.alpha * 255 else 0).getbbox()
if not bb: sys.exit('sprite has no opaque pixels')
img = img.crop(bb)
W, H = img.size
# texture: bleed opaque colours into transparent pixels so mip-mapping and edge samples don't fetch black/white fringes
tw, th = (a.tex, max(1, round(a.tex * H / W))) if W >= H else (max(1, round(a.tex * W / H)), a.tex)
tex = img.resize((tw, th), Image.LANCZOS)
arr = np.asarray(tex).astype(np.float32)
m = arr[..., 3] > a.alpha * 255
if (~m).any():
    _, (iy, ix) = ndimage.distance_transform_edt(~m, return_indices=True)
    arr[..., :3] = arr[iy, ix, :3]
tex = Image.fromarray(arr.clip(0, 255).astype(np.uint8), 'RGBA')

# geometry grid (silhouette mask at grid resolution)
if a.mode == 'lathe':
    gh = a.grid; gw = max(8, round(gh * W / H))
else:
    gw, gh = (a.grid, max(8, round(a.grid * H / W))) if W >= H else (max(8, round(a.grid * W / H)), a.grid)
alpha = np.asarray(img.getchannel('A').resize((gw, gh), Image.BILINEAR)).astype(np.float32) / 255
mask = ndimage.binary_closing(alpha > a.alpha, iterations=1)
mask = ndimage.binary_fill_holes(mask)
lab, n = ndimage.label(mask)
if n > 1:  # keep components that matter (drop specks under 1% of the area)
    sizes = ndimage.sum(mask, lab, range(1, n + 1)); keep = [i + 1 for i, s in enumerate(sizes) if s >= 0.01 * mask.sum()]
    mask = np.isin(lab, keep)
S = a.height / gh  # metres per grid cell

pos, uv, idx = [], [], []
def vert(p, t):
    pos.append(p); uv.append(t); return len(pos) - 1

if a.mode == 'lathe':
    cols = np.where(mask.any(0))[0]
    # axis: the mass centre of the silhouette (robust for sprites drawn slightly off-centre)
    ys, xs = np.nonzero(mask); axis = xs.mean() + 0.5
    rows = []
    for r in range(gh):
        c = np.nonzero(mask[r])[0]
        if len(c) == 0: rows.append(None); continue
        rows.append(((c.max() + 1 - c.min()) / 2, (c.max() + 1 + c.min()) / 2))
    # fill gaps (e.g. a floating crystal over a gap) so the solid stays one piece, then smooth the profile
    rad = np.array([r[0] if r else 0.0 for r in rows]); ctr = np.array([r[1] if r else axis for r in rows])
    rad = ndimage.gaussian_filter1d(rad, 0.7); ctr = ndimage.gaussian_filter1d(ctr, 1.5)
    seg = a.segments
    ring_ids = []
    for r in range(gh + 1):
        rr = rad[min(r, gh - 1)] if r < gh else rad[gh - 1] * 0.0
        if 0 < r < gh: rr = max(rad[r - 1], rad[r]) * 0.5 + min(rad[r - 1], rad[r]) * 0.5
        y = (gh - r) * S; v = r / gh; cx = ctr[min(r, gh - 1)]
        ids = []
        for s in range(seg + 1):
            t = s / seg * 2 * math.pi
            # world: front (+X) shows the sprite as drawn; z = -(image x) so the image's right is the viewer's right
            px, pz = math.cos(t) * rr * S, -math.sin(t) * rr * S
            u = (cx + math.sin(t) * rr) / gw  # front/back projection: sin(t) runs along the image's x
            ids.append(vert((px, y, pz), (u, v)))
        ring_ids.append(ids)
    for r in range(gh):
        a0, a1 = ring_ids[r], ring_ids[r + 1]
        for s in range(seg):
            idx += [a0[s], a1[s], a0[s + 1], a0[s + 1], a1[s], a1[s + 1]]
    # caps (top at row 0, bottom at row gh) as fans
    for r, up in ((0, True), (gh, False)):
        rr = rad[0] if up else rad[gh - 1]
        if rr <= 0.01: continue
        c = vert((0.0, (gh - r) * S, 0.0), (ctr[0 if up else gh - 1] / gw, r / gh)); ring = ring_ids[r]
        for s in range(seg):
            idx += ([c, ring[s], ring[s + 1]] if up else [c, ring[s + 1], ring[s]])
    alpha_mode = 'OPAQUE'
else:
    # vertex-grid mask: a vertex is "inside" if any of its 4 cells is; boundary vertices get zero thickness
    vm = np.zeros((gh + 1, gw + 1), bool)
    vm[:-1, :-1] |= mask; vm[1:, :-1] |= mask; vm[:-1, 1:] |= mask; vm[1:, 1:] |= mask
    inner = np.zeros_like(vm); inner[:-1, :-1] = True
    inner &= np.pad(mask, ((0, 1), (0, 1))) & np.pad(mask, ((1, 0), (0, 1)))[:gh + 1, :gw + 1] & np.pad(mask, ((0, 1), (1, 0)))[:gh + 1, :gw + 1] & np.pad(mask, ((1, 0), (1, 0)))[:gh + 1, :gw + 1]
    d = ndimage.distance_transform_edt(inner)
    dmax = max(1.0, d.max())
    hgt = np.sqrt(np.clip(d / dmax, 0, 1)) * (a.depth * gw * S)  # balloon profile: steep at the rim, round in the middle
    hgt = ndimage.gaussian_filter(hgt, 0.8) * (d > 0)
    xs = (np.arange(gw + 1) - gw / 2) * S
    front = -np.ones((gh + 1, gw + 1), int); back = -np.ones((gh + 1, gw + 1), int)
    for r in range(gh + 1):
        for c in range(gw + 1):
            if not vm[r, c]: continue
            y = (gh - r) * S; z = -xs[c]; t = (c / gw, r / gh)
            front[r, c] = vert((hgt[r, c], y, z), t)
            back[r, c] = front[r, c] if hgt[r, c] <= 1e-6 else vert((-hgt[r, c] * 0.8, y, z), t)
    for r in range(gh):
        for c in range(gw):
            if not mask[r, c]: continue
            f = (front[r, c], front[r + 1, c], front[r, c + 1], front[r + 1, c + 1])
            b = (back[r, c], back[r + 1, c], back[r, c + 1], back[r + 1, c + 1])
            idx += [f[0], f[1], f[2], f[2], f[1], f[3]]
            idx += [b[0], b[2], b[1], b[2], b[3], b[1]]
    alpha_mode = 'OPAQUE'  # the mesh is the silhouette; semi-transparent glows in the sprite must not punch holes

P = np.array(pos, np.float32); T = np.array(uv, np.float32); I = np.array(idx, np.uint32).reshape(-1, 3)
# drop degenerate triangles, centre on X/Z, base on y=0, optional yaw
I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
P[:, 1] -= P[:, 1].min(); P[:, 0] -= (P[:, 0].min() + P[:, 0].max()) / 2; P[:, 2] -= (P[:, 2].min() + P[:, 2].max()) / 2
if a.yaw:
    ca, sa = math.cos(math.radians(a.yaw)), math.sin(math.radians(a.yaw))
    P[:, 0], P[:, 2] = P[:, 0] * ca + P[:, 2] * sa, -P[:, 0] * sa + P[:, 2] * ca
# smooth vertex normals (area-weighted)
N = np.zeros_like(P)
fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
for k in range(3): np.add.at(N, I[:, k], fn)
N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)

# ------------------------------------------------------------------ write GLB (glTF 2.0, no extensions)
buf = io.BytesIO(); tex_bytes = io.BytesIO()
if alpha_mode == 'OPAQUE': tex.convert('RGB').save(tex_bytes, 'JPEG', quality=88); mime = 'image/jpeg'
else: tex.save(tex_bytes, 'PNG', optimize=True); mime = 'image/png'
views = []
def add_view(data: bytes, target=None):
    while buf.tell() % 4: buf.write(b'\0')
    off = buf.tell(); buf.write(data)
    v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
    if target: v['target'] = target
    views.append(v); return len(views) - 1
vp = add_view(P.tobytes(), 34962); vn = add_view(N.astype(np.float32).tobytes(), 34962); vt = add_view(T.tobytes(), 34962)
vi = add_view(I.astype(np.uint32).tobytes(), 34963); vimg = add_view(tex_bytes.getvalue())
while buf.tell() % 4: buf.write(b'\0')
gltf = {
    'asset': {'version': '2.0', 'generator': 'bloons-of-the-frontier sprite-to-3d.py (' + a.mode + ')'},
    'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': 'sprite3d'}],
    'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
    'materials': [{'name': 'sprite', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0.0, 'roughnessFactor': 0.8},
                   'alphaMode': alpha_mode, **({'alphaCutoff': 0.5} if alpha_mode == 'MASK' else {}), 'doubleSided': alpha_mode == 'MASK'}],
    'textures': [{'source': 0, 'sampler': 0}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
    'images': [{'bufferView': vimg, 'mimeType': mime}],
    'accessors': [
        {'bufferView': vp, 'componentType': 5126, 'count': len(P), 'type': 'VEC3', 'min': P.min(0).tolist(), 'max': P.max(0).tolist()},
        {'bufferView': vn, 'componentType': 5126, 'count': len(N), 'type': 'VEC3'},
        {'bufferView': vt, 'componentType': 5126, 'count': len(T), 'type': 'VEC2'},
        {'bufferView': vi, 'componentType': 5125, 'count': int(I.size), 'type': 'SCALAR'},
    ],
    'bufferViews': views, 'buffers': [{'byteLength': buf.tell()}],
}
js = json.dumps(gltf, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
bin_ = buf.getvalue()
with open(a.out, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_)))
    f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)
size = P.max(0) - P.min(0)
print(json.dumps({'out': a.out, 'mode': a.mode, 'tris': int(len(I)), 'verts': int(len(P)), 'bytes': 12 + 16 + len(js) + len(bin_), 'size_m': [round(float(x), 2) for x in size]}))
