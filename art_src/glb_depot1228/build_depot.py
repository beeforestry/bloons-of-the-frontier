"""Supply Depot (unsc_depot), three first-person tiers modelled in Blender after our own
public/assets/v3/unsc_depot_{0,1,2}.webp. Original project art.
  blender -b -P art_src/glb_depot1228/build_depot.py
  node art_src/glb_depot1228/compress.mjs
Blender Z-up; glTF Y-up, front +X, base on y = 0."""
import bpy, bmesh, math, os, json, struct, zlib, contextlib
import numpy as np
from mathutils import Vector, Matrix, Euler

R = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(R, '..', '..'))
OUT = os.environ.get('OUT', '/tmp/bof_depot_raw')
os.makedirs(OUT, exist_ok=True)

# name, sRGB colour, metalness, roughness, emissive
PAL = [
 ('deck',    '77776a', .10, .82, 0),
 ('armor',   '77786c', .18, .70, 0),
 ('dark',    '4b4e45', .20, .72, 0),
 ('olive',   '666e40', .12, .68, 0),
 ('olivel',  '858b55', .12, .64, 0),
 ('olived',  '555b3d', .15, .72, 0),
 ('yellow',  'd5a52e', .15, .55, 0),
 ('steel',   'a5a79b', .35, .48, 0),
 ('black',   '292c28', .10, .80, 0),
 ('blue',    '416f9d', .12, .60, 0),
 ('capsule', 'b8b5a0', .25, .48, 0),
 ('ochre',   'a9853d', .12, .65, 0),
 ('amber',   'ffb83d', .00, .30, 1),
 ('white',   'd8d5bd', .05, .65, 0),
 ('cyan',    '65c9e8', .00, .30, 1),
 ('rubber',  '3b4039', .00, .90, 0),
]
PI = {p[0]: i for i, p in enumerate(PAL)}

def png(path, arr):
 h, w, _ = arr.shape
 raw = b''.join(b'\x00' + arr[y].astype(np.uint8).tobytes() for y in range(h))
 def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
 with open(path, 'wb') as f:
  f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))

def textures():
 rng = np.random.default_rng(1228)
 base = np.zeros((512, 512, 3), np.float32); mr = np.zeros_like(base); em = np.zeros_like(base)
 def noise(n):
  a = rng.random((n + 1, n + 1)); a[-1] = a[0]; a[:, -1] = a[:, 0]
  t = np.linspace(0, n, 128, endpoint=False); i = t.astype(int); f = t - i; f = f*f*(3-2*f)
  x = a[i[:, None], i[None, :]] * (1-f[:, None]) + a[i[:, None]+1, i[None, :]] * f[:, None]
  y = a[i[:, None], i[None, :]+1] * (1-f[:, None]) + a[i[:, None]+1, i[None, :]+1] * f[:, None]
  return x*(1-f[None, :]) + y*f[None, :]
 yy, xx = np.mgrid[0:128, 0:128] / 127
 for k, (name, hx, metal, rough, emit) in enumerate(PAL):
  c = np.array([int(hx[j:j+2], 16) for j in (0, 2, 4)], np.float32)
  n = .45*noise(4) + .30*noise(12) + .25*noise(40)
  v = 1 + (n-.5)*.30 + (rng.random((128,128))-.5)*.055
  edge = np.minimum(np.minimum(xx, 1-xx), np.minimum(yy, 1-yy))
  if not emit:
   v *= .88 + .12*np.clip(edge/.08, 0, 1)
   v += np.where((edge > .025) & (edge < .055), .045, 0)
  col = c[None,None,:]*v[:,:,None]
  if not emit:
   # fine painted scratches and a little warm grime
   for _ in range(9):
    sx, sy = rng.integers(8, 110, 2); ln = int(rng.integers(5, 22))
    col[sy, sx:min(124,sx+ln)] += 18
   grime = np.clip((noise(6)-.62)*1.5, 0, .3)
   col = col*(1-grime[:,:,None]) + np.array([92,78,55])*grime[:,:,None]
  r, q = divmod(k, 4); sl = (slice(r*128,(r+1)*128), slice(q*128,(q+1)*128))
  base[sl] = col
  mr[sl] = np.stack([np.full((128,128),255), np.clip(rough+(n-.5)*.16,0,1)*255, np.full((128,128),metal*255)],axis=-1)
  if emit: em[sl] = c
 paths = {}
 for name, arr in [('base',base),('mr',mr),('em',em)]:
  p = os.path.join(OUT, name+'.png'); png(p, np.clip(arr,0,255)); paths[name] = p
 return paths

V=[]; F=[]; FM=[]; FS=[]; UV=[]
STACK=[Matrix.Identity(4)]

@contextlib.contextmanager
def group(loc=(0,0,0), rot=(0,0,0)):
 m = Matrix.Translation(Vector(loc)) @ Euler(rot,'XYZ').to_matrix().to_4x4()
 STACK.append(STACK[-1] @ m)
 try: yield
 finally: STACK.pop()

@contextlib.contextmanager
def scaled(loc, k):
 STACK.append(STACK[-1] @ Matrix.Translation(Vector(loc)) @ Matrix.Scale(k,4))
 try: yield
 finally: STACK.pop()

def add(bm, m, smooth=False, matrix=None):
 bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
 bm.verts.ensure_lookup_table(); bm.verts.index_update(); bm.normal_update()
 vs=[v.co.copy() for v in bm.verts]
 lo=Vector([min(v[i] for v in vs) for i in range(3)]); hi=Vector([max(v[i] for v in vs) for i in range(3)])
 M=STACK[-1] @ (matrix if matrix is not None else Matrix.Identity(4))
 off=len(V); V.extend([M@v for v in vs])
 k=PI[m]; row,col=divmod(k,4)
 for f in bm.faces:
  n=f.normal; ax=max(range(3),key=lambda i:abs(n[i])); axes=[i for i in range(3) if i!=ax]
  F.append([off+v.index for v in f.verts]); FM.append(k); FS.append(smooth and len(f.verts)==4)
  uv=[]
  for v in f.verts:
   a,b=[(v.co[i]-lo[i])/max(1e-6,hi[i]-lo[i]) for i in axes]
   uv.append(((col*128+5+a*118)/512, 1-(row*128+5+b*118)/512))
  UV.append(uv)
 bm.free()

def tr(loc,rot=(0,0,0)):
 return Matrix.Translation(Vector(loc)) @ Euler(rot,'XYZ').to_matrix().to_4x4()

def box(loc,size,m,rot=(0,0,0),bev=0):
 if not bev and CUR<2 and min(size)>=.025 and max(size)>=.10: bev=.006
 bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
 for v in bm.verts:
  v.co.x*=size[0]; v.co.y*=size[1]; v.co.z*=size[2]
 if bev>0:
  bmesh.ops.bevel(bm,geom=list(bm.edges),offset=min(bev,min(size)*.3),segments=2 if (CUR==0 and bev>=.008) or (CUR==1 and bev>=.012) else 1,affect='EDGES',profile=.5)
 add(bm,m,False,tr(loc,rot))

def lathe(loc,profile,m,n=16,rot=(0,0,0),smooth=True,matrix=None):
 """Solid of revolution around local Z; profile = [(radius,z), ...]."""
 bm=bmesh.new(); rings=[]
 for r,z in profile:
  if r<1e-6: rings.append([bm.verts.new((0,0,z))])
  else: rings.append([bm.verts.new((r*math.cos(2*math.pi*i/n),r*math.sin(2*math.pi*i/n),z)) for i in range(n)])
 for a,b in zip(rings,rings[1:]):
  for i in range(n):
   j=(i+1)%n
   if len(a)==1 and len(b)==1: continue
   if len(a)==1: bm.faces.new((a[0],b[j],b[i]))
   elif len(b)==1: bm.faces.new((a[i],a[j],b[0]))
   else: bm.faces.new((a[i],a[j],b[j],b[i]))
 if len(rings[0])>1: bm.faces.new(list(reversed(rings[0])))
 if len(rings[-1])>1: bm.faces.new(rings[-1])
 add(bm,m,smooth,matrix if matrix is not None else tr(loc,rot))

def cyl(loc,r,h,m,n=16,rot=(0,0,0),r2=None,bev=0,smooth=True):
 r2=r if r2 is None else r2
 if bev:
  p=[(r-bev,-h/2),(r,-h/2+bev),(r2,-h/2+h-bev),(r2-bev,h/2)]
 else: p=[(r,-h/2),(r2,h/2)]
 lathe(loc,p,m,n,rot,smooth)

def rod(a,b,r,m,n=8,r2=None):
 a,b=Vector(a),Vector(b); d=b-a
 q=Vector((0,0,1)).rotation_difference(d.normalized())
 M=Matrix.Translation((a+b)/2)@q.to_matrix().to_4x4()
 lathe((0,0,0),[(r,-d.length/2),(r if r2 is None else r2,d.length/2)],m,n,smooth=n>6,matrix=M)

def beam(a,b,w,d,m,bev=0):
 a,b=Vector(a),Vector(b); v=b-a
 q=Vector((0,0,1)).rotation_difference(v.normalized())
 bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
 for p in bm.verts:
  p.co.x*=w; p.co.y*=d; p.co.z*=v.length
 if bev: bmesh.ops.bevel(bm,geom=list(bm.edges),offset=min(bev,w*.25,d*.25),segments=1,affect='EDGES')
 add(bm,m,False,Matrix.Translation((a+b)/2)@q.to_matrix().to_4x4())

def torus(loc,R_,r,m,n=24,k=6,rot=(0,0,0)):
 bm=bmesh.new(); vs=[]
 for i in range(n):
  a=2*math.pi*i/n; ring=[]
  for j in range(k):
   b=2*math.pi*j/k; rr=R_+r*math.cos(b)
   ring.append(bm.verts.new((rr*math.cos(a),rr*math.sin(a),r*math.sin(b))))
  vs.append(ring)
 for i in range(n):
  for j in range(k):
   bm.faces.new((vs[i][j],vs[(i+1)%n][j],vs[(i+1)%n][(j+1)%k],vs[i][(j+1)%k]))
 add(bm,m,True,tr(loc,rot))

def prism(poly,z0,z1,m,inset=0):
 bm=bmesh.new()
 layers=[]
 if inset:
  layers=[(z0,inset),(z0+inset,0),(z1-inset,0),(z1,inset)]
 else: layers=[(z0,0),(z1,0)]
 rings=[]
 for z,ins in layers:
  ring=[]
  for x,y in poly:
   l=math.hypot(x,y); s=(l-ins)/l
   ring.append(bm.verts.new((x*s,y*s,z)))
  rings.append(ring)
 bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
 for a,b in zip(rings,rings[1:]):
  for i in range(len(poly)):
   j=(i+1)%len(poly); bm.faces.new((a[i],a[j],b[j],b[i]))
 add(bm,m,False)

def octpoly(h,c):
 return [(h,-h+c),(h,h-c),(h-c,h),(-h+c,h),(-h,h-c),(-h,-h+c),(-h+c,-h),(h-c,-h)]

Z=.30
def platform(t):
 h=1.16+.025*t
 prism(octpoly(h,.36),0,.09,'dark',.015)
 prism(octpoly(h-.015,.36),.075,.25,'armor',.018)
 prism(octpoly(h,.36),.235,Z,'deck',.015)
 poly=octpoly(h,.36)
 for i in range(8):
  a=Vector((*poly[i],0)); b=Vector((*poly[(i+1)%8],0)); mid=(a+b)/2; e=b-a; L=e.length
  ang=math.atan2(e.y,e.x); normal=Vector((e.y,-e.x,0)).normalized()
  # polygon runs counter-clockwise? determine outward normal from centre
  if normal.dot(mid)<0: normal=-normal
  with group((mid.x,mid.y,0),(0,0,ang)):
   # local y sign toward outside
   out=1 if Vector((-math.sin(ang),math.cos(ang),0)).dot(normal)>0 else -1
   count=3 if L>1 else 1
   for j in range(count):
    x=-L/2+(j+.5)*L/count; w=L/count-.09
    box((x,out*.002,.158),(w,.035,.135),'dark' if j%2 else 'armor',bev=.009)
    box((x,out*.022,.158),(w-.07,.018,.075),'olived' if t<2 else 'dark')
    if t==2 and j==count//2:
     box((x,out*.034,.16),(min(.22,w*.4),.018,.045),'amber')
    else:
     for s in (-1,1):
      box((x+s*(w/2-.045),out*.025,.205),(.025,.018,.025),'steel')
  # corner protectors
  p=a*.965
  box((p.x,p.y,.16),(.12,.12,.25),'dark',rot=(0,0,math.atan2(p.y,p.x)),bev=.012)

 # deck panel seams
 for s in (-.72,0,.72):
  box((s,0,Z+.002),(.012,2*h-.18,.006),'dark')
  box((0,s,Z+.003),(2*h-.18,.012,.006),'dark')
 # raised perimeter plates
 for i in range(4):
  with group((0,0,0),(0,0,i*math.pi/2)):
   for j in range(3):
    x=(j-1)*.49
    box((h-.105,x,Z+.012),(.13,.45,.024),'armor',bev=.006)
    if t>=1:
     box((h-.105,x,Z+.027),(.055,.20,.008),'yellow' if (j+i)%2==0 else 'dark')
   for s in (-1,1):
    cyl((h-.10,s*.70,Z+.018),.022,.025,'steel',6)

def crate(x,y,z,s=.62,h=.48,kind='olive',detail=1):
 body=kind; edge={'olive':'olivel','ochre':'yellow','olived':'olive'}.get(kind,'olivel')
 dark='olived' if kind!='ochre' else 'dark'
 with group((x,y,z)):
  box((0,0,h/2),(s,s,h),body,bev=.025)
  box((0,0,.035),(s+.025,s+.025,.07),dark,bev=.01)
  box((0,0,h-.035),(s+.035,s+.035,.07),edge,bev=.012)
  box((0,0,h+.006),(s-.12,s-.12,.018),body,bev=.006)
  for a in (-1,1):
   for b in (-1,1):
    box((a*(s/2-.025),b*(s/2-.025),h/2),(.075,.075,h+.005),edge,bev=.008 if detail>1 else 0)
  for i in range(4):
   with group((0,0,0),(0,0,i*math.pi/2)):
    f=s/2+.006
    box((f,0,h*.48),(.018,s-.17,h-.17),dark)
    box((f+.009,0,h*.48),(.018,s-.21,h-.21),body)
    # diagonal reinforcing brace
    if detail>1:
     beam((f+.023,-s*.30,.10),(f+.023,s*.30,h-.10),.025,.045,edge)
    for b in (-1,1):
     box((f+.025,b*s*.25,h-.075),(.035,.055,.11),'steel',bev=0)
    # stencil marking
    box((f+.023,0,h*.52),(.012,s*.30,.035),'white')
    box((f+.023,-s*.07,h*.43),(.012,s*.15,.022),'white')
  # top handles
  for b in (-1,1):
   box((0,b*s*.22,h+.025),(s*.30,.045,.035),dark)
  box((0,0,h+.019),(.035,s*.30,.012),edge)

def barrel(x,y,z,m='dark'):
 with group((x,y,z)):
  lathe((0,0,0),[(.17,0),(.19,.025),(.19,.49),(.17,.52)],m,20)
  for zz in (.035,.17,.35,.49):
   cyl((0,0,zz),.202,.035,'yellow' if zz==.35 else 'steel',20)
  cyl((0,0,.522),.16,.012,'armor',20)
  cyl((.07,.04,.535),.035,.018,'black',10)
  cyl((-.07,-.05,.532),.022,.014,'steel',8)

def lamp(x,y,z,h=.12):
 cyl((x,y,z+.02),.075,.04,'dark',12)
 cyl((x,y,z+.04+h/2),.052,h,'amber',12)
 cyl((x,y,z+.05+h),.068,.025,'dark',12)
 for i in range(4):
  a=i*math.pi/2+math.pi/4
  rod((x+.058*math.cos(a),y+.058*math.sin(a),z+.035),(x+.058*math.cos(a),y+.058*math.sin(a),z+.045+h),.009,'dark',4)

def mount(x,y,z):
 cyl((x,y,z+.025),.13,.05,'dark',16,bev=.008)
 cyl((x,y,z+.065),.085,.05,'steel',12)

def container(x,y,z):
 L,W,H=1.22,.64,.72
 with group((x,y,z)):
  box((0,0,H/2),(L,W,H),'olive',bev=.018)
  for a in (-1,1):
   for b in (-1,1):
    box((a*(L/2-.025),b*(W/2-.025),H/2),(.075,.075,H+.025),'olived',bev=.008)
    for zz in (.035,H-.025):
     box((a*(L/2-.025),b*(W/2-.025),zz),(.10,.10,.07),'steel',bev=.006)
  for zz in (.035,H-.025):
   for b in (-1,1):
    box((0,b*(W/2+.005),zz),(L,.045,.065),'olivel')
   for a in (-1,1):
    box((a*(L/2+.005),0,zz),(.045,W,.065),'olivel')
  for j in range(13):
   xx=-L/2+.10+j*(L-.20)/12
   for b in (-1,1):
    box((xx,b*(W/2+.012),H/2),(.035,.035,H-.12),'olivel')
   box((xx,0,H+.012),(.035,W-.10,.025),'olivel')
  for b in (-1,1):
   box((0,b*(W/2+.033),H*.53),(L-.12,.018,.13),'blue')
   box((-.30,b*(W/2+.045),H*.53),(.25,.012,.065),'white')
   for j in range(3):
    box((.22+j*.07,b*(W/2+.045),H*.53),(.035,.012,.065),'white')
  for a in (-1,1):
   box((a*(L/2+.012),0,H/2),(.025,.018,H-.10),'black')
   for b in (-1,1):
    rod((a*(L/2+.04),b*.15,.07),(a*(L/2+.04),b*.15,H-.06),.016,'steel',8)
    box((a*(L/2+.055),b*.15,H*.43),(.035,.13,.035),'dark')
    for zz in (.18,.53):
     box((a*(L/2+.035),b*.28,zz),(.035,.09,.055),'steel')

def crane(x,y,z):
 with group((x,y,z)):
  box((0,0,.055),(.62,.62,.11),'dark',bev=.02)
  for a in (-1,1):
   for b in (-1,1):
    cyl((a*.25,b*.25,.12),.035,.035,'steel',6)
  cyl((0,0,.17),.27,.14,'steel',20,bev=.015)
  cyl((0,0,.27),.25,.12,'yellow',20,bev=.015)
  box((-.08,0,.43),(.40,.43,.30),'yellow',bev=.035)
  box((-.30,0,.43),(.16,.46,.30),'dark',bev=.02)
  # operator cab
  box((.02,-.25,.48),(.29,.20,.34),'yellow',bev=.025)
  box((.17,-.25,.52),(.018,.15,.20),'black')
  box((.02,-.355,.52),(.21,.015,.19),'blue')
  p0=Vector((-.08,.06,.48)); p1=Vector((-.20,.06,1.43)); p2=Vector((.48,.06,1.66))
  for side in (-1,1):
   off=Vector((0,side*.105,0))
   beam(p0+off,p1+off,.15,.065,'yellow',.012)
   beam(p1+off,p2+off,.13,.065,'yellow',.012)
  beam(p0+Vector((0,0,.08)),p1,.10,.15,'ochre',.01)
  beam(p1,p2,.085,.15,'ochre',.01)
  for p,r in ((p0,.12),(p1,.115),(p2,.085)):
   rod(p+Vector((0,-.17,0)),p+Vector((0,.17,0)),r,'dark',16)
   rod(p+Vector((0,-.185,0)),p+Vector((0,.185,0)),r*.48,'steel',12)
  # hydraulic rams
  for side in (-1,1):
   o=Vector((0,side*.17,0))
   a=Vector((.20,.06,.25))+o; b=Vector((-.13,.06,1.02))+o
   mid=a.lerp(b,.58)
   rod(a,mid,.045,'dark',12); rod(mid,b,.024,'steel',10)
   a=Vector((-.12,.06,1.18))+o; b=Vector((.40,.06,1.53))+o
   mid=a.lerp(b,.55)
   rod(a,mid,.035,'dark',10); rod(mid,b,.019,'steel',10)
  # boom warning stripes
  for j in range(4):
   p=p1.lerp(p2,.55+j*.10)
   beam(p,p+(p2-p1).normalized()*.045,.145,.29,'black' if j%2==0 else 'yellow')
  # cable, pulley block and hook
  top=Vector((p2.x,.06,p2.z-.04))
  rod(top,(p2.x,.06,1.16),.012,'black',6)
  rod((p2.x+.045,.06,top.z),(p2.x+.045,.06,1.16),.009,'dark',6)
  box((p2.x+.02,.06,1.11),(.13,.10,.15),'yellow',bev=.02)
  rod((p2.x+.02,-.005,1.11),(p2.x+.02,.125,1.11),.035,'dark',12)
  pts=[]
  for j in range(9):
   a=-math.pi*.15-j*(math.pi*1.45)/8
   pts.append((p2.x+.02+.065*math.cos(a),.06,.95+.075*math.sin(a)))
  rod((p2.x+.02,.06,1.05),pts[0],.022,'steel',8)
  for a,b in zip(pts,pts[1:]): rod(a,b,.022,'steel',8)

def tower(x,y,z):
 with group((x,y,z)):
  box((0,0,.06),(.43,.43,.12),'dark',bev=.018)
  box((0,0,.15),(.34,.34,.08),'armor',bev=.012)
  H=2.02
  def corner(i,zz):
   a=math.pi/4+i*math.pi/2; r=.145-.055*zz/H
   return Vector((r*math.cos(a),r*math.sin(a),zz))
  for i in range(4):
   rod(corner(i,.17),corner(i,H),.025,'olived',8,r2=.019)
  levels=[.20,.55,.90,1.25,1.60,1.96]
  for j,zz in enumerate(levels):
   for i in range(4):
    rod(corner(i,zz),corner((i+1)%4,zz),.016,'steel',6)
    if j<len(levels)-1:
     rod(corner(i,zz),corner((i+1)%4,levels[j+1]),.012,'armor',6)
  cyl((0,0,1.10),.045,1.85,'dark',10)
  for zz in (.72,1.40):
   cyl((0,0,zz),.16,.07,'yellow',12)
  cyl((0,0,2.02),.15,.08,'dark',16,bev=.01)
  cyl((0,0,2.13),.085,.16,'amber',16)
  cyl((0,0,2.23),.12,.045,'dark',16,r2=.06)
  for i in range(4):
   a=i*math.pi/2
   rod((.10*math.cos(a),.10*math.sin(a),2.04),(.10*math.cos(a),.10*math.sin(a),2.22),.012,'steel',6)
  rod((0,0,2.24),(0,0,2.40),.015,'steel',6,r2=.006)
  # side antenna panels
  for s in (-1,1):
   rod((0,0,1.55),(0,s*.20,1.55),.018,'steel',6)
   box((0,s*.21,1.55),(.10,.045,.34),'white',bev=.01)

def capsule_local():
 # turntable and cradle
 cyl((0,0,.07),.91,.14,'dark',40,bev=.015)
 cyl((0,0,.16),.87,.10,'armor',40,bev=.015)
 cyl((0,0,.225),.77,.045,'deck',40)
 torus((0,0,.25),.72,.018,'steel',40,6)
 torus((0,0,.25),.43,.022,'dark',32,6)
 for i in range(12):
  a=2*math.pi*i/12
  with group((.80*math.cos(a),.80*math.sin(a),.22),(0,0,a)):
   box((0,0,0),(.12,.25,.07),'dark',bev=.008)
   box((.005,0,.041),(.065,.15,.018),'amber' if i%2==0 else 'yellow')
  b=a+math.pi/12
  cyl((.59*math.cos(b),.59*math.sin(b),.255),.025,.018,'steel',6)

 # capsule axis tilts upward toward the back (-X)
 base=Vector((.43,.02,.48))
 axis=Vector((-.72,.30,.62)).normalized()
 q=Vector((0,0,1)).rotation_difference(axis)
 M=Matrix.Translation(base)@q.to_matrix().to_4x4()
 with contextlib.ExitStack() as st:
  STACK.append(STACK[-1]@M); st.callback(STACK.pop)
  lathe((0,0,0),[(0,-.10),(.16,-.10),(.23,-.02),(.30,.12),(.34,.28),(.35,.95),(.32,1.12),(.24,1.25),(.12,1.32),(0,1.34)],'capsule',32)
  for zz,rr in ((.12,.305),(.30,.345),(.94,.352),(1.10,.326)):
   cyl((0,0,zz),rr+.018,.045,'olived' if zz<.5 else 'armor',32,bev=.006)
  cyl((0,0,-.10),.17,.12,'dark',20,r2=.12)
  torus((0,0,-.16),.13,.025,'steel',20,6)
  cyl((0,0,-.165),.085,.015,'amber',16)
  for i in range(8):
   a=2*math.pi*i/8
   with group((0,0,0),(0,0,a)):
    box((.348,0,.62),(.025,.035,.57),'armor',bev=.005)
    if i%2==0:
     box((.35,0,.48),(.035,.15,.20),'olived',bev=.008)
     box((.371,0,.48),(.012,.09,.045),'amber')
  # top access hatch
  with group((0,0,0),(0,0,1.0)):
   box((.345,0,.75),(.045,.25,.27),'olivel',bev=.015)
   box((.374,0,.75),(.018,.16,.17),'olive',bev=.006)
  for i in range(4):
   a=math.pi/4+i*math.pi/2
   with group((0,0,0),(0,0,a)):
    beam((.29,0,.10),(.43,0,-.02),.16,.055,'dark',.01)

 # cradle supports: connect deck to underside of capsule
 for t,spread in ((.25,.25),(.85,.25)):
  c=base+axis*t
  for s in (-1,1):
   foot=Vector((c.x,.02+s*.39,0+.24))
   end=Vector((c.x,.02+s*.20,c.z-.20))
   box((foot.x,foot.y,0+.28),(.25,.18,.09),'dark',bev=.012)
   beam(foot,end,.12,.12,'yellow',.012)
   rod(foot+Vector((.10,0,.03)),end+Vector((.03,0,-.04)),.035,'steel',10)
  rod((c.x,-.25,c.z-.22),(c.x,.29,c.z-.22),.065,'dark',12)
 # rear brace
 c=base+axis*.65
 rod((-.57,.20,0+.24),(c.x-.05,c.y,c.z-.25),.065,'dark',12)
 rod((-.57,.20,0+.24),(-.57,.20,0+.34),.11,'armor',12)

def pallet(x,y,z):
 with group((x,y,z)):
  for yy in (-.18,0,.18):
   box((0,yy,.035),(.48,.07,.07),'ochre',bev=.006)
  for j in range(5):
   box((-.20+j*.10,0,.085),(.085,.46,.035),'ochre',bev=.005)
  for j,yy in enumerate((-.11,.11)):
   with group((0,yy,.103)):
    box((0,0,.15),(.27,.17,.30),'olived' if j==0 else 'blue',bev=.022)
    for side in (-1,1):
     beam((-.10,side*.088,.04),(.10,side*.088,.26),.018,.018,'olive' if j==0 else 'steel')
     beam((-.10,side*.088,.26),(.10,side*.088,.04),.018,.018,'olive' if j==0 else 'steel')
    box((-.04,0,.32),(.12,.05,.04),'dark',bev=.008)
    cyl((.08,0,.315),.03,.035,'steel',12)

CUR=0
def build(t,paths):
 global CUR
 CUR=t
 global V,F,FM,FS,UV
 V=[];F=[];FM=[];FS=[];UV=[]
 bpy.ops.wm.read_factory_settings(use_empty=True)
 platform(t)
 if t==0:
  crate(-.48,.43,Z,.68,.57,detail=2)
  crate(.29,.43,Z,.66,.49,detail=2)
  crate(-.43,-.34,Z,.66,.50,detail=2)
  barrel(.43,-.43,Z)
  pallet(.88,.45,Z)
  for sx in (-1,1):
   for sy in (-1,1):
    cyl((sx*.91,sy*.91,Z+.06),.055,.12,'dark',16,bev=.01)
    cyl((sx*.91,sy*.91,Z+.125),.057,.025,'yellow',16)
  # empty loading bay markings on the front deck
  for s in (-1,1):
   box((.79,-.05+s*.0,Z+.009),(.035,.035,.012),'yellow')
  for j in range(4):
   box((.88,-.30+j*.16,Z+.01),(.10,.07,.012),'yellow')
 elif t==1:
  crate(-.62,.57,Z,.60,.45,detail=2)
  crate(.06,.57,Z,.60,.45,detail=2)
  crate(-.62,.57,Z+.48,.58,.43,detail=2)
  container(.30,-.43,Z)
  with group((-.70,-.43,Z),(0,0,.0)):
   crane(0,0,0)
  mount(.83,.57,Z)
  barrel(.82,.10,Z,'olived')
 elif t==2:
  # compact landing turntable leaves room for the tower and cargo around it
  with scaled((.10,0,Z),.80):
   capsule_local()
  tower(-.79,-.72,Z)
  crate(-.76,.69,Z,.40,.38,'ochre',2)
  crate(-.25,.94,Z,.32,.30,'ochre',2)
  crate(.30,.94,Z,.30,.28,'ochre',2)
  mount(.85,-.78,Z)
 return finish(t,paths)

def finish(t,paths):
 me=bpy.data.meshes.new(f'tower_unsc_depot_{t}')
 me.from_pydata([tuple(v) for v in V],[],F); me.update()
 uv=me.uv_layers.new(name='UVMap')
 for p,uvs,sm in zip(me.polygons,UV,FS):
  p.use_smooth=sm
  for li,co in zip(p.loop_indices,uvs): uv.data[li].uv=co
 ob=bpy.data.objects.new(me.name,me); bpy.context.collection.objects.link(ob)
 mat=bpy.data.materials.new('SupplyDepot'); mat.use_nodes=True
 nt=mat.node_tree; bs=nt.nodes['Principled BSDF']
 def tex(name,noncolor=False):
  n=nt.nodes.new('ShaderNodeTexImage'); n.image=bpy.data.images.load(paths[name]); 
  if noncolor:n.image.colorspace_settings.name='Non-Color'
  return n
 nt.links.new(tex('base').outputs['Color'],bs.inputs['Base Color'])
 sep=nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(tex('mr',True).outputs['Color'],sep.inputs['Color'])
 nt.links.new(sep.outputs['Green'],bs.inputs['Roughness']); nt.links.new(sep.outputs['Blue'],bs.inputs['Metallic'])
 nt.links.new(tex('em').outputs['Color'],bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value=1.5
 me.materials.append(mat)
 minz=min(v.co.z for v in me.vertices)
 for v in me.vertices:v.co.z-=minz
 me.calc_loop_triangles()
 bpy.context.view_layer.objects.active=ob; ob.select_set(True)
 path=os.path.join(OUT,f'tower_unsc_depot_{t}.glb')
 bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',export_apply=True,export_yup=True,export_image_format='AUTO')
 vs=[v.co for v in me.vertices]
 print('EXPORTED',json.dumps(dict(t=t,tris=len(me.loop_triangles),min=[round(min(v[i] for v in vs),4) for i in range(3)],max=[round(max(v[i] for v in vs),4) for i in range(3)])))

paths=textures()
for t in range(3): build(t,paths)
