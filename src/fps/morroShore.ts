// The foot of El Morro (Jan 2027, after Rafa's photo from the sea): the pale seaside walk that runs round the point, and the belt of
// black boulders between it and the surf, carried on along the bay side. Both are laid on the lidar ground; nothing anyone walks on
// changes. Boulders are the breakwater's own procedural ones, in clusters that swap to a light mesh with distance.
import * as THREE from 'three';
import { boulderModel } from './flora';
import { clusters } from './unseen';
import { Merge, slab, tex, weathered } from './morro93';

type P2 = [number, number];
/** The walk's middle line (map px, lidar frame), from the north shore round the point to the bay side. */
export const SEA_WALK: P2[] = [[1649, 0], [1796, 44], [1958, 103], [2120, 206], [2252, 353], [2311, 486], [2355, 618], [2425, 756], [2539, 878], [2653, 985], [2768, 1021], [2896, 1121], [3025, 1228], [3139, 1328], [3268, 1435], [3382, 1535], [3482, 1642], [3539, 1756], [3539, 1842], [3489, 1942], [3382, 2021], [3268, 2085], [3168, 2156], [3075, 2235]];
/** Where the boulders begin past the end of the walk. */
const BAY_EDGE: P2[] = [[3075, 2235], [3080, 2342], [2910, 2440], [2700, 2500], [2600, 2560]];

/** A rounded line through the points, every `step` px. */
function smooth(P: P2[], step: number): P2[] {
  const c = new THREE.CatmullRomCurve3(P.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal'), n = Math.ceil(c.getLength() / step);
  return c.getSpacedPoints(n).map((v) => [v.x, v.z]);
}
/** Metres from the line, positive on the sea's side (left of the way it runs). */
function sea(P: P2[], x: number, y: number, mpp: number) {
  let best = 1e18, side = 1;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], ex = b[0] - a[0], ey = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey))), dx = x - a[0] - ex * t, dy = y - a[1] - ey * t, d = dx * dx + dy * dy;
    if (d < best) { best = d; side = dx * ey - dy * ex >= 0 ? 1 : -1; }
  }
  return Math.sqrt(best) * mpp * side;
}

/** `ground` gives the height one stands on (m) at a map point, `water` the sea's. The walk, and the boulders as LOD clusters. */
export function morroShore(ground: (x: number, y: number) => number, water: number, S: number, low: boolean): { walk: THREE.Group; rocks: THREE.InstancedMesh[]; count: number } {
  const walk = new THREE.Group(); walk.name = 'sea_walk';
  { // ---- the walk: a concrete ribbon 3.2 m wide with a low kerb on the sea's side
    const mg = new Merge(), top = weathered(0xe6dfcd, tex('plaster'), 0.16, 0.05), kerb = weathered(0xcfc8b6, tex('plaster'), 0.2, 0.06), P = smooth(SEA_WALK, 1.6 / S), half = 1.6;
    const N = P.map((_, i): P2 => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; });
    const raw = P.map((p, i) => Math.max(...[-1, -0.5, 0, 0.5, 1].map((k) => ground(p[0] + (N[i][0] * half * k) / S, p[1] + (N[i][1] * half * k) / S))));
    const Y = raw.map((_, i) => { let s = 0, w = 0; for (let k = -3; k <= 3; k++) { const v = raw[i + k]; if (v === undefined) continue; s += v; w++; } return Math.max(s / w, ground(...P[i])) + 0.05; });
    const pos: number[] = [], uv: number[] = [], q = (a: number[], b: number[], c: number[], d: number[], v0: number, v1: number) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1); };
    const at = (i: number, k: number, dy = 0) => [P[i][0] * S + N[i][0] * half * k, Y[i] + dy, P[i][1] * S + N[i][1] * half * k];
    for (let i = 1; i < P.length; i++) { if (Y[i] < water + 0.3) continue; const v0 = (i - 1) * 0.5, v1 = i * 0.5;
      q(at(i - 1, 1), at(i - 1, -1), at(i, -1), at(i, 1), v0, v1); q(at(i - 1, 1, -0.9), at(i - 1, 1), at(i, 1), at(i, 1, -0.9), v0, v1); q(at(i - 1, -1), at(i - 1, -1, -0.9), at(i, -1, -0.9), at(i, -1), v0, v1);
      const a = at(i - 1, 1), b = at(i, 1); mg.add(slab([a[0], a[2]], [b[0], b[2]], -0.12, 0.12, a[1] - 0.8, a[1] + 0.16, b[1] - 0.8, b[1] + 0.16), kerb, 2.4); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
    mg.add(geo, top, 2.6); mg.build(walk, 'sea_walk'); walk.traverse((o) => { o.castShadow = false; o.receiveShadow = true; });
  }
  // ---- the boulders: every spot between the walk and about a metre under the water
  let rnd = 4711; const r = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  const A = smooth(SEA_WALK, 60), B = smooth(BAY_EDGE, 60), step = (low ? 2.15 : 1.4) / S, spots: [number, number, number][][] = [[], [], []]; let count = 0;
  for (let y = 0; y < 2900; y += step) for (let x = 1600; x < 3800; x += step) {
    const px = x + (r() - 0.5) * step * 0.9, py = y + (r() - 0.5) * step * 0.9, h = ground(px, py); if (h < water - 1.5 || h > water + 7) continue;
    const a = sea(A, px, py, S), b = sea(B, px, py, S), d = Math.abs(a) < Math.abs(b) ? a : b; if (d < 2.7 || d > 24) continue;
    spots[Math.floor(r() * 3)].push([px, py, h]); count++;
  }
  const rocks: THREE.InstancedMesh[] = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3(), tint = new THREE.Color();
  [boulderModel(11), boulderModel(23), boulderModel(37)].forEach((md, v) => {
    const far = md.away![0][1], list = spots[v], im = new THREE.InstancedMesh(low ? far : md.lod[0], md.mat, list.length); im.name = 'shore_rocks';
    list.forEach(([x, y, h], i) => {
      const s = (low ? 1.9 : 1.35) + r() * (low ? 1.5 : 1.25), t = s * (0.62 + r() * 0.42); e.set((r() - 0.5) * 0.9, r() * 6.283, (r() - 0.5) * 0.9); q.setFromEuler(e);
      m.compose(p.set(x * S, h - t * (0.34 + r() * 0.16), y * S), q, sc.set(s, t, s * (0.75 + r() * 0.45))); im.setMatrixAt(i, m);
      const k = 0.24 + r() * r() * 0.34, w = Math.min(1, Math.max(0, (h - water) / 1.4)); im.setColorAt(i, tint.setRGB(k * (0.8 + 0.2 * w), k * (0.88 + 0.11 * w), k * (0.9 + 0.08 * w))); // near black, the odd one weathered grey; wet ones darker and green
    });
    im.castShadow = im.receiveShadow = true;
    for (const c of clusters(im, 20)) { if (!low) c.userData.lod = [md.lod[0], far]; rocks.push(c); } im.dispose();
  });
  return { walk, rocks, count };
}
