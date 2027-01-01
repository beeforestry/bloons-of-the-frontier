// The black dragon over the bay in the main menu: it flies a real loop, small and far along the walls one way, near and banking on the way back. One small canvas that
// travels with it, so it costs little. Its shape is a light copy of the game's own dragon (art_src/menu/wyrm.py); the wing beat and the tail are those of src/fps/dragon3d.ts.
import { assetUrl } from '../assetUrl';
const VERT = `attribute vec3 p, n; attribute float a; attribute vec2 q; uniform mat3 m; uniform vec4 wing; uniform float k; varying vec2 u; varying vec3 N; varying float A, S;
mat2 R(float x){ float c=cos(x), s=sin(x); return mat2(c,s,-s,c); }
void main(){
  vec3 P=p*(32767./16000.), O=n; float sd=P.z<0.?-1.:1., s=abs(P.z)-.1; S=s;
  if(s>0.){ vec2 v=vec2(s,P.y-.42), w=vec2(O.z*sd,O.y), o=vec2(.32,.231); mat2 r=R(wing.y*smoothstep(.18,.52,s)); v=o+r*(v-o); w=r*w; r=R(wing.x*smoothstep(0.,.09,s)); v=r*v; w=r*w; P.z=sd*(v.x+.1); P.y=.42+v.y; O.z=w.x*sd; O.y=w.y; }
  float e=max(0.,-.12-P.x)*(1.-smoothstep(.16,.3,abs(P.z))*step(0.,P.y-.3)); P.z+=sin(wing.z-e*4.5)*e*e*.42+wing.w*e*e; P.y+=sin(wing.z*.7-e*3.5+1.)*e*e*.16;
  float h=max(0.,P.x-.42); P.z-=wing.w*h*h*.9;
  P=m*(P-vec3(0.,.42,0.)); N=m*O; u=q; A=a; gl_Position=vec4(P.xy*k,-P.z*.4,1.);
}`;
/** Lit like the picture: a low warm sun from the right, blue from the sky, light of the sea from below; the thin skin of the wings lets the sun through. */
const FRAG = `precision mediump float; uniform sampler2D t; uniform float far; varying vec2 u; varying vec3 N; varying float A, S;
void main(){
  vec3 c=pow(texture2D(t,u).rgb,vec3(2.2))*vec3(3.9,3.5,3.6), n=normalize(N)*(gl_FrontFacing?1.:-1.), L=normalize(vec3(.85,.5,.55)); float red=smoothstep(.3,.75,(c.r-max(c.g,c.b))/max(c.r,.02))*smoothstep(0.,.05,S), d=dot(n,L), o=A*A;
  vec3 l=vec3(2.1,1.62,1.1)*max(d,0.)*mix(.55,1.,A)+mix(vec3(.13,.24,.26),vec3(.52,.68,.86),n.y*.5+.5)*o+red*vec3(.9,.35,.2)*max(-d,0.);
  float g=pow(max(dot(n,normalize(L+vec3(0.,0.,1.))),0.),22.)*.22*A; gl_FragColor=vec4(pow(mix(c*l+g*vec3(1.,.85,.65),vec3(.62,.79,.82),far),vec3(.4545)),1.);
}`;
/** One wing beat at u; amp 0 = gliding (as beat() in src/fps/dragon3d.ts). */
function beat(u: number, amp: number) { const p = u % 1, a = (p < 0.42 ? (p / 0.42) * 0.5 : 0.5 + ((p - 0.42) / 0.58) * 0.5) * Math.PI * 2, c = Math.cos(a), l = Math.cos(a - 1.05); return { flap: amp * (c * 0.66 - 0.36) + (1 - amp) * 0.06, tip: amp * (l - c) * 0.5 - (1 - amp) * 0.1, lift: -Math.sin(a) * amp }; }
/** Seconds for one round, wing beats in it (a whole number, so the round closes without a jump). */
const LAP = 17, BEATS = 13, TAU = Math.PI * 2;

/** `box` is the place of the loop (.ms-drake): it fills it from side to side. Null when there is no WebGL. */
export async function dragon(box: HTMLElement) {
  const c = document.createElement('canvas'), gl = c.getContext('webgl', { alpha: true, antialias: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: !location.search.includes('live') }); if (!gl) return null;
  const im = new Image(); im.src = assetUrl('assets/menu/wyrm.webp'); const [b] = await Promise.all([fetch(assetUrl('assets/menu/wyrm.bin')).then((r) => { if (!r.ok) throw new Error('wyrm.bin'); return r.arrayBuffer(); }), im.decode()]), [np, ni] = new Uint32Array(b, 0, 2);
  const sh = (k: number, s: string) => { const o = gl.createShader(k)!; gl.shaderSource(o, s); gl.compileShader(o); return o; }, p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('[menu]', gl.getProgramInfoLog(p), gl.getError()); return null; } gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(b, 8, np * 14), gl.STATIC_DRAW); for (const [n, size, type, at] of [['p', 3, gl.SHORT, 0], ['n', 3, gl.BYTE, 6], ['a', 1, gl.UNSIGNED_BYTE, 9], ['q', 2, gl.UNSIGNED_SHORT, 10]] as const) { const l = gl.getAttribLocation(p, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, type, true, 14, at); }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(b, 8 + np * 14, ni * 2), gl.STATIC_DRAW); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0); const U = (n: string) => gl.getUniformLocation(p, n), uM = U('m'), uW = U('wing'), uK = U('k'), uF = U('far'), skip = Number(new URLSearchParams(location.search).get('lap')) || 0; let W = 0, H = 0, D = 0, lost = false; c.addEventListener('webglcontextlost', () => { lost = true; }); box.append(c);
  return {
    /** the middle of it, as fractions of the box */
    at: [0.5, 0.5] as [number, number],
    size() { W = box.clientWidth; H = box.clientHeight; D = Math.round(W * 0.42); const q = Math.min(560, Math.round(D * Math.min(2, devicePixelRatio || 1))); c.style.width = c.style.height = D + 'px'; if (q && q !== c.width) { c.width = c.height = q; gl.viewport(0, 0, q, q); } },
    draw(t: number) {
      if (lost || !W) return; const v = (t / LAP + skip) % 1, th = v * TAU, cs = Math.cos(th), sn = Math.sin(th); // 0 = right end, a quarter = nearest, heading left
      const near = 1 / (1.32 - 0.32 * sn), amp = 0.35 + 0.65 * (0.5 - 0.5 * Math.cos(th - 0.9)), w = beat(v * BEATS, amp), dz = 0.62; // it climbs on the way out and sails down on the way back
      // nose along the path, back tipped towards the middle of the round
      let f = [-sn, -0.2 * cs, cs * dz]; const fl = Math.hypot(f[0], f[1], f[2]); f = f.map((x) => x / fl); const il = Math.hypot(cs, sn * dz), bank = 0.42; let u = [-cs / il * bank, 1, -sn * dz / il * bank]; const fu = f[0] * u[0] + f[1] * u[1] + f[2] * u[2]; u = u.map((x, i) => x - f[i] * fu); const ul = Math.hypot(u[0], u[1], u[2]); u = u.map((x) => x / ul);
      const r = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]], e = 0.16, ce = Math.cos(e), se = Math.sin(e), look = (a: number[]) => [a[0], a[1] * ce + a[2] * se, a[2] * ce - a[1] * se]; // seen a little from below
      const x = 0.5 + cs * near * 0.5 * (1 - 0.30), y = 0.5 + sn * 0.30 - w.lift * 0.012; this.at = [x, y]; c.style.transform = `translate(${(x * W - D / 2).toFixed(1)}px, ${(y * H - D / 2).toFixed(1)}px)`;
      gl.uniformMatrix3fv(uM, false, [...look(f), ...look(u), ...look(r)]); gl.uniform4f(uW, w.flap, w.tip, v * TAU * 5, -0.22); gl.uniform1f(uK, near * 1.02); gl.uniform1f(uF, 0.05 + 0.13 * (0.5 - 0.5 * sn)); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.drawElements(gl.TRIANGLES, ni, gl.UNSIGNED_SHORT, 0);
    },
    end() { c.remove(); gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
}
