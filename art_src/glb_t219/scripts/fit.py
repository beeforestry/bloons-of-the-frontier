# fit.py WORK unit : find the camera the 2D art was seen from (yaw, pitch) by laying the body's silhouette over the sprite's; writes WORK/rig/<unit>_fit.json
import sys; S=sys.argv[1]; sys.path.insert(0,S+'/rig'); from lib import *; from view import *
n=sys.argv[2]; d=np.load(f'{S}/rig/{n}2.npz'); P,F=d['P0'],d['F']; a=np.array(Image.open(f'{S}/v3/{n}.webp').convert('RGBA'))[:,:,3]>128; H,W=a.shape; best={}
def score(yaw,pit):
    f,s=place(P,a,yaw,pit); m=raster(f(P),proj(P,yaw,pit)[1],F,W,H)[0]>=0; r=s[0]/s[1]; best[yaw,pit]=((m&a).sum()/(m|a).sum()-.15*(max(r,1/r)-1),yaw,pit,r)
for y in range(60,121,10):
    for p in (0,12): score(y,p)
b=max(best.values())
for y in range(b[1]-6,b[1]+7,3):
    for p in (b[2]-5,b[2],b[2]+5): score(y,p)
b=max(best.values()); print(n,(W,H),'overlap',round(b[0],3),'yaw',b[1],'pitch',b[2],'aspect',round(b[3],3)); json.dump(dict(yaw=b[1],pit=b[2]),open(f'{S}/rig/{n}_fit.json','w'))
