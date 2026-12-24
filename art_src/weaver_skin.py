"""The Weaver (boss_weaver): 2D sprite and 3D skin from the user's painting (transparent PNG).
Usage: python3 art_src/weaver_skin.py PAINTING.png   -> public/assets/v3/boss_weaver.webp, public/assets/v3/boss_weaver_skin.webp
Skin atlas (left to right): the painting itself | the coat alone (legs, arms and limbs cut away) | the back of the coat."""
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as N
out = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'v3')
a = np.array(Image.open(sys.argv[1]).convert('RGBA')); al = a[..., 3]
lab, n = N.label(al > 90); size = N.sum(al > 90, lab, range(1, n + 1)); a[..., 3] = np.where(np.isin(lab, [i + 1 for i in range(n) if size[i] > 60]), al, 0)
im = Image.fromarray(a); im = im.crop(im.getchannel('A').getbbox()); W, H = im.size; print(W, H)
def bleed(im):  # colour under the transparent edge, so mip-maps don't show a grey rim
    a = np.array(im).astype(float); m = N.binary_erosion(a[..., 3] > 200, iterations=2); i = N.distance_transform_edt(~m, return_distances=False, return_indices=True); a[..., :3] = a[..., :3][i[0], i[1]]; return Image.fromarray(a.astype('uint8'))
def lift(im, g, k=1.0): a = np.array(im).astype(float); a[..., :3] = np.clip(255 * k * (a[..., :3] / 255) ** g, 0, 255); return Image.fromarray(a.astype('uint8'))
base = lift(bleed(im), 0.74)
# sprite: a little lighter, with a thin pale rim so the black coat reads on dark ground
s = im.resize((round(W * 384 / H), 384), Image.LANCZOS); s = lift(s, 0.72); rim = s.getchannel('A').filter(ImageFilter.MaxFilter(3)).point(lambda v: v * 0.5); r = Image.new('RGBA', s.size, (150, 158, 176, 0)); r.putalpha(rim); r.alpha_composite(s)
r.save(os.path.join(out, 'boss_weaver.webp'), quality=84, method=6); print('sprite', r.size)
# coat alone
COAT = [(345, 205), (470, 205), (512, 262), (505, 330), (482, 390), (470, 470), (482, 540), (510, 680), (530, 790), (556, 960), (440, 960), (340, 960), (205, 965), (168, 880), (190, 800), (232, 760), (262, 640), (284, 560), (316, 470), (312, 400), (296, 330), (290, 255)]
m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m); d.polygon(COAT, fill=255)
for leg in ([(296, 752), (338, 748), (346, 800), (330, 860), (312, 965), (270, 965), (290, 860), (290, 790)], [(440, 750), (486, 748), (492, 800), (478, 880), (470, 965), (425, 965), (440, 860), (440, 790)]): d.polygon(leg, fill=0)
coat = base.copy(); coat.putalpha(Image.fromarray(np.minimum(np.array(base.getchannel('A')), np.array(m))))
# back: the same outline, filled with cloth from the coat's plain left side, a centre seam and folds
b = np.array(base).astype(float); sil = Image.new('L', (W, H), 0); ImageDraw.Draw(sil).polygon(COAT, fill=255); A = N.binary_closing(np.array(base.getchannel('A')) > 128, iterations=9) & (np.array(sil) > 0)
yy, xx = np.mgrid[0:H, 0:W]; rs = np.random.default_rng(7); g = N.gaussian_filter(rs.normal(size=(H, W)), (9, 1.2)); g2 = N.gaussian_filter(rs.normal(size=(H, W)), 14); weave = rs.normal(size=(H, W))
cloth = (50 + 7 * g / g.std() + 6 * g2 / g2.std() + 3 * weave)[..., None].repeat(3, 2)
fold = 1 + 0.32 * np.sin(xx * 0.115 + np.sin(yy * 0.011) * 1.4) * np.clip((yy - 420) / 300, 0, 1); seam = 1 - 0.55 * np.exp(-((xx - 398) / 2.2) ** 2); cloth = cloth * (fold * seam)[..., None] * np.array([1.0, 0.98, 1.02])
back = Image.fromarray(np.dstack([cloth.clip(0, 255), np.where(A, 255, 0)]).astype('uint8'))
atlas = Image.new('RGBA', (W * 3, H)); [atlas.paste(p, (W * i, 0)) for i, p in enumerate((base, bleed(coat), back))]
atlas = atlas.resize((1536, 728), Image.LANCZOS); atlas.save(os.path.join(out, 'boss_weaver_skin.webp'), quality=82, method=6, exact=True)
chk = Image.new('RGBA', atlas.size, (120, 160, 110, 255)); chk.alpha_composite(atlas); chk.alpha_composite(r, (600, 300)); chk.save(sys.argv[2]) if len(sys.argv) > 2 else None
