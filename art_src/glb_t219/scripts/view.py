import numpy as np
def proj(P,yaw,pit):
    """orthographic camera at yaw (0 = from the figure's right, 90 = from the front) and pitch, degrees: 2D position and depth"""
    a,b=np.radians(yaw),np.radians(pit); X=P[:,0]*np.cos(a)-P[:,2]*np.sin(a); Z=P[:,0]*np.sin(a)+P[:,2]*np.cos(a); return np.stack([X,P[:,1]*np.cos(b)-Z*np.sin(b)],1),-(Z*np.cos(b)+P[:,1]*np.sin(b))
def place(P,a,yaw,pit):
    """the same, scaled so the figure fills the painted area `a` of the sprite"""
    ys,xs=np.where(a); q,z=proj(P,yaw,pit); lo,hi=q.min(0),q.max(0); s=np.array([xs.max()+1-xs.min(),ys.max()+1-ys.min()])/(hi-lo); f=lambda p:(lambda r:np.stack([xs.min()+(r[:,0]-lo[0])*s[0],ys.max()+1-(r[:,1]-lo[1])*s[1]],1))(proj(p,yaw,pit)[0])
    return f,s
