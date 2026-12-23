import json, struct, io, numpy as np
from PIL import Image
CT={5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def load(f):
    d=open(f,'rb').read(); n=struct.unpack('<I',d[12:16])[0]; j=json.loads(d[20:20+n]); b=d[28+n:]
    def acc(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); c=NC[a['type']]; t=CT[a['componentType']]
        assert not v.get('byteStride') or v['byteStride']==c*np.dtype(t).itemsize
        return np.frombuffer(b,t,a['count']*c,o).reshape(-1,c).copy()
    p=j['meshes'][0]['primitives'][0]; im=j['images'][0]; v=j['bufferViews'][im['bufferView']]
    return acc(p['attributes']['POSITION']).astype(float),acc(p['attributes']['TEXCOORD_0']).astype(float),acc(p['indices']).reshape(-1,3).astype(int),Image.open(io.BytesIO(b[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']])).convert('RGB')
def raster(P2,Z,F,W,H):
    """z-buffer: P2 (n,2) pixels, Z depth (smaller = nearer). returns tri id, bary"""
    zb=np.full((H,W),1e9); ti=np.full((H,W),-1); ba=np.zeros((H,W,3))
    A=P2[F]; mn=np.floor(A.min(1)).astype(int); mx=np.ceil(A.max(1)).astype(int)
    for t in range(len(F)):
        x0,y0=max(mn[t,0],0),max(mn[t,1],0); x1,y1=min(mx[t,0],W-1),min(mx[t,1],H-1)
        if x1<x0 or y1<y0: continue
        a,b,c=A[t]; den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
        if abs(den)<1e-12: continue
        xs=np.arange(x0,x1+1)+.5; ys=(np.arange(y0,y1+1)+.5)[:,None]
        u=((b[1]-c[1])*(xs-c[0])+(c[0]-b[0])*(ys-c[1]))/den; v=((c[1]-a[1])*(xs-c[0])+(a[0]-c[0])*(ys-c[1]))/den; w=1-u-v
        m=(u>=-1e-6)&(v>=-1e-6)&(w>=-1e-6)
        if not m.any(): continue
        z=u*Z[F[t,0]]+v*Z[F[t,1]]+w*Z[F[t,2]]; s=np.s_[y0:y1+1,x0:x1+1]; m&=z<zb[s]
        zb[s][m]=z[m]; ti[s][m]=t; q=ba[s]; q[m]=np.stack([u,v,w],-1)[m]
    return ti,ba,zb
def components(F,n):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]]]); return connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n)),False)[1]
def weld(P,eps=1e-5):
    _,i,inv=np.unique(np.round(P/eps).astype(int),axis=0,return_index=True,return_inverse=True); return i,inv.reshape(-1)
