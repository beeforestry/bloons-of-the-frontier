"""python dragon.py in_dir public/assets/v3/top src/render/top.json : the sheet of the black dragon out of dragon.mjs's pictures (t272)."""
import sys, json, glob
from PIL import Image
import post
src, web, js = sys.argv[1:4]; W, MID, PX, N = 2.1, 0.16, 340, 12
for f in glob.glob(f'{src}/*_flat.png'): Image.open(f).getchannel('A').save(f.replace('_flat', '_sh'))
post.WU['boss_dragon'] = W; D = json.load(open(js)); D['boss_dragon'] = post.sheet(web, 'boss_dragon', [f'{src}/boss_dragon_{p}' for p in range(9)], PX, MID, round(PX / W, 3), 74, 0.5, n=N); json.dump(D, open(js, 'w'), separators=(',', ':'))
