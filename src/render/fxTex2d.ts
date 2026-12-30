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
/** t257: ground broken by a blow, seen from above. */
export function crackSprite(): HTMLCanvasElement {
  if (crackC) return crackC; const c = document.createElement('canvas'); c.width = c.height = 192; const x = c.getContext('2d')!, r = seeded(41), g = x.createRadialGradient(96, 96, 4, 96, 96, 56); g.addColorStop(0, 'rgba(46,33,20,0.75)'); g.addColorStop(1, 'rgba(46,33,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 192, 192);
  x.strokeStyle = '#2e2114'; x.lineCap = 'round'; for (let k = 0; k < 15; k++) { let a = (k / 15) * 6.283 + r() * 0.4, px = 96 + Math.cos(a) * 10, py = 96 + Math.sin(a) * 10, w = 3.4 + r() * 1.6; while (Math.hypot(px - 96, py - 96) < 88 && w > 0.5) { a += (r() - 0.5) * 0.9; const L = 6 + r() * 8; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); px += Math.cos(a) * L; py += Math.sin(a) * L; x.lineTo(px, py); x.stroke(); w *= 0.86; } }
  return (crackC = c);
}
/** t257: something wet on the ground, in its own colour. */
export function splashSprite(col: string): HTMLCanvasElement {
  let c = splashC.get(col); if (c) return c; c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!, r = seeded(77); x.fillStyle = col;
  x.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.283, d = 34 + 9 * Math.sin(a * 3 + 1) + 6 * Math.sin(a * 7 + 2); x.lineTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); } x.fill(); for (let i = 0; i < 22; i++) { const a = r() * 6.283, d = 42 + r() * 18; x.beginPath(); x.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 1.5 + r() * 4, 0, 7); x.fill(); }
  x.globalCompositeOperation = 'source-atop'; const g = x.createRadialGradient(56, 54, 4, 64, 64, 50); g.addColorStop(0, 'rgba(255,255,255,0.4)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.35)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); splashC.set(col, c); return c;
}
