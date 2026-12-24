// t213: Puerto Rico's two coastal palms, grown by code (Isla de Cabras): coconut (Cocos nucifera: thin leaning trunk on a
// swollen, rooted bole, ring scars, ~26 arching pinnate fronds of every age, dead brown ones hanging, nut bunches) and
// royal (Roystonea borinquena: smooth pale trunk with a bulge, green crownshaft, bushy plume-like fronds).
// One seed = one skeleton (trunk line + frond spines in metres); every LOD is drawn from that SAME skeleton, so a palm keeps
// its silhouette when it changes level:
//   leaflet (high, close)  every leaflet is a bent blade of its own: real edges (MSAA smooths them), real shadows
//   card    (high mid, medium close)  each side of a frond is a drooping sheet; grid lines run ALONG the leaflets, so a small
//           tile of 16 straight leaflets gives sharp, swept, hanging ones at any size
//   far     coarser sheets, trunk merged in (one draw call per shape)
//   low / lowfar  the same sheets again with fewer fronds, for the low setting
// Levels cross-fade through a screen-door band instead of popping. Colour and crown shade live in vertex colours: spear leaves
// are yellow-green, mature ones deep green, old ones yellow with burnt tips, dead ones brown. All textures are drawn here (CC0).
import * as THREE from 'three';
import { inBreeze, leafClear } from './breeze';

export type PalmKind = 'palm' | 'palmb' | 'royal';
export const PALM_LODS = ['leaflet', 'card', 'far', 'low', 'lowfar'] as const;
export type PalmLod = (typeof PALM_LODS)[number];
export interface PalmShape { bark: THREE.BufferGeometry | null; crown: THREE.BufferGeometry }

const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0);
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** mulberry32: R(max, min). */
function rng(seed: number) {
  let s = (seed >>> 0) || 1;
  return (a = 1, b = 0) => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return b + (a - b) * (((t ^ (t >>> 14)) >>> 0) / 4294967296); };
}

// ------------------------------------------------------------------ skeleton (metres)
interface Knot { p: THREE.Vector3; t: THREE.Vector3; s: THREE.Vector3; u: THREE.Vector3 }
interface Frond {
  knots: Knot[]; L: number; age: number; dead: boolean; phase: number; seed: number;
  s0: number; n: number; len: number; elev: number; droop: number; width: number; plumes: number; // leaflets: first position, count per side, length, lift, sag, blade width, planes
  col: THREE.Color; tip: THREE.Color; rib: THREE.Color; shade: number;
}
interface Skeleton { kind: PalmKind; seed: number; line: { p: THREE.Vector3; t: THREE.Vector3; r: number; d: number }[]; top: THREE.Vector3; fronds: Frond[]; shaft: number; scale: number }
const NK = 14;
const HUE = { young: 0x91a043, mid: 0x5f7f2f, mature: 0x476a2a, old: 0x8a8a36, yellow: 0xb39a45, dead: 0x8b7455, deadDark: 0x67533f, ribGreen: 0xa2a653, ribDead: 0x96794f };
const col = (hex: number) => new THREE.Color(hex);

function trunkLine(kind: PalmKind, R: ReturnType<typeof rng>, H: number) {
  // angle from vertical along the trunk: a beach palm starts low and curves back up to the light; the others lean a little and wander
  const bend = kind === 'palmb', royal = kind === 'royal', dir = R(TAU), a0 = bend ? R(0.95, 0.6) : royal ? R(0.02) : R(0.2, 0.04), a1 = bend ? R(0.16, 0.02) : royal ? R(0.02) : R(0.1, -0.03);
  const wob = royal ? 0.01 : 0.05, w1 = R(TAU), w2 = R(TAU), N = 48, line: Skeleton['line'] = [], p = V(), t = V(), ph = R(TAU);
  const len = H / (bend ? 0.88 : 1); let d = 0;
  for (let i = 0; i <= N; i++) {
    const k = i / N, a = a1 + (a0 - a1) * Math.pow(1 - k, bend ? 1.5 : 1.1) + wob * Math.sin(k * 5 + w1), az = dir + 0.25 * Math.sin(k * 3 + w2) * (royal ? 0 : 1);
    t.set(Math.sin(a) * Math.cos(az), Math.cos(a), Math.sin(a) * Math.sin(az));
    // radius: coconut = bulbous bole, then slender; royal = smooth column, swollen base, belly in the middle
    const y = k * len, r = royal ? 0.215 * (1 - 0.12 * k) + 0.035 * Math.exp(-Math.pow((k - 0.52) / 0.24, 2)) + 0.1 * Math.exp(-y / 0.45)
      : 0.118 + 0.062 * Math.pow(1 - k, 1.4) + 0.085 * Math.exp(-Math.pow(y / 1.25, 2)) + 0.12 * Math.exp(-y / 0.28) + 0.03 * smooth(0.95, 1, k);
    line.push({ p: p.clone(), t: t.clone(), r: r * (1 + 0.025 * Math.sin(k * 21 + ph)), d }); p.addScaledVector(t, len / N); d += len / N;
  }
  return line;
}

function frondOf(kind: PalmKind, R: ReturnType<typeof rng>, C: THREE.Vector3, axis: THREE.Vector3, age: number, az: number, dead: boolean, burnt: boolean): Frond {
  const royal = kind === 'royal', L = (royal ? 3.5 : 4.5) * R(1.1, 0.9) * (dead ? 0.82 : age < 0.12 ? 0.8 : 1) * (burnt ? 0.7 : 1);
  // elevation of the leaf base by age: spear upright -> skirt below the horizontal; dead ones fold against the trunk
  const el0 = dead ? R(-0.5, -0.95) : royal ? 1.42 - 1.35 * age + R(0.12, -0.12) : 1.45 - 2.0 * Math.pow(age, 0.85) + R(0.16, -0.16);
  const sag = dead ? 0.75 : royal ? 0.85 + 0.75 * age + R(0.2) : 0.7 + 0.95 * Math.sin(Math.PI * clamp(age * 1.1 + 0.1)) + R(0.35, -0.15);
  const curl = R(0.3, -0.3), r0 = R(0.25, -0.25), r1 = (royal ? 0.35 : 0.95) * R(1, -1), base = C.clone();
  if (royal) base.addScaledVector(axis, 0.1 - 0.25 * age).add(V(Math.cos(az) * 0.05, 0, Math.sin(az) * 0.05));
  else base.addScaledVector(axis, dead ? -0.5 + R(0.1) : 0.12 - 0.5 * age).add(V(Math.cos(az) * 0.1, 0, Math.sin(az) * 0.1));
  const knots: Knot[] = [], p = base; let el = el0;
  for (let i = 0; i <= NK; i++) {
    const s = i / NK, a = az + curl * s * s, roll = r0 * s + r1 * s * s, t = V(Math.cos(el) * Math.cos(a), Math.sin(el), Math.cos(el) * Math.sin(a)), sd = V(-Math.sin(a), 0, Math.cos(a)), u = V().crossVectors(sd, t);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    knots.push({ p: p.clone(), t, s: sd.clone().multiplyScalar(cr).addScaledVector(u, sr), u: u.clone().multiplyScalar(cr).addScaledVector(sd, -sr) });
    p.addScaledVector(t, L / NK); el = Math.max(-1.52, el - (sag * 1.9 * Math.pow(s + 0.04, 0.75) * (0.25 + 0.75 * Math.max(0, Math.cos(el)))) / NK * 1.25);
  }
  // colour by age, with a wide roll per frond so no two neighbours match
  const c = new THREE.Color(), tip = new THREE.Color(), rib = col(HUE.ribGreen);
  if (dead || burnt) { c.copy(col(HUE.dead)).lerp(col(HUE.deadDark), R(0.8)); tip.copy(c).multiplyScalar(0.75); rib.copy(col(HUE.ribDead)).multiplyScalar(R(1, 0.75)); }
  else {
    c.copy(col(HUE.young)).lerp(col(HUE.mid), smooth(0, 0.28, age)).lerp(col(HUE.mature), smooth(0.25, 0.6, age));
    const yel = royal ? smooth(0.9, 1, age) * R(0.4) : smooth(0.8, 1, age) * R(1, 0.1); c.lerp(col(HUE.old), yel); if (yel > 0.55) c.lerp(col(HUE.yellow), (yel - 0.55) * R(1.6));
    c.offsetHSL(R(0.014, -0.014), R(0.05, -0.07), R(0.022, -0.02)); tip.copy(c).multiplyScalar(0.92).lerp(col(HUE.dead), clamp(R(0.28, -0.16) + yel * 0.65));
    rib.lerp(c, 0.25).lerp(col(HUE.yellow), yel * 0.5);
  }
  return { knots, L, age, dead: dead || burnt, phase: R(), seed: Math.floor(R(1e9)), s0: royal ? 0.1 : dead ? 0.24 : R(0.24, 0.19), n: royal ? 60 : 46, len: (royal ? 0.66 : 0.86) * R(1.08, 0.92) * (dead ? 0.8 : age < 0.1 ? 0.7 : 1),
    elev: dead ? -0.2 : royal ? 0.12 : 0.42 - 0.4 * age, droop: dead ? 2.6 : royal ? 0.75 : 0.7 + 1.15 * age + R(0.35), width: (royal ? 0.05 : 0.058) * (dead ? 0.62 : 1), plumes: royal ? 2 : 1, col: c, tip, rib, shade: dead ? 0.8 : 1 - 0.28 * smooth(0.35, 1, age) };
}

const skeletons = new Map<string, Skeleton>();
function skeleton(kind: PalmKind, seed: number, burnt: boolean): Skeleton {
  const key = kind + seed + (burnt ? 'b' : ''); let sk = skeletons.get(key); if (sk) return sk;
  const R = rng(seed), royal = kind === 'royal', H = royal ? R(6.4, 5.7) : R(7.6, 6.9), line = trunkLine(kind, R, H), end = line[line.length - 1], top = end.p.clone(), shaft = royal ? R(1.7, 1.45) : 0;
  const C = top.clone().addScaledVector(end.t, royal ? shaft : 0.02), n = burnt ? 7 : royal ? 17 + Math.floor(R(4)) : 28 + Math.floor(R(6)), fronds: Frond[] = []; let az = R(TAU);
  for (let i = 0; i < n; i++) { az += 2.39996 + R(0.22, -0.22); fronds.push(frondOf(kind, R, C, end.t, burnt ? R(1, 0.5) : (i + R(0.6)) / n, az, burnt && i % 3 > 0, burnt)); }
  const nd = royal || burnt ? 0 : 1 + Math.floor(R(4)); for (let i = 0, a = R(TAU); i < nd; i++) { a += R(2.6, 1.2); fronds.push(frondOf(kind, R, C, end.t, 1, a, true, false)); }
  let hi = 0; for (const f of fronds) for (const k of f.knots) hi = Math.max(hi, k.p.y);
  sk = { kind, seed, line, top, fronds, shaft, scale: 1 / hi }; skeletons.set(key, sk); return sk;
}

// ------------------------------------------------------------------ mesh builder
class Mesh {
  p: number[] = []; n: number[] = []; uv: number[] = []; c: number[] = []; w: number[] = []; ix: number[] = [];
  get count() { return this.p.length / 3; }
  /** wind = [frond flex 0..1, frond phase 0..1, leaflet flutter 0..1]; `thin` = a blade the sun shines through (trunk, nuts and stalks are solid). */
  thin = 0;
  v(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, c: THREE.Color, k = 1, w0 = 0, w1 = 0, w2 = 0) {
    this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.uv.push(u, v); this.c.push(c.r * k, c.g * k, c.b * k); this.w.push(w0, w1, w2, this.thin); return this.count - 1;
  }
  quad(a: number, b: number, c: number, d: number) { this.ix.push(a, b, c, a, c, d); }
  build(scale: number) {
    const g = new THREE.BufferGeometry(), nn = new Int8Array(this.count * 4), cc = new Uint8Array(this.count * 4), ww = new Uint8Array(this.count * 4), l = V();
    for (let i = 0; i < this.count; i++) {
      l.fromArray(this.n, i * 3).normalize(); nn.set([l.x * 127, l.y * 127, l.z * 127, 0], i * 4);
      // vertex colours stay linear but are stored as sqrt (8 bits would band in the dark greens); the shader squares them
      for (let k = 0; k < 3; k++) cc[i * 4 + k] = Math.round(Math.sqrt(clamp(this.c[i * 3 + k])) * 255); cc[i * 4 + 3] = 255;
      for (let k = 0; k < 4; k++) ww[i * 4 + k] = Math.round(clamp(this.w[i * 4 + k]) * 255);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aTint', new THREE.BufferAttribute(cc, 4, true)); g.setAttribute('aWind', new THREE.BufferAttribute(ww, 4, true)); g.setIndex(this.ix);
    g.scale(scale, scale, scale); g.computeBoundingSphere(); return g;
  }
}

/** A tube through rings {centre, axis, radius}; `bump` shapes the outline by angle (root bole). */
function tube(m: Mesh, rings: { p: THREE.Vector3; t: THREE.Vector3; r: number; v: number; c: THREE.Color; k?: number }[], seg: number, u: (j: number) => number, bump?: (i: number, a: number) => number, wind: [number, number, number] = [0, 0, 0]) {
  const q = new THREE.Quaternion(), n = V(), p = V(), first = m.count;
  rings.forEach((g, i) => { q.setFromUnitVectors(UP, g.t); const nx = rings[Math.min(rings.length - 1, i + 1)], pv = rings[Math.max(0, i - 1)], dy = Math.max(1e-3, nx.p.distanceTo(pv.p)), slope = (pv.r - nx.r) / dy;
    for (let j = 0; j <= seg; j++) { const a = (j / seg) * TAU, r = g.r * (bump ? bump(i, a) : 1); n.set(Math.cos(a), 0, Math.sin(a)); p.copy(n).multiplyScalar(r).applyQuaternion(q).add(g.p); n.y = slope; m.v(p, n.normalize().applyQuaternion(q), u(j), g.v, g.c, g.k ?? 1, ...wind); } });
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) { const a = first + i * (seg + 1) + j, b = a + seg + 1; m.quad(a, b, b + 1, a + 1); }
}

const kn: Knot = { p: V(), t: V(), s: V(), u: V() };
function knotAt(f: Frond, s: number): Knot {
  const x = clamp(s) * NK, i = Math.min(NK - 1, Math.floor(x)), k = x - i, a = f.knots[i], b = f.knots[i + 1];
  kn.p.lerpVectors(a.p, b.p, k); kn.t.lerpVectors(a.t, b.t, k).normalize(); kn.s.lerpVectors(a.s, b.s, k).normalize(); kn.u.lerpVectors(a.u, b.u, k).normalize(); return kn;
}
/** Leaflet length along the frond: short at the base, longest at a third, short again at the tip. */
const lenAt = (f: Frond, s: number) => { const x = (s - f.s0) / (1 - f.s0); return f.len * (0.5 + 0.5 * smooth(0, 0.22, x)) * (1 - 0.68 * Math.pow(clamp(x), 2.4)); };
interface LeafPt { p: THREE.Vector3; d: THREE.Vector3; w: THREE.Vector3; n: THREE.Vector3 }
/** Point `x` (0 root .. 1 tip) on the leaflet rooted at `s`: leaves the rib sideways, swept forward, then hangs. j* = per-leaflet jitter. */
function leafPt(f: Frond, k: Knot, s: number, side: number, x: number, len: number, plane: number, jSweep = 0, jElev = 0, jDroop = 0, jTwist = 0, out: LeafPt = { p: V(), d: V(), w: V(), n: V() }): LeafPt {
  const q = (s - f.s0) / (1 - f.s0), sweep = 0.38 + 0.75 * Math.pow(clamp(q), 1.5) + jSweep, elev = f.elev * (1 - 0.6 * q) + jElev + (f.plumes > 1 ? (plane ? -0.62 : 0.5) : 0);
  const cs = Math.cos(sweep), d0 = out.w.copy(k.s).multiplyScalar(side * Math.cos(elev) * cs).addScaledVector(k.t, Math.sin(sweep)).addScaledVector(k.u, Math.sin(elev) * cs);
  const dr = Math.max(0, f.droop + jDroop) * (0.75 + 0.5 * (1 - q)), y0 = d0.y; // sag: the direction turns towards straight down along the blade
  const g = dr * x * x * 0.5, sh = x / Math.sqrt(1 + Math.pow(dr * x * 0.55, 2));
  out.p.copy(k.p).addScaledVector(d0, sh * len); out.p.y -= g * len * 0.62 * (0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - y0 * y0)));
  out.d.copy(d0); out.d.y -= dr * x * 0.9; out.d.normalize();
  out.w.copy(k.t).addScaledVector(out.d, -k.t.dot(out.d)); if (out.w.lengthSq() < 1e-5) out.w.copy(k.u); out.w.normalize();
  out.n.crossVectors(out.d, out.w).multiplyScalar(-side); if (out.n.dot(k.u) < 0 && !f.dead) out.n.negate();
  if (jTwist) { const c = Math.cos(jTwist), z = Math.sin(jTwist), n2 = V().copy(out.n).multiplyScalar(c).addScaledVector(out.w, -z); out.w.multiplyScalar(c).addScaledVector(out.n, z); out.n.copy(n2); }
  return out;
}

const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();
/** Shade inside the crown: dark round the growing point, light at the ends. */
const crownShade = (f: Frond, s: number, x: number) => f.shade * (0.42 + 0.58 * smooth(0.05, 0.62, s + 0.28 * x));

/** Leaf stalk and midrib as a three-sided tapering rod. */
function rib(m: Mesh, f: Frond, segs: number, s1: number, royal: boolean, u: number) {
  const first = m.count, n = V(), p = V();
  for (let i = 0; i <= segs; i++) {
    const s = (i / segs) * s1, k = knotAt(f, s), base = Math.pow(1 - clamp(s / 0.14), 2), w = (royal ? 0.03 : 0.028) * (1 - 0.85 * s) + 0.004 + base * (royal ? 0.05 : 0.085), h = (0.026 * (1 - 0.85 * s) + 0.004) * (1 + base * 0.6);
    const sh = 0.45 + 0.55 * smooth(0.02, 0.4, s); tmpC.copy(f.rib).lerp(f.dead ? f.col : tmpC2.set(0x9c7c4c), base * (royal ? 0 : 0.55)); if (royal) tmpC.lerp(tmpC2.set(0x7f9a43), base);
    for (const [a, b] of [[-1, 0.35], [1, 0.35], [0, -1]]) { n.copy(k.s).multiplyScalar(a).addScaledVector(k.u, b).normalize(); p.copy(k.p).addScaledVector(k.s, a * w).addScaledVector(k.u, b * h); m.v(p, n, u, 0.25, tmpC, sh, s * s, f.phase, 0); }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < 3; j++) { const a = first + i * 3 + j, b = first + i * 3 + ((j + 1) % 3); m.quad(a, a + 3, b + 3, b); }
}

/** Close-up frond: one bent blade per leaflet. */
function leaflets(m: Mesh, f: Frond) {
  const R = rng(f.seed), pt: LeafPt = { p: V(), d: V(), w: V(), n: V() }, a = V(), nn = V(), out = V(), C = f.knots[0].p, xs = [0, 0.38, 0.74, 1], ws = [0.5, 1, 0.72, 0];
  for (let i = 0; i < f.n; i++) for (const side of [-1, 1]) {
    if (R() < (f.dead ? 0.22 : 0.012 + 0.05 * f.age)) { R(); continue; } // torn-out leaflets
    const s = Math.min(0.998, f.s0 + ((i + 0.5 + R(0.3, -0.3)) / f.n) * (1 - f.s0)), len = lenAt(f, s) * R(1.08, 0.86), plane = i & 1, k = knotAt(f, s), j = f.dead ? 2.2 : 1;
    const js = R(0.09, -0.09) * j, je = R(0.14, -0.14) * j, jd = R(0.4, -0.35) * j, jt = R(0.5, -0.4) * j, wd = f.width * R(1.12, 0.85) * (0.55 + 0.45 * lenAt(f, s) / f.len), t = R(1.12, 0.84), first = m.count, brown = R() < 0.1 + 0.3 * f.age ? R(0.7) : 0;
    for (let q = 0; q < 4; q++) {
      const x = xs[q]; leafPt(f, k, s, side, x, len, plane, js, je, jd, jt, pt);
      out.subVectors(pt.p, C).normalize(); nn.copy(pt.n).addScaledVector(out, 0.22).addScaledVector(UP, 0.12).normalize();
      tmpC.copy(f.col).lerp(f.tip, x * x * (0.55 + brown)).lerp(f.rib, x === 0 ? 0.35 : 0); const sh = crownShade(f, s, x) * t, wv = (i % 8) / 8, fl = x * x;
      if (q < 3) { a.copy(pt.p).addScaledVector(pt.w, wd * ws[q] * 0.5); m.v(a, nn, x + wv, 0, tmpC, sh, s * s, f.phase, fl); a.copy(pt.p).addScaledVector(pt.w, -wd * ws[q] * 0.5); m.v(a, nn, x + wv, 1, tmpC, sh, s * s, f.phase, fl); }
      else m.v(pt.p, nn, x + wv, 0.5, tmpC, sh, s * s, f.phase, fl);
    }
    m.quad(first, first + 2, first + 3, first + 1); m.quad(first + 2, first + 4, first + 5, first + 3); m.ix.push(first + 4, first + 6, first + 5);
  }
}

/** Sheets average out a little darker than separate blades: per-level gain measured side by side, so a level change never shifts the crown's tone. */
const gain = (nx: number, segs: number, royal: boolean) => (royal ? (segs > 4 ? 1.25 : 1.3) : nx > 2 ? (segs > 4 ? 1.14 : 1.09) : 1.2);
/** Sheet frond: rows across the leaflets (rib -> tips), columns along the rib. u = along the leaflet, v = along the rib in tiles of 16. */
function sheet(m: Mesh, f: Frond, segs: number, xs: number[], wide: number, stalk: boolean) {
  const pt: LeafPt = { p: V(), d: V(), w: V(), n: V() }, C = f.knots[0].p, nn = V(), out = V(), nx = xs.length;
  for (let pl = 0; pl < f.plumes; pl++) {
    const ss: number[] = stalk && pl === 0 ? [0.02] : []; for (let i = 0; i <= segs; i++) ss.push(f.s0 + Math.pow(i / segs, 0.9) * (0.995 - f.s0));
    for (const side of [-1, 1]) {
      const first = m.count;
      for (const s of ss) {
        const k = knotAt(f, s), bare = s < f.s0, len = bare ? 0 : lenAt(f, s) * 1.04 * wide, v = (s - f.s0) / (1 - f.s0) * f.n / 16 / (f.plumes > 1 ? 1.35 : 1) + f.phase + pl * 0.5;
        for (const x of xs) {
          if (bare) { const w = 0.03 + 0.075 * Math.pow(1 - clamp(s / 0.14), 2); pt.p.copy(k.p).addScaledVector(k.s, side * w * x); pt.n.copy(k.u); }
          else leafPt(f, k, s, side, x, len, pl, 0, 0, 0, 0, pt);
          out.subVectors(pt.p, C).normalize(); nn.copy(pt.n).addScaledVector(out, 0.22).addScaledVector(UP, 0.12).normalize();
          tmpC.copy(f.col).lerp(f.tip, bare ? 0 : x * x * 0.6).lerp(f.rib, bare ? 0.9 : x === 0 ? (nx > 2 ? 0.3 : 0.08) : 0);
          m.v(pt.p, nn, bare ? 0.02 : 0.02 + x * 0.98, v, tmpC, bare ? 0.45 + 0.55 * smooth(0.02, 0.4, s) : crownShade(f, s, x) * gain(nx, segs, f.plumes > 1), s * s, f.phase, x * x);
        }
      }
      for (let i = 0; i < ss.length - 1; i++) for (let j = 0; j < nx - 1; j++) { const a = first + i * nx + j; m.quad(a, a + nx, a + nx + 1, a + 1); }
    }
  }
}

function nut(m: Mesh, c: THREE.Vector3, r: number, axis: THREE.Vector3, hue: THREE.Color, k: number, seg: number, rows: number, u: number) {
  const q = new THREE.Quaternion().setFromUnitVectors(UP, axis), n = V(), p = V(), first = m.count;
  for (let i = 0; i <= rows; i++) { const a = (i / rows) * Math.PI; for (let j = 0; j <= seg; j++) { const b = (j / seg) * TAU; n.set(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)); p.set(n.x * r, n.y * r * 1.22, n.z * r).applyQuaternion(q).add(c); n.applyQuaternion(q); m.v(p, n, u, 0.25, hue, k * (0.62 + 0.38 * clamp(n.y * 0.6 + 0.6)) * (i === 0 ? 0.7 : 1)); } }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = first + i * (seg + 1) + j, b = a + seg + 1; if (i > 0) m.ix.push(a, a + 1, b); if (i < rows - 1) m.ix.push(a + 1, b + 1, b); }
}

/** Nut bunches in the leaf axils (coconut), flower / fruit sprays under the crownshaft (royal). */
function fruit(m: Mesh, sk: Skeleton, lod: PalmLod, u: number) {
  const R = rng(sk.seed ^ 0x51f3), C = sk.top, axis = sk.line[sk.line.length - 1].t, fine = lod === 'leaflet';
  if (sk.kind === 'royal') {
    if (lod !== 'leaflet' && lod !== 'card') return;
    const n = 2 + Math.floor(R(2)), c = new THREE.Color(); let a = R(TAU);
    for (let b = 0; b < n; b++) {
      a += R(2.6, 1.4); const ripe = R() < 0.35, base = V(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2).add(C).addScaledVector(axis, 0.05);
      for (let i = 0, N = fine ? 26 : 9; i < N; i++) {
        const da = a + R(0.6, -0.6), len = R(0.75, 0.4), rise = R(0.35, 0), w = fine ? 0.016 : 0.045, p0 = base, p1 = V(Math.cos(da) * len * 0.55, rise - 0.05, Math.sin(da) * len * 0.55).add(base), p2 = V(Math.cos(da) * len * 0.8, rise - R(0.75, 0.35), Math.sin(da) * len * 0.8).add(base), sd = V(-Math.sin(da), 0, Math.cos(da)), nn = V(Math.cos(da), 0.6, Math.sin(da)).normalize();
        c.set(ripe ? 0x8c7850 : 0xc4bf8e).multiplyScalar(R(1, 0.7)); const first = m.count;
        for (const [p, k] of [[p0, 0.6], [p1, 0.9], [p2, 1]] as [THREE.Vector3, number][]) { m.v(p.clone().addScaledVector(sd, w), nn, u, 0.25, c, k, 0, 0, k * 0.3); m.v(p.clone().addScaledVector(sd, -w), nn, u, 0.25, c, k, 0, 0, k * 0.3); }
        m.quad(first, first + 1, first + 3, first + 2); m.quad(first + 2, first + 3, first + 5, first + 4);
      }
    }
    return;
  }
  const nb = 2 + Math.floor(R(3)), hue = new THREE.Color(); let a = R(TAU);
  for (let b = 0; b < nb; b++) {
    a += R(2.4, 1.1); const kind = R(), nn = 4 + Math.floor(R(6)), far = lod === 'far' || lod === 'lowfar' || lod === 'low';
    hue.set(kind < 0.5 ? 0x71803a : kind < 0.75 ? 0xa98a3c : 0x6f5236);
    const c = V(Math.cos(a) * 0.34, -0.5 - R(0.22), Math.sin(a) * 0.34).add(C), dn = V(Math.cos(a) * 0.35, -1, Math.sin(a) * 0.35).normalize();
    if (far) { if (lod !== 'lowfar') nut(m, c, 0.2, dn, hue, 0.62, 4, 2, u); continue; }
    for (let i = 0; i < nn; i++) { const t = R(TAU), rr = i === 0 ? 0 : R(0.2, 0.12), p = V(Math.cos(t) * rr, R(0.17, -0.17), Math.sin(t) * rr).add(c), ax = p.clone().sub(c).multiplyScalar(1.4).add(dn).normalize(); nut(m, p, R(0.118, 0.092), ax, hue, R(0.95, 0.65), fine ? 7 : 5, fine ? 5 : 3, u); }
  }
}

/** Fibrous leaf-base sheath on top of a coconut trunk, or the royal palm's green crownshaft. */
function crownBase(m: Mesh, sk: Skeleton, seg: number, u: number, fine: boolean) {
  const e = sk.line[sk.line.length - 1], at = (d: number) => sk.top.clone().addScaledVector(e.t, d);
  if (sk.kind === 'royal') {
    const S = sk.shaft, g0 = col(0x8b9458), g1 = col(0x647f43), g2 = col(0x7a8f4e), rr = e.r, R: [number, number, THREE.Color, number][] = [[-0.04, rr * 1.02, g0, 0.8], [0.03, rr * 1.16, g0, 0.95], [0.22 * S, rr * 1.2, g1, 1], [0.55 * S, rr * 0.92, g1, 1], [0.85 * S, rr * 0.66, g2, 0.85], [1.03 * S, rr * 0.45, g2, 0.6]];
    tube(m, (fine ? R : R.filter((_, i) => i !== 0 && i !== 3)).map(([d, r, c, k]) => ({ p: at(d), t: e.t, r, v: 0.25, c, k })), seg, () => u);
    return;
  }
  const b0 = col(0x86704f), b1 = col(0x6b5a3c), g = col(0x77803c), rr = e.r;
  tube(m, ([[-0.75, rr * 0.98, b0, 0.8], [-0.4, rr * 1.35, b0, 0.72], [-0.1, rr * 1.55, b1, 0.6], [0.3, rr * 0.85, g, 0.5], [0.55, 0.02, g, 0.5]] as [number, number, THREE.Color, number][]).map(([d, r, c, k]) => ({ p: at(d), t: e.t, r, v: 0.25, c, k })), seg, () => u, (i, a) => 1 + (i < 3 ? 0.12 : 0) * Math.sin(a * 5 + sk.seed));
}

function trunk(m: Mesh, sk: Skeleton, secs: number, seg: number, uv: boolean, u: number) {
  const L = sk.line, N = L.length - 1, royal = sk.kind === 'royal', ph = sk.seed % 7, base = royal ? col(0xffffff) : col(0xffffff), c = (y: number) => base.clone().lerp(col(royal ? 0x9aa07e : 0x7f7a5e), 0.75 * Math.exp(-y / 0.55)); // damp, mossy foot
  const flat = royal ? col(0xcbc7ba) : col(0xa79c8f); // the merged far trunk carries the bark's mean colour
  const rings: Parameters<typeof tube>[1] = [{ p: L[0].p.clone().add(V(0, -0.45, 0)), t: UP, r: L[0].r * 1.12, v: uv ? -0.5 : 0.25, c: c(0), k: 0.7 }];
  for (let i = 0; i <= secs; i++) { const t = Math.pow(i / secs, 1.35), x = t * N, a = Math.min(N - 1, Math.floor(x)), k = x - a, A = L[a], B = L[a + 1], y = A.d + (B.d - A.d) * k, sh = 0.72 + 0.28 * smooth(0, 0.5, y);
    rings.push({ p: A.p.clone().lerp(B.p, k), t: A.t.clone().lerp(B.t, k).normalize(), r: (A.r + (B.r - A.r) * k) * (seg < 6 ? 1.12 : 1), v: uv ? y / 0.9 : 0.25, c: c(y), k: sh * (1 - 0.35 * smooth(L[N].d - 1.1, L[N].d, y) * (royal ? 0 : 1)) }); }
  if (!uv) for (const g of rings) g.c.multiply(flat);
  // roots: the foot of a coconut palm is a knotted mass, not a disc
  tube(m, rings, seg, (j) => (uv ? j / seg : u), (i, a) => { const y = i === 0 ? 0 : Math.max(0, rings[i].p.y), foot = Math.exp(-Math.max(0, y) / (royal ? 0.18 : 0.3)); return 1 + foot * (royal ? 0.05 : 0.12) * (Math.sin(a * 3 + ph) * 0.7 + Math.sin(a * 5 + ph * 2) * 0.5); });
  if (uv && !royal && secs > 20) roots(m, sk);
}
/** Close-up only: the skirt of pencil-thick roots a coconut palm stands on. */
function roots(m: Mesh, sk: Skeleton) {
  const R = rng(sk.seed ^ 0x77), L = sk.line, r0 = L[0].r, c = col(0x7a6a5c), n = V(), p = V(), sd = V(), at = (y: number) => L[Math.min(L.length - 1, Math.round(y / L[L.length - 1].d * (L.length - 1)))];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * TAU + R(0.1, -0.1), hi = i % 3 ? R(0.2, 0.06) : R(0.46, 0.2), far = r0 * (i % 3 ? R(1.25, 1.05) : R(1.6, 1.2)), w = R(0.02, 0.009), first = m.count, k0 = R(1, 0.55), T = at(hi), M = at(hi * 0.4), sway = R(0.12, -0.12);
    // hugs the bole from `hi` down, then runs out under the grass
    for (const [r, y, k, o, da] of [[T.r * 0.97, hi, 0.5, T.p, 0], [M.r * 1.03, hi * 0.4, 1, M.p, sway * 0.5], [far, -0.2, 0.9, L[0].p, sway]] as [number, number, number, THREE.Vector3, number][]) for (const q of [-1, 0, 1]) {
      const b = a + da; sd.set(-Math.sin(b), 0, Math.cos(b)); n.set(Math.cos(b), 0.45, Math.sin(b)).addScaledVector(sd, q * 1.2).normalize(); p.set(o.x + Math.cos(b) * r, y, o.z + Math.sin(b) * r).addScaledVector(sd, q * w * k); if (q === 0) p.addScaledVector(n, w * 1.2); m.v(p, n, 0.31 + q * 0.02, 0.11 + y * 0.3, c, k0 * (0.5 + 0.4 * k)); }
    for (let q = 0; q < 2; q++) for (let j = 0; j < 2; j++) { const b = first + q * 3 + j; m.quad(b, b + 1, b + 4, b + 3); }
  }
}

const shapes = new Map<string, PalmShape>();
/** One seeded palm at one level of detail: unit height, foot at the origin. Cached. */
export function palmShape(kind: PalmKind, seed: number, lod: PalmLod, burnt: boolean): PalmShape {
  const key = kind + ':' + seed + ':' + lod + (burnt ? 'b' : ''); let g = shapes.get(key); if (g) return g;
  const sk = skeleton(kind, seed, burnt), crown = new Mesh(), royal = kind === 'royal', merged = lod === 'far' || lod === 'lowfar', bark = merged ? null : new Mesh();
  const U = lod === 'leaflet' ? 0.5 : 0.02; // texel for plain-coloured parts: the detail strip's middle / the sheet tile's opaque root band
  if (bark) trunk(bark, sk, lod === 'leaflet' ? 26 : lod === 'card' ? 14 : 8, lod === 'leaflet' ? 18 : lod === 'card' ? 9 : 6, true, 0); else trunk(crown, sk, lod === 'far' ? 6 : 4, lod === 'far' ? 5 : 4, false, U);
  if (lod === 'leaflet' || lod === 'card') crownBase(crown, sk, lod === 'leaflet' ? 12 : 7, U, lod === 'leaflet'); else if (royal) crownBase(crown, sk, lod === 'lowfar' ? 3 : 5, U, false);
  if (!burnt) fruit(crown, sk, lod, U);
  sk.fronds.forEach((f, i) => {
    crown.thin = 0; if (lod === 'leaflet') rib(crown, f, f.dead ? 6 : 9, 0.97, royal, U); else if (lod === 'card') rib(crown, f, 3, f.s0 + 0.02, royal, U);
    crown.thin = 1; if (lod === 'leaflet') leaflets(crown, f);
    else if (lod === 'card') { sheet(crown, f, 8, [0, 0.45, 1], 1, false); }
    else if (lod === 'far') { if (f.dead ? i % 2 : 0) return; sheet(crown, f, 3, [0, 1], 1, true); }
    else if (lod === 'low') { if (i % 3 === 2 && !f.dead) return; sheet(crown, f, 3, royal ? [0, 1] : [0, 0.5, 1], 1.08, true); }
    else { if (i % 5 > 1 || (f.dead && i % 2)) return; sheet(crown, f, 3, [0, 1], 1.15, true); }
  });
  g = { bark: bark ? bark.build(sk.scale) : null, crown: crown.build(sk.scale) }; shapes.set(key, g); return g;
}

// ------------------------------------------------------------------ textures (drawn here, CC0)
function hash(x: number, y: number, s: number) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
/** Value noise that tiles every (px, py) cells. */
function noise(x: number, y: number, px: number, py: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), m = (i: number, n: number) => ((i % n) + n) % n, h = (i: number, j: number) => hash(m(i, px), m(j, py), s);
  return (h(xi, yi) * (1 - a) + h(xi + 1, yi) * a) * (1 - b) + (h(xi, yi + 1) * (1 - a) + h(xi + 1, yi + 1) * a) * b;
}
function dataTex(levels: { data: Uint8Array<ArrayBuffer>; width: number; height: number }[], srgb: boolean, wrapS: THREE.Wrapping) {
  const t = new THREE.DataTexture(levels[0].data, levels[0].width, levels[0].height, THREE.RGBAFormat); t.wrapS = wrapS; t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8;
  if (levels.length > 1) { t.mipmaps = levels as unknown as THREE.DataTexture['mipmaps']; t.generateMipmaps = false; } else t.generateMipmaps = true;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
/** Sheet tile: 16 leaflets side by side, root (u 0) to tip (u 1). `soft` (alpha-to-coverage): small mips hold the true share of leaf in
 *  each texel, drawn as partial coverage. Otherwise (plain cut-out) they are rescaled so far crowns don't go bald. */
function sheetTex(soft: boolean) {
  const W = 256, H = 512, N = 16, base = new Uint8Array(W * H * 4), R = rng(77), row = Array.from({ length: N }, () => ({ l: R() < 0.12 ? R(0.6, 0.35) : R(1, 0.82), w: R(0.45, 0.31), o: R(0.16, -0.16), t: R(1.12, 0.78), y: R(0.12, -0.05), b: R() < 0.3 ? R(0.45, 0.1) : 0 }));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W, g = (y + 0.5) / H * N, i = Math.floor(g), r = row[i], f = g - i - 0.5 - r.o * u, q = u / r.l, half = r.w * Math.pow(clamp(1 - Math.pow(clamp(q), 2.8)), 0.8) * (0.62 + 0.38 * smooth(0, 0.25, u)), band = u < 0.05;
    const a = band ? 1 : clamp((half - Math.abs(f)) * (H / N) * 0.75 + 0.5), e = clamp(Math.abs(f) / Math.max(0.02, half)), mid = Math.exp(-Math.pow(f / 0.045, 2)), vein = 0.94 + 0.06 * Math.sin(f * 95) + 0.05 * (noise(u * 24, g * 3, 24, N * 3, 5) - 0.5);
    let l = r.t * vein * (f > 0 ? 1.05 : 0.9) * (1 - 0.18 * e * e) * (1 + 0.22 * mid) * (band ? 1.1 : 1); l *= 0.8 + 0.2 * smooth(0.05, 0.2, u); // shade where the leaflets crowd the rib
    const br = r.b * smooth(0.75, 1, q) + r.y * 0.4, o = (y * W + x) * 4; base[o] = 255 * clamp(l * 0.86 * (1 + br * 0.8)); base[o + 1] = 255 * clamp(l * 0.86); base[o + 2] = 255 * clamp(l * 0.8 * (1 - br * 0.5)); base[o + 3] = 255 * a;
  }
  const cover = (d: Uint8Array, k: number) => { let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] * k >= 127.5) n++; return n / (d.length / 4); };
  const levels = [{ data: base, width: W, height: H }], want = cover(base, 1); let src: Uint8Array<ArrayBuffer> = base, w = W, h = H;
  while (w > 1 || h > 1) {
    const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1), d = new Uint8Array(nw * nh * 4), fx = w / nw, fy = h / nh;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) { let r = 0, g = 0, b = 0, a = 0, n = 0; for (let j = 0; j < fy; j++) for (let i = 0; i < fx; i++) { const o = ((y * fy + j) * w + x * fx + i) * 4, al = src[o + 3] / 255 + 1e-3; r += src[o] * al; g += src[o + 1] * al; b += src[o + 2] * al; a += al; n++; } d.set([r / a, g / a, b / a, clamp(a / n) * 255], (y * nw + x) * 4); }
    levels.push({ data: d, width: nw, height: nh }); src = d; w = nw; h = nh;
  }
  if (!soft) for (const L of levels.slice(1)) { if (L.width < 8) { for (let i = 3; i < L.data.length; i += 4) L.data[i] = Math.max(L.data[i], 150); continue; } let lo = 0.5, hi = 3; for (let i = 0; i < 12; i++) { const k = (lo + hi) / 2; if (cover(L.data, k) < want) lo = k; else hi = k; } for (let i = 3; i < L.data.length; i += 4) L.data[i] = Math.min(255, L.data[i] * hi); }
  return dataTex(levels, false, THREE.ClampToEdgeWrapping);
}
/** Blade detail for the close-up leaflets: folded midrib, fine long veins, a few blemishes. */
function bladeTex() {
  const W = 128, H = 32, d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const f = (y + 0.5) / H - 0.5, n = noise(x / 8, y / 4, 16, 8, 3), l = (f > 0 ? 0.92 : 0.8) * (1 + 0.24 * Math.exp(-Math.pow(f / 0.07, 2))) * (0.95 + 0.05 * Math.sin(f * 60)) * (0.9 + 0.2 * n), sp = noise(x / 5, y / 3, 26, 11, 9) > 0.86 ? 0.8 : 1; d.set([255 * clamp(l * 0.93), 255 * clamp(l * 0.93 * sp), 255 * clamp(l * 0.86 * sp), 255], (y * W + x) * 4); }
  return dataTex([{ data: d, width: W, height: H }], false, THREE.RepeatWrapping);
}
/** Trunk: albedo + normal from one height field. One turn round the trunk x 0.9 m up. */
function barkTex(royal: boolean, W: number): [THREE.Texture, THREE.Texture] {
  const H = W * 2, h = new Float32Array(W * H), a = new Uint8Array(W * H * 4), n = new Uint8Array(W * H * 4), rings = royal ? 5 : 10, R = rng(royal ? 5 : 9), off = Array.from({ length: rings }, () => R(0.22, -0.22)), dep = Array.from({ length: rings }, () => R(1, 0.45));
  const c0 = royal ? [160, 157, 148] : [132, 123, 111], c1 = royal ? [122, 118, 109] : [70, 61, 53], li = royal ? [190, 191, 182] : [172, 172, 161];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H, wob = (noise(u * 4, v * 3, 4, 3, 1) - 0.5) * (royal ? 0.25 : 0.5) + (noise(u * 14, v * 12, 14, 12, 2) - 0.5) * (royal ? 0.05 : 0.16), g = v * rings + wob; let ring = 0;
    for (let k = -1; k <= rings; k++) { const i = ((k % rings) + rings) % rings, d = g - (k + 0.5 + off[i]); ring += dep[i] * (Math.exp(-Math.pow(d / (royal ? 0.035 : 0.075), 2)) - 0.55 * Math.exp(-Math.pow((d - (royal ? 0.07 : 0.17)) / 0.1, 2))); }
    const crack = Math.pow(noise(u * 46, v * 7, 46, 7, 4), 3) * (royal ? 0.25 : 1), fib = noise(u * 90, v * 20, 90, 20, 6), blot = noise(u * 5, v * 6, 5, 6, 7) * 0.6 + noise(u * 13, v * 15, 13, 15, 8) * 0.4, lich = smooth(0.58, 0.72, blot);
    const e = 0.5 - 0.34 * ring - 0.36 * crack + 0.1 * fib; h[y * W + x] = e * (royal ? 0.45 : 1);
    const k = clamp(0.62 * Math.max(0, ring) * (royal ? 0.6 : 1) + 0.6 * crack + (blot < 0.4 ? (0.4 - blot) * 1.5 : 0)), o = (y * W + x) * 4, sh = 0.9 + 0.16 * fib + 0.12 * Math.max(0, -ring);
    for (let c = 0; c < 3; c++) a[o + c] = 255 * clamp(((c0[c] * (1 - k) + c1[c] * k) * (1 - lich * 0.55) + li[c] * lich * 0.55) / 255 * sh); a[o + 3] = 255;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const at = (i: number, j: number) => h[((j + H) % H) * W + ((i + W) % W)], dx = (at(x + 1, y) - at(x - 1, y)) * W / 98, dy = (at(x, y + 1) - at(x, y - 1)) * W / 98, l = Math.hypot(dx, dy, 1), o = (y * W + x) * 4; n[o] = 127.5 * (1 - dx / l); n[o + 1] = 127.5 * (1 - dy / l); n[o + 2] = 127.5 * (1 + 1 / l); n[o + 3] = 255; }
  return [dataTex([{ data: a, width: W, height: H }], true, THREE.RepeatWrapping), dataTex([{ data: n, width: W, height: H }], false, THREE.RepeatWrapping)];
}
const texs = new Map<string, unknown>();
const once = <T>(k: string, f: () => T) => { if (!texs.has(k)) texs.set(k, f()); return texs.get(k) as T; };

// ------------------------------------------------------------------ materials
/** Shared: how much further detail is kept when the view is zoomed (scope / iron sights). */
export const palmZoom = { value: 1 };
/** Cross-fade band: this level appears between `in` and leaves between `out` (metres to the trunk). */
export interface Fade { in: [number, number]; out: [number, number] }
const mats = new Map<string, THREE.Material>();
export function palmMaterial(part: 'bark' | 'crown', kind: PalmKind, lod: PalmLod, detail: number, burnt: boolean, fade: Fade, msaa: boolean): THREE.Material {
  const royal = kind === 'royal', blade = part === 'crown' && lod === 'leaflet', key = [part, part === 'bark' && royal ? 'royal' : '', lod, detail, burnt, fade.in, fade.out, msaa].join();
  let m = mats.get(key); if (m) return m;
  const bark = part === 'bark' ? once('bark' + royal + (detail > 1), () => barkTex(royal, detail > 1 ? 256 : 128)) : null, map = bark ? bark[0] : blade ? once('blade', bladeTex) : once('sheet' + msaa, () => sheetTex(msaa && detail > 0));
  const cut = part === 'crown' && !blade;
  if (detail === 0) m = new THREE.MeshLambertMaterial({ map, side: bark ? THREE.FrontSide : THREE.DoubleSide, alphaTest: cut ? 0.5 : 0 });
  else {
    const s = new THREE.MeshStandardMaterial({ map, normalMap: bark && detail >= 2 ? bark[1] : null, side: bark ? THREE.FrontSide : THREE.DoubleSide, alphaTest: cut ? 0.5 : 0, roughness: bark ? (royal ? 0.82 : 0.94) : 0.56, metalness: 0 });
    if (cut && msaa) { // leaf edges get the same smoothing as solid ones; the canvas keeps its own alpha (1), or the page would shine through the edges
      s.alphaToCoverage = true; s.blending = THREE.CustomBlending; s.blendSrc = THREE.OneFactor; s.blendDst = THREE.ZeroFactor; s.blendSrcAlpha = THREE.ZeroFactor; s.blendDstAlpha = THREE.OneFactor;
    }
    m = s;
  }
  const uFade = { value: new THREE.Vector4(fade.in[0], fade.in[1], fade.out[0], fade.out[1]) }, leafy = part === 'crown';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFade = uFade; sh.uniforms.uZoom = palmZoom; sh.uniforms.uClear = leafClear;
    sh.vertexShader = `uniform vec4 uFade; uniform float uZoom; attribute vec4 aTint;${leafy ? ' attribute vec4 aWind;' : ''} varying vec2 vLod; varying vec4 vTint;\n` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vTint = vec4( aTint.rgb * aTint.rgb, ${leafy ? 'aWind.w' : '0.'} ); vLod = vec2( 1., 0. );
      #ifdef USE_INSTANCING
        { float dc = distance( cameraPosition.xz, instanceMatrix[3].xz ) / uZoom; vLod = vec2( uFade.y > 0. ? smoothstep( uFade.x, uFade.y, dc ) : 1., smoothstep( uFade.z, uFade.w, dc ) ); }
      #endif`);
    sh.fragmentShader = 'uniform float uClear; varying vec2 vLod; varying vec4 vTint;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      float gone = max( vLod.y, uClear > 0. ? 1. - smoothstep( uClear * .6, uClear, length( vViewPosition ) ) : 0. );
      if ( vLod.x < .999 || gone > .001 ) { float ign = fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( .06711056, .00583715 ) ) ) ); if ( ign >= vLod.x || ign < gone ) discard; }
      #include <map_fragment>
      diffuseColor.rgb *= vTint.rgb;${burnt ? '\n      diffuseColor.rgb = vec3( dot( diffuseColor.rgb, vec3( .3, .59, .11 ) ) ) * vec3( .7, .53, .41 );' : ''}`);
    if (cut && msaa && detail > 0) sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `
      { // close: crisp edges, one pixel wide. Far, where a leaflet is thinner than a pixel: its real share of the pixel, so crowns stay airy instead of turning into slabs
        vec2 tx = fwidth( vMapUv ) * vec2( 256., 512. ); float fine = smoothstep( 2., 6., max( tx.x, tx.y ) ), a = diffuseColor.a;
        a = mix( saturate( ( a - .5 ) / max( fwidth( a ), .001 ) + .5 ), min( 1., a * 1.4 ), fine );
        diffuseColor.a = saturate( a + ( fract( 52.9829189 * fract( dot( floor( gl_FragCoord.yx ), vec2( .06711056, .00583715 ) ) ) ) - .5 ) * .25 * fine * step( .02, a ) ); if ( diffuseColor.a < .06 ) discard;
      }`);
    if (leafy) { // sun through the blade: light on the far side comes out yellow-green on the near side; it obeys the shadow map (directLight is already shadowed)
      const phys = detail > 0, fn = phys ? 'RE_Direct_Physical' : 'RE_Direct_Lambert', mt = phys ? 'PhysicalMaterial' : 'LambertMaterial', chunk = phys ? '#include <lights_physical_pars_fragment>' : '#include <lights_lambert_pars_fragment>';
      sh.fragmentShader = sh.fragmentShader.replace(chunk, `${chunk}
      void RE_Direct_Palm( const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 E, const in vec3 cN, const in ${mt} material, inout ReflectedLight r ) {
        ${fn}( L, P, N, E, cN, material, r );
        float through = vTint.w * saturate( .12 - dot( N, L.direction ) ) * ( .7 + .5 * pow( saturate( dot( -E, L.direction ) ), 4. ) );
        r.directDiffuse += L.color * RECIPROCAL_PI * through * material.diffuseColor * vec3( 1.05, 1.08, .5 );
      }
      #undef RE_Direct
      #define RE_Direct RE_Direct_Palm
      void RE_IndirectDiffuse_Palm( const in vec3 irr, const in vec3 P, const in vec3 N, const in vec3 E, const in vec3 cN, const in ${mt} material, inout ReflectedLight r ) {
        r.indirectDiffuse += irr * ( 1. + .35 * vTint.w ) * BRDF_Lambert( material.diffuseColor ); // thin blades also glow with the skylight from behind them
      }
      #undef RE_IndirectDiffuse
      #define RE_IndirectDiffuse RE_IndirectDiffuse_Palm`);
      // waxy blades: a tight, weak highlight; the full mirror term turned whole fronds white against the sky
      if (phys) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= .45; material.specularF90 = .3;');
    }
  };
  m.customProgramCacheKey = () => 'palm216' + part + (burnt ? 'b' : '') + detail + (cut && msaa ? 'a' : ''); m.name = 'palm_' + key; mats.set(key, m); return m;
}

// ------------------------------------------------------------------ field
/** Levels per plant setting (0 low, 1 medium, 2 high, 3 medium on a phone): [level, first metre, last metre]; neighbours overlap by a fade band. */
const LEVELS: [PalmLod, number, number][][] = [
  [['low', 0, 18], ['lowfar', 18, 1e6]],
  [['card', 0, 24], ['far', 24, 1e6]],
  [['leaflet', 0, 14], ['card', 14, 46], ['far', 46, 1e6]],
  [['card', 0, 16], ['far', 16, 44], ['lowfar', 44, 1e6]],
];
const BAND = 0.1; // half width of the fade band, as a share of its distance
export interface PalmItem { x: number; y: number; z: number; h: number; rot: number; tilt?: number; burnt?: boolean; kind: PalmKind; pick: number }
/** Seeds per kind: enough shapes that a grove never shows twins side by side (yaw, width and tint differ per tree as well). */
const SEEDS: Record<PalmKind, number>[] = [{ palm: 2, palmb: 2, royal: 1 }, { palm: 3, palmb: 3, royal: 2 }, { palm: 4, palmb: 4, royal: 2 }];
interface Level { near: number; far: number; meshes: THREE.InstancedMesh[] }
interface Stand { levels: Level[]; mats: THREE.Matrix4[]; cols: THREE.Color[]; pos: THREE.Vector3[]; n: number[] }

/** Shadow-pass twin of a palm material: same sway, same cut-out. */
const depths = new WeakMap<THREE.Material, THREE.Material>();
function depthOf(m: THREE.Material, crown: boolean) {
  let d = depths.get(m); if (!d) depths.set(m, d = inBreeze(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: m.side }), true, crown)); return d;
}

/** Which palms a level draws into the sun's two shadow maps. The wide one (farShadow.ts) is redrawn seldom, so it takes every palm of the map
 *  in the cheapest level, seen or not: turning round never finds a palm without its shadow. The near one skips levels that start outside it. */
function shadowCounts(m: THREE.InstancedMesh, from: number, last: boolean, total: number) {
  let seen = 0;
  m.onBeforeShadow = (_r, _o, _c, sc) => { seen = m.count; const wide = (sc as THREE.OrthographicCamera).right > 60; m.count = wide ? (last ? total : 0) : from > 36 ? 0 : seen; };
  m.onAfterShadow = () => { m.count = seen; };
}

export function palmField(items: PalmItem[], shadows: boolean, detail: number): { meshes: THREE.InstancedMesh[]; count: number; update: (cp: THREE.Vector3, fw: THREE.Vector3, zoom: number) => number; dispose: () => void } {
  const stands: Stand[] = [], meshes: THREE.InstancedMesh[] = [], by = new Map<string, PalmItem[]>(), d = new THREE.Object3D();
  for (const it of items) { const k = it.kind + '#' + (it.pick % SEEDS[detail][it.kind]) + (it.burnt ? '#b' : ''); (by.get(k) ?? by.set(k, []).get(k)!).push(it); }
  for (const [key, list] of by) {
    const [kind, v, b] = key.split('#') as [PalmKind, string, string | undefined], burnt = !!b, seed = 7001 + (+v) * 97 + kind.length * 1009, st: Stand = { levels: [], mats: [], cols: [], pos: [], n: [] };
    for (const it of list) {
      const r1 = hash(Math.round(it.x * 7), Math.round(it.z * 7), 1), r2 = hash(Math.round(it.x * 7), Math.round(it.z * 7), 2), r3 = hash(Math.round(it.x * 7), Math.round(it.z * 7), 3), w = 0.92 + r1 * 0.16;
      d.position.set(it.x, it.y, it.z); d.rotation.set(it.tilt ?? 0, it.rot, (it.tilt ?? 0) * 0.6); d.scale.set(it.h * w, it.h, it.h * w); d.updateMatrix();
      st.mats.push(d.matrix.clone()); st.pos.push(d.position.clone()); st.cols.push(new THREE.Color(0.94 + r3 * 0.2, 0.96 + r1 * 0.08, 0.9 + (1 - r3) * 0.16).multiplyScalar(0.86 + r2 * 0.24)); // sun-bleached .. lush, per tree
    }
    LEVELS[detail === 1 && !shadows ? 3 : detail].forEach(([lod, a, z], i, all) => {
      const g = palmShape(kind, seed, lod, burnt), fade: Fade = { in: i ? [a * (1 - BAND), a * (1 + BAND)] : [0, 0], out: i < all.length - 1 ? [z * (1 - BAND), z * (1 + BAND)] : [1e6, 1.1e6] }, L: Level = { near: fade.in[0], far: fade.out[1], meshes: [] };
      for (const part of ['bark', 'crown'] as const) {
        const geo = g[part]; if (!geo) continue;
        const mat = inBreeze(palmMaterial(part, kind, lod, detail, burnt, fade, shadows), !burnt, part === 'crown'), m = new THREE.InstancedMesh(geo, mat, list.length);
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = shadows;
        if (shadows && !burnt) m.customDepthMaterial = depthOf(mat, part === 'crown');
        if (shadows) shadowCounts(m, fade.in[0], i === all.length - 1, list.length);
        m.name = 'palm_' + lod; m.userData.flora = 'proc_' + kind; m.userData.tex = true; if (i) m.userData.lod = 1; L.meshes.push(m); meshes.push(m);
      }
      st.levels.push(L); st.n.push(0);
    });
    stands.push(st);
  }
  const put = (L: Level, j: number, s: Stand, i: number) => { for (const m of L.meshes) { m.setMatrixAt(j, s.mats[i]); m.setColorAt(j, s.cols[i]); } };
  return {
    meshes, count: items.length,
    /** Sort every palm into the level(s) its distance asks for; skip those well behind the view (but keep the ones whose shadow can reach it). */
    update(cp, fw, zoom) {
      palmZoom.value = zoom; let far = 0; const back = shadows ? 30 : 12, slack = 2.2;
      for (const s of stands) {
        s.n.fill(0); const lastL = s.levels.length - 1, rest: number[] = [];
        for (let i = 0; i < s.mats.length; i++) {
          const dx = s.pos[i].x - cp.x, dz = s.pos[i].z - cp.z, r = Math.hypot(dx, dz); let inLast = false;
          if (r <= back || dx * fw.x + dz * fw.z >= -0.3 * r) s.levels.forEach((L, k) => { if ((r + slack) / zoom < L.near || (r - slack) / zoom > L.far) return; put(L, s.n[k]++, s, i); if (k) far++; if (k === lastL) inLast = true; });
          if (!inLast) rest.push(i);
        }
        if (shadows) rest.forEach((i, j) => put(s.levels[lastL], s.n[lastL] + j, s, i)); // behind the drawn ones: for the wide shadow map only
        s.levels.forEach((L, k) => { for (const m of L.meshes) { if (s.n[k] || m.count || (shadows && k === lastL)) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; } m.count = s.n[k]; } });
      }
      return far;
    },
    dispose() { for (const m of meshes) { m.removeFromParent(); m.dispose(); } },
  };
}
