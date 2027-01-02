// El Morro's true outline and its battlements (Jan 2027), after photos of the real fort and the NOAA aerial the map drapes.
// The 1 m lidar is a bare-earth scan: it kept the decks but shaved off the parapets and nibbled the bastions' sharp corners away, so the
// fort stood there like a broken cliff. RUNS holds the outer edges traced off the aerial, moved onto the lidar (the photo leans: what stands
// 42 m high lies about 48 px too far up in it). trueOutline() squares the heights up to those lines before the walls are traced;
// battlements() builds the thick parapets with their gun embrasures on top and raises the walkable heights under them.
import * as THREE from 'three';
import { FORT, fortH, type FortGrid } from './morro3d';
import { Merge, tex, weathered } from './morro93';
import { masonrySkin } from './masonry';
import { oldCoat } from './plaster';
import { OV_LAYOUTS } from '../overrun/data';
import { SALIENTS } from '../data/fieldworks';

type P2 = [number, number];
const MPP = 0.125, C = FORT.cols, R = FORT.rows, ST = FORT.step;
/** `pts` run clockwise on the map (the drop is on the left hand); `back` closes the mass behind them. `t` = parapet thickness (m), `gap` = metres from
 *  one embrasure to the next (0 = a plain breastwork), `deck` = the deck's height where the scan can't be asked (null = ask it). */
export interface Run { id: string; pts: P2[]; back: P2[]; t: number; gap: number; deck: number | null; plain?: number[] }
export const RUNS: Run[] = [
  { id: 'austria', pts: [[2334, 1392], [2128, 1392], [2034, 1077], [2236, 1020], [2255, 985], [2298, 958], [2400, 1057], [2500, 1083]], back: [[2500, 1300], [2400, 1392]], t: 5.6, gap: 5.6, deck: 42.05, plain: [5, 6] },
  { id: 'curtain-n', pts: [[2334, 1548], [2334, 1392]], back: [[2410, 1392], [2410, 1548]], t: 4.6, gap: 8.4, deck: 42.05 },
  { id: 'curtain-s', pts: [[2326, 1848], [2326, 1672]], back: [[2410, 1672], [2410, 1848]], t: 4.6, gap: 8.4, deck: 42.05 },
  { id: 'ochoa', pts: [[1964, 2146], [2092, 1850], [2326, 1848]], back: [[2410, 1900], [2215, 2050], [2215, 2146]], t: 5.6, gap: 5.6, deck: 42.0 },
  /* the low broad wall over the sea beside the gun rails */ { id: 'ochoa-s', pts: [[2215, 2146], [1964, 2146]], back: [[1990, 2085], [2215, 2050]], t: 1.9, gap: 0, deck: 41.85 },
  { id: 'mercado', pts: [[2668, 2120], [2440, 2262], [2322, 2304], [2215, 2146]], back: [[2240, 2092], [2655, 2050]], t: 4.6, gap: 6, deck: null },
  { id: 'barbara', pts: [[2590, 1106], [2700, 1130], [2748, 1215], [2792, 1350], [2850, 1368], [2905, 1322], [2958, 1475], [3000, 1515], [3125, 1600], [3190, 1640], [3343, 1655], [3408, 1755], [3412, 1862], [3255, 1890], [3000, 1940], [2955, 1955], [2850, 2093], [2805, 2100], [2700, 2058]],
    back: [[2690, 2005], [2780, 1965], [2880, 1870], [3165, 1810], [3165, 1765], [2990, 1690], [2860, 1640], [2850, 1560], [2700, 1400], [2600, 1240]], t: 4.4, gap: 4.6, deck: null, plain: [11, 12, 16, 17] },
];
/** The breastwork's height over the deck (m): low enough to hop onto, high enough to shoot over. */
export const CREST = 1.1;
/** The round gun platform at the point with its steps and railings (photo: the lower terrace from the ramp). */
export const POINT = { c: [3306, 1806] as P2, r: 4.3, h: 24.75 };

const inPoly = (x: number, y: number, P: P2[]) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) k = !k; return k; };
/** Closest spot on a run: distance (px), segment, place along it (0..1). */
function near(run: Run, x: number, y: number) {
  let d = 1e9, seg = 0, t = 0;
  for (let i = 1; i < run.pts.length; i++) { const [ax, ay] = run.pts[i - 1], ex = run.pts[i][0] - ax, ey = run.pts[i][1] - ay, u = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey))), q = Math.hypot(x - ax - ex * u, y - ay - ey * u); if (q < d) { d = q; seg = i - 1; t = u; } }
  return { d, seg, t };
}
const normal = (a: P2, b: P2): P2 => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; }; // outward
const median = (a: number[]) => { a.sort((p, q) => p - q); return a[a.length >> 1]; };

type Grid = FortGrid & { deckAt?: Map<string, number[]>; outline?: boolean };
/** Square the heights up to RUNS: full deck up to the line, the wall's foot right outside it. Once per loaded grid, before anything reads it. */
export function trueOutline(f: Grid): void {
  if (f.outline) return; f.outline = true; const h = f.h, was = h.slice(), deckAt = (f.deckAt = new Map());
  for (const run of RUNS) {
    const poly = [...run.pts, ...run.back];
    // the deck behind each corner of the run: the scan 6.5 to 11 m inside
    const D = run.pts.map(([x, y]) => { if (run.deck != null) return run.deck; const a: number[] = []; for (let r = -11; r <= 11; r += 0.5) for (let c = -11; c <= 11; c += 0.5) { const px = x + c / MPP, py = y + r / MPP; if (!inPoly(px, py, poly)) continue; const q = near(run, px, py).d * MPP; if (q < 6.5 || q > 9) continue; const v = fortH({ h: was } as FortGrid, px, py); if (v != null) a.push(v); } return a.length ? median(a) : NaN; });
    for (let i = 0; i < D.length; i++) if (Number.isNaN(D[i])) D[i] = D.find((v, k) => k > i && !Number.isNaN(v)) ?? D[i - 1];
    deckAt.set(run.id, D);
    const xs = run.pts.map((p) => p[0]), ys = run.pts.map((p) => p[1]), pad = 48, i0 = Math.max(0, Math.floor((Math.min(...xs) - pad - FORT.x0) / ST)), i1 = Math.min(C - 1, Math.ceil((Math.max(...xs) + pad - FORT.x0) / ST)), j0 = Math.max(0, Math.floor((Math.min(...ys) - pad - FORT.y0) / ST)), j1 = Math.min(R - 1, Math.ceil((Math.max(...ys) + pad - FORT.y0) / ST));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = FORT.x0 + i * ST, y = FORT.y0 + j * ST, q = near(run, x, y), m = q.d * MPP, k = j * C + i; if (m > 6) continue;
      const deck = D[q.seg] + (D[q.seg + 1] - D[q.seg]) * q.t;
      if (inPoly(x, y, poly)) { // the deck runs level to the edge; what was nibbled off is filled, the scan's blurred lips are planed down
        if (m <= run.t + 0.9) { h[k] = deck; f.cls[k] = 1; } else if (h[k] < deck - 0.35 && h[k] > deck - 4) h[k] = deck;
      } else if (m <= 2.6 && was[k] > deck - 3 - m * 2) { // crumbs of the deck outside the line
        let lo = was[k]; for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) { const jj = j + b, ii = i + a; if (jj < 0 || ii < 0 || jj >= R || ii >= C || inPoly(FORT.x0 + ii * ST, FORT.y0 + jj * ST, poly)) continue; const v = was[jj * C + ii]; if (v < lo) lo = v; }
        h[k] = lo;
      }
    }
  }
}

/** Where the embrasures sit on one stretch of a run: distances along it (m) and how wide each is inside (m). */
interface Slot { s: number; w: number; bug?: boolean }
function slots(run: Run, seg: number, L: number, c0: number, c1: number, bugs: P2[]): Slot[] { // c0, c1 = how much of either end the corners take
  const t = run.t, out: Slot[] = [], room = L - c0 - c1; if (run.gap && !run.plain?.includes(seg) && room > -1) { const n = Math.max(1, Math.round(room / run.gap) + 1); for (let i = 0; i < n; i++) out.push({ s: c0 + (n === 1 ? room / 2 : (room * i) / (n - 1)), w: 0.95 }); }
  // the hive climbs in over these spots (Hive Rounds): leave it an opening instead of a wall to get stuck on
  const a = run.pts[seg], b = run.pts[seg + 1], ux = (b[0] - a[0]) / (L / MPP), uy = (b[1] - a[1]) / (L / MPP), [nx, ny] = normal(a, b);
  for (const [x, y] of bugs) { const s = ((x - a[0]) * ux + (y - a[1]) * uy) * MPP, d = -((x - a[0]) * nx + (y - a[1]) * ny) * MPP; if (s < 1.4 || s > L - 1.4 || d < -3 || d > t + 1.5) continue;
    for (let i = out.length - 1; i >= 0; i--) if (Math.abs(out[i].s - s) < 4.8) out.splice(i, 1); out.push({ s, w: 4.6, bug: true }); }
  return out.sort((p, q) => p.s - q.s);
}
interface Block { /** the run it stands on */ run?: string;  /** inner edge a..b, outer edge a..b (map px) */ in0: P2; in1: P2; out0: P2; out1: P2; deck: number }
interface Gun { x: number; y: number; h: number; ca: number; sa: number }
/** Is this map point on a breastwork's foot? (no plants there) */
export const onParapet = (x: number, y: number) => RUNS.some((r) => near(r, x, y).d * MPP <= r.t + 0.5 && inPoly(x, y, [...r.pts, ...r.back]));
/** The parapets cut into blocks, and the gun places behind the embrasures (x, y at the foot of the breastwork). */
export function layout(f: Grid): { blocks: Block[]; guns: Gun[] } {
  const blocks: Block[] = [], guns: Gun[] = [], bugs: P2[] = OV_LAYOUTS.morro.spawns.bastion, foot: P2 = [2992, 1560]; // the foot of the main ramp: the way north round its wall stays open
  /** a corner with a sentry box: how far to keep off it along the wall (m), so its walk stays open */
  const keep = (p: P2, ux: number, uy: number) => { const q = SALIENTS.find((v) => Math.hypot(v.x - p[0], v.y - p[1]) < 12); return q ? 1.36 / Math.max(0.3, Math.abs(ux * q.sa - uy * q.ca)) : 0; };
  for (const run of RUNS) {
    const D = f.deckAt?.get(run.id) ?? run.pts.map(() => run.deck ?? 22.9), n = run.pts.length, T = run.t / MPP;
    // inner corners: where the inside edges of two stretches meet
    const inner = run.pts.map((p, i): P2 => {
      const a = i ? normal(run.pts[i - 1], p) : null, b = i < n - 1 ? normal(p, run.pts[i + 1]) : null; if (!a || !b) { const q = (a ?? b)!; return [p[0] - q[0] * T, p[1] - q[1] * T]; }
      const mx = a[0] + b[0], my = a[1] + b[1], k = 2 / Math.max(0.35, mx * mx + my * my); return [p[0] - mx * k * T, p[1] - my * k * T];
    });
    for (let i = 0; i < n - 1; i++) {
      const a = run.pts[i], b = run.pts[i + 1], ia = inner[i], ib = inner[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) * MPP, ux = (b[0] - a[0]) / (L / MPP), uy = (b[1] - a[1]) / (L / MPP), [nx, ny] = normal(a, b);
      const out = (s: number): P2 => [a[0] + (ux * s) / MPP, a[1] + (uy * s) / MPP], inn = (s: number): P2 => [a[0] + (ux * s) / MPP - nx * T, a[1] + (uy * s) / MPP - ny * T], deck = (s: number) => D[i] + ((D[i + 1] - D[i]) * s) / L;
      const along = (p: P2) => ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) * MPP, k0 = keep(a, ux, uy), k1 = keep(b, ux, uy), c0 = Math.max(1.9, along(ia) + 1.1, k0 + 1.5), c1 = Math.max(1.9, L - along(ib) + 1.1, k1 + 1.5), shift = (p: P2, m: number): P2 => [p[0] + (ux * m) / MPP, p[1] + (uy * m) / MPP];
      const S = slots(run, i, L, c0, c1, bugs), flare = Math.min(1.5, run.t * 0.3), add = (o0: P2, o1: P2, i0: P2, i1: P2, s: number) => [i0, i1, [(i0[0] + i1[0]) / 2, (i0[1] + i1[1]) / 2]].some((p) => Math.hypot(p[0] - foot[0], p[1] - foot[1]) * MPP < 3.4) ? 0 : blocks.push({ out0: o0, out1: o1, in0: i0, in1: i1, deck: deck(s), run: run.id });
      let o0 = shift(a, k0), i0 = shift(ia, k0), s0 = 0;
      for (const q of S) { const fl = q.bug ? 0.3 : flare; add(o0, out(q.s - q.w / 2 - fl), i0, inn(q.s - q.w / 2), (s0 + q.s) / 2); o0 = out(q.s + q.w / 2 + fl); i0 = inn(q.s + q.w / 2); s0 = q.s;
        if (!q.bug) { const g = inn(q.s); guns.push({ x: g[0] - nx * 2, y: g[1] - ny * 2, h: deck(q.s), ca: nx, sa: ny }); } }
      add(o0, shift(b, -k1), i0, shift(ib, -k1), (s0 + L) / 2);
    }
  }
  return { blocks, guns };
}

/** Stone of the breastworks: the walls' own, darker and blacker on top. */
let stone: THREE.Material | null = null;
export const rampart = () => (stone ??= masonrySkin(weathered(0xa89f90, tex('mr_coral'), 0.7, 0.3), { world: true, gain: 0.92 }));

/** One block: upright sides, the top falling outwards (so the guns can look down), everything in world metres. */
function blockGeo(b: Block, S: number, part: 'all' | 'out' | 'in' = 'all'): THREE.BufferGeometry {
  const V = (p: P2, y: number) => new THREE.Vector3(p[0] * S, y, p[1] * S), lo = b.deck - 0.5, hi = b.deck + CREST, ho = b.deck + CREST * 0.72;
  const a = V(b.in0, lo), c = V(b.in1, lo), d = V(b.out1, lo), e = V(b.out0, lo), A = V(b.in0, hi), Cc = V(b.in1, hi), Dd = V(b.out1, ho), E = V(b.out0, ho), mid = a.clone().add(c).add(d).add(e).multiplyScalar(0.25).setY(b.deck), pos: number[] = [];
  const quad = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, s: THREE.Vector3) => { const n = q.clone().sub(p).cross(r.clone().sub(p)), m = p.clone().add(r).multiplyScalar(0.5).sub(mid); if (n.dot(m) < 0) [q, s] = [s, q]; for (const v of [p, q, r, p, r, s]) pos.push(v.x, v.y, v.z); };
  if (part !== 'in') { quad(A, Cc, Dd, E); quad(d, e, E, Dd); } if (part !== 'out') { quad(a, c, Cc, A); quad(c, d, Dd, Cc); quad(e, a, A, E); } // the sides one sees from the deck are plastered
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}

/** Build the breastworks and lift the heights one walks on under them (f.vis, what is drawn of the scan, stays level with the deck).
 *  Call once the walls are traced and the sentry boxes' walks are cut. */
export function battlements(f: Grid & { crest?: boolean }, S: number): THREE.Group {
  const grp = new THREE.Group(); grp.name = 'battlements'; const { blocks } = layout(f), mg = new Merge(), h = f.h;
  for (const b of blocks) { if (b.run !== 'barbara') { mg.add(blockGeo(b, S), rampart(), 2.4); continue; } mg.add(blockGeo(b, S, 'out'), rampart(), 2.4); mg.add(blockGeo(b, S, 'in'), oldCoat('battery', [0, 22.85, 1, 22.85]), 2.4); }
  if (!f.crest) { f.crest = true;
    for (const b of blocks) { const P = [b.in0, b.in1, b.out1, b.out0], xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
      const [nx, ny] = normal(b.out0, b.out1), T = Math.abs((b.in0[0] - b.out0[0]) * nx + (b.in0[1] - b.out0[1]) * ny) || 1;
      for (let j = Math.max(0, Math.ceil((Math.min(...ys) - FORT.y0) / ST)); j <= Math.min(R - 1, Math.floor((Math.max(...ys) - FORT.y0) / ST)); j++) for (let i = Math.max(0, Math.ceil((Math.min(...xs) - FORT.x0) / ST)); i <= Math.min(C - 1, Math.floor((Math.max(...xs) - FORT.x0) / ST)); i++) {
        const x = FORT.x0 + i * ST, y = FORT.y0 + j * ST, k = j * C + i; if (!inPoly(x, y, P) || Math.abs(h[k] - b.deck) > 0.6) continue;
        const d = Math.max(0, Math.min(1, -((x - b.out0[0]) * nx + (y - b.out0[1]) * ny) / T)); h[k] = b.deck + CREST * (0.72 + 0.28 * d); } }
  }
  grp.userData.tris = mg.build(grp, 'battlement'); grp.userData.blocks = blocks.length; return grp;
}
