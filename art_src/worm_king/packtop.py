"""python packtop.py sheet_dir repo : the pictures sheet.py made -> assets/v3/worm_king_top.webp, worm_ring.webp and src/render/kingTop.json."""
import os, shutil, sys
from PIL import Image
d, repo = sys.argv[1:3]; v = repo + '/public/assets/v3/'
Image.open(d + '/king_top.png').save(v + 'worm_king_top.webp', quality=62, method=6, alpha_quality=75); Image.open(d + '/worm_ring.png').save(v + 'worm_ring.webp', quality=90, method=6)
shutil.copy(d + '/king_top.json', repo + '/src/render/kingTop.json')
for n in ('worm_king_top', 'worm_ring'): print(n, os.path.getsize(v + n + '.webp') // 1024, 'KB')
