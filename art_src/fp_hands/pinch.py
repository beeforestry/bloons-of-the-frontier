"""The hands of whoever throws darts: thumb against the tips of the first two fingers, hand raised, the tail over the base of the first finger.
The dart lies along -Z through the origin, the pinch at z = 0, its flights from ZF on; +Y up, right hand. Also the same hand let go, and the left
fist round the spares (the bow hand's hold, turned). python pinch.py -> poses.json and src/fps/handPoses.ts (needs numpy, scipy; reads the game's fp_hand.glb)"""
import json,os,struct,re,sys,numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as R
HERE=os.path.dirname(os.path.abspath(__file__));REPO=HERE+'/../../'
d=open(REPO+'public/assets/glb/fp_hand.glb','rb').read();n=struct.unpack('<I',d[12:16])[0];j=json.loads(d[20:20+n]);O=28+n
def acc(i,nc,dt):
    a=j['accessors'][i];b=j['bufferViews'][a['bufferView']];o=O+b.get('byteOffset',0)+a.get('byteOffset',0);sz=np.dtype(dt).itemsize*nc;st=b.get('byteStride',sz)
    return np.array([np.frombuffer(d,dt,nc,o+k*st) for k in range(a['count'])])
V=acc(5,3,np.float32).astype(float);N0=acc(4,3,np.int8)/127.;JI=acc(0,4,np.uint8);JW=acc(1,4,np.uint8)/255.
W=np.zeros((len(V),20))
for k in range(4):
    for i in range(len(V)):
        if JI[i,k]<20: W[i,JI[i,k]]+=JW[i,k]
ok=W.sum(1)>0.9; V=V[ok];N0=N0[ok];W=W[ok];W/=W.sum(1,keepdims=True)
ts=open(REPO+'src/fps/handRig.ts').read();g=lambda nm:json.loads(re.search(nm+r'[^=]*=\s*(\[.*?\]);',ts,re.S).group(1));PAR=g('PARENT');J=np.array(g('JOINT'));A=np.array(g('AXES')).reshape(-1,3,3)
CH=[[1,2,3],[5,6,7],[9,10,11],[13,14,15],[17,18,19]]
fs=np.stack([W[:,c].sum(1) for c in CH],1);fi=np.where(fs.max(1)>.5,fs.argmax(1),-1);dom=W.argmax(1)
pal=(N0*A[dom][:,:,1]).sum(1)<-.55
def M4(r,p): m=np.eye(4);m[:3,:3]=r;m[:3,3]=p;return m
RW=[M4(A[i],J[i]) for i in range(20)];RL=[RW[i] if PAR[i]<0 else np.linalg.inv(RW[PAR[i]])@RW[i] for i in range(20)];RI=np.array([np.linalg.inv(m) for m in RW])
rng=np.random.default_rng(1);keep=np.sort(rng.permutation(len(V))[:2200]);V4=np.hstack([V,np.ones((len(V),1))])
def rot(f,s=0,t=0): return M4(R.from_euler('ZYX',[t,s,-f]).as_matrix(),[0,0,0])
def fk(a):
    L=list(RL);L[1]=L[1]@rot(a[0],a[1],a[2]);L[2]=L[2]@rot(a[3]);L[3]=L[3]@rot(a[4])
    for f in range(4):
        k=5+f*4;q=5+f*4;L[q]=L[q]@rot(a[k+1],a[k]);L[q+1]=L[q+1]@rot(a[k+2]);L[q+2]=L[q+2]@rot(a[k+3])
    B=[]
    for i in range(20):B.append(L[i] if PAR[i]<0 else B[PAR[i]]@L[i])
    return np.array(B)
def skin(a,r,p,ix=slice(None)):
    B=fk(a);X=np.einsum('vb,bij,vj->vi',W[ix],B@RI,V4[ix])[:,:3];return X@r.T+p,B[:,:3,3]@r.T+p
# pads: palm side of the last bone, its outer half
def pad(f):
    c=CH[f][-1];ax=-A[c][:,2];t=(V-J[c])@ax;m=(dom==c)&pal;q=np.quantile(t[m],[.35,.85]);return np.nonzero(m&(t>q[0])&(t<q[1]))[0]
PAD=[pad(f) for f in range(3)]
side=np.nonzero((dom==5)&(((V-J[5])@(-A[5][:,2]))<.02)&((N0@A[5][:,0])<-.6))[0] # thumb side of the index finger's base
RAD=.0075; ZF=float(sys.argv[1]) if len(sys.argv)>1 else .088 # where the flights begin, from the pinch
u=lambda v:np.array(v,float)/np.linalg.norm(v)
CON=[(0,u([-.62,-.78,0]),-.004),(1,u([.35,.94,0]),-.006),(2,u([.80,.60,0]),-.020)]
Zh=u([.10,-.97,.05]);X0=u(np.array([.97,.1,.18])-Zh*(np.array([.97,.1,.18])@Zh));r0=np.stack([X0,np.cross(Zh,X0),Zh],1)
a0=np.array([.3,.2,0,.25,.3, 0,1.0,.55,.3, 0,1.0,.6,.35, 0,1.15,.95,.55, 0,1.2,1.05,.6]);wa=np.array([.8,.8,1.2,.8,.8, 3,.5,.5,1, 3,.5,.5,1, 5,2,2,2, 5,2,2,2])
LO=np.array([-.9,-.8,-.9,-.35,-.2]+[-.28,-.35,0,0]*4);HI=np.array([1,.9,.9,1,1.1]+[.28,1.55,1.8,1.1]*4)
def sd(P): # the dart: shaft, and its flights as a thick cone
    q=np.hypot(P[:,0],P[:,1]);s=q-RAD;f=q-.030;return np.where(P[:,2]>ZF,np.minimum(s,f*.5),s)
PEN=[0.]
def res(x,full=True):
    r=R.from_rotvec(x[3:6]).as_matrix()@r0;p=p0+x[:3]*.01;a=x[6:];ix=np.concatenate([keep]+PAD+[side]);P,D=skin(a,r,p,ix);m=len(keep);out=[np.minimum(sd(P[:m])*1000-.3,0)*PEN[0]];o=m
    for (f,dr,z),pd in zip(CON,PAD):
        Q=P[o:o+len(pd)];o+=len(pd);c=Q.mean(0);out.append((c-(dr*(RAD+.0012)+[0,0,z]))*np.array([1,1,.6])*900)
    Q=P[o:];out.append([max(0,np.sort(sd(Q))[:5].mean()*1000-1)*.35]);out.append((a-a0)*wa*1.1);out.append(x[3:6]*2.2)
    out.append((D[5]-[.021,-.010,.060])*np.array([1,.5,.5])*420);out.append((D[6]-[.0195,.012,.022])*np.array([1,.4,.3])*420)
    for f in range(1,4):
        for k in range(3): out.append([max(0,.0172-np.linalg.norm(D[CH[f][k]]-D[CH[f+1][k]]))*700])
    return np.concatenate(out)
p0=np.array([.05,-.10,.045])
x=np.zeros(27);x[6:]=a0;lb=np.concatenate([[-8]*3,[-.9]*3,LO]);ub=np.concatenate([[8]*3,[.9]*3,HI])
for PEN[0] in (0.,.5,1.6): s=least_squares(res,np.clip(x,lb+1e-4,ub-1e-4),bounds=(lb,ub),max_nfev=50,diff_step=1e-3);x=s.x;print(round(s.cost,1))
r=R.from_rotvec(x[3:6]).as_matrix()@r0;p=p0+x[:3]*.01;P,D=skin(x[6:],r,p);e=sd(P)*1000
print('cost',s.cost,'deepest',e.min(),'pads',[sd(P[q]).min()*1000 for q in PAD],[P[q].mean(0).round(3) for q in PAD],'side',sd(P[side]).min()*1000)
w=np.argsort(e)[:8];print('worst',[(int(dom[i]),P[i].round(3).tolist(),round(e[i],1)) for i in w]);print('joints idx',D[5:8].round(3).tolist(),'wrist Z',r[:,2].round(2),'X',r[:,0].round(2))
C=HERE+'/poses.json';res=json.load(open(C));pinch={'p':p.round(4).tolist(),'q':R.from_matrix(r).as_quat().round(4).tolist(),'a':x[6:].round(3).tolist(),'e':[.13,-.42,.16]}
res['dart.pinch']=pinch;res['dart.open']={**pinch,'a':[.05,.55,.1,.05,.05, -.12,.25,.25,.15, 0,.22,.28,.18, .08,.35,.4,.25, .16,.45,.45,.3]}
b=res['bow.grip'];ax=u([.15,.75,-.6]);v=np.cross([0,1,0],ax);t=R.from_rotvec(u(v)*np.arccos(ax[1]));le=np.array([-.27,-.14,.32])
def bent(h):
    q=R.from_rotvec(ax*h)*t;return np.degrees(np.arccos(u(le-q.apply(b['p']))@(q*R.from_quat(b['q'])).as_matrix()[:,2]))
h=min(np.linspace(-.9,.9,61),key=lambda h:bent(h)+abs(h)*8);print('spares',bent(0),h,bent(h));t=R.from_rotvec(ax*h)*t;sp=list(b['a']);sp[0]+=.2
for f,k in enumerate((.62,.78,.72,.66)): sp[6+4*f]=k
res['dart.spares']={'p':t.apply(b['p']).round(4).tolist(),'q':(t*R.from_quat(b['q'])).as_quat().round(4).tolist(),'a':sp,'e':le.tolist()}
json.dump(res,open(C,'w'),indent=0);q=lambda v:json.dumps(v).replace(' ','');T=REPO+'src/fps/handPoses.ts';head=open(T).read().split("  '")[0]
open(T,'w').write(head+''.join(f"  '{k}': {{ p: {q(v['p'])}, q: {q(v['q'])}, a: {q(v['a'])}, e: {q(v['e'])} }},\n" for k,v in sorted(res.items()))+'};\n')
