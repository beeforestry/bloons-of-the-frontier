// t249: the balloons of first person, modelled after their map art: a teardrop of rubber with a window of light on it, a gathered neck and
// a curl of string; a riveted iron ball; a cracked clay ball in a rope net. Plain triangles without three.js (bloons3d.ts puts them in the
// scene). The front, where the light sits, is +z; about 1.3 across, centred on the origin like the models before them.
export type V3 = [number, number, number];
export interface BloonMesh { pos: number[]; nor: number[]; /** sRGB 0..1 */ col: number[] }
export const RUBBER: Record<string, V3> = { bloon_red: [0.9, 0.07, 0.05], bloon_blue: [0.03, 0.36, 0.9], bloon_green: [0.08, 0.6, 0.16], bloon_yellow: [1, 0.74, 0.04], bloon_pink: [0.97, 0.13, 0.5] };

export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: V3, b: V3): V3 => add(a, b, -1), dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], tone = (c: V3, k: number): V3 => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
export const bump = (v: number, at: number, w: number) => Math.exp(-(((v - at) / w) ** 2)), smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** the same speckle every time */
export const hash = (a: number, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + 7.3) * 43758.5453; return s - Math.floor(s); };

export class Shape implements BloonMesh {
  pos: number[] = []; nor: number[] = []; col: number[] = [];
  tri(p: V3[], n: V3[], c: V3[]) { for (let i = 0; i < 3; i++) { this.pos.push(...p[i]); this.nor.push(...n[i]); this.col.push(...c[i]); } }
  /** A smooth sheet of rows x columns; `wrap` joins the last column to the first. Rows go up, columns to the right, seen from outside. */
  sheet(rows: number, cols: number, wrap: boolean, at: (r: number, c: number) => V3, paint: (r: number, c: number, p: V3, n: V3) => V3) {
    const P: V3[][] = [], N: V3[][] = [], C: V3[][] = [];
    for (let r = 0; r <= rows; r++) { P.push([]); for (let c = 0; c <= cols; c++) P[r].push(at(r, wrap ? c % cols : c)); }
    for (let r = 0; r <= rows; r++) { N.push([]); C.push([]); for (let c = 0; c <= cols; c++) {
      const l = wrap ? P[r][(c + cols - 1) % cols] : P[r][Math.max(0, c - 1)], q = wrap ? P[r][(c + 1) % cols] : P[r][Math.min(cols, c + 1)]; let n = cross(sub(q, l), sub(P[Math.min(rows, r + 1)][c], P[Math.max(0, r - 1)][c]));
      if (Math.hypot(...n) < 1e-9) n = P[r][c]; n = unit(n); N[r].push(n); C[r].push(paint(r, c, P[r][c], n));
    } }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (const t of [[[r, c], [r, c + 1], [r + 1, c + 1]], [[r, c], [r + 1, c + 1], [r + 1, c]]]) this.tri(t.map(([a, b]) => P[a][b]), t.map(([a, b]) => N[a][b]), t.map(([a, b]) => C[a][b]));
  }
  /** Turned on a lathe: `prof(k)` = [radius, height], k 0..1 from the bottom. */
  lathe(rows: number, cols: number, prof: (k: number, a: number) => [number, number], paint: (k: number, a: number, p: V3) => V3) {
    const ang = (c: number) => (c / cols) * Math.PI * 2; this.sheet(rows, cols, true, (r, c) => { const [q, y] = prof(r / rows, ang(c)); return [Math.sin(ang(c)) * q, y, Math.cos(ang(c)) * q]; }, (r, c, p) => paint(r / rows, ang(c), p));
  }
  tube(path: V3[], r: number | ((i: number) => number), sides: number, paint: (i: number, s: number) => V3, loop = false) {
    const n = path.length, T = path.map((_, i) => unit(sub(path[loop ? (i + 1) % n : Math.min(n - 1, i + 1)], path[loop ? (i + n - 1) % n : Math.max(0, i - 1)])));
    const N = path.map((p, i) => { const ref: V3 = Math.hypot(...p) > 0.3 ? p : [0.3, 0, 1]; return unit(sub(ref, T[i].map((v) => v * dot(ref, T[i])) as V3)); }), B = T.map((t, i) => cross(t, N[i]));
    this.sheet(loop ? n : n - 1, sides, true, (i, s) => { const k = i % n, a = (s / sides) * Math.PI * 2, q = typeof r === 'number' ? r : r(i); return add(add(path[k], N[k], Math.cos(a) * q), B[k], Math.sin(a) * q); }, (i, s) => paint(i, s));
  }
  /** A rivet or a knot: a low cone of `sides` faces standing on `at` along `up`. */
  stud(at: V3, up: V3, r: number, h: number, sides: number, c: V3) {
    const u = unit(cross(up, Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(up, u), top = add(at, up, h), ring = Array.from({ length: sides }, (_, i) => { const a = (i / sides) * 6.28319; return add(add(at, u, Math.cos(a) * r), v, Math.sin(a) * r); });
    for (let i = 0; i < sides; i++) { const a = ring[i], b = ring[(i + 1) % sides], na = unit(add(unit(sub(a, at)), up, 0.8)), nb = unit(add(unit(sub(b, at)), up, 0.8)); this.tri([a, b, top], [na, nb, up], [tone(c, 0.72), tone(c, 0.72), tone(c, 1.25)]); }
  }
}

// ------------------------------------------------------------------ rubber
const body = (k: number): [number, number] => { const f = Math.PI * (1 - k), low = f > Math.PI / 2; return [Math.max(0.055, 0.55 * Math.pow(Math.max(0, Math.sin(f)), low ? 1.24 : 0.98)) * (k >= 1 ? 0 : 1), 0.08 + Math.cos(f) * (low ? 0.84 : 0.64)]; };
function rubber(base: V3): BloonMesh {
  const s = new Shape(), deep = tone(base, 0.76), pale = mix(base, [1, 1, 1], 0.42);
  s.lathe(15, 22, body, (_, a, p) => { // light from the upper left, and glowing through the thin rubber low on the right
    const turn = Math.cos(a + 0.75), hi = smooth(-0.8, 0.7, p[1]); let c = mix(deep, base, Math.min(1, 0.3 + 0.75 * hi + 0.12 * turn));
    c = mix(c, pale, 0.5 * bump(a, 0.98, 0.3) * bump(p[1], -0.2, 0.26)); return mix(c, pale, 0.28 * bump(p[1], 0.5, 0.2) * Math.max(0, turn));
  });
  // the window's reflection: a tall pane and a small one under it
  const pane = (a0: number, a1: number, k0: number, k1: number, rows: number) => s.sheet(rows, 4, false, (r, c) => { const v = r / rows, u = c / 4, k = k0 + (k1 - k0) * v, pinch = 0.1 * (2 * v - 1) ** 2, a = a0 + (a1 - a0) * (u + (0.5 - u) * pinch) + 0.12 * v, [q, y] = body(k); return [Math.sin(a) * (q + 0.006), y + 0.003, Math.cos(a) * (q + 0.006)]; }, (r) => mix([1, 1, 1], pale, r / rows > 0.5 ? 0 : 0.18));
  pane(-0.92, -0.46, 0.62, 0.77, 4); pane(-0.9, -0.62, 0.555, 0.6, 1);
  // the neck: tied tight, then a gathered lip
  const fold = (a: number, n: number) => 1 + n * Math.cos(a * 7); s.lathe(5, 21, (k, a) => ([[0.03, -0.895], [0.125 * fold(a, 0.16), -0.905], [0.105 * fold(a, 0.12), -0.855], [0.052, -0.8], [0.06, -0.775], [0.075, -0.735]] as [number, number][])[Math.round(k * 5)], (k, a) => tone(k < 0.1 ? deep : base, 0.72 + 0.24 * Math.cos(a * 7) * (k < 0.7 ? 1 : 0.2)));
  s.tube(Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * 6.28319; return [Math.sin(a) * 0.06, -0.8, Math.cos(a) * 0.06] as V3; }), 0.017, 4, () => tone(base, 0.62), true);
  // the string: two strands twisted together, curling as it hangs
  const line = Array.from({ length: 30 }, (_, i) => { const k = i / 29, a = k * 15, w = 0.02 + 0.045 * Math.sin(k * Math.PI); return [Math.sin(a) * w + 0.05 * Math.sin(k * 4), -0.88 - k * 0.66, Math.cos(a) * w] as V3; });
  s.tube(line, 0.019, 4, (i, q) => ((i + q) % 4 < 2 ? [0.9, 0.84, 0.7] : mix(base, [0.6, 0.5, 0.36], 0.6))); return s;
}

// ------------------------------------------------------------------ iron and clay
const R = 0.62;
/** A tied sack mouth under the ball. */
function mouth(s: Shape, c: V3, wire: V3, folds: number) {
  s.lathe(6, folds * 3, (k, a) => { const f = Math.cos(a * folds); return ([[0.07, -0.86], [0.2 * (1 + 0.15 * f), -0.9], [0.185 * (1 + 0.14 * f), -0.84], [0.125 * (1 + 0.05 * f), -0.75], [0.12 * (1 + 0.05 * f), -0.68], [0.17 * (1 + 0.05 * f), -0.61], [0.27, -0.53]] as [number, number][])[Math.round(k * 6)]; }, (k, a) => tone(c, (k < 0.1 ? 0.35 : 0.8) + 0.3 * Math.cos(a * folds) * (1 - k * 0.6)));
  for (const y of [-0.69, -0.74]) s.tube(Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * 6.28319; return [Math.sin(a) * 0.137, y + 0.012 * Math.sin(a), Math.cos(a) * 0.137] as V3; }), 0.024, 4, (i, q) => tone(wire, (i + q) % 2 ? 1.1 : 0.7), true);
}
function lead(): BloonMesh {
  const s = new Shape(), seams: { n: V3; d: number }[] = [{ n: unit([0.86, 0.3, -0.42]), d: 0.06 }, { n: unit([-0.35, 0.42, 0.84]), d: -0.12 }, { n: unit([0.12, 1, 0.1]), d: -0.3 }, { n: unit([0.75, -0.5, 0.55]), d: 0.35 }];
  const dents = Array.from({ length: 11 }, (_, i) => { const y = hash(i, 1) * 1.7 - 0.85, a = hash(i, 2) * 6.28, q = Math.sqrt(1 - y * y); return { p: [q * Math.sin(a), y, q * Math.cos(a)] as V3, r: 0.13 + 0.12 * hash(i, 3), h: 0.02 + 0.022 * hash(i, 4) }; });
  const far = (u: V3) => dents.reduce((h, d) => h - d.h * bump(Math.hypot(...sub(u, d.p)), 0, d.r), 0), iron: V3 = [0.27, 0.28, 0.3], edge: V3 = [0.6, 0.6, 0.62];
  s.lathe(17, 26, (k, a) => { const f = Math.PI * (1 - k), u: V3 = [Math.sin(f) * Math.sin(a), Math.cos(f), Math.sin(f) * Math.cos(a)], r = R * (1 + far(u)); return [Math.sin(f) * r, 0.02 + Math.cos(f) * r]; }, (_, a, p) => {
    const u = unit(sub(p, [0, 0.02, 0])), side = seams.map((q) => (dot(u, q.n) > q.d ? 1 : 0)), n = side[0] + side[1] * 2 + (side[2] ? 0 : 4) + side[3] * 8, wear = hash(Math.round(a * 9), Math.round(p[1] * 21)); return tone(mix(iron, edge, 0.34 * wear * wear + Math.max(0, far(u) * -4)), 0.7 + 0.42 * hash(n, 5) + 0.1 * u[1]);
  });
  for (const q of seams) {
    const u = unit(cross(q.n, [0.3, 0.2, 1])), v = cross(q.n, u), rr = Math.sqrt(1 - q.d * q.d), dir = (a: number, off = 0): V3 => unit(add(add([q.n[0] * q.d, q.n[1] * q.d, q.n[2] * q.d], u, Math.cos(a) * rr), add([v[0] * Math.sin(a) * rr, v[1] * Math.sin(a) * rr, v[2] * Math.sin(a) * rr], q.n, off)));
    const put = (d: V3, h: number): V3 => add([0, 0.02, 0], d, R * (1 + far(d)) + h), W = [[0.04, -0.004], [0.026, 0.014], [-0.026, 0.014], [-0.04, -0.004]];
    s.sheet(34, 3, false, (r, c) => put(dir((r / 34) * 6.28319, W[c][0]), W[c][1]), (_, c) => tone(edge, c === 0 || c === 3 ? 0.28 : 0.72));
    for (let i = 0; i < 18; i++) for (const sd of [1, -1]) { const d = dir(((i + (sd > 0 ? 0 : 0.5)) / 18) * 6.28319, sd * 0.09); if (d[1] > -0.82) s.stud(put(d, -0.002), d, 0.031, 0.028, 6, edge); }
  }
  mouth(s, [0.3, 0.3, 0.32], [0.55, 0.55, 0.57], 8); return s;
}
/** Icosahedron split n times along each edge, on the unit sphere. */
function geodesic(n: number): { v: V3[]; f: [number, number, number][] } {
  const t = (1 + Math.sqrt(5)) / 2, ico = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[]).map(unit);
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const v: V3[] = [], ids = new Map<string, number>(), f: [number, number, number][] = [], id = (p: V3) => { const u = unit(p), k = u.map((q) => Math.round(q * 1e4)).join(); let i = ids.get(k); if (i == null) { ids.set(k, i = v.length); v.push(u); } return i; };
  for (const [a, b, c] of F) { const at = (i: number, j: number) => id(add(add(ico[a], sub(ico[b], ico[a]), i / n), sub(ico[c], ico[a]), j / n)); for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) { f.push([at(i, j), at(i + 1, j), at(i, j + 1)]); if (i + j < n - 1) f.push([at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]); } }
  return { v, f };
}
/** The cells around the points of a geodesic: rings of corners, in order seen from outside. */
function cells(n: number, shake: number): { mid: V3; ring: V3[] }[] {
  const g = geodesic(n), mids = g.f.map((t, i) => unit(add(add(g.v[t[0]], g.v[t[1]]), g.v[t[2]]).map((q, k) => q / 3 + (hash(i, k + 11) - 0.5) * shake) as V3));
  return g.v.map((mid, i) => { const u = unit(cross(Math.abs(mid[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], mid)), w = cross(mid, u), ring = g.f.map((t, k) => (t.includes(i) ? k : -1)).filter((k) => k >= 0).map((k) => mids[k]).sort((a, b) => Math.atan2(dot(a, w), dot(a, u)) - Math.atan2(dot(b, w), dot(b, u))); return { mid, ring }; });
}
function ceramic(): BloonMesh {
  const s = new Shape(), at = (d: V3, r: number): V3 => add([0, 0.02, 0], d, r), clay: V3 = [0.9, 0.85, 0.74], dark: V3 = [0.36, 0.28, 0.2], rope: V3 = [0.46, 0.31, 0.17];
  s.lathe(9, 14, (k) => [Math.sin(Math.PI * (1 - k)) * (R - 0.018), 0.02 + Math.cos(Math.PI * (1 - k)) * (R - 0.018)], () => dark); // seen through the cracks
  cells(3, 0.24).forEach(({ mid, ring }, i) => {
    const lift = R + 0.006 * hash(i, 1), c = tone(mix(clay, [0.78, 0.66, 0.5], 0.4 * hash(i, 2) ** 2), 0.86 + 0.16 * hash(i, 3)), top = ring.map((q) => unit(add(q, sub(mid, q), 0.062))), foot = ring.map((q) => unit(add(q, sub(mid, q), 0.022)));
    top.forEach((a, k) => { const j = (k + 1) % top.length, b = top[j], fa = foot[k], fb = foot[j], n = unit(add(add(a, b), mid)); s.tri([at(mid, lift + 0.006), at(a, lift), at(b, lift)], [mid, unit(add(mid, a)), unit(add(mid, b))], [tone(c, 1.06), c, c]);
      const o = unit(sub(add(fa, fb), add(a, b))), e = unit(add(n, o, 0.9)), m = mix(c, dark, 0.45); s.tri([at(a, lift), at(fa, R - 0.02), at(fb, R - 0.02)], [e, e, e], [m, dark, dark]); s.tri([at(a, lift), at(fb, R - 0.02), at(b, lift)], [e, e, e], [m, dark, m]); });
  });
  const net = cells(1, 0), done = new Set<string>(), key = (p: V3) => p.map((q) => Math.round(q * 1e3)).join(); // twelve five-sided meshes
  for (const { ring } of net) ring.forEach((a, k) => { const b = ring[(k + 1) % ring.length], id = [key(a), key(b)].sort().join('|'); if (done.has(id)) return; done.add(id);
    s.tube(Array.from({ length: 6 }, (_, i) => at(unit(add(a, sub(b, a), i / 5)), R + 0.02)), 0.024, 4, (i, q) => tone(rope, (i + q) % 2 ? 1.12 : 0.68)); });
  const knots = new Map(net.flatMap(({ ring }) => ring.map((q) => [key(q), q] as const))); for (const q of knots.values()) if (q[1] > -0.85) s.stud(at(q, R - 0.005), q, 0.05, 0.055, 6, rope);
  mouth(s, [0.72, 0.56, 0.34], rope, 8); return s;
}
export function bloonMesh(id: string): BloonMesh | null { return RUBBER[id] ? rubber(RUBBER[id]) : id === 'bloon_lead' ? lead() : id === 'bloon_ceramic' ? ceramic() : null; }
