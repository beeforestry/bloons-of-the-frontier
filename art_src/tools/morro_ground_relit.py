import numpy as np
from PIL import Image,ImageFilter
import sys
# first-person ground of El Morro with the fort's baked shadow taken off the lawn and the dry moat: relit.py <ground.jpg> <out.jpg>
g=Image.open(sys.argv[1]).convert("RGB"); a=np.asarray(g).astype(float)
r,gg,b=a[...,0],a[...,1],a[...,2]; L=.3*r+.59*gg+.11*b
grass=(gg>r*1.06)&(gg>b*1.0)
win=np.zeros(L.shape,bool); win[300:1010,800:1235]=True   # the lawn and the dry moat west and north of the fort (half-size px)
dark=grass&win&(L<68)
ys,xs=np.nonzero(grass&win&(L>=85)); lit=np.median(a[ys,xs],0); ds=np.median(a[dark],0); print('lit',lit,'dark',ds,dark.mean())
m=Image.fromarray((dark*255).astype('u1')).filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(2.2)); m=np.asarray(m)/255.
bl=np.stack([np.asarray(Image.fromarray(a[...,i].astype('u1')).filter(ImageFilter.GaussianBlur(14))).astype(float) for i in range(3)],-1)
tgt=lit*np.array([1.02,.94,.95]); n=a/np.maximum(bl,6); bl2=np.maximum(bl,6)
out=tgt*(0.55+0.45*np.clip(n,0.5,1.7)*1.0)*np.clip((bl2.mean(-1)/ds.mean())**0.25,0.85,1.15)[...,None]
rng=np.random.default_rng(3); ns=Image.fromarray((rng.random((186,276))*255).astype('u1')).resize(g.size,3); ns2=Image.fromarray((rng.random((744,1104))*255).astype('u1')).resize(g.size,3)
v=(np.asarray(ns)/255-.5)*.22+(np.asarray(ns2)/255-.5)*.16; out*=(1+v)[...,None]
o=a*(1-m[...,None])+np.clip(out,0,255)*m[...,None]
im=Image.fromarray(np.clip(o,0,255).astype('u1')); im.save(sys.argv[2],quality=82,optimize=True,progressive=True)
