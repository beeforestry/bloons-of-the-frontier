// t277: the main menu as a game's title screen. The picture (art_src/menu) is alive: the sea rolls, clouds drift, grass bends, a storm flickers far off.
// Balloons come in from the sea; tap one and it pops, and now and then the monkey on the rock gets one with a dart.
// A title comes first ("Tap to start", once per visit), which is also the tap that lets the music play.
// Everything stands still, and nothing is missing, without WebGL or when the system asks for less motion. It all stops when a match starts.
import './menu.css';
import { Sfx } from '../audio/Sfx';

/** The game's own sound board, shared with the match (main.ts) so a phone opens only one. */
export const menuSfx = new Sfx();
const SEEN = 'bof.title', $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const VERT = 'attribute vec2 p; varying vec2 u; void main(){ u = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }';
/** flow.webp: red = sea, green = clouds, blue = grass. All places are fractions of the picture (1420 x 799 in art_src/menu/scene.py). */
const FRAG = `precision highp float; varying vec2 u; uniform sampler2D pic, flow; uniform float t, bolt; uniform vec2 at;
float h(float n){ return fract(sin(n*127.1)*43758.5453); }
float n1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(h(i),h(i+1.),f); }
float lamp(vec2 c, float r){ vec2 d=(u-c)*vec2(1.777,1.); return exp(-dot(d,d)/(r*r)); }
void main(){
  vec3 m = texture2D(flow,u).rgb; float near = smoothstep(.62,1.,u.y); vec2 q = u;
  q.x += m.r*(sin(u.y*mix(210.,70.,near)+t*1.5+sin(u.x*17.+t*.4)*1.6)*mix(.0006,.0024,near));
  q.y += m.r*(sin(u.x*46.+t*1.25+u.y*30.)*mix(.0005,.0034,near)+sin(u.x*19.-t*.8)*.0016*near);
  q.x += m.b*sin(t*1.5+u.x*26.+u.y*9.)*.0021*(.55+.45*sin(t*.37+u.x*5.));
  vec2 w = vec2(.020,-.0035)*m.g; float a=fract(t/22.), b=fract(t/22.+.5);
  vec3 c = mix(texture2D(pic,q-w*(a-.5)).rgb, texture2D(pic,q-w*(b-.5)).rgb, abs(2.*a-1.));
  c += c*vec3(1.,.55,.22)*lamp(vec2(.535,.335),.20)*(.10+.10*sin(t*.55)+.04*sin(t*1.7));
  float g = .5+.5*sin(t*2.1); g*=g; vec3 teal=vec3(.10,.62,.60);
  c += teal*(lamp(vec2(.8885,.176),.030)*(.25+.75*g)+lamp(vec2(.8395,.296),.026)*(.25+.75*(1.-g))+lamp(vec2(.9295,.296),.026)*(.25+.75*(1.-g)))*.75;
  float s = pow(max(0.,sin(t*.9)),18.); c += vec3(1.,.86,.62)*(lamp(vec2(.8165,.388),.011)*(.35+s)+lamp(vec2(.8165,.388),.05)*s*.45);
  float y = u.y, x = at.x+(n1(y*13.+at.y*91.)-.5)*.050+(n1(y*47.+at.y*37.)-.5)*.016, d = abs(u.x-x)*1.777, in_ = step(y,.618)*smoothstep(.10,.30,y);
  c += bolt*(vec3(.75,.88,1.)*in_*(exp(-d*900.)*.9+exp(-d*60.)*.14));
  vec2 e=(u-vec2(at.x,.30))*vec2(1.2,1.); c += c*vec3(.95,1.15,1.35)*bolt*1.5*exp(-dot(e,e)*9.)*(m.g+.25*m.r);
  c += (h(dot(u,vec2(311.7,917.3))+fract(t))-.5)*.022;
  gl_FragColor = vec4(c,1.);
}`;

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
  const U = (n: string) => gl.getUniformLocation(p, n); gl.uniform1i(U('pic'), 0); gl.uniform1i(U('flow'), 1); const uT = U('t'), uB = U('bolt'), uA = U('at'); let lost = false;
  c.addEventListener('webglcontextlost', () => { lost = true; c.remove(); });
  return { c, size() { const w = Math.min(1600, Math.round(c.clientWidth * Math.min(2, devicePixelRatio || 1))); if (w && w !== c.width) { c.width = w; c.height = Math.round(w * 900 / 1600); gl.viewport(0, 0, c.width, c.height); } },
    draw(t: number, bolt: number, x: number, seed: number) { if (lost) return; gl.uniform1f(uT, t); gl.uniform1f(uB, bolt); gl.uniform2f(uA, x, seed); gl.drawArrays(gl.TRIANGLES, 0, 3); },
    end() { c.remove(); gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
}

const loaded = (im: HTMLImageElement) => (im.complete && im.naturalWidth ? Promise.resolve() : im.decode());

/** Balloons over the bay: place in the picture (percent), size (percent of its height), which colour. */
function balloons(box: HTMLElement) {
  let n = 0;
  const add = (age = 0) => {
    const b = document.createElement('i'), far = Math.random(), s = 5 + far * far * 7, life = 26 + (1 - far) * 20; b.className = 'ms-bloon';
    b.style.cssText = `--s:${s.toFixed(1)}%;--c:${n++ % 5};--x:${(30 + Math.random() * 28).toFixed(1)}%;--dx:${(12 + Math.random() * 20).toFixed(1)}cqw;--life:${life.toFixed(1)}s;--age:${(-age * life).toFixed(1)}s;--sway:${(3.5 + Math.random() * 3).toFixed(1)}s;z-index:${Math.round(far * 9)}`;
    b.innerHTML = '<b></b>'; b.onanimationend = (e) => { if (e.target === b) b.remove(); }; b.onpointerdown = () => pop(b); box.append(b);
  };
  const pop = (b: HTMLElement, quiet = false) => { if (b.classList.contains('pop')) return; b.classList.add('pop'); if (!quiet) menuSfx.play('pop'); setTimeout(() => b.remove(), 420); };
  for (let i = 0; i < 7; i++) add(0.12 + i * 0.12);
  return { pop, tick() { if (box.childElementCount < 9) add(); }, any() { const v = Array.from(box.children).filter((b) => { const r = b.getBoundingClientRect(); return !b.classList.contains('pop') && r.left > 20 && r.right < innerWidth - 20 && r.top > 20 && r.bottom < innerHeight * 0.8; }) as HTMLElement[]; return v[Math.floor(Math.random() * v.length)]; } };
}

/** `direct`: somebody is on their way into a match or a room already; no title for them. */
export function startMenu(direct: boolean) {
  const menu = $('#menu'), scene = $('#menu-scene'), start = $<HTMLButtonElement>('#menu-start'); if (!menu || !scene || !start) return;
  const LS = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }; menuSfx.setVolume(Number(LS('bof.vol') ?? '0.35'));
  let seen = false; try { seen = !!sessionStorage.getItem(SEEN); } catch { /* private mode */ }
  const q = new URLSearchParams(location.search), world = scene.querySelector<HTMLElement>('.ms-world')!; let over = false; const off: (() => void)[] = [];
  const on = (t: EventTarget, n: string, f: (e: Event) => void, o?: AddEventListenerOptions | boolean) => { t.addEventListener(n, f, o); off.push(() => t.removeEventListener(n, f, o)); };

  // ---- the title, then the menu
  const open = (told = true) => {
    if (!menu.classList.contains('at-title')) return; try { sessionStorage.setItem(SEEN, '1'); } catch { /* */ }
    if (told) { menuSfx.unlock(); menuSfx.play('radioLock'); }
    menu.classList.remove('at-title', 'loading'); start.remove(); menu.classList.add('opening'); setTimeout(() => menu.classList.remove('opening'), 1500);
    if (told && matchMedia('(hover: hover)').matches) $(menu.querySelector('#btn-continue') ? '#btn-continue' : '#menu-defense')?.focus({ preventScroll: true });
  };
  menu.classList.remove('loading');
  // test drivers go straight to the menu (?title shows it to them too)
  if (!q.has('title') && (direct || seen || menu.dataset.screen !== 'home' || navigator.webdriver)) open(false);
  else {
    start.firstElementChild!.textContent = matchMedia('(pointer: coarse)').matches ? 'Tap to start' : 'Press any key'; start.onclick = () => open(); start.focus({ preventScroll: true });
    const key = (e: Event) => { const k = e as KeyboardEvent; if (k.repeat || k.ctrlKey || k.metaKey || k.altKey || /^(F\d+|Shift|Control|Alt|Meta|Tab)$/.test(k.key)) return; removeEventListener('keydown', key, true); if (menu.classList.contains('at-title')) { k.preventDefault(); k.stopPropagation(); open(); } };
    addEventListener('keydown', key, true); off.push(() => removeEventListener('keydown', key, true));
  }

  // ---- buttons answer
  on(menu, 'pointerdown', () => menuSfx.unlock()); on(menu, 'click', (e) => { if ((e.target as Element).closest?.('button:not(#menu-start), summary')) menuSfx.play('command'); });
  let last: Element | null = null; on(menu, 'pointerover', (e) => { if ((e as PointerEvent).pointerType !== 'mouse') return; const b = (e.target as Element).closest?.('button:not(:disabled):not(#menu-start)') ?? null; if (b && b !== last) menuSfx.play('tick'); last = b; });

  const end = () => { if (over) return; over = true; off.forEach((f) => f()); live?.end(); clearInterval(beat); scene.remove(); };
  const gone = new MutationObserver(() => { if (!menu.classList.contains('show')) { gone.disconnect(); end(); } }); gone.observe(menu, { attributes: true, attributeFilter: ['class'] });

  // ---- the picture moves
  let live: ReturnType<typeof living> = null, beat = 0; if (calm()) { scene.classList.add('still'); return; }
  const flock = balloons(scene.querySelector('.ms-bloons')!), monkey = scene.querySelector<HTMLElement>('.ms-monkey')!; let shots = 0;
  beat = window.setInterval(() => {
    if (document.hidden || over) return; flock.tick(); if (++shots % 3) return; const b = flock.any(); if (!b || monkey.getBoundingClientRect().width < 1) return;
    const a = monkey.getBoundingClientRect(), z = world.getBoundingClientRect(), r = (b.firstElementChild ?? b).getBoundingClientRect(), d = document.createElement('i'); d.className = 'ms-dart';
    const x0 = a.left + a.width * 0.35 - z.left, y0 = a.top + a.height * 0.2 - z.top, x1 = r.left + r.width / 2 - z.left, y1 = r.top + r.height * 0.45 - z.top, turn = Math.atan2(y1 - y0, x1 - x0); world.append(d); monkey.classList.remove('throw'); void monkey.offsetWidth; monkey.classList.add('throw');
    const fly = d.animate([{ transform: `translate(${x0}px,${y0}px) rotate(${turn}rad)` }, { transform: `translate(${x1}px,${y1}px) rotate(${turn}rad)` }], { duration: 380 + Math.hypot(x1 - x0, y1 - y0) * 0.35, easing: 'linear' }); fly.onfinish = () => { d.remove(); flock.pop(b, true); };
  }, 2300);
  on(window, 'pointermove', (e) => { const p = e as PointerEvent; if (p.pointerType !== 'mouse') return; scene.style.setProperty('--mx', (p.clientX / innerWidth - 0.5).toFixed(3)); scene.style.setProperty('--my', (p.clientY / innerHeight - 0.5).toFixed(3)); });
  const pic = scene.querySelector<HTMLImageElement>('.ms-pic')!, flow = new Image(); flow.src = pic.src.startsWith('data:') ? ((globalThis as { __BOTF_ASSETS?: Record<string, string> }).__BOTF_ASSETS?.['assets/menu/flow.webp'] ?? '') : pic.src.replace('scene.', 'flow.');
  void Promise.all([loaded(pic), loaded(flow)]).then(() => {
    if (over || !(live = living(pic, flow))) return; pic.after(live.c); live.size(); on(window, 'resize', () => live?.size());
    const t0 = performance.now(); let was = 0, flash = 4, x = 0.2, seed = 0.3, slow = 0;
    const loop = (now: number) => {
      if (over || !live) return; requestAnimationFrame(loop); if (now - was < 31 || document.hidden) return; const dt = was ? (now - was) / 1000 : 0.033; was = now; const t = (now - t0) / 1000;
      if (t > flash + 0.9) { flash = t + 9 + Math.random() * 9; x = 0.06 + Math.random() * 0.38; seed = Math.random(); }
      const f = t - flash, bolt = f < 0 ? 0 : Math.max(Math.exp(-f * 9), f > 0.22 ? 0.6 * Math.exp(-(f - 0.22) * 6) : 0); live.draw(t, bolt, x, seed);
      slow = dt > 0.075 ? slow + 1 : Math.max(0, slow - 1); if (slow > 25) { live.end(); live = null; } // a device that can't keep up gets the still picture back
    };
    requestAnimationFrame(loop);
  }).catch(() => { /* the still picture stays */ });
}
