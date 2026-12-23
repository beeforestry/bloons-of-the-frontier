import sys; sys.path.insert(0,sys.argv[1]+'/rig'); from lib import *
S=sys.argv[1]
def body(src,y0,near=None):
    P,U,F,T=load(src); F=F[(P[F][:,:,1].min(1)>y0)]
    if near is not None: F=F[np.abs(P[F].mean(1)[:,0]-near[0])<near[1]]; F=F[np.abs(P[F].mean(1)[:,2]-near[2])<near[3]]
    i,inv=weld(P); W=inv[F]; lab=components(W,len(i)); l=lab[W[:,0]]; c=np.bincount(l); F=F[c[l]>0.01*len(F)]
    u=np.unique(F); m=np.full(len(P),-1); m[u]=np.arange(len(u)); return P[u],U[u],m[F],T
def shot(P,U,F,T,yaw,name,W=700,H=700,grid=True):
    a=np.radians(yaw); X=P[:,0]*np.cos(a)-P[:,2]*np.sin(a); Zz=P[:,0]*np.sin(a)+P[:,2]*np.cos(a); lo,hi=P[:,1].min(),P[:,1].max(); k=(H-60)/(hi-lo)
    ti,ba,_=raster(np.stack([W/2+X*k,H-30-(P[:,1]-lo)*k],1),-Zz,F,W,H); t=np.array(T).astype(float); h,w=t.shape[:2]; im=np.full((H,W,3),110.); m=ti>=0; uv=(U[F[ti[m]]]*ba[m][:,:,None]).sum(1); N=np.cross(P[F][:,1]-P[F][:,0],P[F][:,2]-P[F][:,0]); N/=np.linalg.norm(N,axis=1)[:,None]+1e-12
    im[m]=np.clip((t[np.clip((uv[:,1]*h).astype(int),0,h-1),np.clip((uv[:,0]*w).astype(int),0,w-1)]/255)**.6*255*(.6+.5*np.abs(N[ti[m]]@np.array([np.sin(a),.4,np.cos(a)])))[:,None],0,255)
    from PIL import ImageDraw; I=Image.fromarray(im.astype('uint8')); d=ImageDraw.Draw(I)
    for q in range(0,11): y=H-30-(hi-lo)*q/10*k; d.line([(0,y),(W,y)],fill=(255,255,0) if q%5==0 else (170,170,60)); d.text((2,y-11),f'{q/10:.1f}',fill=(255,255,255))
    for q in range(-6,7): x=W/2+q*.1*(hi-lo)*k; d.line([(x,0),(x,H)],fill=(170,60,60) if q else (255,0,0)); d.text((x+2,2),f'{q/10:.1f}',fill=(255,255,255))
    return I
if __name__=='__main__':
    P,U,F,T=body(S+'/raw/spartan_0_raw.glb',-0.151); print(len(P),len(F),P.min(0),P.max(0))
    # barrel direction: farthest vertex from the axis in the upper body
    c=np.median(P,0); up=P[:,1]>P[:,1].min()+.55*np.ptp(P[:,1]); r=P[up]-c; far=r[np.argsort(-np.hypot(r[:,0],r[:,2]))[:40]].mean(0); yaw=np.arctan2(far[2],far[0]); print('barrel yaw',np.degrees(yaw))
    R=lambda P,a:np.stack([P[:,0]*np.cos(a)+P[:,2]*np.sin(a),P[:,1],-P[:,0]*np.sin(a)+P[:,2]*np.cos(a)],1)
    P=R(P-[c[0],P[:,1].min(),c[2]],yaw); P/=np.ptp(P[:,1]); np.savez(S+'/rig/sp.npz',P=P,U=U,F=F); T.save(S+'/rig/sp.png')
    ims=[shot(P,U,F,T,y,'') for y in (0,90,180,270)]; o=Image.new('RGB',(1400,1400)); [o.paste(i,(q%2*700,q//2*700)) for q,i in enumerate(ims)]; o.save(S+'/rig/sp_views.png')
