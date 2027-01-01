// t130b: El Morro's walls as real masonry faces. The 0.5 m lidar heightfield can't hold a flat battered wall (its faces come out
// wavy, like a cliff), so we trace the top edge of every tall masonry wall, straighten it the way the real walls run, and build
// clean faces from it: a slightly battered (sloped) stone face from the wall top down to the ground just outside the lidar face,
// and a raised half-round cordon ~2 m below the top — the scarp / cordon / parapet profile of the HABS PR-48 elevations
// (sheets 22-36). The Plaza de Armas and the lower court keep their own facades (morro93), so they are left out.
import * as THREE from 'three';
import { FORT, PLAZA, type FortGrid } from './morro3d';
import { ASHLAR_GLSL, masonrySkin } from './masonry';
import { groundTier } from './groundDetail';
import { COURT, RAMP, WIDE, CASEMATE, weathered, tex } from './morro93';

export const WALL_TUNE = {
  /** neighbourhood (m) for the local wall top / foot */
  radius: 5,
  /** minimum wall height (m) to rebuild */
  minH: 4.5,
  /** contour depth below the local top (m) where the face starts */
  level: 0.55,
  /** straightening tolerance (m) and shortest wall kept (m) */
  simplify: 1.0, minLen: 5,
  /** batter: outward offset of the foot per metre of height; face pushed out over the lidar by `skin` (m) */
  batter: 0.1, skin: 0.18,
  /** cordon: depth below the top (m), radius (m) */
  cordonDepth: 2.0, cordonR: 0.2,
  /** steep face: horizontal width as a fraction of the wall height (~80 deg, the real scarp batter) */
  faceW: 0.18,
};

type P2 = [number, number];
function inPoly(x: number, y: number, P: P2[]) {
  let inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside; }
  return inside;
}
function distSeg(p: P2, a: P2, b: P2) { const ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / L2)); return Math.hypot(p[0] - a[0] - ex * t, p[1] - a[1] - ey * t); }
/** Douglas-Peucker on a polyline (grid units). */
function simplify(pts: P2[], tol: number): P2[] {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st: [number, number][] = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop()!; let md = 0, mi = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b], L = Math.hypot(bx - ax, by - ay) || 1e-6;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L; if (d > md) { md = d; mi = i; } }
    if (md > tol && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

export interface WallStats { walls: number; metres: number; tris: number }

export function morroWalls(f: FortGrid & { sharpened?: boolean; vis?: Float32Array }, S: number): { group: THREE.Group; stats: WallStats } {
  const C = FORT.cols, R = FORT.rows, n = C * R, cell = FORT.step * S, T = WALL_TUNE;
  const h = f.h, rad = Math.max(1, Math.round(T.radius / cell));
  if (!f.sharpened) (f as { hBefore?: Float32Array }).hBefore = h.slice(); // for the reachability check (routes must survive the reshaping)
  // local max / min (separable)
  const mx = new Float32Array(n), mn = new Float32Array(n), a = new Float32Array(n), b = new Float32Array(n);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { let M = -1e9, m = 1e9; for (let d = -rad; d <= rad; d++) { const v = h[r * C + Math.max(0, Math.min(C - 1, c + d))]; if (v > M) M = v; if (v < m) m = v; } a[r * C + c] = M; b[r * C + c] = m; }
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { let M = -1e9, m = 1e9; for (let d = -rad; d <= rad; d++) { const q = Math.max(0, Math.min(R - 1, r + d)) * C + c; if (a[q] > M) M = a[q]; if (b[q] < m) m = b[q]; } mx[r * C + c] = M; mn[r * C + c] = m; }
  // masonry nearby (dilated 3 cells) and outside the plaza / lower court facades
  const mas = new Uint8Array(n);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (f.cls[r * C + c] >= 1) for (let dr = -3; dr <= 3; dr++) for (let dc = -3; dc <= 3; dc++) { const rr = r + dr, cc = c + dc; if (rr >= 0 && cc >= 0 && rr < R && cc < C) mas[rr * C + cc] = 1; }
  const px = (c: number) => FORT.x0 + c * FORT.step, py = (r: number) => FORT.y0 + r * FORT.step, PAD = 4 / S;
  const okCell = (c: number, r: number) => {
    const k = r * C + c; if (!mas[k] || mx[k] - mn[k] < T.minH) return false;
    const x = px(c), y = py(r);
    if (x > COURT.x0 - PAD && x < COURT.x1 + PAD && y > COURT.y0 - PAD && y < COURT.y1 + PAD) return false;
    if (x > RAMP.xa - 2 * PAD && x < RAMP.x1 + 2 * PAD && Math.abs(y - RAMP.y) < 3 * PAD) return false;
    if (x > WIDE.x0 - PAD && x < WIDE.x1 + PAD && y > WIDE.y0 - PAD && y < WIDE.y1 + PAD) return false;
    if (x > Math.min(CASEMATE[0], CASEMATE[2]) - PAD && x < Math.max(CASEMATE[0], CASEMATE[2]) + PAD && y > Math.min(CASEMATE[1], CASEMATE[3]) - PAD && y < Math.max(CASEMATE[1], CASEMATE[3]) + PAD) return false;
    // passages (stair / sally port) keep their shape: no wall tracing or reshaping next to them
    for (let i = 1; i < PASSAGES.ramp.pts.length; i++) if (distSeg([x, y], PASSAGES.ramp.pts[i - 1], PASSAGES.ramp.pts[i]) < (PASSAGES.ramp.half + 3) / S) return false;
    return !inPoly(x, y, PLAZA) && !PLAZA.some(([qx, qy]) => Math.hypot(qx - x, qy - y) < PAD);
  };
  const ok = new Uint8Array(n); for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) ok[r * C + c] = okCell(c, r) ? 1 : 0;
  const D = (c: number, r: number) => mx[r * C + c] - h[r * C + c];
  // marching squares on D at T.level -> segments (grid coords)
  const segs: [P2, P2][] = [], L = T.level;
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) {
    if (!(ok[r * C + c] && ok[r * C + c + 1] && ok[(r + 1) * C + c] && ok[(r + 1) * C + c + 1])) continue;
    const v0 = D(c, r), v1 = D(c + 1, r), v2 = D(c + 1, r + 1), v3 = D(c, r + 1);
    const idx = (v0 > L ? 1 : 0) | (v1 > L ? 2 : 0) | (v2 > L ? 4 : 0) | (v3 > L ? 8 : 0);
    if (idx === 0 || idx === 15) continue;
    const e = (k: number): P2 => { // edge crossing point
      const [ax, ay, va, bx, by, vb] = k === 0 ? [c, r, v0, c + 1, r, v1] : k === 1 ? [c + 1, r, v1, c + 1, r + 1, v2] : k === 2 ? [c, r + 1, v3, c + 1, r + 1, v2] : [c, r, v0, c, r + 1, v3];
      const t = (L - va) / ((vb - va) || 1e-6); return [ax + (bx - ax) * t, ay + (by - ay) * t];
    };
    const TAB: Record<number, [number, number][]> = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[0, 2]], 10: [[0, 1], [2, 3]], 11: [[1, 2]], 12: [[1, 3]], 13: [[0, 1]], 14: [[3, 0]] };
    for (const [p, q] of TAB[idx]) segs.push([e(p), e(q)]);
  }
  // join segments into polylines
  const key = (p: P2) => `${Math.round(p[0] * 64)},${Math.round(p[1] * 64)}`;
  const adj = new Map<string, number[]>(); segs.forEach((s, i) => { for (const p of s) { const k = key(p); (adj.get(k) ?? adj.set(k, []).get(k)!).push(i); } });
  const used = new Uint8Array(segs.length), lines: P2[][] = [];
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue; used[i] = 1;
    const line: P2[] = [segs[i][0], segs[i][1]];
    for (const dir of [1, -1]) { // grow both ends
      for (;;) {
        const end = dir === 1 ? line[line.length - 1] : line[0], nx = (adj.get(key(end)) ?? []).find((j) => !used[j]);
        if (nx == null) break; used[nx] = 1;
        const s = segs[nx], nxt = key(s[0]) === key(end) ? s[1] : s[0];
        if (dir === 1) line.push(nxt); else line.unshift(nxt);
      }
    }
    lines.push(line);
  }
  // bilinear samplers (grid coords)
  const bil = (A: Float32Array, x: number, y: number) => { const c = Math.max(0, Math.min(C - 1.001, x)), r = Math.max(0, Math.min(R - 1.001, y)), i = c | 0, j = r | 0, u = c - i, v = r - j; return (A[j * C + i] * (1 - u) + A[j * C + i + 1] * u) * (1 - v) + (A[(j + 1) * C + i] * (1 - u) + A[(j + 1) * C + i + 1] * u) * v; };
  const Dm = new Float32Array(n); for (let k = 0; k < n; k++) Dm[k] = mx[k] - h[k];
  // original slope (m per m) per cell, before any reshaping: ramps / stairs / passages are gentle and stay untouched
  const h0 = new Float32Array(n);
  for (let r = 1; r < R - 1; r++) for (let c = 1; c < C - 1; c++) { const k = r * C + c; h0[k] = Math.max(Math.abs(h[k + 1] - h[k - 1]), Math.abs(h[k + C] - h[k - C])) / (2 * cell); }
  // geometry
  const fpos: number[] = [], fuv: number[] = [], fidx: number[] = [], fud: number[] = [], cpos: number[] = [], cuv: number[] = [], cidx: number[] = [];
  const occluderQuads: number[] = [];
  let walls = 0, metres = 0; const dbg: number[][][] = [];
  const spans: { x: number; y: number; nx: number; ny: number; top: number; foot: number; reach: number }[][] = [];
  // t213: a flat stone coping along every rebuilt wall head. The straightened face stands up to a metre in front of the scan's half-metre steps:
  // from the deck you looked down a black slot between the two, behind a saw-toothed pale edge. The coping bridges it, level with the deck
  // (drawn only: walking still reads f.h).
  const run = groundTier() ? 0.8 : 2.4, rnd = (a: number, b: number) => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return q - Math.floor(q); };
  type Head = { x: number; y: number; nx: number; ny: number; top: number; foot: number };
  function coping(V: Head[]) {
    let u = 0;
    for (let i = 0; i < V.length - 1; i++) {
      const A = V[i], B = V[i + 1], len = Math.hypot(B.x - A.x, B.y - A.y) * cell, m = Math.max(1, Math.round(len / run)), u0 = u; u += len;
      if (A.top - A.foot < 3 || B.top - B.foot < 3) continue;
      const st = Array.from({ length: m + 1 }, (_, k) => {
        const t = k / m, x = A.x + (B.x - A.x) * t, y = A.y + (B.y - A.y) * t, nx = A.nx + (B.nx - A.nx) * t, ny = A.ny + (B.ny - A.ny) * t, top = A.top + (B.top - A.top) * t + 0.03;
        const hi: number[] = []; for (let d = 1; d <= 8; d++) hi.push(bil(h, x - (nx * d * 0.25) / cell, y - (ny * d * 0.25) / cell)); // every 25 cm inwards
        const lvl = Math.max(top, Math.min(top + 1.3, Math.max(hi[1], hi[2], hi[3]))); let w = hi.findIndex((v) => v > lvl - 0.14); w = w < 0 ? 0.5 : 0.25 * (w + 1);
        return { t, x, y, nx, ny, top, hi, lvl, w };
      });
      const w = Math.min(1.5, Math.max(...st.map((q) => q.w)) + 0.3), lv = st.map((q, k) => (st[Math.max(0, k - 1)].lvl + q.lvl * 2 + st[Math.min(m, k + 1)].lvl) / 4);
      const o = T.skin + 0.07;
      st.forEach((q, k) => {
        const at = (off: number, yy: number) => fpos.push(px(q.x) * S + q.nx * off, yy, py(q.y) * S + q.ny * off), along = (u0 + len * q.t) / 3.4, y1 = lv[k] + 0.05 + 0.02 * rnd(q.x, q.y), inn = q.hi[Math.min(7, Math.round(w / 0.25) - 1)], b0 = fpos.length / 3;
        at(o, Math.min(q.top, y1) - 0.2); at(o, y1); at(o, y1); at(-w, y1 - 0.02); at(-w, y1 - 0.02); at(-w, Math.min(inn, y1) - 0.15);
        fuv.push(along, (y1 - 0.25) / 3.4, along, y1 / 3.4, along, 0.02, along, 0.02 + (w + o) / 3.4, along, y1 / 3.4, along, (y1 - 0.3) / 3.4); fud.push(40, 0.4, 40, 0.1, 40, 2.2, 40, 2.2, 40, 0.3, 1, 0.6);
        if (k) for (const e of [0, 2, 4]) { const a = b0 - 6 + e, b = b0 + e; fidx.push(a, a + 1, b, a + 1, b + 1, b); }
      });
    }
  }
  const tol = T.simplify / cell, minL = T.minLen / cell;
  for (const raw of lines) {
    const pts = simplify(raw, tol); if (pts.length < 2) continue;
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (len < minL) continue;
    { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } if (Math.hypot(x1 - x0, y1 - y0) * cell < 6) continue; } // little loops (ramp ends, garita bases)
    // per vertex: outward normal (toward increasing D), top height, foot height
    const V = pts.map(([x, y], i) => {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(pts.length - 1, i + 1)];
      let tx = p1[0] - p0[0], ty = p1[1] - p0[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      let nx = -ty, ny = tx;
      // outward = downhill (the deck is behind the top edge, the foot in front)
      const g = bil(h, x + nx * 4, y + ny * 4) - bil(h, x - nx * 4, y - ny * 4); if (g > 0) { nx = -nx; ny = -ny; }
      const top = Math.max(bil(h, x - nx, y - ny), bil(h, x, y)); let foot = top;
      // walk down the face to the foot; stop once the ground climbs again (a ditch / the next wall)
      let fk = 1;
      for (let k = 1; k <= 22; k++) { const v = bil(h, x + nx * k, y + ny * k); if (v < foot) { foot = v; fk = k; } else if (v > foot + 1) break; }
      // where the scanned face actually reaches the ground (first sample within 0.4 m of the foot): the new face must reach that far out
      let reach = fk; for (let k = 1; k <= fk; k++) if (bil(h, x + nx * k, y + ny * k) < foot + 0.4) { reach = k; break; }
      return { x, y, nx, ny, top, foot, reach: reach * cell };
    });
    // reshape the heights in front of the straightened top line into a steep face; the old sloped skirt becomes ground at the foot.
    // Only steep cells change (slope > ~35 deg in the original lidar): ramps, stairs and gate passages keep their shape.
    if (!f.sharpened) for (let i = 0; i < V.length - 1; i++) {
      const A = V[i], B = V[i + 1]; if (A.top - A.foot < 3 || B.top - B.foot < 3) continue;
      const ex = B.x - A.x, ey = B.y - A.y, el = Math.hypot(ex, ey) || 1, nx = (A.nx + B.nx) / 2, ny = (A.ny + B.ny) / 2, nl = Math.hypot(nx, ny) || 1;
      const reach = Math.max(A.reach, B.reach) / cell + 1;
      const x0 = Math.floor(Math.min(A.x, B.x, A.x + nx / nl * reach, B.x + nx / nl * reach)) - 4, x1 = Math.ceil(Math.max(A.x, B.x, A.x + nx / nl * reach, B.x + nx / nl * reach)) + 4;
      const y0 = Math.floor(Math.min(A.y, B.y, A.y + ny / nl * reach, B.y + ny / nl * reach)) - 4, y1 = Math.ceil(Math.max(A.y, B.y, A.y + ny / nl * reach, B.y + ny / nl * reach)) + 4;
      for (let r = Math.max(0, y0); r <= Math.min(R - 1, y1); r++) for (let c = Math.max(0, x0); c <= Math.min(C - 1, x1); c++) {
        const t0 = ((c - A.x) * ex + (r - A.y) * ey) / (el * el), over = Math.min(0.35, 3 / el); if (t0 < -over || t0 > 1 + over) continue; const t = Math.max(0, Math.min(1, t0)); // run past the ends: no fins at corners
        const d = ((c - A.x) * nx + (r - A.y) * ny) / nl; if (d <= 0.3 || d > reach) continue;
        const top = A.top + (B.top - A.top) * t, foot = A.foot + (B.foot - A.foot) * t, w = Math.max(1, (T.faceW * (top - foot)) / cell);
        const nh = d <= w ? top - ((top - foot) * d) / w : foot, k = r * C + c;
        if (nh < h[k] && h0[k] > 0.7) h[k] = nh;
      }
    }
    if (!f.sharpened) spans.push(V.map((v) => ({ ...v }))); // t212
    for (const v of V) v.reach = Math.max(cell, T.faceW * (v.top - v.foot)); // the face now ends where the steep face does
    const base = fpos.length / 3, cbase = cpos.length / 3; let u = 0;
    V.forEach((v, i) => {
      if (i) u += Math.hypot(v.x - V[i - 1].x, v.y - V[i - 1].y) * cell;
      const wx = px(v.x) * S, wz = py(v.y) * S, sk = T.skin, bo = sk + v.reach;
      // face: top edge (just over the lidar top) and foot (sunk 1 m into the ground, battered outward)
      fpos.push(wx + v.nx * sk, v.top + 0.03, wz + v.ny * sk, wx + v.nx * bo, v.foot - 1.0, wz + v.ny * bo);
      fuv.push(u / 3.4, (v.top + 0.03) / 3.4, u / 3.4, (v.foot - 1.0) / 3.4); fud.push(v.top - v.foot, 0.2, -1, v.top - v.foot + 1.2); // t213: metres above the ground / below the wall head
      // cordon: half-round profile on the face, cordonDepth below the top (only if the wall is tall enough)
      const cy = v.top - T.cordonDepth, f = (v.top - cy) / Math.max(0.5, v.top - (v.foot - 1.0)), ox = sk + (bo - sk) * f;
      for (let k = 0; k <= 6; k++) { const t = (k / 6) * Math.PI - Math.PI / 2, rr = T.cordonR; cpos.push(wx + v.nx * (ox + Math.cos(t) * rr), cy + Math.sin(t) * rr, wz + v.ny * (ox + Math.cos(t) * rr)); cuv.push(u / 1.5, k / 6); }
    });
    for (let i = 0; i < V.length - 1; i++) {
      if (V[i].top - V[i].foot < 3 || V[i + 1].top - V[i + 1].foot < 3) continue; // stubby / misread spans: leave the lidar
      const a0 = base + i * 2; fidx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); occluderQuads.push(a0);
      if (V[i].top - V[i].foot > T.cordonDepth + 2.5 && V[i + 1].top - V[i + 1].foot > T.cordonDepth + 2.5)
        for (let k = 0; k < 6; k++) { const c0 = cbase + i * 7 + k, c1 = c0 + 7; cidx.push(c0, c1, c0 + 1, c0 + 1, c1, c1 + 1); }
    }
    coping(V);
    walls++; metres += len * cell; dbg.push(V.map((v) => [+v.x.toFixed(1), +v.y.toFixed(1), +v.nx.toFixed(2), +v.ny.toFixed(2), +v.top.toFixed(1), +v.foot.toFixed(1), +v.reach.toFixed(1)]));
  }
  // t212: what is DRAWN of the lidar behind a rebuilt face. The 0.5 m grid can't follow the face's slope, so its wall poked out through
  // the masonry in pale / dark shards. The drawn grid drops to the foot right behind the wall's top line, hidden by the face; walking,
  // shooting and the navmesh keep reading f.h (the sloped face).
  if (!f.sharpened) {
    const vis = (f.vis = h.slice()), sk = T.skin / cell;
    for (const V of spans) for (let i = 0; i < V.length - 1; i++) {
      const A = V[i], B = V[i + 1]; if (A.top - A.foot < 3 || B.top - B.foot < 3) continue;
      const ex = B.x - A.x, ey = B.y - A.y, L2 = ex * ex + ey * ey || 1, el = Math.sqrt(L2); let nx = -ey / el, ny = ex / el; if (nx * (A.nx + B.nx) + ny * (A.ny + B.ny) < 0) { nx = -nx; ny = -ny; }
      const fw = (v: typeof A) => Math.max(1, (T.faceW * (v.top - v.foot)) / cell), far = Math.max(fw(A), fw(B)) + 2;
      const xs = [A.x, B.x, A.x + A.nx * far, B.x + B.nx * far], ys = [A.y, B.y, A.y + A.ny * far, B.y + B.ny * far];
      for (let r = Math.max(0, Math.floor(Math.min(...ys)) - 1); r <= Math.min(R - 1, Math.ceil(Math.max(...ys)) + 1); r++) for (let c = Math.max(0, Math.floor(Math.min(...xs)) - 1); c <= Math.min(C - 1, Math.ceil(Math.max(...xs)) + 1); c++) {
        // the face between two corners is a skewed quad: at depth d its edge runs from A + nA d to B + nB d
        const d = (c - A.x) * nx + (r - A.y) * ny; if (d <= 0.3 || d > far) continue;
        const da = d / Math.max(0.3, A.nx * nx + A.ny * ny), db = d / Math.max(0.3, B.nx * nx + B.ny * ny), ta = ((A.nx * ex + A.ny * ey) * da) / L2, tb = 1 + ((B.nx * ex + B.ny * ey) * db) / L2;
        const t = (((c - A.x) * ex + (r - A.y) * ey) / L2 - ta) / Math.max(0.05, tb - ta); if (t < 0 || t > 1) continue;
        const k = r * C + c, foot = A.foot + (B.foot - A.foot) * t, w = fw(A) + (fw(B) - fw(A)) * t;
        if (Dm[k] <= T.level && h[k] > foot + 1 && mx[k] - h[k] <= T.level) continue; // a deck of its own (the inside of a corner)
        if (d < w + sk) { if (vis[k] > foot) vis[k] = foot; } else if (h0[k] > 0.7 && vis[k] > foot + 0.15) vis[k] = foot + 0.15;
      }
    }
  }
  f.sharpened = true;
  const group = new THREE.Group(); group.name = 'morro_walls'; group.userData.debug = dbg; group.userData.raw = lines.length;
  const mk = (pos: number[], uv: number[], idx: number[], mat: THREE.Material, name: string, ud?: number[]) => {
    if (!idx.length) return 0;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (ud) g.setAttribute('aUD', new THREE.Float32BufferAttribute(ud, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = m.receiveShadow = true; group.add(m); return idx.length / 3;
  };
  // stone: the scanned coral wall, greyed (reference photos) + weathered()'s world-space rain streaks and wash
  const stoneTex = tex('mr_coral'), face = weathered(0xd6cfbf, stoneTex, 0.5, 0.4, THREE.DoubleSide), cord = weathered(0xe4ddcf, stoneTex, 0.3, 0.2, THREE.DoubleSide);
  const grey = (m: THREE.MeshStandardMaterial, blocks: boolean) => { const prev = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + ASHLAR_GLSL)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= 0.52;') // t212: the shaded sides were almost white under the photo sky, next to the lidar walls (morro3d fortWall). Not envMapIntensity: three ignores it when the light comes from scene.environment
    .replace('#include <map_fragment>', `#include <map_fragment>
 { vec3 q = mix(diffuseColor.rgb, vec3(0.33, 0.30, 0.235) * diffuse, 0.42); q = mix(vec3(dot(q, vec3(0.2126, 0.7152, 0.0722))), q, 0.6); ${blocks ? 'vec2 bl = ashlar(vMapUv * 3.4, texture2D(map, vMapUv * 0.31).g * 1.6); q *= bl.x * (1.0 - 0.5 * bl.y) * vec3(1.03, 0.985, 0.92);' : ''} diffuseColor.rgb = q; }`); }; const k = m.customProgramCacheKey?.bind(m); m.customProgramCacheKey = () => (k ? k() : '') + 'greyb' + blocks; return m; }; // t212: coursed blocks, softer blotches
  const tris = mk(fpos, fuv, fidx, masonrySkin(grey(face, true)), 'morro_wall_faces', fud) + mk(cpos, cuv, cidx, masonrySkin(grey(cord, false), { world: true }), 'morro_cordon');
  const faceMesh = group.getObjectByName('morro_wall_faces');
  if (faceMesh) faceMesh.userData.occluderQuads = occluderQuads;
  return { group, stats: { walls, metres: Math.round(metres), tris } };
}

// ---------------------------------------------------------------- t130b real passages (zombies-map routes)
/** El Morro's real routes that the 2.5D lidar can't hold: the sally port (a vaulted tunnel under the land-front curtain, from the
 *  moat bridge — Calle del Morro, tools/osm/config.py 'the HQ gate' (2350, 1600) — into the Plaza de Armas) is cut through at
 *  floor level with stone arch portals at both mouths; the climb from the plaza up to the lighthouse bastion (the
 *  lidar has no climbable link: the recess south of the plaza dead-ends against the 42 m deck) is a stone stair-ramp along the
 *  recess's west wall (~0.75 rise per metre, a stair's slope). Map px. */
export const PASSAGES = {
  gate: { a: [2312, 1610] as P2, b: [2530, 1606] as P2, half: 1.6, floorA: 35.5, floorB: 35.6, arch: 4.2 },
  // stone stair-ramp along the west wall of the plaza's south recess, up onto the upper deck (lighthouse bastion side)
  // t209: the tunnel's vault: a stretch of the deck carries on over the cut (level with both sides, 42.1 m), so the north and south
  // decks are one again. It stops short of the Hive Rounds barricade at x 2420.
  roof: { x0: 2434, y0: 1591, x1: 2488, y1: 1629, h: 42.12 },
  ramp: { pts: [[2501, 1962], [2501, 1874]] as P2[], half: 1.4, from: 35.4, to: 42.1, flat: 0.6, mask: 41.6 },
};
/** t209: slits one cell (0.5 m) wide and deeper than a step: nobody fits in, but on foot they stopped you dead in the middle of a
 *  deck. Close them level with the lower side. (Runs once, before the passages are cut.) */
export function fillSlits(f: FortGrid): number {
  const C = FORT.cols, R = FORT.rows, h = f.h; let n = 0;
  for (let r = 1; r < R - 1; r++) for (let c = 1; c < C - 1; c++) {
    const k = r * C + c, x = Math.min(h[k - 1], h[k + 1]), y = Math.min(h[k - C], h[k + C]), t = Math.max(x, y);
    if (t - h[k] > 0.6 && Math.abs(x > y ? h[k - 1] - h[k + 1] : h[k - C] - h[k + C]) < 1.2) { h[k] = t; n++; }
  }
  return n;
}
export function morroPassages(f: FortGrid & { passages?: boolean }, S: number): THREE.Group {
  const C = FORT.cols, R = FORT.rows, h = f.h, grp = new THREE.Group(); grp.name = 'morro_passages';
  const toG = ([x, y]: P2): P2 => [(x - FORT.x0) / FORT.step, (y - FORT.y0) / FORT.step], m = 1 / (FORT.step * S); // grid cells per metre
  const segParam = (p: P2, a: P2, b: P2) => { const ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey || 1; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / L2)); return { t, d: Math.hypot(p[0] - (a[0] + ex * t), p[1] - (a[1] + ey * t)), L: Math.sqrt(L2) }; };
  if (!f.passages) {
    // sally port: lower a floor-level cut (never raise)
    { const G = PASSAGES.gate, a = toG(G.a), b = toG(G.b), half = G.half * m;
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const q = segParam([c, r], a, b); if (q.d > half || q.t <= 0 || q.t >= 1) continue; const fl = G.floorA + (G.floorB - G.floorA) * q.t, k = r * C + c; if (h[k] > fl) h[k] = fl; } }
    // lighthouse ramp: raise the corridor cells (below `mask`) to a smooth rising profile along the polyline
    { const Rm = PASSAGES.ramp, P = Rm.pts.map(toG), half = Rm.half * m; let total = 0; const acc = [0]; for (let i = 1; i < P.length; i++) { total += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); acc.push(total); }
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        const k = r * C + c; if (h[k] >= Rm.mask) continue;
        let best = { d: 1e9, s: 0 }; for (let i = 1; i < P.length; i++) { const q = segParam([c, r], P[i - 1], P[i]); if (q.d < best.d) best = { d: q.d, s: acc[i - 1] + q.t * q.L }; }
        if (best.d > half) continue;
        const flat = Rm.flat * m, u = Math.max(0, Math.min(1, (best.s - flat) / Math.max(1, total - flat))), e = u * u * (3 - 2 * u) * 0.25 + u * 0.75; // nearly linear, eased ends
        const target = Rm.from + (Rm.to - Rm.from) * e; if (target > h[k]) h[k] = target;
      } }
    f.passages = true;
  }
  // arch portals at both sally-port mouths (stone, as the fort walls)
  const stone = weathered(0xe6e2d8, tex('mr_coral'), 0.4, 0.25, THREE.DoubleSide), G = PASSAGES.gate;
  const ang = Math.atan2(G.b[1] - G.a[1], G.b[0] - G.a[0]);
  for (const [p, fl] of [[G.a, G.floorA]] as [P2, number][]) { // outer mouth only: the plaza side opens through the west arcade's portal (morro93)
    const w = G.half * 2, R0 = w / 2, H = G.arch, T = 0.9, deck = 42.4, tall = Math.max(H + 0.8, deck - fl + 0.2);
    const sh = new THREE.Shape(); sh.moveTo(-w / 2 - 1.1, 0); sh.lineTo(w / 2 + 1.1, 0); sh.lineTo(w / 2 + 1.1, tall); sh.lineTo(-w / 2 - 1.1, tall); sh.closePath();
    const hole = new THREE.Path(); hole.moveTo(-R0, 0); hole.lineTo(-R0, H - R0); hole.absarc(0, H - R0, R0, Math.PI, 0, true); hole.lineTo(R0, 0); hole.closePath(); sh.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false, curveSegments: 14 }); geo.translate(0, 0, -T / 2);
    const portal = new THREE.Mesh(geo, stone); portal.castShadow = portal.receiveShadow = true;
    portal.position.set(p[0] * S, fl, p[1] * S); portal.rotation.y = -ang + Math.PI / 2; grp.add(portal);
    // voussoir ring (lighter dressed stone) around the arch
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R0 + 0.12, 0.16, 6, 18, Math.PI), weathered(0xf3efe6, tex('mr_coral'), 0.2, 0.1)); ring.position.set(0, H - R0, 0); portal.add(ring);
  }
  { // t209: the vault over the inner end of the tunnel: a round-arched stone body with the deck's paving on top
    const q = PASSAGES.roof, w = (q.y1 - q.y0) * S + 0.7, len = (q.x1 - q.x0) * S, r = G.half + 0.45, spring = 39.35, top = q.h - 0.03;
    const sh = new THREE.Shape(); sh.moveTo(-w / 2, spring); sh.lineTo(-w / 2, top); sh.lineTo(w / 2, top); sh.lineTo(w / 2, spring); sh.lineTo(r, spring); sh.absarc(0, spring, r, 0, Math.PI, false); sh.closePath();
    const vault = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false, curveSegments: 16 }), stone);
    const cx = (q.x0 + q.x1) / 2 * S, cz = (q.y0 + q.y1) / 2 * S; vault.rotation.y = Math.PI / 2; vault.position.set(q.x0 * S, 0, cz); vault.castShadow = vault.receiveShadow = true; vault.name = 'sally_vault'; grp.add(vault);
    const paving = tex('mr_deck'); paving.repeat.set(len / 2.4, w / 2.4);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, w), new THREE.MeshLambertMaterial({ map: paving })); deck.position.set(cx, q.h - 0.03, cz); deck.receiveShadow = true; deck.name = 'sally_deck'; grp.add(deck);
  }
  return grp;
}
