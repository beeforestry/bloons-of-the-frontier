# Soldier / beekeeper bake -> game GLB (raw): one skinned-in-shader mesh in metres, feet on y=0, skeleton in the node extras.
import sys,json,struct; sys.path.insert(0,sys.argv[1]+'/rig'); from lib import *
S=sys.argv[1]; GEO=dict(marine_0='spB',marine_1='spB',marine_2='spC',odst_0='spB',odst_1='spB',odst_2='spC',spartan_0='sp',spartan_1='sp',spartan_2='spD',bug_apiarist='ap'); H=dict(marine=1.8,odst=1.82,spartan=1.94,bug_apiarist=2.03)
def rig(d,k,off,arms,PF,WF):
    f=lambda p:[round(float(v),4) for v in (np.asarray(p)-off)*k]; r={}
    for n in 'HKA': r[n]=[f(d['R'+n]),f(d['L'+n])]
    fd,fu,ha,ball,heel=[],[],[],[],[]
    for s in 'RL':
        u=d[s+'up'] if s+'up' in d.files else np.array([0,1.,0]); q=d[s+'toe']-d[s+'heel']; q=q-u*(q@u); q/=np.linalg.norm(q); fd.append(q); fu.append(u)
        m=(np.sign(WF[:,3])==(1 if s=='R' else -1))&(WF[:,2]>.6); ha.append(((d[s+'A']-PF[m])@u).max()); l=(PF[m]-d[s+'A'])@q; ball.append(l.max()*.62); heel.append(-l.min()*.8)
    r['fd']=[[round(float(v),4) for v in q] for q in fd]; r['fu']=[[round(float(v),4) for v in q] for q in fu]
    r['ha'],r['ball'],r['heel']=[round(float(np.mean(v)*k),4) for v in (ha,ball,heel)]
    if arms:
        P,W2=d['P'],d['W2']; A=dict(S=[],E=[],a=[])
        for g in (1,-1):
            m=(W2[:,0]>.9)&(W2[:,2]==g); q=P[m]; h=q[q[:,1]<np.quantile(q[:,1],.15)].mean(0); sh=np.array([-.02,.755,.225*g]); e=q[np.abs(q[:,1]-.5)<.03].mean(0); A['S'].append(f(sh)); A['E'].append(f(e)); A['a'].append(round(float(np.arctan2(h[0]-sh[0],sh[1]-h[1])),4))
        r['arm']=A
    return r
for n in sys.argv[2:]:
    g=GEO[n]; d=np.load(f'{S}/rig/{g}3.npz'); j=np.load(f'{S}/rig/{g}2.npz'); P,N,U,F,W=d['P'],d['N'],d['UV'],d['F'],d['W']; ap=g=='ap'
    top=P[:,1].max() if not ap else 1.0; y0=P[:,1].min(); k=H[n if ap else n[:-2]]/(top-y0); off=np.array([0,y0,0.]); r=rig(j,k,off,ap,P,W); r.update(drop=0,twist=.16 if ap else .05,lean=.05 if ap else .07)
    hip=r['H'][0][1]; leg=min(np.linalg.norm(np.subtract(r['K'][i],r['H'][i]))+np.linalg.norm(np.subtract(r['A'][i],r['K'][i])) for i in (0,1)); reach=.4; r['drop']=round(float(np.clip(hip-(np.sqrt(leg**2-reach**2)+r['ha']+.03+.026),-.04,.06)),4)
    sk=np.zeros((len(P),4),'f4'); sk[:,:3]=W[:,:3]; sk[:,3]=np.where(W[:,:3].sum(1)>.02,np.sign(W[:,3]),0)
    if ap: a=W[:,4]>.02; sk[a,0],sk[a,1],sk[a,2],sk[a,3]=W[a,4],W[a,5],0,2*np.sign(W[a,6])
    hd=(P[:,1]>(.80 if ap else .965))&(P[:,1]<(.87 if ap else 1.0))&(np.abs(P[:,2]+(0 if ap else .01))<.045)&(P[:,0]<.24); e=P[hd]; ex=e[:,0].max(); r['eye']=[round(float(v),4) for v in (np.array([.2,.84,0.])-off)*k] if ap else [round(float(v),4) for v in (np.array([ex-.004,e[e[:,0]>ex-.02][:,1].mean(),0 if ap else -.01])-off)*k]
    sk[:,3]/=2; q=((P-off)*k).astype('f4'); idx=F.astype('u4'); img=open(f'{S}/rig/o_{n}.png','rb').read(); uv=U.astype('f4')
    bufs=[(q,'VEC3',5126,34962),(N.astype('f4'),'VEC3',5126,34962),(uv,'VEC2',5126,34962),(sk,'VEC4',5126,34962),(idx.reshape(-1),'SCALAR',5125,34963)]; b=b''; V=[]; A=[]
    for a,t,c,tg in bufs:
        V.append(dict(buffer=0,byteOffset=len(b),byteLength=a.nbytes,target=tg)); A.append(dict(bufferView=len(V)-1,componentType=c,count=len(a),type=t,**(dict(min=a.min(0).tolist(),max=a.max(0).tolist()) if t=='VEC3' else {}))); b+=a.tobytes()
    V.append(dict(buffer=0,byteOffset=len(b),byteLength=len(img))); b+=img; b+=b'\0'*(-len(b)%4)
    js=dict(asset=dict(version='2.0',generator='art_src/glb_t207/scripts/export.py'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0,name='near',extras=dict(rig=r))],meshes=[dict(name='near',primitives=[dict(attributes=dict(POSITION=0,NORMAL=1,TEXCOORD_0=2,_ASK=3),indices=4,material=0)])],materials=[dict(name='skin',pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=0,roughnessFactor=.75))],textures=[dict(source=0)],images=[dict(bufferView=5,mimeType='image/png')],accessors=A,bufferViews=V,buffers=[dict(byteLength=len(b))])
    s=json.dumps(js).encode(); s+=b' '*(-len(s)%4); open(f'{S}/rig/raw_{n}.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(s)+len(b))+struct.pack('<I4s',len(s),b'JSON')+s+struct.pack('<I4s',len(b),b'BIN\0')+b); print(n,len(P),len(F),json.dumps(r))
