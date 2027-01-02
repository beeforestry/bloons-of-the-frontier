# paving round the lighthouse without the aerial's shadow and roof
import numpy as np,sys
from PIL import Image,ImageDraw,ImageFilter
g=Image.open(sys.argv[1]).convert('RGB');a=np.asarray(g).astype(float)
m=Image.new('L',g.size,0);d=ImageDraw.Draw(m);d.polygon([(x/2,y/2) for x,y in [(2165,1958),(2250,1945),(2345,1940),(2340,1985),(2318,2045),(2235,2062),(2170,2050)]],fill=255)
m=np.asarray(m.filter(ImageFilter.GaussianBlur(5)))/255.
s=a[905:955,1130:1185]; med=np.median(a[945:985,1160:1200].reshape(-1,3),0);print(med,np.median(s.reshape(-1,3),0))
r=np.random.default_rng(4);h,w=m.shape
n=sum(np.asarray(Image.fromarray((r.random((h//k,w//k))*255).astype('u1')).resize((w,h),3))/255.*q for k,q in((24,.5),(8,.3),(2,.2)))
t=med*(0.86+0.28*n)[...,None]
o=a*(1-m[...,None])+t*m[...,None];Image.fromarray(np.clip(o,0,255).astype('u1')).save(sys.argv[2],quality=82,optimize=True,progressive=True)
