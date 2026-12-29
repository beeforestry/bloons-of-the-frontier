"""Painter's finish for the pictures of topcam.shoot (the battleship's, see ../glb_tidebreaker/post_top.py): flat strokes, crisp edges, a thin dark rim, a halo round what shines.
python post.py sheet out.webp cell quality cols glow_strength prefix...  -> one sheet: a row block per prefix (16 headings each), then the shadows at half size below."""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
blur = lambda a, s: np.stack([nd.gaussian_filter(a[..., i], s) for i in range(a.shape[-1])], -1) if a.ndim == 3 else nd.gaussian_filter(a, s)
def kuwahara(rgb, a, r):
    k = r + 1; lum = rgb.mean(-1); best = None
    for dy in (-r / 2, r / 2):
        for dx in (-r / 2, r / 2):
            f = lambda q: nd.shift(nd.uniform_filter(q, k), (dy, dx), order=0, mode='nearest'); w = f(a) + 1e-4; m = f(lum * a) / w; v = f(lum * lum * a) / w - m * m + (1 - f(a)) * 0.5
            c = np.stack([f(rgb[..., i] * a) / w for i in range(3)], -1)
            if best is None: best, bc = v.copy(), c
            else: s = v < best; best[s] = v[s]; bc[s] = c[s]
    return bc
def finish(p, W, st=0.6, lift=0.0):
    """-> (colour RGBA W x W, shadow L W/2 x W/2)"""
    im = np.asarray(Image.open(p + '.png').convert('RGBA'), np.float32) / 255; rgb, a = im[..., :3], im[..., 3]; f = im.shape[1] / W
    rgb = 0.6 * rgb + 0.4 * kuwahara(rgb, a, max(2, int(round(1.0 * f)))) * a[..., None] + 0.4 * rgb * (1 - a[..., None])
    pm = rgb * a[..., None]; wide = blur(pm, 5 * f) / np.maximum(blur(a, 5 * f), 1e-3)[..., None]; fine = blur(pm, 0.9 * f) / np.maximum(blur(a, 0.9 * f), 1e-3)[..., None]
    rgb = np.clip(rgb + 0.22 * (rgb - wide) + 0.70 * (rgb - fine), 0, 1); rgb = np.clip(rgb * (0.88 + 0.36 * np.sqrt(rgb)) + lift, 0, 1); g = rgb.mean(-1, keepdims=True); rgb = np.clip(g + (rgb - g) * 1.15, 0, 1)
    rs = lambda q: np.stack([np.asarray(Image.fromarray(q[..., j].astype(np.float32), 'F').resize((W, W), Image.LANCZOS)) for j in range(q.shape[-1])], -1)
    A = np.clip(rs(a[..., None])[..., 0], 0, 1); C = np.clip(rs(rgb * a[..., None]) / np.maximum(A, 1e-3)[..., None], 0, 1)
    rim = np.clip(nd.gaussian_filter(nd.grey_dilation(A, size=(3, 3)), 0.55) * 1.05, 0, 1) * 0.8; OA = np.maximum(A, rim); C = (C * A[..., None] + np.array([0.05, 0.045, 0.05]) * (OA - A)[..., None]) / np.maximum(OA, 1e-3)[..., None]
    if os.path.exists(p + '_glow.png'):
        gl = np.asarray(Image.open(p + '_glow.png').convert('RGB').resize((W, W), Image.LANCZOS), np.float32) / 255; hot = gl * (gl.max(-1) > 0.25)[..., None]; halo = np.clip(0.5 * blur(hot, 1.4) + 0.6 * blur(hot, 4.0), 0, 1) * st
        C = 1 - (1 - C) * (1 - halo * 0.8); ha = np.clip(halo.max(-1) * 0.8, 0, 0.7); NA = OA + ha * (1 - OA); hc = halo / np.maximum(halo.max(-1, keepdims=True), 1e-3); C = (C * OA[..., None] + hc * (ha * (1 - OA))[..., None]) / np.maximum(NA, 1e-3)[..., None]; OA = NA
    OA[OA < 0.02] = 0; col = Image.fromarray((np.clip(np.dstack([C, OA]), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    sh = nd.gaussian_filter(np.asarray(Image.open(p + '_sh.png').convert('L').resize((W // 2, W // 2), Image.LANCZOS), np.float32), 0.6); return col, Image.fromarray(np.clip(sh, 0, 255).astype(np.uint8), 'L')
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
    cuts.sort(key=lambda c: c[0]); at, w, h = pack([(c[1].width + 1, c[1].height + 1) for c in cuts], 1400); o = Image.new('RGBA', (w, h)); flat = []
    for (k, a, ox, oy), (x, y) in zip(cuts, at): o.paste(a, (x, y)); flat += [x, y, a.width, a.height, round(ox), round(oy)]
    o.save(f'{out}/{key}.webp', quality=q, method=6, alpha_quality=50); print(key, o.size, os.path.getsize(f'{out}/{key}.webp') // 1024, 'K', len(prefixes) * n, 'frames', flush=True); return {'c': len(prefixes), 'n': n, 'u': ppu, 'r': flat}
WU = {}
if __name__ == '__main__' and sys.argv[1] == 'look': # python post.py look out.png W cols prefix_nn...
    out, W, cols = sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); L = sys.argv[5:]; g = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public/assets/maps/morro.webp')).convert('RGB'); rows = -(-len(L) // cols); w0, h0 = int(cols * W / 1.7), int(rows * W / 1.7)
    b = g.crop((1450, 700, 1450 + w0, 700 + h0)).resize((cols * W, rows * W), Image.BICUBIC).convert('RGBA')
    for k, p in enumerate(L): b.alpha_composite(show(p, W), (k % cols * W, k // cols * W))
    b.convert('RGB').save(out)
