# geo.py (from glb_t207, keeps small meshes as they are, denser colour samples) S : posed mesh -> closed soles, decimated, unwrapped; per-texel position/normal/AO/source colour maps
import sys; sys.path.insert(0,sys.argv[1]+'/rig'); from lib import *; import xatlas, fast_simplification as fs, time
from scipy.spatial import cKDTree
S=sys.argv[1]; name=sys.argv[2]; TRIS=int(sys.argv[3]); R=int(sys.argv[4]); t0=time.time()
d=np.load(f'{S}/rig/{name}2.npz'); P,U,F,W=d['P'],d['U'],d['F'],d['W']; W=np.concatenate([W,d['W2']],1) if 'W2' in d.files else W; YC=float(sys.argv[5]) if len(sys.argv)>5 else .55; ZS=float(sys.argv[6]) if len(sys.argv)>6 else .62; T=np.array(Image.open(f'{S}/rig/{name}.png')).astype(float)/255
# --- drop the inner walls nobody can see (kept near the joints, where a bent leg may show them)
def outer(P,F,res=420,n=34):
    gi=(np.arange(n)+.5)/n; ph=np.arccos(1-2*gi); th=np.pi*(1+5**.5)*np.arange(n); V=np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],1); seen=np.zeros(len(F),bool); N=np.cross(P[F][:,1]-P[F][:,0],P[F][:,2]-P[F][:,0]); c=(P.min(0)+P.max(0))/2; r=np.linalg.norm(P-c,axis=1).max()
    for v in V:
        x=np.cross([0,1,0.001],v); x/=np.linalg.norm(x); y=np.cross(v,x); f=np.where(N@v>0)[0]; q=np.stack([(P-c)@x,(P-c)@y],1)/r*res/2+res/2; ti=raster(q,-(P-c)@v,F,res,res)[0]; ti=ti[ti>=0]; seen[np.unique(ti)]=True
    vs=np.zeros(len(P),bool); vs[F[seen]]=True; return seen|vs[F].any(1)
_i,_v=weld(P); _F=_v[F]; keep=outer(P[_i],_F); lw=W[:,:3].sum(1)[F].max(1); keep|=(lw>.02)&(P[F][:,:,1].mean(1)<.6); print('outer faces',keep.sum(),'of',len(F)); F=F[keep]; _u=np.unique(F); _m=np.full(len(P),-1); _m[_u]=np.arange(len(_u)); P,U,W,F=P[_u],U[_u],W[_u],_m[F]
# --- dense colour samples of the original surface
A=np.linalg.norm(np.cross(P[F][:,1]-P[F][:,0],P[F][:,2]-P[F][:,0]),axis=1); rng=np.random.default_rng(1); f=rng.choice(len(F),2500000,p=A/A.sum()); r=rng.random((2500000,2)); r[r.sum(1)>1]=1-r[r.sum(1)>1]; b=np.stack([1-r.sum(1),r[:,0],r[:,1]],1)
sp=(P[F[f]]*b[:,:,None]).sum(1); su=(U[F[f]]*b[:,:,None]).sum(1); h=T.shape[0]; sc=T[np.clip((su[:,1]*h).astype(int),0,h-1),np.clip((su[:,0]*h).astype(int),0,h-1)]; sc[su[:,1]<0]=.32; sn=np.cross(P[F][:,1]-P[F][:,0],P[F][:,2]-P[F][:,0])[f]; sn/=np.linalg.norm(sn,axis=1)[:,None]+1e-12
# --- weld, flatten the jagged soles, cap them
i,inv=weld(P); P1=P[i]; W1=W[i]; F1=inv[F]; F1=F1[(F1[:,0]!=F1[:,1])&(F1[:,1]!=F1[:,2])&(F1[:,0]!=F1[:,2])]
for s,k in ((1,'R'),(-1,'L')):
    m=(W1[:,3]==s)&(W1[:,2]>.6); u=d[k+'up'] if k+'up' in d.files else np.array([0,1.,0]); h=P1@u; h0=h[m].min()+.034; q=m&(h<h0); P1[q]+=np.outer(h0-.02-h[q],u)
def loops(F):
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); k=set(map(tuple,e)); nx={}
    for a,b in e:
        if (b,a) not in k: nx.setdefault(b,a)
    out=[]
    while nx:
        a=next(iter(nx)); l=[a]; c=nx.pop(a)
        while c!=a and c in nx: l.append(c); c=nx.pop(c)
        if c==a and len(l)>2: out.append(l)
    return out
cap=[]; Pn=[P1]; Wn=[W1]; n=len(P1); L=loops(F1); print('open loops',[len(l) for l in L][:12])
for l in L:
    if len(l)<4: cap.append(l[:3]) if len(l)==3 else None; continue
    c=P1[l].mean(0); w=W1[l].mean(0); w[3]=np.sign(w[3]) if abs(w[3])>.5 else 0; Pn.append(c[None]); Wn.append(w[None]); cap+= [[l[k],l[(k+1)%len(l)],n] for k in range(len(l))]; n+=1
P1=np.concatenate(Pn); W1=np.concatenate(Wn); F1=np.concatenate([F1,np.array(cap)]) if cap else F1
# --- decimate, keep winding consistent with the original normals
P2,F2=fs.simplify(P1.astype(np.float32),F1.astype(np.uint32),target_count=TRIS,agg=4) if len(F1)>TRIS*1.05 else (P1,F1); P2=P2.astype(float); F2=F2.astype(int); W2=W1[cKDTree(P1).query(P2)[1]]
k3=cKDTree(P1).query(P2,k=6); w=1/(k3[0]+1e-4); V=[k for k in range(W1.shape[1]) if k not in (3,6)]; W2[:,V]=(W1[k3[1]][:,:,V]*w[:,:,None]).sum(1)/w.sum(1)[:,None]; print('tris',len(F2),'verts',len(P2))
fn=np.cross(P2[F2][:,1]-P2[F2][:,0],P2[F2][:,2]-P2[F2][:,0]); vn=np.zeros_like(P2); [np.add.at(vn,F2[:,k],fn) for k in range(3)]; vn/=np.linalg.norm(vn,axis=1)[:,None]+1e-12
# --- unwrap
at=xatlas.Atlas(); at.add_mesh(P2.astype(np.float32),F2.astype(np.uint32),vn.astype(np.float32)); co=xatlas.ChartOptions(); co.max_iterations=2; co.normal_seam_weight=2; po=xatlas.PackOptions(); po.resolution=R; po.padding=3; po.bilinear=True; at.generate(co,po); vm,F3,UV=at[0]; F3=F3.astype(int); print('atlas',at.width,at.height,'charts',at.chart_count,round(at.utilization,2)); UV=np.array(UV,float); 
P3,N3,W3=P2[vm],vn[vm],W2[vm]
# --- texel maps
ti,ba,_=raster(UV*R,np.zeros(len(UV)),F3,R,R); m=ti>=0; g=F3[ti[m]]; B=ba[m][:,:,None]; tp=(P3[g]*B).sum(1); tn=(N3[g]*B).sum(1); tn/=np.linalg.norm(tn,axis=1)[:,None]; tw=(W3[g]*B).sum(1); tw[:,3]=np.sign(np.round(tw[:,3])); exec('if tw.shape[1]>4: tw[:,6]=np.sign(np.round(tw[:,6]))')
q=cKDTree(np.concatenate([sp,sn*.02],1)).query(np.concatenate([tp,tn*.02],1),k=2)[1]; tc=sc[q].mean(1)
# --- ambient occlusion from depth maps over the sphere
ao=np.zeros(len(tp)); tot=np.zeros(len(tp)); K=40
for k in range(K):
    y=1-2*(k+.5)/K; a=k*2.399963; dv=np.array([np.cos(a)*np.sqrt(1-y*y),y,np.sin(a)*np.sqrt(1-y*y)]); 
    if y<-.55: continue
    e1=np.cross(dv,[0,1,.01]); e1/=np.linalg.norm(e1); e2=np.cross(dv,e1); H=220; X=lambda p:np.stack([(p@e1)*H*ZS+H/2+0,((p-[0,YC,0])@e2)*H*ZS+H/2],1)
    _,_,zb=raster(X(P2),-(P2@dv),F2,H,H); u=X(tp+tn*.006); c=np.clip(u.astype(int),0,H-1); vis=(-(tp+tn*.006)@dv)<zb[c[:,1],c[:,0]]+.012; cs=np.maximum(0,tn@dv)*(.6+.4*max(0,y)); ao+=vis*cs; tot+=cs
ao=np.where(tot>0,ao/np.maximum(tot,1e-6),1)
np.savez(f'{S}/rig/{name}3.npz',P=P3,N=N3,W=W3,UV=UV,F=F3,m=m,tp=tp,tn=tn,tw=tw,tc=tc,ao=ao,ti=ti[m],P2=P2,F2=F2,R=R); print('done',round(time.time()-t0,1),'s')
