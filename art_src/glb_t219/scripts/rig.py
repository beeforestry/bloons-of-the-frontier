# rig.py WORK unit : raw TRELLIS body -> faces +x, feet on y=0, height 1, leg joints and smooth leg weights (WORK/rig/<unit>2.npz)
import sys; S=sys.argv[1]; sys.path.insert(0,S+'/rig'); from lib import *
from units import UNITS
R=lambda P,a:np.stack([P[:,0]*np.cos(a)+P[:,2]*np.sin(a),P[:,1],-P[:,0]*np.sin(a)+P[:,2]*np.cos(a)],1)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); nz=lambda v:v/np.linalg.norm(v)
def seg(q,a,b): t=np.clip((q-a)@(b-a)/((b-a)@(b-a)),0,1); return np.linalg.norm(q-a-t[:,None]*(b-a),axis=1),t
n=sys.argv[2]; C=UNITS[n]; P,U,F,T=load('%s/raw/%s_raw.glb'%(S,n)); T.save(S+'/rig/%s.png'%n)
i,inv=weld(P); lab=components(inv[F],len(i)); l=lab[inv[F][:,0]]; c=np.bincount(l); F=F[c[l]>.004*len(F)]; u=np.unique(F); m=np.full(len(P),-1); m[u]=np.arange(len(u)); P,U,F=P[u],U[u],m[F]
lo=P[P[:,1]<P[:,1].min()+.1]; P=P-[(lo[:,0].min()+lo[:,0].max())/2,P[:,1].min(),(lo[:,2].min()+lo[:,2].max())/2]; P/=np.ptp(P[:,1]); P=R(P,np.pi/2) # the art faces +z; x' = forward, z' = its right
rigid=np.zeros(len(P),bool)
for b in C['rigid']: rigid|=((P>np.array(b[:3]))&(P<np.array(b[3:]))).all(1) # weapon, shield, cape: they ride on the body
J={}
for k in 'RL':
    H,K,A=[np.array(v,float) for v in C[k]]
    for q,h in ((K,.02),(A,.012)): # centre each joint in its own slice
        for _ in range(3):
            s=P[(np.abs(P[:,1]-q[1])<h)&~rigid&(np.hypot(P[:,0]-q[0],P[:,2]-q[2])<.085)]
            if len(s)>5: q[[0,2]]=((s.min(0)+s.max(0))/2)[[0,2]]
    f=P[(P[:,1]<.05)&(np.hypot(P[:,0]-A[0],P[:,2]-A[2])<.2)&(np.sign(P[:,2]-C['zc'])==(1 if k=='R' else -1))]; g=f-f.mean(0); w,v=np.linalg.eigh((g[:,[0,2]].T@g[:,[0,2]])); d=np.array([v[0,1],0,v[1,1]]); d*=np.sign(d[0]) or 1; t=f@d
    J[k]=dict(H=H,K=K,A=A,toe=f[t>np.quantile(t,.93)].mean(0),heel=f[t<np.quantile(t,.07)].mean(0)); print(n,k,{a:b.round(3).tolist() for a,b in J[k].items()})
W=np.zeros((len(P),4)); D={}
for k in 'RL':
    j=J[k]; d1,t1=seg(P,j['H'],j['K']); d2,_=seg(P,j['K'],j['A']); d3,_=seg(P,j['heel']+[0,.02,0],j['toe']+[0,.02,0]); D[k]=np.minimum(d1,np.minimum(d2,d3))
side=np.where(D['R']<D['L'],1.,-1.)
for k,s in (('R',1),('L',-1)):
    j=J[k]; q=P; r=C['r']; near=1-ss(r,r*1.45,D[k]); th=j['K']-j['H']; t=(q-j['H'])@th/(th@th); wl=near*ss(-.05,.5,t)*(side==s)*~rigid
    ts=(q-j['K'])@nz(j['A']-j['K']); td=(q-j['K'])@nz(th); kw=ss(-.045,.045,(ts+td)/2); fw=ss(j['A'][1]+.03,j['A'][1]-.02,q[:,1])
    W[:,0]+=wl*(1-kw); W[:,1]+=wl*kw*(1-fw); W[:,2]+=wl*kw*fw
# even the weights out over the surface so cloth next to a leg bends instead of tearing
i,inv=weld(P); E=np.unique(np.sort(np.concatenate([inv[F][:,[0,1]],inv[F][:,[1,2]],inv[F][:,[2,0]]]),1),axis=0); X=W[i][:,:3]; deg=np.bincount(E.ravel(),minlength=len(i))[:,None]+1e-9
for _ in range(C.get('smooth',5)):
    a=np.zeros_like(X); np.add.at(a,E[:,0],X[E[:,1]]); np.add.at(a,E[:,1],X[E[:,0]]); Y=.5*X+.5*a/deg; keep=(P[i][:,1]<.17)&(X.sum(1)>.98); X=np.where(keep[:,None],X,Y)
W[:,:3]=X[inv]; W[:,3]=side; W[W[:,:3].sum(1)<.02]=0
for b in C.get('cape',[]): c=((P>np.array(b[:3]))&(P<np.array(b[3:]))).all(1)&(W[:,:3].sum(1)<.3); W[c]=0; W[c,0]=ss(b[4],b[1]+.05,P[c,1]) # loose cloth: weight in the first slot, no side
o={a+b:v for a in 'RL' for b,v in J[a].items()}
P0=P.copy()
if 'turn' in C: # an archer stands side-on: turn the legs a little and the shoulders the rest of the way, so the arrow points forward
    lo,hi,y0,y1=C['turn']; ang=lambda y:np.radians(lo+(hi-lo)*ss(y0,y1,y)); cx=np.array(C['axis']); rot=lambda p,a:np.stack([(p[:,0]-cx[0])*np.cos(a)-(p[:,2]-cx[1])*np.sin(a),p[:,1],(p[:,0]-cx[0])*np.sin(a)+(p[:,2]-cx[1])*np.cos(a)],1)
    P=rot(P,ang(P[:,1]))
    if 'head' in C: h,y0,y1,rr=C['head']; q=P[(P[:,1]>.77)&(P[:,1]<.86)&(np.hypot(P[:,0]-cx[0],P[:,2]-cx[1])<.17)]; hc=((q.min(0)+q.max(0))/2)[[0,2]]; print('head',hc); g=ss(y0,y1,P[:,1])*(1-ss(rr,rr*1.15,np.hypot(P[:,0]-hc[0],P[:,2]-hc[1]))); a=np.radians(h)*g; x,z=P[:,0]-hc[0],P[:,2]-hc[1]; P=np.stack([hc[0]+x*np.cos(a)-z*np.sin(a),P[:,1],hc[1]+x*np.sin(a)+z*np.cos(a)],1)
    o={a:rot(v[None],np.radians([lo]))[0] for a,v in o.items()}
np.savez(S+'/rig/%s2.npz'%n,P=P,P0=P0,U=U,F=F,W=W,**o); print('leg verts',(W[:,:3].sum(1)>.5).sum(),'of',len(P))
if len(sys.argv)>3:
    from s1 import shot
    ims=[shot(P,U,F,T,y,'') for y in (90,0,180,135)]
    q=np.zeros((4,4,3)); col=Image.new('RGB',(64,64)); a=np.array(col); a[:]=0
    for y in range(64):
        for x in range(64): a[y,x]=(x*4,y*4,60)
    s=W[:,:3].sum(1); UU=np.stack([np.clip(s,0,.98),np.clip(W[:,1]+W[:,2]*.5,0,.98)],1); ims+=[shot(P,UU,F,Image.fromarray(a),y,'') for y in (90,0)]
    O=Image.new('RGB',(4200,700)); [O.paste(v,(k*700,0)) for k,v in enumerate(ims)]; O.resize((2100,350)).save(S+'/rig/r_%s.png'%n)
