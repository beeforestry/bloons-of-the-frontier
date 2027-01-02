# patch.py <coast.png rendered with REGION> <old picture.webp> <out.webp> : puts a freshly rendered corner (graded as pack.py does) into the picture, soft at its edge
import sys,numpy as np
from PIL import Image
from scipy import ndimage as ND
a=np.asarray(Image.open(sys.argv[1]).convert('RGBA')).astype(np.float32)/255; b=Image.open(sys.argv[2]).convert('RGB'); B=np.asarray(b).astype(np.float32)/255
c=np.clip(a[...,:3]*1.02,0,1); l=(c*[.3,.59,.11]).sum(-1,keepdims=True); c=np.clip(l+(c-l)*1.16,0,1); m=(a[...,3]>.5)
ys,xs=np.nonzero(m); print('region',xs.min(),xs.max(),ys.min(),ys.max(),'mean diff',np.abs(c[m]-B[m]).mean(0))
k=np.clip(ND.distance_transform_edt(np.pad(m,1))[1:-1,1:-1]/14,0,1)[...,None]
im=Image.fromarray((np.clip(B*(1-k)+c*k,0,1)*255).round().astype('u1')); im.save(sys.argv[3],quality=84,method=6)

