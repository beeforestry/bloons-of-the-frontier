import sys; sys.path.insert(0,sys.argv[1]+'/rig'); from lib import *; from s1 import shot; from s2 import frame,ss,nz
S=sys.argv[1]; d=np.load(S+'/rig/ap.npz'); P,U,F=d['P'],d['U'],d['F']; T=Image.open(S+'/rig/ap.png')
hz=P[(P[:,1]>.86)&(P[:,0]>-.08)]; P[:,2]-=(hz[:,2].min()+hz[:,2].max())/2; q=P[F]; N=nz(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0])+1e-15)
F=F[~((q[:,:,1].max(1)<.03)&((np.abs(N[:,1])>.6)|(np.abs(q.mean(1)[:,0])>.33)|(np.abs(q.mean(1)[:,2])>.3)))]; i,inv=weld(P); lab=components(inv[F],len(i)); l=lab[inv[F][:,0]]; c=np.bincount(l); F=F[c[l]>.02*len(F)]
P[:,2]*=.86
for y in (.03,.08,.12,.2,.3):
    for n,s in (('R',1),('L',-1)):
        v=np.unique(F); v=P[v]; m=(np.abs(v[:,1]-y)<.012)&(v[:,2]*s>0); v=v[m]; print(y,n,v.min(0).round(2),v.max(0).round(2))
np.savez(S+'/rig/ap1.npz',P=P,U=U,F=F); ims=[shot(P,U,F,T,y,'') for y in (0,90,270)]; o=Image.new('RGB',(2100,700)); [o.paste(i,(q*700,0)) for q,i in enumerate(ims)]; o.save(S+'/rig/ap_views.png')
