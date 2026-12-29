// t251: a hive nest, in metres: a mound of torn-up soil and gristle over a glowing throat, horns closing round the mouth, amber egg sacs on
// its flanks and roots crawling out over the ground. Two sets of plain triangles: the body, and what shines by itself.
import { Shape, add, bump, hash, mix, smooth, tone, unit, type BloonMesh, type V3 } from './bloonMesh';

export const NEST_BODY = { height: 2.1, mound: 1.32, radius: 2.05, mouth: 0.74 } as const;
const SOIL: V3 = [0.25, 0.17, 0.1], FLESH: V3 = [0.46, 0.13, 0.09], DARK: V3 = [0.09, 0.03, 0.035], BONE: V3 = [0.83, 0.73, 0.55], AMBER: V3 = [1, 0.6, 0.14], HOT: V3 = [1, 0.86, 0.42];
const TAU = Math.PI * 2, RIBS = 9;

export function nestMesh(): { body: BloonMesh; glow: BloonMesh } {
  const s = new Shape(), g = new Shape();
  // the mound: ribs of gristle from the ground to the rim, soil between them
  const prof: [number, number][] = [[2.3, -0.3], [2.05, 0.04], [1.78, 0.2], [1.52, 0.46], [1.32, 0.74], [1.16, 1.0], [1.0, 1.2], [0.86, 1.31], [0.74, 1.3], [0.64, 1.16], [0.56, 0.9], [0.5, 0.62]], N = prof.length - 1, COLS = 54;
  const rib = (a: number) => Math.pow(0.5 + 0.5 * Math.cos(a * RIBS + 0.5 * Math.sin(a * 2)), 2.2), lump = (a: number, k: number) => 0.09 * Math.sin(a * 3 + k * 5) + 0.06 * Math.sin(a * 5 - k * 9) + 0.05 * (hash(Math.round((a / TAU) * COLS) % COLS, Math.round(k * N)) - 0.5);
  s.lathe(N, COLS, (k, a) => { const [r, y] = prof[Math.round(k * N)], side = bump(k, 0.36, 0.3), q = rib(a); return [r * (1 + side * lump(a, k)) + side * 0.17 * q, y + 0.06 * Math.sin(a * 4 + 1) * smooth(0.2, 0.6, k) + 0.07 * q * bump(k, 0.64, 0.16)]; }, (k, a, p) => {
    const q = rib(a), n = hash(Math.round((a / TAU) * COLS) % COLS, 60 + Math.round(k * N)), inn = smooth(0.68, 0.95, k); let c = mix(tone(SOIL, 0.6 + 0.9 * n), tone(FLESH, 0.8 + 0.4 * n), Math.min(1, smooth(0.12, 0.5, k) * 0.5 + q * 0.7 * smooth(0.02, 0.25, k)));
    c = mix(c, DARK, 0.8 * (1 - q) * bump(k, 0.42, 0.24)); c = mix(c, tone(BONE, 0.75), 0.4 * bump(k, 0.64, 0.06) * q); return mix(c, mix(tone(FLESH, 0.9), AMBER, inn), smooth(0.68, 0.82, k) * (p[1] > 0 ? 1 : 0));
  });
  // the throat, glowing
  g.lathe(5, 26, (k, a) => ([[0.545, 0.86], [0.5, 0.64], [0.42, 0.5], [0.3, 0.42], [0.15, 0.38], [0, 0.37]] as [number, number][])[Math.round(k * 5)].map((v, i) => (i ? v : v * (1 + 0.05 * Math.sin(a * 5)))) as [number, number], (k, a) => mix(tone(AMBER, 0.62 + 0.2 * Math.sin(a * 5)), HOT, k));
  // horns: every rib ends in one, bent in over the mouth, tall and short by turns
  for (let i = 0; i < RIBS; i++) {
    const a = (i / RIBS) * TAU - 0.03, len = i % 2 ? 0.62 : 0.95 + 0.15 * hash(i, 3), n = 8, d: V3 = [Math.sin(a), 0, Math.cos(a)], sway = (hash(i, 8) - 0.5) * 0.5, side: V3 = [d[2], 0, -d[0]];
    const path = Array.from({ length: n }, (_, k) => { const t = k / (n - 1); return add([d[0] * (1.02 + 0.2 * Math.sin(t * 2.2) - 0.42 * t * t), 1.08 + len * t, d[2] * (1.02 + 0.2 * Math.sin(t * 2.2) - 0.42 * t * t)], side, sway * t * t); });
    s.tube(path, (k) => 0.125 * (1 - (k / (n - 1)) * 0.96) * (1 + 0.1 * (k % 2)), 7, (k, q) => mix(mix(FLESH, BONE, smooth(0, 0.35, k / (n - 1))), DARK, (q % 7 < 2 ? 0.25 : 0) + 0.3 * smooth(0.8, 1, k / (n - 1))));
  }
  // egg sacs between the ribs: a glowing heart in a net of veins
  for (let i = 0; i < 7; i++) {
    const a = ((i + 0.5 + 0.2 * (hash(i, 4) - 0.5)) / RIBS) * TAU * (RIBS / 7), y = 0.4 + 0.42 * hash(i, 5), r = 0.2 + 0.1 * hash(i, 6), R0 = 1.72 - y * 0.72, at: V3 = [Math.sin(a) * R0, y, Math.cos(a) * R0];
    const ball = (S: Shape, q: number, rows: number, cols: number, paint: (k: number, c: number, n: V3) => V3) => S.sheet(rows, cols, true, (rr, c) => { const f = Math.PI * (1 - rr / rows), b = (c / cols) * TAU; return add(at, [Math.sin(f) * Math.sin(b) * q, Math.cos(f) * q * 1.18, Math.sin(f) * Math.cos(b) * q]); }, (rr, c, p) => paint(rr / rows, c, unit([p[0] - at[0], p[1] - at[1], p[2] - at[2]])));
    ball(g, r, 7, 12, (k, c, n) => mix(tone(AMBER, 0.55 + 0.25 * n[1]), HOT, bump(k, 0.62, 0.2) * (0.5 + 0.5 * hash(c, i)) * 0.8));
    for (let v = 0; v < 4; v++) { const b = (v / 4) * TAU + i; s.tube(Array.from({ length: 7 }, (_, k) => { const f = 0.25 + (k / 6) * 2.5, w = b + 0.35 * Math.sin(k * 1.4 + v); return add(at, [Math.sin(f) * Math.sin(w) * r * 1.02, Math.cos(f) * r * 1.2, Math.sin(f) * Math.cos(w) * r * 1.02]); }), 0.022, 4, () => tone(FLESH, 0.55)); }
  }
  // roots
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + 0.3 * hash(i, 11), L = 0.9 + 0.7 * hash(i, 12), n = 13; const path = Array.from({ length: n }, (_, k) => { const t = k / (n - 1), w = a + 0.2 * Math.sin(t * 3.4 + i * 2) - 0.2 * Math.sin(i * 2), r = 1.25 + (L + 0.35) * t; return [Math.sin(w) * r, 0.62 * Math.pow(1 - t, 2.4) + 0.05 + 0.035 * Math.sin(t * 9 + i) - 0.04 * t, Math.cos(w) * r] as V3; });
    s.tube(path, (k) => 0.14 * (1 - (k / (n - 1)) * 0.88), 6, (k, q) => tone(mix(FLESH, SOIL, 0.3 + 0.6 * (k / (n - 1))), q === 0 ? 1.25 : 0.8));
  }
  return { body: s, glow: g };
}
