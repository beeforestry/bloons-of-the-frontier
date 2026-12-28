// t251: the Sky Colossus in first person, after its map art: an iron airship of riveted plates, scuffed blue, with a brass hoop round the
// chest, two brass bands sweeping back to the tail, four plated fins and a bolted nose. Nose at +x, four metres long at scale 1 like the
// file it replaces. Plain triangles without three.js (bloons3d.ts puts them in the scene).
import { Shape, add, cross, hash, mix, sub, tone, unit, type BloonMesh, type V3 } from './bloonMesh';

const X0 = -1.86, X1 = 1.86, FAT = 0.88;
/** The hull's radius at x: a blunt nose, fattest a little ahead of the middle, a long tail. */
const girth = (x: number) => { const k = Math.max(-1, Math.min(1, x < 0.25 ? (x - 0.25) / (0.25 - X0) : (x - 0.25) / (X1 - 0.25))); return x < 0.25 ? FAT * Math.pow(Math.max(0, 1 - Math.pow(-k, 2.1)), 0.86) : FAT * Math.pow(Math.max(0, 1 - Math.pow(k, 2.35)), 0.66); };
/** A point on the hull, `h` off its skin; angle 0 is up, a quarter turn is +z (its right side). */
const skin = (x: number, a: number, h = 0): V3 => { const r = girth(x) + h; return [x, Math.cos(a) * r, Math.sin(a) * r]; };
const out = (x: number, a: number): V3 => { const s = (girth(x + 0.01) - girth(x - 0.01)) / 0.02; return unit([-s, Math.cos(a), Math.sin(a)]); };
const BLUE: V3 = [0.17, 0.31, 0.49], PALE: V3 = [0.62, 0.7, 0.78], SOOT: V3 = [0.07, 0.09, 0.13], BRASS: V3 = [0.8, 0.55, 0.2], STEEL: V3 = [0.5, 0.52, 0.55];
/** Scuffed paint: a tone per plate, wiped lighter in streaks, bare metal in spots. */
const worn = (c: V3, plate: number, x: number, a: number): V3 => {
  const u = Math.round(x * 14), v = Math.round(a * 11), speck = hash(u * 3 + plate, v), streak = hash(plate, Math.round(a * 5 + x * 2)); let q = tone(c, 0.72 + 0.56 * hash(plate, 5));
  q = mix(q, PALE, 0.42 * streak * streak + (speck > 0.84 ? 0.45 : 0)); return speck < 0.08 ? tone(q, 0.62) : q;
};

export function blimpMesh(): BloonMesh {
  const s = new Shape(), TAU = Math.PI * 2;
  // what shows between the plates
  s.sheet(20, 28, true, (r, c) => { const x = X0 + (X1 - X0) * (r / 20); return skin(x, (c / 28) * TAU, -0.012); }, () => SOOT);
  // plates: rings of them, every other ring turned half a plate, each standing a little proud with a bevel all round
  const cuts = [-1.8, -1.52, -1.18, -0.78, -0.34, 0.1, 0.5, 0.88, 1.2, 1.48, 1.7], per = [6, 8, 10, 10, 12, 12, 12, 10, 8, 6]; let id = 0;
  for (let i = 0; i < per.length; i++) for (let j = 0; j < per[i]; j++) {
    const n = per[i], w = TAU / n, a0 = (j + (i % 2) * 0.5) * w, x0 = cuts[i] + 0.012, x1 = cuts[i + 1] - 0.012, R = Math.max(0.2, girth((x0 + x1) / 2)), gap = 0.013 / R, k = ++id, U = 4, V = 5;
    const lift = (u: number, v: number) => (u === 0 || v === 0 || u === U || v === V ? -0.008 : 0.016 + 0.006 * (hash(k, 9) - 0.5)), dent = hash(k, 21) > 0.72 ? 0.016 : 0;
    const X = (u: number) => (u <= 1 ? x0 + (u ? 0.022 : 0) : u >= U - 1 ? x1 - (u === U ? 0 : 0.022) : x0 + (x1 - x0) * (u / U)), A = (q: number, v = V - q) => a0 + gap + (v <= 1 ? (v ? 0.022 / R : 0) : v >= V - 1 ? w - 2 * gap - (v === V ? 0 : 0.022 / R) : (w - 2 * gap) * (v / V));
    s.sheet(V, U, false, (r, c) => skin(X(c), A(r), lift(c, r) - (c === 2 && (r === 2 || r === 3) ? dent : 0)), (r, c) => (r === 0 || r === V || c === 0 || c === U ? tone(BLUE, 0.4) : worn(BLUE, k, X(c), A(r))));
    // rivets along its front and back edge
    const m = Math.max(2, Math.round((w * R) / 0.17)); for (let q = 0; q < m; q++) for (const x of [x0 + 0.045, x1 - 0.045]) { const a = a0 + gap + (w - 2 * gap) * ((q + 0.5) / m); if (girth(x) > 0.2) s.stud(skin(x, a, 0.014), out(x, a), 0.021, 0.021, 5, STEEL); }
  }
  // a strap over the plates along a line of points on the hull: `half` wide, standing `h` off it
  const strap = (line: { x: number; a: number }[], half: number, h: number, closed: boolean) => {
    const N = line.length, P = line.map((q) => skin(q.x, q.a, h)), up = line.map((q) => out(q.x, q.a)), side = line.map((_, i) => unit(cross(sub(P[closed ? (i + 1) % N : Math.min(N - 1, i + 1)], P[closed ? (i + N - 1) % N : Math.max(0, i - 1)]), up[i]))), W = [[-1, -0.03], [-0.86, 0], [0, 0.007], [0.86, 0], [1, -0.03]];
    s.sheet(closed ? N : N - 1, 4, false, (r, c) => { const i = r % N, [w, d] = W[c]; return add(add(P[i], side[i], w * half), up[i], d); }, (r, c) => (c === 0 || c === 4 ? tone(BRASS, 0.4) : mix(tone(BRASS, 0.72 + 0.42 * hash(r, c + 40)), PALE, hash(r + 7, c) > 0.88 ? 0.35 : 0)));
    for (let i = closed ? 0 : 1; i < N - (closed ? 0 : 1); i += 2) for (const w of [-0.62, 0.62]) s.stud(add(P[i], side[i], w * half), up[i], 0.022, 0.024, 6, tone(BRASS, 0.8));
  };
  const hoop = 0.62; strap(Array.from({ length: 40 }, (_, i) => ({ x: hoop, a: (i / 40) * TAU })), 0.1, 0.038, true);
  for (const d of [1, -1]) strap(Array.from({ length: 26 }, (_, i) => { const k = i / 25; return { x: hoop - 0.08 - k * 2.0, a: d * (Math.PI / 2 + 0.34 * Math.sin(k * Math.PI) + 0.1 * k) }; }), 0.062, 0.034, false);
  // nose: a collar, a cap, a bolt
  const turn = (rows: [number, number][], cols: number, c: (r: number, q: number) => V3) => s.sheet(rows.length - 1, cols, true, (r, q) => { const a = (q / cols) * TAU; return [rows[r][0], Math.cos(a) * rows[r][1], Math.sin(a) * rows[r][1]]; }, c);
  turn([[1.64, 0.36], [1.68, 0.385], [1.8, 0.27], [1.88, 0.14], [1.885, 0.075], [1.96, 0.07], [1.965, 0.115], [2.02, 0.11], [2.045, 0.05], [2.05, 0]], 16, (r, q) => (r < 1 ? tone(BLUE, 0.4) : r < 4 ? worn(BLUE, 900 + (q >> 2), r * 0.3, q * 0.4) : tone(STEEL, r === 6 || r === 7 ? 0.85 + 0.25 * (q % 2) : 0.7)));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2, p: V3 = [1.745, Math.cos(a) * 0.32, Math.sin(a) * 0.32]; s.stud(p, unit([0.6, Math.cos(a), Math.sin(a)]), 0.022, 0.022, 6, STEEL); }
  // tail cone
  turn([[-2.02, 0], [-2.0, 0.045], [-1.9, 0.07], [-1.82, 0.12], [-1.77, 0.15]], 14, (r) => tone(STEEL, r === 2 ? 0.5 : 0.75));
  // four fins, thick at the hull, each of three plates with a seam and a frame of rivets
  const G = [0, 0.07, 0.465, 0.5, 0.535, 0.93, 1];
  for (let f = 0; f < 4; f++) {
    const a = (f * Math.PI) / 2, up: V3 = [0, Math.cos(a), Math.sin(a)], sideV: V3 = [0, -Math.sin(a), Math.cos(a)], root = (k: number) => -1.98 + 0.9 * k; // k 0 back .. 1 front
    const edge = (k: number, h: number): V3 => { const x = root(k) + h * (0.1 - 0.52 * k), r0 = Math.max(0, girth(Math.min(1.8, Math.max(X0, x)))) - 0.05, tip = 0.98 - 0.1 * (1 - k); return add([x, 0, 0], up, r0 + (tip - r0) * h); };
    for (const d of [1, -1]) {
      const at = (r: number, c: number): V3 => { const h = G[r], k = d > 0 ? G[c] : 1 - G[c], rim = r === 6 || c === 0 || c === 6, seam = r === 3 || c === 3; return add(edge(k, h), sideV, d * (rim ? 0.012 : seam ? 0.03 : 0.045) * (1 - 0.35 * h)); };
      s.sheet(6, 6, false, at, (r, c) => (r === 3 || c === 3 ? tone(BLUE, 0.42) : r === 6 || c === 0 || c === 6 ? tone(BLUE, 0.7) : worn(tone(BLUE, 1.12), 500 + f * 8 + (r > 3 ? 4 : 0) + (c > 3 ? 2 : 0), r * 0.4, c * 0.5)));
      for (const [r, c] of [[1, 1], [1, 5], [5, 1], [5, 5], [2, 1], [4, 1], [2, 5], [4, 5]] as const) s.stud(at(r, c), [sideV[0] * d, sideV[1] * d, sideV[2] * d], 0.02, 0.022, 5, STEEL);
    }
  }
  return s;
}
