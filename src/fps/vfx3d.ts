// Instagram reel tech systems (a) Effects: an Effekseer-style GPU-instanced particle layer for first person.
// One instanced quad draw for additive light (fireballs, flashes, embers, sparks, flame tongues, electric arcs)
// and one for soft smoke / dust, plus a small pool of ground decals (shockwave ring + scorch mark).
// Textures are procedural (canvas, project-authored): a 4x4 flipbook atlas of rolling fire, a billowing smoke atlas,
// a soft glow, a flame tongue and a spark streak. Particles are pooled (struct of arrays) and capped by quality.
import * as THREE from 'three';
import { cosmeticRandom, hexColor, mixColor, muzzleStarCanvas, paintPiece, popStyle, rgb } from '../core/combatFx';
import type { EnemyData } from '../core/types';

export type VfxTier = 'high' | 'medium' | 'low';
const CAPS: Record<VfxTier, number> = { high: 1400, medium: 800, low: 380 };

// ------------------------------------------------------------------ procedural textures
function cvs(w: number, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c: HTMLCanvasElement) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; }
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
/** Tileable value noise (periodic lattice) so flipbook frames loop smoothly in time. */
// Each lattice is deterministic and identical for every pixel: generate it only once.
const noiseCache = new Map<number, (x: number, y: number) => number>();
function noiseField(seed: number, period: number) {
  const key = seed * 1024 + period, cached = noiseCache.get(key);
  if (cached) return cached;
  const r = rng(seed), g = new Float32Array(period * period); for (let i = 0; i < g.length; i++) g[i] = r();
  const sm = (t: number) => t * t * (3 - 2 * t);
  const field = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
    const at = (a: number, b: number) => g[((b % period + period) % period) * period + ((a % period + period) % period)];
    return (at(xi, yi) * (1 - fx) + at(xi + 1, yi) * fx) * (1 - fy) + (at(xi, yi + 1) * (1 - fx) + at(xi + 1, yi + 1) * fx) * fy;
  };
  noiseCache.set(key, field);
  return field;
}
function fbm(seed: number, x: number, y: number, tphase: number, oct = 4) {
  // time scrolls through a third noise axis by blending two slices
  let v = 0, amp = 0.5, f = 1, norm = 0;
  for (let o = 0; o < oct; o++) {
    const n = noiseField(seed + o * 17, 8 * f);
    const a = n(x * f, y * f + tphase * 1.7), b = n(x * f + 3.3, y * f + tphase * 1.7 + 5.1);
    v += amp * (a * (1 - (tphase % 1)) + b * (tphase % 1)); norm += amp; amp *= 0.5; f *= 2;
  }
  return v / norm;
}

const ATLAS = 4, TILE = 96;
let fireTex: THREE.Texture | null = null, smokeTex: THREE.Texture | null = null, glowTex: THREE.Texture | null = null, tongueTex: THREE.Texture | null = null, streakTex: THREE.Texture | null = null, ringTex: THREE.Texture | null = null, scorchTex: THREE.Texture | null = null;

/** 16-frame rolling fireball: hot white core -> yellow -> orange -> deep red -> dark smoke, torn by noise. */
function fireAtlas() {
  if (fireTex) return fireTex;
  const c = cvs(ATLAS * TILE), x = c.getContext('2d')!, img = x.createImageData(c.width, c.height);
  for (let f = 0; f < 16; f++) {
    const ox = (f % ATLAS) * TILE, oy = ((f / ATLAS) | 0) * TILE, age = f / 15;
    for (let py = 0; py < TILE; py++) for (let px = 0; px < TILE; px++) {
      const u = (px + 0.5) / TILE * 2 - 1, v = (py + 0.5) / TILE * 2 - 1, d = Math.hypot(u, v);
      // domain-warped turbulence so the fireball has torn, licking edges instead of a smooth ball
      const wx = fbm(5, u * 1.5 + 2, v * 1.5 + 2, age * 2, 3), wy = fbm(9, u * 1.5 + 6, v * 1.5 + 1, age * 2, 3);
      const n = fbm(11, u * 3.2 + 4 + (wx - 0.5) * 1.6, v * 3.2 + 4 - age * 1.3 + (wy - 0.5) * 1.6, age * 3.2, 5);
      const n2 = fbm(29, u * 5 + 1, v * 5 + 2 - age * 1.6, age * 4.5, 3);
      const edge = d + (n - 0.5) * (1.25 + age * 0.7) + (n2 - 0.5) * 0.45;
      const rad = 0.58 + age * 0.36;
      let a = Math.max(0, Math.min(1, (rad - edge) / 0.10)); a = a * a * (3 - 2 * a);
      a *= 1 - age * age * 0.75;
      // heat: centre hottest, cools with age
      let heat = Math.max(0, 1 - edge / rad) * (1 - age * 0.75) + (n - 0.5) * 0.55 + (n2 - 0.5) * 0.25;
      heat = Math.max(0, Math.min(1, heat));
      let r: number, g: number, b: number;
      if (heat > 0.78) { const k = (heat - 0.78) / 0.22; r = 255; g = 225 + 30 * k; b = 140 + 110 * k; }
      else if (heat > 0.5) { const k = (heat - 0.5) / 0.28; r = 255; g = 140 + 85 * k; b = 30 + 110 * k; }
      else if (heat > 0.25) { const k = (heat - 0.25) / 0.25; r = 200 + 55 * k; g = 40 + 100 * k; b = 8 + 22 * k; }
      else { const k = heat / 0.25; const s = 40 + 30 * age; r = s + (200 - s) * k * 0.6; g = s * 0.8 + 40 * k; b = s * 0.75 + 8 * k; }
      const i = ((oy + py) * c.width + ox + px) * 4;
      img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = a * 255;
    }
  }
  x.putImageData(img, 0, 0); fireTex = tex(c); return fireTex;
}
/** 16-frame billowing smoke: lumpy lit-from-above grey puffs that spread and thin out. */
function smokeAtlas() {
  if (smokeTex) return smokeTex;
  const c = cvs(ATLAS * TILE), x = c.getContext('2d')!, img = x.createImageData(c.width, c.height);
  for (let f = 0; f < 16; f++) {
    const ox = (f % ATLAS) * TILE, oy = ((f / ATLAS) | 0) * TILE, age = f / 15;
    for (let py = 0; py < TILE; py++) for (let px = 0; px < TILE; px++) {
      const u = (px + 0.5) / TILE * 2 - 1, v = (py + 0.5) / TILE * 2 - 1, d = Math.hypot(u, v);
      const n = fbm(71, u * 1.4 + 2, v * 1.4 + 2, age * 2.6, 5), n2 = fbm(131, u * 3 + 7, v * 3 + 1, age * 4, 3);
      const edge = d + (n - 0.5) * 0.7 + (n2 - 0.5) * 0.25;
      const rad = 0.55 + age * 0.42;
      let a = Math.max(0, Math.min(1, (rad - edge) / 0.34)); a = a * a * (3 - 2 * a);
      a *= (1 - age * 0.7) * (0.55 + n2 * 0.45);
      const light = 0.55 + 0.45 * n + 0.25 * (-v) * 0.5; // top lit
      const soot = 1 - age * 0.35;
      const i = ((oy + py) * c.width + ox + px) * 4;
      img.data[i] = 255 * Math.min(1, light) * soot; img.data[i + 1] = 255 * Math.min(1, light * 0.98) * soot; img.data[i + 2] = 255 * Math.min(1, light * 0.95) * soot; img.data[i + 3] = a * 255;
    }
  }
  x.putImageData(img, 0, 0); smokeTex = tex(c); return smokeTex;
}
function glow() {
  if (glowTex) return glowTex;
  const c = cvs(64), x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,0.75)'); g.addColorStop(0.5, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); glowTex = tex(c); return glowTex;
}
/** Flame tongue: teardrop, white-yellow base, orange body, red tip, noise-torn edges. */
function tongue() {
  if (tongueTex) return tongueTex;
  const W = 64, H = 128, c = cvs(W, H), x = c.getContext('2d')!, img = x.createImageData(W, H);
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const u = (px + 0.5) / W * 2 - 1, t = 1 - (py + 0.5) / H; // t: 0 bottom .. 1 top
    const w = 0.95 * Math.pow(1 - t, 0.55) * (0.55 + 0.45 * Math.sin(Math.min(1, t * 3) * Math.PI * 0.5 + 0.3));
    const n = fbm(211, u * 2 + 3, t * 3 + 1, 0.3, 4);
    const e = Math.abs(u) / Math.max(0.05, w) + (n - 0.5) * 0.6 * t * 2;
    let a = Math.max(0, Math.min(1, (1 - e) / 0.45)); a *= Math.min(1, t * 8 + 0.2) * (t > 0.92 ? (1 - t) / 0.08 : 1);
    const heat = Math.max(0, (1 - t * 1.05) * (1 - e * 0.5) + (n - 0.5) * 0.2);
    let r: number, g: number, b: number;
    if (heat > 0.7) { r = 255; g = 240; b = 170; } else if (heat > 0.4) { const k = (heat - 0.4) / 0.3; r = 255; g = 150 + 90 * k; b = 30 + 140 * k; }
    else { const k = heat / 0.4; r = 190 + 65 * k; g = 40 + 110 * k; b = 10 + 20 * k; }
    const i = (py * W + px) * 4; img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = a * 255;
  }
  x.putImageData(img, 0, 0); tongueTex = tex(c); return tongueTex;
}
/** Spark streak: bright head, fading tail, vertical. */
function streak() {
  if (streakTex) return streakTex;
  const W = 32, H = 128, c = cvs(W, H), x = c.getContext('2d')!, img = x.createImageData(W, H);
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const u = Math.abs((px + 0.5) / W * 2 - 1), t = (py + 0.5) / H; // t 0 top (head) .. 1 bottom
    const wdt = 0.12 + 0.5 * (1 - t) ** 0.7;
    const a = Math.max(0, 1 - u / wdt) ** 1.6 * (1 - t) ** 1.3;
    const core = Math.max(0, 1 - u / (wdt * 0.4)) * (1 - t);
    const i = (py * W + px) * 4; img.data[i] = 255; img.data[i + 1] = 200 + 55 * core; img.data[i + 2] = 120 + 135 * core; img.data[i + 3] = a * 255;
  }
  x.putImageData(img, 0, 0); streakTex = tex(c); return streakTex;
}
/** t257: a drop of something wet: round head, thin tail, a glint on it. Not a light: blood, acid and ichor cover what is behind them. */
let dropTex: THREE.Texture | null = null, crackTex: THREE.Texture | null = null, splashTex: THREE.Texture | null = null;
function drop() {
  if (dropTex) return dropTex;
  const W = 32, H = 64, c = cvs(W, H), x = c.getContext('2d')!, img = x.createImageData(W, H);
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const u = (px + 0.5) / W * 2 - 1, t = (py + 0.5) / H, w = t < 0.3 ? Math.sqrt(Math.max(0, 1 - ((0.3 - t) / 0.3) ** 2)) * 0.8 : 0.8 * (1 - (t - 0.3) / 0.7) ** 0.8;
    const a = Math.max(0, Math.min(1, (w - Math.abs(u)) / 0.22)), gl = Math.max(0, 1 - Math.hypot((u + 0.25) * 2.6, (t - 0.22) * 9)), sh = 0.62 + 0.38 * (1 - Math.abs(u) / Math.max(0.05, w)) , i = (py * W + px) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.min(255, 255 * (sh + gl * 0.6)); img.data[i + 3] = a * 255;
  }
  x.putImageData(img, 0, 0); dropTex = tex(c); return dropTex;
}
/** Ground broken by a blow: a crushed middle and cracks that fork as they run out. White = coloured by whoever lays it. */
function crack() {
  if (crackTex) return crackTex;
  const N = 256, c = cvs(N), x = c.getContext('2d')!, r = rng(41), g = x.createRadialGradient(128, 128, 4, 128, 128, 70); g.addColorStop(0, 'rgba(255,255,255,0.8)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, N, N);
  x.strokeStyle = '#fff'; x.lineCap = 'round'; const run = (px: number, py: number, a: number, w: number, left: number) => { while (left > 0 && w > 0.35) { const L = 5 + r() * 8; a += (r() - 0.5) * 0.9; const qx = px + Math.cos(a) * L, qy = py + Math.sin(a) * L; if (Math.hypot(qx - 128, qy - 128) > 122) return; x.globalAlpha = Math.min(1, 0.3 + w * 0.2); x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke(); px = qx; py = qy; left--; w *= 0.88; if (r() < 0.28) run(px, py, a + (r() < 0.5 ? 0.8 : -0.8), w * 0.7, left * 0.6); } };
  for (let k = 0; k < 17; k++) { const a = (k / 17) * 6.28 + r() * 0.4; run(128 + Math.cos(a) * 14, 128 + Math.sin(a) * 14, a, 2.6 + r() * 1.8, 16); }
  crackTex = tex(c); return crackTex;
}
/** A splash on the ground: a ragged pool with drops thrown out around it. */
function splash() {
  if (splashTex) return splashTex;
  const N = 128, c = cvs(N), x = c.getContext('2d')!, img = x.createImageData(N, N), r = rng(77), D = Array.from({ length: 26 }, () => { const a = r() * 6.28, d = 0.5 + r() * 0.42; return [Math.cos(a) * d, Math.sin(a) * d, 0.03 + r() * 0.06]; });
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) { const u = (px + 0.5) / 64 - 1, v = (py + 0.5) / 64 - 1, d = Math.hypot(u, v), n = fbm(401, u * 2.4 + 5, v * 2.4 + 5, 0.3, 4); let a = Math.max(0, Math.min(1, (0.6 - d - (n - 0.5) * 0.7) / 0.07)); for (const q of D) a = Math.max(a, Math.min(1, (q[2] - Math.hypot(u - q[0], v - q[1])) / 0.02)); const i = (py * N + px) * 4, l = 0.42 + 0.58 * Math.min(1, Math.max(0, (n - 0.3) * 2.2)) ** 1.4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255 * l * (0.55 + 0.45 * Math.min(1, a * 0.6 + Math.max(0, 0.62 - d))); img.data[i + 3] = Math.max(0, a) * 225; }
  x.putImageData(img, 0, 0); splashTex = tex(c); return splashTex;
}
function ring() {
  if (ringTex) return ringTex;
  const c = cvs(128), x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,230,190,0)'); g.addColorStop(0.62, 'rgba(255,220,170,0)'); g.addColorStop(0.8, 'rgba(255,236,200,0.55)'); g.addColorStop(0.9, 'rgba(255,250,235,0.95)'); g.addColorStop(0.97, 'rgba(255,200,140,0.25)'); g.addColorStop(1, 'rgba(255,200,140,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); ringTex = tex(c); return ringTex;
}
function scorch() {
  if (scorchTex) return scorchTex;
  const c = cvs(128), x = c.getContext('2d')!, img = x.createImageData(128, 128);
  for (let py = 0; py < 128; py++) for (let px = 0; px < 128; px++) {
    const u = (px + 0.5) / 64 - 1, v = (py + 0.5) / 64 - 1, d = Math.hypot(u, v), n = fbm(307, u * 2 + 5, v * 2 + 5, 0.2, 4);
    const e = d + (n - 0.5) * 0.45; let a = Math.max(0, Math.min(1, (0.92 - e) / 0.4)); a *= 0.55 + 0.45 * (1 - d);
    const i = (py * 128 + px) * 4; const k = Math.min(1, d * 1.2); img.data[i] = 14 + 30 * k; img.data[i + 1] = 11 + 22 * k; img.data[i + 2] = 9 + 16 * k; img.data[i + 3] = a * 235;
  }
  x.putImageData(img, 0, 0);
  // a few ember cracks
  x.globalCompositeOperation = 'source-atop'; x.strokeStyle = 'rgba(255,110,30,0.35)'; x.lineWidth = 1.5;
  const r = rng(5); for (let k = 0; k < 7; k++) { const a = r() * 6.28; x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + Math.cos(a) * 20, 64 + Math.sin(a) * 20); x.lineTo(64 + Math.cos(a + 0.3) * 44, 64 + Math.sin(a + 0.3) * 44); x.stroke(); }
  scorchTex = tex(c); return scorchTex;
}

let pieceTex: THREE.Texture | null = null, popTex: THREE.Texture | null = null, starTex3: THREE.Texture | null = null, tracerTex: THREE.Texture | null = null;
function pieces() {
  if (pieceTex) return pieceTex;
  const c = cvs(192, 64), x = c.getContext('2d')!;
  for (const k of [0, 1, 2] as const) paintPiece(x, 64, k, k * 64);
  return pieceTex = tex(c);
}
function popRing() {
  if (popTex) return popTex;
  const c = cvs(64), x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.62, 'rgba(255,255,255,0)');
  g.addColorStop(0.82, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return popTex = tex(c);
}
function tracerTexture() {
  if (tracerTex) return tracerTex;
  const c = cvs(16, 128), x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(255,255,255,0.3)'); g.addColorStop(0.04, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.65)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 16, 128);
  x.globalCompositeOperation = 'destination-in';
  const h = x.createLinearGradient(0, 0, 16, 0);
  h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.35, 'rgba(0,0,0,0.65)'); h.addColorStop(0.5, 'rgba(0,0,0,1)');
  h.addColorStop(0.65, 'rgba(0,0,0,0.65)'); h.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = h; x.fillRect(0, 0, 16, 128);
  return tracerTex = tex(c);
}

// ------------------------------------------------------------------ particle kinds
const enum K { Fire = 0, Glow = 1, Tongue = 2, Streak = 3, Smoke = 4, Drop = 5, Dust = 6, Piece = 10, Pop = 11, Muzzle = 12, Tracer = 13 }
interface P {
  k: K; x: number; y: number; z: number; vx: number; vy: number; vz: number;
  t: number; life: number; s0: number; s1: number; rot: number; spin: number;
  r: number; g: number; b: number; a: number; drag: number; grav: number; f0: number; f1: number; delay: number;
  /** colour over life: end colour (lerped), -1 = keep */
  er: number; eg: number; eb: number;
  id: number; follow: number;
}

const VERT = `
attribute vec3 iPos; attribute vec4 iSize; attribute vec4 iCol; attribute vec4 iTile; attribute vec3 iVel;
varying vec2 vUv; varying vec4 vCol; varying vec4 vTile; varying float vDist;
void main() {
  if (iSize.w > 1.5) { // tracer ribbon between its tail (iVel) and head (iPos), clipped in front of the camera
    vec3 a = (viewMatrix * vec4(iVel, 1.0)).xyz, b = (viewMatrix * vec4(iPos, 1.0)).xyz;
    float nearZ = -0.15;
    vUv = uv; vCol = iCol; vTile = iTile;
    if (a.z > nearZ && b.z > nearZ) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vDist = 0.0; return; }
    if (a.z > nearZ) a = mix(a, b, (nearZ - a.z) / (b.z - a.z));
    if (b.z > nearZ) b = mix(b, a, (nearZ - b.z) / (a.z - b.z));
    vec3 at = mix(a, b, uv.y);
    vec3 side = cross(b - a, at);
    float sl = length(side);
    side = sl > 1e-5 ? side / sl : vec3(1.0, 0.0, 0.0);
    // keep distant tracers readable without making near ones enormous
    float width = max(iSize.x, -at.z * iSize.z);
    at += side * position.x * width;
    vDist = max(-at.z, 1.2);
    gl_Position = projectionMatrix * vec4(at, 1.0);
    return;
  }
  vec4 mv = viewMatrix * vec4(iPos, 1.0);
  vec2 q = position.xy * iSize.xy;
  float rot = iSize.z;
  if (iSize.w > 0.5) { // streak: align with screen-space velocity, head forward
    vec3 vv = (viewMatrix * vec4(iVel, 0.0)).xyz; rot = atan(-vv.x, vv.y);
    q.y += iSize.y * 0.35;
  }
  float c = cos(rot), s = sin(rot);
  mv.xy += vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  vUv = uv; vCol = iCol; vTile = iTile; vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform sampler2D uMap; uniform float uAtlas; uniform float uSoft; uniform float uBoost; uniform float uDim;
varying vec2 vUv; varying vec4 vCol; varying vec4 vTile; varying float vDist;
vec4 tile(float f) {
  float fx = mod(f, 4.0), fy = floor(f / 4.0);
  vec2 uv = clamp(vUv, 0.01, 0.99);
  return texture2D(uMap, (vec2(fx, 3.0 - fy) + uv) / 4.0);
}
void main() {
  vec4 t;
  if (uAtlas > 1.5) { t = texture2D(uMap, vec2((clamp(vUv.x, 0.01, 0.99) + floor(vTile.x + 0.5)) / 3.0, vUv.y)); }
  else if (uAtlas > 0.5) { float f0 = floor(vTile.x), fr = vTile.x - f0; t = mix(tile(f0), tile(min(15.0, f0 + 1.0)), fr); }
  else t = texture2D(uMap, vUv);
  float a = t.a * vCol.a * uDim;
  // near-camera fade so a particle crossing the lens never fills the screen
  a *= smoothstep(0.25, 1.1, vDist);
  if (a < 0.004) discard;
  vec3 col = t.rgb * vCol.rgb * uBoost;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

class Batch {
  readonly mesh: THREE.Mesh; n = 0;
  private geo = new THREE.InstancedBufferGeometry();
  private pos: Float32Array; private size: Float32Array; private col: Float32Array; private tile: Float32Array; private vel: Float32Array;
  constructor(cap: number, map: THREE.Texture, atlas: boolean, additive: boolean | 'fire', boost = 1) {
    const g = this.geo, q = new THREE.PlaneGeometry(1, 1);
    g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setIndex(q.index);
    this.pos = new Float32Array(cap * 3); this.size = new Float32Array(cap * 4); this.col = new Float32Array(cap * 4); this.tile = new Float32Array(cap * 4); this.vel = new Float32Array(cap * 3);
    for (const [nm, arr, s] of [['iPos', this.pos, 3], ['iSize', this.size, 4], ['iCol', this.col, 4], ['iTile', this.tile, 4], ['iVel', this.vel, 3]] as const) g.setAttribute(nm, new THREE.InstancedBufferAttribute(arr, s).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map }, uAtlas: { value: atlas ? 1 : 0 }, uSoft: { value: 0 }, uBoost: { value: boost }, uDim: { value: 1 } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: additive === 'fire' ? THREE.CustomBlending : additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = additive ? 8 : 7;
  }
  add(x: number, y: number, z: number, sx: number, sy: number, rot: number, streak: boolean, r: number, g: number, b: number, a: number, frame: number, vx: number, vy: number, vz: number) {
    if (this.n >= this.pos.length / 3) return; const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.size.set([sx, sy, rot, streak ? 1 : 0], i * 4); this.col.set([r, g, b, a], i * 4); this.tile[i * 4] = frame;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
  }
  modeLast(mode: number) { if (this.n > 0) this.size[(this.n - 1) * 4 + 3] = mode; }
  flush(dim = 1) {
    (this.mesh.material as THREE.ShaderMaterial).uniforms.uDim.value = dim;
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (!this.n) return;
    for (const nm of ['iPos', 'iSize', 'iCol', 'iTile', 'iVel']) { const at = this.geo.attributes[nm] as THREE.InstancedBufferAttribute; at.clearUpdateRanges(); at.addUpdateRange(0, this.n * at.itemSize); at.needsUpdate = true; }
  }
}

/** t257: ring = a wave of light, scorch = burnt ground, crack = broken ground, splash = something wet, wave = dust driven outward */
export type DecalKind = 'ring' | 'scorch' | 'crack' | 'splash';
interface Decal { m: THREE.Mesh; t: number; life: number; r0: number; r1: number; kind: DecalKind; a: number }
export type VfxKind = 'fire' | 'glow' | 'tongue' | 'streak' | 'smoke' | 'drop' | 'dust' | 'stone';
const KIND: Record<VfxKind, K> = { fire: K.Fire, glow: K.Glow, tongue: K.Tongue, streak: K.Streak, smoke: K.Smoke, drop: K.Drop, /** the smoke picture, thick at once: thrown up by a blow */ dust: K.Dust, /** a tumbling stone (give f0: 2) */ stone: K.Piece };
export type VfxPart = { x: number; y: number; z: number; life: number } & Partial<Omit<P, 'k' | 't'>>;

export class Vfx3D {
  readonly group = new THREE.Group();
  private decalGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private fire: Batch; private glowB: Batch; private tongueB: Batch; private streakB: Batch; private smoke: Batch; private dropB: Batch;
  private pieceB: Batch; private popB: Batch; private muzzleB: Batch; private tracerB: Batch;
  private ps: P[] = []; private pool: P[] = []; private decals: Decal[] = []; private decalPool: Decal[] = [];
  private cap: number; private lowK: number;
  /** Follows the Reduce flashing setting, including changes made while effects are alive. */
  reduceFlash = false;
  private flames = new Map<number, { x: number; y: number; z: number; s: number; acc: number; smoke: number }>();
  /** Counters for tests. */
  stats = { explosions: 0, sparks: 0, arcs: 0, flames: 0, spawned: 0, pops: 0, bombs: 0, muzzles: 0, tracers: 0, impacts: 0 };
  tier: VfxTier;
  constructor(scene: THREE.Scene, tier: VfxTier, touch: boolean) {
    this.tier = touch && tier === 'high' ? 'medium' : tier;
    this.cap = CAPS[this.tier]; this.lowK = this.tier === 'low' ? 0.45 : this.tier === 'medium' ? 0.7 : 1;
    this.fire = new Batch(this.cap, fireAtlas(), true, 'fire', 1.0);
    this.glowB = new Batch(this.cap, glow(), false, true, 1.3);
    this.tongueB = new Batch(this.cap, tongue(), false, true, 1.15);
    this.streakB = new Batch(this.cap, streak(), false, true, 1.6);
    this.smoke = new Batch(this.cap, smokeAtlas(), true, false);
    crack(); splash(); // painted while loading, not at the first blow
    this.dropB = new Batch(Math.min(this.cap, 420), drop(), false, false);
    this.pieceB = new Batch(this.cap, pieces(), true, false);
    (this.pieceB.mesh.material as THREE.ShaderMaterial).uniforms.uAtlas.value = 2;
    this.pieceB.mesh.renderOrder = 8;
    this.popB = new Batch(this.cap, popRing(), false, false);
    this.popB.mesh.renderOrder = 8;
    starTex3 ??= tex(muzzleStarCanvas());
    this.muzzleB = new Batch(this.cap, starTex3, false, true, 1.2);
    this.tracerB = new Batch(this.cap, tracerTexture(), false, true, 1.4);
    this.group.name = 'vfx3d';
    this.group.add(this.smoke.mesh, this.dropB.mesh, this.pieceB.mesh, this.popB.mesh, this.fire.mesh, this.glowB.mesh, this.tongueB.mesh, this.streakB.mesh, this.muzzleB.mesh, this.tracerB.mesh);
    scene.add(this.group);
  }
  get live() { return this.ps.length; }
  get liveDecals() { return this.decals.length; }

  private spawn(p: Partial<P> & { k: K; x: number; y: number; z: number; life: number }) {
    if (this.ps.length >= this.cap) { // recycle the oldest smoke first, else the oldest particle
      let idx = this.ps.findIndex((q) => q.k === K.Smoke); if (idx < 0) idx = 0;
      const old = this.ps[idx]; old.id = -1; old.follow = 0; this.pool.push(old); this.ps.splice(idx, 1);
    }
    const q = this.pool.pop() ?? ({} as P);
    q.k = p.k; q.x = p.x; q.y = p.y; q.z = p.z; q.vx = p.vx ?? 0; q.vy = p.vy ?? 0; q.vz = p.vz ?? 0;
    q.t = 0; q.life = p.life; q.s0 = p.s0 ?? 0.5; q.s1 = p.s1 ?? q.s0; q.rot = p.rot ?? 0; q.spin = p.spin ?? 0;
    q.r = p.r ?? 1; q.g = p.g ?? 1; q.b = p.b ?? 1; q.a = p.a ?? 1; q.drag = p.drag ?? 0; q.grav = p.grav ?? 0;
    q.f0 = p.f0 ?? 0; q.f1 = p.f1 ?? 15; q.delay = p.delay ?? 0; q.er = p.er ?? -1; q.eg = p.eg ?? 0; q.eb = p.eb ?? 0;
    q.id = ++this.stats.spawned; q.follow = p.follow ?? 0;
    this.ps.push(q);
    return q;
  }
  /** t257: for effects put together elsewhere (attackFx.ts). `many` = how many this device draws of `n`. */
  many(n: number) { return Math.max(1, Math.round(n * this.lowK)); }
  emit(kind: VfxKind, p: VfxPart) { this.spawn({ ...p, k: KIND[kind] }); }
  mark(kind: DecalKind, x: number, y: number, z: number, r0: number, r1: number, life: number, a: number, color = 0xffffff) { this.decal(kind, x, y, z, r0, r1, life, a, color); }
  private decal(kind: Decal['kind'], x: number, y: number, z: number, r0: number, r1: number, life: number, a: number, color = 0xffffff) {
    const max = this.tier === 'low' ? 8 : 20;
    let d = this.decalPool.pop();
    if (!d) {
      if (this.decals.length >= max) { d = this.decals.shift(); }
      else {
        const m = new THREE.Mesh(this.decalGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
        m.renderOrder = 2; this.group.add(m); d = { m, t: 0, life: 1, r0: 1, r1: 1, kind, a: 1 };
      }
    }
    const dd = d!; const mat = dd.m.material as THREE.MeshBasicMaterial;
    const map = kind === 'ring' ? ring() : kind === 'crack' ? crack() : kind === 'splash' ? splash() : scorch(); mat.color.setHex(color);
    if (mat.map !== map) { mat.map = map; mat.blending = kind === 'ring' ? THREE.AdditiveBlending : THREE.NormalBlending; mat.needsUpdate = true; }
    dd.m.position.set(x, y + (kind === 'ring' ? 0.06 : 0.03), z); dd.m.rotation.y = Math.random() * 6.28; dd.m.visible = true;
    dd.t = 0; dd.life = life; dd.r0 = r0; dd.r1 = r1; dd.kind = kind; dd.a = a; this.decals.push(dd);
  }

  /** Explosion: flash, rolling fireball flipbook, rising smoke plume, embers, sparks, ground shockwave ring and scorch.
   *  r in metres; gy = ground height under it. */
  explosion(x: number, y: number, z: number, r: number, fire: boolean, dim = 1, gy = y - 0.2) {
    this.stats.explosions++;
    const R = Math.min(6, Math.max(0.6, r)), q = () => Math.random(), n = (k: number) => Math.max(2, Math.round(k * this.lowK));
    const yc = Math.max(y, gy + R * 0.25);
    // flash
    this.spawn({ k: K.Glow, x, y: yc + R * 0.2, z, life: 0.12, s0: R * 0.9, s1: R * 1.5, r: 1, g: 0.92 * dim + 0.08, b: 0.7, a: 0.7 * dim });
    // fireball core + lobes (flipbook)
    this.spawn({ k: K.Fire, x, y: yc + R * 0.25, z, life: 0.55 + R * 0.08, s0: R * 1.0, s1: R * 1.8, rot: q() * 6.28, spin: (q() - 0.5) * 1.5, a: dim < 1 ? 0.7 : 1, vy: R * 0.6 });
    const lobes = n(fire ? 7 : 5);
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * 6.28 + q(), d = R * (0.25 + q() * 0.35);
      this.spawn({ k: K.Fire, x: x + Math.cos(a) * d, y: yc + R * (0.05 + q() * 0.5), z: z + Math.sin(a) * d, vx: Math.cos(a) * R * 1.1, vy: R * (0.5 + q() * 0.9), vz: Math.sin(a) * R * 1.1, life: 0.45 + q() * 0.35, s0: R * (0.5 + q() * 0.3), s1: R * (1.0 + q() * 0.5), rot: q() * 6.28, spin: (q() - 0.5) * 3, drag: 2.2, delay: q() * 0.06, a: dim < 1 ? 0.7 : 0.95 });
    }
    // rising fire column for big blasts
    if (R > 1.6) for (let i = 0; i < n(3); i++) this.spawn({ k: K.Fire, x: x + (q() - 0.5) * R * 0.5, y: yc + R * 0.4, z: z + (q() - 0.5) * R * 0.5, vy: R * (1.2 + q()), life: 0.7 + q() * 0.3, s0: R * 0.6, s1: R * 1.3, rot: q() * 6.28, delay: 0.08 + i * 0.05, drag: 1, a: 0.7 });
    // smoke plume: dark, rising, spreading, long lived
    const sm = n(fire ? 9 : 7);
    for (let i = 0; i < sm; i++) {
      const a = q() * 6.28, d = R * q() * 0.5;
      this.spawn({ k: K.Smoke, x: x + Math.cos(a) * d, y: yc + R * (0.3 + q() * 0.5), z: z + Math.sin(a) * d, vx: Math.cos(a) * R * 0.35, vy: R * (0.55 + q() * 0.6), vz: Math.sin(a) * R * 0.35, life: 1.6 + q() * 1.2 + R * 0.2, s0: R * (0.55 + q() * 0.3), s1: R * (1.6 + q() * 0.8), rot: q() * 6.28, spin: (q() - 0.5) * 0.8, drag: 0.8, delay: 0.2 + q() * 0.3, a: 0.9, r: fire ? 0.2 : 0.3, g: fire ? 0.19 : 0.29, b: fire ? 0.18 : 0.28 });
    }
    // ground dust ring kicked outward
    for (let i = 0; i < n(6); i++) {
      const a = (i / n(6)) * 6.28 + q();
      this.spawn({ k: K.Smoke, x: x + Math.cos(a) * R * 0.3, y: gy + 0.25, z: z + Math.sin(a) * R * 0.3, vx: Math.cos(a) * R * 2.2, vy: 0.3, vz: Math.sin(a) * R * 2.2, life: 0.9 + q() * 0.5, s0: R * 0.3, s1: R * 0.9, rot: q() * 6.28, spin: (q() - 0.5), drag: 2.5, a: 0.45, r: 0.62, g: 0.56, b: 0.46 });
    }
    // embers and sparks
    for (let i = 0; i < n(16); i++) {
      const a = q() * 6.28, e = q() * 1.2 + 0.2, sp = R * (2.5 + q() * 4);
      this.spawn({ k: K.Streak, x, y: yc + 0.1, z, vx: Math.cos(a) * Math.cos(e) * sp, vy: Math.sin(e) * sp + R, vz: Math.sin(a) * Math.cos(e) * sp, life: 0.5 + q() * 0.7, s0: 0.05 + R * 0.015, s1: 0.02, grav: 9, drag: 0.9, r: 1, g: 0.75, b: 0.35 });
    }
    for (let i = 0; i < n(8); i++) {
      const a = q() * 6.28, sp = R * (0.8 + q() * 1.5);
      this.spawn({ k: K.Glow, x, y: yc, z, vx: Math.cos(a) * sp, vy: R * (1 + q() * 1.5), vz: Math.sin(a) * sp, life: 1.0 + q() * 0.9, s0: 0.08 + R * 0.03, s1: 0.03, grav: 3.5, drag: 0.6, r: 1, g: 0.55, b: 0.15, er: 0.6, eg: 0.1, eb: 0.02 });
    }
    // ground shockwave + scorch
    if (y - gy < Math.max(3, R * 2)) this.decal('ring', x, gy, z, R * 0.4, R * 1.9, 0.42, 0.7 * dim);
    if (R >= 0.9 && y - gy < Math.max(3, R * 2)) this.decal('scorch', x, gy, z, R * 1.5, R * 1.6, 9, 0.8);
  }

  /** Bullet / metal hit: hot impact flash, ricochet sparks as streaks, a little dust. */
  sparks(p: THREE.Vector3, n: THREE.Vector3, dir: THREE.Vector3, dim = 1) {
    this.stats.sparks++;
    const q = () => Math.random(), N = Math.max(3, Math.round((this.tier === 'low' ? 5 : this.tier === 'medium' ? 8 : 12)));
    const refl = dir.clone().addScaledVector(n, -2 * dir.dot(n)).normalize();
    this.spawn({ k: K.Glow, x: p.x + n.x * 0.05, y: p.y + n.y * 0.05, z: p.z + n.z * 0.05, life: 0.07, s0: 0.25, s1: 0.55, r: 1, g: 0.85 * dim + 0.1, b: 0.5, a: 0.9 * dim });
    for (let i = 0; i < N; i++) {
      const v = refl.clone().multiplyScalar(0.45).addScaledVector(n, 0.7).add(new THREE.Vector3(q() - 0.5, q() - 0.3, q() - 0.5).multiplyScalar(1.2)).normalize().multiplyScalar(5 + q() * 8);
      this.spawn({ k: K.Streak, x: p.x + n.x * 0.04, y: p.y + n.y * 0.04, z: p.z + n.z * 0.04, vx: v.x, vy: v.y, vz: v.z, life: 0.22 + q() * 0.3, s0: 0.035, s1: 0.012, grav: 14, drag: 1.8, r: 1, g: 0.8, b: 0.4, a: dim });
    }
    for (let i = 0; i < (this.tier === 'low' ? 1 : 2); i++) this.spawn({ k: K.Smoke, x: p.x + n.x * 0.1, y: p.y + n.y * 0.1, z: p.z + n.z * 0.1, vx: n.x * 0.6 + (q() - 0.5) * 0.4, vy: n.y * 0.6 + 0.5, vz: n.z * 0.6 + (q() - 0.5) * 0.4, life: 0.6 + q() * 0.3, s0: 0.12, s1: 0.5, rot: q() * 6.28, a: 0.35, r: 0.7, g: 0.66, b: 0.58 });
  }

  private followed = new WeakMap<object, { p: P; id: number }>();

  /** Balloon burst at its actual 3D position. Balloon bombs reuse the existing explosion. */
  balloonPop(x: number, y: number, z: number, d: EnemyData, layer = false, cause = 'normal', gy = y - 1.3, shredsOnly = false) {
    const q = cosmeticRandom, style = popStyle(d);
    const R = style === 'blimp' ? Math.min(3.2, Math.max(1.6, d.radius / 16)) : Math.max(0.55, d.radius / 14 * 0.72);
    this.stats.pops++;
    if (style === 'bomb' && !shredsOnly) {
      this.stats.bombs++;
      this.explosion(x, y, z, 1.6, true, this.reduceFlash ? 0.45 : 1, gy);
    }
    const col = hexColor(d.color), light = mixColor(col, '#ffffff', 0.55);
    const [cr, cg, cb] = rgb(col), [lr, lg, lb] = rgb(light);
    if (!shredsOnly) {
      this.spawn({ k: K.Pop, x, y, z, life: style === 'blimp' ? 0.38 : 0.25, s0: R * 1.2, s1: R * 3.2, r: lr, g: lg, b: lb, a: 0.9 });
      this.spawn({ k: K.Glow, x, y, z, life: 0.1, s0: R * 1.4, s1: R * 2.3, r: cr, g: cg, b: cb, a: 0.55 });
    }
    const load = this.ps.length / this.cap;
    const base = style === 'blimp' ? 16 : layer ? 6 : 10;
    const n = Math.max(2, Math.round(base * this.lowK * (load > 0.8 ? 0.35 : load > 0.55 ? 0.65 : 1)));
    const hard = style === 'metal' || style === 'ceramic';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + q() * 0.6, up = -0.3 + q() * 1.2, sp = R * (3 + q() * 3.5);
      const confetti = !hard && style !== 'bomb' && i % 3 === 2;
      let c: [number, number, number] = confetti ? [lr, lg, lb] : [cr, cg, cb];
      if (!confetti && cause === 'ice') c = [0.75, 0.93, 1];
      else if (!confetti && cause === 'burn' && i % 2) c = [0.28, 0.23, 0.2];
      const size = R * (confetti ? 0.32 : 0.45) * (0.75 + q() * 0.5);
      this.spawn({ k: K.Piece, x: x + Math.cos(a) * R * 0.2, y, z: z + Math.sin(a) * R * 0.2,
        vx: Math.cos(a) * sp, vy: up * sp + 0.8, vz: Math.sin(a) * sp,
        life: (hard ? 0.5 : 0.7) + q() * 0.35, s0: size, s1: size * 0.7,
        rot: q() * 6.28, spin: (q() - 0.5) * 12, r: c[0], g: c[1], b: c[2], a: 1,
        drag: 2.6, grav: hard ? 7 : 2.6, f0: hard ? 2 : confetti ? 1 : 0 });
    }
    if (!shredsOnly && load < 0.8 && (style === 'metal' || cause === 'shock' || cause === 'ice' || cause === 'burn')) {
      const c = rgb(cause === 'ice' ? '#bfefff' : cause === 'burn' ? '#ff8a2a' : cause === 'shock' ? '#fff27a' : '#dce6f2');
      for (let i = 0; i < Math.max(2, Math.round(4 * this.lowK)); i++)
        this.spawn({ k: K.Streak, x, y, z, vx: (q() - 0.5) * 6, vy: q() * 4, vz: (q() - 0.5) * 6, life: 0.25 + q() * 0.2, s0: 0.035, s1: 0.012, grav: 6, r: c[0], g: c[1], b: c[2] });
    } else if (!shredsOnly && load < 0.8 && style === 'ceramic') {
      this.spawn({ k: K.Smoke, x, y, z, life: 0.6, s0: R * 0.5, s1: R * 1.5, a: 0.3, r: 0.8, g: 0.76, b: 0.68 });
    }
  }

  /** Tower / troop muzzle flash in the world, using the same star as the player's own first-person flash. */
  muzzle(a: THREE.Vector3, b: THREE.Vector3, col = '#ffd784', heavy = false) {
    this.stats.muzzles++;
    const energy = !/^#(ffd784|ffe08a|fff6d0|ffb35a|ffe9a0|ffc45a|ffb84a)$/i.test(col);
    const [r, g, bl] = rgb(energy ? col : '#ffffff');
    const size = (heavy ? 1.5 : 0.85) * (0.85 + cosmeticRandom() * 0.3);
    this.spawn({ k: K.Muzzle, x: a.x, y: a.y, z: a.z, life: heavy ? 0.12 : 0.085, s0: size, s1: size * 0.55, rot: cosmeticRandom() * 6.28, r, g, b: bl, a: 1 });
    const [gr, gg, gb] = rgb(col);
    this.spawn({ k: K.Glow, x: a.x, y: a.y, z: a.z, life: 0.08, s0: size * 0.8, s1: size * 1.2, r: gr, g: gg, b: gb, a: 0.45 });
    if (heavy && this.ps.length < this.cap * 0.75) {
      const d = b.clone().sub(a).normalize();
      this.spawn({ k: K.Smoke, x: a.x + d.x * 0.3, y: a.y + d.y * 0.3, z: a.z + d.z * 0.3, vx: d.x * 1.2, vy: 0.5, vz: d.z * 1.2,
        life: 0.65, s0: 0.25, s1: 0.9, rot: cosmeticRandom() * 6.28, a: 0.38, r: 0.65, g: 0.62, b: 0.57 });
    }
  }

  /** Hitscan tracer or energy shot between two points. Stored as a ribbon: position = head, velocity = tail (not integrated). */
  tracer(a: THREE.Vector3, b: THREE.Vector3, col: number, width = 0.08, life = 0.12, travelling = true) {
    this.stats.tracers++;
    const L = a.distanceTo(b); if (L < 0.05) return;
    const r = ((col >> 16) & 255) / 255, g = ((col >> 8) & 255) / 255, bl = (col & 255) / 255;
    // f0 = 1: a short round racing along the line; 0: a whole energy beam.
    this.spawn({ k: K.Tracer, x: b.x, y: b.y, z: b.z, vx: a.x, vy: a.y, vz: a.z, life, s0: width, s1: width * 0.65,
      r, g, b: bl, a: 0.95, f0: travelling ? 1 : 0 });
  }

  /** Travelling projectile tracer, refreshed in place while the projectile flies. */
  flightTracer(key: object, x: number, y: number, z: number, tx: number, ty: number, tz: number, col: number, width: number, alpha: number) {
    const old = this.followed.get(key);
    if (old && old.p.id === old.id && old.p.follow !== 0) {
      const p = old.p; p.x = x; p.y = y; p.z = z; p.vx = tx; p.vy = ty; p.vz = tz; p.follow = 1; p.t = 0;
      return;
    }
    this.stats.tracers++;
    const p = this.spawn({ k: K.Tracer, x, y, z, vx: tx, vy: ty, vz: tz, life: 1, s0: width, s1: width,
      r: ((col >> 16) & 255) / 255, g: ((col >> 8) & 255) / 255, b: (col & 255) / 255, a: alpha, f0: 2, follow: 1 });
    this.followed.set(key, { p, id: p.id });
  }

  /** Light impact for towers and troops: a few sparks / chips and a small dust puff. */
  impact(x: number, y: number, z: number, col = '#ffe0a0', dust = false) {
    this.stats.impacts++;
    const q = cosmeticRandom, c = rgb(col);
    this.spawn({ k: K.Glow, x, y, z, life: 0.07, s0: 0.18, s1: 0.36, r: c[0], g: c[1], b: c[2], a: 0.75 });
    const n = this.ps.length > this.cap * 0.75 ? 1 : this.tier === 'low' ? 2 : 4;
    for (let i = 0; i < n; i++) this.spawn({ k: K.Streak, x, y, z, vx: (q() - 0.5) * 5, vy: 1 + q() * 3, vz: (q() - 0.5) * 5,
      life: 0.15 + q() * 0.18, s0: 0.03, s1: 0.01, grav: 9, r: dust ? 0.8 : 1, g: dust ? 0.72 : 0.82, b: dust ? 0.58 : 0.48 });
    if (this.ps.length < this.cap * 0.65) this.spawn({ k: K.Smoke, x, y: y + 0.08, z, vy: 0.7, life: 0.4, s0: 0.12, s1: dust ? 0.55 : 0.32,
      rot: q() * 6.28, a: dust ? 0.4 : 0.22, r: dust ? 0.72 : c[0] * 0.6 + 0.2, g: dust ? 0.64 : c[1] * 0.6 + 0.2, b: dust ? 0.5 : c[2] * 0.6 + 0.2 });
  }

  /** Electric arc from a to b: a bright flickering core with a glow sheath, side branches, and crackle sparks at the target. */
  arc(a: THREE.Vector3, b: THREE.Vector3, dim = 1) {
    this.stats.arcs++;
    const L = a.distanceTo(b), segs = Math.max(4, Math.min(14, Math.round(L / 0.7))), q = () => Math.random();
    const pts: THREE.Vector3[] = [a.clone()];
    const dir = b.clone().sub(a).normalize(), side = new THREE.Vector3(0, 1, 0).cross(dir); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
    const up = dir.clone().cross(side).normalize();
    const jit = Math.min(0.6, 0.12 + L * 0.06);
    for (let i = 1; i < segs; i++) { const t = i / segs; pts.push(a.clone().lerp(b, t).addScaledVector(side, (q() - 0.5) * 2 * jit).addScaledVector(up, (q() - 0.5) * 2 * jit)); }
    pts.push(b.clone());
    const life = 0.16;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1], p1 = pts[i], len = p0.distanceTo(p1), m = p0.clone().add(p1).multiplyScalar(0.5);
      // store segment orientation later via velocity? Use rot computed in update from camera: keep world dir in vel fields.
      this.spawn({ k: K.Glow, x: m.x, y: m.y, z: m.z, life, s0: len * 1.15, s1: len * 1.15, r: 0.45, g: 0.75, b: 1, a: 0.55 * dim, vx: p1.x - p0.x, vy: p1.y - p0.y, vz: p1.z - p0.z, f0: -2 });
      this.spawn({ k: K.Glow, x: m.x, y: m.y, z: m.z, life: life * 0.8, s0: len * 1.05, s1: len * 1.05, r: 1, g: 1, b: 1, a: 0.95 * dim, vx: p1.x - p0.x, vy: p1.y - p0.y, vz: p1.z - p0.z, f0: -3 });
      if (i < pts.length - 1 && q() < 0.45 * this.lowK + 0.1) { // side branch
        const bl = 0.4 + q() * 0.9, bd = side.clone().multiplyScalar(q() < 0.5 ? 1 : -1).addScaledVector(up, (q() - 0.5) * 1.2).addScaledVector(dir, 0.4).normalize();
        const e = p1.clone().addScaledVector(bd, bl), mm = p1.clone().addScaledVector(bd, bl * 0.5);
        this.spawn({ k: K.Glow, x: mm.x, y: mm.y, z: mm.z, life: life * 0.7, s0: bl * 1.1, s1: bl * 1.1, r: 0.6, g: 0.85, b: 1, a: 0.6 * dim, vx: e.x - p1.x, vy: e.y - p1.y, vz: e.z - p1.z, f0: -2 });
      }
    }
    this.spawn({ k: K.Glow, x: b.x, y: b.y, z: b.z, life: 0.14, s0: 0.5, s1: 1.1, r: 0.7, g: 0.9, b: 1, a: 0.9 * dim });
    this.spawn({ k: K.Glow, x: a.x, y: a.y, z: a.z, life: 0.12, s0: 0.35, s1: 0.7, r: 0.7, g: 0.9, b: 1, a: 0.7 * dim });
    const N = this.tier === 'low' ? 3 : 6;
    for (let i = 0; i < N; i++) this.spawn({ k: K.Streak, x: b.x, y: b.y, z: b.z, vx: (q() - 0.5) * 7, vy: q() * 4, vz: (q() - 0.5) * 7, life: 0.2 + q() * 0.25, s0: 0.03, s1: 0.01, grav: 8, r: 0.7, g: 0.9, b: 1 });
  }

  /** Continuous fire on a burning body (keyed by uid). Call every frame while it burns; it stops emitting when not refreshed. */
  burning(id: number, x: number, y: number, z: number, s: number) {
    const f = this.flames.get(id); if (f) { f.x = x; f.y = y; f.z = z; f.s = s; (f as { seen?: number }).seen = this.clock; }
    else { this.flames.set(id, { x, y, z, s, acc: 0, smoke: 0 }); (this.flames.get(id) as { seen?: number }).seen = this.clock; }
  }
  private clock = 0;

  update(dt: number, cam: THREE.Camera) {
    this.clock += dt;
    // burning bodies: animated flame tongues + smoke wisps
    let nf = 0; const maxFlames = this.tier === 'low' ? 6 : this.tier === 'medium' ? 12 : 24;
    for (const [id, f] of this.flames) {
      const stale = ((f as { seen?: number }).seen ?? -1) < this.clock - dt - 1e-6; if (stale) { this.flames.delete(id); continue; } if (nf >= maxFlames) continue;
      nf++;
      f.acc += dt * (this.tier === 'low' ? 10 : 20); f.smoke += dt * 3;
      while (f.acc >= 1) {
        f.acc -= 1; const q = Math.random, a = q() * 6.28, d = f.s * 0.35 * Math.sqrt(q());
        this.spawn({ k: K.Tongue, x: f.x + Math.cos(a) * d, y: f.y + q() * f.s * 0.2, z: f.z + Math.sin(a) * d, vx: (q() - 0.5) * 0.3, vy: f.s * (1.2 + q() * 0.8), vz: (q() - 0.5) * 0.3, life: 0.35 + q() * 0.25, s0: f.s * (0.45 + q() * 0.3), s1: f.s * 0.15, r: 1, g: 1, b: 1, a: 0.85 });
        this.stats.flames++;
      }
      while (f.smoke >= 1) { f.smoke -= 1; const q = Math.random; this.spawn({ k: K.Smoke, x: f.x, y: f.y + f.s * 0.9, z: f.z, vx: (q() - 0.5) * 0.3, vy: 0.9 + q() * 0.4, vz: (q() - 0.5) * 0.3, life: 1.2 + q() * 0.6, s0: f.s * 0.35, s1: f.s * 1.1, rot: q() * 6.28, spin: (q() - 0.5), a: 0.28, r: 0.25, g: 0.24, b: 0.23 }); }
      if (Math.random() < dt * 6) this.spawn({ k: K.Glow, x: f.x, y: f.y + f.s * 0.5, z: f.z, vx: (Math.random() - 0.5) * 0.6, vy: 1.2 + Math.random(), vz: (Math.random() - 0.5) * 0.6, life: 0.6 + Math.random() * 0.5, s0: 0.06, s1: 0.02, r: 1, g: 0.6, b: 0.2 });
    }
    // simulate
    let w = 0;
    for (let i = 0; i < this.ps.length; i++) {
      const p = this.ps[i];
      if (p.follow) {
        if (p.follow < 0) { p.follow = 0; p.id = -1; this.pool.push(p); continue; }
        p.follow = -1; this.ps[w++] = p; continue;
      }
      if (p.delay > 0) { p.delay -= dt; this.ps[w++] = p; continue; }
      p.t += dt; if (p.t >= p.life) { p.id = -1; this.pool.push(p); continue; }
      if (p.k === K.Tracer) { this.ps[w++] = p; continue; }
      if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
      p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      this.ps[w++] = p;
    }
    this.ps.length = w;
    // build batches
    const F = this.fire, G = this.glowB, T = this.tongueB, S = this.streakB, M = this.smoke;
    F.n = G.n = T.n = S.n = M.n = this.dropB.n = 0;
    this.pieceB.n = this.popB.n = this.muzzleB.n = this.tracerB.n = 0;
    const e = cam.matrixWorld.elements, crx = e[0], cry = e[1], crz = e[2], cux = e[4], cuy = e[5], cuz = e[6];
    for (const p of this.ps) {
      if (p.delay > 0) continue;
      const u = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * u;
      let r = p.r, g = p.g, b = p.b; if (p.er >= 0) { r += (p.er - r) * u; g += (p.eg - g) * u; b += (p.eb - b) * u; }
      switch (p.k) {
        case K.Fire: F.add(p.x, p.y, p.z, s, s, p.rot, false, r, g * 0.82, b * 0.62, p.a * (u < 0.08 ? u / 0.08 : 1), p.f0 + (p.f1 - p.f0) * u, 0, 0, 0); break;
        case K.Smoke: { const fi = u < 0.15 ? u / 0.15 : 1; M.add(p.x, p.y, p.z, s, s, p.rot, false, r, g, b, p.a * fi * (1 - u) ** 1.2, p.f0 + (p.f1 - p.f0) * u, 0, 0, 0); break; }
        case K.Dust: M.add(p.x, p.y, p.z, s, s, p.rot, false, r, g, b, p.a * Math.min(1, u * 14) * (1 - u), p.f0 + (p.f1 - p.f0) * u, 0, 0, 0); break;
        case K.Tongue: T.add(p.x, p.y + s * 0.5, p.z, s * 0.7, s * 1.4, Math.sin(p.t * 20 + p.rot) * 0.15, false, r, g, b, p.a * (1 - u * u), 0, 0, 0, 0); break;
        case K.Streak: S.add(p.x, p.y, p.z, s * 1.6, Math.max(s * 3, Math.min(1.2, Math.hypot(p.vx, p.vy, p.vz) * 0.06)), 0, true, r, g, b, p.a * (1 - u), 0, p.vx, p.vy, p.vz); break;
        case K.Drop: this.dropB.add(p.x, p.y, p.z, s, Math.max(s * 1.25, Math.min(s * 5, s + Math.hypot(p.vx, p.vy, p.vz) * 0.045)), 0, true, r, g, b, p.a * (u < 0.75 ? 1 : (1 - u) * 4), 0, p.vx, p.vy, p.vz); break;
        case K.Piece: {
          const flutter = 0.3 + 0.7 * Math.abs(Math.cos(p.t * 11 + p.rot * 0.3));
          this.pieceB.add(p.x, p.y, p.z, s, s * flutter, p.rot, false, r, g, b, p.a * (u < 0.65 ? 1 : (1 - u) / 0.35), p.f0, 0, 0, 0);
          break;
        }
        case K.Pop: this.popB.add(p.x, p.y, p.z, s, s, 0, false, r, g, b, p.a * (1 - u), 0, 0, 0, 0); break;
        case K.Muzzle: this.muzzleB.add(p.x, p.y, p.z, s, s, p.rot, false, r, g, b, p.a * (1 - u * u), 0, 0, 0, 0); break;
        case K.Tracer: {
          // tail -> head
          const dx = p.x - p.vx, dy = p.y - p.vy, dz = p.z - p.vz;
          let h = 1, t = 0;
          if (p.f0 === 1) {
            const L = Math.hypot(dx, dy, dz);
            h = Math.min(1, u * 1.25 + 0.3);
            t = Math.max(0, h - Math.min(1, Math.max(0.25, 9 / Math.max(1, L))));
          }
          const hx = p.vx + dx * h, hy = p.vy + dy * h, hz = p.vz + dz * h;
          const tx = p.vx + dx * t, ty = p.vy + dy * t, tz = p.vz + dz * t;
          const alpha = p.a * (p.follow ? 1 : 1 - u * u);
          this.tracerB.add(hx, hy, hz, s * 2.8, s, 0.0022, false, r, g, b, alpha * 0.55, 0, tx, ty, tz);
          // mark the two newly added instances as endpoint ribbons
          this.tracerB.modeLast(2);
          this.tracerB.add(hx, hy, hz, s * 0.85, s, 0.0008, false, r + (1 - r) * 0.65, g + (1 - g) * 0.65, b + (1 - b) * 0.65, alpha, 0, tx, ty, tz);
          this.tracerB.modeLast(2);
          break;
        }
        case K.Glow: {
          if (p.f0 <= -2) { // oriented electric segment: project its direction onto the screen
            const sx = p.vx * crx + p.vy * cry + p.vz * crz, sy = p.vx * cux + p.vy * cuy + p.vz * cuz;
            const rot = Math.atan2(sy, sx), flick = this.reduceFlash ? 0.85 : 0.75 + 0.25 * Math.sin(this.clock * 90 + p.x * 7);
            const wide = p.f0 === -2;
            G.add(p.x, p.y, p.z, s, wide ? 0.22 : 0.06, rot, false, r, g, b, p.a * (1 - u) * flick, 0, 0, 0, 0);
          } else G.add(p.x, p.y, p.z, s, s, 0, false, r, g, b, p.a * (1 - u), 0, 0, 0, 0);
          break;
        }
      }
    }
    const dim = this.reduceFlash ? 0.55 : 1;
    F.flush(dim); G.flush(dim); T.flush(dim); S.flush(dim); M.flush(); this.dropB.flush();
    this.pieceB.flush(); this.popB.flush(dim); this.muzzleB.flush(dim); this.tracerB.flush(dim);
    // decals
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i]; d.t += dt; const u = d.t / d.life;
      if (u >= 1) { d.m.visible = false; this.decalPool.push(d); this.decals.splice(i, 1); continue; }
      const s = d.r0 + (d.r1 - d.r0) * (d.kind === 'ring' ? 1 - (1 - u) ** 2 : Math.min(1, u * 8));
      d.m.scale.set(s, 1, s);
      (d.m.material as THREE.MeshBasicMaterial).opacity = d.a * (d.kind === 'ring' && this.reduceFlash ? 0.55 : 1) * (d.kind === 'ring' ? (1 - u) ** 1.5 : u < 0.7 ? 1 : (1 - u) / 0.3);
    }
  }
}
