import sys; sys.path.insert(0,sys.argv[1]+'/rig'); from lib import *
S=sys.argv[1]; d=dict(np.load(S+'/rig/sp2.npz')); P0=d['P']; ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def lathe(a,b,prof,n,flat=1.0):
    a,b=np.array(a,float),np.array(b,float); u=(b-a)/np.linalg.norm(b-a); z=np.cross(u,[0,1,0]); z/=np.linalg.norm(z); y=np.cross(z,u); V=[a+(b-a)*t+r*(np.cos(q)*y+np.sin(q)*z*flat) for t,r in prof for q in np.arange(n)/n*2*np.pi]; F=[]
    for i in range(len(prof)-1):
        for j in range(n): A,B,C,D=i*n+j,i*n+(j+1)%n,(i+1)*n+j,(i+1)*n+(j+1)%n; F+=[[A,C,B],[B,C,D]]
    V=np.array(V); F=np.array(F); c=np.cross(V[F][:,1]-V[F][:,0],V[F][:,2]-V[F][:,0]); m=V[F].mean(1); ax=a+((m-a)@u)[:,None]*u
    if ((m-ax)*c).sum()<0: F=F[:,::-1]
    return V,F
def add(P,U,F,W,V,G,w=(0,0,0,0)): return np.concatenate([P,V]),np.concatenate([U,np.tile([.5,-1],(len(V),1))]),np.concatenate([F,G+len(P)]),np.concatenate([W,np.tile(w,(len(V),1))])
def nobrim(P): P=P.copy(); m=(P[:,1]>1.0)&(np.abs(P[:,2]+.01)<.11)&(P[:,0]>.115); P[m,0]=.115+(P[m,0]-.115)*.3; return P
def save(n,P,U,F,W): np.savez(f'{S}/rig/{n}2.npz',**{**d,'P':P,'U':U,'F':F,'W':W}); Image.open(S+'/rig/sp.png').save(f'{S}/rig/{n}.png')
P,U,F,W=nobrim(P0),d['U'],d['F'],d['W']; save('spB',P,U,F,W)
C=(P,U,F,W)
for x,z in ((.047,-.088),(.012,-.15)): V,G=lathe([x+.012,.53,z],[x-.022,.65,z],[(0,.004),(0,.026),(.08,.031),(.8,.031),(.84,.024),(.94,.024),(.96,.012),(1.05,.012),(1.05,.002)],12); C=add(*C,V,G)
save('spC',*C)
q=P[F]; c=q.mean(1); keep=~((c[:,0]>.2)&(np.abs(c[:,2]-.02)<.05)&(c[:,1]>.6))&~((c[:,0]>.13)&(c[:,1]>.93)&(np.abs(c[:,2]-.02)<.05)&(c[:,1]<.965)); V,G=lathe([.03,.878,.028],[.60,.80,.012],[(0,.004),(0,.05),(.05,.074),(.3,.08),(.32,.092),(.5,.092),(.53,.076),(.68,.072),(.70,.084),(.80,.084),(.82,.066),(.96,.062),(.965,.074),(1.0,.074),(1.0,.052),(.965,.048),(.96,.004)],16); save('spD',*add(P,U,F[keep],W,V,G))
