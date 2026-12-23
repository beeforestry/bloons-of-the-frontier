import sys; sys.path.insert(0,sys.argv[1]+'/rig'); from lib import *; from s1 import shot
S=sys.argv[1]; d=np.load(S+'/rig/sp.npz'); P,U,F=d['P'],d['U'],d['F']; T=Image.open(S+'/rig/sp.png')
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); nz=lambda v:v/np.linalg.norm(v,axis=-1,keepdims=True)
zc=.035; legs={}
for n,s in (('R',1),('L',-1)):
    m=(P[:,2]-zc)*s>0; sl=lambda y,h=.012:P[m&(np.abs(P[:,1]-y)<h)]
    A=sl(.115); K=sl(.345); K=K[(K[:,2]-zc)*s>.05]; mid=lambda q:(q.min(0)+q.max(0))/2; a,k=mid(A),mid(K); f=P[m&(P[:,1]<.05)]; toe=f[np.argsort(f@np.array([.6,0,.75*s]))[-60:]].mean(0); heel=f[np.argsort(f@np.array([.6,0,.75*s]))[:60]].mean(0)
    legs[n]=dict(H=np.array([-.045,.475,zc+.085*s]),K=k,A=a,toe=toe,heel=heel); print(n,{q:v.round(3).tolist() for q,v in legs[n].items()})
def frame(u,p): u=nz(u); y=nz(p-u*(u@p)); return np.stack([u,y,np.cross(u,y)],1)
def weights():
    w=np.zeros((len(P),4)); side=np.where(P[:,2]>zc,1,-1)  # w: thigh, shin, foot, side
    for n,s in (('R',1),('L',-1)):
        L=legs[n]; m=(side==s)&(P[:,1]<.5); q=P[m]; th=L['K']-L['H']; t=(q-L['H'])@th/(th@th); wl=ss(-.05,.55,t)*ss(.0,.05,(q[:,2]-zc)*s+.02)
        pouch=(q[:,0]<-.085)&(q[:,1]>.385+.0); wl*=1-ss(0,.03,np.minimum(-.075-q[:,0],q[:,1]-.385)) ; wl=np.where(q[:,1]<.36,np.maximum(wl,ss(.40,.34,q[:,1])),wl)
        sh=L['A']-L['K']; ts=(q-L['K'])@nz(sh); td=(q-L['K'])@nz(th); kw=ss(-.045,.045,(ts+td)/2); yy=q[:,1]; fw=ss(.135,.085,yy)
        w[m,0]=wl*(1-kw); w[m,1]=wl*kw*(1-fw); w[m,2]=wl*kw*fw
        w[m,3]=s
    return w
W=weights()
def pose(P,legs,tgt,W,pelvis=np.zeros(3),LK=1.42,LS=1.12,yawf=None):
    out=P+pelvis
    Q=out*(1-W[:,:3].sum(1))[:,None]; new={}
    for n,s in (('R',1),('L',-1)):
        L=legs[n]; m=W[:,3]==s; H=L['H']+pelvis; A=np.array(tgt[n]['A'],float); l1,l2=.228,.272; LK=l1/np.linalg.norm(L['K']-L['H']); LS=l2/np.linalg.norm(L['A']-L['K'])
        v=A-H; D=min(np.linalg.norm(v),(l1+l2)*.999); u=nz(v); c=(l1*l1-l2*l2+D*D)/(2*D); h=np.sqrt(max(0,l1*l1-c*c)); pole=np.array(tgt[n]['pole'],float); y=nz(pole-u*(u@pole)); K=H+u*c+y*h; A=H+u*D
        bp=nz((L['toe']-L['heel'])*[1,0,1]); tp=nz(np.array(tgt[n]['pole'],float)*[1,0,1]); tf=np.array([np.cos(tgt[n]['yaw']),0,np.sin(tgt[n]['yaw'])])
        def seg(q,b0,b1,t0,t1,k): B=frame(b1-b0,bp); G=frame(t1-t0,tf); loc=(q-b0)@B; loc[:,0]*=k; return t0+loc@G.T
        q=P[m]; Q[m]+=W[m,0:1]*seg(q,L['H'],L['K'],H,K,LK)+W[m,1:2]*seg(q,L['K'],L['A'],K,A,LS)
        Bf=np.stack([bp,[0,1,0],np.cross(bp,[0,1,0])],1); Gf=np.stack([tf,[0,1,0],np.cross(tf,[0,1,0])],1); Q[m]+=W[m,2:3]*(A+((q-L['A'])@Bf)@Gf.T)
        rf=lambda x:A+((x-L['A'])@Bf)@Gf.T; new[n]=dict(H=H,K=K,A=A,toe=rf(L['toe']),heel=rf(L['heel']))
    return Q,new
if __name__=='__main__':
    up=np.array([.0,.115,0]); tgt={'R':dict(A=[-.2,.115,.235],pole=[.8,0,.5],yaw=.75),'L':dict(A=[.085,.115,-.2],pole=[1,0,-.1],yaw=-.12)}
    Q,nl=pose(P,legs,tgt,W,up); np.savez(S+'/rig/sp2.npz',P=Q,U=U,F=F,W=W,**{n+q:v for n in nl for q,v in nl[n].items()}); print({n:{q:v.round(3).tolist() for q,v in nl[n].items()} for n in nl}, Q.min(0),Q.max(0))
    sp=Image.open(S+'/v3/spartan_0.webp').convert('RGBA').resize((488,640),3); a=Image.new('RGB',(700,700),(110,110,110)); a.paste(sp,(106,30),sp)
    ims=[a]+[shot(Q,U,F,T,y,'') for y in (25,0,90,270,180)]; o=Image.new('RGB',(2100,1400)); [o.paste(i,(q%3*700,q//3*700)) for q,i in enumerate(ims)]; o.resize((1500,1000)).save(S+'/rig/sp2.png')
