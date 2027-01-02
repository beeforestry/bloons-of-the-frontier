// t277, t281: the main menu as a game's title screen. The picture (art_src/menu) is alive: the sea glitters, clouds drift, the lantern flickers, the flamboyan
// sheds petals, and the monkey on the old wall keeps a red balloon on a string. Balloons come over the water; tap any of them and it pops (the monkey blows up a new one).
// A title comes first ("Tap to start", once per visit), which is also the tap that lets the music play; then the boards drop down on their ropes.
// Everything stands still, and nothing is missing, without WebGL or when the system asks for less motion. It all stops when a match starts.
import { battle } from './menuBattle';
import { dragon } from './menuDragon';
import './menu.css';
import { Sfx } from '../audio/Sfx';

/** The game's own sound board, shared with the match (main.ts) so a phone opens only one. */
export const menuSfx = new Sfx();
const SEEN = 'bof.title', $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const VERT = 'attribute vec2 p; varying vec2 u; void main(){ u = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }';
/** bay4_tide.webp: red = sea, green = sky. All places are fractions of the picture (art_src/menu/coast.py). */
const FRAG = `precision highp float; varying vec2 u; uniform sampler2D pic, flow; uniform float t;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y); }
void main(){
  vec3 m = texture2D(flow,u).rgb; float near = smoothstep(.69,1.,u.y); vec2 q = u;
  q.x += m.r*(sin(u.y*mix(520.,120.,near)+t*1.3+sin(u.x*21.+t*.5)*1.4)*mix(.0004,.0026,near)); q.y += m.r*sin(u.x*38.+t*1.1+u.y*60.)*mix(.0002,.0022,near);
  vec2 w = vec2(.022,0.)*m.g; float a=fract(t/46.), b=fract(t/46.+.5);
  vec3 c = mix(texture2D(pic,q-w*(a-.5)).rgb, texture2D(pic,q-w*(b-.5)).rgb, abs(2.*a-1.));
  vec2 s = vec2(u.x*mix(260.,70.,near), (u.y-.68)*mix(900.,210.,near)); float g = n2(s+vec2(t*.5,t*.9))*n2(s*1.7+vec2(-t*.8,t*.5)+9.); g = smoothstep(.50,.72,g);
  c += m.r*g*vec3(1.,.93,.78)*(.10+.34*smoothstep(.62,1.,u.x));
  vec2 d=(u-LAMP)*vec2(1.777,1.); float k=pow(max(0.,sin(t*.8)),14.); c += vec3(1.,.90,.66)*(exp(-dot(d,d)/(.010*.010))*(.3+k)+exp(-dot(d,d)/(.032*.032))*k*.35);
  gl_FragColor = vec4(c,1.);
}`.replace('LAMP', 'vec2(.2922,.3231)');

/** The living picture. Null when there is no WebGL: the still one under it stays. */
function living(pic: HTMLImageElement, flow: HTMLImageElement) {
  const c = document.createElement('canvas'); c.className = 'ms-live';
  const gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: !location.search.includes('live') }); if (!gl) return null;
  const sh = (k: number, s: string) => { const o = gl.createShader(k)!; gl.shaderSource(o, s); gl.compileShader(o); return o; }, p = gl.createProgram()!;
  gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('[menu]', gl.getProgramInfoLog(p)); return null; }
  gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'p'), 2, gl.FLOAT, false, 0, 0);
  [pic, flow].forEach((im, i) => {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  });
  const U = (n: string) => gl.getUniformLocation(p, n); gl.uniform1i(U('pic'), 0); gl.uniform1i(U('flow'), 1); const uT = U('t'); let lost = false;
  c.addEventListener('webglcontextlost', () => { lost = true; c.remove(); });
  return { c, size() { const w = Math.min(1600, Math.round(c.clientWidth * Math.min(2, devicePixelRatio || 1))); if (w && w !== c.width) { c.width = w; c.height = Math.round(w * 900 / 1600); gl.viewport(0, 0, c.width, c.height); } },
    draw(t: number) { if (lost) return; gl.uniform1f(uT, t); gl.drawArrays(gl.TRIANGLES, 0, 3); },
    end() { c.remove(); gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
}

const loaded = (im: HTMLImageElement) => (im.complete && im.naturalWidth ? Promise.resolve() : im.decode());

/** Balloons over the bay: place in the picture (percent), size (percent of its height), which colour. */
function balloons(box: HTMLElement) {
  let n = 0;
  const add = (age = 0) => {
    const b = document.createElement('i'), far = Math.random(), s = 4 + far * far * 6, life = 26 + (1 - far) * 20; b.className = 'ms-bloon';
    b.style.cssText = `--s:${s.toFixed(1)}%;--c:${n++ % 5};--x:${(38 + Math.random() * 26).toFixed(1)}%;--dx:${(8 + Math.random() * 20).toFixed(1)}cqw;--life:${life.toFixed(1)}s;--age:${(-age * life).toFixed(1)}s;--sway:${(3.5 + Math.random() * 3).toFixed(1)}s;z-index:${Math.round(far * 9)}`;
    b.innerHTML = '<b></b>'; b.onanimationend = (e) => { if (e.target === b) b.remove(); }; b.onpointerdown = () => pop(b); box.append(b);
  };
  const pop = (b: HTMLElement, quiet = false) => { if (b.classList.contains('pop')) return; b.classList.add('pop'); if (!quiet) menuSfx.play('pop'); setTimeout(() => b.remove(), 420); };
  for (let i = 0; i < 2; i++) add(0.15 + i * 0.4);
  return { pop, tick() { if (box.childElementCount < 3) add(); } };
}

/** `direct`: somebody is on their way into a match or a room already; no title for them. */
export function startMenu(direct: boolean) {
  const menu = $('#menu'), scene = $('#menu-scene'), start = $<HTMLButtonElement>('#menu-start'); if (!menu || !scene || !start) return;
  const LS = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }; menuSfx.setVolume(Number(LS('bof.vol') ?? '0.35'));
  let seen = false; try { seen = !!sessionStorage.getItem(SEEN); } catch { /* private mode */ }
  const q = new URLSearchParams(location.search); let over = false; const off: (() => void)[] = [];
  const on = (t: EventTarget, n: string, f: (e: Event) => void, o?: AddEventListenerOptions | boolean) => { t.addEventListener(n, f, o); off.push(() => t.removeEventListener(n, f, o)); };

  // ---- the title, then the menu
  const open = (told = true, key = false) => {
    if (!menu.classList.contains('at-title')) return; try { sessionStorage.setItem(SEEN, '1'); } catch { /* */ }
    if (told) { menuSfx.unlock(); menuSfx.play('radioLock'); }
    menu.classList.remove('at-title', 'loading'); start.remove(); menu.classList.add('opening'); setTimeout(() => menu.classList.remove('opening'), 1500);
    if (key) $(menu.querySelector('#btn-continue') ? '#btn-continue' : '#menu-defense')?.focus({ preventScroll: true });
  };
  menu.classList.remove('loading');
  // test drivers go straight to the menu (?title shows it to them too)
  if (!q.has('title') && (direct || seen || menu.dataset.screen !== 'home' || navigator.webdriver)) open(false);
  else {
    start.firstElementChild!.textContent = matchMedia('(pointer: coarse)').matches ? 'Tap to start' : 'Press any key'; start.onclick = () => open(); start.focus({ preventScroll: true });
    const key = (e: Event) => { const k = e as KeyboardEvent; if (k.repeat || k.ctrlKey || k.metaKey || k.altKey || /^(F\d+|Shift|Control|Alt|Meta|Tab)$/.test(k.key)) return; removeEventListener('keydown', key, true); if (menu.classList.contains('at-title')) { k.preventDefault(); k.stopPropagation(); open(true, true); } };
    addEventListener('keydown', key, true); off.push(() => removeEventListener('keydown', key, true));
  }

  // ---- buttons answer
  on(menu, 'pointerdown', () => menuSfx.unlock()); on(menu, 'click', (e) => { if ((e.target as Element).closest?.('button:not(#menu-start), summary')) menuSfx.play('command'); });
  let last: Element | null = null; on(menu, 'pointerover', (e) => { if ((e as PointerEvent).pointerType !== 'mouse') return; const b = (e.target as Element).closest?.('button:not(:disabled):not(#menu-start)') ?? null; if (b && b !== last) menuSfx.play('tick'); last = b; });

  const end = () => { if (over) return; over = true; off.forEach((f) => f()); live?.end(); war?.end(); wyrm?.end(); clearInterval(beat); scene.remove(); };
  const gone = new MutationObserver(() => { if (!menu.classList.contains('show')) { gone.disconnect(); end(); } }); gone.observe(menu, { attributes: true, attributeFilter: ['class'] });

  // ---- the picture moves
  let live: ReturnType<typeof living> = null, war: ReturnType<typeof battle> | null = null, wyrm: Awaited<ReturnType<typeof dragon>> = null, beat = 0; const sky = scene.querySelector<HTMLElement>('.ms-drake')!, flat = () => sky.classList.add('flat'); if (calm()) { scene.classList.add('still'); flat(); return; }
  const flock = balloons(scene.querySelector('.ms-bloons')!), own = scene.querySelector<HTMLElement>('.ms-own')!; beat = window.setInterval(() => { if (!document.hidden && !over) flock.tick(); }, 2300);
  on(own.firstElementChild!, 'pointerdown', () => { if (own.classList.contains('pop')) return; own.classList.add('pop'); menuSfx.play('pop'); setTimeout(() => own.classList.remove('pop'), 1600); });
  for (let i = 0; i < 5; i++) { const p = document.createElement('i'), t = 13 + Math.random() * 9; p.className = 'ms-petal'; p.style.cssText = `--x:${(Math.random() * 38).toFixed(1)}vw;--y:${(4 + Math.random() * 18).toFixed(1)}vh;--s:${(9 + Math.random() * 7).toFixed(1)}px;--t:${t.toFixed(1)}s;--d:${(-Math.random() * t).toFixed(1)}s`; scene.append(p); }
  on(window, 'pointermove', (e) => { const p = e as PointerEvent; if (p.pointerType !== 'mouse') return; scene.style.setProperty('--mx', (p.clientX / innerWidth - 0.5).toFixed(3)); scene.style.setProperty('--my', (p.clientY / innerHeight - 0.5).toFixed(3)); });
  const pic = scene.querySelector<HTMLImageElement>('.ms-pic')!, flow = new Image(); flow.src = pic.src.startsWith('data:') ? ((globalThis as { __BOTF_ASSETS?: Record<string, string> }).__BOTF_ASSETS?.['assets/menu/bay4_tide.webp'] ?? '') : pic.src.replace('bay4.', 'bay4_tide.');
  const tank = scene.querySelector<HTMLElement>('.ms-tank')!;
  void Promise.all([loaded(pic), loaded(flow)]).then(() => {
    if (over) return; live = living(pic, flow); if (live) pic.after(live.c);
    const at = (el: HTMLElement, fx: number, fy: number) => (): [number, number] | null => { const r = el.getBoundingClientRect(), v = pic.getBoundingClientRect(); return r.width && v.width ? [(r.left + r.width * fx - v.left) / v.width, (r.top + r.height * fy - v.top) / v.height] : null; };
    war = battle(at(tank, .40, .10), () => wyrm && at(sky, ...wyrm.at)());
    scene.querySelector('.ms-bloons')!.before(war.c); const size = () => { live?.size(); war?.size(); wyrm?.size(); }; size(); on(window, 'resize', size);
    const t0 = performance.now(); let was = 0, slow = 0;
    const loop = (now: number) => {
      if (over || !(live || war || wyrm)) return; requestAnimationFrame(loop); if (document.hidden) return; if (menu.dataset.screen === 'home') wyrm?.draw((now - t0) / 1000); if (now - was < 31) return; const dt = was ? (now - was) / 1000 : 0.033; was = now; const t = (now - t0) / 1000;
      live?.draw(t); if (menu.dataset.screen === 'home') war?.draw(dt);
      slow = dt > 0.075 ? slow + 1 : Math.max(0, slow - 1); if (slow > 25) { slow = 0; if (live) { live.end(); live = null; } else if (war) { war.end(); war = null; } else { wyrm?.end(); wyrm = null; flat(); } } // a device that can't keep up gets the still picture back, then a quiet fort, then a dragon that only hovers
    };
    requestAnimationFrame(loop); dragon(sky).catch(() => null).then((d) => { if (!d) flat(); else if (over) d.end(); else { wyrm = d; d.size(); if (!live && !war) requestAnimationFrame(loop); } });
  }).catch(() => { /* the still picture stays */ });
}
