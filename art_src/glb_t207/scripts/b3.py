import sys; sys.path.insert(0,sys.argv[1]+'/rig'); from lib import *; from s1 import shot; import s2; from s2 import frame,ss,nz; from s3 import proj,grid
S=sys.argv[1]; yaw,pit=float(sys.argv[2]),float(sys.argv[3]); d=np.load(S+'/rig/ap1.npz'); u=np.unique(d['F']); mp=np.full(len(d['P']),-1); mp[u]=np.arange(len(u)); P,U,F=d['P'][u],d['U'][u],mp[d['F']]; T=Image.open(S+'/rig/ap.png'); zc=.035
J={'R':dict(H=np.array([.03,.37,.12]),K=np.array([.215,.02,.135]),A=np.array([.255,-.275,.125]),pitch=.2,yaw=.12),'L':dict(H=np.array([-.02,.37,-.06]),K=np.array([-.165,.01,-.06]),A=np.array([-.385,-.225,-.055]),pitch=-.62,yaw=-.12)}
# arms: weights, tucked in a little
az=np.abs(P[:,2]); b=.2+.055*ss(.7,.5,P[:,1]); wa=ss(b-.03,b+.035,az)*(P[:,0]>-.2)*(P[:,1]<.82); fw=ss(.55,.45,P[:,1])*wa; sd=np.where(P[:,2]>0,1,-1)
for s in (1,-1):
    m=sd==s; o=np.array([-.02,.755,.225*s]); a=s*.2*wa[m]; q=P[m]-o; P[m]=o+np.stack([q[:,0],q[:,1]*np.cos(a)-q[:,2]*np.sin(a),q[:,1]*np.sin(a)+q[:,2]*np.cos(a)],1)
W=np.zeros((len(P),4)); W2=np.stack([wa,fw,sd,np.zeros(len(P))],1)
leg=(wa<.02)
def segd(j): th=j['K']-j['H']; t=np.clip((P-j['H'])@th/(th@th),0,1)[:,None]; return np.linalg.norm(P-j['H']-t*th,axis=1)
dR,dL=segd(J['R']),segd(J['L']); s=np.where(dR<dL,1,-1); lat=1+(ss(-.005,.06,np.abs(dR-dL))-1)*ss(.09,.17,P[:,1])
 
for n,k in (('R',1),('L',-1)):
    m=(s==k)&leg&(P[:,1]<.5); q=P[m]; j=J[n]; th=j['K']-j['H']; t=(q-j['H'])@th/(th@th); W[m,0]=ss(-.08,.4,t)*lat[m]*(1-ss(.0,.06,np.minimum(-.19-q[:,0],q[:,1]-.3))); W[m,3]=k; W[m,1]=.5*ss(.72,1.0,t)*(W[m,0]>.5); W[m,0]-=W[m,1]
# the trouser ends tuck into the shins
for n,k in (('R',1),('L',-1)):
    j=J[n]; m=np.where((s==k)&leg&(P[:,1]<.16))[0]; th=j['K']-j['H']; t=(P[m]-j['H'])@th/(th@th); c=j['H']+t[:,None]*th; e=t>.8; off=(P[m][e]-c[e]).mean(0); c=c+off*(1-ss(.85,1.0,t))[:,None]; P[m]=c+(P[m]-c)*(1-.55*ss(.84,1.02,t))[:,None]+th*(.13*ss(.8,1.0,t))[:,None]
# hose stays with the body
j=J['L']; ax=nz(j['K']-j['H']); rel=P-j['H']; tl=rel@ax; dr=np.linalg.norm(rel-np.outer(tl,ax),axis=1); HOSE=(dr>.165)&(P[:,2]<-.2); print('hose',HOSE.sum(),'left thigh radius',np.percentile(dr[(P[:,2]<0)&leg&(P[:,1]<.3)],[50,90,99]).round(3))
h=(P[:,2]<-.185)&(P[:,1]>.26)&(wa<.5)&HOSE; W[h,:3]=0
parts=[(P,U,F,W,W2)]; e=np.load(S+'/rig/sp.npz'); eP,eU,eF,eW=e['P'],e['U'],e['F'],s2.W
for n,k in (('R',1),('L',-1)):
    keep=(eW[:,3]==k)&(eW[:,1]+eW[:,2]>.45); f=eF[keep[eF].all(1)]; v=np.unique(f); mm=np.full(len(eP),-1); mm[v]=np.arange(len(v)); f=mm[f]; q=eP[v]; w=eW[v]; L=s2.legs[n]; j=J[n]; rs=1.12
    bp=nz((L['toe']-L['heel'])*[1,0,1]); c,sn=np.cos(j['yaw']),np.sin(j['yaw']); tp=np.array([c,0,sn]); B=frame(L['A']-L['K'],bp); G=frame(j['A']-j['K'],tp); l=(q-L['K'])@B; l[:,0]*=np.linalg.norm(j['A']-j['K'])/np.linalg.norm(L['A']-L['K']); t=np.clip(l[:,0]/np.linalg.norm(j['A']-j['K']),0,1)[:,None]; l[:,1:]*=.74+.5*t-.1*t*t; l[:,1:2]-=.012*(1-t); tk=t[:,0]; l0=l[:,0]/np.linalg.norm(j['A']-j['K']); l[:,1:]*=(1-.5*ss(.1,-.06,l0))[:,None]; l[:,0]-=.035*ss(.2,0,l0); shin=j['K']+l@G.T
    Bf=np.stack([bp,[0,1,0],np.cross(bp,[0,1,0])],1); fd=np.array([c*np.cos(j['pitch']),np.sin(j['pitch']),sn*np.cos(j['pitch'])]); up=nz(np.array([0,1,0])-fd*fd[1]); Gf=np.stack([fd,up,np.cross(fd,up)],1); foot=j['A']+(((q-L['A'])@Bf)*rs*[1.0,1.0,.95])@Gf.T
    wf=(w[:,2]/(w[:,1]+w[:,2]))[:,None]; Q=shin*(1-wf)+foot*wf; ww=np.zeros((len(v),4)); ts=((Q-j['K'])@(j['A']-j['K']))/((j['A']-j['K'])@(j['A']-j['K'])); ww[:,0]=.5*ss(.3,.02,ts)*(1-wf[:,0]); ww[:,1]=1-wf[:,0]-ww[:,0]; ww[:,2]=wf[:,0]; ww[:,3]=k; j['toe']=j['A']+(((L['toe']-L['A'])@Bf)*rs)@Gf.T; j['heel']=j['A']+(((L['heel']-L['A'])@Bf)*rs)@Gf.T; j['fd']=fd; j['up']=up
    o=sum(len(x[0]) for x in parts); parts.append((Q,eU[v]*0+[.5,-1],f+o,ww,np.zeros((len(v),4))))
P,U,F,W,W2=[np.concatenate([x[i] for x in parts]) for i in range(5)]
np.savez(S+'/rig/ap2.npz',P=P,U=U,F=F,W=W,W2=W2,**{n+q:v for n in J for q,v in J[n].items()}); print(P.min(0),P.max(0),{n:J[n]['toe'].round(2).tolist()+J[n]['heel'].round(2).tolist() for n in J})
k=6;q,z=proj(P,yaw,pit); lo,hi=q.min(0),q.max(0); sc=(176-6)/(hi[1]-lo[1]); Wd=130; px=np.stack([5+(q[:,0]-lo[0])*sc,175-(q[:,1]-lo[1])*sc],1); print('SC',sc,'LO',lo.tolist())
ti,ba,_=raster(px*k,z,F,Wd*k,176*k); m=ti>=0; t=np.array(T).astype(float); uv=np.clip((U[F[ti[m]]]*ba[m][:,:,None]).sum(1),0,1); h=t.shape[0]; im=np.full((176*k,Wd*k,3),90.); N=nz(np.cross(P[F][:,1]-P[F][:,0],P[F][:,2]-P[F][:,0])+1e-15); im[m]=np.clip((t[np.clip((uv[:,1]*h).astype(int),0,h-1),np.clip((uv[:,0]*h).astype(int),0,h-1)]/255)**.6*200*(.45+.75*np.abs(N[ti[m]]@np.array([.5,.7,.5])))[:,None],0,255)
A=grid(Image.fromarray(im.astype('uint8')),k,Wd,176); a=Image.open(S+'/v3/bug_apiarist.webp').convert('RGBA'); B=Image.new('RGB',(100*k,176*k),(90,90,90)); b=a.resize((92*k,176*k),3); B.paste(b,(0,0),b); grid(B,k,100,176); o=Image.new('RGB',(230*k,176*k)); o.paste(B,(0,0)); o.paste(A,(100*k,0)); o.save(S+'/rig/lm.png')
