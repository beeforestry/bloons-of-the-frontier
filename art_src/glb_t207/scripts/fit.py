import sys; sys.path.insert(0,sys.argv[1]+'/rig'); from lib import *; from paint import art; from scipy.ndimage import map_coordinates, gaussian_filter; from scipy.optimize import minimize
S=sys.argv[1]
def feat(n):
    a=np.array(Image.open(S+f'/v3/{n}.webp').convert('RGBA')).astype(float)/255; al=a[...,3]; L=(a[...,:3]@[.3,.59,.11])*al; L=L-gaussian_filter(L,6); return gaussian_filter(al,1.2),gaussian_filter(L,1.0)
A0,L0=feat('spartan_0'); H,W=A0.shape; yy,xx=np.mgrid[0:H,0:W]; out={}
for n in [f'{u}_{t}' for u in ('marine','odst','spartan') for t in range(3)]:
    A,L=feat(n)
    def cost(p):
        c=[yy*p[1]+p[3]*10,xx*p[0]+p[2]*10]; a=map_coordinates(A,c,order=1,cval=0); l=map_coordinates(L,c,order=1,cval=0); m=(yy<150)&(xx<110); return ((a-A0)[m]**2).mean()+12*((l-L0)[m]**2).mean()
    b=min((minimize(cost,[1,1,tx,ty],method='Nelder-Mead',options=dict(initial_simplex=[[1,1,tx,ty],[1.05,1,tx,ty],[1,1.05,tx,ty],[1,1,tx+.3,ty],[1,1,tx,ty+.3]],maxiter=300)) for tx in (0,.5,1) for ty in (0,.4)),key=lambda r:r.fun)
    out[n]=[round(b.x[0],4),round(b.x[1],4),round(b.x[2]*10,2),round(b.x[3]*10,2)]; print(n,out[n],round(b.fun,4),flush=True)
json.dump(out,open(S+'/rig/fit.json','w'))
