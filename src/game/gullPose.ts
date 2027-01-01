// One gull, in metres: its shape, its colours and how its wings beat. The map (render/gullArt.ts) and first person (fps/gulls3d.ts) both draw
// this one, so a gull looks the same from above and from the beach. Made in code: nothing to download.
// Axes: x = ahead, y = up, z = to its right. Wings are built lying flat and bent at the shoulder and the wrist by `bend`.

/** Shoulder (m from the middle), length of a wing, and where the wrist is along it. */
export const WING_G = { z0: 0.042, len: 0.66, wrist: 0.42 } as const;
/** How the wings are held: a1 arm, a2 hand (rad, up), fold 0..1 = the hand drawn in and swept back. */
export interface GullWings { a1: number; a2: number; fold: number }
/** `phase` counts up (rad), `amp` 0 = gliding, 1 = beating. */
export function wingsAt(phase: number, amp: number, out: GullWings): GullWings {
  const s = Math.sin(phase), up = Math.max(0, Math.cos(phase)); // (on the way up the hand trails and is half closed)
  out.a1 = 0.2 * (1 - amp) + amp * (0.12 + 0.62 * s); out.a2 = -0.1 * (1 - amp) + amp * (0.02 + 0.8 * Math.sin(phase - 0.95)); out.fold = 0.12 + amp * 0.5 * up; return out;
}

export const enum Part { Top, Under, Body, Tail, Beak }
export interface GullMesh { pos: number[]; nor: number[]; uv: number[]; part: number[]; /** -1, 0, 1: which wing */ side: number[]; idx: number[] }
const lerpAt = (k: readonly (readonly [number, number])[], s: number) => { for (let i = 1; i < k.length; i++) if (s <= k[i][0]) { const [a, p] = k[i - 1], [b, q] = k[i], t = (s - a) / (b - a); return p + (q - p) * t * t * (3 - 2 * t) * 0.5 + (q - p) * t * 0.5; } return k[k.length - 1][1]; };
const FRONT = [[0, 0.075], [0.2, 0.09], [0.42, 0.122], [0.6, 0.092], [0.8, 0.02], [1, -0.1]] as const, BACK = [[0, -0.095], [0.2, -0.078], [0.42, -0.056], [0.6, -0.07], [0.8, -0.1], [0.93, -0.128], [1, -0.118]] as const;
/** x, half width, half height, height of the middle */
const HULL = [[-0.2, 0.01, 0.008, 0.002], [-0.15, 0.03, 0.022, 0], [-0.08, 0.053, 0.046, -0.006], [0, 0.066, 0.062, -0.01], [0.07, 0.067, 0.064, -0.008], [0.125, 0.056, 0.056, 0.002], [0.165, 0.041, 0.043, 0.012], [0.2, 0.038, 0.04, 0.018], [0.232, 0.035, 0.036, 0.018], [0.258, 0.022, 0.024, 0.014], [0.268, 0.008, 0.01, 0.01]] as const;

/** `fine` = near ones; the other one is for the distance and for phones. */
export function gullMesh(fine: boolean): GullMesh {
  const m: GullMesh = { pos: [], nor: [], uv: [], part: [], side: [], idx: [] }, v = (x: number, y: number, z: number, n: [number, number, number], u: number, w: number, p: Part, sd = 0) => { const l = Math.hypot(...n) || 1; m.pos.push(x, y, z); m.nor.push(n[0] / l, n[1] / l, n[2] / l); m.uv.push(u, w); m.part.push(p); m.side.push(sd); return m.side.length - 1; };
  const S = fine ? 14 : 7, C = fine ? 4 : 2;
  for (const sd of [1, -1]) for (const under of [false, true]) { const first = m.side.length, P = under ? Part.Under : Part.Top;
    for (let i = 0; i <= S; i++) { const s = i / S, f = lerpAt(FRONT, s), b = lerpAt(BACK, s), ch = f - b, thick = 0.03 * (1 - s) ** 0.7 + 0.002;
      for (let j = 0; j <= C; j++) { const c = j / C, arch = Math.sin(Math.min(1, c * 1.15 + 0.06) * Math.PI) * thick, slope = (Math.cos(Math.min(1, c * 1.15 + 0.06) * Math.PI) * thick * 3.6) / ch;
        v(f - ch * c, under ? arch * 0.35 - 0.004 : arch, sd * (WING_G.z0 + s * WING_G.len), under ? [0, -1, 0] : [slope, 1, sd * 0.05], s, c, P, sd); } }
    for (let i = 0; i < S; i++) for (let j = 0; j < C; j++) { const a = first + i * (C + 1) + j, b = a + 1, c = a + C + 1, d = c + 1; if ((sd > 0) !== under) m.idx.push(a, b, c, b, d, c); else m.idx.push(a, c, b, b, c, d); } }
  { const K = fine ? 10 : 6, first = m.side.length; for (let i = 0; i < HULL.length; i++) { const [x, rz, ry, cy] = HULL[i], p = HULL[Math.max(0, i - 1)], q = HULL[Math.min(HULL.length - 1, i + 1)], sl = -(q[1] - p[1]) / (q[0] - p[0]);
      for (let j = 0; j <= K; j++) { const a = (j / K) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); v(x, cy + ry * ca, rz * sa, [sl, ca, sa], i / (HULL.length - 1), j / K, Part.Body); } } // (round from the back: 0 and 1 = top, 0.5 = belly)
    for (let i = 0; i < HULL.length - 1; i++) for (let j = 0; j < K; j++) { const a = first + i * (K + 1) + j, b = a + 1, c = a + K + 1, d = c + 1; m.idx.push(a, b, c, b, d, c); } }
  for (const y of [0.004, -0.002]) { const t = [v(-0.12, y, -0.03, [0, y, 0], 0, 0, Part.Tail), v(-0.12, y, 0.03, [0, y, 0], 0, 1, Part.Tail), v(-0.295, y, -0.072, [0, y, 0], 1, 0, Part.Tail), v(-0.31, y, 0, [0, y, 0], 1, 0.5, Part.Tail), v(-0.295, y, 0.072, [0, y, 0], 1, 1, Part.Tail)];
    for (const [a, b, c] of [[0, 1, 3], [0, 3, 2], [1, 4, 3]]) if (y > 0) m.idx.push(t[a], t[c], t[b]); else m.idx.push(t[a], t[b], t[c]); }
  { const r = 0.011, k = [0, 1, 2, 3].map((j) => { const a = (j / 4) * Math.PI * 2; return v(0.25, 0.012 + Math.cos(a) * r, Math.sin(a) * r, [0, Math.cos(a), Math.sin(a)], 0, j / 4, Part.Beak); }), tip = v(0.318, 0.002, 0, [1, 0, 0], 1, 0.5, Part.Beak); for (let j = 0; j < 4; j++) m.idx.push(k[j], k[(j + 1) % 4], tip); }
  return m;
}
/** Bend the wings: `p` and `n` are changed in place. fps/gulls3d.ts does the same on the graphics card. */
export function bend(p: [number, number, number], n: [number, number, number], side: number, w: GullWings) {
  if (!side) return; const d = p[2] * side - WING_G.z0, e = WING_G.len * WING_G.wrist, arm = Math.min(d, e), hand = Math.max(d - e, 0), h = hand * (1 - 0.3 * w.fold), q = Math.max(0, Math.min(1, (d - e + 0.06) / 0.12)), a = w.a1 + (w.a2 - w.a1) * q * q * (3 - 2 * q), c = Math.cos(a), s = Math.sin(a), ny = n[1], nz = n[2];
  p[0] -= hand * w.fold * 0.75; p[1] += arm * Math.sin(w.a1) + h * Math.sin(w.a2); p[2] = side * (WING_G.z0 + arm * Math.cos(w.a1) + h * Math.cos(w.a2)); n[1] = ny * c + side * nz * s; n[2] = nz * c - side * ny * s;
}

const mixC = (a: readonly number[], b: readonly number[], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], st = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const WHITE = [0.97, 0.96, 0.93], GREY = [0.69, 0.71, 0.74], BLACK = [0.07, 0.07, 0.08], BILL = [0.93, 0.7, 0.2], RED = [0.78, 0.2, 0.1], SHADE = [0.78, 0.8, 0.83];
/** Its colour (sRGB 0..1) at u, v of a part: a grey back and wings with white edges, black wing tips with white spots, white all else. */
export function plume(part: Part, u: number, v: number): [number, number, number] {
  if (part === Part.Top || part === Part.Under) { const top = part === Part.Top, quill = u > 0.44 ? 0.5 + 0.5 * Math.cos((u * 1.02 + v * 0.05) * 118) : 0.5 + 0.5 * Math.cos(u * 150), rows = v > 0.42 ? quill : 0.5 + 0.5 * Math.cos(v * 46);
    let c = top ? mixC(GREY, WHITE, 0.1 * rows) : mixC(SHADE, WHITE, 0.35 + 0.5 * rows); if (top) c = mixC(c, [0.56, 0.59, 0.62], st(0.36, 0.44, v) * (1 - st(0.44, 0.52, v)) * 0.5); // the line where the long feathers begin
    c = mixC(c, WHITE, st(0.86, 0.93, v) * (1 - st(0.62, 0.72, u))); c = mixC(c, WHITE, (1 - st(0.02, 0.09, v)) * (1 - st(0.6, 0.75, u)) * 0.85);
    const edge = 0.74 + 0.1 * (1 - v) + (top ? 0 : 0.05); c = mixC(c, BLACK, st(edge, edge + 0.06, u + 0.02 * quill)); if (Math.hypot((u - 0.93) * 9, (v - 0.5) * 1.3) < 0.3 || (u > 0.985 && v > 0.3)) c = mixC(c, WHITE, 0.9); return c; }
  if (part === Part.Body) { const back = Math.min(v, 1 - v), x = u * (HULL.length - 1); let c = mixC(WHITE, GREY, st(0.9, 1.6, x) * (1 - st(4.6, 5.4, x)) * (1 - st(0.15, 0.21, back))); c = mixC(c, SHADE, st(0.34, 0.5, back) * 0.35); if (Math.hypot((x - 7.9) * 0.36, (back - 0.2) * 3.4) < 0.17) c = [0.05, 0.05, 0.05]; return c; }
  if (part === Part.Beak) return u > 0.55 && u < 0.78 ? mixC(BILL, RED, 0.65) : [BILL[0], BILL[1], BILL[2]]; return mixC(WHITE, SHADE, 0.35 * (0.5 + 0.5 * Math.cos(v * 50)));
}
