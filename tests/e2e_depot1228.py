"""Supply Depot in first person: each tier loads its own Blender GLB, sits on the ground and has seated accents.
Usage: /workspace/.venv-pw/bin/python tests/e2e_depot1228.py URL [OUT] [morro,tropical]"""
import os, sys, json, base64
from playwright.sync_api import sync_playwright

URL=sys.argv[1]; OUT=sys.argv[2] if len(sys.argv)>2 else '/tmp/bof_depot_shots'
MAPS=sys.argv[3].split(',') if len(sys.argv)>3 else ['morro','tropical']
os.makedirs(OUT,exist_ok=True)
fails,errors,responses=[],[],[]
def check(c,m):
 print(('  ok  ' if c else '  FAIL ')+m,flush=True)
 if not c: fails.append(m)

PLACE="""() => { const H=__game,g=H.g; H.sandbox(); H.addCredits(100000);
 if(g.map.id==='tropical'){
   const pads=H.pads();
   for(const p of pads){
    const cl=H.freeCells().map(([c,r])=>{const q=g.grid.cellCenter(c,r);return [c,r,Math.hypot(q.x-p.x,q.y-p.y)];}).filter(c=>c[2]>100&&c[2]<300).sort((a,b)=>a[2]-b[2]);
    for(const c of cl.slice(0,100))if(H.placeTower('unsc_depot',c[0],c[1]))return g.towers.length-1;
   }
 }
 let ax=0,ay=0,best=1e9;
 for(let y=80;y<g.map.height;y+=24)for(let x=80;x<g.map.width;x+=24){
  if(g.isWaterAt(x,y)||!g.grid.isLandAt(x,y))continue;
  const nl=g.nearestLane({x,y});
  if(nl.dist>50&&nl.dist<130&&nl.dist<best){best=nl.dist;ax=x;ay=y;}
 }
 for(let r=0;r<300;r+=12)for(let a=0;a<16;a++){
  const x=ax+Math.cos(a/8*Math.PI)*r,y=ay+Math.sin(a/8*Math.PI)*r;
  if(g.isWaterAt(x,y))continue;
  const s=g.placementSpot('unsc_depot',{x,y});
  if(s){const t=g.placeTower('unsc_depot',s);if(t)return g.towers.indexOf(t);}
 }
 return -1; }"""

INFO="""() => { const P=__possess.cur, e=[...P.towerModels].find(([t])=>t.data.id==='unsc_depot'); if(!e)return null;
 const [t,m]=e; m.root.updateMatrixWorld(true);
 const model=m.model; if(!model)return null;
 let tris=0, textured=0, emissive=false;
 const box=model.position.clone(); 
 // body bounds exclude the animated accents
 const fx=m.fx?.group; if(fx) fx.visible=false;
 let min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 const v=box.clone();
 model.traverse(o=>{ if(!o.isMesh||!o.geometry)return;
   let a=o; while(a){if(a===fx)return;a=a.parent;}
   const g=o.geometry, pos=g.attributes.position;
   tris+=(g.index?g.index.count:pos.count)/3;
   if(o.material?.map)textured++;
   if(o.material?.emissiveMap)emissive=true;
   for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
     for(let k=0;k<3;k++){const n=v.getComponent(k);if(n<min[k])min[k]=n;if(n>max[k])max[k]=n;}}
 });
 if(fx)fx.visible=true;
 const mounts=[];
 if(fx){for(const c of fx.children){const w=c.getWorldPosition(v.clone());const l=model.worldToLocal(w.clone());mounts.push({x:+l.x.toFixed(3),y:+l.y.toFixed(3),z:+l.z.toFixed(3)});}}
 return {tier:t.tier,glb:model.userData.depotGlb,tris,textured,emissive,
 bottom:+(min[1]-m.root.position.y).toFixed(4),ground:+(m.root.position.y-P.groundAt(t.x,t.y)).toFixed(4),
 height:+(max[1]-min[1]).toFixed(3),width:+(max[0]-min[0]).toFixed(3),
 fx:!!fx,fxName:fx?.name,mounts,visible:m.root.visible,rotation:+m.head.rotation.y.toFixed(4),
 hp:t.t.maxHp,income:t.t.farm?.income}; }"""

with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 for mp in MAPS:
  print('===',mp,flush=True)
  ctx=b.new_context(viewport={'width':1280,'height':720})
  ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
  pg=ctx.new_page()
  pg.on('response',lambda r: responses.append((r.status,r.url)) if 'tower_unsc_depot_' in r.url else None)
  pg.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
  pg.on('pageerror',lambda e: errors.append(str(e)))
  sep='&' if '?' in URL else '?'
  pg.goto(URL+sep+'fpq=high',wait_until='load',timeout=90000)
  pg.wait_for_selector('#menu-defense:not([disabled])',timeout=60000)
  pg.click('#menu-defense');pg.click('#times [data-time=day]');pg.click(f'#maps [data-map={mp}]')
  pg.wait_for_function('window.__game && window.__game.g',timeout=60000);pg.wait_for_timeout(800)
  E=pg.evaluate
  i=E(PLACE);check(i>=0,f'{mp}: Supply Depot placed')
  E("window.__game.g.deployCd={}")
  dep=E("""() => {const H=__game,t=H.g.towers.find(t=>t.data.id==='unsc_depot');
   for(const [dx,dy] of [[90,60],[40,40],[40,0],[0,40],[-40,40],[60,60],[-60,0],[0,-60],[80,0]])
    if(H.deploy('odst',t.x+dx,t.y+dy))return true;return false;}""")
  check(dep,f'{mp}: trooper deployed')
  pg.wait_for_timeout(1000)
  E("window.__game.selectSquad(window.__game.g.squads.length-1)")
  pg.wait_for_selector('#sp-possess',timeout=10000);pg.click('#sp-possess')
  pg.wait_for_function('window.__possess && window.__possess.cur && window.__possess.cur.scene',timeout=60000)
  for _ in range(120):
   if E("() => !!(window.__possess?.cur?.worldReady && __possess.cur.curtainDone)"): break
   pg.wait_for_timeout(500)
  pg.wait_for_timeout(1500)
  print('   first person',E("() => {const P=__possess.cur;return P?{alive:P.alive,ready:P.worldReady,curtain:P.curtainDone,drawn:P.drawn,state:P.g.state}:null}"),flush=True)
  prev=None
  for tier in range(3):
   if tier:
    E("() => {const H=__game,t=H.g.towers.find(t=>t.data.id==='unsc_depot');H.addCredits(10000);t.upgrade(H.g);H.finishBuilds();}")
   for _ in range(60):
    if E(f"() => [...__possess.cur.towerModels].some(([t,m])=>t.data.id==='unsc_depot'&&t.tier==={tier}&&m.model?.userData.depotGlb==='tower_unsc_depot_{tier}')"): break
    pg.wait_for_timeout(500)
   pg.wait_for_timeout(800)
   info=E(INFO);print('  ',json.dumps(info),flush=True)
   check(bool(info) and info['tier']==tier and info['glb']==f'tower_unsc_depot_{tier}',f'{mp}: tier {tier} uses its own GLB')
   if info:
    check(info['textured']>0 and info['emissive'] and 10000<=info['tris']<=14000,f'{mp}: tier {tier} textured model with emissive accents')
    check(abs(info['bottom'])<.01 and abs(info['ground'])<.05,f'{mp}: tier {tier} seated on ground')
    check(info['fx']==(tier>0),f'{mp}: tier {tier} accents')
    if tier:
     expected=[(.83,.39,-.57),(.85,.39,.78)][tier-1]
     check(len(info['mounts'])==1 and all(abs(info['mounts'][0][k]-v)<.002 for k,v in zip('xyz',expected)),f'{mp}: tier {tier} accent attached to its mounting pad')
    if prev:
     check(info['height']>prev['height'] and info['hp']>prev['hp'] and info['income']>prev['income'],f'{mp}: tier {tier} visually and statistically stronger')
    prev=info
   # Choose the clearest camera side, preferring the front (+X) and the side showing the upgrades.
   cam=E("""(tier)=>{const P=__possess.cur,H=__game,t=H.g.towers.find(t=>t.data.id==='unsc_depot'),o=P.obj,S=H.g.map.mpp;
    const d=tier===0?4.6:tier===1?5.5:6.0;
    const obstacles=[],own=[...P.towerModels].find(([q])=>q===t)?.[1]?.root;
    P.scene.updateMatrixWorld(true);
    P.scene.traverseVisible(ob=>{if(!ob.isMesh||!ob.geometry)return;
      for(let a=ob;a;a=a.parent){if(a===own||a===P.camera)return;}
      const bb=ob.geometry.boundingSphere; if(!bb)ob.geometry.computeBoundingSphere();
      // keep objects whose bounds come near the depot
      const sp=ob.geometry.boundingSphere.clone().applyMatrix4(ob.matrixWorld);
      const c=P.camera.position.clone().set(t.x*S,P.groundAt(t.x,t.y),t.y*S);
      if(sp.center.distanceTo(c)-sp.radius<8)obstacles.push(ob);
    });
    let best=null;
    for(let k=0;k<16;k++){const a=k*Math.PI/8;const x=t.x+Math.cos(a)*d/S,y=t.y+Math.sin(a)*d/S;
      let rough=0;for(let j=1;j<=4;j++){const xx=t.x+(x-t.x)*j/4,yy=t.y+(y-t.y)*j/4;rough=Math.max(rough,Math.abs(P.groundAt(xx,yy)-P.groundAt(t.x,t.y)));}
      let block=0;for(const q of H.g.towers){if(q!==t&&q.alive&&Math.hypot(q.x-(t.x+x)/2,q.y-(t.y+y)/2)*S<2.5)block+=3;}
      for(const q of H.g.buildings){if(q.alive&&Math.hypot(q.x-x,q.y-y)*S<4)block+=5;}
      const pref=Math.abs(Math.atan2(Math.sin(a-.65),Math.cos(a-.65)));
      let score=rough*3+block+pref*.35+(H.g.isWaterAt(x,y)?100:0);
      if(P.ray){
       const eye=P.camera.position.clone().set(x*S,P.groundAt(x,y)+1.6,y*S);
       const target=P.camera.position.clone().set(t.x*S,P.groundAt(t.x,t.y)+.8,t.y*S);
       const dir=target.clone().sub(eye),dist=dir.length();dir.normalize();
       P.ray.set(eye,dir);P.ray.near=.05;P.ray.far=dist-1.5;
       const hits=P.ray.intersectObjects(obstacles,false);
       if(hits.some(h=>h.object.visible))score+=20;
       P.ray.near=0;P.ray.far=Infinity;
      }
      if(!best||score<best.score)best={x,y,score,a};
    }
    o.x=best.x;o.y=best.y;
    P.aimAt(t.x,t.y,P.groundAt(t.x,t.y)+(tier===0?.45:tier===1?.95:1.25));
    if(P.el?.msg)P.el.msg.style.visibility='hidden';
    return best;}""",tier)
   pg.wait_for_timeout(1000)
   E("""(tier)=>{const P=__possess.cur,H=__game,t=H.g.towers.find(t=>t.data.id==='unsc_depot'),o=P.obj,S=H.g.map.mpp;
     const dx=t.x-o.x,dy=t.y-o.y,l=Math.hypot(dx,dy),off=.85/S;
     P.aimAt(t.x-dy/l*off,t.y+dx/l*off,P.groundAt(t.x,t.y)+(tier===0?.45:tier===1?.95:1.25));
     document.querySelectorAll('#possess-root .ps-help').forEach(el=>el.style.visibility='hidden');
   }""",tier)
   for _ in range(60):
    if E("""() => {const P=__possess.cur,c=P?.renderer?.domElement;if(!P||!c)return false;
       const exit=[...document.querySelectorAll('button')].find(b=>/Exit \\(Esc/.test(b.textContent||''));
       return !!(P.alive&&P.drawn&&c.isConnected&&exit&&exit.getBoundingClientRect().width>0);}"""): break
    pg.wait_for_timeout(500)
   E("""() => new Promise(r=>{let n=0;const f=()=>{if(++n>=4)r(true);else requestAnimationFrame(f)};requestAnimationFrame(f);setTimeout(()=>r(false),5000);})""")
   pg.wait_for_timeout(800)
   check(E("""() => {const P=__possess.cur,c=P?.renderer?.domElement;
      const exit=[...document.querySelectorAll('button')].find(b=>/Exit \\(Esc/.test(b.textContent||''));
      return !!(P&&P.alive&&P.worldReady&&P.curtainDone&&c&&c.isConnected&&exit&&exit.getBoundingClientRect().width>0);}"""),f'{mp}: tier {tier} first-person view active')
   path=os.path.join(OUT,f'{mp}_depot_t{tier}.png')
   try:
    pg.screenshot(path=path,timeout=45000,animations='disabled')
   except Exception as ex:
    print('   screenshot fallback:',str(ex).splitlines()[0],flush=True)
    data=E("""() => {const P=__possess.cur;P.renderer.render(P.scene,P.camera);return P.renderer.domElement.toDataURL('image/png');}""")
    open(path,'wb').write(base64.b64decode(data.split(',')[1]))
  ctx.close()
 b.close()
print('GLB responses',json.dumps(responses))
check(len(responses)>0 and all(s==200 for s,_ in responses),'all requested depot GLBs returned HTTP 200')
check(not errors,f'no console errors {errors[:5]}')
print('FAILS',len(fails))
sys.exit(1 if fails else 0)
