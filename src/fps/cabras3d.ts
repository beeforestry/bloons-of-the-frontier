// t99: Isla de Cabras (map 'tropical') first-person realism pass — the El Morro t80/t93 method applied to the island.
// Fine 0.5 m heights from the USGS 3DEP lidar (public domain) lined up with the NOAA 2017 aerial (CC0) the 2D map uses, with
// per-cell floor classes classified from that photo (sand / riprap rock / asphalt / brick promenade) and El Canuelo
// (Fortin San Juan de la Cruz) carved in from the HABS PR-52 measured drawings (US public domain): 24.4 m square, battered walls,
// terracotta cordon, parapet with embrasures, NE garita, east entrance + stair to the gun deck. Built by
// art_src/tools/cabras_fort3d.py -> public/assets/maps/tropical/cabras3d.dat. Geometry is original three.js code; textures are
// the repo's Poly Haven CC0 set. Across the bay mouth, El Morro itself (its t80 lidar fort grid) stands on the horizon.
// The 2D sim / LOS are untouched: these heights only feed first-person standing height (standH).
import * as THREE from 'three';
import { assetUrl } from '../assetUrl';
import { fortMesh, loadFort, FORT, type FineWin, type FortGrid } from './morro3d';
import { trueOutline } from './morroPlan';
import { FARO, faro } from './faro';
import { Merge } from './morro93';
import { detailGround } from './groundTex';
import { oldSanJuan } from './oldsj';
import { MAPS } from '../data/maps';
import { inside } from '../data/osmBlocks';
import { antiTileQuality } from './antiTile';
import { canueloKit } from './canuelo3d';

/** Fine window on the 4416 x 2976 tropical map (game px of sample (0,0), px per sample). Mirrors cabras_fort3d.py. */
export const CABRAS: FineWin = { x0: 2, y0: 34, step: 4, cols: 1104, rows: 644, off: -5 };
/** El Canuelo: centre (map px), fort axes (unit, map px space) and the HABS dimensions (m above mean low water). */
export const CANUELO = { x: 356, y: 1386, ua: [Math.SQRT1_2, Math.SQRT1_2] as const, ub: [-Math.SQRT1_2, Math.SQRT1_2] as const, hs: 12.2, cordon: 5.3, parapet: 6.7, deck: 5.6, doorA: -4, doorW: 1.5 };
const MPP = 0.125;
/** `h` = the heights that are drawn; `walk` = the ones that are walked on (the fort's own carving, now drawn by canuelo3d.ts). */
export interface CabrasGrid extends FortGrid { fl: Uint8Array; walk?: Float32Array }

let gridP: Promise<CabrasGrid> | null = null;
export function loadCabras(): Promise<CabrasGrid> {
  return (gridP ??= fetch(assetUrl('assets/maps/tropical/cabras3d.dat')).then((r) => { if (!r.ok) throw new Error('cabras3d ' + r.status); return r.arrayBuffer(); }).then(async (raw) => {
    const b = new Uint8Array(raw), gz = b[0] === 0x1f && b[1] === 0x8b;
    const buf = gz ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw;
    const n = CABRAS.cols * CABRAS.rows, q = new Uint16Array(buf, 0, n), h = new Float32Array(n);
    for (let i = 0; i < n; i++) h[i] = q[i] / 100 + CABRAS.off;
    const fl = new Uint8Array(buf, n * 3, n); dropSpecks(fl, 5, 260);
    const cls = new Uint8Array(buf, n * 2, n), walk = h.slice(); slopeShore(h, walk, cls, fl); sinkFort(h, cls, fl); paveSlabs(fl);
    return { h, cls, fl, walk };
  }));
}
/** t300: the lidar stops at the waterline and the sea bed was joined to it half a metre lower: a little cliff in half-metre saw teeth all round the
 *  island. Within a few metres of the water sand and lawn now slope into the sea; built ground, riprap and the fort keep their heights. */
function slopeShore(h: Float32Array, walk: Float32Array, cls: Uint8Array, fl: Uint8Array) {
  const { cols: C, rows: R } = CABRAS, n = C * R, SEA = 0.35, FAR = 7, near = new Uint8Array(n).fill(FAR), m = new Float32Array(n), t = new Float32Array(n), rad = 3;
  for (let j = 1; j < R; j++) for (let i = 1; i < C; i++) { const k = j * C + i, wet = h[k] < SEA; if (wet !== h[k - 1] < SEA) near[k] = near[k - 1] = 0; if (wet !== h[k - C] < SEA) near[k] = near[k - C] = 0; }
  for (let j = 1; j < R - 1; j++) for (let i = 1; i < C - 1; i++) { const k = j * C + i; near[k] = Math.min(near[k], near[k - 1] + 1, near[k - C] + 1); } // cells to the waterline
  for (let j = R - 2; j > 0; j--) for (let i = C - 2; i > 0; i--) { const k = j * C + i; near[k] = Math.min(near[k], near[k + 1] + 1, near[k + C] + 1); }
  for (let k = 0; k < n; k++) m[k] = Math.max(-1, Math.min(1.1, h[k]));
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < R; j++) for (let i = rad; i < C - rad; i++) { const k = j * C + i; if (near[k] > FAR - 1 && !(near[k - rad] < FAR || near[k + rad] < FAR)) { t[k] = m[k]; continue; } let a = 0; for (let d = -rad; d <= rad; d++) a += m[k + d]; t[k] = a / (2 * rad + 1); }
    for (let j = rad; j < R - rad; j++) for (let i = rad; i < C - rad; i++) { const k = j * C + i; if (near[k] >= FAR) continue; let a = 0; for (let d = -rad; d <= rad; d++) a += t[k + d * C]; m[k] = a / (2 * rad + 1); }
  }
  for (let k = 0; k < n; k++) { if (near[k] >= FAR || cls[k] || (fl[k] !== 0 && fl[k] !== 3)) continue; const w = near[k] < 3 ? 1 : (FAR - near[k]) / (FAR - 2), v = h[k] + (m[k] - h[k]) * w; h[k] = v; walk[k] = v; }
}
/** t213: under the park pavilions the floor counts as paved, so no lawn blades grow up through their slabs. */
function paveSlabs(fl: Uint8Array) {
  const W = CABRAS; for (const b of MAPS.find((m) => m.id === 'tropical')?.blocks ?? []) { if (b.kind !== 'pavilion') continue;
    const r = b.rect as [number, number][], cx = (r[0][0] + r[2][0]) / 2, cy = (r[0][1] + r[2][1]) / 2, sm = r.map(([x, y]): [number, number] => { const k = 1 - 5.5 / Math.hypot(x - cx, y - cy); return [cx + (x - cx) * k, cy + (y - cy) * k]; }), xs = sm.map((p) => p[0]), ys = sm.map((p) => p[1]); // 0.5 m in from the slab's edge
    for (let j = Math.ceil((Math.min(...ys) - W.y0) / W.step); j <= (Math.max(...ys) - W.y0) / W.step; j++) for (let i = Math.ceil((Math.min(...xs) - W.x0) / W.step); i <= (Math.max(...xs) - W.x0) / W.step; i++) if (i >= 0 && j >= 0 && i < W.cols && j < W.rows && inside(W.x0 + i * W.step, W.y0 + j * W.step, sm)) fl[j * W.cols + i] = 6; }
}
/** t213: the ground under El Canuelo is drawn flat at the apron's level: its walls, deck and stair are real geometry now (canuelo3d.ts). */
function sinkFort(h: Float32Array, cls: Uint8Array, fl: Uint8Array) {
  const W = CABRAS, C = CANUELO, n = Math.ceil((C.hs * 1.5 + 2) / (W.step * MPP)), ci = Math.round((C.x - W.x0) / W.step), cj = Math.round((C.y - W.y0) / W.step);
  for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) { if (i < 0 || j < 0 || i >= W.cols || j >= W.rows) continue;
    const dx = (W.x0 + i * W.step - C.x) * MPP, dy = (W.y0 + j * W.step - C.y) * MPP, a = dx * C.ua[0] + dy * C.ua[1], b = dx * C.ub[0] + dy * C.ub[1], k = j * W.cols + i, r = Math.max(Math.abs(a), Math.abs(b));
    if (r <= C.hs + 0.6 || (r < C.hs + 2.6 && b > 0 && Math.abs(a - C.doorA) < 1.3)) { h[k] = 1.0; cls[k] = 0; } if (r <= C.hs + 2.4) fl[k] = 6; }
}
/** t208: the classification left puddle-sized blots of asphalt on the lawns: patches of `id` smaller than `min` cells (0.25 m² each) go back to grass. */
function dropSpecks(fl: Uint8Array, id: number, min: number) {
  const { cols, rows } = CABRAS, seen = new Uint8Array(fl.length), st: number[] = [];
  for (let s = 0; s < fl.length; s++) {
    if (fl[s] !== id || seen[s]) continue;
    const got = [s]; seen[s] = 1; st.push(s);
    while (st.length) { const k = st.pop()!, i = k % cols, j = (k / cols) | 0;
      for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) { if (a < 0 || b < 0 || a >= cols || b >= rows) continue; const m = b * cols + a; if (fl[m] === id && !seen[m]) { seen[m] = 1; got.push(m); st.push(m); } } }
    if (got.length < min) for (const k of got) fl[k] = 0;
  }
}
/** Fine (0.5 m) height at map px, or null outside the window. `drawn` = the ground as drawn (without the fort) instead of the one to walk on. */
export function cabrasH(f: CabrasGrid, x: number, y: number, drawn = false): number | null {
  const W = CABRAS, fx = (x - W.x0) / W.step, fy = (y - W.y0) / W.step;
  if (fx < 0 || fy < 0 || fx > W.cols - 1.001 || fy > W.rows - 1.001) return null;
  const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, c = W.cols, h = drawn ? f.h : f.walk ?? f.h;
  return (h[j * c + i] * (1 - u) + h[j * c + i + 1] * u) * (1 - v) + (h[(j + 1) * c + i] * (1 - u) + h[(j + 1) * c + i + 1] * u) * v;
}
/** Fort-local (a, b) metres -> map px. */
export function canueloPx(a: number, b: number): [number, number] {
  const C = CANUELO; return [C.x + (a * C.ua[0] + b * C.ub[0]) / MPP, C.y + (a * C.ua[1] + b * C.ub[1]) / MPP];
}

export interface CabrasSet { group: THREE.Group; update(dt: number): void; stats: { garitas: number; cordon: number; embrasures: number; cannons: number; lintel: number; morro: number; tris: number } }

/** El Canuelo itself (t213: canuelo3d.ts) and the two iron guns on its deck. */
export function cabrasSet(f: CabrasGrid, S: number): CabrasSet {
  const group = new THREE.Group(); group.name = 'cabras_set';
  const C = CANUELO, q = antiTileQuality(), M = { iron: new THREE.MeshStandardMaterial({ color: 0x26282b, roughness: 0.55, metalness: 0.55 }), wood: new THREE.MeshStandardMaterial({ color: 0x5b3f26, roughness: 0.9 }) } as Record<string, THREE.Material>;
  const st = { garitas: 1, cordon: 4, embrasures: 12, cannons: 0, lintel: 1, morro: 0, tris: 0 };
  const P = (a: number, b: number): [number, number] => { const [x, y] = canueloPx(a, b); return [x * S, y * S]; };
  // t213: walls, parapet, deck, stair, garita and cistern in one mesh (one draw call), with a plain version for far off and for low quality
  { const drawn = (a: number, b: number) => cabrasH(f, ...canueloPx(a, b), true) ?? 1, floor = cabrasH(f, ...canueloPx(C.doorA, C.hs + 0.5)) ?? 1.6, put = (o: THREE.Object3D) => { o.position.set(C.x * S, 0, C.y * S); o.rotation.y = -Math.PI / 4; group.add(o); };
    const far = canueloKit(floor, drawn, 1), fm = far.mesh(q, 'canuelo'); st.tris += far.tris;
    if (q <= 0) put(fm); else { const near = canueloKit(floor, drawn, 0), lod = new THREE.LOD(); st.tris += near.tris; lod.addLevel(near.mesh(q, 'canuelo'), 0); lod.addLevel(fm, C.hs * 1.4 + (q > 1 ? 44 : 30), 0.06); put(lod); } }
  const proxy = new Merge(), exhibits: THREE.Matrix4[] = [];
  group.userData.exhibits = exhibits;
  // two iron guns on garrison carriages behind north-face embrasures (muzzle out through the notch)
  for (const s of [-4.6, 2.2]) {
    const [x, z] = P(C.hs - 5.2, s), mt = new THREE.Matrix4().makeTranslation(x, C.deck, z).multiply(new THREE.Matrix4().makeRotationY(Math.atan2(-C.ua[0], -C.ua[1])));
    proxy.add(new THREE.BoxGeometry(0.95, 0.5, 1.7).translate(0, 0.35, -1.1), M.wood, null, mt);
    for (const sx of [-1, 1]) for (const zz of [-0.5, -1.7]) proxy.add(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 10).rotateZ(Math.PI / 2).translate(sx * 0.52, 0.22, zz), M.wood, null, mt);
    proxy.add(new THREE.CylinderGeometry(0.15, 0.24, 2.7, 12).rotateX(Math.PI / 2).translate(0, 0.78, -0.6), M.iron, null, mt); exhibits.push(mt); st.cannons++;
  }
  st.tris += proxy.build(group, 'exhibit_proxy');
  group.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group, update: () => {}, stats: st };
}

/** El Morro across the bay mouth: its t80 lidar fort grid (2 m mesh) + aerial, moved from the El Morro map frame into this one.
 *  Frames (UTM 19N, tropical_real.py / morro_real.py): morro centre 803757 E 2044655 N, +x at 142.8 deg; tropical 802455 E 2044410 N, +x north. */
const BAY = (() => { const a = (142.8 * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a), hw = 2208 * MPP, hh = 1488 * MPP;
  return { dx, dy, tx: -hw * dy + hh * dx + (2044655 - 2044410) + hw, tz: -hw * dx - hh * dy + (803757 - 802455) + hh }; })();
/** t215: El Morro's lighthouse seen from here (lantern, metres in this map's frame): its beam sweeps the bay at night. */
export const BAY_LIGHT: [number, number, number] = [BAY.dy * FARO.at[0] * MPP - BAY.dx * FARO.at[1] * MPP + BAY.tx, 42.2 + FARO.light, BAY.dx * FARO.at[0] * MPP + BAY.dy * FARO.at[1] * MPP + BAY.tz];
export async function distantMorro(S: number): Promise<THREE.Group> {
  const f = await loadFort(); trueOutline(f);
  const photo = await new THREE.TextureLoader().loadAsync(assetUrl('assets/maps/morro/ground3.jpg')); photo.colorSpace = THREE.SRGBColorSpace;
  const mat = detailGround(new THREE.MeshLambertMaterial({ map: photo }), { slope: true, stone: 0.25, ms: true });
  const g = fortMesh(f, photo, S, 4416, 2976, 4, mat); g.name = 'distant_morro';
  const { dx, dy, tx, tz } = BAY;
  g.matrixAutoUpdate = false; g.matrix.set(dy, 0, -dx, tx, 0, 1, 0, 0, dx, 0, dy, tz, 0, 0, 0, 1); g.updateMatrixWorld(true);
  { const lh = faro(true); lh.position.set(FARO.at[0] * MPP, 42.2, FARO.at[1] * MPP); lh.rotation.y = FARO.yaw; g.add(lh); }
  // t101b: Old San Juan behind it (same El Morro map frame)
  try { const eyes = new THREE.Box3(new THREE.Vector3(-60, -250, -60), new THREE.Vector3(4416 * S + 60, 250, 2976 * S + 60)).applyMatrix4(g.matrix.clone().invert()), osj = await oldSanJuan(S, 4416, 2976, { eyes }); g.add(osj); g.userData.oldsj = osj.userData.tris; } catch (e) { console.warn('old san juan', e); }
  g.traverse((o) => { o.castShadow = false; });
  g.userData.morroCells = FORT.cols * FORT.rows;
  return g;
}
