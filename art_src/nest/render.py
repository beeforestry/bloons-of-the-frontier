"""Paint the map picture of the hive nest from the triangles of dump.mts, so the map view and first person show the same thing.
   python3 art_src/nest/render.py <dump.json> <out.webp>      needs numpy and Pillow"""
import json, sys
import numpy as np
from PIL import Image, ImageFilter

def rend(m,az,el,ppm,env=.5,rough=.2,metal=0,ss=3,pad=10,glow=None,k=1.0):
    nb=len(m['pos'])//9
    if glow: m={q:list(m[q])+list(glow[q]) for q in ('pos','nor','col')}
    a,e=np.radians(az),np.radians(el); f=np.array([-np.cos(e)*np.sin(a),-np.sin(e),-np.cos(e)*np.cos(a)]); r=np.cross(f,[0,1,0]); r/=np.linalg.norm(r); u=np.cross(r,f); M=np.stack([r,u,f])
    P=np.array(m['pos']).reshape(-1,3,3); N=np.array(m['nor']).reshape(-1,3,3); C=np.array(m['col']).reshape(-1,3,3); V=P@M.T; lo,hi=V.reshape(-1,3).min(0),V.reshape(-1,3).max(0); s=ppm*ss; W=int((hi[0]-lo[0])*s)+2*pad*ss; H=int((hi[1]-lo[1])*s)+2*pad*ss
    Z=np.full((H,W),np.inf); nn=np.zeros((H,W,3)); cc=np.zeros((H,W,3)); hit=np.zeros((H,W),bool); lit=np.zeros((H,W),bool); ti=-1
    for v,n,c in zip(V,N,C):
        ti+=1
        x=(v[:,0]-lo[0])*s+pad*ss; y=(hi[1]-v[:,1])*s+pad*ss; z=v[:,2]; d=(x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0])
        if d>=-1e-9: continue   # back faces are not drawn, as in the game
        x0,x1,y0,y1=int(max(0,x.min())),int(min(W-1,x.max()+1)),int(max(0,y.min())),int(min(H-1,y.max()+1)); X,Y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
        b=((X-x[0])*(y[2]-y[0])-(x[2]-x[0])*(Y-y[0]))/d; g=((x[1]-x[0])*(Y-y[0])-(X-x[0])*(y[1]-y[0]))/d; q=1-b-g; zz=q*z[0]+b*z[1]+g*z[2]; bx=(slice(y0,y1+1),slice(x0,x1+1)); on=(q>=-1e-6)&(b>=-1e-6)&(g>=-1e-6)&(zz<Z[bx]); Z[bx][on]=zz[on]; hit[bx][on]=True; lit[bx][on]=ti>=nb
        w=np.stack([q,b,g],-1)[on]; nn[bx][on]=w@n; cc[bx][on]=w@c
    nn/=np.linalg.norm(nn,axis=-1,keepdims=True)+1e-9; view=-f; un=lambda v:np.array(v,float)/np.linalg.norm(v); sun=un(-r*.5+u*.9+view*.6); lam=np.clip(nn@sun,0,1); sky=.5+.5*nn[...,1]; hf=un(sun+view); sp=np.clip(nn@hf,0,1)**(6/rough**1.3); fr=(1-np.clip(nn@view,0,1))**4; ref=2*(nn@view)[...,None]*nn-view; up=np.clip(ref[...,1]*.5+.5,0,1)
    lin=cc**2.2; envc=np.stack([.35+.45*up,.42+.5*up,.5+.6*up],-1); F=(.04*(1-metal)+lin*metal*1.6+(1-.04)*(fr[...,None])*.6*(1-rough)); out=lin*(1-metal*.75)*(lam[...,None]*np.array([2.4,2.25,2.0])+sky[...,None]*np.array([.55,.65,.8])+.12)+F*envc*(env*1.6)+sp[...,None]*(.9*(1-rough)*(1+metal*.3))
    out[lit]=(cc[lit]**1.5)*1.25*k
    img=np.clip(out/(1+out*.35),0,1)**(1/2.2)
    if glow:
        gl=Image.fromarray((np.clip(cc*lit[...,None],0,1)*255).astype('uint8')); img=np.clip(img+sum(np.asarray(gl.filter(ImageFilter.GaussianBlur(b*ss)),float)/255*w for b,w in ((3,.3),(9,.35)))*k,0,1)
    A=np.dstack([img*hit[...,None],hit]); h2,w2=H//ss,W//ss; A=A[:h2*ss,:w2*ss].reshape(h2,ss,w2,ss,4).mean((1,3)); A[...,:3]/=np.maximum(A[...,3:],1e-4); return Image.fromarray((np.clip(A,0,1)*255).astype('uint8'),'RGBA')

if __name__ == '__main__':
    m = json.load(open(sys.argv[1])); im = rend(m['body'], 20, 47, 66, rough=.95, glow=m['glow'], pad=6)
    a = im.getchannel('A'); line = Image.merge('RGBA', [Image.new('L', im.size, v) for v in (18, 10, 10)] + [a.filter(ImageFilter.MaxFilter(3))]); line.alpha_composite(im)
    line = line.crop(line.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()); line.save(sys.argv[2], quality=92, method=6); print(line.size)
