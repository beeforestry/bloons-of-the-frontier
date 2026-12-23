import sys; sys.path.insert(0,sys.argv[1]+'/rig'); from lib import *; from PIL import ImageDraw
S=sys.argv[1]; d=np.load(S+'/rig/sp2.npz'); P,U,F=d['P'],d['U'],d['F']; T=np.array(Image.open(S+'/rig/sp.png')).astype(float)
def proj(P,yaw,pit):
    a,b=np.radians(yaw),np.radians(pit); X=P[:,0]*np.cos(a)-P[:,2]*np.sin(a); Z=P[:,0]*np.sin(a)+P[:,2]*np.cos(a); return np.stack([X,P[:,1]*np.cos(b)-Z*np.sin(b)],1),-(Z*np.cos(b)+P[:,1]*np.sin(b))
def grid(I,k,W,H,st=10):
    d=ImageDraw.Draw(I)
    for x in range(0,W,st): d.line([(x*k,0),(x*k,H*k)],fill=(220,220,60) if x%50==0 else (120,120,70)); d.text((x*k+1,1),str(x),fill=(255,255,255))
    for y in range(0,H,st): d.line([(0,y*k),(W*k,y*k)],fill=(220,220,60) if y%50==0 else (120,120,70)); d.text((1,y*k+1),str(y),fill=(255,255,255))
    return I
if __name__=='__main__':
    yaw,pit=float(sys.argv[2]),float(sys.argv[3]); k=6; q,z=proj(P,yaw,pit); lo,hi=q.min(0),q.max(0); s=158/(hi[1]-lo[1]); W=150; px=np.stack([5+(q[:,0]-lo[0])*s,159-(q[:,1]-lo[1])*s],1); print('scale',s,'lo',lo)
    ti,ba,_=raster(px*k,z,F,W*k,160*k); m=ti>=0; uv=(U[F[ti[m]]]*ba[m][:,:,None]).sum(1); h=T.shape[0]; im=np.full((160*k,W*k,3),90.); N=np.cross(P[F][:,1]-P[F][:,0],P[F][:,2]-P[F][:,0]); N/=np.linalg.norm(N,axis=1)[:,None]+1e-12
    im[m]=np.clip((T[np.clip((uv[:,1]*h).astype(int),0,h-1),np.clip((uv[:,0]*h).astype(int),0,h-1)]/255)**.6*255*(.55+.6*np.abs(N[ti[m]]@np.array([.5,.7,.5])))[:,None],0,255)
    A=grid(Image.fromarray(im.astype('uint8')),k,W,160); sp=Image.open(S+'/v3/spartan_0.webp').convert('RGBA'); B=Image.new('RGB',(130*k,160*k),(90,90,90)); b=sp.resize((sp.width*k,sp.height*k),3); B.paste(b,(0,0),b); grid(B,k,130,160); o=Image.new('RGB',(280*k,160*k)); o.paste(B,(0,0)); o.paste(A,(130*k,0)); o.save(S+'/rig/lm.png')
