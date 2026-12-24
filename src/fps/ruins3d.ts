// t213: El Morro's outworks (the ruined guard houses, the Polvorín de Santa Elena with its enclosure, the bay battery) as masonry
// that has stood 200 years in salt wind instead of clean prisms: rubble walls with brick levelling courses under a peeling lime
// render, tops broken down in steps with loose stones on them, blocked doors and windows set back into the wall, corner stones,
// rubble and weeds at the foot. Outlines, wall thickness and full height are unchanged (src/data/osmBlocks.ts); the broken tops stay
// above head height: the wall is solid all the way round, and what is drawn is also what stops a shot in first person.
import type { OsmBlock } from '../data/maps';
import { RUIN_T, inside } from '../data/osmBlocks';
import { Kit, L, add, lin, noise2, norm, rng, scale, type Skin, type V3 } from './parkKit';

export type P2 = [number, number];
export const LIME = lin(0xe4ddcf), SAND = lin(0xd6cbb6), OLDWOOD = lin(0x8d7b64), GREEN = lin(0x5a6b2c), STRAW = lin(0x9a8a4a);
const dist = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Openings are blind (the wall behind them is solid), except `none`: a plain hole whose sides the caller builds. */
export interface Opening { s0: number; s1: number; y0: number; y1: number; deep: number; fill: 'brick' | 'boards' | 'dark' | 'none'; frame?: boolean }
export interface Face { a: P2; b: P2; n: P2; top: (x: number, z: number) => number; base: (x: number, z: number) => number; cell: number; rough: number; wear: (s: number, y: number, t: number) => number; open?: Opening[]; ao?: number; bands?: number[]; coat?: V3; off?: number; body?: number; batter?: (y: number) => number }

/** One side of a wall from a to b (seen from outside a is on the left), n = outward. Broken along `top`, bulging by `rough`. */
export function face(k: Kit, f: Face) {
  const ln = dist(f.a, f.b); if (ln < 0.05) return; const tx = (f.b[0] - f.a[0]) / ln, tz = (f.b[1] - f.a[1]) / ln, off = f.off ?? 0, open = f.open ?? [];
  const cuts = (lo: number, hi: number, step: number, extra: number[]) => { const c = [lo, hi, ...extra.filter((v) => v > lo + 0.02 && v < hi - 0.02)], n = Math.max(1, Math.round((hi - lo) / step)); for (let i = 1; i < n; i++) { const v = lo + ((hi - lo) * i) / n; if (!extra.some((e) => Math.abs(e - v) < step * 0.35)) c.push(v); } return [...new Set(c)].sort((p, q) => p - q); };
  const ss = cuts(0, ln, f.cell, open.flatMap((o) => [o.s0, o.s1])), at = (s: number): P2 => [f.a[0] + tx * s, f.a[1] + tz * s], tops = ss.map((s) => f.top(...at(s))), bases = ss.map((s) => f.base(...at(s)));
  const bands = f.bands ?? [], ys = cuts(Math.min(...bases), Math.max(...tops), f.cell, [...open.flatMap((o) => [o.y0, o.y1]), ...bands.flatMap((b) => [b, b + 0.17])]);
  const end = (s: number) => Math.min(1, Math.min(s, ln - s) / 0.35), edge = (s: number, y: number) => { let e = 1; for (const o of open) if (s >= o.s0 - 1e-3 && s <= o.s1 + 1e-3 && y >= o.y0 - 1e-3 && y <= o.y1 + 1e-3) e = 0; return e; };
  const disp = (s: number, y: number) => (f.rough ? f.rough * end(s) * edge(s, y) * (1.5 * (noise2((s + off) / 1.7, y / 1.4, 5) - 0.5) + 0.9 * (noise2((s + off) / 0.45, y / 0.4, 6) - 0.5)) : 0);
  const pt = (s: number, y: number): V3 => { let d = disp(s, y); if (f.batter) { const b = f.batter(y), u = (2 * s) / ln - 1; d += b; s += Math.sign(u) * Math.max(0, Math.abs(u) - 0.8) * 5 * b; } return [f.a[0] + tx * s + f.n[0] * d, y, f.a[1] + tz * s + f.n[1] * d]; }; // battered faces grow at the corners
  const nr = (s: number, y: number): V3 => { if (!f.rough) return [f.n[0], 0, f.n[1]]; const e = 0.12, gs = (disp(s + e, y) - disp(s - e, y)) / (2 * e), gy = (disp(s, y + e) - disp(s, y - e)) / (2 * e); return norm([f.n[0] - tx * gs, -gy, f.n[1] - tz * gs]); };
  const coat = f.coat ?? LIME, body = f.body ?? L.rubble;
  const tone = (s: number, y: number): V3 => { const a = 0.78 + 0.4 * noise2((s + off) / 3.3, y / 2.4, 21), w = 0.5 * noise2((s + off) / 5.1, y / 3, 22); return [coat[0] * a, coat[1] * a * (1 - 0.1 * w), coat[2] * a * (1 - 0.3 * w)]; }; // old ochre washes under the grey
  for (let i = 0; i < ss.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
    const s0 = ss[i], s1 = ss[i + 1], sm = (s0 + s1) / 2, ym = (ys[j] + ys[j + 1]) / 2; if (open.some((o) => sm > o.s0 && sm < o.s1 && ym > o.y0 && ym < o.y1)) continue;
    const c = (v: number, q: number) => Math.max(bases[q], Math.min(tops[q], v)), y00 = c(ys[j], i), y01 = c(ys[j + 1], i), y10 = c(ys[j], i + 1), y11 = c(ys[j + 1], i + 1); if (y01 - y00 < 0.004 && y11 - y10 < 0.004) continue;
    const band = bands.some((b) => ym > b && ym < b + 0.17); k.skin = { a: band ? L.brick : body, b: L.lime, w: 0.5, c: coat, ao: f.ao ?? 0.95 };
    const q: [number, number, number][] = [[s0, y00, i], [s1, y10, i + 1], [s1, y11, i + 1], [s0, y01, i]], id = q.map(([s, y, t]) => k.vert(pt(s, y), nr(s, y), s + off, y, { ...k.skin, c: tone(s, y) }, Math.max(0, Math.min(1, f.wear(s, y, tops[t] - y))), undefined, tops[t] - y)); k.idx.push(id[0], id[1], id[2], id[0], id[2], id[3]);
  }
  for (const o of open) { if (o.fill === 'none') continue; // set back into the wall: jambs, soffit, sill, and what blocks it
    const P = (s: number, y: number, d: number): V3 => [f.a[0] + tx * s - f.n[0] * d, y, f.a[1] + tz * s - f.n[1] * d], w: Skin = { a: L.brick, b: L.lime, w: 0.55, c: coat, ao: 0.7 }; k.skin = w; const d = o.deep, q = (p: [V3, V3, V3, V3], a = 0.45) => k.quad(p, null, null, [a + 0.3, a, a, a + 0.3]);
    q([P(o.s0, o.y0, 0), P(o.s0, o.y0, d), P(o.s0, o.y1, d), P(o.s0, o.y1, 0)]); k.quad([P(o.s1, o.y0, d), P(o.s1, o.y0, 0), P(o.s1, o.y1, 0), P(o.s1, o.y1, d)], null, null, [0.45, 0.75, 0.75, 0.45]); k.quad([P(o.s0, o.y1, d), P(o.s1, o.y1, d), P(o.s1, o.y1, 0), P(o.s0, o.y1, 0)], null, null, [0.35, 0.35, 0.6, 0.6]); k.quad([P(o.s0, o.y0, 0), P(o.s1, o.y0, 0), P(o.s1, o.y0, d), P(o.s0, o.y0, d)], null, null, [0.8, 0.8, 0.55, 0.55]);
    k.skin = o.fill === 'brick' ? { a: L.brick, b: L.lime, w: 0.86, c: coat, ao: 0.62 } : { a: L.wood, b: L.wood, w: 1, c: scale(OLDWOOD, 0.12), ao: 0.18 }; k.quad([P(o.s0, o.y0, d), P(o.s1, o.y0, d), P(o.s1, o.y1, d), P(o.s0, o.y1, d)]);
    if (o.fill === 'boards') { const r = rng(Math.round((off + o.s0) * 97) + 5); k.skin = { a: L.wood, b: L.paint, w: 0.72, c: [0.05, 0.13, 0.1], ao: 0.62 }; for (let s = o.s0 + 0.02; s < o.s1 - 0.05; ) { const bw = 0.13 + 0.05 * r(), m = Math.min(s + bw / 2, o.s1 - bw / 2), short = r() < 0.2 ? 0.25 * r() : 0; k.bar(P(m, o.y0 + 0.01 + short, d - 0.05 - 0.012 * r()), P(m + 0.02 * (r() - 0.5), o.y1 - 0.01 - 0.05 * r(), d - 0.05 - 0.012 * r()), bw - 0.012, 0.028, [f.n[0], 0, f.n[1]]); s += bw; } for (const y of [0.22, 0.78]) k.bar(P(o.s0 + 0.03, o.y0 + (o.y1 - o.y0) * y, d - 0.09), P(o.s1 - 0.03, o.y0 + (o.y1 - o.y0) * y + 0.03, d - 0.09), 0.03, 0.12); }
    if (o.frame !== false) { k.skin = { a: L.brick, b: L.lime, w: 0.8, c: coat, ao: 0.95 }; k.bar(P(o.s0 - 0.14, o.y1 + 0.11, 0.005), P(o.s1 + 0.14, o.y1 + 0.11, 0.005), 0.08, 0.22); k.skin = { a: L.rubble, b: L.lime, w: 0.3, c: SAND, ao: 0.95 }; if (o.y0 > 0.5) k.bar(P(o.s0 - 0.1, o.y0 - 0.05, -0.01), P(o.s1 + 0.1, o.y0 - 0.05, -0.01), 0.14, 0.1); }
  }
}
/** Weeds: a handful of bent blades (both sides drawn). */
export function tuft(k: Kit, x: number, y: number, z: number, h: number, r: () => number) { const c = r() < 0.3 ? STRAW : GREEN, v = 0.8 + 0.5 * r(); k.skin = { a: L.paint, b: L.paint, w: 0, c: scale(c, v), ao: 0.95 }; for (let i = 0; i < 7; i++) { const a = r() * 6.28, l = h * (0.6 + 0.6 * r()), w = 0.012 + 0.008 * r(), dx = Math.sin(a), dz = Math.cos(a), p: V3 = [x + dz * w, y - 0.03, z - dx * w], q: V3 = [x - dz * w, y - 0.03, z + dx * w], t: V3 = [x + dx * l * 0.55, y + l, z + dz * l * 0.55]; k.tri(p, q, t); k.tri(q, p, t); } }

/** Centroid frame: px outline -> local metres. */
function local(b: OsmBlock, S: number, gh: (x: number, y: number) => number) {
  const cx = (b.rect[0][0] + b.rect[2][0]) / 2, cy = (b.rect[0][1] + b.rect[2][1]) / 2, pts = [...b.poly, [cx, cy] as P2], base = pts.reduce((s, [x, y]) => s + gh(x, y), 0) / pts.length;
  const loc = (p: P2[]) => p.map(([x, y]): P2 => [(x - cx) * S, (y - cy) * S]); return { cx, cy, base, loc, g: (x: number, z: number) => gh(cx + x / S, cy + z / S) - base };
}
/** Side i of a ring as (left, right, outward) seen from outside. */
export function sideOf(ring: P2[], i: number, out = true): { a: P2; b: P2; n: P2 } {
  let a = ring[i], b = ring[(i + 1) % ring.length]; const l = dist(a, b) || 1; let n: P2 = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; if (inside((a[0] + b[0]) / 2 + n[0] * 0.05, (a[1] + b[1]) / 2 + n[1] * 0.05, ring) === out) n = [-n[0], -n[1]];
  if ((b[0] - a[0]) * n[1] - (b[1] - a[1]) * n[0] < 0) [a, b] = [b, a]; return { a, b, n };
}
function insetRing(ring: P2[], d: number): P2[] { // mitred
  const n = ring.length; return ring.map((p, i) => { const s1 = sideOf(ring, (i + n - 1) % n), s2 = sideOf(ring, i), mx = -(s1.n[0] + s2.n[0]), my = -(s1.n[1] + s2.n[1]), l = Math.hypot(mx, my); if (l < 0.2) return [p[0] - s1.n[0] * d, p[1] - s1.n[1] * d]; const k = d / Math.max(0.35, (-(mx / l) * s1.n[0] - (my / l) * s1.n[1])); return [p[0] + (mx / l) * k, p[1] + (my / l) * k]; });
}
const corners = (ring: P2[]) => ring.filter((p, i) => { const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], s = Math.abs(u[0] * v[1] - u[1] * v[0]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]) || 1); return s > 0.7; });

/** Alternating corner stones up an outside corner. */
function quoins(k: Kit, ring: P2[], top: (x: number, z: number) => number, base: (x: number, z: number) => number, r: () => number) {
  for (const p of corners(ring)) { const i = ring.indexOf(p), n = ring.length, d1 = norm([ring[(i + 1) % n][0] - p[0], 0, ring[(i + 1) % n][1] - p[1]]), d0 = norm([ring[(i + n - 1) % n][0] - p[0], 0, ring[(i + n - 1) % n][1] - p[1]]), T = top(p[0], p[1]); let y = base(p[0], p[1]), q = 0;
    while (y < T - 0.1) { const h = 0.26 + 0.05 * r(), [a, b] = q % 2 ? [d0, d1] : [d1, d0], ln = 0.5 + 0.08 * r(), w = 0.3; k.skin = { a: L.rubble, b: L.lime, w: 0.3 + 0.45 * r(), c: scale(SAND, 0.72 + 0.3 * r()), ao: 0.95 }; const o = 0.018, s: V3 = add(add([p[0], y + h / 2, p[1]], a, -o), b, w / 2 - o); k.bar(s, add(s, a, ln), w, h - 0.018, [0, 1, 0], true, 0.012); y += h; q++; } }
}
/** Rubble on a broken wall top: a lumpy strip between the two faces, and loose stones sitting on it. */
function brokenTop(k: Kit, o: P2[], inn: P2[], top: (x: number, z: number) => number, topI: (x: number, z: number) => number, cell: number, stones: number, r: () => number, crest: number, skin: Skin, weeds = 0) {
  for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length], c = inn[i], d = inn[(i + 1) % o.length], ln = dist(a, b), n = Math.max(1, Math.round(ln / cell)), s = sideOf(o, i), flip = dist(s.a, a) > 0.01; let pv: V3[] | null = null;
    for (let j = 0; j <= n; j++) { const t = j / n, x0 = a[0] + (b[0] - a[0]) * t, z0 = a[1] + (b[1] - a[1]) * t, x1 = c[0] + (d[0] - c[0]) * t, z1 = c[1] + (d[1] - c[1]) * t, y0 = top(x0, z0), y1 = topI(x1, z1), m = 0.35 + 0.3 * noise2(x0 * 2, z0 * 2, 9), row: V3[] = [[x0, y0, z0], [x0 + (x1 - x0) * m, Math.max(y0, y1) + crest * (skin.w > 0.9 ? 0.2 + 1.6 * noise2(x0 * 1.9, z0 * 1.9, 8) : 1), z0 + (z1 - z0) * m], [x1, y1, z1]];
      if (pv) for (let q = 0; q < 2; q++) { k.skin = skin; const u = [pv[q], row[q], row[q + 1], pv[q + 1]] as [V3, V3, V3, V3]; k.quad(flip ? [u[1], u[0], u[3], u[2]] : u); }
      pv = row; if (r() < stones * (ln / n)) { const z = 0.12 + 0.3 * r() * r(), e = 0.15 + 0.6 * r(), x = x0 + (x1 - x0) * e, w = z0 + (z1 - z0) * e; k.skin = { a: r() < 0.35 ? L.brick : L.rubble, b: L.lime, w: 0.86, c: LIME, ao: 0.95 }; k.stone([x, Math.max(y0, y1) + crest * (0.6 + r()) - z * 0.05, w], z * (1.3 + 0.9 * r()), z * (0.7 + 0.3 * r()), z * (0.9 + 0.5 * r()), r() * 3, r); }
      if (r() < weeds * (ln / n)) tuft(k, (x0 + x1) / 2, Math.max(y0, y1) + crest * 0.6, (z0 + z1) / 2, 0.2 + 0.25 * r(), r); } }
}
export interface RuinOut { kit: Kit; cx: number; cy: number; y: number; reach: number }

/** A roofless guard house: ring wall, stepped broken top, blocked openings. */
export function ruinKit(b: OsmBlock, S: number, gh: (x: number, y: number) => number, lod: number): RuinOut {
  const { cx, cy, base, loc, g } = local(b, S, gh), o = loc(b.poly as P2[]), inn = insetRing(o, RUIN_T), r = rng(b.id % 7919), k = new Kit(b.id % 7919 + lod), cs = corners(o), low = (x: number, z: number) => g(x, z) - 0.4; k.ground = g;
  // the profile: full height at the corners, worn down in between, two or three breaches with steep, stepped sides
  const long = o.map((p, i) => ({ i, l: dist(p, o[(i + 1) % o.length]) })).sort((p, q) => q.l - p.l), gaps = [0, 1, 2].map((q) => { const e = long[q % long.length], t = 0.3 + 0.4 * r(), p = o[e.i], n = o[(e.i + 1) % o.length]; return { x: p[0] + (n[0] - p[0]) * t, z: p[1] + (n[1] - p[1]) * t, w: 0.8 + 1.1 * r(), d: 0.7 + 0.8 * r() }; });
  const prof = (x: number, z: number, j: number) => { let c = 9; for (const p of cs) c = Math.min(c, Math.hypot(x - p[0], z - p[1])); let h = b.h * (0.7 + 0.3 * Math.max(0, 1 - c / 2.4)) + 0.75 * (noise2(x / 1.9 + 3, z / 1.9, 2) - 0.45); for (const q of gaps) h -= q.d * Math.max(0, Math.min(1, 1.6 - Math.hypot(x - q.x, z - q.z) / q.w)); const step = 0.21, m = h / step, f = m - Math.floor(m); h = (Math.floor(m) + Math.max(0, f * 3 - 2)) * step + 0.1 * (noise2(x * 3.1, z * 3.1, 4 + j) - 0.5); return g(x, z) * 0.5 + Math.max(2.0, Math.min(b.h, h)); };
  const topO = (x: number, z: number) => prof(x, z, 0), topI = (x: number, z: number) => prof(x, z, 1) - 0.03; const cell = lod ? 1.2 : 0.34; let off = 0;
  const wear = (s: number, y: number, t: number) => 0.4 + 0.75 * Math.exp(-Math.max(0, t) / 0.42) + 0.5 * (noise2((s + off) / 2.6, y / 1.6, 12) - 0.5) + (y < 0.5 ? 0.22 : 0);
  for (let i = 0; i < o.length; i++) { const s = sideOf(o, i), q = sideOf(inn, i, false), ln = dist(s.a, s.b), open: Opening[] = [], g0 = g((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2);
    if (ln > 4) { const n = Math.floor((ln - 1.6) / 2.6), door = i === long[0].i ? n >> 1 : -1; for (let j = 0; j < n; j++) { const c = ((j + 0.5) / n) * (ln - 1.6) + 0.8, p: P2 = [s.a[0] + ((s.b[0] - s.a[0]) * c) / ln, s.a[1] + ((s.b[1] - s.a[1]) * c) / ln], t = Math.min(topO(p[0] - (s.b[0] - s.a[0]) / ln * 0.6, p[1] - (s.b[1] - s.a[1]) / ln * 0.6), topO(...p), topO(p[0] + (s.b[0] - s.a[0]) / ln * 0.6, p[1] + (s.b[1] - s.a[1]) / ln * 0.6)), dr = j === door, y1 = g0 + (dr ? 2.02 : 1.95); if (t < y1 + 0.28) continue; const w = dr ? 0.56 : 0.4 + 0.08 * r(); open.push({ s0: c - w, s1: c + w, y0: dr ? g0 - 0.05 : g0 + 0.95, y1, deep: 0.3, fill: dr || r() < 0.4 ? 'boards' : 'brick' }); } }
    const f = { base: low, cell, rough: lod ? 0 : 0.055, wear, bands: [g0 + 0.72, g0 + 1.62], off }; face(k, { ...s, ...f, top: topO, open }); face(k, { ...q, ...f, top: topI, off: off + 40, ao: 0.72 }); off += ln; }
  brokenTop(k, o, inn, topO, topI, lod ? 1.2 : 0.34, lod ? 0 : 1.25, r, lod ? 0.03 : 0.05, { a: L.rubble, b: L.lime, w: 1, c: LIME, ao: 0.95 }, lod ? 0 : 0.35);
  if (!lod) { quoins(k, o, topO, (x, z) => g(x, z) - 0.2, r);
    // fallen stones: inside, and tight against the outer foot (inside the wall's own body margin)
    for (let i = 0; i < o.length; i++) { const s = sideOf(o, i), ln = dist(s.a, s.b), tx = (s.b[0] - s.a[0]) / ln, tz = (s.b[1] - s.a[1]) / ln; for (let d = 0.3; d < ln - 0.3; d += 0.3 + 0.9 * r()) { const out = r() < 0.62, z = out ? 0.08 + 0.13 * r() : 0.14 + 0.3 * r(), q = out ? z * 0.4 : -(RUIN_T + 0.1 + 1.2 * r() * r()), x = s.a[0] + tx * d + s.n[0] * q, y = s.a[1] + tz * d + s.n[1] * q; if (!out && !inside(x, y, inn)) continue; k.skin = { a: r() < 0.3 ? L.brick : L.rubble, b: L.lime, w: 0.8, c: LIME, ao: 0.8 }; k.stone([x, g(x, y) + z * 0.22, y], z * 1.4, z, z, r() * 3, r); if (r() < 0.5) tuft(k, x + s.n[0] * 0.1 + tx * 0.2, g(x, y), y + s.n[1] * 0.1 + tz * 0.2, 0.18 + 0.2 * r(), r); } }
    k.skin = { a: L.wood, b: L.wood, w: 1, c: scale(OLDWOOD, 0.8), ao: 0.7 }; for (let i = 0; i < 3; i++) { const a = r() * 3, x = (r() - 0.5) * 3, z = (r() - 0.5) * 2, l = 1.4 + r(); k.bar([x - Math.sin(a) * l, g(x, z) + 0.07, z - Math.cos(a) * l], [x + Math.sin(a) * l, g(x, z) + 0.09 + 0.08 * i, z + Math.cos(a) * l], 0.16, 0.18); } }
  return { kit: k, cx, cy, y: base, reach: Math.max(...o.map((p) => Math.hypot(p[0], p[1]))) };
}

/** The powder magazine: an intact enclosure wall with a weathered coping round a buttressed, gabled block. */
export function magazineKit(b: OsmBlock, S: number, gh: (x: number, y: number) => number, lod: number): RuinOut {
  const { cx, cy, base, loc, g } = local(b, S, gh), o = loc(b.poly as P2[]), inn = insetRing(o, RUIN_T), r = rng(b.id % 7919), k = new Kit(b.id % 7919 + lod), low = (x: number, z: number) => g(x, z) - 0.5, H = b.wall ?? 2.6; k.ground = g;
  const bite = (x: number, z: number) => { const v = noise2(x / 2.3 + 11, z / 2.3, 7) + 0.25 * noise2(x / 0.5, z / 0.5, 8); return v > 0.93 ? 0.34 : v > 0.86 ? 0.16 : 0; }, topO = (x: number, z: number) => H - (lod ? 0 : bite(x, z)), topI = (x: number, z: number) => H - (lod ? 0 : bite(x, z) * 0.5); let off = 0;
  const wear = (s: number, y: number, t: number) => 0.24 + 0.4 * Math.exp(-Math.max(0, t) / 0.3) + 0.75 * (noise2((s + off) / 3.4, y / 1.7, 13) - 0.44) + 0.28 * Math.max(0, 1 - y / 0.8), long = o.map((p, i) => dist(p, o[(i + 1) % o.length])), short = long.reduce((m, l, i) => (l > 14 && l < (long[m] > 14 ? long[m] : 1e9) ? i : m), 0);
  for (let i = 0; i < o.length; i++) { const s = sideOf(o, i), q = sideOf(inn, i, false), ln = dist(s.a, s.b), gm = g((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2), open: Opening[] = i === short ? [{ s0: ln / 2 - 0.85, s1: ln / 2 + 0.85, y0: gm - 0.1, y1: gm + 2.05, deep: 0.34, fill: 'boards' }] : [];
    const f = { base: low, cell: lod ? 1.6 : 0.62, rough: lod ? 0 : 0.045, wear, bands: lod ? [] : [gm + 1.15], off }; face(k, { ...s, ...f, top: topO, open }); face(k, { ...q, ...f, cell: lod ? 3 : 1.2, top: topI, off: off + 60, ao: 0.75 }); off += ln;
    if (!lod) { const n = Math.floor(ln / 5.2); for (let j = 1; j < n; j++) { const t = (ln * j) / n; if (open.length && Math.abs(t - ln / 2) < 1.7) continue; const x = s.a[0] + ((s.b[0] - s.a[0]) * t) / ln, z = s.a[1] + ((s.b[1] - s.a[1]) * t) / ln; k.skin = { a: L.rubble, b: L.lime, w: 0.3, c: SAND, ao: 0.95 }; k.topY = H - 0.3; k.bar([x + s.n[0] * 0.04, g(x, z) - 0.4, z + s.n[1] * 0.04], [x + s.n[0] * 0.04, H - 0.32, z + s.n[1] * 0.04], 0.62, 0.2, [s.n[0], 0, s.n[1]], true, 0.02); k.topY = null; } // flat pilasters
      for (let d = 0.6; d < ln; d += 0.8 + 2.2 * r()) { const x = s.a[0] + ((s.b[0] - s.a[0]) * d) / ln + s.n[0] * 0.1, z = s.a[1] + ((s.b[1] - s.a[1]) * d) / ln + s.n[1] * 0.1; if (r() < 0.4) { const w = 0.08 + 0.12 * r(); k.skin = { a: L.rubble, b: L.lime, w: 0.7, c: LIME, ao: 0.85 }; k.stone([x, g(x, z) + w * 0.2, z], w * 1.4, w, w, r() * 3, r); } else tuft(k, x, g(x, z), z, 0.2 + 0.25 * r(), r); } } }
  brokenTop(k, o, inn, topO, topI, lod ? 3 : 0.62, 0, r, 0.16, { a: L.brick, b: L.lime, w: 0.34, c: scale(LIME, 0.56), ao: 1 }, lod ? 0 : 0.16);
  if (!lod) quoins(k, o, (x, z) => topO(x, z) - 0.06, (x, z) => g(x, z) - 0.2, r);
  if (b.core) { const c = loc(b.core as P2[]), eave = b.h * 0.62, wc = (s: number, y: number) => 0.2 + 0.75 * (noise2(s / 3.8, y / 2, 14) - 0.42) + 0.2 * Math.max(0, 1 - y); let of = 200;
    for (let i = 0; i < c.length; i++) { const s = sideOf(c, i), ln = dist(s.a, s.b), tx = (s.b[0] - s.a[0]) / ln, tz = (s.b[1] - s.a[1]) / ln, open: Opening[] = [], n = Math.floor(ln / 4.2), buttr = ln > 20;
      if (buttr && !lod) for (let j = 1; j < n - 1; j++) open.push({ s0: (j + 0.5) * 4.2 - 0.16, s1: (j + 0.5) * 4.2 + 0.16, y0: 2.75, y1: 3.4, deep: 0.35, fill: 'dark', frame: false });
      face(k, { ...s, top: () => eave, base: low, cell: lod ? 5 : 1.1, rough: lod ? 0 : 0.03, wear: wc, open, off: of }); of += ln;
      if (buttr) for (let j = 1; j < n; j++) { const x = s.a[0] + tx * 4.2 * j, z = s.a[1] + tz * 4.2 * j, bot = low(x, z), y = eave - 0.75, w = 0.45, P = (u: number, d: number, yy: number): V3 => [x + tx * u + s.n[0] * d, yy, z + tz * u + s.n[1] * d]; k.skin = { a: L.rubble, b: L.lime, w: 0.3, c: LIME, ao: 0.95 }; k.topY = y; // battered, with a sloping head
        k.quad([P(-w, 1.12, bot), P(w, 1.12, bot), P(w, 0.92, y - 0.7), P(-w, 0.92, y - 0.7)]); k.quad([P(w, 1.12, bot), P(w, 0, bot), P(w, 0, y), P(w, 0.92, y - 0.7)]); k.quad([P(-w, 0, bot), P(-w, 1.12, bot), P(-w, 0.92, y - 0.7), P(-w, 0, y)]); k.skin = { a: L.brick, b: L.lime, w: 0.45, c: scale(LIME, 0.72) }; k.quad([P(-w, 0.92, y - 0.7), P(w, 0.92, y - 0.7), P(w, 0, y), P(-w, 0, y)]); k.topY = null; } }
    // roof: brick and lime over the vault, a cornice under it, gable ends, a rounded ridge
    const l0 = dist(c[0], c[1]), l1 = dist(c[1], c[2]), q = l0 >= l1 ? [c[1], c[2], c[3], c[0]] : [c[0], c[1], c[2], c[3]], m1: P2 = [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2], m2: P2 = [(q[2][0] + q[3][0]) / 2, (q[2][1] + q[3][1]) / 2], top = b.h, ov = 0.22, ax = norm([m2[0] - m1[0], 0, m2[1] - m1[1]]), len = dist(m1, m2), seg = lod ? 1 : 22, hw = dist(q[0], q[1]) / 2;
    for (const e of [q[0], q[1]]) { const out = norm([e[0] - m1[0], 0, e[1] - m1[1]]), P = (t: number, d: number, y: number): V3 => [m1[0] + ax[0] * (len * t - ov * (1 - 2 * t)) + out[0] * d, y, m1[1] + ax[2] * (len * t - ov * (1 - 2 * t)) + out[2] * d], rev = ax[0] * out[2] - ax[2] * out[0] < 0; // walk so the slope faces up
      for (let i = 0; i < seg; i++) for (let j = 0; j < (lod ? 1 : 4); j++) { const m = lod ? 1 : 4, Y = (t: number, f: number) => top - (top - eave - 0.1) * f + (lod ? 0 : 0.05 * (noise2(t * len / 2.2, f * 3 + (rev ? 9 : 0), 15) - 0.5)), D = (f: number) => f * (hw + ov), t0 = i / seg, t1 = (i + 1) / seg, f0 = j / m, f1 = (j + 1) / m, p: [V3, V3, V3, V3] = [P(t0, D(f1), Y(t0, f1)), P(t1, D(f1), Y(t1, f1)), P(t1, D(f0), Y(t1, f0)), P(t0, D(f0), Y(t0, f0))], u = [t0 * len, -D(f1), t1 * len, -D(f1), t1 * len, -D(f0), t0 * len, -D(f0)], ws = [[t0, f1], [t1, f1], [t1, f0], [t0, f0]].map(([t, f]) => 0.16 + 1.1 * (noise2(t * len / 3.6, f * 3 + (rev ? 20 : 0), 16) - 0.45)), dirt = 0.36 + 0.24 * noise2(t0 * len / 4.1, f0 * 2.5 + (rev ? 40 : 0), 18); k.skin = { a: L.brick, b: L.lime, w: 0.4, c: lod ? scale(LIME, 0.48) : [LIME[0] * dirt, LIME[1] * dirt, LIME[2] * dirt * 0.95] }; k.topY = top; if (!rev) k.quad(p, u, ws); else k.quad([p[1], p[0], p[3], p[2]], [u[2], u[3], u[0], u[1], u[6], u[7], u[4], u[5]], [ws[1], ws[0], ws[3], ws[2]]); }
      k.topY = null; k.skin = { a: L.brick, b: L.lime, w: 0.3, c: SAND, ao: 0.8 }; k.bar(P(0, hw + 0.1, eave - 0.02), P(1, hw + 0.1, eave - 0.02), 0.24, 0.24); if (!lod) k.bar(P(0, hw + 0.04, eave - 0.2), P(1, hw + 0.04, eave - 0.2), 0.12, 0.12); }
    for (const [u, v, s] of [[q[0], q[1], -1], [q[2], q[3], 1]] as const) { const R: V3 = add([(u[0] + v[0]) / 2, top - 0.04, (u[1] + v[1]) / 2], ax, s * 0.02); k.skin = { a: L.rubble, b: L.lime, w: 0.35, c: LIME }; k.tri([u[0], eave - 0.02, u[1]], [v[0], eave - 0.02, v[1]], R); k.tri([v[0], eave - 0.02, v[1]], [u[0], eave - 0.02, u[1]], R); if (!lod) for (const e of [u, v]) k.bar(add([e[0], eave + 0.02, e[1]], ax, s * 0.1), add(R, ax, s * 0.1), 0.22, 0.16, [0, 1, 0]); }
    if (!lod) { k.skin = { a: L.brick, b: L.lime, w: 0.35, c: scale(LIME, 0.7) }; k.bar(add([m1[0], top + 0.02, m1[1]], ax, -ov), add([m2[0], top + 0.02, m2[1]], ax, ov), 0.3, 0.16, [0, 1, 0], true, 0.05); } }
  return { kit: k, cx, cy, y: base, reach: Math.max(...o.map((p) => Math.hypot(p[0], p[1]))) };
}

/** The bay battery: a solid gun platform with a rolled cordon and a coping of big stones (its deck keeps the aerial photo). */
export function batteryKit(b: OsmBlock, S: number, gh: (x: number, y: number) => number, lod: number): RuinOut {
  const { cx, cy, base, loc, g } = local(b, S, gh), o = loc(b.poly as P2[]), r = rng(b.id % 7919), k = new Kit(b.id % 7919 + lod), H = b.h, low = (x: number, z: number) => Math.min(g(x, z), 0) - 0.6; k.ground = g; let off = 0;
  const wear = (s: number, y: number, t: number) => 0.5 + 0.3 * Math.exp(-Math.max(0, t) / 0.3) + 0.8 * (noise2((s + off) / 3.1, y / 1.5, 17) - 0.45) + 0.2 * Math.max(0, 1 - y / 0.8);
  for (let i = 0; i < o.length; i++) { const s = sideOf(o, i), ln = dist(s.a, s.b), t = norm([s.b[0] - s.a[0], 0, s.b[1] - s.a[1]]), nn: V3 = [s.n[0], 0, s.n[1]]; face(k, { ...s, top: () => H, base: low, cell: lod ? 2.4 : 0.6, rough: lod ? 0 : 0.05, wear, bands: lod ? [] : [1.1], off, coat: SAND }); off += ln;
    k.skin = { a: L.rubble, b: L.lime, w: 0.4, c: SAND }; const rows = lod ? 1 : 5, R0 = 0.13; // half-round cordon
    for (let j = 0; j < rows; j++) { const p = (q: number): [number, number] => { const a = -Math.PI / 2 + (Math.PI * q) / rows; return [Math.cos(a) * R0, H - 0.42 + Math.sin(a) * R0]; }, [d0, y0] = p(j), [d1, y1] = p(j + 1), at = (e: P2, d: number, y: number): V3 => [e[0] + nn[0] * d, y, e[1] + nn[2] * d]; k.quad([at(s.a, d0, y0), at(s.b, d0, y0), at(s.b, d1, y1), at(s.a, d1, y1)]); }
    for (let d = 0; d < ln - 0.05; ) { const w = lod ? ln : Math.min(ln - d, 0.8 + 0.6 * r()), p: V3 = add(add([s.a[0], H + 0.03 + (lod ? 0 : 0.05 * r()), s.a[1]], t, d + 0.008), nn, -0.22 + (lod ? 0 : 0.03 * r())); if (lod || r() > 0.07) { k.skin = { a: L.rubble, b: L.lime, w: 0.35 + 0.3 * r(), c: scale(SAND, 0.9 + 0.2 * r()) }; k.bar(p, add(p, t, w - 0.016), 0.56, 0.22, [0, 1, 0], true, lod ? 0 : 0.025); } else tuft(k, p[0], H, p[2], 0.3, r); d += w; }
    if (!lod) for (let d = 0.5; d < ln; d += 0.7 + 2 * r()) { const x = s.a[0] + t[0] * d + nn[0] * 0.12, z = s.a[1] + t[2] * d + nn[2] * 0.12, y = g(x, z); if (y > H - 0.3) continue; if (r() < 0.5) { const w = 0.1 + 0.16 * r(); k.skin = { a: L.rubble, b: L.lime, w: 0.8, c: LIME, ao: 0.85 }; k.stone([x, y + w * 0.2, z], w * 1.4, w, w, r() * 3, r); } else tuft(k, x, y, z, 0.2 + 0.3 * r(), r); } }
  return { kit: k, cx, cy, y: base, reach: Math.max(...o.map((p) => Math.hypot(p[0], p[1]))) };
}

/** A closed hall under a pavilion roof (no map has one right now): plastered walls on the `core` outline with shuttered windows and a door. */
export function hallWalls(k: Kit, b: OsmBlock, S: number, p: { cx: number; cy: number; ux: number; uz: number }, lod: number) {
  if (!b.core) return; const c = (b.core as P2[]).map(([x, y]): P2 => { const a = (x - p.cx) * S, d = (y - p.cy) * S; return [a * p.ux + d * p.uz, -a * p.uz + d * p.ux]; }), g = k.ground ?? (() => 0); let off = 0;
  for (let i = 0; i < c.length; i++) { const s = sideOf(c, i), ln = dist(s.a, s.b), n = Math.floor(ln / 2.8), gm = g((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2), open: Opening[] = []; for (let j = 0; j < n; j++) { const m = ((j + 0.5) * ln) / n, d = !i && j === n >> 1; open.push({ s0: m - (d ? 0.6 : 0.55), s1: m + (d ? 0.6 : 0.55), y0: gm + (d ? 0 : 0.95), y1: gm + 2.1, deep: 0.16, fill: 'boards' }); }
    face(k, { ...s, top: () => b.h, base: (x, z) => g(x, z) - 0.4, cell: lod ? 2 : 0.8, rough: 0, wear: (_s, y) => 0.16 + 0.2 * Math.max(0, 1 - y), open, off, body: L.concrete, coat: lin(0xe9dfc6) }); off += ln; }
}
