import sys; sys.path.insert(0,sys.argv[1]+'/rig'); from lib import *; from s1 import body, shot
S=sys.argv[1]; P,U,F,T=body(S+'/raw/apiarist_raw.glb',-0.0895); print(len(F),P.min(0),P.max(0))
a=np.radians(float(sys.argv[2])); R=lambda P:np.stack([P[:,0]*np.cos(a)+P[:,2]*np.sin(a),P[:,1],-P[:,0]*np.sin(a)+P[:,2]*np.cos(a)],1); c=(P.min(0)+P.max(0))/2; P=R(P-[c[0],P[:,1].min(),c[2]]); P/=np.ptp(P[:,1]); np.savez(S+'/rig/ap.npz',P=P,U=U,F=F); T.save(S+'/rig/ap.png')
ims=[shot(P,U,F,T,y,'') for y in (0,90,180,270)]; o=Image.new('RGB',(1400,1400)); [o.paste(i,(q%2*700,q//2*700)) for q,i in enumerate(ims)]; o.save(S+'/rig/ap_views.png')
