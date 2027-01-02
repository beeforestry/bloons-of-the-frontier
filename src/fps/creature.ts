// t201: sculpting kit + material for the first-person mobs and soldiers modelled in code (bugs3d.ts, troops3d.ts).
// A creature is ONE mesh: colour, roughness / metal / glow / camouflage and the leg rig all live in vertex attributes, so a crowd of
// them is a single instanced draw. Models face +X, up +Y, feet at y = 0, metres.
//   aMat  = roughness, metalness, glow, camouflage amount
//   aRig  = hip pivot xyz + limb code (0 body, 1..2 leg with phase (code-1)*2pi, 3..4 soldier leg, -1/-2 beating wing)
//   aRig2 = knee pivot xyz + knee weight (0 above the knee, 1 below) + 2 x which part it is (t293, limbs3d.ts: 1 head, 2 / 3 arm left / right, 4 / 5 legs left / right)
//   aCripple = broken legs 0..1 + 2 x the parts it has lost (1 arm left, 2 arm right, 4 legs left, 8 legs right): a lost one ends in a stump
import * as THREE from 'three';
import { letLightThrough } from './subsurface';
import { BEND_GLSL, bendUniforms, newBend, type Bend } from './attackBend';

export type V3 = [number, number, number];
export interface Surf { c: number; c2?: number; rough?: number; metal?: number; glow?: number; camo?: number }
export interface LegRig { hip: V3; knee: V3; code: number }

export const creatureTime = { value: 0 };
const STILL_WING = { value: new THREE.Vector3(0, 0, 1) };
const NO_RIG: LegRig = { hip: [0, 0, 0], knee: [0, 0, 0], code: 0 };

const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth 3D value noise, 0..1. */
export function noise3(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, s = (t: number) => t * t * (3 - 2 * t), u = s(f), v = s(g), w = s(h), L = (a: number, b: number, t: number) => a + (b - a) * t;
  const q = (dz: number) => L(L(hash(i, j, k + dz), hash(i + 1, j, k + dz), u), L(hash(i, j + 1, k + dz), hash(i + 1, j + 1, k + dz), u), v);
  return L(q(0), q(1), w);
}
export const mixN = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
export const sstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** One grid vertex: position, plus a shade multiplier and how far to blend to the second colour. */
export interface GV { p: V3; shade?: number; mix?: number; knee?: number }
export type Row = [y: number, x: number, hx: number, hz: number, pow?: number, shade?: number];
export class Sculpt {
  private pos: number[] = []; private col: number[] = []; private mat: number[] = []; private r1: number[] = []; private r2: number[] = []; private idx: number[] = [];
  rig: LegRig = NO_RIG; private flat = new Set<number>();
  /** d = level of detail: 1 near, ~0.5 far away / weak devices (fewer sides and rings, same shape). */
  constructor(readonly d = 1) {}
  n(full: number, min = 4) { return Math.max(min, Math.round(full * this.d)); }
  get tris() { return this.idx.length / 3; }
  /** A rows x cols vertex grid; `closed` joins the last column to the first. */
  grid(rows: number, cols: number, f: (r: number, c: number) => GV, s: Surf, closed = false, flip = false) {
    const base = this.pos.length / 3, A = new THREE.Color(s.c), B = new THREE.Color(s.c2 ?? s.c), g = this.rig;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const v = f(r, c), sh = v.shade ?? 1, m = clamp01(v.mix ?? 0);
      this.pos.push(...v.p); this.col.push(mixN(A.r, B.r, m) * sh, mixN(A.g, B.g, m) * sh, mixN(A.b, B.b, m) * sh);
      this.mat.push(s.rough ?? 0.6, s.metal ?? 0, s.glow ?? 0, s.camo ?? 0); this.r1.push(...g.hip, g.code); this.r2.push(...g.knee, v.knee ?? 0);
    }
    const cc = closed ? cols : cols - 1;
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cc; c++) {
      const a = base + r * cols + c, b = base + r * cols + (c + 1) % cols, d = a + cols, e = b + cols;
      if (flip) this.idx.push(a, b, d, b, e, d); else this.idx.push(a, d, b, b, d, e);
    }
    return this;
  }
  /** Tube through `pts` with radii `rad`; oval by `flat` (second axis scale). `knee(t)` gives the knee weight along it. */
  tube(pts: V3[], rad: number[], s: Surf, o: { seg?: number; flat?: number; cap?: boolean; shade?: (t: number, a: number) => number; mix?: (t: number, a: number) => number; disp?: (t: number, a: number) => number; knee?: (t: number) => number; up?: V3 } = {}) {
    const seg = this.n(o.seg ?? 8); if (this.d < 0.8 && pts.length > 5) { const k = this.n(pts.length, 4), pick = Array.from({ length: k }, (_, i) => Math.round((i / (k - 1)) * (pts.length - 1))); pts = pick.map((i) => pts[i]); rad = pick.map((i) => rad[i]); }
    const P = pts.map((p) => new THREE.Vector3(...p)), n = P.length, T = P.map((_, i) => P[Math.min(n - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize());
    let U = new THREE.Vector3(...(o.up ?? [0, 1, 0])); if (Math.abs(U.dot(T[0])) > 0.92) U.set(1, 0, 0); if (Math.abs(U.dot(T[0])) > 0.92) U.set(0, 0, 1);
    const F = T.map((t) => { U = U.clone().addScaledVector(t, -U.dot(t)).normalize(); return [U, new THREE.Vector3().crossVectors(t, U)] as const; });
    const caps = o.cap === false ? 0 : 1, R = n + caps * 2;
    return this.grid(R, seg, (r, c) => {
      const i = Math.max(0, Math.min(n - 1, r - caps)), end = caps && (r === 0 || r === R - 1), t = i / (n - 1), a = (c / seg) * Math.PI * 2, k = end ? 0.0001 : rad[i] * (1 + (o.disp?.(t, a) ?? 0)), [u, v] = F[i];
      const q = P[i].clone().addScaledVector(u, Math.cos(a) * k).addScaledVector(v, Math.sin(a) * k * (o.flat ?? 1)); if (end) q.addScaledVector(T[i], (r === 0 ? -1 : 1) * rad[i] * 0.35);
      return { p: [q.x, q.y, q.z], shade: (o.shade?.(t, a) ?? 1) * (0.8 + 0.2 * (Math.cos(a) * u.y + Math.sin(a) * v.y + 1) / 2 * 1.2), mix: o.mix?.(t, a), knee: o.knee?.(t) };
    }, s, true, true);
  }
  /** Curved horn / claw / spine from a to b, bowed by `bow`. */
  horn(a: V3, b: V3, r: number, s: Surf, bow: V3 = [0, 0, 0], seg = 6, rings = 4, shade = 1, knee = 0) {
    rings = this.n(rings, 2);
    const pts: V3[] = [], rad: number[] = [];
    for (let i = 0; i <= rings; i++) { const t = i / rings, q = 4 * t * (1 - t); pts.push([mixN(a[0], b[0], t) + bow[0] * q, mixN(a[1], b[1], t) + bow[1] * q, mixN(a[2], b[2], t) + bow[2] * q]); rad.push(r * Math.max(0.03, 1 - t ** 1.25)); }
    return this.tube(pts, rad, s, { seg: this.d < 0.8 ? 4 : seg, cap: false, shade: (t) => shade * (0.7 + 0.5 * t), mix: (t) => t, knee: () => knee });
  }
  ball(c: V3, r: number | V3, s: Surf, seg = 10, rings = 7, o: { shade?: (n: V3) => number; mix?: (n: V3) => number; disp?: (n: V3) => number; knee?: number } = {}) {
    seg = this.n(seg, 5); rings = this.n(rings, 4); const R = typeof r === 'number' ? [r, r, r] : r;
    return this.grid(rings, seg, (i, j) => { const v = (i / (rings - 1)) * Math.PI, a = (j / seg) * Math.PI * 2, n: V3 = [Math.sin(v) * Math.cos(a), Math.cos(v), Math.sin(v) * Math.sin(a)], k = 1 + (o.disp?.(n) ?? 0);
      return { p: [c[0] + n[0] * R[0] * k, c[1] + n[1] * R[1] * k, c[2] + n[2] * R[2] * k], shade: (o.shade?.(n) ?? 1) * (0.82 + 0.18 * n[1]), mix: o.mix?.(n), knee: o.knee }; }, s, true, true);
  }
  /** Rounded slab (super-ellipsoid): armour plates, pouches, packs, helmets. `rot` = Euler xyz. */
  slab(c: V3, h: V3, s: Surf, o: { pow?: number; rot?: V3; seg?: number; rings?: number; knee?: number; shade?: number; bend?: (p: V3) => V3 } = {}) {
    const e = 2 / (o.pow ?? 5), sp = (x: number) => Math.sign(x) * Math.abs(x) ** e, seg = this.n(o.seg ?? 16, 8), rings = this.n(o.rings ?? 8, 5), E = new THREE.Euler(...(o.rot ?? [0, 0, 0])), V = new THREE.Vector3();
    return this.grid(rings, seg, (i, j) => { const v = (i / (rings - 1)) * Math.PI, a = ((j + 0.5) / seg) * Math.PI * 2, q: V3 = [sp(Math.sin(v) * Math.cos(a)), sp(Math.cos(v)), sp(Math.sin(v) * Math.sin(a))];
      let p: V3 = [q[0] * h[0], q[1] * h[1], q[2] * h[2]]; if (o.bend) p = o.bend(p); V.set(...p).applyEuler(E);
      const edge = q.filter((x) => Math.abs(x) > 0.8).length > 1 ? 1.22 : 1; return { p: [c[0] + V.x, c[1] + V.y, c[2] + V.z], shade: (o.shade ?? 1) * edge * (0.85 + 0.15 * q[1]), knee: o.knee }; }, s, true, true);
  }
  /** stacked cross-sections (x half-depth, z half-width, super-ellipse) */
  loft(rows: Row[], s: Surf, o: { z?: number; seg?: number; knee?: (y: number) => number; fold?: number; rows?: number; edge?: boolean } = {}) {
    const seg = this.n(o.seg ?? 14, 8), N = this.n(o.rows ?? rows.length * 2, rows.length), at = (t: number) => { const u = t * (rows.length - 1), i = Math.min(rows.length - 2, Math.floor(u)), f = u - i, a = rows[i], b = rows[i + 1]; return [0, 1, 2, 3, 4, 5].map((q) => mixN(a[q] ?? (q === 4 ? 2.4 : 1), b[q] ?? (q === 4 ? 2.4 : 1), f)); };
    return this.grid(N + 2, seg, (r, c) => { const cap = r === 0 || r === N + 1, t = clamp01((r - 1) / (N - 1)), [y, x, hx, hz, pw, sh] = at(t), a = (c / seg) * Math.PI * 2, e = 2 / pw, ca = Math.cos(a), sa = Math.sin(a), f = o.fold ? (noise3(y * 26 + Math.sin(a) * 2, Math.cos(a) * 2, x * 9) - 0.5) * o.fold : 0, g = cap ? 0.001 : 1 + f;
      return { p: [x + Math.sign(ca) * Math.abs(ca) ** e * hx * g, y, (o.z ?? 0) + Math.sign(sa) * Math.abs(sa) ** e * hz * g], shade: sh * (1 + f * 2.2), knee: o.knee?.(y), mix: o.edge && (r <= 1 || r >= N) ? 0.8 : 0.08 }; }, s, true, rows[0][0] > rows[rows.length - 1][0]);
  }
  /** Flat-shaded chamfered box (guns, pouches, armour blocks). h = half sizes, b = chamfer; `taper` narrows the +X end. */
  brick(c: V3, h: V3, s: Surf, o: { b?: number; rot?: V3; shade?: number; knee?: number; taper?: number } = {}) {
    const b = this.d <= 0.8 ? 0 : Math.min(o.b ?? 0.008, h[0] * 0.6, h[1] * 0.6, h[2] * 0.6), E = new THREE.Euler(...(o.rot ?? [0, 0, 0])), V = new THREE.Vector3(), sg = [-1, 1], q: V3[][] = [];
    const P = (a: number, i: number, j: number, k: number): V3 => { const v: V3 = [i * (h[0] - (a === 0 ? 0 : b)), j * (h[1] - (a === 1 ? 0 : b)), k * (h[2] - (a === 2 ? 0 : b))]; if (o.taper && i > 0) { v[1] *= o.taper; v[2] *= o.taper; } return v; };
    for (const i of sg) { q.push([P(0, i, -1, -1), P(0, i, 1, -1), P(0, i, 1, 1), P(0, i, -1, 1)], [P(1, -1, i, -1), P(1, 1, i, -1), P(1, 1, i, 1), P(1, -1, i, 1)], [P(2, -1, -1, i), P(2, 1, -1, i), P(2, 1, 1, i), P(2, -1, 1, i)]); }
    if (this.d > 0.8) for (const i of sg) for (const j of sg) { q.push([P(0, i, j, -1), P(0, i, j, 1), P(1, i, j, 1), P(1, i, j, -1)], [P(0, i, -1, j), P(0, i, 1, j), P(2, i, 1, j), P(2, i, -1, j)], [P(1, -1, i, j), P(1, 1, i, j), P(2, 1, i, j), P(2, -1, i, j)]); }
    q.forEach((f, n) => { const v0 = f[0], n1 = [f[1][0] - v0[0], f[1][1] - v0[1], f[1][2] - v0[2]], n2 = [f[2][0] - v0[0], f[2][1] - v0[1], f[2][2] - v0[2]], nn = [n1[1] * n2[2] - n1[2] * n2[1], n1[2] * n2[0] - n1[0] * n2[2], n1[0] * n2[1] - n1[1] * n2[0]], out = f.reduce((a, p) => a + p[0] * nn[0] / h[0] + p[1] * nn[1] / h[1] + p[2] * nn[2] / h[2], 0) > 0, base = this.pos.length / 3;
      const r = out ? f : [f[3], f[2], f[1], f[0]], pts = r.map((p) => { V.set(...p).applyEuler(E); return [c[0] + V.x, c[1] + V.y, c[2] + V.z] as V3; }), len = Math.hypot(nn[0], nn[1], nn[2]) || 1, ny = (out ? nn[1] : -nn[1]) / len;
      for (let i = 0; i < 4; i++) this.flat.add(base + i); this.grid(2, 2, (i, j) => ({ p: pts[i === 0 ? j : 3 - j], shade: (o.shade ?? 1) * (n < 6 ? 0.9 + 0.12 * ny : 1.35), knee: o.knee }), s, false, true); });
    return this;
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute;
    g.setAttribute('position', new F(this.pos, 3)); g.setIndex(this.idx); g.computeVertexNormals(); weldNormals(g, this.flat);
    g.setAttribute('color', new F(this.col, 3)); g.setAttribute('aMat', new F(this.mat, 4)); g.setAttribute('aRig', new F(this.r1, 4)); g.setAttribute('aRig2', new F(this.r2, 4));
    g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}
/** Poles of the grids are many vertices on one spot: give them one shared normal so they don't pinch. */
function weldNormals(g: THREE.BufferGeometry, flat: Set<number>) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), m = new Map<string, number[]>();
  for (let i = 0; i < p.count; i++) { if (flat.has(i)) continue; const k = `${Math.round(p.getX(i) * 2500)},${Math.round(p.getY(i) * 2500)},${Math.round(p.getZ(i) * 2500)}`; const l = m.get(k); if (l) l.push(i); else m.set(k, [i]); }
  for (const l of m.values()) if (l.length > 2) { let x = 0, y = 0, z = 0; for (const i of l) { x += n.getX(i); y += n.getY(i); z += n.getZ(i); } const q = Math.hypot(x, y, z) || 1; for (const i of l) n.setXYZ(i, x / q, y / q, z / q); }
}

/** t293: what is left of a limb that came off. `a` = where it joins the body, `b` = its next joint: it ends in a ragged lump part of the way there; off (in: below the joint) says whether this spot belonged to what is gone. */
export const STUMP = `
bool limbGone(float part, float gone) { return part > 1.5 && mod(floor(gone / (part < 2.5 ? 1.0 : part < 3.5 ? 2.0 : part < 4.5 ? 4.0 : 8.0) + 0.01), 2.0) > 0.5; }
vec3 stump(vec3 p, vec3 a, vec3 b, float isP, inout float off) {
  vec3 ab = b - a, c = a + ab * 0.5, d = position - c; float t = dot(position - a, ab) / max(1e-5, dot(ab, ab)), L = length(d), r = length(ab) * 0.14 * (1.0 + 0.45 * sin(position.x * 91.0) * sin(position.y * 83.0 + position.z * 77.0));
  if (off < 0.5 && t < 0.5) { off = 0.0; return p; } off = 1.0; d /= max(L, 1e-4); return mix(d, c + d * min(L, r), isP);
}`;
/** Fragment: the colour of a stump. */
export const GORE = 'if (vCripple > 1.0) { float gk = smoothstep(1.05, 1.5, vCripple); diffuseColor.rgb = mix(diffuseColor.rgb, uGore * (0.55 + 0.45 * sin(vObj.x * 60.0) * sin(vObj.z * 71.0 + vObj.y * 53.0)), gk); }';
const RIG = `
attribute vec4 aRig; attribute vec4 aRig2; attribute float aWalk; attribute float aGait; attribute float aCripple;
uniform float uWalkU; uniform float uCripple; uniform float uCreT; uniform vec3 uWing; uniform float uGone;
varying float vCripple;
${STUMP}vec3 bofTurn(vec3 p, vec3 c, vec3 ax, float a, float isP) { vec3 q = p - c * isP; float s = sin(a), k = cos(a); return q * k + cross(ax, q) * s + ax * dot(ax, q) * (1.0 - k) + c * isP; }
vec3 bofRig(vec3 p, float isP) {
  float code = aRig.w, w = uWalkU + aWalk, part = floor(aRig2.w * 0.5 + 0.01), knw = aRig2.w - 2.0 * part, gone = floor(aCripple * 0.5 + 0.01) + uGone, crp = max(aCripple - 2.0 * floor(aCripple * 0.5 + 0.01), uCripple);
  vCripple = crp * step(0.5, code);
  if (limbGone(part, gone)) { float off = knw; vec3 q = stump(p, aRig.xyz, aRig2.xyz, isP, off); if (off > 0.5) { p = q; knw = 0.0; vCripple = 2.0; } }
  if (code > 4.5) { // free arm: swings against the leg on its side
    p = bofTurn(p, aRig.xyz, vec3(0.0, 0.0, 1.0), 0.06 - sin(w + (code - 5.0) * 6.283185) * 0.42 * aGait, isP);
  } else if (code > 2.5) { // soldier leg: thigh swings about the hip, the shin folds while it comes forward
    float side = code > 3.25 ? 1.0 : -1.0, ph = w + (code - 3.0) * 6.283185, g = aGait;
    float th = mix(side > 0.0 ? 0.34 : -0.3, sin(ph) * 0.52 + 0.1, g), kn = mix(side > 0.0 ? 0.36 : 0.26, 0.14 + 0.95 * max(0.0, cos(ph)), g);
    p = bofTurn(p, aRig2.xyz, vec3(0.0, 0.0, 1.0), -kn * knw, isP);
    p = bofTurn(p, aRig.xyz, vec3(0.0, 0.0, 1.0), th, isP);
    p = bofTurn(p, aRig.xyz, vec3(1.0, 0.0, 0.0), -side * mix(0.13, 0.03, g), isP); // feet apart when braced
  } else if (code > 0.5) { // insect leg: sweeps fore and aft about the hip, lifts and reaches while it swings
    float ph = w + (code - 1.0) * 6.283185, sd = sign(aRig.z), cr = crp, up = max(0.0, cos(ph));
    p = bofTurn(p, aRig2.xyz, vec3(1.0, 0.0, 0.0), sd * (0.3 * up + 0.9 * cr) * knw, isP);
    p = bofTurn(p, aRig.xyz, vec3(1.0, 0.0, 0.0), -sd * (0.26 * up - 0.35 * cr), isP);
    p = bofTurn(p, aRig.xyz, vec3(0.0, 1.0, 0.0), sd * sin(ph) * 0.3 * (1.0 - cr) * sd, isP);
  } else if (code < -0.5) { // wing
    float sd = code < -1.5 ? 1.0 : -1.0; p = bofTurn(p, aRig.xyz, vec3(1.0, 0.0, 0.0), sd * (sin(uCreT * 46.0 + uWing.x) * 0.5 * uWing.z - 0.1), isP); p = bofTurn(p, aRig.xyz, vec3(0.0, 1.0, 0.0), -sd * uWing.y * 0.8, isP); // t267: its own beat, swept back in a dive
  }
  float body = code > 2.5 ? 0.0 : 1.0;
  p.y += isP * aGait * (abs(sin(w)) * 0.035 - 0.03) + isP * body * sin(w * 2.0) * 0.012;
  return p;
}`;
const NOISE = `
varying vec3 vObj; varying vec4 vMatr;
float bofH(vec3 p) { p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bofN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bofH(i), bofH(i + vec3(1,0,0)), f.x), mix(bofH(i + vec3(0,1,0)), bofH(i + vec3(1,1,0)), f.x), f.y), mix(mix(bofH(i + vec3(0,0,1)), bofH(i + vec3(1,0,1)), f.x), mix(bofH(i + vec3(0,1,1)), bofH(i + vec3(1,1,1)), f.x), f.y), f.z); }
float bofRel(vec3 p) { float a = bofN(p * 24.0), b = bofN(p * vec3(70.0, 60.0, 70.0) + 7.0); return a * 0.75 + b * 0.35; }`;

export interface CreatureOpts { corpse?: boolean; /** surface detail size (1 / m) */ grain?: number; /** t252: painted from its map picture's own model: colour and relief pictures instead of the noise */ map?: THREE.Texture; relief?: THREE.Texture; /** t253: roughness + metal and glow pictures */ orm?: THREE.Texture; shine?: THREE.Texture; /** thin wings: seen from both sides */ both?: boolean }
/** The shared material (clone-free: call it again for another instance; `userData.creature` keeps the options). */
export function creatureMaterial(o: CreatureOpts = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), u = { value: 0 }, cr = { value: 0 }; m.name = 'creature'; if (o.map) m.map = o.map; if (o.relief) m.normalMap = o.relief; if (o.orm) m.roughnessMap = m.metalnessMap = o.orm; if (o.shine && !o.corpse) { m.emissiveMap = o.shine; m.emissive.set(0xffffff); m.emissiveIntensity = 1.5; } if (o.both) m.side = THREE.DoubleSide;
  m.envMapIntensity = 0.85; const bend = newBend(), wing = { value: new THREE.Vector3(0, 0, 1) }, gone = { value: 0 }, gore = { value: new THREE.Color(0x5a0d08) }; Object.assign(m.userData, { creature: o, walkU: u, crippleU: cr, bend, goneU: gone, goreU: gore, /** t267: beat (rad ahead of the common one), swept back 0..1, how far they beat */ wing });
  const g = (o.grain ?? 26).toFixed(1);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uWalkU: u, uCripple: cr, uCreT: creatureTime, uWing: wing, uGone: gone, uGore: gore, ...bendUniforms(bend) });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${RIG}\n${BEND_GLSL}\nattribute vec4 aMat; varying vec3 vObj; varying vec4 vMatr; varying float vWing;`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = bofAtk(bofRig(objectNormal, 0.0), position, 0.0);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position; vMatr = aMat; vWing = step(aRig.w, -0.5);\ntransformed = bofAtk(bofRig(transformed, 1.0), position, 1.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vCripple, vWing; uniform vec3 uGore;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float bofA = bofN(vObj * ${g} * 0.45), bofB = bofN(vObj * ${g} * 1.7 + 7.0), bofD = bofA * 0.6 + bofB * 0.4;
  if (vMatr.w > 0.01) { float c1 = smoothstep(0.52, 0.6, bofN(vObj * vec3(9.0, 13.0, 9.0) + 3.0)), c2 = smoothstep(0.58, 0.65, bofN(vObj * vec3(12.0, 17.0, 12.0) + 31.0)); diffuseColor.rgb *= mix(1.0, mix(mix(1.0, 0.5, c1), 1.55, c2), vMatr.w); }
  ${o.map ? 'bofD = 0.5;' : 'diffuseColor.rgb *= (0.6 + 0.62 * bofD);'}
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.32, 0.2, 0.16), min(1.0, vCripple) * 0.85);
  ${GORE}
  ${o.corpse ? `{ float L = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, L * vec3(0.92, 1.0, 0.78), 0.72);
    float rot = smoothstep(0.55, 0.72, bofN(vObj * 7.0 + 11.0)), bl = smoothstep(0.62, 0.7, bofN(vObj * vec3(11.0, 5.0, 11.0) + 50.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.05, 0.025), rot * 0.6); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.006, 0.005), bl * 0.9); }` : ''}`)
      .replace('#include <roughnessmap_fragment>', o.orm ? '#include <roughnessmap_fragment>' : 'float roughnessFactor = clamp(vMatr.x + (bofD - 0.5) * 0.28, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', o.orm ? '#include <metalnessmap_fragment>' : 'float metalnessFactor = vMatr.y;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (vMatr.z < ${o.map ? '-1.0' : '0.3'}) { // relief: gradient of the grain noise in model space, carried to the screen by the model-space derivatives (smooth, no 2x2 blocks)
    float sc = 1.0 / (1.0 + dot(vViewPosition, vViewPosition) * 0.006), e = 0.006; vec3 q = vObj; float h0 = bofRel(q); vec3 gg = vec3(bofRel(q + vec3(e, 0, 0)) - h0, bofRel(q + vec3(0, e, 0)) - h0, bofRel(q + vec3(0, 0, e)) - h0) / e * 0.0055 * sc;
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1);
    vec3 gr = sign(dt) * (dot(gg, dFdx(vObj)) * r1 + dot(gg, dFdy(vObj)) * r2); normal = normalize(abs(dt) * normal - gr); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor * vMatr.z${o.corpse ? ' * 0.0' : ''};`);
    if (!o.corpse) letLightThrough(sh, { own: true, weight: 'vWing', tint: [1.6, 1.35, 0.8] }); // t260: wings
  };
  m.customProgramCacheKey = () => `creature293${o.corpse ? 'c' : ''}${o.map ? 'm' : ''}${o.relief ? 'r' : ''}${o.orm ? 'o' : ''}${o.shine ? 's' : ''}${g}`;
  return m;
}
/** Shadow-pass twin: same leg motion, so shadows walk too. */
export function creatureDepth(bend: Bend = newBend()): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), z = { value: 0 };
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uWalkU: z, uCripple: z, uCreT: creatureTime, uWing: STILL_WING, uGone: z, ...bendUniforms(bend) });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${RIG}\n${BEND_GLSL}`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = bofAtk(bofRig(transformed, 1.0), position, 1.0);'); };
  m.customProgramCacheKey = () => 'creature-depth293'; return m;
}
/** Thin see-through parts: insect wings, energy shields. */
export function filmMaterial(color: number, opacity: number, glow = 0): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, transparent: true, opacity, roughness: 0.25, metalness: 0, side: THREE.DoubleSide, depthWrite: false, vertexColors: true, emissive: color, emissiveIntensity: glow }); m.name = 'film';
  m.onBeforeCompile = (sh) => { const z = { value: 0 }; Object.assign(sh.uniforms, { uWalkU: z, uCripple: z, uCreT: creatureTime, uWing: STILL_WING, uGone: z });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${RIG}`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = bofRig(transformed, 1.0);'); letLightThrough(sh, { own: true, tint: [1.5, 1.3, 0.85] }); };
  m.customProgramCacheKey = () => 'creature-film293'; return m;
}
