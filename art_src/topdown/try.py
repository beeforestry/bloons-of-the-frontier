import sys,importlib
from topcam import *
mod,out,size,spp,step=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]); m=importlib.import_module(mod)
for a in sys.argv[6:]:
    lk,ps=a.split(','); ps=int(ps); lk=int(lk) if lk.lstrip('-').isdigit() else lk; m.build(lk,ps); W,MID=(lambda S: S.get(lk, S.get(str(lk).rsplit("_",1)[0],(m.W,m.MID))))(getattr(m,"SIZE",{})); shoot(f"{out}/{mod}_{lk}_{ps}",size,spp,W,MID,step=step,real=getattr(m,'REAL',False),heads=(lambda n: n.get(lk, n.get(str(lk).rsplit('_',1)[0])))(getattr(m,'NH',{})))
