# export.py WORK name=unit… : baked body + painted texture -> raw game GLB in metres, feet on y=0, leg skeleton in the node extras (the format of art_src/glb_t207/scripts/export.py)
import sys; S=sys.argv[1]; sys.path.insert(0,S+'/rig'); from lib import *; from units import UNITS
for a in sys.argv[2:]:
    n,u=a.split('='); C=UNITS[u]; d=np.load(f'{S}/rig/{u}3.npz'); j=np.load(f'{S}/rig/{u}2.npz'); P,N,U,F,W=d['P'],d['N'],d['UV'],d['F'],d['W']; y0=P[:,1].min(); k=C['h']/(P[:,1].max()-y0); off=np.array([0,y0,0]); f=lambda p:[round(float(v),4) for v in (np.asarray(p)-off)*k]
    r={q:[f(j['R'+q]),f(j['L'+q])] for q in 'HKA'}; fd,ha,ball,heel=[],[],[],[]
    for s in 'RL':
        q=(j[s+'toe']-j[s+'heel'])*[1,0,1]; q/=np.linalg.norm(q); fd.append([round(float(v),4) for v in q]); m=(np.sign(W[:,3])==(1 if s=='R' else -1))&(W[:,2]>.6); ha.append((j[s+'A'][1]-P[m][:,1].min())); l=(P[m]-j[s+'A'])@q; ball.append(l.max()*.62); heel.append(-l.min()*.8)
    r['fd']=fd; r['fu']=[[0,1,0]]*2; r['ha'],r['ball'],r['heel']=[round(float(np.mean(v)*k),4) for v in (ha,ball,heel)]; r.update(twist=.05,lean=.05)
    leg=min(np.linalg.norm(np.subtract(r['K'][i],r['H'][i]))+np.linalg.norm(np.subtract(r['A'][i],r['K'][i])) for i in (0,1)); r['drop']=round(float(np.clip(r['H'][0][1]-(np.sqrt(leg**2-.4**2)+r['ha']+.056),-.04,.12)),4); r['eye']=f(C['eye'])
    sk=np.zeros((len(P),4),'f4'); sk[:,:3]=W[:,:3]; sk[:,3]=np.where(W[:,:3].sum(1)>.02,np.sign(W[:,3]),0)/2; q=((P-off)*k).astype('f4'); img=open(f'{S}/rig/o_{n}.png','rb').read()
    b=b''; V=[]; A=[]
    for a,t,c,tg in ((q,'VEC3',5126,34962),(N.astype('f4'),'VEC3',5126,34962),(U.astype('f4'),'VEC2',5126,34962),(sk,'VEC4',5126,34962),(F.astype('u4').reshape(-1),'SCALAR',5125,34963)):
        V.append(dict(buffer=0,byteOffset=len(b),byteLength=a.nbytes,target=tg)); A.append(dict(bufferView=len(V)-1,componentType=c,count=len(a),type=t,**(dict(min=a.min(0).tolist(),max=a.max(0).tolist()) if t=='VEC3' else {}))); b+=a.tobytes()
    V.append(dict(buffer=0,byteOffset=len(b),byteLength=len(img))); b+=img; b+=b'\0'*(-len(b)%4)
    js=dict(asset=dict(version='2.0',generator='art_src/glb_t219/scripts/export.py'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0,name='near',extras=dict(rig=r))],meshes=[dict(name='near',primitives=[dict(attributes=dict(POSITION=0,NORMAL=1,TEXCOORD_0=2,_ASK=3),indices=4,material=0)])],materials=[dict(name='skin',pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=0,roughnessFactor=.75))],textures=[dict(source=0)],images=[dict(bufferView=5,mimeType='image/png')],accessors=A,bufferViews=V,buffers=[dict(byteLength=len(b))])
    s=json.dumps(js).encode(); s+=b' '*(-len(s)%4); open(f'{S}/rig/raw_{n}.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(s)+len(b))+struct.pack('<I4s',len(s),b'JSON')+s+struct.pack('<I4s',len(b),b'BIN\0')+b); print(n,len(P),len(F),'leg',round(float(leg),2),json.dumps(r))
