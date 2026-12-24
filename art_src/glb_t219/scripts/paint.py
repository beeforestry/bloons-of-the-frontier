# paint.py WORK unit [variant…] : the unit's own 2D art on its body. What the sprite shows is projected on (after a smooth warp that lines the painted
# details up with the modelled ones); the rest keeps the TRELLIS texture, recoloured to the sprite's palette. Writes WORK/rig/o_<name>.png
import sys; S=sys.argv[1]; sys.path.insert(0,S+'/rig'); from lib import *; from view import *; from units import UNITS
from scipy.spatial import cKDTree; from scipy.interpolate import RBFInterpolator; from scipy.ndimage import distance_transform_edt, gaussian_filter
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); lum=lambda c:c@np.array([.3,.59,.11])
def art(n):
    i=np.array(Image.open(f'{S}/v3/{n}.webp').convert('RGBA')).astype(float)/255; a=i[:,:,3]; ix=distance_transform_edt(a<.95,return_distances=False,return_indices=True); return i[:,:,:3][ix[0],ix[1]],a # bleed the paint past the outline
def bil(im,p):
    h,w=im.shape[:2]; x=np.clip(p[:,0]-.5,0,w-1.001); y=np.clip(p[:,1]-.5,0,h-1.001); i,j=y.astype(int),x.astype(int); v,u=y-i,x-j; g=im[i,j].T*(1-u)*(1-v)+im[i,j+1].T*u*(1-v)+im[i+1,j].T*(1-u)*v+im[i+1,j+1].T*u*v; return g.T
def surface(n,m=900000):
    d=np.load(f'{S}/rig/{n}2.npz'); P,F=d['P'],d['F']; A=np.linalg.norm(np.cross(P[F][:,1]-P[F][:,0],P[F][:,2]-P[F][:,0]),axis=1); r=np.random.default_rng(2); f=r.choice(len(F),m,p=A/A.sum()); b=r.random((m,2)); b[b.sum(1)>1]=1-b[b.sum(1)>1]; b=np.stack([1-b.sum(1),b[:,0],b[:,1]],1)[:,:,None]; return d,(P[F[f]]*b).sum(1),(d['P0'][F[f]]*b).sum(1)
def warp(n,d,f,yaw,pit,im,a):
    """small shifts (block matching on brightness) that take the body's rendered details to the painted ones"""
    k=2; P,U,F=d['P0'],d['U'],d['F']; H,W=a.shape; T=np.array(Image.open(f'{S}/rig/{n}.png')).astype(float)/255; ti,ba,_=raster(f(P)*k,proj(P,yaw,pit)[1],F,W*k,H*k); m=ti>=0; uv=(U[F[ti[m]]]*ba[m][:,:,None]).sum(1); h=len(T); r=np.zeros((H*k,W*k)); r[m]=lum(T[np.clip((uv[:,1]*h).astype(int),0,h-1),np.clip((uv[:,0]*h).astype(int),0,h-1)])**.6
    g=np.array(Image.fromarray((lum(im)**.8*255*(a>.5)).astype('uint8')).resize((W*k,H*k),3))/255.; hp=lambda q:q-gaussian_filter(q,7*k); r,g=hp(gaussian_filter(r,1)),hp(gaussian_filter(g,1)); R,D=9*k,5*k; src,dst=[],[]
    for y in range(R+D,H*k-R-D,5*k):
        for x in range(R+D,W*k-R-D,5*k):
            if m[y-R:y+R+1,x-R:x+R+1].mean()<.55: continue
            t=r[y-R:y+R+1,x-R:x+R+1]; t=t-t.mean(); nt=np.sqrt((t*t).sum()); b=(-1,0,0)
            for dy in range(-D,D+1,2):
                for dx in range(-D,D+1,2):
                    q=g[y+dy-R:y+dy+R+1,x+dx-R:x+dx+R+1]; q=q-q.mean(); c=(q*t).sum()/(nt*np.sqrt((q*q).sum())+1e-6)-.004*(abs(dx)+abs(dy)); b=max(b,(c,dx,dy))
            if b[0]>.45: src.append((x/k,y/k)); dst.append((b[1]/k,b[2]/k))
    src,dst=np.array(src),np.array(dst); t=cKDTree(src); nb=t.query(src,k=min(9,len(src)))[1]; ok=np.linalg.norm(dst-np.median(dst[nb],1),axis=1)<2; print(n,'matches',len(src),'kept',ok.sum(),'median shift',np.abs(dst[ok]).mean(0).round(2)); return RBFInterpolator(src[ok],dst[ok],smoothing=len(src)*.6,neighbors=60,kernel='thin_plate_spline')
def dilate(T,m): ix=distance_transform_edt(~m,return_distances=False,return_indices=True); return T[ix[0],ix[1]]
def paint(n,look=None):
    look=look or n
    d,sp,sp0=surface(n); g=np.load(f'{S}/rig/{n}3.npz'); tp,tn,tc,ao=g['tp'],g['tn'],g['tc'],g['ao']; C=UNITS[n]; q=cKDTree(sp).query(tp,k=1,workers=-1)[1]; p0=sp0[q]+(tp-sp[q])*0; J=json.load(open(f'{S}/rig/{n}_fit.json')); yaw,pit=J['yaw'],J['pit']; im,a=art(look); f,_=place(d['P0'],a>.5,yaw,pit); W=warp(n,d,f,yaw,pit,im,a)
    # normals in the un-turned pose, from the original triangles
    P0,F=d['P0'],d['F']; fn=np.cross(P0[F][:,1]-P0[F][:,0],P0[F][:,2]-P0[F][:,0]); vn=np.zeros_like(P0); [np.add.at(vn,F[:,k],fn) for k in range(3)]; i,inv=weld(P0); wn=np.zeros((len(i),3)); np.add.at(wn,inv,vn); wn/=np.linalg.norm(wn,axis=1)[:,None]+1e-12; n0=wn[cKDTree(P0[i]).query(p0,workers=-1)[1]]
    y,p=np.radians(yaw),np.radians(pit); cam=np.array([np.sin(y)*np.cos(p),np.sin(p),np.cos(y)*np.cos(p)]); face=n0@cam; k=5; H,Wd=a.shape; px=f(p0); z=proj(p0,yaw,pit)[1]; zb=raster(f(P0)*k,proj(P0,yaw,pit)[1],F,Wd*k,H*k)[2]; c=(px*k).astype(int); c=np.clip(c,2,[Wd*k-3,H*k-3]); near=np.max([zb[c[:,1]+dy,c[:,0]+dx]*(zb[c[:,1]+dy,c[:,0]+dx]<1e8)-1e3*(zb[c[:,1]+dy,c[:,0]+dx]>1e8) for dy in (-2,0,2) for dx in (-2,0,2)],0) if False else zb[c[:,1],c[:,0]]
    uv=px+np.concatenate([W(px[s:s+100000]) for s in range(0,len(px),100000)]); edge=bil(gaussian_filter((a>.5).astype(float),1.2)[:,:,None],uv)[:,0]; w=(z<near+.018)*ss(.12,.5,face)*ss(.12,.45,edge); col=bil(im,uv)
    # a weapon held in front of the body: its paint belongs to the weapon only, and the weapon itself gets plain metal shaded by its own modelling
    met=np.zeros(len(tp),bool)
    if 'metal' in C:
        b=C['metal']; met=((tp>np.array(b[:3]))&(tp<np.array(b[3:]))).all(1); Q=tc**.6; met&=(Q.max(1)-Q.min(1))/(Q.max(1)+.02)<C['grey']; x0,y0,x1,y1,r=C['cover']; v=np.array([x1-x0,y1-y0],float); t=np.clip((uv-[x0,y0])@v/(v@v),0,1); w[(np.linalg.norm(uv-[x0,y0]-t[:,None]*v,axis=1)<r)|met]=0
    # the part the art does not show: sprite colours of texels that look alike (same place, same TRELLIS colour), with the TRELLIS light and dark
    sure=np.where(w>.75)[0][::7]; G=tc**.6; hue=(tc-tc.mean(1)[:,None])/(tc.max(1)[:,None]+.04); K=np.concatenate([tp*.45,lum(G)[:,None]*.35,hue*C.get('hue',1.1)],1); r_=np.random.default_rng(3); L=lum(G)+.05
    t=cKDTree(K[sure]); base=np.zeros_like(tc); sc,sl=col[sure],L[sure]
    for i in range(0,len(tp),50000): # in slices, to stay small in memory
        i=slice(i,i+50000); qd,qi=t.query(K[i],k=90,workers=2); qw=1/(qd+.04)**2; qw/=qw.sum(1)[:,None]; rat=np.clip(L[i]/(sl[qi]*qw).sum(1),.45,1.6); base[i]=(sc[qi]*qw[:,:,None]).sum(1)*rat[:,None]*(.62+.5*ao[i])[:,None]
    if met.any(): base[met]=np.array(C['tones'].get(look))*((L[met]/np.median(L[met]))**1.1*(.5+.55*ao[met]))[:,None]
    out=base*(1-w)[:,None]+col*w[:,None]; out*=(.75+.27*ao)[:,None]; print(n,'painted from the art',round((w>.5).mean(),2)); return g,p0,uv,w,out,col
def save(g,c,name,gain=1.08):
    R=int(g['R']); T=np.zeros((R,R,3)); T[g['m']]=np.clip(c*gain,0,1); T=dilate(T,g['m']); Image.fromarray((T*255).astype('uint8')).save(f'{S}/rig/o_{name}.png')
if __name__=='__main__':
    n=sys.argv[2]
    for look in sys.argv[3:] or [n]: g,p0,uv,w,out,col=paint(n,look); save(g,out,look)
