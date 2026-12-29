"""The finish for the pictures of topcam.shoot, and their sheets.
python post.py look out.png W cols prefix_nn... shows pictures on the map's own ground."""
import sys, os, math
import numpy as np
from PIL import Image
from scipy import ndimage as nd
blur = lambda a, s: np.stack([nd.gaussian_filter(a[..., i], s) for i in range(a.shape[-1])], -1) if a.ndim == 3 else nd.gaussian_filter(a, s)
def finish(p, W, st=0.6, lift=0.0):
    """-> (colour RGBA W x W, shadow L W/2 x W/2). A photo's finish: scaled down, a touch of local contrast, light spilling from what shines, a soft edge to the shadow."""
    im = np.asarray(Image.open(p + '.png').convert('RGBA'), np.float32) / 255; rgb, a = im[..., :3], im[..., 3]
    rs = lambda q: np.stack([np.asarray(Image.fromarray(q[..., j].astype(np.float32), 'F').resize((W, W), Image.LANCZOS)) for j in range(q.shape[-1])], -1)
    A = np.clip(rs(a[..., None])[..., 0], 0, 1); pm = np.clip(rs(rgb * a[..., None]), 0, 1); un = lambda s: blur(pm, s) / np.maximum(blur(A, s), 1e-3)[..., None]
    C = np.clip(pm / np.maximum(A, 1e-3)[..., None], 0, 1); C = np.clip(C + 0.28 * (C - un(0.8)) + 0.16 * (C - un(5.0)) + lift, 0, 1); g = C.mean(-1, keepdims=True); C = np.clip(g + (C - g) * 1.10, 0, 1); C = np.clip(C * (1.04 + 0.05 * C), 0, 1); OA = A
    if os.path.exists(p + '_glow.png'):
        gl = np.asarray(Image.open(p + '_glow.png').convert('RGB').resize((W, W), Image.LANCZOS), np.float32) / 255; hot = gl * (gl.max(-1) > 0.25)[..., None]; halo = np.clip(0.45 * blur(hot, 1.6) + 0.55 * blur(hot, 5.0), 0, 1) * st
        C = 1 - (1 - C) * (1 - halo * 0.6); ha = np.clip(halo.max(-1) * 0.55, 0, 0.5); NA = OA + ha * (1 - OA); hc = halo / np.maximum(halo.max(-1, keepdims=True), 1e-3); C = (C * OA[..., None] + hc * (ha * (1 - OA))[..., None]) / np.maximum(NA, 1e-3)[..., None]; OA = NA
    OA[OA < 0.02] = 0; col = Image.fromarray((np.clip(np.dstack([C, OA]), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    sh = nd.gaussian_filter(np.asarray(Image.open(p + '_sh.png').convert('L').resize((W // 2, W // 2), Image.LANCZOS), np.float32), 1.0); e = np.minimum(np.arange(len(sh)), np.arange(len(sh))[::-1]) / (0.07 * len(sh)); e = np.clip(e, 0, 1) ** 0.8; sh = sh * np.minimum(e[None], 1) * e[:, None]; return col, Image.fromarray(np.clip(sh, 0, 255).astype(np.uint8), 'L')
SHADE = (4, 12, 18)
def show(p, W, st=0.6, bg=None):
    """One picture on the ground as the game puts it together."""
    c, s = finish(p, W, st); o = Image.new('RGBA', (W, W)); o.paste(Image.new('RGBA', (W, W), SHADE + (255,)), (0, 0), s.resize((W, W), Image.BICUBIC).point(lambda v: int(v * 0.52))); o.alpha_composite(c); return o
def pack(boxes, wmax):
    """Shelves: tallest first. -> places, width, height"""
    o = sorted(range(len(boxes)), key=lambda i: -boxes[i][1]); at = [None] * len(boxes); x = y = h = w = 0
    for i in o:
        bw, bh = boxes[i]
        if x + bw > wmax: y += h; x = h = 0
        at[i] = (x, y); x += bw; h = max(h, bh); w = max(w, x)
    return at, w, y + h
def sheet(out, key, prefixes, W, mid, ppu, q=74, st=0.6, n=16, under=None, thin=False):
    """Every picture cut to what is on it and packed, its shadow (half size, alpha only) beside it -> <out>/<key>.webp and the sheet's entry for top.json:
    [frames per heading set, headings, picture px per unit, then x, y, w, h, ox, oy of every picture and of every shadow] (ox, oy = from the unit's spot on the ground to the cut's corner, in full size px)."""
    cuts = []
    for p in prefixes:
        for i in range(n):
            c, s = finish(f'{p}_{i:02d}', W, st)
            if thin: qa = np.asarray(c).astype(np.float32); wa = np.clip((qa[..., :3].min(-1) - 135) / 50, 0, 1); qa[..., 3] *= 1 - 0.28 * wa; c = Image.fromarray(qa.astype(np.uint8), 'RGBA') # wings let the ground through
            if under: u = Image.new('RGBA', (W, W), SHADE + (255,)); u.putalpha(Image.open(f'{p}_{i:02d}_{under}.png').convert('L').resize((W, W), Image.LANCZOS).point(lambda v: int(v * 0.45))); u.alpha_composite(c); c = u
            for im, k in ((c, 1), (s, 2)):
                bb = (im.getchannel('A') if k == 1 else im).point(lambda v: 255 if v > 5 else 0).getbbox() or (0, 0, 2, 2); bb = (max(0, bb[0] - 1), max(0, bb[1] - 1), min(im.width, bb[2] + 1), min(im.height, bb[3] + 1)); a = im.crop(bb)
                if k == 2: b = Image.new('RGBA', a.size, (0, 0, 0, 255)); b.putalpha(a); a = b
                cx, cy = W / 2, W / 2 + mid * W / WU[key.rsplit('_', 1)[0] if key not in WU else key]; cuts.append((k, a, round(bb[0] * k - cx, 1), round(bb[1] * k - cy, 1)))
    even = lambda v: (v + 3) // 2 * 2 # (room between the pictures, and every one on an even spot: the small sheet is clean too)
    top, low = [c for c in cuts if c[0] == 1], [c for c in cuts if c[0] == 2]; bx = [(even(c[1].width), even(c[1].height)) for c in top]; bs = [(even(c[1].width), even(c[1].height)) for c in low]
    wmax = max(1400, int(math.sqrt(sum(a * b for a, b in bx + bs) * 1.12))) // 2 * 2; at, w, H = pack(bx, wmax); a2, w2, h2 = pack(bs, wmax); o = Image.new('RGBA', (max(w, w2), H + h2)); flat = []
    for (k, a, ox, oy), (x, y) in zip(top + low, at + [(x, y + H) for x, y in a2]): o.paste(a, (x, y)); flat += [x, y, a.width, a.height, round(ox), round(oy)]
    if os.environ.get('RAW'): o.save(f"{os.environ['RAW']}/{key}.png", compress_level=1)
    save(o, w, H, out, key); print(key, o.size, [os.path.getsize(f) // 1024 for f in (f'{out}/{key}.webp', f'{out}/big/{key}.avif')], 'K', len(prefixes) * n, 'frames', flush=True); return {'c': len(prefixes), 'n': n, 'u': ppu, 'r': flat}
def half(im):
    """Half the size, colours weighed by how solid they are."""
    q = np.asarray(im).astype(np.float32); q = np.pad(q, ((0, im.height % 2), (0, im.width % 2), (0, 0))); w, h = q.shape[1] // 2, q.shape[0] // 2; a = q[..., 3:] / 255; pm = np.dstack([q[..., :3] * a, a * 255])
    o = np.stack([np.asarray(Image.fromarray(pm[..., i], 'F').resize((w, h), Image.LANCZOS)) for i in range(4)], -1); A = np.clip(o[..., 3:], 0, 255); return Image.fromarray((np.dstack([np.clip(o[..., :3] / np.maximum(A / 255, 1e-3), 0, 255), A]) + 0.5).astype(np.uint8), 'RGBA')
def bleed(im):
    """The colour under the clear parts carried on from the nearest edge and softened: no dark rims, and less to store."""
    q = np.asarray(im).astype(np.float32); a = q[..., 3]; idx = nd.distance_transform_edt(a < 8, return_distances=False, return_indices=True); f = q[..., :3][tuple(idx)]
    w = np.clip(nd.distance_transform_edt(a < 8) / 4, 0, 1)[..., None]; return Image.fromarray(np.dstack([np.clip(f * (1 - w) + blur(f, 6) * w + 0.5, 0, 255), a]).astype(np.uint8), 'RGBA')
SMALL, BIG = dict(quality=74, alpha_quality=10, method=6), dict(quality=40, speed=4, max_threads=1, advanced={'tune': 'iq'})
def save(o, w, H, out, key):
    """Two files: the small sheet (half size, pictures and shadows; all that is needed from the usual height) and the big one (pictures alone, fetched when somebody zooms in)."""
    os.makedirs(out + '/big', exist_ok=True); half(o).save(f'{out}/{key}.webp', **SMALL); bleed(o.crop((0, 0, w, H))).save(f'{out}/big/{key}.avif', **BIG)
WU = {}
if __name__ == '__main__' and sys.argv[1] == 'look': # python post.py look out.png W cols prefix_nn...
    out, W, cols = sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); L = sys.argv[5:]; g = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public/assets/maps/morro.webp')).convert('RGB'); rows = -(-len(L) // cols); w0, h0 = int(cols * W / 1.7), int(rows * W / 1.7)
    b = g.crop((1450, 700, 1450 + w0, 700 + h0)).resize((cols * W, rows * W), Image.BICUBIC).convert('RGBA')
    for k, p in enumerate(L): b.alpha_composite(show(p, W), (k % cols * W, k // cols * W))
    b.convert('RGB').save(out)
