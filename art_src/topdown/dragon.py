"""python dragon.py in_dir public/assets/v3/top src/render/top.json [wyrm_...] : the sheet of the black dragon out of dragon.mjs's pictures (t272)."""
import sys, json, glob
from PIL import Image
import post
src, web, js = sys.argv[1:4]; key = (sys.argv[4:] or ['boss_dragon'])[0]; W, MID, PX, N = 2.1, 0.16, 340 if key == 'boss_dragon' else 150, 12
for f in glob.glob(f'{src}/*_flat.png'): Image.open(f).getchannel('A').save(f.replace('_flat', '_sh'))
post.WU[key] = W; D = json.load(open(js)); D[key] = post.sheet(web, key, [f'{src}/{key}_{p}' for p in range(9 if key == 'boss_dragon' else 7)], PX, MID, round(PX / W, 3), 74, 0.5, n=N); json.dump(D, open(js, 'w'), separators=(',', ':'))
