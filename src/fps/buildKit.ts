// t213: the parts kit for the base buildings (buildings3d.ts): armoured lofts, sandbag walls, trusses, fences, signs, and the
// surfaces they wear. Everything is made here in code (panel, burlap, chain-link and sign textures) plus the repo's CC0 concrete / rust.
// Metres, y up, front = +Z (the building's door on the 2D map). Parts merge into one mesh per surface.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assetUrl } from '../assetUrl';
import { matQuality } from './mats';

export type V3 = [number, number, number];
export type Surf = 'hull' | 'conc' | 'pale' | 'dark' | 'rust' | 'cor' | 'bag' | 'glow' | 'sign' | 'link';
/** Metres one texture tile covers. */
const TILE: Record<Surf, number> = { hull: 3.2, conc: 2.2, pale: 3, dark: 1, rust: 1.6, cor: 1.5, bag: 0.55, glow: 1, sign: 1, link: 0.15 };
/** Lift for source photos that are darker than the thing they stand for. */
const GAIN: Partial<Record<Surf, number>> = { cor: 1.9, conc: 1.2 };
/** Low quality has no environment light: lift the paint by as much as the sky gives it on medium. */
const LOW = 2.2;

// ---------------------------------------------------------------------------------------------- textures
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
/** Tiling value noise, `n` cells across. */
function noise(n: number, seed: number) {
  const r = rng(seed), g = Float32Array.from({ length: n * n }, r), s = (t: number) => t * t * (3 - 2 * t);
  return (u: number, v: number) => { const x = (((u % 1) + 1) % 1) * n, y = (((v % 1) + 1) % 1) * n, i = x | 0, j = y | 0, a = s(x - i), b = s(y - j), i1 = (i + 1) % n, j1 = (j + 1) % n;
    return (g[j * n + i] * (1 - a) + g[j * n + i1] * a) * (1 - b) + (g[j1 * n + i] * (1 - a) + g[j1 * n + i1] * a) * b; };
}
function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texOf(c: HTMLCanvasElement, srgb: boolean) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
function normalTex(H: Float32Array, N: number, k: number) {
  const c = canvas(N, N), x = c.getContext('2d')!, d = x.createImageData(N, N), a = d.data;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const dx = (H[j * N + ((i + N - 1) % N)] - H[j * N + ((i + 1) % N)]) * k, dy = (H[((j + 1) % N) * N + i] - H[((j + N - 1) % N) * N + i]) * k, l = Math.hypot(dx, dy, 1), o = (j * N + i) * 4;
    a[o] = (dx / l * 0.5 + 0.5) * 255; a[o + 1] = (dy / l * 0.5 + 0.5) * 255; a[o + 2] = (1 / l * 0.5 + 0.5) * 255; a[o + 3] = 255;
  }
  x.putImageData(d, 0, 0); return texOf(c, false);
}
interface Maps { map: THREE.Texture; normal?: THREE.Texture; rough?: THREE.Texture }
/** Armour plating: panels of different sizes with grooves, rivets, hatches and louvres; worn bright along the edges, grime running down. */
function hullMaps(q: number): Maps {
  const N = q >= 2 ? 1024 : 512, r = rng(4177), n1 = noise(7, 11), n2 = noise(31, 12), n3 = noise(97, 13), st = noise(64, 14);
  interface P { x0: number; y0: number; x1: number; y1: number; tone: number; up: number; kind: number }
  const rows = [0, 0.17, 0.4, 0.55, 0.8, 1], panels: P[][] = [];
  for (let k = 0; k < rows.length - 1; k++) { const o = r(), row: P[] = []; let u = 0; while (u < 1) { let w = 0.14 + r() * 0.24; if (1 - u - w < 0.13) w = 1 - u; row.push({ x0: u + o, x1: u + w + o, y0: rows[k], y1: rows[k + 1], tone: 0.84 + r() * 0.26, up: r() < 0.4 ? 0.35 : 0, kind: r() < 0.16 ? 1 : r() < 0.22 ? 2 : 0 }); u += w; } panels.push(row); }
  const cv = canvas(N, N), cx = cv.getContext('2d')!, im = cx.createImageData(N, N), px = im.data, H = new Float32Array(N * N);
  const rv = canvas(N, N), rx = rv.getContext('2d')!, rm = rx.createImageData(N, N), rp = rm.data;
  const G = 0.0035, sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0; j < N; j++) {
    const v = (j + 0.5) / N; let k = 0; while (v >= rows[k + 1]) k++; const row = panels[k], o0 = row[0].x0;
    for (let i = 0; i < N; i++) {
      const u0 = (i + 0.5) / N, u = u0 < o0 - Math.floor(o0) ? u0 + 1 : u0, uu = u + Math.floor(o0); let p = row[0]; for (const q2 of row) if (uu >= q2.x0) p = q2;
      const du = Math.min(uu - p.x0, p.x1 - uu), dv = Math.min(v - p.y0, p.y1 - v), e = Math.min(du, dv);
      const a = n1(u0, v), b = n2(u0, v), c = n3(u0, v); let tone = p.tone * (0.86 + 0.2 * a + 0.1 * b + 0.07 * c), h = 0.6 + p.up, ro = 0.62 + 0.18 * a;
      // louvres / a bolted hatch inside some panels
      if (p.kind === 1 && e > 0.022) { const w = ((v - p.y0) * 62) % 1; h += w < 0.55 ? 0.35 * w : -0.25; tone *= w < 0.55 ? 0.85 + 0.3 * w : 0.42; }
      if (p.kind === 2 && e > 0.02 && e < 0.0235) { h -= 0.45; tone *= 0.5; }
      // rivets near the corners and along the long edges
      const ru = Math.abs(((uu - p.x0) * 26) % 1 - 0.5) / 26, rvv = Math.abs(dv - 0.0125), rd = Math.hypot(ru, rvv); if (rd < 0.0032 && du > 0.01) { h += 0.5 * (1 - rd / 0.0032); tone *= 1.14; }
      const wear = sm(0.012, G, e) * sm(0.42, 0.7, b * 0.6 + c * 0.5); // paint rubbed off along the plate edges
      tone *= 1 + 0.75 * wear; ro -= 0.25 * wear;
      const groove = sm(G, G * 0.35, e); h = h * (1 - groove); tone *= 1 - 0.72 * groove;
      const run = sm(0.55, 0.95, st(u0, v * 0.03 + k * 0.37)) * sm(0.0, 0.03, v - p.y0) * sm(p.y1 - p.y0, 0, v - p.y0); tone *= 1 - 0.24 * run; ro += 0.12 * run; // rain streaks under each seam
      const rust = sm(0.66, 0.86, n2(u0 + 0.37, v * 0.6)) * sm(0.02, 0.004, e) * 0.6;
      const x = (j * N + i) * 4, t = Math.min(1.6, tone) * 168; px[x] = Math.min(255, t * (0.97 + 0.14 * rust)); px[x + 1] = Math.min(255, t * (0.99 - 0.2 * rust)); px[x + 2] = Math.min(255, t * (0.97 - 0.42 * rust)); px[x + 3] = 255;
      rp[x] = 0; rp[x + 1] = Math.max(0.3, Math.min(1, ro + 0.3 * rust)) * 255; rp[x + 2] = 0; rp[x + 3] = 255; H[j * N + i] = h + 0.03 * c;
    }
  }
  cx.putImageData(im, 0, 0); if (q < 1) return { map: texOf(cv, true) };
  rx.putImageData(rm, 0, 0); return { map: texOf(cv, true), normal: normalTex(H, N, N / 512 * 1.5), rough: texOf(rv, false) };
}
/** Burlap: a coarse weave with creases (sandbags, and tinted olive the tarps). */
function burlapMaps(q: number): Maps {
  const N = 256, n1 = noise(5, 21), n2 = noise(17, 22), n3 = noise(128, 23), cv = canvas(N, N), cx = cv.getContext('2d')!, im = cx.createImageData(N, N), px = im.data, H = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, w = Math.sin(u * Math.PI * 2 * 38), y = Math.sin(v * Math.PI * 2 * 38), weave = ((i * 38 / N * 2 | 0) + (j * 38 / N * 2 | 0)) % 2 ? Math.abs(w) : Math.abs(y), a = n1(u, v), b = n2(u, v), c = n3(u, v);
    const t = (0.66 + 0.16 * weave + 0.2 * a + 0.12 * b + 0.12 * c) * 205, o = (j * N + i) * 4; px[o] = Math.min(255, t); px[o + 1] = Math.min(255, t * 0.965); px[o + 2] = Math.min(255, t * 0.88); px[o + 3] = 255; H[j * N + i] = weave * 0.5 + b * 2.2 + a * 2.5;
  }
  cx.putImageData(im, 0, 0); return { map: texOf(cv, true), ...(q >= 1 ? { normal: normalTex(H, N, 0.55) } : {}) };
}
function linkTex() { // chain-link: crossed galvanised wires
  const N = 128, c = canvas(N, N), x = c.getContext('2d')!; x.lineCap = 'round';
  for (const [w, s] of [[13, 'rgba(38,40,40,1)'], [7, 'rgba(150,154,150,1)'], [2.5, 'rgba(214,218,212,1)']] as [number, string][]) { x.lineWidth = w; x.strokeStyle = s; for (const k of [-1, 0, 1]) { x.beginPath(); x.moveTo(k * N, 0); x.lineTo((k + 1) * N, N); x.moveTo((k + 1) * N, 0); x.lineTo(k * N, N); x.stroke(); } }
  const t = texOf(c, true); return t;
}
/** Signs and stencils, one sheet: [x, y, w, h] in its 1024 x 512 px. */
export const SIGN = {
  hazard: [0, 0, 384, 48], command: [0, 64, 384, 72], supply: [0, 144, 384, 72], reactor: [0, 224, 384, 72], barracks: [0, 304, 384, 72], academy: [0, 384, 384, 72],
  door: [400, 0, 160, 256], vent: [400, 270, 160, 110], banner: [580, 0, 130, 300], flag: [580, 310, 210, 140], one: [730, 0, 90, 120], two: [830, 0, 90, 120], three: [930, 0, 90, 120], volt: [730, 140, 110, 110], skull: [850, 140, 110, 110], plate: [400, 390, 160, 60],
} as const;
function signTex() {
  const c = canvas(1024, 512), x = c.getContext('2d')!, r = rng(99); x.textAlign = 'center'; x.textBaseline = 'middle';
  const at = (k: keyof typeof SIGN, f: (w: number, h: number) => void) => { const [a, b, w, h] = SIGN[k]; x.save(); x.translate(a, b); x.beginPath(); x.rect(0, 0, w, h); x.clip(); f(w, h); x.restore(); };
  const chip = (w: number, h: number, n: number) => { x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { x.fillStyle = `rgba(0,0,0,${0.5 + r() * 0.5})`; x.beginPath(); x.ellipse(r() * w, r() * h, 0.6 + r() * 2.4, 0.6 + r() * 1.6, r() * 3, 0, 7); x.fill(); } x.globalCompositeOperation = 'source-over'; };
  at('hazard', (w, h) => { x.fillStyle = '#17150f'; x.fillRect(0, 0, w, h); x.fillStyle = '#d99a1c'; for (let i = -1; i < 9; i++) { x.beginPath(); x.moveTo(i * 48, h); x.lineTo(i * 48 + 24, h); x.lineTo(i * 48 + 24 + h, 0); x.lineTo(i * 48 + h, 0); x.fill(); } chip(w, h, 130); });
  const word = (k: keyof typeof SIGN, s: string) => at(k, (w, h) => { x.fillStyle = '#e4e2d6'; x.font = `800 ${h * 0.78}px "Arial Narrow", Arial, sans-serif`; x.fillText(s, w / 2, h / 2 + 3, w * 0.96); chip(w, h, 120); });
  word('command', 'COMMAND'); word('supply', 'SUPPLY PAD'); word('reactor', 'REACTOR'); word('barracks', 'BARRACKS'); word('academy', 'AEGIS ACADEMY'); word('one', '1'); word('two', '2'); word('three', '3');
  at('door', (w, h) => { // a pressure door: frame, two leaves, locking wheel
    x.fillStyle = '#34362f'; x.fillRect(0, 0, w, h); x.strokeStyle = '#1a1b17'; x.lineWidth = 5; x.strokeRect(8, 8, w - 16, h - 16); x.beginPath(); x.moveTo(w / 2, 8); x.lineTo(w / 2, h - 8); x.stroke();
    x.fillStyle = '#4a4c43'; for (const [a, b] of [[20, 24], [w / 2 + 10, 24], [20, 150], [w / 2 + 10, 150]]) { x.fillRect(a, b, w / 2 - 30, 82); x.fillStyle = '#62645a'; x.fillRect(a, b, w / 2 - 30, 4); x.fillStyle = '#4a4c43'; }
    x.fillStyle = '#d99a1c'; x.fillRect(14, 122, w - 28, 10); x.fillStyle = '#17150f'; for (let i = 0; i < 9; i++) x.fillRect(18 + i * 15, 122, 7, 10); x.fillStyle = '#ffb24a'; x.fillRect(w - 40, 108, 12, 7); });
  at('vent', (w, h) => { x.fillStyle = '#23251f'; x.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { x.fillStyle = '#5d5f54'; x.fillRect(8, 8 + i * 12.4, w - 16, 4); x.fillStyle = '#0d0e0b'; x.fillRect(8, 12 + i * 12.4, w - 16, 6); } });
  const emblem = (cx: number, cy: number, s: number) => { x.fillStyle = '#e0b445'; x.save(); x.translate(cx, cy); x.scale(s, s); // winged sword, the frontier's own mark
    x.beginPath(); x.moveTo(0, -30); x.lineTo(5, -20); x.lineTo(4, 18); x.lineTo(0, 30); x.lineTo(-4, 18); x.lineTo(-5, -20); x.fill(); x.fillRect(-12, 8, 24, 4);
    for (const k of [1, -1]) for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(k * 7, -12 + i * 8); x.lineTo(k * (30 - i * 6), -24 + i * 9); x.lineTo(k * (24 - i * 6), -10 + i * 9); x.lineTo(k * 7, -5 + i * 8); x.fill(); } x.restore(); };
  at('banner', (w, h) => { x.fillStyle = '#1d3352'; x.beginPath(); x.moveTo(0, 0); x.lineTo(w, 0); x.lineTo(w, h - 34); x.lineTo(w / 2, h); x.lineTo(0, h - 34); x.fill(); x.strokeStyle = '#d2a63e'; x.lineWidth = 6; x.beginPath(); x.moveTo(6, 0); x.lineTo(6, h - 38); x.lineTo(w / 2, h - 8); x.lineTo(w - 6, h - 38); x.lineTo(w - 6, 0); x.stroke(); emblem(w / 2, h * 0.42, 1.6); });
  at('flag', (w, h) => { x.fillStyle = '#4d5a34'; x.fillRect(0, 0, w, h); x.fillStyle = '#3f4a2a'; x.fillRect(0, h * 0.82, w, h * 0.18); emblem(w / 2, h * 0.45, 1.5); });
  at('volt', (w, h) => { x.fillStyle = '#d99a1c'; x.beginPath(); x.moveTo(w / 2, 4); x.lineTo(w - 4, h - 8); x.lineTo(4, h - 8); x.fill(); x.fillStyle = '#17150f'; x.beginPath(); x.moveTo(60, 30); x.lineTo(40, 68); x.lineTo(54, 68); x.lineTo(46, 96); x.lineTo(74, 58); x.lineTo(59, 58); x.fill(); chip(w, h, 30); });
  at('skull', (w, h) => { x.fillStyle = '#a3372a'; x.fillRect(6, 6, w - 12, h - 12); x.fillStyle = '#e4e2d6'; x.font = '800 24px Arial'; x.fillText('KEEP', w / 2, h / 2 - 14); x.fillText('CLEAR', w / 2, h / 2 + 16); chip(w, h, 30); });
  at('plate', (w, h) => { x.fillStyle = '#c9c6b8'; x.fillRect(2, 2, w - 4, h - 4); x.fillStyle = '#22241e'; x.font = '700 22px Arial'; x.fillText('FRONTIER CMD', w / 2, h / 2 + 1, w - 14); chip(w, h, 30); });
  return texOf(c, true);
}

// ---------------------------------------------------------------------------------------------- materials
const MATS = new Map<string, THREE.Material>();
const file = (n: string, srgb: boolean) => { const t = new THREE.TextureLoader().load(assetUrl(`assets/tex/${n}.webp`)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
export function surf(k: Surf): THREE.Material {
  const q = matQuality(), key = k + q; let m = MATS.get(key); if (m) return m;
  if (k === 'glow') m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  else if (k === 'link') m = new THREE.MeshLambertMaterial({ map: linkTex(), transparent: true, alphaTest: 0.06, depthWrite: false, side: THREE.DoubleSide, vertexColors: true });
  else {
    const mp: Maps = k === 'hull' ? hullMaps(q) : k === 'bag' ? burlapMaps(q) : k === 'sign' ? { map: signTex() } : k === 'pale' ? { map: file('plaster', true), ...(q >= 2 ? { normal: file('plaster_n', false) } : {}) } : k === 'conc' ? { map: file('concrete', true), ...(q >= 2 ? { normal: file('concrete_n', false) } : {}) }
      : k === 'rust' ? { map: file('rust', true), ...(q >= 2 ? { normal: file('rust_n', false) } : {}) } : k === 'cor' ? { map: file('tank_iron', true), ...(q >= 1 ? { normal: file('tank_iron_n', false) } : {}) } : ({} as Maps);
    const extra = k === 'sign' ? { alphaTest: 0.35, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } : {};
    m = q <= 0 ? new THREE.MeshLambertMaterial({ map: mp.map ?? null, vertexColors: true, color: new THREE.Color().setScalar(LOW), ...extra }) // no sky light on this material
      : new THREE.MeshStandardMaterial({ map: mp.map ?? null, normalMap: mp.normal ?? null, roughnessMap: mp.rough ?? null, vertexColors: true, metalness: { hull: 0.32, dark: 0.55, rust: 0.25, cor: 0.35 }[k as string] ?? 0, roughness: mp.rough ? 1 : ({ dark: 0.5, rust: 0.85, cor: 0.6, sign: 0.75 } as Record<string, number>)[k] ?? 0.95, ...extra });
  }
  m.name = 'bld_' + k; MATS.set(key, m); return m;
}

// ---------------------------------------------------------------------------------------------- parts
export interface Ring { y: number; w: number; d: number; c: number; x?: number; z?: number; /** shade of this edge (1 = as is) */ s?: number }
export interface Built { parts: { g: THREE.BufferGeometry; k: Surf }[]; bags: { m: Float32Array; c: Float32Array; n: number } | null; height: number }
const UP = new THREE.Vector3(0, 1, 0), tmp = new THREE.Color();
const shade = (y: number) => 0.7 + 0.3 * Math.min(1, Math.max(0, y) / 1.5); // darker near the ground (no baked light)
/** Outline of a rectangle (half sizes w, d) with its corners cut by c, clockwise from above starting at the front right. */
const outline = (w: number, d: number, c: number, x = 0, z = 0): [number, number][] => ([[w - c, d], [w, d - c], [w, -d + c], [w - c, -d], [-w + c, -d], [-w, -d + c], [-w, d - c], [-w + c, d]] as [number, number][]).map(([a, b]) => [a + x, b + z]);

export class Kit {
  private by = new Map<Surf, THREE.BufferGeometry[]>(); private bag: number[] = []; private bagC: number[] = []; private r = rng(77); top = 0;
  constructor(readonly q = matQuality()) {}
  rnd() { return this.r(); }
  private push(k: Surf, g: THREE.BufferGeometry, tint: number, ao: boolean, keepUv: boolean, shades?: number[]) {
    if (g.index) { const n = g.toNonIndexed(); g.dispose(); g = n; }
    const p = g.attributes.position, n = g.attributes.normal, N = p.count, col = new Float32Array(N * 3), uv = keepUv ? (g.attributes.uv.array as Float32Array) : new Float32Array(N * 2), T = TILE[k]; tmp.setHex(tint).multiplyScalar(GAIN[k] ?? 1);
    for (let i = 0; i < N; i++) {
      const y = p.getY(i), s = (ao ? shade(y) : 1) * (shades ? shades[i] : 1); col[i * 3] = tmp.r * s; col[i * 3 + 1] = tmp.g * s; col[i * 3 + 2] = tmp.b * s; if (y > this.top) this.top = y;
      if (!keepUv) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), top = ay > ax && ay > az; uv[i * 2] = (top || az >= ax ? p.getX(i) : p.getZ(i)) / T; uv[i * 2 + 1] = (top ? p.getZ(i) : y) / T; }
    }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', p); out.setAttribute('normal', n); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const a = this.by.get(k); if (a) a.push(out); else this.by.set(k, [out]);
  }
  /** Any three.js geometry, placed. */
  geo(k: Surf, g: THREE.BufferGeometry, p: V3, tint: number, rot?: V3 | THREE.Quaternion, ao = k !== 'glow') {
    const q = rot instanceof THREE.Quaternion ? rot : new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]), 'YXZ')); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), q, new THREE.Vector3(1, 1, 1))); this.push(k, g, tint, ao, false);
  }
  /** Stacked cut-corner outlines: plinths, armoured walls, chamfered roofs. */
  loft(k: Surf, rings: Ring[], tint: number, cap = true, hole?: { w: number; y: number }) {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], sh: number[] = [], T = TILE[k], O = rings.map((r) => outline(r.w, r.d, Math.max(0.001, r.c), r.x, r.z)); let v = 0;
    for (let i = 0; i < rings.length - 1; i++) {
      const A = O[i], B = O[i + 1], a = rings[i], b = rings[i + 1], run = Math.hypot(b.y - a.y, (a.d - b.d + a.w - b.w) / 2); let u = 0;
      for (let e = 0; e < 8; e++) {
        const f = (e + 1) % 8; if (e === 7 && hole && b.y <= hole.y + 1e-3) { // the front face, with a doorway left open
          for (const s of [-1, 1]) { const q = (P: [number, number][]) => (s < 0 ? [P[7], [-hole.w, P[7][1]]] : [[hole.w, P[0][1]], P[0]]), qa = q(A), qb = q(B), c4 = [[...qa[0], a.y], [...qa[1], a.y], [...qb[1], b.y], [...qb[0], b.y]], sl = Math.hypot(b.y - a.y, B[0][1] - A[0][1]) || 1, ny = (A[0][1] - B[0][1]) / sl, nz = (b.y - a.y) / sl;
            for (const n of [0, 1, 2, 0, 2, 3]) { const [x, z, y] = c4[n]; pos.push(x, y, z); nor.push(0, ny, nz); uv.push(x / T, (v + (n > 1 ? run : 0)) / T); sh.push((n > 1 ? b.s : a.s) ?? 1); } }
          continue; }
        const L = Math.hypot(A[e][0] - A[f][0], A[e][1] - A[f][1]), p = [[A[e][0], a.y, A[e][1]], [A[f][0], a.y, A[f][1]], [B[f][0], b.y, B[f][1]], [B[e][0], b.y, B[e][1]]];
        const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], e2 = [p[3][0] - p[0][0], p[3][1] - p[0][1], p[3][2] - p[0][2]], e3 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]], w = Math.hypot(...e1) > 1e-4 ? e1 : [B[f][0] - B[e][0], 0, B[f][1] - B[e][1]], h = Math.hypot(...e2) > 1e-4 ? e2 : e3;
        let nx = w[1] * h[2] - w[2] * h[1], ny = w[2] * h[0] - w[0] * h[2], nz = w[0] * h[1] - w[1] * h[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        const uu = [u, u + L, u + L, u], vv = [v, v, v + run, v + run], ss = [a.s ?? 1, a.s ?? 1, b.s ?? 1, b.s ?? 1];
        for (const q of [0, 1, 2, 0, 2, 3]) { pos.push(...p[q]); nor.push(nx, ny, nz); uv.push(uu[q] / T, vv[q] / T); sh.push(ss[q]); } u += L;
      }
      v += run;
    }
    if (cap) { const r = rings[rings.length - 1], P = O[O.length - 1]; for (let e = 1; e < 7; e++) for (const q of [P[0], P[e], P[e + 1]]) { pos.push(q[0], r.y, q[1]); nor.push(0, 1, 0); uv.push(q[0] / T, q[1] / T); sh.push(r.s ?? 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.push(k, g, tint, true, true, sh);
  }
  /** Box standing on y = p[1], its edges cut a little so they catch light. */
  slab(k: Surf, w: number, h: number, d: number, p: V3, tint: number, bevel = 0.03) { this.loft(k, [{ y: p[1], w: w / 2, d: d / 2, c: bevel, x: p[0], z: p[2] }, { y: p[1] + h - bevel, w: w / 2, d: d / 2, c: bevel, x: p[0], z: p[2] }, { y: p[1] + h, w: w / 2 - bevel, d: d / 2 - bevel, c: bevel, x: p[0], z: p[2], s: 1.12 }], tint); }
  box(k: Surf, w: number, h: number, d: number, p: V3, tint: number, rot?: V3) { this.geo(k, new THREE.BoxGeometry(w, h, d), p, tint, rot); }
  cyl(k: Surf, rt: number, rb: number, h: number, p: V3, tint: number, seg = 14, rot?: V3) { this.geo(k, new THREE.CylinderGeometry(rt, rb, h, this.q ? seg : Math.max(6, seg >> 1)), p, tint, rot); }
  tube(k: Surf, a: V3, b: V3, r: number, tint: number, seg = 6) { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length(); this.geo(k, new THREE.CylinderGeometry(r, r, L, this.q ? seg : 4), A.addScaledVector(D, 0.5).toArray() as V3, tint, new THREE.Quaternion().setFromUnitVectors(UP, D.normalize())); }
  /** Square-section beam from a to b. */
  beam(k: Surf, a: V3, b: V3, w: number, h: number, tint: number) { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length(), z = D.clone().normalize(), x = new THREE.Vector3().crossVectors(Math.abs(z.y) > 0.95 ? new THREE.Vector3(0, 0, 1) : UP, z).normalize(), y = new THREE.Vector3().crossVectors(z, x); this.geo(k, new THREE.BoxGeometry(w, h, L), A.addScaledVector(D, 0.5).toArray() as V3, tint, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))); }
  lathe(k: Surf, pts: [number, number][], p: V3, tint: number, seg = 24) { this.geo(k, new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), this.q ? seg : 12), p, tint); }
  /** Lattice mast with four legs. */
  mast(x: number, z: number, y0: number, y1: number, w0: number, w1: number, n: number, tint = 0x5f6259, r = 0.03) {
    const at = (t: number, i: number): V3 => { const w = w0 + (w1 - w0) * t; return [x + (i === 0 || i === 3 ? w : -w), y0 + (y1 - y0) * t, z + (i < 2 ? w : -w)]; };
    for (let i = 0; i < 4; i++) { this.tube('dark', at(0, i), at(1, i), r * 1.25, tint, 5); for (let s = 0; s < n; s++) { const j = (i + 1) % 4; this.tube('dark', at((s + 1) / n, i), at((s + 1) / n, j), r * 0.8, tint, 4); this.tube('dark', at(s / n, s % 2 ? i : j), at((s + 1) / n, s % 2 ? j : i), r * 0.75, tint, 4); } }
  }
  /** A sign from the sheet on a wall facing `yaw` (0 = +Z). */
  sign(k: keyof typeof SIGN, p: V3, w: number, h: number, yaw = 0, tint = 0xffffff, tilt = 0) {
    const [a, b, c, d] = SIGN[k], g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (a + uv.getX(i) * c) / 1024, 1 - (b + (1 - uv.getY(i)) * d) / 512);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, 0, 'YXZ')), new THREE.Vector3(1, 1, 1))); this.push('sign', g, tint, false, true);
  }
  /** Chain-link panel between two posts, with its frame. */
  fence(a: [number, number], b: [number, number], y0: number, y1: number, posts = true) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), g = new THREE.PlaneGeometry(L, y1 - y0), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * L / TILE.link, uv.getY(i) * (y1 - y0) / TILE.link);
    g.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).setPosition((a[0] + b[0]) / 2, (y0 + y1) / 2, (a[1] + b[1]) / 2)); this.push('link', g, 0xffffff, false, true);
    this.tube('dark', [a[0], y1, a[1]], [b[0], y1, b[1]], 0.03, 0x8a8d86, 6); this.tube('dark', [a[0], y0 + 0.05, a[1]], [b[0], y0 + 0.05, b[1]], 0.022, 0x8a8d86, 5);
    if (posts) for (const p of [a, b]) { this.tube('dark', [p[0], y0 - 0.5, p[1]], [p[0], y1 + 0.12, p[1]], 0.045, 0x8f928b, 7); this.geo('dark', new THREE.SphereGeometry(0.06, 7, 5), [p[0], y1 + 0.14, p[1]], 0x8f928b); }
  }
  /** Concrete traffic barrier with a hazard band, along `yaw`. */
  barrier(x: number, z: number, y: number, yaw: number, L = 1.5) {
    const prof: [number, number][] = [[0.3, 0], [0.3, 0.14], [0.17, 0.36], [0.12, 0.92]], sh = new THREE.Shape(); prof.forEach(([a, b], i) => (i ? sh.lineTo(a, b) : sh.moveTo(a, b))); for (const [a, b] of [...prof].reverse()) sh.lineTo(-a, b); sh.closePath();
    this.geo('pale', new THREE.ExtrudeGeometry(sh, { depth: L, bevelEnabled: this.q > 0, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }).translate(0, 0, -L / 2), [x, y, z], 0xb0b0a8, [0, yaw, 0]);
    for (const s of [1, -1]) { const a = yaw + s * Math.PI / 2; this.sign('hazard', [x + Math.sin(a) * 0.166, y + 0.66, z + Math.cos(a) * 0.166], L * 0.8, 0.17, a, 0xffffff, -0.09); }
  }
  /** One sandbag: position of its middle, direction it lies along, and a little disorder. */
  bagAt(x: number, y: number, z: number, yaw: number, s = 1, tint = 0) {
    const r = this.r, m = new THREE.Matrix4().compose(new THREE.Vector3(x + (r() - 0.5) * 0.05, y, z + (r() - 0.5) * 0.05), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.12, yaw + (r() - 0.5) * 0.16, (r() - 0.5) * 0.1, 'YXZ')), new THREE.Vector3(s * (0.94 + r() * 0.12), 0.94 + r() * 0.14, s * (0.94 + r() * 0.14)));
    this.bag.push(...m.elements); tmp.setHSL(0.092 + r() * 0.02, 0.2 + r() * 0.14, (0.25 + r() * 0.12 + tint) * (0.72 + 0.28 * Math.min(1, y / 0.8))); this.bagC.push(tmp.r, tmp.g, tmp.b); if (y + 0.1 > this.top) this.top = y + 0.1;
  }
  /** A wall of sandbags round a cut-corner outline (half size F, cut c), open at the front between x = g0 and g1. */
  bagRing(F: number, c: number, y0: number, rows: number, g0: number, g1: number, skip?: (x: number, z: number, row: number) => boolean) {
    if (!this.q) rows = Math.max(3, rows - 1); const step = this.q ? 0.6 : 0.72, k = this.q ? 1 : 1.2;
    for (let r = 0; r < rows; r++) {
      const P = outline(F - r * 0.05, F - r * 0.05, c), hgt = this.q ? 0.19 : 0.235;
      for (let e = 0; e < 8; e++) { const A = P[e], B = P[(e + 1) % 8], L = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(1, Math.round(L / step)), yaw = Math.atan2(-(B[1] - A[1]), B[0] - A[0]);
        for (let i = 0; i < n + (r % 2); i++) { const t = r % 2 ? i / n : (i + 0.5) / n, x = A[0] + (B[0] - A[0]) * t, z = A[1] + (B[1] - A[1]) * t;
          if (r % 2 && i === n) continue; const slack = r === rows - 1 ? 0.42 : r === rows - 2 ? 0.16 : 0; if (z > F - c && x > g0 - 0.3 - slack && x < g1 + 0.3 + slack) continue; if (r === rows - 1 && this.r() < 0.05) continue; if (skip?.(x, z, r)) continue;
          this.bagAt(x, y0 + 0.1 + r * hgt, z, yaw, k); } }
    }
  }
  done(): Built {
    const parts: Built['parts'] = []; for (const [k, a] of this.by) { const g = mergeGeometries(a, false)!; a.forEach((x) => x.dispose()); g.computeBoundingBox(); g.computeBoundingSphere(); parts.push({ g, k }); }
    return { parts, bags: this.bag.length ? { m: new Float32Array(this.bag), c: new Float32Array(this.bagC), n: this.bagC.length / 3 } : null, height: this.top };
  }
}
let BAG: [number, THREE.BufferGeometry] | null = null;
/** A filled burlap sack ~0.62 x 0.2 x 0.36 m: flat sides, pinched ends, a sagging belly. */
export function bagGeo(): THREE.BufferGeometry {
  const q = matQuality(); if (BAG?.[0] === q) return BAG[1];
  const g = q >= 2 ? new THREE.SphereGeometry(1, 14, 9) : q ? new THREE.SphereGeometry(1, 10, 6) : new THREE.SphereGeometry(1, 6, 4), p = g.attributes.position, uv = g.attributes.uv, sg = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  for (let i = 0; i < p.count; i++) { const x = sg(p.getX(i), 0.5), z = sg(p.getZ(i), 0.5), y = sg(p.getY(i), 0.55), e = Math.pow(Math.abs(x), 5); const lump = Math.sin(x * 5 + z * 3) * 0.06 + Math.sin(x * 11 - z * 4) * 0.04; p.setXYZ(i, x * 0.335 + 0.02 * z * z * sg(x, 1), (y * (1 - 0.5 * e) * (1 + lump) - 0.1 * (1 - x * x)) * 0.108, z * 0.2 * (1 - 0.12 * e + lump * 0.4)); uv.setXY(i, x * 0.325 / 0.3, (z * 0.195 + y * 0.115) / 0.3); }
  g.computeVertexNormals(); BAG = [q, g]; return g;
}
