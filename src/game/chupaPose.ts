// t289: how the Chupacabra holds himself, for both views and for his pictures: the map's sheet is rendered from these poses (art_src/topdown/chupa_dump.ts writes them out
// for Blender), first person bends his model with them (fps/chupa3d.ts). Pure drawing: nothing here touches a rule.
// One skin over 31 bones: a gaunt hunter on four long limbs who can stand up on his hind legs to hold somebody. Every bone is given as where it is now times where it
// was when the skin was made (REST); which bones a spot of skin follows is worked out from where it lies (chupaSkin), here and in chupa.py alike.
// x = ahead, y = up, z = to his right, in units of UNIT metres.
export const CHUPA_UNIT = 0.6;
export const CHUPA_BONES = ['pelvis', 'spine1', 'spine2', 'chest', 'neck1', 'neck2', 'head', 'jaw', 'earL', 'earR', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'metaL', 'footL', 'thighR', 'shinR', 'metaR', 'footR', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5'] as const;
export const CBONES = CHUPA_BONES.length;
const TAU = Math.PI * 2, D = Math.PI / 180, SEG = 0.42, NECK = 0.27, ARM = [0.80, 0.86], LEG = [0.86, 0.90], META = 0.52, TAIL = 0.46;
type P3 = [number, number, number];
/** One way of standing. p = the hips; a = which way each piece of the spine looks, degrees up from straight ahead: three of the back, the chest, two of the neck, the head; jaw 0..1; ears laid back 0..1;
 *  wrists and which way the claws point, the balls of the feet, how far the long foot leans forward over them (degrees), all left then right; the tail: how steeply it leaves and ends (degrees up), its bend to the side. */
interface Stance { p: [number, number]; a: number[]; jaw: number; ear: number; look: number; w: [P3, P3]; cl: [P3, P3]; f: [P3, P3]; m: [number, number]; toe: [number, number]; t: [number, number, number] }
export interface ChupaIn {
  /** the stride, radians; how much of a stride; how much of it is a bound */ walk: number; go: number; run: number;
  /** 0..1 pressed to the ground before a leap */ coil: number; /** 0..1 through the air, < 0 = on the ground */ leap: number;
  /** 0..1 upright, holding somebody and drinking */ drain: number; /** 0..1 reared up at a group, claws spread */ hiss: number;
  /** 0..1 sprawled after a leap that met nobody */ miss: number; /** 0..1 through a swipe of the claws, < 0 = none */ swipe: number; /** 0..1 over on his side */ dead: number; t: number;
}
export const chupaRest = (): ChupaIn => ({ walk: 0, go: 0, run: 0, coil: 0, leap: -1, drain: 0, hiss: 0, miss: 0, swipe: -1, dead: 0, t: 0 });

const mix = (a: number, b: number, k: number) => a + (b - a) * k, mix3 = (a: P3, b: P3, k: number): P3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const ss = (x: number, a = 0, b = 1) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, sin = Math.sin, cos = Math.cos, up0 = Math.max;
function blend(a: Stance, b: Stance, k: number): Stance {
  if (k <= 0) return a; if (k >= 1) return b; const two = (x: [P3, P3], y: [P3, P3]): [P3, P3] => [mix3(x[0], y[0], k), mix3(x[1], y[1], k)], n = (x: number[], y: number[]) => x.map((v, i) => mix(v, y[i], k));
  return { p: n(a.p, b.p) as [number, number], a: n(a.a, b.a), jaw: mix(a.jaw, b.jaw, k), ear: mix(a.ear, b.ear, k), look: mix(a.look, b.look, k), w: two(a.w, b.w), cl: two(a.cl, b.cl), f: two(a.f, b.f), m: n(a.m, b.m) as [number, number], toe: n(a.toe, b.toe) as [number, number], t: n(a.t, b.t) as [number, number, number] };
}
/** On all fours, back arched, head low: still, or prowling. */
function prowl(q: ChupaIn): Stance {
  const g = q.go, w = q.walk, br = 0.02 * sin(q.t * 2.2) * (1 - g), bob = 0.05 * sin(w * 2 + 0.6) * g;
  const fore = (s: number): P3 => { const ph = w + (s > 0 ? 0 : Math.PI); return [0.66 + cos(ph) * 0.60 * g, 0.17 + up0(0, sin(ph)) * 0.34 * g, s * 0.40]; }, hind = (s: number): [P3, number] => { const ph = w + (s > 0 ? Math.PI : 0) + 0.5; return [[-0.72 + cos(ph) * 0.60 * g + (1 - g) * s * 0.10, 0.10 + up0(0, sin(ph)) * 0.30 * g, s * 0.36], up0(0, sin(ph)) * g]; };
  const L = hind(-1), R = hind(1), c = (s: number): P3 => { const u = up0(0, sin(w + (s > 0 ? 0 : Math.PI))) * g; return [1 - 0.5 * u, -0.10 - 0.8 * u, s * 0.14]; };
  return { p: [-0.85, 1.60 + br + bob], a: [23 + 3 * sin(w) * g, 4, -11, -6 - 3 * sin(w) * g, 34 - 16 * g, 30 - 10 * g, -14 + 8 * g + 3 * sin(q.t * 1.7)], jaw: 0.12 + 0.05 * sin(q.t * 2.2), ear: 0.1 + 0.12 * (sin(q.t * 5.3) > 0.93 ? 1 : 0), look: 0.10 * sin(q.t * 0.9) * (1 - g), w: [fore(-1), fore(1)], cl: [c(-1), c(1)], f: [L[0], R[0]], m: [24 + 22 * L[1], 24 + 22 * R[1]], toe: [-35 * L[1], -35 * R[1]], t: [-22, 14, 0.34 * sin(w) * g + 0.28 * sin(q.t * 1.3)] };
}
/** Bounding along: both hind legs at once, the back opening and closing like a spring. */
function bound(q: ChupaIn): Stance {
  const w = q.walk, s = sin(w), c = cos(w), open = 0.5 + 0.5 * c, hw = w + 2.5, air = 0.16 * up0(0, sin(w + 0.9));
  const F = (z: number): P3 => [0.72 + cos(w - z * 0.18) * 0.98, 0.18 + up0(0, sin(w - z * 0.18)) * 0.62, z * 0.34], H = (z: number): P3 => [-0.62 + cos(hw - z * 0.14) * 1.02, 0.10 + up0(0, sin(hw - z * 0.14)) * 0.52, z * 0.42];
  const h = up0(0, sin(hw)); return { p: [-0.72 - 0.16 * open, 1.46 + air], a: [mix(46, 8, open) + 8 * s, mix(2, 6, open), mix(-40, 2, open), mix(-24, 6, open) - 6 * s, 20, 18, -12], jaw: 0.3, ear: 0.85, look: 0, w: [F(-1), F(1)], cl: [[1, -0.3 - up0(0, s) * 0.9, -0.1], [1, -0.3 - up0(0, s) * 0.9, 0.1]], f: [H(-1), H(1)], m: [30 + 42 * h, 30 + 42 * h], toe: [-45 * h, -45 * h], t: [6 + 14 * s, 24, 0.12 * s] };
}
/** Pressed flat, haunches under him, eyes on you. */
function coiled(q: ChupaIn): Stance {
  const sh = 0.012 * sin(q.t * 41), wig = 0.05 * sin(q.t * 13);
  return { p: [-0.98 + sh, 1.10], a: [4, -12, -16, -6, 26, 8, 2], jaw: 0.42, ear: 1, look: 0, w: [[0.92, 0.17, -0.50], [0.98, 0.17, 0.50]], cl: [[1, -0.1, -0.2], [1, -0.1, 0.2]], f: [[-0.56, 0.10, -0.50], [-0.50, 0.10, 0.50]], m: [46, 46], toe: [0, 0], t: [10, 34, 0.5 * sin(q.t * 9) + wig] };
}
/** In the air: first one long line, then everything forward to grab. */
function flying(u: number): Stance {
  const A: Stance = { p: [-0.80, 1.62], a: [14, 8, 4, 4, 14, 8, -2], jaw: 0.7, ear: 1, look: 0, w: [[1.62, 1.86, -0.34], [1.70, 1.74, 0.34]], cl: [[1, 0.25, -0.15], [1, 0.25, 0.15]], f: [[-2.20, 0.95, -0.34], [-2.10, 0.85, 0.34]], m: [118, 118], toe: [-95, -95], t: [4, 10, 0] };
  const B: Stance = { p: [-0.50, 1.42], a: [44, 38, 30, 24, 22, 2, -18], jaw: 1, ear: 0.9, look: 0, w: [[1.50, 2.10, -0.72], [1.50, 2.10, 0.72]], cl: [[0.85, 0.1, 0.35], [0.85, 0.1, -0.35]], f: [[0.16, 0.42, -0.48], [0.22, 0.42, 0.48]], m: [10, 10], toe: [25, 25], t: [-30, 30, 0] };
  return blend(A, B, ss(u, 0.42, 0.95));
}
/** Upright behind his claws, mouth at the neck of whoever he has. */
function drinking(q: ChupaIn): Stance {
  const g = sin(q.t * 7.5), k = 0.5 + 0.5 * g;
  return { p: [-0.34, 1.34 - 0.03 * k], a: [74, 66, 52 + 2 * g, 34 + 3 * g, 14, -10 - 3 * g, -36 - 7 * k], jaw: 0.72 - 0.25 * k, ear: 0.55 + 0.15 * g, look: 0, w: [[1.12, 2.05, -0.46], [1.16, 1.84, 0.46]], cl: [[0.55, -0.2, 0.80], [0.55, -0.2, -0.80]], f: [[-0.16, 0.10, -0.52], [-0.02, 0.10, 0.52]], m: [22, 22], toe: [0, 0], t: [-34, 26, 0.55 * sin(q.t * 3.1)] };
}
/** Reared up at too many of them at once. */
function hissing(q: ChupaIn): Stance {
  const a = sin(q.t * 6), b = sin(q.t * 23) * 0.5;
  return { p: [-0.74, 1.46], a: [44, 40, 32, 26 + b, 50, 22, -10 + b], jaw: 1, ear: 0, look: 0.12 * a, w: [[0.86, 1.72 + 0.05 * a, -0.92], [0.86, 1.78 - 0.05 * a, 0.92]], cl: [[0.75, 0.35, -0.55], [0.75, 0.35, 0.55]], f: [[-0.62, 0.10, -0.50], [-0.40, 0.10, 0.50]], m: [26, 26], toe: [0, 0], t: [30, 62, 0.4 * a] };
}
/** All over the place after landing on nothing. */
function sprawled(q: ChupaIn): Stance {
  const a = sin(q.t * 4.2);
  return { p: [-0.86, 1.12], a: [-8, -16, -18, -8, 2, -8 + 6 * a, -24 + 6 * a], jaw: 0.5, ear: 0.7, look: 0.35 * a, w: [[0.74, 0.17, -0.98], [0.62, 0.17, 1.02]], cl: [[0.8, -0.1, -0.6], [0.8, -0.1, 0.6]], f: [[-0.96, 0.10, -0.74], [-0.60, 0.10, 0.78]], m: [34, 40], toe: [0, 0], t: [-10, 6, 0.3 * a] };
}
function limp(s: Stance): Stance { return { ...s, p: [-0.80, 1.55], a: [26, 2, -22, -20, -8, -22, -34], jaw: 0.55, ear: 0.6, look: 0, w: [[1.06, 0.50, -0.14], [0.66, 0.34, 0.06]], cl: [[0.6, -0.8, 0], [0.5, -0.85, 0]], f: [[-0.42, 0.10, -0.12], [-1.02, 0.14, 0.05]], m: [50, 62], toe: [-40, -40], t: [-26, -6, 0.5] }; }
function swiped(s: Stance, u: number): Stance {
  const up = ss(u, 0, 0.32) * (1 - ss(u, 0.36, 0.52)), hit = ss(u, 0.36, 0.52) * (1 - ss(u, 0.62, 1)), a = s.a.map((v, i) => v + (i < 4 ? 22 - i * 2 : i < 6 ? -8 : -10) * up + (i < 4 ? 6 : -4) * hit);
  const w = s.w.map((q, i) => mix3(mix3(q, [0.86 - i * 0.12, 2.45, (i ? 1 : -1) * 0.62], up), [1.66 - i * 0.24, 1.10 + i * 0.2, (i ? -1 : 1) * 0.10], hit)) as [P3, P3], cl = s.cl.map((q) => mix3(mix3(q, [0.7, 0.7, 0], up), [0.45, -0.85, 0], hit)) as [P3, P3]; return { ...s, a, w, cl, jaw: mix(s.jaw, 0.9, Math.max(up, hit)) };
}

export class ChupaPose {
  /** Where every bone is (4 x 4, column by column), and the same from where it was in REST: what the skin needs. */
  readonly m = new Float32Array(CBONES * 16); readonly s = new Float32Array(CBONES * 16);
  private put(b: number, o: P3, x: P3, y: P3) {
    let L = Math.hypot(x[0], x[1], x[2]) || 1; const X0 = x[0] / L, X1 = x[1] / L, X2 = x[2] / L, d = y[0] * X0 + y[1] * X1 + y[2] * X2; let a = y[0] - X0 * d, c = y[1] - X1 * d, e = y[2] - X2 * d; L = Math.hypot(a, c, e); if (L < 1e-5) { a = -X1; c = X0; e = 0; L = Math.hypot(a, c) || 1; } a /= L; c /= L; e /= L;
    const m = this.m, i = b * 16; m[i] = X0; m[i + 1] = X1; m[i + 2] = X2; m[i + 3] = 0; m[i + 4] = a; m[i + 5] = c; m[i + 6] = e; m[i + 7] = 0; m[i + 8] = X1 * e - X2 * c; m[i + 9] = X2 * a - X0 * e; m[i + 10] = X0 * c - X1 * a; m[i + 11] = 0; m[i + 12] = o[0]; m[i + 13] = o[1]; m[i + 14] = o[2]; m[i + 15] = 1;
  }
  /** A spot given in a bone's own axes. */
  at(b: number, x: number, y: number, z: number): P3 { const m = this.m, i = b * 16; return [m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12], m[i + 1] * x + m[i + 5] * y + m[i + 9] * z + m[i + 13], m[i + 2] * x + m[i + 6] * y + m[i + 10] * z + m[i + 14]]; }
  private limb(b: number, s: P3, e: P3, len: readonly number[], pole: P3): P3 {
    const [A, B] = len; let dx = e[0] - s[0], dy = e[1] - s[1], dz = e[2] - s[2], L = Math.hypot(dx, dy, dz) || 1e-4; dx /= L; dy /= L; dz /= L; L = Math.max(Math.min(L, (A + B) * 0.995), Math.abs(A - B) + 0.12);
    const ca = Math.max(-1, Math.min(1, (A * A + L * L - B * B) / (2 * A * L))), sa = Math.sqrt(1 - ca * ca), d = pole[0] * dx + pole[1] * dy + pole[2] * dz; let px = pole[0] - dx * d, py = pole[1] - dy * d, pz = pole[2] - dz * d; const q = Math.hypot(px, py, pz) || 1; px /= q; py /= q; pz /= q;
    const k: P3 = [s[0] + (dx * ca + px * sa) * A, s[1] + (dy * ca + py * sa) * A, s[2] + (dz * ca + pz * sa) * A], end: P3 = [s[0] + dx * L, s[1] + dy * L, s[2] + dz * L];
    this.put(b, s, [k[0] - s[0], k[1] - s[1], k[2] - s[2]], [px, py, pz]); this.put(b + 1, k, [end[0] - k[0], end[1] - k[1], end[2] - k[2]], [px, py, pz]); return end;
  }
  set(q: ChupaIn): this {
    let s = prowl(q); if (q.run > 0) s = blend(s, bound(q), ss(q.run)); if (q.swipe >= 0 && q.swipe < 1) s = swiped(s, q.swipe); if (q.miss > 0) s = blend(s, sprawled(q), ss(q.miss)); if (q.hiss > 0) s = blend(s, hissing(q), ss(q.hiss));
    if (q.coil > 0) s = blend(s, coiled(q), ss(q.coil)); if (q.leap >= 0) s = blend(s, flying(q.leap), ss(q.leap, 0, 0.14)); if (q.drain > 0) s = blend(s, drinking(q), ss(q.drain)); if (q.dead > 0) s = blend(s, limp(s), ss(q.dead)); return this.hold(s, ss(q.dead));
  }
  /** (for REST too: with his mouth open and his ears up, so that lips and jaw are well apart) */ hold(s: Stance, over: number): this {
    let o: P3 = [s.p[0], s.p[1], 0]; const way = (a: number, z = 0): P3 => [Math.cos(a * D), Math.sin(a * D), z], back = (a: number): P3 => [-Math.sin(a * D), Math.cos(a * D), 0], step = (p: P3, a: number, l: number, z = 0): P3 => { const d = way(a, z), n = l / Math.hypot(...d); return [p[0] + d[0] * n, p[1] + d[1] * n, p[2] + d[2] * n]; };
    for (let i = 0; i < 4; i++) { this.put(i, o, way(s.a[i]), back(s.a[i])); if (i < 3) o = step(o, s.a[i], SEG); }
    o = this.at(3, 0.50, 0.08, 0); for (let i = 4; i < 6; i++) { const z = s.look * (i - 3) * 0.5; this.put(i, o, way(s.a[i], z), back(s.a[i])); o = step(o, s.a[i], NECK, z); }
    this.put(6, o, way(s.a[6], s.look * 1.6), back(s.a[6])); { const j = s.jaw * 34 * D, c = Math.cos(j), n = Math.sin(j), x = this.at(6, c, -n, 0), y = this.at(6, n, c, 0), O = this.at(6, 0, 0, 0); this.put(7, this.at(6, 0.13, -0.10, 0), [x[0] - O[0], x[1] - O[1], x[2] - O[2]], [y[0] - O[0], y[1] - O[1], y[2] - O[2]]); }
    for (const [b, z] of [[8, -1], [9, 1]]) { const O = this.at(6, 0, 0, 0), r = (100 + s.ear * 52) * D, x = this.at(6, Math.cos(r), Math.sin(r), z * (0.62 - 0.30 * s.ear)), y = this.at(6, 1, 0.1 + 0.9 * s.ear, z * 0.55); this.put(b, this.at(6, 0.02, 0.22, z * 0.19), [x[0] - O[0], x[1] - O[1], x[2] - O[2]], [y[0] - O[0], y[1] - O[1], y[2] - O[2]]); }
    for (let i = 0; i < 2; i++) {
      const z = i ? 1 : -1, w = this.limb(10 + i * 3, this.at(3, 0.14, -0.12, z * 0.36), s.w[i], ARM, [-0.75, 0.10, z * 0.55]); this.put(12 + i * 3, w, s.cl[i], [0.1, 1, 0]);
      const ma = s.m[i] * D, an: P3 = [s.f[i][0] - Math.sin(ma) * META, s.f[i][1] + Math.cos(ma) * META, s.f[i][2]], e = this.limb(16 + i * 4, this.at(0, -0.04, -0.10, z * 0.26), an, LEG, [1, 0.25, z * 0.30]), f = s.f[i], d: P3 = [f[0] - an[0], f[1] - an[1], f[2] - an[2]]; this.put(18 + i * 4, e, d, [d[1] > 0 ? -1 : 1, 0.3, 0]);
      const t = s.toe[i] * D, n = Math.hypot(...d) || 1; this.put(19 + i * 4, [e[0] + (d[0] / n) * META, e[1] + (d[1] / n) * META, e[2] + (d[2] / n) * META], [Math.cos(t), Math.sin(t), z * 0.14], [-Math.sin(t), Math.cos(t), 0]);
    }
    o = this.at(0, -0.26, 0.06, 0); for (let i = 0; i < 5; i++) { const el = mix(s.t[0], s.t[1], i / 4) * D, az = s.t[2] * (0.4 + i * 0.35); let d: P3 = [-Math.cos(el) * Math.cos(az), Math.sin(el), Math.sin(az) * Math.cos(el)]; if (!over && o[1] + d[1] * TAIL < 0.10) { d = [d[0], (0.10 - o[1]) / TAIL, d[2]]; } this.put(24 + i, o, d, [0.1, 1, 0]); const n = TAIL / Math.hypot(...d); o = [o[0] + d[0] * n, o[1] + d[1] * n, o[2] + d[2] * n]; }
    if (over) { const a = over * 1.5, c = Math.cos(a), n = Math.sin(a), my = mix(1.45, 0.34, over) + 0.5 * Math.sin(Math.PI * over) * 0.5, m = this.m; for (let i = 0; i < m.length; i += 4) { const k = m[i + 3], y = m[i + 1] - k * 1.45, z = m[i + 2]; m[i + 1] = y * c - z * n + k * my; m[i + 2] = y * n + z * c; } for (const b of [12, 14, 15, 25, 26, 27, 28]) m[b * 16 + 13] = Math.max(m[b * 16 + 13], 0.06 * over); } // (hands and tail lie on the ground, not in it)
    const m = this.m, S = this.s, R = REST; for (let b = 0; b < CBONES; b++) { const i = b * 16; for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) S[i + c * 4 + r] = m[i + r] * R[i + c * 4] + m[i + 4 + r] * R[i + c * 4 + 1] + m[i + 8 + r] * R[i + c * 4 + 2] + m[i + 12 + r] * R[i + c * 4 + 3]; S[i + 3] = S[i + 7] = S[i + 11] = 0; S[i + 15] = 1; }
    return this;
  }
}
/** From the world into every bone's own axes, as he stood when the skin was made: filled from a pose held with an identity here. */
const REST = new Float32Array(CBONES * 16);
const REST_AT = (() => { const p = new ChupaPose(); p.hold({ ...prowl(chupaRest()), jaw: 0.55, look: 0, ear: 0.1 }, 0); const M = p.m.slice(); for (let b = 0; b < CBONES; b++) { const i = b * 16; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) REST[i + c * 4 + r] = M[i + r * 4 + c]; for (let r = 0; r < 3; r++) REST[i + 12 + r] = -(M[i + r * 4] * M[i + 12] + M[i + r * 4 + 1] * M[i + 13] + M[i + r * 4 + 2] * M[i + 14]); REST[i + 15] = 1; } return M; })();
/** Every bone where he was made: for Blender. */
export const chupaFrames = () => REST_AT;

// ------------------------------------------------------------------ which bones a spot of skin follows
/** How long each bone is, how thick he is round it, and over how much skin it gives way to the next. */
const THICK: Record<string, [len: number, r: number, soft: number]> = {
  pelvis: [0.42, 0.24, 0.20], spine1: [0.42, 0.24, 0.20], spine2: [0.42, 0.32, 0.20], chest: [0.50, 0.36, 0.18], neck1: [0.27, 0.19, 0.14], neck2: [0.27, 0.16, 0.14], head: [0.66, 0.18, 0.10], jaw: [0.54, 0.075, 0.03], ear: [0.95, 0.05, 0.07],
  arm: [0.80, 0.11, 0.10], fore: [0.86, 0.07, 0.09], hand: [0.45, 0.08, 0.07], thigh: [0.86, 0.16, 0.13], shin: [0.90, 0.08, 0.09], meta: [0.52, 0.06, 0.08], foot: [0.45, 0.07, 0.07], tail1: [0.46, 0.09, 0.14], tail2: [0.46, 0.07, 0.12], tail3: [0.46, 0.05, 0.12], tail4: [0.46, 0.04, 0.12], tail5: [0.46, 0.02, 0.12],
};
export const chupaThick = (b: number) => { const n = CHUPA_BONES[b]; return THICK[n] ?? THICK[n.slice(0, -1)]; };
/** Up to four bones and how much each counts, for a spot at (x, y, z) of the skin as it was made. */
export function chupaSkin(x: number, y: number, z: number): [number[], number[]] {
  const d = new Float64Array(CBONES); let best = 0;
  for (let b = 0; b < CBONES; b++) { const i = b * 16, [len, r] = chupaThick(b), px = x - REST_AT[i + 12], py = y - REST_AT[i + 13], pz = z - REST_AT[i + 14], t = Math.max(0, Math.min(len, px * REST_AT[i] + py * REST_AT[i + 1] + pz * REST_AT[i + 2])); d[b] = Math.hypot(px - REST_AT[i] * t, py - REST_AT[i + 1] * t, pz - REST_AT[i + 2] * t) - r; if (d[b] < d[best]) best = b; }
  const s0 = chupaThick(best)[2], got: [number, number][] = []; for (let b = 0; b < CBONES; b++) { const s = Math.min(s0, chupaThick(b)[2]), k = 1 - (d[b] - d[best]) / s; if (k > 0) got.push([b, k * k]); }
  got.sort((a, b) => b[1] - a[1]); got.length = Math.min(4, got.length); const sum = got.reduce((n, g) => n + g[1], 0), B = [0, 0, 0, 0], W = [0, 0, 0, 0]; got.forEach((g, i) => { B[i] = g[0]; W[i] = g[1] / sum; }); return [B, W];
}

/** The poses of the map's sheet, in its order: a stride, a bound, pressed down, two of the leap, two gulps, hissing, sprawled, dead. */
export const CSHEET = { walk: 6, run: 6, runs: 4, coil: 10, leap: 11, drain: 13, hiss: 15, miss: 16, dead: 17, count: 18 } as const;
export function chupaSheet(i: number): ChupaIn {
  const q = chupaRest(), S = CSHEET; if (i < S.walk) { q.walk = (i / S.walk) * TAU; q.go = 1; } else if (i < S.coil) { q.walk = ((i - S.run) / S.runs) * TAU; q.go = q.run = 1; } else if (i === S.coil) q.coil = 1; else if (i < S.drain) q.leap = i === S.leap ? 0.3 : 1; else if (i < S.hiss) { q.drain = 1; q.t = i === S.drain ? 0.21 : 0.63; } else if (i === S.hiss) { q.hiss = 1; q.t = 0.1; } else if (i === S.miss) { q.miss = 1; q.t = 0.3; } else q.dead = 1; return q;
}
