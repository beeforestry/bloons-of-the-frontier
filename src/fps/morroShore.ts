// The foot of El Morro (Jan 2027, after Rafa's photo from the sea): the pale seaside walk that runs round the point, and the belt of
// black boulders between it and the surf, carried on along the bay side. Both are laid on the lidar ground; nothing anyone walks on
// changes. Boulders are the breakwater's own procedural ones (drawn by rockField.ts).
import * as THREE from 'three';
import { boulderModel } from './flora';
import type { RockKind } from './rockField';
import { ViewSource } from './viewCull';
import { Merge, slab, tex, weathered } from './morro93';

type P2 = [number, number];
/** The walk's middle line (map px, lidar frame), from the north shore round the point to the bay side. */
export const SEA_WALK: P2[] = [[1649, 0], [1796, 44], [1958, 103], [2120, 206], [2252, 353], [2311, 486], [2355, 618], [2425, 756], [2539, 878], [2653, 985], [2768, 1021], [2896, 1121], [3025, 1228], [3139, 1328], [3268, 1435], [3382, 1535], [3482, 1642], [3539, 1756], [3539, 1842], [3489, 1942], [3382, 2021], [3268, 2085], [3168, 2156], [3075, 2235]];
/** Where the boulders begin past the end of the walk. */
const BAY_EDGE: P2[] = [[3075, 2235], [3080, 2342], [2910, 2440], [2700, 2500], [2600, 2560], [2585, 2650], [2400, 2745], [2230, 2820]];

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

/** `ground` gives the height one stands on (m) at a map point, `water` the sea's. The walk, and the boulders by shape. */
export function morroShore(ground: (x: number, y: number) => number, water: number, S: number, low: boolean): { walk: THREE.Group; rocks: RockKind[]; count: number } {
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
  const A = smooth(SEA_WALK, 60), B = smooth(BAY_EDGE, 60), step = (low ? 2.1 : 1.32) / S, spots: [number, number, number][][] = [[], [], []]; let count = 0;
  for (let y = 0; y < 2960; y += step) for (let x = 1600; x < 3800; x += step) {
    const px = x + (r() - 0.5) * step * 0.9, py = y + (r() - 0.5) * step * 0.9, h = ground(px, py); if (h < water - 1.5 || h > water + 7) continue;
    const a = sea(A, px, py, S), b = sea(B, px, py, S), d = Math.abs(a) < Math.abs(b) ? a : b; if (d < 2.6 || d > (h > water - 0.25 ? 26 : 15.5) + 3 * Math.sin(px * 0.011) + r() * 2) continue;
    spots[Math.floor(r() * 3)].push([px, py, h]); count++;
  }
  const rocks: RockKind[] = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3(), tint = new THREE.Color();
  [boulderModel(11), boulderModel(23), boulderModel(37)].forEach((md, v) => {
    const far = md.away![low ? 1 : 0][1], list = spots[v], im = new THREE.InstancedMesh(far, md.mat, list.length); im.name = 'shore_rocks';
    list.forEach(([x, y, h], i) => {
      const s = (low ? 0.85 : 0.5) + r() * (low ? 0.6 : 0.5), t = s * (0.85 + r() * 0.5); e.set((r() - 0.5) * 0.9, r() * 6.283, (r() - 0.5) * 0.9); q.setFromEuler(e);
      m.compose(p.set(x * S, h - t * (0.12 + r() * 0.16), y * S), q, sc.set(s, t, s * (0.75 + r() * 0.45))); im.setMatrixAt(i, m);
      const k = 0.13 + r() * r() * 0.24, w = Math.min(1, Math.max(0, (h - water) / 1.4)); im.setColorAt(i, tint.setRGB(k * (0.8 + 0.2 * w), k * (0.88 + 0.11 * w), k * (0.9 + 0.08 * w))); // near black, the odd one weathered grey; wet ones darker and green
    });
    rocks.push({ near: low ? null : md.lod[0], all: im }); // t295
  });
  return { walk, rocks, count };
}

/** The scrub on the slopes over the surf (map px, traced): sea grape and low bush, thick where the ground is steep. */
const SCRUB: P2[][] = [
  [[1970, 2310], [2140, 2300], [2260, 2450], [2340, 2450], [2450, 2400], [2480, 2500], [2400, 2590], [2160, 2710], [1800, 2720], [1820, 2580], [1800, 2420]],
  [[2470, 2320], [2540, 2260], [2590, 2220], [2700, 2230], [2830, 2170], [2920, 2150], [2880, 2250], [2730, 2350], [2600, 2400], [2540, 2470], [2460, 2370]],
  [[1400, 2760], [1560, 2670], [1790, 2570], [1810, 2735], [2120, 2735], [1900, 2810], [1640, 2850], [1420, 2900]],
];
const inside = (P: P2[], x: number, y: number) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const leafTex = () => { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d')!; let s = 31; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); c.fillStyle = '#16210d'; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const k = i / 2600, v = 0.45 + 0.75 * k * (0.6 + 0.4 * r()), x = r() * 256, y = r() * 256, w = 3 + r() * 4, a = r() * 3.14, warm = r(); c.fillStyle = `rgb(${((warm < 0.07 ? 118 : 84) * v) | 0},${((warm < 0.07 ? 108 : 116) * v) | 0},${(44 * v) | 0})`; for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) if (x + dx > -9 && x + dx < 265 && y + dy > -9 && y + dy < 265) { c.beginPath(); c.ellipse(x + dx, y + dy, w, w * 0.62, a, 0, 6.3); c.fill(); } }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
/** The carpet under the plants: low leafy mounds run together, which is what one sees of the scrub from afar. */
export function scrubCarpet(ground: (x: number, y: number) => number, S: number, low: boolean): THREE.InstancedMesh[] {
  const spots = morroScrub(ground, S, low ? 2.6 : 1.75), md = boulderModel(23), geo = md.away![low ? 1 : 0][1].clone(), tx = leafTex(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), tint = new THREE.Color(), e = 1 / S;
  const uv = geo.attributes.uv as THREE.BufferAttribute, pos = geo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) * 1.5 + pos.getY(i) * 0.6, pos.getZ(i) * 1.5 + pos.getY(i) * 0.7);
  const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ map: tx, bumpMap: tx, bumpScale: 2, roughness: 0.95, metalness: 0, envMapIntensity: 0.4 }), spots.length); im.name = 'scrub';
  spots.forEach((p, i) => { const g = ground(p.x, p.y), k = 0.75 + 0.5 * Math.abs(Math.sin(i * 7.13)), w = (low ? 1.35 : 0.95) * (0.8 + 0.4 * Math.abs(Math.sin(i * 3.7))); n.set((ground(p.x - e, p.y) - ground(p.x + e, p.y)) / 2, 1, (ground(p.x, p.y - e) - ground(p.x, p.y + e)) / 2).normalize(); q.setFromUnitVectors(up, n).multiply(new THREE.Quaternion().setFromAxisAngle(up, p.rot));
    m.compose(new THREE.Vector3(p.x * S, g - 0.06, p.y * S), q, new THREE.Vector3(w * 1.15, 0.17 + p.h * 0.2, w * 1.15)); im.setMatrixAt(i, m); im.setColorAt(i, tint.setRGB(k * 0.34 * (0.72 + 0.55 * Math.abs(Math.sin(p.x * 0.013 + p.y * 0.02))), k * 0.33, k * 0.3)); });
  im.receiveShadow = true; im.castShadow = false; im.frustumCulled = false; const src = new ViewSource(im); src.m.set(im.instanceMatrix.array); if (src.c) src.c.set(im.instanceColor!.array); src.commit(im.count); return [im]; // t295
}
/** Spots for it: map px and height (m). Level ground stays open, so nothing a survivor fights over is hidden. `gap` = metres between plants. */
export function morroScrub(ground: (x: number, y: number) => number, S: number, gap: number): { x: number; y: number; h: number; rot: number }[] {
  let rnd = 917; const r = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647), out: { x: number; y: number; h: number; rot: number }[] = [], st = gap / S, e = 1.5 / S;
  for (const P of SCRUB) { const X = P.map((p) => p[0]), Y = P.map((p) => p[1]);
    for (let y = Math.min(...Y); y < Math.max(...Y); y += st) for (let x = Math.min(...X); x < Math.max(...X); x += st) {
      const px = x + (r() - 0.5) * st * 0.9, py = y + (r() - 0.5) * st * 0.9, k = r(), h = 0.75 + r() * 0.5, rot = r() * 6.283; if (!inside(P, px, py)) continue;
      const slope = Math.hypot(ground(px + e, py) - ground(px - e, py), ground(px, py + e) - ground(px, py - e)) / 3; if (slope < 0.12 || slope > 1.7 || k > 0.4 + slope * 1.6) continue;
      out.push({ x: px, y: py, h, rot });
    } }
  return out;
}
