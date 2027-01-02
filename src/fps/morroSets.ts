// What stands on El Morro's decks in the photos and was missing (Jan 2027): the scalloped gun wall with its brick rim and the rusty traversing
// rails beside the lighthouse, the low concrete walls round it, the round platform with steps and grey railings at the point, big brick
// gun circles, and the yellow breastwork along the plaza. Positions are traced off the aerial, moved onto the lidar like morroPlan's.
import * as THREE from 'three';
import { FORT, fortH, type FortGrid } from './morro3d';
import { Merge, RAMP, slab, tex, weathered } from './morro93';
import { POINT, rampart } from './morroPlan';
import { oldCoat } from './plaster';
import { FARO, faro } from './faro';

type P2 = [number, number];
const MPP = 0.125, C = FORT.cols, R = FORT.rows, ST = FORT.step;
const arc = (c: P2, r: number, a0: number, a1: number, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + (n ? ((a1 - a0) * i) / n : 0)) * Math.PI) / 180; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; });
/** Walls that stand on a deck: middle line (map px), thickness and height (m), brick rim on top or not. Degrees run clockwise on the map from +x. */
const WALLS: { pts: P2[]; t: number; h: number; rim: boolean; plain?: boolean }[] = [
  // the gun wall west of the lighthouse: a straight piece, the round pocket, a tail
  { pts: [[2046, 2074], [2104, 2068], ...arc([2141, 2051], 33, 148, 20, 12), [2184, 2092]], t: 0.95, h: 1.08, rim: true },
  // thin concrete walls in front of the lighthouse's door (photos 6 and 8)
  { pts: [[2276, 1966], [2262, 1982], [2249, 2009]], t: 0.34, h: 1.95, rim: false, plain: true }, { pts: [[2249, 2009], [2237, 2009], [2226, 2042]], t: 0.42, h: 1.95, rim: false, plain: true },
  // the wall down the ramp beside the lighthouse (photo 7); its pinnacle stands at the upper end
  { pts: [[2250, 2083], [2310, 2088], [2372, 2092]], t: 0.55, h: 1.0, rim: false },
];
/** Traversing rails: pivot at the wall (map px), the way the gun looks (degrees), radii (m). */
const RAILS: { at: P2; look: number; r: number[] }[] = [{ at: [2100, 2130], look: 90, r: [1.5, 3.1, 4.5] }, { at: [2160, 2130], look: 90, r: [1.5, 3.1, 4.5] }, { at: [2352, 2262], look: 100, r: [2, 3.6] }];
/** Whole brick circles in the paving. */
const CIRCLES: { at: P2; r: number[] }[] = [{ at: [3215, 1846], r: [5.3, 4.2, 2.9] }, { at: [2551, 2110], r: [4.4, 3.3] }];

function each(x0: number, y0: number, x1: number, y1: number, fn: (k: number, x: number, y: number) => void) {
  const i0 = Math.max(0, Math.ceil((Math.min(x0, x1) - FORT.x0) / ST)), i1 = Math.min(C - 1, Math.floor((Math.max(x0, x1) - FORT.x0) / ST)), j0 = Math.max(0, Math.ceil((Math.min(y0, y1) - FORT.y0) / ST)), j1 = Math.min(R - 1, Math.floor((Math.max(y0, y1) - FORT.y0) / ST));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * C + i, FORT.x0 + i * ST, FORT.y0 + j * ST);
}
const dist = (x: number, y: number, a: P2, b: P2) => { const ex = b[0] - a[0], ey = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1))); return Math.hypot(x - a[0] - ex * t, y - a[1] - ey * t); };

/** Build them; `f` must already hold the battlements (heights one walks on are raised here under the walls and the platform). */
export function morroSets(f: FortGrid & { sets?: boolean; vis?: Float32Array }, S: number, low: boolean): { group: THREE.Group; faro: THREE.Group; light: number } {
  const g = new THREE.Group(); g.name = 'morro_sets'; const mg = new Merge(), h = f.h, was = h.slice(), W = (v: number) => v * S;
  const at = (x: number, y: number) => fortH({ h: was } as FortGrid, x, y) ?? 0;
  const brick = new THREE.MeshStandardMaterial({ map: tex('mr_brick'), color: 0x9a7a62, roughness: 0.95 }), concrete = weathered(0x9a9f99, tex('mr_plaster'), 0.5, 0.2);
  const grey = oldCoat('concrete', [0, 41.98, 1, 41.98]), red = new THREE.MeshStandardMaterial({ map: tex('mr_plaster'), color: 0x7c3a2e, roughness: 0.9 });
  const rust = new THREE.MeshStandardMaterial({ map: tex('mr_earth'), color: new THREE.Color().setRGB(0.5, 0.42, 0.4), roughness: 0.9, metalness: 0.2 }), rail = new THREE.MeshStandardMaterial({ color: 0x6f7b84, roughness: 0.55, metalness: 0.35 }), floor = new THREE.MeshStandardMaterial({ map: tex('mr_deck'), color: 0xb9b2a5, roughness: 0.96 });
  // the paving by the lighthouse lies flat (the scan smeared the walls and the old lamp house into a mound and a hollow)
  if (!f.sets) each(2160, 1955, 2276, 2062, (k, x, y) => { const e = Math.min(1, Math.max(0, (x - 2160) / 18)) * Math.min(1, Math.max(0, (2276 - x) / 10)) * Math.min(1, Math.max(0, (2062 - y) / 26)) * Math.min(1, (y - 1950) / 14), to = h[k] + (41.98 - h[k]) * e; if (Math.abs(h[k] - 41.98) > 1.3) return; h[k] = was[k] = to; if (f.vis) f.vis[k] = to; });
  { const P = arc([2255, 1996], 15, 118, 298, 14).map(([x, y]): P2 => [2255 + (x - 2255) * 0.82, 1996 + (y - 1996) * 0.95]), pos: number[] = [], uv: number[] = []; // the red floor in the wall's recess
    for (let i = 1; i < P.length; i++) for (const q of [[2255, 1996] as P2, P[i], P[i - 1]]) { pos.push(W(q[0]), 42.03, W(q[1])); uv.push(W(q[0]), W(q[1])); }
    const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g0.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g0.computeVertexNormals(); if (g0.attributes.normal.getY(0) < 0) { const q = g0.attributes.position; for (let i = 0; i < q.count; i += 3) { const a = [q.getX(i + 1), q.getY(i + 1), q.getZ(i + 1)]; q.setXYZ(i + 1, q.getX(i + 2), q.getY(i + 2), q.getZ(i + 2)); q.setXYZ(i + 2, a[0], a[1], a[2]); } g0.computeVertexNormals(); } mg.add(g0, red, 2.4); }
  for (const w of WALLS) {
    for (let i = 1; i < w.pts.length; i++) {
      const a = w.pts[i - 1], b = w.pts[i], ha = at(...a), hb = at(...b), m = w.plain ? grey : rampart(), p: P2 = [W(a[0]), W(a[1])], q: P2 = [W(b[0]), W(b[1])], t = w.t / 2;
      if (w.plain) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), ex = ((q[0] - p[0]) / L) * t * 0.98, ey = ((q[1] - p[1]) / L) * t * 0.98; if (i > 1) { p[0] -= ex; p[1] -= ey; } if (i < w.pts.length - 1) { q[0] += ex; q[1] += ey; } } // square corners
      mg.add(slab(p, q, -t, t, ha - 0.5, ha + w.h, hb - 0.5, hb + w.h), m, 2.4);
      if (w.rim) { mg.add(slab(p, q, -t - 0.05, -t + 0.3, ha + w.h, ha + w.h + 0.1, hb + w.h, hb + w.h + 0.1), brick, 1); mg.add(slab(p, q, -t + 0.3, t, ha + w.h, ha + w.h + 0.06, hb + w.h, hb + w.h + 0.06), m, 2.4); }
      if (i < w.pts.length - 1 && !w.plain) mg.add(new THREE.CylinderGeometry(t, t, w.h + 0.5, 10).translate(q[0], hb + (w.h - 0.5) / 2, q[1]), m, 2.4);
      if (!f.sets) each(Math.min(a[0], b[0]) - 8, Math.min(a[1], b[1]) - 8, Math.max(a[0], b[0]) + 8, Math.max(a[1], b[1]) + 8, (k, x, y) => { if (dist(x, y, a, b) * MPP <= Math.max(0.3, t)) h[k] = Math.max(h[k], was[k] + w.h); });
    }
  }
  { const c = WALLS[0], m: P2 = [2141, 2051]; void c; mg.add(new THREE.CylinderGeometry(3.7, 3.7, 0.05, 32).translate(W(m[0]), at(...m) + 0.02, W(m[1])), floor, 2.2); } // the pocket's own grey floor
  { const [px, py]: P2 = [2246, 2082], y = at(px + 4, py - 6), x = W(px), z = W(py); // the stepped pinnacle
    for (const [w, y0, y1] of [[1.15, -1.5, 1.25], [1.4, 1.25, 1.42], [1.2, 1.42, 1.56], [0.98, 1.56, 1.7], [0.74, 1.7, 1.86], [0.5, 1.86, 2.02]]) mg.add(new THREE.BoxGeometry(w, y1 - y0, w).translate(x, y + (y0 + y1) / 2, z), rampart(), 2.4);
    mg.add(new THREE.ConeGeometry(0.34, 0.42, 4).rotateY(Math.PI / 4).translate(x, y + 2.2, z), concrete, 2.4);
    if (!f.sets) each(px - 8, py - 8, px + 8, py + 8, (k, a, b) => { if (Math.max(Math.abs(a - px), Math.abs(b - py)) * MPP <= 0.7) h[k] = Math.max(h[k], y + 1.5); }); }
  const ring = (c: P2, r: number, w: number, hgt: number, a0: number, a1: number, m: THREE.Material, uv: number) => { // a flat band laid in the paving, following it
    const n = Math.max(8, Math.round(((a1 - a0) / 360) * r * 9)), A = arc(c, (r - w / 2) / MPP, a0, a1, n), B = arc(c, (r + w / 2) / MPP, a0, a1, n);
    for (let i = 0; i < n; i++) { const y0 = at(...A[i]), y1 = at(...A[i + 1]); if (Math.abs(y0 - at(...c)) > 0.45 || Math.abs(y1 - y0) > 0.2) continue; const mid = (P: P2[], k: number): P2 => [W(P[k][0]), W(P[k][1])], p = mid(A, i), q = mid(A, i + 1), p2 = mid(B, i), q2 = mid(B, i + 1);
      const v = [[p[0], y0 + hgt, p[1]], [q[0], y1 + hgt, q[1]], [q2[0], y1 + hgt, q2[1]], [p2[0], y0 + hgt, p2[1]]], pos = [v[0], v[1], v[2], v[0], v[2], v[3]].flat(), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
      if (geo.attributes.normal.getY(0) < 0) { const P = geo.attributes.position; for (let t = 0; t < 6; t += 3) { const x = [P.getX(t + 1), P.getY(t + 1), P.getZ(t + 1)]; P.setXYZ(t + 1, P.getX(t + 2), P.getY(t + 2), P.getZ(t + 2)); P.setXYZ(t + 2, x[0], x[1], x[2]); } geo.computeVertexNormals(); }
      mg.add(geo, m, uv);
      if (hgt > 0.04) for (const [u, z] of [[p, q], [q2, p2]] as [P2, P2][]) mg.add(slab(u, z, -0.008, 0.008, y0 - 0.05, y0 + hgt, y1 - 0.05, y1 + hgt), m, uv); } };
  for (const q of RAILS) { q.r.forEach((r) => { ring(q.at, r, 0.5, 0.025, q.look + 98, q.look + 262, floor, 1.4); ring(q.at, r, 0.19, 0.075, q.look + 98, q.look + 262, rust, 1.3); }); mg.add(new THREE.CylinderGeometry(0.1, 0.12, 0.5, 8).translate(W(q.at[0]), at(...q.at) + 0.22, W(q.at[1])), rust, 1.3); }
  for (const q of CIRCLES) for (const r of q.r) ring(q.at, r, 0.42, 0.022, 0, 360, brick, 0.9);

  // ---- the point: a round platform, steps up to it, railings round it and along the raised terrace
  { const [cx, cy] = POINT.c, r = POINT.r, top = POINT.h, x = W(cx), z = W(cy), lo = 22.9;
    mg.add(new THREE.CylinderGeometry(r, r + 0.1, top - lo + 0.6, 40).translate(x, (top + lo - 0.6) / 2, z), concrete, 2.4); mg.add(new THREE.CylinderGeometry(r + 0.12, r + 0.12, 0.16, 40).translate(x, top - 0.04, z), floor, 2.2);
    const flights: number[] = [205, 285], n = 9, run = 3.1, wd = 0.85; // degrees on the map; the flights go down onto the gun deck
    for (const d of flights) { const u: P2 = [Math.cos((d * Math.PI) / 180), Math.sin((d * Math.PI) / 180)], end = at(cx + (u[0] * (r + run)) / MPP, cy + (u[1] * (r + run)) / MPP);
      for (let i = 0; i < n; i++) { const s0 = r - 0.1 + (run * i) / n, s1 = r - 0.1 + (run * (i + 1)) / n, y = top - ((top - end) * (i + 1)) / (n + 1); mg.add(slab([x + u[0] * s0, z + u[1] * s0], [x + u[0] * s1, z + u[1] * s1], -wd, wd, end - 0.4, y, end - 0.4, y), floor, 1.8); }
      for (const sx of [-1, 1]) { const p: P2 = [x + u[0] * r, z + u[1] * r], q: P2 = [x + u[0] * (r + run), z + u[1] * (r + run)]; for (const [y, t] of [[1, 0.03], [0.55, 0.018]]) mg.add(slab(p, q, sx * wd - t, sx * wd + t, top + y - t, top + y + t, end + y - t, end + y + t), rail, null); for (let i = 0; i <= 3; i++) { const k = i / 3; mg.add(new THREE.BoxGeometry(0.05, 1.05, 0.05).translate(p[0] + (q[0] - p[0]) * k - u[1] * sx * wd, top + (end - top) * k + 0.5, p[1] + (q[1] - p[1]) * k + u[0] * sx * wd), rail, null); } }
      if (!f.sets) each(cx - 70, cy - 70, cx + 70, cy + 70, (k, px, py) => { const s = ((px - cx) * u[0] + (py - cy) * u[1]) * MPP, l = Math.abs((px - cx) * -u[1] + (py - cy) * u[0]) * MPP; if (l <= wd + 0.05 && s > r - 0.3 && s < r + run + 0.2) h[k] = Math.max(Math.min(h[k], top), top - (top - end) * Math.max(0, Math.min(1, (s - r) / run))); }); }
    if (!f.sets) each(cx - 40, cy - 40, cx + 40, cy + 40, (k, px, py) => { if (Math.hypot(px - cx, py - cy) * MPP <= r) { h[k] = top; if (f.vis) f.vis[k] = Math.min(f.vis[k], top - 0.3); } });
    /** a railing along a line: two rails, posts, thin uprights */
    const fence = (P: P2[], y: (x: number, y: number) => number) => { for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) * MPP, ya = y(...a), yb = y(...b); if (Math.abs(ya - yb) > 0.5) continue; const p: P2 = [W(a[0]), W(a[1])], q: P2 = [W(b[0]), W(b[1])];
      for (const [v, t] of [[1.02, 0.03], [0.14, 0.02]]) mg.add(slab(p, q, -t, t, ya + v - t, ya + v + t, yb + v - t, yb + v + t), rail, null); mg.add(new THREE.BoxGeometry(0.06, 1.06, 0.06).translate(p[0], ya + 0.53, p[1]), rail, null);
      const n = low ? 0 : Math.floor(L / 0.17); for (let k = 1; k < n; k++) { const t = k / n; mg.add(new THREE.BoxGeometry(0.018, 0.88, 0.018).translate(p[0] + (q[0] - p[0]) * t, ya + (yb - ya) * t + 0.58, p[1] + (q[1] - p[1]) * t), rail, null); } } };
    const open = (d: number) => flights.some((q) => Math.abs(((d - q + 540) % 360) - 180) < 12.5); let part: P2[] = [];
    for (let d = 190; d <= 360; d += 5) { if (open(d)) { if (part.length > 1) fence(part, () => top); part = []; continue; } part.push(...arc(POINT.c, (r - 0.15) / MPP, d, d, 0)); } if (part.length > 1) fence(part, () => top);
  }
  // the main ramp's paving, kerbs and side steps are models: the drawn ground goes down under them, or it hides the steps (photo 4)
  if (!f.sets && f.vis) { const v = f.vis; each(2640, RAMP.y - 40, RAMP.x1 - 6, RAMP.y + 40, (k, _x, y) => { if (Math.abs(y - RAMP.y) * MPP <= RAMP.half + 0.2) v[k] = Math.min(v[k], h[k] - 0.45); }); }
  // ---- the lighthouse
  const [fx, fy] = FARO.at, base = at(fx - 12, fy - 20), lh = faro(low); lh.position.set(W(fx), base, W(fy)); lh.rotation.y = FARO.yaw; g.add(lh);
  if (!f.sets) { const s = Math.sin(FARO.yaw), c = Math.cos(FARO.yaw), a = FARO.a, e = FARO.e; // nobody walks through it: its roof is the height there
    each(fx - 60, fy - 60, fx + 60, fy + 60, (k, x, y) => { const dx = (x - fx) * MPP, dz = (y - fy) * MPP, lx = dx * c - dz * s, lz = dx * s + dz * c; if ((Math.abs(lx) < a && Math.abs(lz) < a) || (lx > -a - e && lx < 1.75 && lz > -a - e && lz < 1.55)) { h[k] = base + 9.6; if (f.vis) f.vis[k] = Math.min(f.vis[k], base); } }); }
  f.sets = true; g.userData.tris = mg.build(g, 'morro_sets'); return { group: g, faro: lh, light: base + FARO.light };
}
