"""python packtop.py sheet_dir repo : the pictures sheet.py made -> assets/v3/worm_king_top2.webp and src/render/kingTop.json."""
import os, shutil, sys
from PIL import Image
d, repo = sys.argv[1:3]; v = repo + '/public/assets/v3/'
Image.open(d + '/king_top.png').save(v + 'worm_king_top2.webp', quality=54, method=6, alpha_quality=60)
shutil.copy(d + '/king_top.json', repo + '/src/render/kingTop.json')
print(os.path.getsize(v + 'worm_king_top2.webp') // 1024, 'KB')
