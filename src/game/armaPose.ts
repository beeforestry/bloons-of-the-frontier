// t269: how the Boulder Armadillo holds himself, for both views and for his pictures: the map's sheet is rendered from these poses (art_src/topdown/arma_dump.ts
// writes them out for Blender), first person bends his model with them (fps/arma3d.ts). Pure drawing: nothing here touches a rule.
// He is built like the real animal: a shoulder shell, four belts and a hip shell, each a slice of one ball. Standing, the slices are pushed together along his
// back; curling up they slide apart round a single centre until the ball is closed, head and paws in the gap. x = ahead, y = up, z = to his right, in units of
// the ball's radius (UNIT metres each).
export const ARMA_UNIT = 0.6;
export const ARMA_BONES = ['chest', 'belt1', 'belt2', 'belt3', 'belt4', 'hips', 'head', 'earL', 'earR', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5'] as const;
export const NBONE = ARMA_BONES.length;
/** Height of the ball's middle, lengths of the limbs: upper arm, forearm, thigh, shin. */
const BALL = 1.05, ARM = [0.6, 0.6], LEG = [0.74, 0.7], ANKLE = 0.26, TAU = Math.PI * 2, D = Math.PI / 180;
type P3 = [number, number, number];
/** One way of standing: shoulder and hip slices (middle, and which way their back looks), the head's joint and where the nose points, ears laid back 0..1, wrists and which way the claws point,
 *  ankles and toes (all world, left then right), and the tail's joints. */
interface Stance { c: P3; p: P3; h: P3; ear: number; w: [P3, P3]; cl: [P3, P3]; e: [P3, P3]; f: [P3, P3]; toe: [number, number]; k: [P3, P3]; t: P3[] }
export interface ArmaIn {
  /** the stride, radians; how much of a stride (0 = standing still) */ walk: number; go: number;
  /** 0..1 ducked behind his shell */ brace: number; /** 0..1 a closed ball; how far it has turned, radians */ curl: number; spin: number;
  /** 0..1 sitting there dazed, belly out */ daze: number; /** 0..1 through a swipe of the claws, < 0 = none */ swipe: number; /** 0..1 over on his back */ dead: number; t: number;
}
export const armaRest = (): ArmaIn => ({ walk: 0, go: 0, brace: 0, curl: 0, spin: 0, daze: 0, swipe: -1, dead: 0, t: 0 });

const mix = (a: number, b: number, k: number) => a + (b - a) * k, mix3 = (a: P3, b: P3, k: number): P3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const ss = (x: number, a = 0, b = 1) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A spot on a slice: `a` degrees from where its back looks, towards the head; r out; z aside. */
const on = (s: P3, a: number, r: number, z = 0): P3 => { const q = s[2] - a * D; return [s[0] + Math.cos(q) * r, s[1] + Math.sin(q) * r, z]; };
function blend(a: Stance, b: Stance, k: number): Stance {
  if (k <= 0) return a; if (k >= 1) return b; const two = (x: [P3, P3], y: [P3, P3]): [P3, P3] => [mix3(x[0], y[0], k), mix3(x[1], y[1], k)];
  return { c: mix3(a.c, b.c, k), p: mix3(a.p, b.p, k), h: mix3(a.h, b.h, k), ear: mix(a.ear, b.ear, k), w: two(a.w, b.w), cl: two(a.cl, b.cl), e: two(a.e, b.e), f: two(a.f, b.f), toe: [mix(a.toe[0], b.toe[0], k), mix(a.toe[1], b.toe[1], k)], k: two(a.k, b.k), t: a.t.map((q, i) => mix3(q, b.t[i], k)) };
}
function stand(q: ArmaIn): Stance {
  const g = q.go, w = q.walk, bob = Math.abs(Math.sin(w)) * 0.07 * g + 0.02 * Math.sin(q.t * 2.1) * (1 - g), sway = Math.sin(w) * 0.05 * g;
  const c: P3 = [0.30, 2.20 + bob, 70 * D], p: P3 = [-0.42, 1.56 + bob * 0.8, 166 * D];
  const foot = (s: number): [P3, number] => { const ph = w + (s > 0 ? Math.PI : 0), x = -0.22 + Math.cos(ph) * 0.5 * g + (1 - g) * s * 0.18, up = Math.max(0, Math.sin(ph)) * 0.3 * g; return [[x, ANKLE + up, s * 0.62], -Math.max(0, Math.sin(ph)) * 0.5 * g]; };
  const hand = (s: number): P3 => { const ph = w + (s > 0 ? 0 : Math.PI); return [c[0] + 1.02 + Math.cos(ph) * 0.17 * g, c[1] - 0.72 + 0.05 * Math.sin(ph) * g + 0.03 * Math.sin(q.t * 2.6 + s), s * 0.52 + sway]; };
  const L = foot(-1), R = foot(1), w2: [P3, P3] = [hand(-1), hand(1)], b = on(p, -62, 0.86);
  const sw = Math.sin(w) * 0.16 * g + 0.05 * Math.sin(q.t * 1.3);
  return { c, p, h: [on(c, 58, 1.02)[0], on(c, 58, 1.02)[1] + 0.02 * Math.sin(q.t * 2.1), -30 * D + 0.04 * Math.sin(w * 2) * g], ear: 0, w: w2, cl: [[0.72, -0.62, 0.12], [0.72, -0.62, -0.12]], e: [[-0.8, -0.35, -0.75], [-0.8, -0.35, 0.75]], f: [L[0], R[0]], toe: [L[1], R[1]], k: [[1, 0.2, -0.5], [1, 0.2, 0.5]],
    t: [b, [b[0] - 0.42, b[1] - 0.36, sw * 0.4], [b[0] - 0.86, Math.max(0.24, b[1] - 0.66), sw], [b[0] - 1.32, Math.max(0.16, b[1] - 0.8), sw * 1.5], [b[0] - 1.76, 0.14, sw * 1.6], [b[0] - 2.18, 0.16, sw * 1.2]] };
}
/** Down behind the shoulder shell: from the front there is nothing but armour. */
function braced(q: ArmaIn): Stance {
  const br = 0.015 * Math.sin(q.t * 5), c: P3 = [0.34, 1.36 + br, 34 * D], p: P3 = [-0.36, 1.14 + br, 128 * D], b = on(p, -58, 0.88);
  return { c, p, h: [on(c, 74, 0.62)[0], on(c, 74, 0.62)[1], -104 * D], ear: 1, w: [[0.62, 0.5, -0.36], [0.62, 0.5, 0.36]], cl: [[0.5, -0.8, 0.3], [0.5, -0.8, -0.3]], e: [[-0.5, 0.1, -0.9], [-0.5, 0.1, 0.9]], f: [[-0.12, ANKLE, -0.66], [-0.5, ANKLE, 0.66]], toe: [0, 0], k: [[1, 0.4, -0.7], [1, 0.4, 0.7]],
    t: [b, [b[0] - 0.42, Math.max(0.3, b[1] - 0.3), 0], [b[0] - 0.86, 0.22, 0.06], [b[0] - 1.32, 0.16, 0.12], [b[0] - 1.76, 0.14, 0.06], [b[0] - 2.18, 0.14, -0.06]] };
}
/** Back on his tail, dizzy, the soft belly in plain view. */
function dazed(q: ArmaIn): Stance {
  const a = Math.sin(q.t * 3.4), o = Math.cos(q.t * 3.4), c: P3 = [-0.10 + a * 0.08, 1.92, (112 + 5 * a) * D], p: P3 = [-0.34, 1.02, 196 * D], b: P3 = [-1.12, 0.52, 0];
  return { c, p, h: [on(c, 60, 1.0)[0], on(c, 60, 1.0)[1], (-6 + 16 * o) * D], ear: 0.45 + 0.2 * a, w: [[c[0] + 0.72, 1.22 + 0.06 * a, -0.98], [c[0] + 0.72, 1.18 - 0.06 * a, 0.98]], cl: [[0.6, -0.7, -0.35], [0.6, -0.7, 0.35]], e: [[-0.7, -0.4, -0.8], [-0.7, -0.4, 0.8]], f: [[0.62, ANKLE + 0.02, -0.72], [0.66, ANKLE + 0.02, 0.72]], toe: [0.75, 0.75], k: [[0.5, 1, -0.6], [0.5, 1, 0.6]],
    t: [b, [-1.5, 0.3, 0.1], [-1.92, 0.18, 0.22], [-2.3, 0.15, 0.42], [-2.6, 0.14, 0.72], [-2.78, 0.14, 1.08]] };
}
/** The closed ball, before it is turned. What is loose flies out where the ball is on its way over the top. */
function ball(q: ArmaIn): Stance {
  const o: P3 = [0, BALL, 0], at = (deg: number, r: number, z = 0): P3 => [Math.cos(deg * D) * r, BALL + Math.sin(deg * D) * r, z], loose = (deg: number) => Math.max(0, Math.sin(deg * D - q.spin)) ** 2 * ss(q.curl, 0.9, 1);
  const c: P3 = [o[0], o[1], 52 * D], p: P3 = [o[0], o[1], 228 * D], tl = [272, 292, 314, 337, 361, 384], lt = loose(330) * 0.4;
  return { c, p, h: [...at(4, 0.58).slice(0, 2), -98 * D] as unknown as P3, ear: 1, w: [at(-36, 0.72, -0.50), at(-36, 0.72, 0.50)], cl: [[-0.75, -0.55, 0.35], [-0.75, -0.55, -0.35]], e: [[-0.3, 0.5, -0.3], [-0.3, 0.5, 0.3]], f: [at(-62, 0.80 + 0.06 * loose(298), -0.44), at(-62, 0.80 + 0.06 * loose(298), 0.44)], toe: [0.9, 0.9], k: [[1, -0.4, -0.12], [1, -0.4, 0.12]],
    t: tl.map((d, i) => at(d - lt * i * 7, [0.84, 0.98, 1.03, 1.04, 1.04, 1.05][i] + lt * [0, 0.03, 0.13, 0.32, 0.56, 0.84][i], 0.05 * i * (i % 2 ? 1 : -1) * lt)) };
}
function swiped(s: Stance, u: number): Stance {
  // both claws up over his head, then down and through
  const up = ss(u, 0, 0.32) * (1 - ss(u, 0.36, 0.52)), hit = ss(u, 0.36, 0.52) * (1 - ss(u, 0.62, 1)), c: P3 = [s.c[0] - 0.12 * up + 0.34 * hit, s.c[1] + 0.12 * up - 0.24 * hit, s.c[2] + (14 * up - 30 * hit) * D];
  const w = s.w.map((q, i) => mix3(mix3(q, [c[0] + 0.62, c[1] + 0.98 - i * 0.12, (i ? 1 : -1) * 0.72], up), [c[0] + 1.12, c[1] - 0.92 + i * 0.2, (i ? 1 : -1) * 0.12], hit)) as [P3, P3], cl = s.cl.map((q) => mix3(mix3(q, [0.6, 0.8, 0], up), [0.2, -0.95, 0], hit)) as [P3, P3];
  const h = on(c, 58, 1.02); return { ...s, c, w, cl, h: [h[0], h[1], s.h[2] + (16 * up - 10 * hit) * D] };
}

export class ArmaPose {
  /** A 4 x 4 matrix per bone, column by column. */
  readonly m = new Float32Array(NBONE * 16);
  private put(b: number, o: P3, x: P3, y: P3, sx = 1) { // y is only a wish: it is squared up against x
    let L = Math.hypot(x[0], x[1], x[2]) || 1; const X0 = x[0] / L, X1 = x[1] / L, X2 = x[2] / L, d = y[0] * X0 + y[1] * X1 + y[2] * X2; let a = y[0] - X0 * d, c = y[1] - X1 * d, e = y[2] - X2 * d; L = Math.hypot(a, c, e); if (L < 1e-5) { a = -X1; c = X0; e = 0; L = Math.hypot(a, c) || 1; } a /= L; c /= L; e /= L;
    const m = this.m, i = b * 16; m[i] = X0 * sx; m[i + 1] = X1 * sx; m[i + 2] = X2 * sx; m[i + 3] = 0; m[i + 4] = a; m[i + 5] = c; m[i + 6] = e; m[i + 7] = 0; m[i + 8] = X1 * e - X2 * c; m[i + 9] = X2 * a - X0 * e; m[i + 10] = X0 * c - X1 * a; m[i + 11] = 0; m[i + 12] = o[0]; m[i + 13] = o[1]; m[i + 14] = o[2]; m[i + 15] = 1;
  }
  /** Upper and lower part of a limb from s to e, the joint between them leaning towards `pole`. */
  private limb(b: number, s: P3, e: P3, len: readonly number[], pole: P3): P3 {
    const [A, B] = len; let dx = e[0] - s[0], dy = e[1] - s[1], dz = e[2] - s[2], L = Math.hypot(dx, dy, dz) || 1e-4; const far = Math.min(L, (A + B) * 0.995), near = Math.max(far, Math.abs(A - B) + 0.05); dx /= L; dy /= L; dz /= L; L = near;
    const ca = Math.max(-1, Math.min(1, (A * A + L * L - B * B) / (2 * A * L))), sa = Math.sqrt(1 - ca * ca), d = pole[0] * dx + pole[1] * dy + pole[2] * dz; let px = pole[0] - dx * d, py = pole[1] - dy * d, pz = pole[2] - dz * d; const q = Math.hypot(px, py, pz) || 1; px /= q; py /= q; pz /= q;
    const k: P3 = [s[0] + (dx * ca + px * sa) * A, s[1] + (dy * ca + py * sa) * A, s[2] + (dz * ca + pz * sa) * A], end: P3 = [s[0] + dx * L, s[1] + dy * L, s[2] + dz * L];
    this.put(b, s, [k[0] - s[0], k[1] - s[1], k[2] - s[2]], [px, py, pz]); this.put(b + 1, k, [end[0] - k[0], end[1] - k[1], end[2] - k[2]], [px, py, pz]); return end;
  }
  set(q: ArmaIn): this {
    let s = stand(q); if (q.swipe >= 0 && q.swipe < 1) s = swiped(s, q.swipe); if (q.daze > 0) s = blend(s, dazed(q), ss(q.daze)); if (q.brace > 0) s = blend(s, braced(q), ss(q.brace));
    const k = ss(q.curl); if (k > 0) s = blend(s, ball(q), k); const hop = 4 * k * (1 - k) * 0.34;
    const slice = (b: number, u: number) => { const a = mix(s.c[2], s.p[2], u); this.put(b, [mix(s.c[0], s.p[0], u), mix(s.c[1], s.p[1], u), 0], [Math.sin(a), -Math.cos(a), 0], [Math.cos(a), Math.sin(a), 0]); };
    slice(0, 0); for (let i = 1; i < 5; i++) slice(i, i / 5); slice(5, 1);
    const ha = s.h[2]; this.put(6, [s.h[0], s.h[1], 0], [Math.cos(ha), Math.sin(ha), 0], [-Math.sin(ha), Math.cos(ha), 0]);
    const H = this.m.subarray(96, 112), out = (l: P3): P3 => [H[0] * l[0] + H[4] * l[1] + H[12], H[1] * l[0] + H[5] * l[1] + H[13], l[2]], dir = (l: P3): P3 => [H[0] * l[0] + H[4] * l[1], H[1] * l[0] + H[5] * l[1], l[2]];
    for (const [b, z] of [[7, -1], [8, 1]]) { const r = s.ear * 1.25 + 0.05 * Math.sin(q.t * 7 + z) * (1 - s.ear); this.put(b, out([0.12, 0.34, z * 0.25]), dir([-Math.sin(0.25 + r), Math.cos(0.25 + r), z * (0.42 - 0.2 * s.ear)]), dir([-1, 0, z * 0.5])); }
    const C = this.m.subarray(0, 16), P = this.m.subarray(80, 96), loc = (M: Float32Array, x: number, y: number, z: number): P3 => [M[0] * x + M[4] * y + M[12], M[1] * x + M[5] * y + M[13], z];
    const tuck = 1 - 0.3 * k; // (folded up tight: knees and elbows go in under the shell)
    for (let i = 0; i < 2; i++) {
      const z = i ? 1 : -1, w = this.limb(9 + i * 3, loc(C, 0.34, -0.10, z * 0.62), s.w[i], [ARM[0] * tuck, ARM[1] * tuck], s.e[i]); this.put(11 + i * 3, w, s.cl[i], [0.4, 0.8, z * 0.2]);
      const a = this.limb(15 + i * 3, loc(P, 0.02, -0.30, z * 0.50), s.f[i], [LEG[0] * tuck, LEG[1] * tuck], s.k[i]), t = s.toe[i]; this.put(17 + i * 3, a, [Math.cos(t), Math.sin(t), z * 0.16], [-Math.sin(t), Math.cos(t), 0]);
    }
    for (let i = 0; i < 5; i++) { const a = s.t[i], b = s.t[i + 1], x: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; this.put(21 + i, a, x, [-x[1], x[0], 0], Math.hypot(...x) / 0.46); }
    // the whole of him: turning as a ball, the hop into it, or over on his back
    const turn = -q.spin * ss(q.curl, 0.55, 1) + ss(q.dead) * 2.55, my = mix(mix(1.5, BALL, k), 1.05, ss(q.dead)), lift = hop + ss(q.dead) * 0.55 * (1 - k) + 4 * ss(q.dead) * (1 - ss(q.dead)) * 0.5;
    if (turn || lift) { const cs = Math.cos(turn), sn = Math.sin(turn), m = this.m; for (let i = 0; i < m.length; i += 4) { const t = m[i + 3], x = m[i], y = m[i + 1] - t * my; m[i] = x * cs - y * sn; m[i + 1] = x * sn + y * cs + t * (my + lift); } }
    return this;
  }
}

/** The poses of the map's sheet, in its order: a stride, ducked, on the way into the ball, a turn of the ball, dazed, dead. */
export const SHEET = { walk: 6, brace: 6, curl: 7, roll: 8, rolls: 6, daze: 14, dead: 15, count: 16 } as const;
export function sheetPose(i: number): ArmaIn {
  const q = armaRest(); if (i < SHEET.walk) { q.walk = (i / SHEET.walk) * TAU; q.go = 1; } else if (i === SHEET.brace) q.brace = 1; else if (i === SHEET.curl) { q.curl = 0.62; q.spin = 0.7; } else if (i < SHEET.roll + SHEET.rolls) { q.curl = 1; q.spin = ((i - SHEET.roll) / SHEET.rolls) * TAU; } else if (i === SHEET.daze) q.daze = 1; else q.dead = 1; return q;
}
