# paint.py S : paint a sprite onto the baked soldier (projection + mirrored projection + recoloured TRELLIS detail + AO)
import sys; sys.path.insert(0,sys.argv[1]+'/rig'); from lib import *; from s3 import proj
from scipy.interpolate import RBFInterpolator; from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt, minimum_filter, gaussian_filter
S=sys.argv[1]; ART=S+'/v3/'
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); nz=lambda v:v/np.linalg.norm(v,axis=-1,keepdims=True); lum=lambda c:c@np.array([.3,.59,.11])
LM=np.array([57,1,55,1, 78,16,74,17, 41,15,40,12, 55,20,53,19, 75,20,70,21, 65,28,62,28, 68,29,65,34, 25,16,30,17, 22,38,17,38, 34,22,29,26, 46,33,37,33, 27,50,22,56, 33,55,30,64, 50,38,45,48, 63,36,58,47, 62,50,60,58, 72,51,66,53,
 88,34,83,35, 106,35,105,43, 127,53,120,54, 84,72,78,67, 92,58,83,56, 79,71,74,66, 104,53,96,56, 109,53,107,53, 25,60,22,62, 60,66,63,69, 20,62,18,64, 20,93,14,97, 46,89,46,90, 31,109,24,111, 19,105,17,104, 39,112,33,108, 8,130,6,127, 28,130,22,127,
 6,142,4,140, 22,142,18,140, 8,158,3,157, 24,157,18,157, 68,83,71,83, 82,98,82,98, 62,108,62,106, 84,110,82,113, 67,125,62,125, 88,125,78,126, 72,147,59,142, 99,149,87,144, 70,133,61,134, 92,133,82,133],float).reshape(-1,4)
CFG={'sp':dict(LM=LM,YAW=36,PIT=14,SC=139.68473349637736,LO=np.array([-0.36350196,-0.0412102]),size=(150,162),b=(5,159))}
LMD=np.array([57,1,53,1, 75,17,66,16, 41,15,39,13, 55,20,51,17, 75,20,65,20, 65,28,60,26, 68,29,62,29, 25,16,27,14, 22,38,13,38, 34,22,26,21, 46,33,34,30, 27,50,18,52, 33,55,22,61, 50,38,42,46, 63,36,56,46, 62,50,58,57, 72,51,64,53,
 57,31,40,31, 80,30,85,31, 96,38,92,35, 110,41,110,42, 123,47,119,48, 123,55,119,55, 120,66,116,62, 96,60,98,60, 80,55,72,58, 87,62,86,65, 25,60,24,64, 60,66,64,65, 20,93,20,93, 46,89,48,86, 31,109,25,108, 19,105,15,107, 39,112,32,108, 8,130,7,127, 28,130,23,127, 6,142,3,139, 22,142,18,139, 8,158,2,156, 24,157,18,157,
 68,83,72,80, 82,98,85,98, 62,108,62,107, 84,110,83,112, 67,125,64,124, 88,125,80,124, 72,147,61,142, 99,149,93,146, 70,133,63,133, 92,133,83,130],float).reshape(-1,4)
def art(n,K=6,fit=(1,0,0)):
    a=np.array(Image.open(ART+n+'.webp').convert('RGBA')).astype(float)/255; op=a[...,3]>.8; i=distance_transform_edt(~op,return_distances=False,return_indices=True); c=a[...,:3][tuple(i)]; im=Image.fromarray((c*255).astype('uint8')).resize((a.shape[1]*K,a.shape[0]*K),3); b=np.array(im).astype(float)/255; b=np.clip(b+.55*(b-gaussian_filter(b,(K*.55,K*.55,0))),0,1); return b,a
def sample(b,p,K=6):
    x=np.clip(p[:,0]*K-.5,0,b.shape[1]-1.01); y=np.clip(p[:,1]*K-.5,0,b.shape[0]-1.01); x0,y0=x.astype(int),y.astype(int); u,v=(x-x0)[:,None],(y-y0)[:,None]; return b[y0,x0]*(1-u)*(1-v)+b[y0,x0+1]*u*(1-v)+b[y0+1,x0]*(1-u)*v+b[y0+1,x0+1]*u*v
def write_glb(f,P,N,UV,F,png,extra={},rough=.82,metal=0.0):
    bs=[]; views=[]; accs=[]
    def add(x,t,ct,tgt=None,mm=False):
        b=x.tobytes(); o=sum(len(q) for q in bs); bs.append(b+b'\0'*(-len(b)%4)); views.append(dict(buffer=0,byteOffset=o,byteLength=len(b),**({'target':tgt} if tgt else {}))); a=dict(bufferView=len(views)-1,componentType=ct,count=len(x),type=t)
        if mm: a.update(min=x.min(0).tolist(),max=x.max(0).tolist())
        accs.append(a); return len(accs)-1
    at=dict(POSITION=add(P.astype('<f4'),'VEC3',5126,34962,True),NORMAL=add(N.astype('<f4'),'VEC3',5126,34962),TEXCOORD_0=add(UV.astype('<f4'),'VEC2',5126,34962)); [at.__setitem__(k,add(v.astype('<f4'),'VEC4',5126,34962)) for k,v in extra.items()]; ix=add(F.reshape(-1).astype('<u4'),'SCALAR',5125,34963)
    o=sum(len(q) for q in bs); bs.append(png+b'\0'*(-len(png)%4)); views.append(dict(buffer=0,byteOffset=o,byteLength=len(png))); B=b''.join(bs)
    j=json.dumps(dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0)],meshes=[dict(primitives=[dict(attributes=at,indices=ix,material=0)])],materials=[dict(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=metal,roughnessFactor=rough))],textures=[dict(source=0)],images=[dict(bufferView=len(views)-1,mimeType='image/png')],bufferViews=views,accessors=accs,buffers=[dict(byteLength=len(B))])).encode(); j+=b' '*(-len(j)%4)
    open(f,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(j)+len(B))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(B),b'BIN\0')+B)
def frame(u,p): u=nz(u); y=nz(p-u*(u@p)); return np.stack([u,y,np.cross(u,y)],1)
def dilate(img,m):
    i=distance_transform_edt(~m,return_distances=False,return_indices=True); return img[tuple(i)]
class Body:
    def __init__(s,name='sp'):
        d=np.load(f'{S}/rig/{name}3.npz'); s.__dict__.update({k:d[k] for k in d.files}); j=np.load(f'{S}/rig/{name}2.npz'); s.J={k:j[k] for k in j.files if len(k)>1}; s.R=int(s.R); s.name=name; s.c=CFG[name[:2]]; LM,YAW,PIT=s.c['LM'],s.c['YAW'],s.c['PIT']; LM=s.lm(LM); topx=s.topx; SW,SH=s.c['size']
        s.wp=RBFInterpolator(LM[:,:2],LM[:,2:],kernel='thin_plate_spline',smoothing=3.0); a,b=np.radians(YAW),np.radians(PIT); s.v=np.array([np.sin(a)*np.cos(b),np.sin(b),np.cos(a)*np.cos(b)])
        q,z=topx(s.P2); s.K=6; s.zb=raster(q*s.K,z,s.F2,SW*s.K,SH*s.K)[2]; s.zn=minimum_filter(s.zb,int(1.6*s.K)); s.mir()
        s.p1,s.w1=s.see(s.tp,s.tn); s.p2,s.w2=s.see(s.mp,s.mn,np.where((s.tp[:,1]>.79)&(s.tp[:,0]>-.13),.07,.03) if s.name=='ap' else .012)
    def lm(s,L): return LMD if s.name=='spD' else L
    def topx(s,p): c=s.c; q,z=proj(p,c['YAW'],c['PIT']); return np.stack([c['b'][0]+(q[:,0]-c['LO'][0])*c['SC'],c['b'][1]-(q[:,1]-c['LO'][1])*c['SC']],1),z
    def see(s,p,n,tol=.012):
        q,z=s.topx(p); i=np.clip((q*s.K).astype(int),0,[s.c['size'][0]*s.K-1,s.c['size'][1]*s.K-1]); vis=z<s.zb[i[:,1],i[:,0]]+tol; near=z>s.zn[i[:,1],i[:,0]]+.05; return s.wp(q),vis*(ss(.12,.42,n@s.v) if s.name[:2]=='sp' else ss(.36,.62,n@s.v))*np.where(near,.25,1)
    def limb(s,sel,a0,a1,b0,b1,pa,pb):
        A,B=frame(a1-a0,pa),frame(b1-b0,pb); k=np.linalg.norm(b1-b0)/np.linalg.norm(a1-a0); l=(s.tp[sel]-a0)@A; l[:,0]*=k; l[:,2]*=-1; s.mp[sel]=b0+l@B.T; ln=s.tn[sel]@A; ln[:,2]*=-1; s.mn[sel]=ln@B.T
    def mir(s):
        p,n=s.tp,s.tn; y=p[:,1]; J=s.J; o=.115; sp=s.name[:2]=='sp'; up=np.abs(s.tw[:,:3]).sum(1)<.05; dist=lambda a,b:np.linalg.norm(p-(a+np.clip((p-a)@(b-a)/((b-a)@(b-a)),0,1)[:,None]*(b-a)),axis=1)
        hd=up&(y>.955)&(p[:,0]>-.2)&(np.abs(p[:,2]+.01)<.13) if sp else y>.8; s.gun=up&(p[:,0]>.13)&~hd if sp else y>9; zc=np.where(hd,-.01,np.where(s.gun,.022,.015)) if sp else 0*y; s.mp=p.copy(); s.mp[:,2]=2*zc-p[:,2]; s.mn=n*[1,1,-1]
        for A,B in (('L','R'),('R','L')):
            sel=(s.tw[:,3]==(1 if A=='R' else -1))&(s.tw[:,:3].sum(1)>.3); seg=np.argmax(s.tw[:,:3],1); pl={k:nz((J[k+'toe']-J[k+'heel'])*[1,0,1]) for k in 'LR'}
            for i,(a,b) in enumerate((('H','K'),('K','A'))): s.limb(sel&(seg==i),J[A+a],J[A+b],J[B+a],J[B+b],pl[A],pl[B])
            up_={k:J.get(k+'up',np.array([0,1.,0])) for k in 'LR'}; ft={k:J[k+'A']-.1*up_[k] for k in 'LR'}; s.limb(sel&(seg==2),J[A+'A'],ft[A],J[B+'A'],ft[B],J[A+'toe']-J[A+'heel'],J[B+'toe']-J[B+'heel'])
        if sp:
            arm={'R':[np.array(v) for v in ((-.1,.83+o,.17),(-.10,.71+o,.27),(.17,.74+o,.08))],'L':[np.array(v) for v in ((-.13,.83+o,-.17),(.08,.60+o,-.27),(.38,.74+o,-.04))]}
            for i,r in ((0,.115),(1,.075)):
                sel=up&~hd&(p[:,2]<-.045)&(dist(arm['L'][i],arm['L'][i+1])<r)
                if i==1: sel&=~(up&~hd&(dist(arm['L'][0],arm['L'][1])<.085))
                q=np.array([1.,0,0]) if i==0 else np.array([0,1.,0]); s.gun&=~sel; s.limb(sel,arm['L'][i],arm['L'][i+1],arm['R'][i],arm['R'][i+1],q,q)
        else:
            sh={k:np.array([-.02,.755,.225*g]) for k,g in (('R',1),('L',-1))}; hn={}
            for k,g in (('R',1),('L',-1)): m=(s.tw[:,4]>.9)&(s.tw[:,6]==g); q=p[m]; hn[k]=q[q[:,1]<np.quantile(q[:,1],.15)].mean(0); print('hand',k,hn[k].round(3).tolist())
            for A,B,g in (('L','R',-1),('R','L',1)): s.limb((s.tw[:,4]>.4)&(s.tw[:,6]==g),sh[A],hn[A],sh[B],hn[B],np.array([1.,0,0]),np.array([1.,0,0]))
        s.mn=nz(s.mn)
    def paint(s,n,out,size=1024,gain=.95,fit=(1,1,0,0),gunfrom=None):
        b,a=art(n); f=lambda p:p*np.array(fit[:2])+np.array(fit[2:]); c1,c2=sample(b,f(s.p1)),sample(b,f(s.p2)); w1,w2=s.w1,s.w2*.92
        if gunfrom: b0,_=art(gunfrom[0]); G=s.gun; c1[G]=sample(b0,s.p1[G]); c2[G]=sample(b0,s.p2[G])
        base=np.zeros_like(s.tc); L=lum(s.tc)+.02; cov=np.maximum(w1,w2)>.55; cc=np.where((w1>=w2)[:,None],c1,c2)
        for g in (s.gun,~s.gun):
            if not g.any(): continue
            idx=np.where(g&cov)[0][::5]; t=cKDTree(s.tp[idx]); q=t.query(s.tp[g],k=60)[1]; C=cc[idx][q].mean(1); Ln=np.median(L[idx][q],1); base[g]=C*np.clip((L[g]/Ln)**.8,.4,1.7)[:,None]*(.5+.6*s.ao[g])[:,None]
            bee=n=='bug_apiarist'
            if bee: # the sprite only shows its right side: the rest is the clean suit cloth next to it, with the harness painted on
                lq=lum(cc[idx][q].reshape(-1,3)).reshape(q.shape); o=np.argsort(-lq,axis=1)[:,6:28]; C=np.take_along_axis(cc[idx][q],o[:,:,None],1).mean(1); p=s.tp[g]; suit=(np.abs(s.tw[g][:,:3]).sum(1)<.95)&(s.tw[g][:,4]<.6)&(p[:,0]>-.2)&(p[:,1]>.12)&(p[:,1]<.8); far=t.query(p[suit],k=900)[1][:,::3]; ql=lum(cc[idx][far].reshape(-1,3)).reshape(far.shape); oo=np.argsort(-ql,axis=1)[:,15:75]; C[suit]=np.take_along_axis(cc[idx][far],oo[:,:,None],1).mean(1)*.9; body=(np.abs(s.tw[g][:,:3]).sum(1)<.3)&(s.tw[g][:,4]<.3); head=body&(p[:,1]>.8)&(p[:,0]>-.12); r=L[g]/Ln
                k=np.where(head,np.clip(r**.9,.12,1.25),np.clip(r**.45,.7,1.2)); base[g]=C*k[:,None]*(.62+.45*s.ao[g])[:,None]
                st=body&(p[:,0]>-.02)&(p[:,1]>.41)&(p[:,1]<.8); sx=np.abs(np.abs(p[:,2])-.095); belt=body&(np.abs(p[:,1]-.4)<.034); m=np.maximum((1-ss(.018,.024,sx))*st,belt*(1-ss(.028,.034,np.abs(p[:,1]-.4)))); e=np.maximum((np.abs(sx-.02)<.004)*st,(np.abs(np.abs(p[:,1]-.4)-.03)<.004)*belt)
                base[g]=base[g]*(1-m)[:,None]+np.array([.30,.262,.19])*(k*m)[:,None]; base[g]*=(1-.55*e)[:,None]
        c=base*((1-w1)*(1-w2))[:,None]+(c1*w1[:,None]+c2*((1-w1)*w2)[:,None]); c*=(.72+.3*s.ao)[:,None]; c=np.clip(c*gain,0,1)
        if n=='bug_apiarist': # visor glass: dark, with the art's grey reflection low down
            p=s.tp; gl=(p[:,0]>.13)*(1-ss(.8,1.0,np.hypot((p[:,1]-.838)/.082,p[:,2]/.098))); t=ss(.85,.76,p[:,1])*ss(-.09,.05,p[:,2]); c=c*(1-gl)[:,None]+(np.array([.085,.075,.06])*(1-t)[:,None]+np.array([.36,.36,.34])*t[:,None])*gl[:,None]
        T=np.zeros((s.R,s.R,3)); T[s.m]=c; T=dilate(T,s.m); im=Image.fromarray((np.clip(T,0,1)*255).astype('uint8')); im=im.resize((size,size),3) if size!=s.R else im; f=io.BytesIO(); im.save(f,'PNG'); im.save(out.replace('.glb','.png')); write_glb(out,s.P,s.N,s.UV,s.F,f.getvalue()); return c
GEO=dict(marine_0='spB',marine_1='spB',marine_2='spC',odst_0='spB',odst_1='spB',odst_2='spC',spartan_0='sp',spartan_1='sp',spartan_2='spD')
if __name__=='__main__':
    FIT=json.load(open(S+'/rig/fit.json')); Bs={}
    for n in sys.argv[2:]:
        g=GEO[n]; B=Bs.get(g) or Bs.setdefault(g,Body(g)); B.paint(n,f'{S}/rig/o_{n}.glb',fit=(1,1,0,0) if g=='spD' else FIT[n],gunfrom=('spartan_0',FIT['spartan_0']) if n=='spartan_1' else None)
