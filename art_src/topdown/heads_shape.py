"""python heads_shape.py base.obj targets.npz : shapes the two men's heads of faces.py out of the MakeHuman base body and its targets into heads.npz.
Both inputs are CC0 1.0: base.obj is in github.com/makehumancommunity/makehuman (makehuman/data/3dobjs), targets.npz in the makehuman wheel on PyPI."""
import numpy as np, sys, os, io
T=np.load(sys.argv[2]); V=[];F=[];g=None
UV=[];FT=[]
for l in open(sys.argv[1]):
    p=l.split()
    if not p: continue
    if p[0]=='v': V.append([float(c) for c in p[1:4]])
    elif p[0]=='vt': UV.append([float(c) for c in p[1:3]])
    elif p[0]=='g': g=p[1]
    elif p[0]=='f': F.append((g,[int(c.split('/')[0])-1 for c in p[1:]])); FT.append([int(c.split('/')[1])-1 for c in p[1:]])
V=np.array(V,float); G=np.array([f[0] for f in F])
def tg(n,w,out):
    n='targets/'+n; out[T[n+'.index']]+=w*1e-3*T[n+'.vector']
def man(W,old=0.0,muscle=0.5,race=None):
    o=V.copy(); race=race or {'caucasian':1.0}
    for r,w in race.items():
        for a,k in (('young',1-old),('old',old)):
            if k: tg(f'macrodetails/{r}-male-{a}',w*k,o)
    for a,k in (('young',1-old),('old',old)):
        if k: tg(f'macrodetails/universal-male-{a}-averagemuscle-averageweight',k*(1-muscle),o); tg(f'macrodetails/universal-male-{a}-maxmuscle-averageweight',k*muscle,o)
    for n,w in W.items():
        if '/l-' in n: tg(n,w,o); tg(n.replace('/l-','/r-'),w,o)
        else: tg(n,w,o)
    return o
MEN={
 'ranger':dict(old=0.22,muscle=0.6,W={'head/head-rectangular':0.45,'head/head-fat-decr':0.55,'nose/nose-hump-incr':0.5,'nose/nose-scale-vert-incr':0.25,'nose/nose-width1-decr':0.2,'chin/chin-prominent-incr':0.3,'chin/chin-width-incr':0.35,'cheek/l-cheek-bones-incr':0.5,'cheek/l-cheek-volume-decr':0.4,'eyebrows/eyebrows-trans-down':0.55,'eyes/l-eye-height2-decr':0.1,'eyes/l-eye-bag-incr':0.3,'mouth/mouth-scale-horiz-incr':0.3,'mouth/mouth-upperlip-volume-decr':0.4,'mouth/mouth-lowerlip-volume-decr':0.25,'forehead/forehead-trans-backward':0.3}),
 'musketeer':dict(old=0.42,muscle=0.45,race={'caucasian':1.0},W={'head/head-oval':0.5,'head/head-fat-decr':0.2,'nose/nose-scale-depth-incr':0.35,'nose/nose-curve-convex':0.5,'nose/nose-point-width-incr':0.3,'nose/nose-width2-incr':0.35,'chin/chin-height-incr':0.25,'cheek/l-cheek-bones-incr':0.3,'eyebrows/eyebrows-angle-up':0.4,'eyebrows/eyebrows-trans-down':0.3,'eyes/l-eye-bag-incr':0.6,'eyes/l-eye-height2-decr':0.0,'mouth/mouth-laugh-lines-in':0.5,'ears/l-ear-scale-incr':0.25,'forehead/forehead-temple-decr':0.3}),
}
if __name__=='__main__':
    out={}
    ref=man({},0.3,0.5); body=[i for i,(gg,f) in enumerate(F) if gg=='body']; keep=[b for b in body if min(ref[i][1] for i in F[b][1])>6.45 and max(abs(ref[i][0]) for i in F[b][1])<1.35]; idx=np.unique([i for b in keep for i in F[b][1]]); mp={a:k for k,a in enumerate(idx)}
    def mag(*ns):
        m=np.zeros(len(V)); 
        for n in ns:
            for q in ({n,n.replace('/l-','/r-')}): d=np.zeros_like(V); tg(q,1.0,d); m=np.maximum(m,np.linalg.norm(d,axis=1))
        return (m/m.max())[idx].astype(np.float32)
    out['lipu']=mag('mouth/mouth-upperlip-volume-incr'); out['lipl']=mag('mouth/mouth-lowerlip-volume-incr'); out['brow']=mag('eyebrows/eyebrows-trans-up'); out['nose']=mag('nose/nose-volume-incr'); out['cheek']=mag('cheek/l-cheek-bones-incr'); out['bag']=mag('eyes/l-eye-bag-incr'); out['ear']=mag('ears/l-ear-scale-incr'); out['ref']=ref[idx].astype(np.float32)
    for n,m in MEN.items():
        o=man(m['W'],m['old'],m['muscle'],m.get('race'))
        jt=lambda k:o[np.unique([i for (gg,f) in F if gg==k for i in f])].mean(0)
        body=[i for i,(gg,f) in enumerate(F) if gg=='body']; eyeL,eyeR=[ [i for i,(gg,f) in enumerate(F) if gg==k] for k in ('helper-l-eye','helper-r-eye')]
        el,er=jt('helper-l-eye'),jt('helper-r-eye'); rad=max(np.linalg.norm(o[i]-el) for f in eyeL for i in F[f][1])
        head=jt('joint-head'); neck=jt('joint-neck'); print(n,'eyes',el.round(3),er.round(3),'r',rad.round(3),'head',head.round(2),'neck',neck.round(2),'top',o[np.unique([i for b in body for i in F[b][1]])][:,1].max().round(2))
        q=[[mp[i] for i in F[b][1]] for b in keep]; q=np.array([(f+f[-1:])[:4] for f in q],np.int32); uv=np.array([[UV[j] for j in (FT[b]+FT[b][-1:])[:4]] for b in keep],np.float32)
        out[n+'_v']=(o[idx]).astype(np.float32); out['f']=q; out['uv']=uv; out[n+'_eye']=np.array([[*el,rad],[*er,rad]],np.float32); out['idx']=idx
    d=out
    import bpy, math
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector as V
    f=d['f']; o={} # what nobody sees (inside of the mouth) is left out
    v=d['musketeer_v']; T=BVHTree.FromPolygons(v.tolist(),[list(dict.fromkeys(q)) for q in f.tolist()])
    D=[]
    for i in range(200): z=1-2*(i+.5)/200; a=i*2.39996; r=math.sqrt(1-z*z); D.append(V((r*math.cos(a),z,r*math.sin(a))))
    eye=d['musketeer_eye']
    keep=[]
    for q in f:
        P=[V(v[i]) for i in q]; c=sum(P,V())/4; n=(P[2]-P[0]).cross(P[3]-P[1]).normalized(); 
        near=min(np.linalg.norm(np.array(c)-e[:3]) for e in eye)<0.3
        inner=abs(c[0])<0.45 and 6.95<c[1]<8.0 and c[2]>0.5 and c[2]<1.05
        keep.append(not inner or near or sum(T.ray_cast(c+n*0.004,s)[0] is None for s in D if s.dot(n)>0.1)>=2)
    keep=np.array(keep); f2=f[keep]; idx,inv=np.unique(f2,return_inverse=True); f2=inv.reshape(f2.shape)
    print('faces',len(f),'->',len(f2))
    q=lambda a:np.round(a*3000).astype(np.int16)
    for k in ('ranger_v','musketeer_v','ref'): o[k]=q(d[k][idx]-np.array([0,8,0]))
    for k in ('lipu','lipl','nose','cheek','bag','ear'): o[k]=np.round(d[k][idx]*255).astype(np.uint8)
    for k in ('ranger_eye','musketeer_eye'): o[k]=d[k]
    o['f']=f2.astype(np.uint16); o['uv']=np.round(d['uv'][keep]*65535).astype(np.uint16)
    np.savez_compressed(os.path.join(os.path.dirname(os.path.abspath(__file__)),'heads.npz'),**o)
