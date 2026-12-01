import os; os.environ['DOWN']='0.65'
from morro_zones_t131 import *
import numpy as np
from scipy import ndimage
G=[[[2483,1900],[2519,1900],1],[[2860,1562],[2860,1618],1],[[2420,1590],[2420,1626],1]]
B=gateblock(G)
Z={n:bfs(B,T[k])&bfs(B,T[k],True) for n,k in [('bastion','lighthouse'),('plaza','plaza'),('outer','court')]}
for n,z in Z.items(): print(n,z.sum()*.25)
# gates sealed?
for n,z in Z.items():
  print(n,'fw',bfs(B,{'bastion':T['lighthouse'],'plaza':T['plaza'],'outer':T['court']}[n]).sum()*.25)
def px(c,r): return (X0+c*ST, Y0+r*ST)
def fps(cands,k,mind):
  out=[]
  for _ in range(k):
    best=None;bd=-1
    for p in cands:
      d=min([np.hypot(p[0]-q[0],p[1]-q[1]) for q in out] or [1e9])
      if d>bd: bd=d;best=p
    if bd<mind: break
    out.append(best)
  return out
res={}
for n,z in Z.items():
  inner=ndimage.binary_erosion(z,iterations=3)  # >=1.5 m from the edge
  edge=inner & ~ndimage.binary_erosion(z,iterations=5)
  # sea-wall edges: outside neighbours within 4 cells much lower; roof edges: much higher
  lo=ndimage.minimum_filter(np.where(z,99,h),size=13); hi=ndimage.maximum_filter(np.where(z,-99,h),size=13)
  rr,cc=np.nonzero(edge & ((h-lo>4)|(hi-h>4)))
  c=[px(c_,r_) for r_,c_ in zip(rr,cc)][::3]
  sp=fps(c,{'bastion':7,'plaza':6,'outer':12}[n],{'bastion':70,'plaza':60,'outer':160}[n])
  res[n]=[(int(x),int(y)) for x,y in sp]
  print(n,'spawns',res[n])
  cent=ndimage.center_of_mass(inner); print(n,'centre',px(cent[1],cent[0]))
img('zones7.png',[Z['plaza'],Z['outer'],Z['bastion']],G)
im=Image.open('zones7.png'); D=ImageDraw.Draw(im)
for n,l in res.items():
  for x,y in l: c,r=cell(x,y); D.rectangle((c*2-4,r*2-4,c*2+4,r*2+4),fill=(255,0,255))
im.save('zones7.png')
want={'quickhand':('bastion',(2300,2010)),'cache':('bastion',(2250,1820)),'ironhide':('plaza',(2560,1760)),'fleetfoot':('plaza',(2575,1560)),'forge':('outer',(2925,1830)),'secondwind':('outer',(2700,1180))}
for k,(z,(x,y)) in want.items():
  inner=ndimage.binary_erosion(Z[z],iterations=4); rr,cc=np.nonzero(inner)
  c,r=cell(x,y); i=np.argmin((rr-r)**2+(cc-c)**2); print(k,px(cc[i],rr[i]),round(float(h[rr[i],cc[i]]),1))
