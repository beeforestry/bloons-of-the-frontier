// t213: Isla de Cabras' park pavilions built the way they stand there: concrete posts on plinths, a concrete ring beam, timber (the big
// hall: steel) rafters and purlins, screwed-on green sheets with ridge caps and fascia boards, a cracked floor slab with sand blown
// in, and what the 2017 hurricane left of all that (sheets gone or peeled up, a hanging fascia, the hall's open lantern — the NOAA
// aerial shows them). Footprint, posts and heights are the ones in src/data/osmBlocks.ts: nothing here can be bumped into that wasn't
// solid before, so there is no furniture on the floor; fittings hang from the beams or sit on the posts.
import type { OsmBlock } from '../data/maps';
import { pavilionPosts } from '../data/osmBlocks';
import { Kit, L, add, cross, lin, norm, noise2, rng, type Skin, type V3 } from './parkKit';

const CREAM = lin(0xe9dfc6), JADE = lin(0x3f9a78), DEEP = lin(0x23614f), OAK = lin(0xb9aa96), PRIMER = lin(0x8f9a93), WHITE = lin(0xf2eee4);
/** A roof plane: outward direction (nx, nz), eave length, distance of the eave from the centre. */
interface Face { nx: number; nz: number; le: number; off: number }
interface Hole { f: number; sheet: number; d0: number; d1: number }
interface Roof { hx: number; hz: number; y: number; slope: number; top: number }

const faces = (r: Roof): Face[] => [{ nx: 0, nz: 1, le: 2 * r.hx, off: r.hz }, { nx: 1, nz: 0, le: 2 * r.hz, off: r.hx }, { nx: 0, nz: -1, le: 2 * r.hx, off: r.hz }, { nx: -1, nz: 0, le: 2 * r.hz, off: r.hx }];
/** Point on a roof plane: s along the eave, d metres in from it (plan), `lift` m off the plane. */
function at(r: Roof, f: Face, s: number, d: number, lift = 0): V3 {
  const k = 1 / Math.hypot(1, r.slope), sn = r.slope * k, o = f.off - d + lift * sn; return [f.nx * o + f.nz * s, r.y + d * r.slope + lift * k, f.nz * o - f.nx * s];
}
const nrmOf = (r: Roof, f: Face): V3 => { const k = 1 / Math.hypot(1, r.slope); return [f.nx * r.slope * k, k, f.nz * r.slope * k]; };
const dMax = (r: Roof, f: Face, s: number) => Math.max(0, Math.min(r.top, f.le / 2 - Math.abs(s)));

/** Profiled sheets on all four planes: painted above, bare zinc below; `lod` 1 = flat planes with painted ribs. */
function sheeting(k: Kit, r: Roof, lod: number, pitch: number, R: () => number, holes: Hole[], bent: Hole[], paint: V3, wear: number) {
  const sec = Math.hypot(1, r.slope), A = 0.014, sw = 0.9, over = 0.07;
  faces(r).forEach((f, fi) => {
    const N = nrmOf(r, f), T: V3 = [f.nz, 0, -f.nx];
    if (lod) {
      const ss = [-f.le / 2, -(f.le / 2 - r.top), f.le / 2 - r.top, f.le / 2];
      for (let i = 0; i < 3; i++) { const a = ss[i], b = ss[i + 1]; if (b - a < 0.01) continue; const da = dMax(r, f, a), db = dMax(r, f, b);
        for (const up of [1, 0]) { k.skin = up ? { a: L.rust, b: L.sheet, w: wear, c: paint, rib: pitch } : { a: L.rust, b: L.zinc, w: 0.3, c: [0.9, 0.9, 0.9], ao: 0.42, rib: pitch }; const l = up ? A : -A, p: [V3, V3, V3, V3] = [at(r, f, a, -over, l), at(r, f, b, -over, l), at(r, f, b, db, l), at(r, f, a, da, l)], uv = [a, 0, b, 0, b, db * sec, a, da * sec];
          if (up) k.quad(p, uv); else k.quad([p[1], p[0], p[3], p[2]], [b, 0, a, 0, a, da * sec, b, db * sec]); } }
      return;
    }
    const seg = 4, cnt = Math.max(4, Math.round((f.le / pitch) * seg)), ds = f.le / cnt, wv = (s: number) => A * Math.cos((s / pitch) * Math.PI * 2), dw = (s: number) => -A * ((Math.PI * 2) / pitch) * Math.sin((s / pitch) * Math.PI * 2);
    const nAt = (s: number, sg: number): V3 => { const g = dw(s); return norm([(N[0] - T[0] * g) * sg, (N[1] - T[1] * g) * sg, (N[2] - T[2] * g) * sg]); };
    const laps: number[] = [-over]; { const run = 2.7 / sec; let d = run; while (d < r.top - 0.6) { laps.push(d); d += run; } } laps.push(99);
    const sheets = Math.ceil(f.le / sw), jit = Array.from({ length: sheets * laps.length }, () => [0.86 + 0.22 * R(), (R() - 0.5) * 0.006, R()]);
    for (let i = 0; i < cnt; i++) {
      const s0 = -f.le / 2 + i * ds, s1 = s0 + ds * (Math.floor((s0 + ds * 1.5 + f.le / 2) / sw) !== Math.floor((s0 + ds * 0.5 + f.le / 2) / sw) ? 1.6 : 1), m0 = dMax(r, f, s0), m1 = dMax(r, f, s1), sh = Math.min(sheets - 1, Math.floor((s0 + ds * 0.5 + f.le / 2) / sw)), cut = holes.filter((h) => h.f === fi && h.sheet === sh), bn = bent.find((h) => h.f === fi && h.sheet === sh);
      for (let c = 0; c < laps.length - 1; c++) {
        const lo = laps[c], hi = laps[c + 1] === 99 ? 99 : laps[c + 1] + 0.14; if (Math.max(m0, m1) <= lo + 0.01) continue;
        const [br, dl, wj] = jit[sh * laps.length + c]; let spans: [number, number][] = [[lo, hi]];
        for (const h of cut) spans = spans.flatMap(([a, b]): [number, number][] => (h.d1 <= a || h.d0 >= b ? [[a, b]] : [[a, h.d0], [h.d1, b]].filter(([x, y]) => y - x > 0.02) as [number, number][]));
        for (const [a, b] of spans) {
          const parts = bn && a < 1.2 ? [a, a + 0.25, a + 0.55, a + 0.9, a + 1.3, b] : [a, b];
          for (let q = 0; q < parts.length - 1; q++) {
            const d0 = parts[q], d1 = parts[q + 1], up = (s: number, d: number) => (bn ? 0.34 * Math.max(0, 1 - (d + over) / 1.35) ** 2 * (0.15 + 0.85 * (bn.d0 > 0 ? (s + f.le / 2) / sw - sh : sh + 1 - (s + f.le / 2) / sw)) : 0), lf = dl + (laps.length - c) * -0.004;
            const e00 = Math.min(d0, m0), e10 = Math.min(d0, m1), e11 = Math.min(d1, m1), e01 = Math.min(d1, m0); if (e01 - e00 < 1e-4 && e11 - e10 < 1e-4) continue;
            const P = (s: number, d: number, l: number) => at(r, f, s, d, wv(s) + lf + l + up(s, d));
            k.skin = { a: L.rust, b: L.sheet, w: Math.min(0.9, wear * (0.4 + 1.3 * wj)), c: [paint[0] * br, paint[1] * br, paint[2] * br] };
            k.quad([P(s0, e00, 0.002), P(s1, e10, 0.002), P(s1, e11, 0.002), P(s0, e01, 0.002)], [s0, (e00 - lo) * sec, s1, (e10 - lo) * sec, s1, (e11 - lo) * sec, s0, (e01 - lo) * sec], null, null, [nAt(s0, 1), nAt(s1, 1), nAt(s1, 1), nAt(s0, 1)]);
            k.skin = { a: L.rust, b: L.zinc, w: 0.06 + 0.34 * wj, c: [0.92 * br, 0.92 * br, 0.92 * br], ao: 0.4, rib: pitch };
            k.quad([P(s1, e10, -0.002), P(s0, e00, -0.002), P(s0, e01, -0.002), P(s1, e11, -0.002)], [s1, e10 * sec, s0, e00 * sec, s0, e01 * sec, s1, e11 * sec], null, null, [nAt(s1, -1), nAt(s0, -1), nAt(s0, -1), nAt(s1, -1)]);
          }
        }
      }
    }
  });
}
/** Folded caps over the hips and the ridge. */
function caps(k: Kit, r: Roof, paint: V3, wing = 0.17) {
  const F = faces(r), apex = r.top >= Math.min(r.hx, r.hz) - 0.01; k.skin = { a: L.rust, b: L.paint, w: 0.16, c: [paint[0] * 0.8, paint[1] * 0.8, paint[2] * 0.8] };
  const strip = (a0: V3, a1: V3, c0: V3, c1: V3, b0: V3, b1: V3) => { k.quad([a0, c0, c1, a1]); k.quad([c0, b0, b1, c1]); k.quad([c0, a0, a1, c1]); k.quad([b0, c0, c1, b1]); };
  for (let i = 0; i < 4; i++) { // the hip between plane i (its +s end) and plane i + 1 (its -s end)
    const A = F[i], B = F[(i + 1) % 4], hip = (d: number): V3 => at(r, A, A.le / 2 - d, d, 0.034), w = (d: number, f: Face, sg: number): V3 => at(r, f, sg * (f.le / 2 - d - wing), Math.max(-0.06, d - 0.02), 0.022);
    const d0 = -0.05, d1 = r.top; strip(w(d0, A, 1), w(d1, A, 1), add(hip(d0), [0, 0.02, 0]), add(hip(d1), [0, 0.03, 0]), w(d0, B, -1), w(d1, B, -1));
  }
  if (apex && r.hx - r.hz > 0.05) { const A = F[0], B = F[2], h = r.hx - r.hz + 0.05, y = r.y + r.top * r.slope + 0.05; strip(at(r, A, -h, r.top - wing, 0.024), at(r, A, h, r.top - wing, 0.024), [-h, y, 0], [h, y, 0], at(r, B, h, r.top - wing, 0.024), at(r, B, -h, r.top - wing, 0.024)); }
}
/** Square concrete post with chamfered, chipped corners, a painted dado band and rusty bars showing where the cover has spalled. */
function post(k: Kit, x: number, z: number, y0: number, y1: number, g: number, sz: number, rot: number, R: () => number, lod: number) {
  const plH = 0.34 + 0.06 * R(), plW = sz + 0.15, band = g + 1.05, conc = (w: number, c: V3): Skin => ({ a: L.concrete, b: L.paint, w, c, ao: 0.8 });
  k.skin = conc(0.62, CREAM); k.box(x, z, y0, g + plH, plW, plW, rot, lod ? 0 : 0.03); // plinth (sits inside the post's own body margin)
  if (lod) { k.skin = conc(0.2, DEEP); k.box(x, z, g + plH, band, sz, sz, rot); k.skin = conc(0.16, CREAM); k.box(x, z, band, y1, sz, sz, rot); return; }
  // each corner is its own run of heights (chamfer width there): the sides between two corners are zipped together, so a chip only costs its own few triangles
  const cs = Math.cos(rot), sn = Math.sin(rot), a = sz / 2, yb = g + plH - 0.02, peel = 0.08 + 0.2 * R(), o = x * 3 + z * 5, near = (y: number) => peel + 0.2 * Math.max(0, 1 - (y - yb) / 0.5) + 0.1 * Math.max(0, 1 - (y1 - y) / 0.3);
  const run = [0, 1, 2, 3].map(() => { const c0 = 0.012 + 0.005 * R(), out: [number, number][] = [[yb, c0]]; let y = yb + 0.1 + 0.5 * R(); while (y < y1 - 0.4) { const h = 0.05 + 0.13 * R() ** 2, d = 0.028 + 0.04 * R(); if (Math.abs(y - band) > h + 0.02 && R() < 0.72) out.push([y - h, c0], [y - h * 0.72, d * 0.7], [y + h * 0.15, d], [y + h * 0.6, d * 0.6], [y + h, c0]); y += h * 2 + 0.25 + 1.1 * R(); } out.push([band, c0], [y1, c0]); return out.sort((p, q) => p[0] - q[0]); });
  const pt = (c: number, i: number, sd: number): V3 => { const [y, q] = run[c][i], [ex, ez] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][c], first = (c % 2 === 0) === (sd === 0), u = ex * (first ? a : a - q), v = ez * (first ? a - q : a); return [x + u * cs + v * sn, y, z - u * sn + v * cs]; };
  const chip = (c: number, i: number) => run[c][i][1] > 0.018, dirOf = (c: number, half: number): V3 => { const t = rot + c * (Math.PI / 2) + half; return [Math.sin(t), 0, Math.cos(t)]; };
  for (let c = 0; c < 4; c++) {
    const n = (c + 1) % 4, N0 = dirOf(-c, 0), A = run[n], B = run[c], put = (cc: number, i: number, sd: number, nn: V3, u: number, wear: number) => k.vert(pt(cc, i, sd), nn, u, run[cc][i][0], k.skin, Math.min(1, wear));
    let i = 0, j = 0; // the flat side: corner n on its left (seen from outside), corner c on its right
    while (i < A.length - 1 || j < B.length - 1) { const goA = j >= B.length - 1 || (i < A.length - 1 && A[i + 1][0] <= B[j + 1][0]); k.skin = conc(peel, Math.min(A[i][0], B[j][0]) + 0.01 < band && Math.max(A[i][0], B[j][0], goA ? A[i + 1][0] : B[j + 1][0]) <= band + 0.01 ? DEEP : CREAM);
      const v = (cc: number, q: number, sd: number) => put(cc, q, sd, N0, o + c * 1.3 + (cc === n ? 0 : sz), near(run[cc][q][0]) + (chip(cc, q) ? 0.3 : 0)); k.idx.push(v(n, i, 0), v(c, j, 1), goA ? v(n, i + 1, 0) : v(c, j + 1, 1)); if (goA) i++; else j++; }
    for (let q = 0; q < B.length - 1; q++) { const lo = B[q][0], c0 = chip(c, q), c1 = chip(c, q + 1); k.skin = conc(peel, B[q + 1][0] <= band + 0.01 ? DEEP : CREAM); // the chamfer, or the broken corner
      k.quad([pt(c, q, 1), pt(c, q, 0), pt(c, q + 1, 0), pt(c, q + 1, 1)], [o + c, lo, o + c + 0.05, lo, o + c + 0.05, B[q + 1][0], o + c, B[q + 1][0]], [c0 ? 1 : near(lo) + 0.25, c0 ? 1 : near(lo) + 0.25, c1 ? 1 : near(lo) + 0.25, c1 ? 1 : near(lo) + 0.25]);
      if (B[q][1] > 0.055) { const [ex, ez] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][c], w = a - 0.032, u = ex * w, v = ez * w; k.skin = { a: L.rust, b: L.rust, w: 1, c: [1, 1, 1], ao: 0.7 }; k.box(x + u * cs + v * sn, z - u * sn + v * cs, lo - 0.14, lo + 0.14, 0.013, 0.013, rot); } }
  }
}
/** Floor slab: cast panels that have settled a little, cracked, with sand drifted against the edges. */
function slab(k: Kit, ex: number, ez: number, g: (x: number, z: number) => number, lod: number, R: () => number, seed: number) {
  const nx = Math.max(2, Math.round((ex * 2) / 2.9)), nz = Math.max(2, Math.round((ez * 2) / 2.9)), sx = (ex * 2) / nx, sz = (ez * 2) / nz, sub = lod ? 1 : 3, gap = lod ? 0 : 0.012;
  const lid = (x: number, z: number) => { let m = -9; for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) m = Math.max(m, g(x + a * sx, z + b * sz)); return m + 0.05; }; // the plain version is one sheet: no steps between panels to see through
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x0 = -ex + i * sx + gap, z0 = -ez + j * sz + gap, w = sx - 2 * gap, d = sz - 2 * gap, cx = x0 + w / 2, cz = z0 + d / 2;
    const h = [g(x0, z0), g(x0 + w, z0), g(x0 + w, z0 + d), g(x0, z0 + d), g(cx, cz), g(cx, z0), g(cx, z0 + d), g(x0, cz), g(x0 + w, cz)], ax = (h[1] + h[2] - h[0] - h[3]) / 2 / w, az = (h[2] + h[3] - h[0] - h[1]) / 2 / d; let c = (h[0] + h[1] + h[2] + h[3]) / 4;
    const Y = (x: number, z: number) => (lod ? lid(x, z) : c + (x - cx) * ax + (z - cz) * az); if (!lod) { let up = 0; [[x0, z0], [x0 + w, z0], [x0 + w, z0 + d], [x0, z0 + d], [cx, cz], [cx, z0], [cx, z0 + d], [x0, cz], [x0 + w, cz]].forEach(([x, z], q) => { up = Math.max(up, h[q] - Y(x, z)); }); c += up + 0.03 + 0.02 * R(); }
    const sh = 0.9 + 0.16 * R(), ou = R() * 9, ov = R() * 9, clean = (x: number, z: number) => { const e = Math.min(ex - Math.abs(x), ez - Math.abs(z)); return Math.max(0.12, Math.min(0.97, 0.52 + 0.3 * Math.min(1, e / 1.6) + 0.75 * (noise2(x / 2.6 + 9, z / 2.6, seed) - 0.42))); }; // wear of the sand coat = how much slab shows
    const sky = (x: number, z: number) => 0.52 + 0.4 * Math.max(0, 1 - Math.min(ex - Math.abs(x), ez - Math.abs(z)) / 2.2) ** 2;
    k.skin = { a: L.slab, b: L.sand, w: 0.7, c: [sh, sh, sh] };
    for (let a = 0; a < sub; a++) for (let b = 0; b < sub; b++) {
      const xa = x0 + (w * a) / sub, xb = x0 + (w * (a + 1)) / sub, za = z0 + (d * b) / sub, zb = z0 + (d * (b + 1)) / sub, q: [number, number][] = [[xa, zb], [xb, zb], [xb, za], [xa, za]];
      k.quad(q.map(([x, z]): V3 => [x, Y(x, z), z]) as [V3, V3, V3, V3], q.flatMap(([x, z]) => [x + ou, z + ov]), q.map(([x, z]) => clean(x, z)), q.map(([x, z]) => sky(x, z)));
    }
    k.skin = { a: L.concrete, b: L.sand, w: 0.55, c: [1, 1, 1], ao: 0.7 }; const lo = 0.32, side = (xa: number, za: number, xb: number, zb: number) => k.quad([[xa, Y(xa, za) - lo, za], [xb, Y(xb, zb) - lo, zb], [xb, Y(xb, zb), zb], [xa, Y(xa, za), za]]);
    if (!lod || j === nz - 1) side(x0, z0 + d, x0 + w, z0 + d); if (!lod || j === 0) side(x0 + w, z0, x0, z0); if (!lod || i === nx - 1) side(x0 + w, z0 + d, x0 + w, z0); if (!lod || i === 0) side(x0, z0, x0, z0 + d);
  }
}
/** A loose roofing sheet lying where the wind dropped it (flat on the slab, a few cm high). */
function fallenSheet(k: Kit, x: number, z: number, rot: number, ln: number, g: (x: number, z: number) => number, paint: V3, R: () => number) {
  const c = Math.cos(rot), s = Math.sin(rot), n = 20, w = 0.86, rows = 5, P = (i: number, j: number): V3 => { const u = (i / n - 0.5) * w, v = (j / rows - 0.5) * ln, px = x + u * c + v * s, pz = z - u * s + v * c; return [px, g(px, pz) + 0.062 + 0.012 * Math.cos((i / 4) * Math.PI * 2) + 0.05 * Math.max(0, Math.abs(v) / ln - 0.34) * (i / n) * 6, pz]; };
  for (const up of [1, 0]) for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) { k.skin = up ? { a: L.rust, b: L.sheet, w: 0.34, c: paint, ao: 0.62 } : { a: L.rust, b: L.zinc, w: 0.6, c: [0.8, 0.8, 0.8], ao: 0.3 }; const q: [V3, V3, V3, V3] = [P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j)], uv = [i / 20, (j + 1) * ln / rows, (i + 1) / 20, (j + 1) * ln / rows, (i + 1) / 20, j * ln / rows, i / 20, j * ln / rows].map((v) => v * 0.9); if (up) k.quad(q, uv); else k.quad([q[1], q[0], q[3], q[2]], uv); }
  k.skin = { a: L.wood, b: L.wood, w: 1, c: OAK, ao: 0.6 }; const y = g(x, z) + 0.075, a = rot + 0.9 + R(); k.bar([x + 1.1 * c, y, z + 0.4], [x + 1.1 * c + Math.sin(a) * 1.9, g(x + 1.1 * c + Math.sin(a) * 1.9, z + 0.4 + Math.cos(a) * 1.9) + 0.075, z + 0.4 + Math.cos(a) * 1.9], 0.07, 0.05);
}
/** Twin-tube lamp housing on two chains; one that has let go hangs crooked. */
function lamp(k: Kit, c: V3, y: number, along: V3, loose: boolean) {
  const h = 0.55, e = (s: number, l: number): V3 => [c[0] + along[0] * s, l, c[2] + along[2] * s], y1 = loose ? y - 0.62 : y; k.skin = { a: L.rust, b: L.paint, w: 0.3, c: WHITE, ao: 0.5 }; k.bar(e(-h, y), e(h, y1), 0.16, 0.05); k.skin = { a: L.paint, b: L.paint, w: 0, c: [0.95, 0.97, 1], ao: 0.9 }; for (const s of [-0.045, 0.045]) { const q = norm(cross(along, [0, 1, 0])); k.bar(add(e(-h + 0.06, y - 0.04), q, s), add(e(h - 0.06, y1 - 0.04), q, s), 0.028, 0.028); }
  k.skin = { a: L.rust, b: L.rust, w: 1, c: [1, 1, 1], ao: 0.4 }; k.bar(e(-h + 0.1, y), [c[0] - along[0] * (h - 0.1), c[1], c[2] - along[2] * (h - 0.1)], 0.008, 0.008, [1, 0, 0]); if (!loose) k.bar(e(h - 0.1, y), [c[0] + along[0] * (h - 0.1), c[1], c[2] + along[2] * (h - 0.1)], 0.008, 0.008, [1, 0, 0]); else k.bar(e(h - 0.1, c[1] - 0.22), [c[0] + along[0] * (h - 0.1), c[1], c[2] + along[2] * (h - 0.1)], 0.008, 0.008, [1, 0, 0]);
}

export interface Pavilion { kit: Kit; cx: number; cy: number; y: number; ux: number; uz: number; reach: number }
/** One pavilion in its own frame (x = long side, y = 0 at the average ground). `lod` 1 is the far / low-quality version; q = quality tier. */
export function pavilionKit(b: OsmBlock, S: number, gh: (x: number, y: number) => number, lod: number, q: number, no: number): Pavilion {
  const r = b.rect, cx = (r[0][0] + r[2][0]) / 2, cy = (r[0][1] + r[2][1]) / 2; let dx = r[1][0] - r[0][0], dy = r[1][1] - r[0][1], ex = r[2][0] - r[1][0], ey = r[2][1] - r[1][1];
  if (Math.hypot(ex, ey) > Math.hypot(dx, dy)) [dx, dy, ex, ey] = [ex, ey, dx, dy];
  const l = Math.hypot(dx, dy), ux = dx / l, uz = dy / l, hx = (l / 2) * S, hz = (Math.hypot(ex, ey) / 2) * S, px = (x: number, z: number): [number, number] => [cx + (x * ux - z * uz) / S, cy + (x * uz + z * ux) / S];
  const pts = [...b.poly, [cx, cy] as [number, number]], base = pts.reduce((s, [x, y]) => s + gh(x, y), 0) / pts.length, g = (x: number, z: number) => { const [a, c] = px(x, z); return gh(a, c) - base; };
  const seed = b.id % 9973, R = rng(seed), k = new Kit(seed + lod), rise = b.roof ?? 1.6, big = rise > 2, hall = hx > 9, neck = big ? 0.78 : 1; k.ground = g;
  const roof: Roof = { hx, hz, y: b.h, slope: rise / Math.min(hx, hz), top: Math.min(hx, hz) * neck }, F = faces(roof), N = F.map((f) => nrmOf(roof, f));
  const posts = pavilionPosts(b, S).map(([x, y]): [number, number] => { const a = (x - cx) * S, c = (y - cy) * S; return [a * ux + c * uz, -a * uz + c * ux]; }), pw = hall ? 0.32 : 0.27;
  const ix = Math.max(...posts.map((p) => Math.abs(p[0]))), iz = Math.max(...posts.map((p) => Math.abs(p[1]))), dp = Math.min(hx - ix, hz - iz), rafH = hall ? 0.24 : big ? 0.18 : 0.13, purH = hall ? 0.1 : 0.055, beamT = b.h + dp * roof.slope - rafH - purH - 0.05, beamH = hall ? 0.38 : 0.28, beamB = beamT - beamH;
  // ---- the floor and the posts
  slab(k, hx - 0.18, hz - 0.18, g, lod, R, seed);
  for (const [x, z] of posts) post(k, x, z, g(x, z) - 0.35, beamB + 0.02, g(x, z), pw, 0, R, lod);
  // ---- ring beam: painted concrete, sooty and streaked under the eave
  k.topY = beamT; k.skin = { a: L.concrete, b: L.paint, w: 0.17, c: CREAM, ao: 0.62 }; const bw = pw - 0.03, ym = (beamT + beamB) / 2;
  for (const s of [-1, 1]) { k.bar([-ix - bw / 2, ym, s * iz], [ix + bw / 2, ym, s * iz], bw, beamH, [0, 1, 0], true, lod ? 0 : 0.012); k.bar([s * ix, ym - 0.004, -iz + bw / 2], [s * ix, ym - 0.004, iz - bw / 2], bw, beamH - 0.012, [0, 1, 0], false, lod ? 0 : 0.012); }
  k.topY = null;
  // ---- rafters and purlins
  const steel = hall, wood: Skin = steel ? { a: L.rust, b: L.paint, w: 0.24, c: PRIMER, ao: 0.42 } : { a: L.wood, b: L.wood, w: 1, c: OAK, ao: 0.42 }, under = -0.03 - purH - rafH / 2;
  const beam = (p: V3, e: V3, w: number, h: number, up: V3) => { if (!steel || lod) { k.bar(p, e, w, h, up, !steel); return; } const t = 0.018, a = (o: number) => [add(p, up, o), add(e, up, o)] as const; let [m, n] = a(h / 2 - t / 2); k.bar(m, n, w, t, up); [m, n] = a(-h / 2 + t / 2); k.bar(m, n, w, t, up); [m, n] = a(0); k.bar(m, n, 0.014, h - 2 * t, up, false); }; // I-section
  const every = hall ? 4 : big ? 1.55 : 1.15, step = lod ? Math.max(every, 2.2) : every;
  F.forEach((f, i) => {
    const n = Math.max(2, Math.round(f.le / step));
    for (let j = 1; j < n; j++) { const s = -f.le / 2 + (f.le * j) / n, m = dMax(roof, f, s); if (m < 0.5) continue; k.skin = wood; beam(at(roof, f, s, 0.03, under), at(roof, f, s, m, under), steel ? 0.13 : 0.055, rafH, N[i]); }
    if (lod && q === 0) return;
    const pur: Skin = steel ? { a: L.rust, b: L.zinc, w: 0.35, c: [0.75, 0.75, 0.75], ao: 0.4 } : { ...wood, c: [OAK[0] * 0.86, OAK[1] * 0.86, OAK[2] * 0.86] }, gap = lod ? 1.9 : hall ? 1.25 : 0.85;
    for (let d = 0.16; d < roof.top; d += gap) { const e = f.le / 2 - d; if (e < 0.2) break; k.skin = pur; k.bar(at(roof, f, -e, d, -0.02 - purH / 2), at(roof, f, e, d, -0.02 - purH / 2), hall ? 0.06 : 0.07, purH, N[i]); }
  });
  for (let i = 0; i < 4; i++) { const A = F[i], up = norm(add(N[i], N[(i + 1) % 4])); k.skin = wood; beam(at(roof, A, A.le / 2 - 0.04, 0.04, under - 0.02), at(roof, A, A.le / 2 - roof.top, roof.top, under - 0.02), steel ? 0.16 : 0.07, rafH + 0.05, up); }
  const yTop = b.h + roof.top * roof.slope;
  if (!big) { // timber truss in the middle: tie beam, king post, struts; ridge board
    k.skin = wood; const h = hx - hz; if (h > 0.05) k.bar([-h, yTop - 0.17, 0], [h, yTop - 0.17, 0], 0.05, 0.2);
    k.bar([0, beamT + 0.08, -iz], [0, beamT + 0.08, iz], 0.09, 0.17); if (!lod) { k.box(0, 0, beamT + 0.1, yTop - 0.1, 0.1, 0.1); for (const s of [-1, 1]) k.bar([0, beamT + 0.18, s * 0.1], [0, beamT + 0.12 + (hz - 1.35) * roof.slope * 0.92, s * 1.32], 0.06, 0.08, [1, 0, 0]);
      k.skin = { a: L.rust, b: L.rust, w: 1, c: [1, 1, 1], ao: 0.4 }; for (const s of [-1, 1]) k.box(s * 0.053, 0, beamT + 0.0, beamT + 0.42, 0.008, 0.09); }
  } else { // the roof stops at a ring: curb, lantern posts and what is left of the cap
    const T: Roof = { ...roof, hx: hx - roof.top, hz: hz - roof.top }; k.skin = wood; const y = yTop - 0.2; for (const s of [-1, 1]) { beam([-T.hx, y, s * T.hz], [T.hx, y, s * T.hz], steel ? 0.16 : 0.08, 0.3, [0, 1, 0]); beam([s * T.hx, y, -T.hz], [s * T.hx, y, T.hz], steel ? 0.16 : 0.08, 0.3, [0, 1, 0]); }
    const cap: Roof = { hx: T.hx + 0.34, hz: T.hz + 0.34, y: yTop + 0.52, slope: (rise * 0.22 * 0.9) / (T.hz + 0.34), top: T.hz + 0.34 }, CF = faces(cap);
    k.skin = { a: L.rust, b: L.paint, w: 0.2, c: CREAM, ao: 0.75 }; for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * (T.hx - 0.05), sz * (T.hz - 0.05), yTop - 0.1, yTop + 0.54, 0.1, 0.1);
    for (const s of [-1, 1]) { k.bar([-T.hx, yTop + 0.5, s * (T.hz - 0.05)], [T.hx, yTop + 0.5, s * (T.hz - 0.05)], 0.08, 0.1); k.bar([s * (T.hx - 0.05), yTop + 0.5, -T.hz], [s * (T.hx - 0.05), yTop + 0.5, T.hz], 0.08, 0.1); }
    const slats = lod ? 2 : 4; F.forEach((f, i) => { const half = (i % 2 ? T.hz : T.hx) - 0.1, o = i % 2 ? T.hx : T.hz; for (let j = 0; j < slats; j++) { if (!lod && R() < (hall ? 0.4 : 0.15)) continue; const y0 = yTop + 0.08 + (j * 0.42) / slats, u: V3 = norm([f.nx * 0.75, 0.66, f.nz * 0.75]); k.bar([f.nx * (o - 0.05) + f.nz * -half, y0, f.nz * (o - 0.05) - f.nx * -half], [f.nx * (o - 0.05) + f.nz * half, y0, f.nz * (o - 0.05) - f.nx * half], lod ? 0.2 : 0.11, 0.014, u); } });
    k.skin = wood; CF.forEach((f, i) => { const n = 4, up = nrmOf(cap, f); for (let j = 1; j < n; j++) { const s = -f.le / 2 + (f.le * j) / n, m = dMax(cap, f, s); if (m > 0.2) k.bar(at(cap, f, s, 0.02, -0.07), at(cap, f, s, m, -0.07), 0.05, 0.09, up); } void i; });
    const gone: Hole[] = []; CF.forEach((f, i) => { for (let s = 0; s < Math.ceil(f.le / 0.9); s++) if (hall ? R() < 0.62 : R() < 0.2) gone.push({ f: i, sheet: s, d0: -1, d1: 99 }); }); if (lod && hall) { /* far: the cap reads as open */ } else sheeting(k, cap, lod, 0.18, R, gone, [], JADE, 0.3); if (!hall) caps(k, cap, JADE, 0.13);
    // flashing round the curb
    k.skin = { a: L.rust, b: L.paint, w: 0.2, c: [JADE[0] * 0.8, JADE[1] * 0.8, JADE[2] * 0.8] }; F.forEach((f) => { const e = f.le / 2 - roof.top; k.quad([at(roof, f, -e - 0.2, roof.top - 0.2, 0.02), at(roof, f, e + 0.2, roof.top - 0.2, 0.02), add(at(roof, f, e, roof.top, 0), [0, 0.14, 0]), add(at(roof, f, -e, roof.top, 0), [0, 0.14, 0])]); });
  }
  // ---- sheets, caps, fascia; the storm took a few
  const holes: Hole[] = [], bent: Hole[] = [], st = seed % 4, mid = (f: Face) => Math.floor(f.le / 0.9 / 2);
  if (hall) { holes.push({ f: st, sheet: mid(F[st]) + 4, d0: 2.4, d1: 5.2 }, { f: st, sheet: mid(F[st]) + 5, d0: 2.4, d1: 7.6 }, { f: (st + 2) % 4, sheet: 7, d0: -1, d1: 2.6 }); bent.push({ f: (st + 2) % 4, sheet: 8, d0: 1, d1: 0 }, { f: (st + 1) % 4, sheet: 15, d0: 0, d1: 0 }); }
  else if (no % 2) { holes.push({ f: st, sheet: mid(F[st]) + 1, d0: 0.5, d1: 2.6 }); bent.push({ f: st, sheet: mid(F[st]) + 2, d0: 0, d1: 0 }); }
  else bent.push({ f: st, sheet: 1, d0: 1, d1: 0 });
  sheeting(k, roof, lod, hall && q < 2 ? 0.3 : 0.18, R, holes, bent, JADE, 0.13 + 0.12 * R()); caps(k, roof, JADE);
  F.forEach((f, i) => { const n = lod ? 1 : Math.max(1, Math.round(f.le / 2.5)), lost = !lod && i === (st + 1) % 4 ? Math.floor(R() * n) : -1, y = b.h - 0.06;
    for (let j = 0; j < n; j++) { const s0 = -f.le / 2 + (f.le * j) / n + (j ? 0.004 : 0), s1 = -f.le / 2 + (f.le * (j + 1)) / n, o = f.off + 0.012, P = (s: number, yy: number, out = 0): V3 => [f.nx * (o + out) + f.nz * s, yy, f.nz * (o + out) - f.nx * s]; k.skin = { a: L.wood, b: L.paint, w: 0.22 + 0.2 * R(), c: [JADE[0] * 0.62, JADE[1] * 0.62, JADE[2] * 0.62], ao: 0.85 };
      if (j === lost && !hall) k.bar(P(s0 + 0.05, y - 0.02, 0.03), P(s0 + (s1 - s0) * 0.93, y - 0.72, 0.05), 0.025, 0.17); else if (j !== lost) k.bar(P(s0, y), P(s1, y), 0.025, 0.17); } });
  if (lod) return { kit: k, cx, cy, y: base, ux, uz, reach: Math.hypot(hx, hz) };
  // ---- fittings: lamps, conduit and switch box, number plate, the fallen sheet
  const along: V3 = [1, 0, 0]; if (hall) { for (const [x, z, bad] of [[-5.5, 5.2, 0], [5.5, 5.2, 0], [-5.5, -5.2, 1], [5.5, -5.2, 0]] as const) { const y = b.h + (hz - Math.abs(z)) * roof.slope - 0.42; lamp(k, [x, y, z], y - 1.1, along, !!bad); } }
  else lamp(k, [big ? hx * 0.32 : 0.75, beamT - 0.0 + (big ? 0.9 : 0.02), big ? hz * 0.3 : 0], beamT - (big ? 0.1 : 0.32), along, no % 3 === 1);
  { const [x, z] = posts[1 + (seed % (posts.length - 1))], sx = -Math.sign(x) || 1, a = pw / 2, gy = g(x, z), e = Math.abs(x) >= ix - 0.05 ? sx : 0, ez2 = e ? 0 : -Math.sign(z) || 1, fx = x + e * (a + 0.012), fz = z + ez2 * (a + 0.012); // on the inner side of a post
    k.skin = { a: L.zinc, b: L.paint, w: 0.25, c: [0.72, 0.72, 0.7], ao: 0.55 }; k.bar([fx, gy + 1.45, fz], [fx, beamB + 0.02, fz], 0.024, 0.024, [1, 0, 0]); k.skin = { a: L.rust, b: L.paint, w: 0.34, c: [0.5, 0.52, 0.5], ao: 0.6 }; k.box(fx + e * 0.02, fz + ez2 * 0.02, gy + 1.28, gy + 1.5, e ? 0.07 : 0.13, e ? 0.13 : 0.07); }
  { const [x, z] = posts[0], sz = Math.sign(z) || 1, y0 = g(x, z) + 1.62, o = z + sz * (pw / 2 + 0.008), c = (no - 1) % 4, w = 0.1; k.skin = { a: L.rust, b: L.sign, w: 0.05, c: [1, 1, 1] }; const u0 = c * 0.25 + 0.012, v0 = (no <= 4 ? 0.75 : 0.5) + 0.012, d = 0.226; const p: [V3, V3, V3, V3] = [[x - sz * w, y0, o], [x + sz * w, y0, o], [x + sz * w, y0 + 2 * w, o], [x - sz * w, y0 + 2 * w, o]]; k.quad(p, [u0, v0, u0 + d, v0, u0 + d, v0 + d, u0, v0 + d]); }
  if (big) { const f = F[hall ? (st + 1) % 4 : 0], o = f.off - (f.nx ? hx - ix : hz - iz) + pw / 2 + 0.012, w = 1.15, y0 = beamB + 0.02, P = (s: number, y: number): V3 => [f.nx * o + f.nz * s, y, f.nz * o - f.nx * s]; k.skin = { a: L.wood, b: L.sign, w: 0.07, c: [1, 1, 1], ao: 0.7 }; const v0 = hall ? 0.012 : 0.262; k.quad([P(-w, y0), P(w, y0), P(w, y0 + beamH - 0.05), P(-w, y0 + beamH - 0.05)], [0.012, v0, 0.988, v0, 0.988, v0 + 0.226, 0.012, v0 + 0.226]); }
  if (holes.length) { const f = F[holes[0].f], s = -f.le / 2 + (holes[0].sheet + 0.5) * 0.9, p = at(roof, f, s, hall ? 4.4 : 2); const lift = (x: number, z: number) => g(x, z) + 0.03; fallenSheet(k, p[0], p[2], R() * 3, hall ? 2.5 : 1.9, lift, JADE, R); }
  return { kit: k, cx, cy, y: base, ux, uz, reach: Math.hypot(hx, hz) };
}
