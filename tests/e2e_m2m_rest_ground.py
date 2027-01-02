#!/usr/bin/env python3
"""Measure the lowest deformed foot vertex against the terrain for Group 4 bipeds."""
import argparse, json, os, sys
from playwright.sync_api import sync_playwright
from e2e_m2m_rest import serve_dist, wait_frames

def summarize(samples):
    longest = current = 0.0
    prev = 0.0
    for s in samples:
        dt = s['t'] - prev
        prev = s['t']
        if s['foot'] > 0.1:
            current += dt
            longest = max(longest, current)
        else:
            current = 0.0
    def rng(k):
        v = [s[k] for s in samples]
        return [round(min(v), 4), round(max(v), 4)]
    return dict(n=len(samples), seconds=round(samples[-1]['t'], 3), foot=rng('foot'),
                lowest=rng('lowest'), root=rng('root'), yOffset=rng('yOffset'),
                longestAbove=round(longest, 3), states=sorted(set(s['state'] for s in samples)),
                kinds=sorted(set(s['kind'] for s in samples)),
                scale=round(samples[0]['scale'], 3), bindMin=round(samples[0]['bindMin'], 4),
                distance=round(sum(s['moved'] for s in samples), 2))

def open_game(browser, base, mode, quality='low', errors=None):
    pg = browser.new_page(viewport={'width': 640, 'height': 400})
    if errors is not None:
        pg.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
        pg.on('console', lambda m: errors.append(f'console.error: {m.text}') if m.type == 'error' else None)
    sep = '&' if '?' in base else '?'
    query = f'{sep}map=morro&diff=medium&fpq={quality}'
    if mode == 'off':
        query += '&m2mrest=off'
    pg.goto(base + query, wait_until='domcontentloaded', timeout=60000)
    pg.wait_for_function('() => !!window.__game', timeout=30000)
    pg.evaluate("""() => {
      const H=window.__game; H.sandbox(); H.addCredits(99999);
      const pt=H.lanePoint(0,0.55); H.g.deployCd={};
      H.deploy('odst',pt.x,pt.y+52); H.selectSquad(H.g.squads.length-1);
    }""")
    pg.wait_for_selector('#sp-possess',timeout=10000)
    pg.click('#sp-possess')
    pg.wait_for_function('() => !!window.__possess?.cur?.curtainDone',timeout=45000)
    wait_frames(pg,5)
    pg.evaluate("() => { const me=window.__possess.cur.obj; if(me) me.hp=me.maxHp=999999; }")
    return pg

def spawn(pg,cid,mode):
    pg.evaluate("""(cid) => {
      const P=window.__possess.cur,g=P.g,path=g.paths[0];
      P.m2mGroundProbe=null;
      for(const old of g.enemies){old.hp=0;old.alive=false;}
      g.enemies.length=0;
      const e=g.spawnEnemy(cid,path.length*0.55-8,0,0,1);
      e.hp=e.maxHp=999999; e.speedK=0;
      if(cid==='mirror'){
        e.mir={pid:g.localPid,solid:true,met:true,stage:10,out:0,gap:0,look:1,run:0,hops:0,mine:true};
        g.mirrors.double=en=>en===e?P.obj:null;
        g.mirrors.still=()=>false;
        g.reduceFlash=true;
      }
      window.__groundE=e;
      P.m2mGroundProbe={e,speed:0,samples:[],lastX:e.x,lastY:e.y};
    }""",cid)
    pg.wait_for_function("""([cid,mode]) => {
      const q=window.__possess.cur.m2mGroundProbe;
      if(!q || !q.samples.length)return false;
      const s=q.samples[q.samples.length-1];
      return s.kind===(mode==='off'?'previous':'m2m');
    }""",arg=[cid,mode],timeout=30000)

def aim(pg):
    pg.evaluate("""() => {
      const P=window.__possess.cur,e=window.__groundE,S=0.125;
      const q=P.m2mGroundProbe,s=q&&q.samples[q.samples.length-1];
      const y=s?s.terrain+1.0:1;
      P.yaw=Math.atan2(-(e.x*S-P.camera.position.x),-(e.y*S-P.camera.position.z));
      P.pitch=Math.atan2(y-P.camera.position.y,Math.hypot(e.x*S-P.camera.position.x,e.y*S-P.camera.position.z));
    }""")

def run_mode(browser,base,mode,ids,errors,quality='low'):
    pg=open_game(browser,base,mode,quality,errors)
    out={}
    for cid in ids:
        spawn(pg,cid,mode)
        aim(pg)
        for state,speed in [('run',6.0),('walk',2.0),('idle',0.0)]:
            samples=pg.evaluate("""async ([state,speed]) => {
              const P=window.__possess.cur,e=window.__groundE;
              const frame=()=>new Promise(r=>requestAnimationFrame(r));
              const q=P.m2mGroundProbe;
              q.speed=speed;
              q.samples=[];
              const start=performance.now();
              // Warm up until the requested gait has settled.
              while(performance.now()-start<15000){
                await frame();
                const last=q.samples.slice(-5);
                if(q.samples.length && q.samples[q.samples.length-1].t>=0.6 &&
                   last.every(s=>s.kind==='previous'||s.state===state))break;
              }
              q.samples=[];
              const sampling=performance.now();
              while(performance.now()-sampling<120000){
                await frame();
                const s=q.samples[q.samples.length-1];
                if(s && s.t>=2.0 && q.samples.length>=8)break;
              }
              return q.samples.slice();
            }""",[state,speed])
            if not samples:
                raise AssertionError(f'No samples: {mode} {cid} {state}')
            sm=summarize(samples)
            print(mode,cid,state,json.dumps(sm),flush=True)
            out[f'{mode}/{cid}/{state}']=dict(summary=sm,samples=samples)
        pg.evaluate("() => { window.__possess.cur.m2mGroundProbe=null; }")
    pg.close()
    return out

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--url',default=None)
    ap.add_argument('--dist',default='dist')
    ap.add_argument('--out',default=None)
    ap.add_argument('--ids',default='rift_lancer,apiarist,mirror')
    ap.add_argument('--modes',default='on,off')
    ap.add_argument('--quality',default='low')
    ap.add_argument('--report-only',action='store_true')
    a=ap.parse_args()
    h=None
    base=a.url
    if not base:h,base=serve_dist(a.dist)
    errors=[]; result={}
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        # Run both modes sequentially here; each sample is a rendered frame.
        for mode in a.modes.split(','):
            result.update(run_mode(browser,base,mode,a.ids.split(','),errors,a.quality))
        browser.close()
    if h:h.shutdown()
    if a.out:
        os.makedirs(os.path.dirname(os.path.abspath(a.out)),exist_ok=True)
        with open(a.out,'w') as f:json.dump(result,f,indent=2)
    failures=[]
    for key,v in result.items():
        mode,cid,state=key.split('/')
        s=v['summary']
        if s['seconds']<2 or s['n']<8:failures.append(f'{key}: too few samples')
        if mode!='off':
            if s['kinds']!=['m2m'] or s['states']!=[state]:failures.append(f'{key}: unexpected state {s}')
            if s['longestAbove']>0.2:failures.append(f'{key}: floating for {s["longestAbove"]} s')
            if s['foot'][0]<-0.05:failures.append(f'{key}: sinking below terrain {s["foot"]}')
            if s['foot'][1]>0.05:failures.append(f'{key}: sole not in contact {s["foot"]}')
        elif s['kinds']!=['previous']:failures.append(f'{key}: previous animation expected')
    if errors:failures.extend(errors)
    if failures:
        print('ISSUES:',*failures,sep=chr(10))
        if not a.report_only:sys.exit(1)
    print('DONE: e2e_m2m_rest_ground')

if __name__=='__main__':main()
