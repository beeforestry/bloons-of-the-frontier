"""t131: El Morro Hive Rounds zones. Flood-fills the first-person height field (heights.json dumped from the game:
h = base64 Float32 540x500, 0.5 m cells from map px (1682, 642), 4 px/cell) with the climb rule (<=0.65 m up/down per cell)
and the gates as cuts, renders the zones, and reports what each start point reaches.
Usage: DOWN=0.65 python3 morro_zones_t131.py '[[[x0,y0],[x1,y1],halfCells], ...]' out.png   (run beside heights.json)
"""
import json,base64,sys,numpy as np
from PIL import Image,ImageDraw
from collections import deque
d=json.load(open('heights.json'))
h=np.frombuffer(base64.b64decode(d['h']),np.float32)
C,R=540,500; h=h.reshape(R,C)
X0,Y0,ST=1682,642,4
DOWN=float(__import__('os').environ.get('DOWN','99'))
cell=lambda x,y:(int((x-X0)/ST),int((y-Y0)/ST))
T={'lighthouse':(2330,1960),'plaza':(2545,1805),'ramp_top':(2985,1590),'court':(2925,1830),'g_sw':(2300,2410),'g_e':(3640,1700),'g_n':(2700,1160),'esp':(2100,900)}
def bfs(block,src,back=False):
    seen=np.zeros((R,C),bool); c,r=cell(*src); q=deque([(r,c)]); seen[r,c]=1
    while q:
        r,c=q.popleft()
        for dr,dc in((1,0),(-1,0),(0,1),(0,-1)):
            rr,cc=r+dr,c+dc
            if not(0<=rr<R and 0<=cc<C) or seen[rr,cc] or block[rr,cc]: continue
            up=(h[r,c]-h[rr,cc]) if back else (h[rr,cc]-h[r,c])
            if up>0.65 or up<-DOWN or h[rr,cc]<0.3: continue
            seen[rr,cc]=1; q.append((rr,cc))
    return seen
def gateblock(gates):
    b=np.zeros((R,C),bool)
    for (ax,ay),(bx,by),w in gates:
        n=int(max(abs(bx-ax),abs(by-ay))/2)+1
        for i in range(n+1):
            x=ax+(bx-ax)*i/n; y=ay+(by-ay)*i/n; c,r=cell(x,y)
            for dr in range(-w,w+1):
                for dc in range(-w,w+1): b[np.clip(r+dr,0,R-1),np.clip(c+dc,0,C-1)]=1
    return b
def img(name,sets,gates=[]):
    v=np.clip((h-20)/30,0,1); im=np.stack([v*200]*3,-1).astype(np.uint8)
    cols=[(255,80,60),(60,160,255),(80,220,80),(240,200,40)]
    for i,s in enumerate(sets): im[s]=(im[s]*0.4+np.array(cols[i])*0.6).astype(np.uint8)
    I=Image.fromarray(im).resize((C*2,R*2),Image.NEAREST); D=ImageDraw.Draw(I)
    for n,(x,y) in T.items():
        c,r=cell(x,y); D.ellipse((c*2-5,r*2-5,c*2+5,r*2+5),fill=(255,255,255)); D.text((c*2+6,r*2-6),n,fill=(255,255,0))
    for (ax,ay),(bx,by),w in gates:
        a=cell(ax,ay);b=cell(bx,by); D.line((a[0]*2,a[1]*2,b[0]*2,b[1]*2),fill=(255,0,255),width=3)
    I.save(name)
if __name__=='__main__':
    gates=json.loads(sys.argv[1]) if len(sys.argv)>1 else []
    B=gateblock(gates); L=T['lighthouse']
    fw=bfs(B,L); bw=bfs(B,L,True)
    print('fwd m2',fw.sum()*0.25,'both',(fw&bw).sum()*0.25)
    for n,p in T.items(): c,r=cell(*p); print(n,'fw' if fw[r-3:r+4,c-3:c+4].any() else '--','bw' if bw[r-3:r+4,c-3:c+4].any() else '--')
    img(sys.argv[2] if len(sys.argv)>2 else 'zones.png',[fw&bw,fw&~bw],gates)
