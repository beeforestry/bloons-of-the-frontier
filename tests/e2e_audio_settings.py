"""Recorded song and separate persistent music / sound-effects volumes.
Usage: /workspace/.venv-pw/bin/python tests/e2e_audio_settings.py --url URL [--shots DIR]
"""
import argparse, os
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--url', required=True)
ap.add_argument('--shots', default='/workspace/bof_shots/2027-01-02/audio')
args = ap.parse_args()
URL = args.url.split('?')[0]
if not URL.endswith('/') and not URL.endswith('.html'): URL += '/'
BASE = URL.rsplit('/', 1)[0] + '/'
SONG = BASE + 'assets/music/sebastian-song.mp3'
os.makedirs(args.shots, exist_ok=True)
fails, errors = [], []

def check(ok, msg):
    print(('  ok  ' if ok else '  FAIL ') + msg, flush=True)
    if not ok: fails.append(msg)

INIT = r"""
localStorage.setItem('bof.tutorialDone','1');
(() => {
 const T = window.__audioTest = {gains:[], media:[], links:[]};
 const createGain=BaseAudioContext.prototype.createGain;
 BaseAudioContext.prototype.createGain=function(...a){const g=createGain.apply(this,a);T.gains.push(g);return g;};
 const connect=AudioNode.prototype.connect;
 AudioNode.prototype.connect=function(dest,...rest){
   if(dest instanceof AudioNode)T.links.push([this,dest]);
   return connect.call(this,dest,...rest);
 };
 const NativeAudio=window.Audio;
 window.Audio=function(...a){const el=new NativeAudio(...a);T.media.push(el);return el;};
 window.Audio.prototype=NativeAudio.prototype;
 const createMedia=AudioContext.prototype.createMediaElementSource;
 AudioContext.prototype.createMediaElementSource=function(el){const s=createMedia.call(this,el);T.mediaSource=s;return s;};
 T.music=()=>{
   const seen=new Set(),q=[T.mediaSource];let last=null;
   while(q.length){const n=q.shift();if(!n||seen.has(n))continue;seen.add(n);
     if(n instanceof GainNode)last=n;
     for(const [a,b] of T.links)if(a===n)q.push(b);
   }return last;
 };
 T.product=()=>{let n=T.mediaSource,p=1,found=false;const seen=new Set();while(n&&!seen.has(n)){seen.add(n);if(n instanceof GainNode){p*=n.gain.value;found=true;}const l=T.links.find(([a])=>a===n);n=l&&l[1];}return found?p:null;};
 T.sfx=()=>{
   const link=T.links.find(([a,b])=>a instanceof GainNode && b instanceof DynamicsCompressorNode && b.threshold.value===-2 && b.ratio.value===20);
   return link&&link[0];
 };
 T.songGain=()=>{const l=T.links.find(([a])=>a===T.mediaSource);return l?l[1].gain.value:1;};
 T.now=()=>({music:T.product()===null?null:T.product()/T.songGain(),sfx:T.sfx()?.gain.value??null});
 T.band=()=>T.links.filter(([a])=>a instanceof AudioBufferSourceNode && T.mediaSource && a.context===T.mediaSource.context).length;
})();
"""

with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/google-chrome',headless=True,
   args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
 def context(**kw):
   c=b.new_context(**kw);c.add_init_script(INIT);return c
 def page(c):
   pg=c.new_page();pg.on('pageerror',lambda e:errors.append(str(e)));pg.set_default_timeout(30000);return pg
 def load(pg):
   pg.goto(URL,timeout=60000);pg.wait_for_selector('#menu-defense:not([disabled])',timeout=60000)
 def values(pg):
   return pg.evaluate("() => ['music','sfx'].map(k=>document.querySelector('#audio-'+k)?.value)")
 def setv(pg,k,v):
   pg.locator('#audio-'+k).fill(str(v));pg.wait_for_timeout(450)
 def gains(pg):return pg.evaluate('__audioTest.now()')
 def shot(pg,name):pg.screenshot(path=os.path.join(args.shots,name+'.png'))
 def near(a,b,tol=.025):return a is not None and b is not None and abs(a-b)<tol

 c=context(viewport={'width':1280,'height':800});pg=page(c);requests=[]
 pg.on('request',lambda r:requests.append(r.url) if 'sebastian-song.mp3' in r.url else None)
 load(pg);pg.wait_for_timeout(800)
 check(not requests,'song is not downloaded before the first interaction')
 shot(pg,'main_menu')
 pg.click('#btn-menu-music');pg.wait_for_selector('#audio-menu')
 pg.wait_for_function("() => __audioTest.media[0] && !__audioTest.media[0].paused && __audioTest.media[0].currentTime>0.2")
 check(bool(requests),'song streams after the first interaction')
 decoded=pg.evaluate("""async url => {
   const r=await fetch(url),bytes=await r.arrayBuffer(),size=bytes.byteLength;
   const c=new OfflineAudioContext(2,1,22050),a=await c.decodeAudioData(bytes);let peak=0;
   const d=a.getChannelData(0);for(let i=0;i<d.length;i++)peak=Math.max(peak,Math.abs(d[i]));
   return {status:r.status,duration:a.duration,peak,bytes:size};
 }""",SONG)
 # Streaming media can leave a cached partial response in the browser; request the full file independently as well.
 full=c.request.get(SONG)
 check(full.status==200 and len(full.body())==decoded['bytes'] and decoded['status'] in (200,206) and decoded['duration']>170 and decoded['peak']>.01,
       f'song loads and decodes: HTTP {full.status}, {decoded}')
 for k,label in [('music','Music volume'),('sfx','Sound effects volume')]:
   sl=pg.get_by_role('slider',name=label)
   check(sl.is_visible() and sl.get_attribute('min')=='0' and sl.get_attribute('max')=='100',f'main menu {label} slider 0–100')
 check(values(pg)==['35','35'],f'default volumes preserved {values(pg)}')
 shot(pg,'settings')
 pg.wait_for_timeout(1000)
 g0=gains(pg);setv(pg,'music',80);g1=gains(pg)
 check(near(g1['music'],.93*.8) and near(g1['sfx'],g0['sfx'],.01),f'music slider changes only music bus: {g0} -> {g1}')
 setv(pg,'sfx',20);g2=gains(pg)
 check(near(g2['sfx'],.2,.01) and near(g2['music'],g1['music']),f'sound effects slider changes only effects bus: {g1} -> {g2}')
 setv(pg,'music',0);g3=gains(pg)
 check(near(g3['music'],0,.001) and near(g3['sfx'],.2,.01) and pg.evaluate('__audioTest.media[0].paused'),f'music muted independently: {g3}')
 setv(pg,'music',65);setv(pg,'sfx',0);g4=gains(pg)
 check(near(g4['sfx'],0,.001) and g4['music']>.5 and not pg.evaluate('__audioTest.media[0].paused'),f'sound effects muted independently; music resumes: {g4}')
 setv(pg,'sfx',25)

 # Seek close to the end so the browser emits the actual ended event.
 pg.evaluate("() => {const a=__audioTest.media[0];a.currentTime=a.duration-.4;}")
 pg.wait_for_function("__audioTest.band()>0",timeout=20000)
 band=pg.evaluate("({paused:__audioTest.media[0].paused,state:__audioTest.mediaSource.context.state,buffers:__audioTest.band()})")
 check(band['paused'] and band['state']=='running' and band['buffers']>0,f'song ends and original instrumental starts: {band}')

 setv(pg,'music',42);setv(pg,'sfx',67)
 pg.keyboard.press('Escape')
 check(pg.locator('#audio-menu').count()==0,'Escape closes audio settings')
 pg.reload();pg.wait_for_selector('#menu-defense:not([disabled])');pg.click('#btn-menu-music')
 check(values(pg)==['42','67'],f'both sliders persist after reload {values(pg)}')
 pg.wait_for_timeout(1800);gr=gains(pg)
 check(near(gr['music'],.93*.42) and near(gr['sfx'],.67,.01),f'restored values drive actual audio buses: {gr}')
 setv(pg,'music',0);setv(pg,'sfx',0)
 pg.reload();pg.wait_for_selector('#menu-defense:not([disabled])');pg.click('#btn-menu-music')
 check(values(pg)==['0','0'],f'muted values persist after reload {values(pg)}')
 setv(pg,'music',50);setv(pg,'sfx',50);pg.click('#audio-close')

 # Tactical pause menu.
 pg.goto(BASE+'?map=morro&diff=medium&fpq=low',timeout=60000)
 pg.wait_for_function('window.__game && window.__game.g',timeout=60000)
 pg.mouse.click(5,300)
 pg.evaluate("__game.g.paused=true");pg.wait_for_selector('#pause-menu',state='visible')
 pg.click('#pm-audio');pg.wait_for_selector('#audio-menu')
 check(values(pg)==['50','50'],f'tactical pause menu shares settings {values(pg)}')
 setv(pg,'music',30);setv(pg,'sfx',60);pg.wait_for_timeout(1000);gp=gains(pg)
 check(near(gp['sfx'],.6,.01) and gp['music'] is not None and 0<gp['music']<.93*.30+.01,f'pause menu changes live audio: {gp}')
 pg.keyboard.press('Escape')
 check(pg.locator('#audio-menu').count()==0 and pg.locator('#pause-menu').is_visible(),'closing audio settings returns to pause menu')
 pg.evaluate("__game.g.paused=false")

 # First-person pause menu.
 pg.evaluate("""() => {
   const H=__game;H.sandbox();H.addCredits(90000);H.g.deployCd={};
   const pt=H.lanePoint(0,.5);H.deploy('odst',pt.x,pt.y+70);H.selectSquad(H.g.squads.length-1);
 }""")
 pg.wait_for_selector('#sp-possess');pg.click('#sp-possess')
 pg.wait_for_function('window.__possess && window.__possess.cur && window.__possess.cur.scene',timeout=60000)
 pg.wait_for_timeout(1500)
 pg.evaluate("() => {document.exitPointerLock?.();__possess.cur.setPause(true);}")
 pg.wait_for_selector('#ps-pause-ov',state='visible');pg.click('#ps-audio');pg.wait_for_selector('#audio-menu')
 check(values(pg)==['30','60'],f'first-person pause menu shares settings {values(pg)}')
 setv(pg,'music',15);setv(pg,'sfx',80)
 check(near(gains(pg)['sfx'],.8,.01),f'first-person slider changes effects bus: {gains(pg)}')
 c.close()

 for name,vp in [('mobile',{'width':390,'height':844}),('landscape',{'width':844,'height':390})]:
   mc=context(viewport=vp,is_mobile=True,has_touch=True,device_scale_factor=1)
   mp=page(mc);load(mp);shot(mp,name+'_menu')
   mp.tap('#btn-menu-music');mp.wait_for_selector('#audio-menu')
   box=mp.locator('#audio-music').bounding_box()
   mp.touchscreen.tap(box['x']+box['width']*.75,box['y']+box['height']/2);mp.wait_for_timeout(500)
   touched=int(mp.locator('#audio-music').input_value())
   check(55<=touched<=90,f'{name}: touching music slider changes it to {touched}')
   setv(mp,'sfx',0);shot(mp,name+'_settings')
   bounds=mp.evaluate("""() => {const r=document.querySelector('#audio-menu .audio-card').getBoundingClientRect();
     return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,w:innerWidth,h:innerHeight};}""")
   check(bounds['left']>=0 and bounds['top']>=0 and bounds['right']<=bounds['w'] and bounds['bottom']<=bounds['h'],f'{name}: dialog fits {bounds}')
   mp.tap('#audio-close')
   mp.reload();mp.wait_for_selector('#menu-defense:not([disabled])');mp.tap('#btn-menu-music')
   check(values(mp)==[str(touched),'0'],f'{name}: values persist after reload {values(mp)}')
   mp.tap('#audio-close')
   mp.goto(BASE+'?map=morro&diff=medium&fpq=low',timeout=60000)
   mp.wait_for_function('window.__game && window.__game.g',timeout=60000)
   mp.evaluate('__game.g.paused=true');mp.wait_for_selector('#pause-menu',state='visible')
   mp.locator('#pm-audio').scroll_into_view_if_needed();mp.tap('#pm-audio')
   setv(mp,'music',22);setv(mp,'sfx',33)
   check(mp.evaluate("[localStorage.getItem('bof.musicVolume'),localStorage.getItem('bof.sfxVolume')]")==['22','33'],f'{name}: pause menu saves both volumes')
   mc.close()

 # Existing players keep their previous shared volume; a missing recording falls back.
 lc=context(viewport={'width':1280,'height':800})
 lc.add_init_script("localStorage.setItem('bof.vol','0.7')")
 lp=page(lc);lp.route('**/sebastian-song.mp3',lambda route:route.fulfill(status=404,body='missing'))
 load(lp);lp.click('#btn-menu-music')
 check(values(lp)==['70','70'],f'previous shared volume migrates to both sliders {values(lp)}')
 lp.wait_for_function("__audioTest.band()>0",timeout=20000)
 check(True,'missing song falls back to original instrumental')
 lc.close()
 check(not errors,f'no page errors: {errors[:5]}')
 b.close()
print('FAILS:',fails if fails else 'none')
raise SystemExit(1 if fails else 0)
