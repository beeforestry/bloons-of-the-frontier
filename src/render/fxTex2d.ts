// Procedural effect textures for the 2D map view (project-authored, generated once on a canvas).
function cvs(w: number, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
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
  let v = 0, amp = 0.5, f = 1, norm = 0;
  for (let o = 0; o < oct; o++) {
    const n = noiseField(seed + o * 17, 8 * f);
    const a = n(x * f, y * f + tphase * 1.7), b = n(x * f + 3.3, y * f + tphase * 1.7 + 5.1);
    v += amp * (a * (1 - (tphase % 1)) + b * (tphase % 1)); norm += amp; amp *= 0.5; f *= 2;
  }
  return v / norm;
}
const ATLAS = 4, TILE = 64;
let fire: HTMLCanvasElement | null = null, smoke: HTMLCanvasElement | null = null, tongue: HTMLCanvasElement | null = null, streak: HTMLCanvasElement | null = null, scorch: HTMLCanvasElement | null = null, ringC: HTMLCanvasElement | null = null;
const glows = new Map<string, HTMLCanvasElement>();

export function fireAtlas2D() {
  if (fire) return fire;
  const c = cvs(ATLAS * TILE), x = c.getContext('2d')!, img = x.createImageData(c.width, c.height);
  for (let f = 0; f < 16; f++) {
    const ox = (f % ATLAS) * TILE, oy = ((f / ATLAS) | 0) * TILE, age = f / 15;
    for (let py = 0; py < TILE; py++) for (let px = 0; px < TILE; px++) {
      const u = (px + 0.5) / TILE * 2 - 1, v = (py + 0.5) / TILE * 2 - 1, d = Math.hypot(u, v);
      // domain-warped turbulence so the fireball has torn, licking edges instead of a smooth ball
      const wx = fbm(5, u * 1.5 + 2, v * 1.5 + 2, age * 2, 3), wy = fbm(9, u * 1.5 + 6, v * 1.5 + 1, age * 2, 3);
      const n = fbm(11, u * 3.2 + 4 + (wx - 0.5) * 1.6, v * 3.2 + 4 - age * 1.3 + (wy - 0.5) * 1.6, age * 3.2, 5);
      const n2 = fbm(29, u * 5 + 1, v * 5 + 2 - age * 1.6, age * 4.5, 3);
      const edge = d + (n - 0.5) * (1.25 + age * 0.7) + (n2 - 0.5) * 0.45, rad = 0.58 + age * 0.36;
      let a = Math.max(0, Math.min(1, (rad - edge) / 0.10)); a = a * a * (3 - 2 * a); a *= 1 - age * age * 0.75;
      let heat = Math.max(0, 1 - edge / rad) * (1 - age * 0.75) + (n - 0.5) * 0.55 + (n2 - 0.5) * 0.25; heat = Math.max(0, Math.min(1, heat));
      let r: number, g: number, b: number;
      if (heat > 0.78) { const k = (heat - 0.78) / 0.22; r = 255; g = 225 + 30 * k; b = 140 + 110 * k; }
      else if (heat > 0.5) { const k = (heat - 0.5) / 0.28; r = 255; g = 140 + 85 * k; b = 30 + 110 * k; }
      else if (heat > 0.25) { const k = (heat - 0.25) / 0.25; r = 200 + 55 * k; g = 40 + 100 * k; b = 8 + 22 * k; }
      else { const k = heat / 0.25; const s = 40 + 30 * age; r = s + (200 - s) * k * 0.6; g = s * 0.8 + 40 * k; b = s * 0.75 + 8 * k; }
      const i = ((oy + py) * c.width + ox + px) * 4; img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = a * 255;
    }
  }
  x.putImageData(img, 0, 0); fire = c; return c;
}
export function smokeAtlas2D() {
  if (smoke) return smoke;
  const c = cvs(ATLAS * TILE), x = c.getContext('2d')!, img = x.createImageData(c.width, c.height);
  for (let f = 0; f < 16; f++) {
    const ox = (f % ATLAS) * TILE, oy = ((f / ATLAS) | 0) * TILE, age = f / 15;
    for (let py = 0; py < TILE; py++) for (let px = 0; px < TILE; px++) {
      const u = (px + 0.5) / TILE * 2 - 1, v = (py + 0.5) / TILE * 2 - 1, d = Math.hypot(u, v);
      const n = fbm(71, u * 1.4 + 2, v * 1.4 + 2, age * 2.6, 5), n2 = fbm(131, u * 3 + 7, v * 3 + 1, age * 4, 3);
      const edge = d + (n - 0.5) * 0.7 + (n2 - 0.5) * 0.25, rad = 0.55 + age * 0.42;
      let a = Math.max(0, Math.min(1, (rad - edge) / 0.34)); a = a * a * (3 - 2 * a); a *= (1 - age * 0.7) * (0.55 + n2 * 0.45);
      const light = 0.55 + 0.45 * n + 0.25 * (-v) * 0.5, soot = 1 - age * 0.35;
      const i = ((oy + py) * c.width + ox + px) * 4;
      img.data[i] = 255 * Math.min(1, light) * soot; img.data[i + 1] = 255 * Math.min(1, light * 0.98) * soot; img.data[i + 2] = 255 * Math.min(1, light * 0.95) * soot; img.data[i + 3] = a * 255;
    }
  }
  x.putImageData(img, 0, 0); smoke = c; return c;
}
export function glowSprite(col: string) {
  let c = glows.get(col); if (c) return c;
  c = cvs(64); const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, col); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); glows.set(col, c); return c;
}
export function tongueSprite() {
  if (tongue) return tongue;
  const W = 64, H = 128, c = cvs(W, H), x = c.getContext('2d')!, img = x.createImageData(W, H);
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const u = (px + 0.5) / W * 2 - 1, t = 1 - (py + 0.5) / H;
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
  x.putImageData(img, 0, 0); tongue = c; return c;
}
export function streakSprite() {
  if (streak) return streak;
  const W = 32, H = 128, c = cvs(W, H), x = c.getContext('2d')!, img = x.createImageData(W, H);
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const u = Math.abs((px + 0.5) / W * 2 - 1), t = (py + 0.5) / H, wdt = 0.12 + 0.5 * (1 - t) ** 0.7;
    const a = Math.max(0, 1 - u / wdt) ** 1.6 * (1 - t) ** 1.3, core = Math.max(0, 1 - u / (wdt * 0.4)) * (1 - t);
    const i = (py * W + px) * 4; img.data[i] = 255; img.data[i + 1] = 200 + 55 * core; img.data[i + 2] = 120 + 135 * core; img.data[i + 3] = a * 255;
  }
  x.putImageData(img, 0, 0); streak = c; return c;
}
export function ringSprite() {
  if (ringC) return ringC;
  const c = cvs(128), x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,230,190,0)'); g.addColorStop(0.62, 'rgba(255,220,170,0)'); g.addColorStop(0.8, 'rgba(255,236,200,0.55)'); g.addColorStop(0.9, 'rgba(255,250,235,0.95)'); g.addColorStop(0.97, 'rgba(255,200,140,0.25)'); g.addColorStop(1, 'rgba(255,200,140,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); ringC = c; return c;
}
export function scorchSprite() {
  if (scorch) return scorch;
  const c = cvs(128), x = c.getContext('2d')!, img = x.createImageData(128, 128);
  for (let py = 0; py < 128; py++) for (let px = 0; px < 128; px++) {
    const u = (px + 0.5) / 64 - 1, v = (py + 0.5) / 64 - 1, d = Math.hypot(u, v), n = fbm(307, u * 2 + 5, v * 2 + 5, 0.2, 4);
    const e = d + (n - 0.5) * 0.45; let a = Math.max(0, Math.min(1, (0.92 - e) / 0.4)); a *= 0.55 + 0.45 * (1 - d);
    const i = (py * 128 + px) * 4, k = Math.min(1, d * 1.2); img.data[i] = 14 + 30 * k; img.data[i + 1] = 11 + 22 * k; img.data[i + 2] = 9 + 16 * k; img.data[i + 3] = a * 235;
  }
  x.putImageData(img, 0, 0); scorch = c; return c;
}

let crackC: HTMLCanvasElement | null = null; const splashC = new Map<string, HTMLCanvasElement>();
const seeded = (seed: number) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
/** t257: ground broken by a blow, seen from above: a churned middle, and jagged cracks that fork and thin out, each with a lit edge. */
export function crackSprite(): HTMLCanvasElement {
  if (crackC) return crackC; const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d')!, img = x.createImageData(N, N), r = seeded(41);
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) { const u = (px + 0.5) / 128 - 1, v = (py + 0.5) / 128 - 1, d = Math.hypot(u, v), n = fbm(301, u * 3 + 4, v * 3 + 4, 0.3, 5), n2 = fbm(307, u * 9 + 4, v * 9 + 4, 0.6, 3), a = Math.max(0, Math.min(1, (0.6 - d - (n - 0.5) * 1.1) / 0.45)), k = 0.55 + n2 * 0.9, i = (py * N + px) * 4; img.data[i] = 84 * k; img.data[i + 1] = 63 * k; img.data[i + 2] = 42 * k; img.data[i + 3] = a * 190; }
  x.putImageData(img, 0, 0); x.lineCap = 'round'; x.lineJoin = 'bevel';
  const run = (px: number, py: number, a: number, w: number, deep: number) => {
    const P: [number, number, number][] = [[px, py, w]]; while (w > 0.35 && Math.hypot(px - 128, py - 128) < 122) { const t = a + (r() - 0.5) * 1.5, L = 5 + r() * 11; px += Math.cos(t) * L; py += Math.sin(t) * L; w *= 0.84 + r() * 0.08; P.push([px, py, w]); if (deep < 2 && r() < 0.26) run(px, py, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), w * 0.6, deep + 1); }
    for (const [o, col, m] of [[0.9, 'rgba(214,186,146,0.4)', 1.1], [0, 'rgba(30,20,12,0.82)', 1]] as const) { x.strokeStyle = col; for (let i = 1; i < P.length; i++) { x.lineWidth = P[i][2] * m; x.beginPath(); x.moveTo(P[i - 1][0] + o, P[i - 1][1] + o); x.lineTo(P[i][0] + o, P[i][1] + o); x.stroke(); } }
  };
  for (let k = 0; k < 11; k++) { const a = (k / 11) * 6.283 + (r() - 0.5) * 0.7, d = 12 + r() * 26; run(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, a, 1.7 + r() * 1.7, 0); }
  return (crackC = c);
}
/** t257: something wet on the ground, in its own colour: an uneven pool with drops flung out round it, swollen at the rim, with the light on it from the upper left. */
export function splashSprite(col: string): HTMLCanvasElement {
  const have = splashC.get(col); if (have) return have;
  const N = 160, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d')!, img = x.createImageData(N, N), r = seeded(77), H = new Float32Array(N * N), hex = parseInt(col.slice(1), 16), cr = hex >> 16, cg = (hex >> 8) & 255, cb = hex & 255;
  const D = Array.from({ length: 34 }, () => { const a = r() * 6.283, d = 0.5 + r() * 0.42, q = 0.012 + r() * r() * 0.055; return [Math.cos(a), Math.sin(a), d, q, 1 + r() * 1.6]; });
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    const u = (px + 0.5) / (N / 2) - 1, v = (py + 0.5) / (N / 2) - 1, d = Math.hypot(u, v), n = fbm(203, u * 2.6 + 5, v * 2.6 + 5, 0.4, 4), n2 = fbm(211, u * 7 + 3, v * 7 + 3, 0.2, 3);
    let h = (0.54 - d - (n - 0.5) * 0.95 - (n2 - 0.5) * 0.12) / 0.16;
    for (const q of D) { const al = u * q[0] + v * q[1] - q[2], ac = v * q[0] - u * q[1]; h = Math.max(h, (q[3] - Math.hypot(al / q[4], ac)) / 0.035); } // drops, drawn out the way they flew
    H[py * N + px] = h;
  }
  const lift = (h: number) => { const k = Math.max(0, Math.min(1, h)); return k * k * (3 - 2 * k) + 0.0; };
  for (let py = 1; py < N - 1; py++) for (let px = 1; px < N - 1; px++) {
    const i = py * N + px, h = H[i]; if (h <= 0) continue; const b = fbm(219, px * 0.06, py * 0.06, 0.7, 3) * 0.5, gx = (lift(H[i + 1]) - lift(H[i - 1])) * 1.6 + (H[i + 1] - H[i - 1]) * 0.05, gy = (lift(H[i + N]) - lift(H[i - N])) * 1.6 + (H[i + N] - H[i - N]) * 0.05, L = 1 / Math.hypot(gx, gy, 1), nl = (gx * 0.5 + gy * 0.6 + 0.62) * L, sp = Math.max(0, nl) ** 14 * 1.5, deep = Math.min(1, h / 2.2);
    const k = 0.42 + 0.5 * Math.max(0, Math.min(1.3, nl * 1.15)) - deep * 0.16 + (b - 0.25) * 0.5; const o = i * 4; img.data[o] = Math.min(255, cr * k + 255 * sp * 0.5); img.data[o + 1] = Math.min(255, cg * k + 255 * sp * 0.5); img.data[o + 2] = Math.min(255, cb * k + 235 * sp * 0.5); img.data[o + 3] = 255 * Math.min(1, h * 3) * (0.74 + 0.22 * deep);
  }
  x.putImageData(img, 0, 0); splashC.set(col, c); return c;
}

const clodC = new Map<string, HTMLCanvasElement>();
/** t257: a clod of earth with broken faces, or (wet) a round drop with a glint. */
export function clodSprite(col: string, wet: boolean): HTMLCanvasElement {
  let c = clodC.get(col); if (c) return c; c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d')!, r = seeded(col.length * 31 + parseInt(col.slice(1, 5), 16));
  x.fillStyle = col; x.beginPath(); if (wet) { x.moveTo(3, 24); x.quadraticCurveTo(20, 12, 34, 13); x.arc(34, 24, 11, -1.57, 1.57); x.quadraticCurveTo(20, 36, 3, 24); } /* a tail behind it */ else for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, d = 14 + r() * 8; x.lineTo(24 + Math.cos(a) * d, 24 + Math.sin(a) * d); } x.closePath(); x.fill(); x.globalCompositeOperation = 'source-atop';
  if (!wet) for (let i = 0; i < 5; i++) { x.fillStyle = i % 2 ? 'rgba(0,0,0,0.22)' : 'rgba(255,235,200,0.16)'; x.beginPath(); for (let k = 0; k < 3; k++) x.lineTo(r() * 48, r() * 48); x.fill(); }
  const g = wet ? x.createRadialGradient(33, 19, 1, 32, 24, 17) : x.createRadialGradient(17, 15, 1, 24, 24, 24); g.addColorStop(0, wet ? 'rgba(255,255,255,0.85)' : 'rgba(255,240,215,0.45)'); g.addColorStop(wet ? 0.28 : 0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)'); x.fillStyle = g; x.fillRect(0, 0, 48, 48); clodC.set(col, c); return c;
}
