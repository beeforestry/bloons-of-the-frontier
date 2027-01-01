"""python pack.py renders_dir out_dir : the renders of coast.py, calm.py, logo.py and boards.py -> the web pictures of the main menu, and tide.webp (red = sea, green = sky: what moves)."""
import sys, os, numpy as np
from PIL import Image
from scipy import ndimage as ND
R, O = sys.argv[1], sys.argv[2]; rd = lambda f: np.asarray(Image.open(os.path.join(R, f)).convert('RGBA')).astype(np.float32) / 255; im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8))
def grade(a, sat=1.0, gain=1.0, gam=1.0): c = np.clip(a[..., :3] * gain, 0, 1) ** gam; l = (c * [.3, .59, .11]).sum(-1, keepdims=True); a = a.copy(); a[..., :3] = np.clip(l + (c - l) * sat, 0, 1); return a
def save(i, n, q): p = os.path.join(O, n + '.webp'); i.save(p, quality=q, method=6, alpha_quality=80, exact=False); print(n, i.size, os.path.getsize(p))
def fit(i, w): return i.resize((w, round(i.height * w / i.width)), Image.LANCZOS)
save(fit(im(grade(rd('coast.png'), 1.16, 1.02)).convert('RGB'), 1760), 'coast', 80)
f = grade(rd('front.png'), 1.16, 1.03, 1.07); save(fit(im(f), 1280), 'sitter', 78); save(fit(im(grade(rd('branch.png'), 1.12, 1.22, .86)), 900), 'branch', 72)
save(fit(im(grade(rd('bloons.png'), 1.1)), 620), 'globos', 82)
l = Image.open(os.path.join(R, 'logo.png')); save(fit(l, 1000), 'name', 86); [save(im(rd(f'board_{k}.png')), 'board_' + k, 80) for k in 'ab']
m = rd('coast_mask.png'); ND_ = lambda x, e, b: ND.gaussian_filter(ND.grey_erosion(x, size=(e, e)), b); im(np.stack([ND_(m[..., 0], 5, 2.0), ND_(m[..., 1], 13, 5.0), m[..., 0] * 0], -1)).resize((320, 180), Image.LANCZOS).save(os.path.join(O, 'tide.webp'), quality=90, method=6)
