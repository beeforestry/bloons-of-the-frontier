// t213: the base in first person, true to its 2D art (public/assets/v3/{hq,supply,reactor,barracks}_{0,1,2}.webp): armoured bunkers
// on a slab, ringed with sandbags, one door at the front (+Z). Before, they were shoulder-high toys and the HQ never changed.
// Footprint = SOLID_M.padHalf / hqHalf (Game.ts); the gap in front of the door is walkable (Game.buildingDepth).
import * as THREE from 'three';
import type { TierFx } from './tierFx';
import { Kit, SIGN, bagGeo, surf, type Built, type V3 } from './buildKit';
import { matQuality } from './mats';
import { DOOR_M, SOLID_M } from '../game/Game';

const HULL = 0xa5a194, HULL2 = 0x8a877b, DARK = 0x4a4c45, CONC = 0xb9b6aa, STEEL = 0x74776f, OLIVE = 0x77794a, AMBER = 0xffa23a, WARM = 0xffc27a, CYAN = 0x59c8ff, YEL = 0xc8891c;
const F = SOLID_M.padHalf, HF = SOLID_M.baseHalf;

/** Slab, sandbags and steps every base building stands in. `gap` = half width of the way to the door. */
function ground(b: Kit, f: number, wall: number, rows: number, gap = DOOR_M, skip?: (x: number, z: number, r: number) => boolean) {
  b.loft('conc', [{ y: -0.12, w: f, d: f, c: 1.15, s: 0.8 }, { y: 0.1, w: f, d: f, c: 1.15 }, { y: 0.15, w: f - 0.05, d: f - 0.05, c: 1.13, s: 1.08 }], CONC);
  if (rows) b.bagRing(f - 0.3, 1.15, 0.13, rows, -gap, gap, skip);
  for (let i = 0; i < 3; i++) b.slab('hull', gap * 1.7, 0.05 + i * 0.03, 0.62, [0, 0.15, f - 0.42 - i * 0.66], 0x8f8d80, 0.02); // tread plates up to the door
  for (const s of [1, -1]) if (rows > 2) { b.bagAt(s * (gap + 0.22), 0.24, f - 0.95, Math.PI / 2); b.bagAt(s * (gap + 0.24), 0.24, f - 1.55, Math.PI / 2); b.bagAt(s * (gap + 0.24), 0.43, f - 1.25, Math.PI / 2); }
  void wall;
}
interface Shell { w: number; d: number; h: number; roof: number; c: number; /** doorway cut in the front (full width, height) */ door?: [number, number]; /** cornice overhang (1 = the usual) */ lip?: number }
/** The armoured block: skirt, battered walls, cornice, chamfered roof edge, buttresses and roof plates. */
function bunker(b: Kit, s: Shell, tint = HULL, y = 0.15) {
  const { w, d, h, roof, c, door } = s, t = y + h, iw = w - 0.12, id = d - 0.12, l = 0.05 + 0.19 * ((s.lip ?? 1) - 1), dy = door ? Math.min(t - 0.43, y + door[1]) : 0;
  b.loft('hull', [{ y, w: w + 0.06, d: d + 0.06, c }, { y: y + 0.5, w: w + 0.06, d: d + 0.06, c }, { y: y + 0.56, w: iw, d: id, c, s: 1.15 }, { y: y + 1.0, w: iw - 0.03, d: id - 0.03, c }, ...(door ? [{ y: dy, w: iw - 0.07, d: id - 0.07, c, s: 0.8 }] : []), { y: t - 0.42, w: iw - 0.08, d: id - 0.08, c, s: 0.78 },
    { y: t - 0.36, w: w + l, d: d + l, c, s: 0.72 }, { y: t, w: w + l, d: d + l, c, s: 1.12 }, { y: t + roof, w: w - roof * 0.95, d: d - roof * 0.95, c: c * 0.92, s: 1.2 }, { y: t + roof + 0.05, w: w - roof * 0.95 - 0.08, d: d - roof * 0.95 - 0.08, c: c * 0.9, s: 0.95 }], tint, true, door ? { w: door[0] / 2, y: dy } : undefined);
  // buttresses: at the corner cuts and along each wall
  const post = (x: number, z: number, yaw: number, ww = 0.24) => { b.box('hull', ww, h - 0.35, 0.16, [x, y + (h - 0.35) / 2, z], HULL2, [0, yaw, 0]); b.box('dark', ww * 0.5, 0.05, 0.17, [x, y + h * 0.62, z], 0x2d2f2a, [0, yaw, 0]); };
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) { const yaw = Math.atan2(sx, sz); post(sx * (w - c / 2 - 0.05), sz * (d - c / 2 - 0.05), yaw, 0.34); }
  for (const u of [-0.42, 0.42]) { post(u * w * 1.1, -id, Math.PI); for (const k of [1, -1]) post(k * iw, u * d * 1.05, k * Math.PI / 2); }
  // roof plates and a hatch, so the top reads from the tactical height too
  const rw = w - roof * 0.95 - 0.35, rd = d - roof * 0.95 - 0.35, ry = t + roof + 0.05;
  if (b.q) for (const [px, pz, a, e] of [[-0.55, 0.5, 0.42, 0.42], [0.5, 0.55, 0.5, 0.36], [0.55, -0.45, 0.4, 0.5], [-0.45, -0.5, 0.5, 0.42]]) b.slab('hull', a * rw * 1.9, 0.045, e * rd * 1.9, [px * rw, ry - 0.005, pz * rd], 0x99978a, 0.03);
  return { top: ry, rw, rd, front: d };
}
/** Door in its own armoured porch: hazard jambs, lamp, lit or shut. */
function porch(b: Kit, z: number, o: { w?: number; h?: number; glow?: number; /** brightness of the back wall */ lit?: number; room?: number; y?: number; deep?: number } = {}) {
  const w = o.w ?? 1.25, h = o.h ?? 2.15, y = o.y ?? 0.15, D = o.deep ?? 0.5, f = z + D;
  for (const s of [1, -1]) { b.slab('hull', 0.34, h + 0.12, D + 0.35, [s * (w / 2 + 0.17), y, f - (D + 0.35) / 2], HULL2, 0.05); b.sign('hazard', [s * (w / 2 + 0.17), y + 0.62, f + 0.006], 1.1, 0.2, 0, 0xffffff); }
  b.loft('hull', [{ y: y + h, w: w / 2 + 0.36, d: (D + 0.45) / 2, c: 0.06, z: f - (D + 0.45) / 2 + 0.05, s: 0.7 }, { y: y + h + 0.22, w: w / 2 + 0.36, d: (D + 0.45) / 2, c: 0.06, z: f - (D + 0.45) / 2 + 0.05, s: 1.1 }, { y: y + h + 0.5, w: w / 2 + 0.05, d: D / 2, c: 0.05, z: f - (D + 0.45) / 2 - 0.1, s: 1.2 }], HULL);
  if (o.glow != null) { // open: a lit room behind the wall, brightest at the back (its light is painted on, so it costs nothing)
    const back = z - (o.room ?? 1.5), n = b.q ? 5 : 2, step = (f - 0.25 - back) / n, c = new THREE.Color(), k = (m: number) => c.setHex(o.glow!).multiplyScalar(m).getHex();
    const L = (o.lit ?? 1) * 0.8, rows = b.q ? 5 : 2; for (let i = 0; i < rows; i++) b.box('glow', w, h / rows, 0.04, [0, y + (i + 0.5) * h / rows, back], k(L * (0.45 + 0.55 * (i + 1) / rows))); for (const q of [1, -1]) b.box('dark', w * 0.2, h * 0.42, 0.28, [q * w * 0.36, y + h * 0.21, back + 0.18], 0x34362f);
    for (let i = 0; i < n; i++) { const m = 0.36 * L * Math.pow(1 - i / n, 1.5) + 0.04, zz = back + (i + 0.5) * step; for (const q of [1, -1]) b.box('glow', 0.04, h, step, [q * w / 2, y + h / 2, zz], k(m)); b.box('glow', w, 0.03, step, [0, y + 0.02, zz], k(m * 0.75)); b.box('glow', w, 0.04, step, [0, y + h - 0.02, zz], k(m * 0.6)); if (i < n - 1) for (const q of [1, -1]) b.box('dark', 0.09, h, 0.09, [q * (w / 2 - 0.05), y + h / 2, zz + step / 2], 0x2a2c28); }
  } else b.sign('door', [0, y + h / 2, f - 0.3], w, h);
  b.box('dark', 0.3, 0.1, 0.12, [0, y + h + 0.32, f + 0.08], 0x2c2e29); b.box('glow', 0.24, 0.045, 0.1, [0, y + h + 0.27, f + 0.1], o.glow === CYAN ? 0x9be2ff : 0xffe2ae);
}
/** Name board leaning on the roof edge over the door. */
function board(b: Kit, k: keyof typeof SIGN, s: Shell, w: number, h = 0.44) { const y = 0.15 + s.h + s.roof * 0.42, z = s.d + 0.06; b.box('hull', w, h, 0.07, [0, y, z], 0x4d4d46, [-0.2, 0, 0]); for (const u of [-0.36, 0.36]) b.tube('dark', [u * w, y - 0.1, z - 0.02], [u * w, y - 0.05, z - 0.55], 0.035, STEEL); b.sign(k, [0, y + 0.007, z + 0.038], w * 0.9, h * 0.8, 0, 0xffffff, -0.2); }
/** Louvres, junction boxes, conduits: what hangs on a wall facing +-X at x = s * w. */
function sideKit(b: Kit, w: number, s: number, lit?: number) {
  const a = s * Math.PI / 2, X = (d: number) => s * (w - 0.12 + d);
  b.sign('vent', [X(0.012), 1.75, 0.35], 0.95, 0.62, a); b.slab('hull', 0.2, 0.62, 0.5, [X(0.08), 1.1, -0.65], 0x94937f, 0.03); b.sign('volt', [X(0.19), 1.42, -0.65], 0.24, 0.24, a);
  b.tube('dark', [X(0.05), 0.3, -0.65], [X(0.05), 1.1, -0.65], 0.03, STEEL); b.tube('dark', [X(0.05), 1.7, -0.65], [X(0.05), 2.6, -0.65], 0.03, STEEL); b.tube('dark', [X(0.05), 2.35, -1.4], [X(0.05), 2.35, 1.4], 0.035, STEEL);
  if (lit != null) { b.box('dark', 0.08, 0.62, 1.1, [X(0.02), 1.75, 0.35], 0x25271f); for (let i = 0; i < 4; i++) b.box('glow', 0.03, 0.05, 0.92 - (i % 2) * 0.2, [X(0.07), 1.55 + i * 0.13, 0.35 - (i % 2) * 0.1], lit); }
}
const flood = (b: Kit, x: number, y: number, z: number, yaw: number) => { b.box('dark', 0.42, 0.28, 0.16, [x, y, z], 0x30322c, [0.3, yaw, 0]); b.box('glow', 0.36, 0.22, 0.02, [x + Math.sin(yaw) * 0.085, y - 0.025, z + Math.cos(yaw) * 0.085], 0xfff4da, [0.3, yaw, 0]); b.tube('dark', [x, y - 0.4, z], [x, y, z], 0.03, STEEL); };
const railing = (b: Kit, w: number, d: number, y: number) => { for (const s of [1, -1]) { for (const t of [0.45, 0.85]) { b.tube('dark', [-w, y + t, s * d], [w, y + t, s * d], 0.02, 0x85887f, 5); b.tube('dark', [s * w, y + t, -d], [s * w, y + t, d], 0.02, 0x85887f, 5); } for (let i = 0; i < 4; i++) { const u = -1 + (i * 2) / 3; b.tube('dark', [u * w, y, s * d], [u * w, y + 0.88, s * d], 0.024, 0x85887f, 5); if (i && i < 3) b.tube('dark', [s * w, y, u * d], [s * w, y + 0.88, u * d], 0.024, 0x85887f, 5); } } };
/** Crates under an olive tarp, strapped down. */
function tarped(b: Kit, x: number, y: number, z: number, w: number, h: number, d: number) {
  const n = b.rnd() * 0.05; b.loft('bag', [{ y, w: w / 2 + 0.05, d: d / 2 + 0.05, c: 0.06, x, z, s: 0.75 }, { y: y + h * 0.5, w: w / 2 + 0.01, d: d / 2 + 0.02, c: 0.07, x, z }, { y: y + h * 0.9, w: w / 2, d: d / 2, c: 0.09, x, z }, { y: y + h + n, w: w / 2 - 0.12, d: d / 2 - 0.12, c: 0.1, x, z, s: 1.1 }], OLIVE);
  for (const u of [-0.25, 0.25]) { b.box('dark', 0.05, h + 0.04 + n, d + 0.13, [x + u * w, y + (h + n) / 2, z], 0x33352a); } b.box('dark', w + 0.13, 0.04, 0.05, [x, y + h * 0.55, z + d / 2 + 0.05], 0x33352a); b.box('dark', w + 0.13, 0.04, 0.05, [x, y + h * 0.55, z - d / 2 - 0.05], 0x33352a);
}
function crate(b: Kit, x: number, y: number, z: number, s: number, yaw = 0, tint = 0x8c8e66) {
  const p = (dx: number, dy: number, dz: number): V3 => [x + dx * Math.cos(yaw) + dz * Math.sin(yaw), y + dy, z - dx * Math.sin(yaw) + dz * Math.cos(yaw)], h = s * 0.72;
  b.box('hull', s, h, s, p(0, h / 2, 0), tint, [0, yaw, 0]); for (const u of [-1, 1]) { b.box('dark', s * 1.04, 0.06, 0.06, p(0, h * 0.98, u * s / 2), 0x4b4d38, [0, yaw, 0]); b.box('dark', s * 1.04, 0.06, 0.06, p(0, 0.04, u * s / 2), 0x4b4d38, [0, yaw, 0]); for (const v of [-1, 1]) b.box('dark', 0.07, h, 0.07, p(u * s / 2, h / 2, v * s / 2), 0x4b4d38, [0, yaw, 0]); }
}
function drum(b: Kit, x: number, y: number, z: number, tint = 0x55603f) { b.cyl('hull', 0.27, 0.27, 0.82, [x, y + 0.41, z], tint, 14); for (const u of [0.04, 0.28, 0.54, 0.8]) b.cyl('dark', 0.285, 0.285, 0.035, [x, y + u, z], tint, 14); }
/** Hyperboloid cooling tower: outer skin, lip and the dark throat. */
function cooling(b: Kit, x: number, y: number, z: number, R: number, H: number) {
  const p: [number, number][] = [], n = b.q ? 9 : 5, rr = (t: number) => R * (0.66 + 0.34 * Math.pow(Math.abs(1 - t / 0.74), 1.7)); for (let i = 0; i <= n; i++) p.push([rr(i / n), 0.35 + (H - 0.35) * i / n]);
  b.lathe('pale', p, [x, y, z], 0xa9aaa4); const r1 = rr(1); b.lathe('pale', [[r1, H], [r1 + 0.05, H + 0.02], [r1 + 0.05, H + 0.1], [r1 - 0.08, H + 0.1], [r1 - 0.1, H - 0.1], [r1 * 0.8, H - 1]], [x, y, z], 0x85867f); b.cyl('dark', r1 * 0.8, r1 * 0.8, 0.02, [x, y + H - 1, z], 0x14150f, 18);
  for (const t of [0.3, 0.62]) b.lathe('dark', [[rr(t) + 0.015, H * t - 0.03], [rr(t) + 0.035, H * t], [rr(t) + 0.015, H * t + 0.03]], [x, y, z], 0x6e7068);
  const k = b.q ? 12 : 7; for (let i = 0; i < k; i++) { const a = (i / k) * 6.283, c = ((i + 0.5) / k) * 6.283; b.tube('pale', [x + Math.cos(a) * R * 1.03, y, z + Math.sin(a) * R * 1.03], [x + Math.cos(c) * rr(0), y + 0.37, z + Math.sin(c) * rr(0)], 0.045, 0xb5b3a8, 5); }
  b.lathe('pale', [[R * 0.9, 0], [R * 1.12, 0], [R * 1.12, 0.09], [R * 0.9, 0.09]], [x, y - 0.02, z], 0xa8a69b); // ring beam
  if (b.q) for (let i = 0; i < 9; i++) b.box('dark', 0.26, 0.025, 0.04, [x, y + 0.5 + i * (H - 0.7) / 9, z + rr((0.5 + i * (H - 0.7) / 9) / H) + 0.03], 0x5e6058); // ladder
}
/** Wire cage round a glowing core. */
function cage(b: Kit, x: number, y: number, z: number, r: number, h: number) {
  b.cyl('hull', r * 1.12, r * 1.25, 0.26, [x, y + 0.13, z], HULL2, 16); b.cyl('hull', r * 1.12, r * 1.12, 0.14, [x, y + h, z], HULL2, 16); b.cyl('dark', r * 0.5, r * 1.05, 0.22, [x, y + h + 0.17, z], 0x4c4e47, 12);
  const n = b.q ? 10 : 6; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, c = Math.cos(a), s = Math.sin(a), R = r * 1.08; b.tube('dark', [x + c * R, y + 0.2, z + s * R], [x + c * R, y + h, z + s * R], 0.03, 0x6b6e66, 5); }
  for (const t of [0.35, 0.68]) b.geo('dark', new THREE.TorusGeometry(r * 1.08, 0.025, 5, b.q ? 24 : 12), [x, y + h * t, z], 0x6b6e66, [Math.PI / 2, 0, 0]);
}
const spire = (b: Kit, x: number, y: number, z: number, h: number) => { b.loft('hull', [{ y, w: 0.34, d: 0.34, c: 0.1, x, z }, { y: y + h * 0.3, w: 0.28, d: 0.28, c: 0.09, x, z }, { y: y + h * 0.32, w: 0.2, d: 0.2, c: 0.06, x, z, s: 1.1 }, { y: y + h * 0.62, w: 0.14, d: 0.14, c: 0.05, x, z }, { y: y + h * 0.7, w: 0.07, d: 0.07, c: 0.02, x, z }], HULL2); b.tube('dark', [x, y + h * 0.68, z], [x, y + h, z], 0.025, 0x8f928b, 5); for (const t of [0.75, 0.84]) b.box('dark', 0.3 - t * 0.2, 0.02, 0.02, [x, y + h * t, z], 0x8f928b); };

// ---------------------------------------------------------------------------------------------- the twelve
const HQ_S: Shell[] = [{ w: 3.3, d: 3.05, h: 2.75, roof: 0.6, c: 0.95 }, { w: 3.45, d: 3.2, h: 3.5, roof: 0.65, c: 1 }, { w: 3.5, d: 3.25, h: 2.95, roof: 0.55, c: 1.05, door: [1.5, 2.5] }];
const PAD_S: Shell = { w: 2.6, d: 2.45, h: 2.7, roof: 0.55, c: 0.85 };
const MAKE: Record<string, (b: Kit, t: number) => void> = {
  hq(b, t) {
    const s = HQ_S[t], f = HF; ground(b, f, s.d, t === 2 ? 4 : 5, DOOR_M, t === 2 ? (x, z) => z > f - 1.6 && Math.abs(x) < 3.2 : undefined); const B = bunker(b, s);
    sideKit(b, s.w, 1); sideKit(b, s.w, -1, t ? CYAN : undefined); board(b, 'command', s, 2.5, 0.5);
    if (t < 2) porch(b, s.d - 0.1); b.sign(t === 0 ? 'one' : t === 1 ? 'two' : 'three', [-2.05, 1.75, s.d - 0.09], 0.5, 0.68); b.sign('plate', [1.95, 1.75, s.d - 0.09], 0.62, 0.24);
    if (t === 0) { b.mast(-1.2, -0.9, B.top, B.top + 3.6, 0.34, 0.1, 6); b.cyl('hull', 0.42, 0.46, 0.16, [-1.2, B.top + 0.08, -0.9], HULL2, 10); for (const [y, r] of [[2.2, 0.5], [2.8, 0.36], [3.3, 0.24]]) { b.tube('dark', [-1.2 - r, B.top + y, -0.9], [-1.2 + r, B.top + y, -0.9], 0.018, 0x9a9d95, 4); b.tube('dark', [-1.2, B.top + y, -0.9 - r], [-1.2, B.top + y, -0.9 + r], 0.018, 0x9a9d95, 4); } b.slab('hull', 0.95, 0.45, 0.7, [1.1, B.top, -1.1], 0x9c9a8d); b.sign('vent', [1.1, B.top + 0.24, -0.74], 0.7, 0.32); b.box('dark', 0.5, 0.06, 0.5, [1.1, B.top + 0.48, -1.1], 0x2d2f2a); }
    if (t === 1) { for (const [x, z, h] of [[-1.45, -0.9, 1.15], [1.55, -1.2, 1.05]]) { b.cyl('hull', 0.2, 0.42, h, [x, B.top + h / 2, z], HULL2, 10); } flood(b, 2.1, B.top + 0.45, 1.75, 0.5); flood(b, 2.65, B.top + 0.4, 0.9, 1.1); b.mast(-2.0, 0.9, B.top, B.top + 1.5, 0.14, 0.07, 3); b.slab('hull', 0.7, 0.3, 1.0, [0.2, B.top, -1.5], 0x9c9a8d); b.sign('vent', [0.2, B.top + 0.32, -1.5], 0.55, 0.85, 0, 0xffffff, -Math.PI / 2); }
    if (t === 2) { // citadel: three stepped tiers, a portal and a slit of the same blue light above it
      const m: Shell = { w: 2.8, d: 2.55, h: 1.7, roof: 0.5, c: 0.9, lip: 0.45 }, u: Shell = { w: 2.1, d: 1.9, h: 1.35, roof: 0.75, c: 0.7, lip: 0.45 }; const M = bunker(b, m, HULL, B.top - 0.05), U = bunker(b, u, HULL, M.top - 0.05);
      porch(b, s.d - 0.1, { w: 1.5, h: 2.5, glow: CYAN, deep: 0.55, room: 1.7 }); b.slab('hull', 1.15, 2.05, 0.4, [0, B.top + 0.05, m.d - 0.2], HULL2, 0.1); b.box('glow', 0.5, 1.5, 0.05, [0, B.top + 1.05, m.d + 0.01], CYAN); for (const k of [-1, 1]) b.box('dark', 0.05, 1.6, 0.09, [k * 0.13, B.top + 1.05, m.d + 0.02], 0x20262a);
      spire(b, -0.75, U.top, -0.35, 2.5); spire(b, 0.75, U.top, -0.35, 1.9); for (const k of [1, -1]) { spire(b, k * 2.1, B.top, -1.55, 1.4); flood(b, k * 2.35, B.top + 0.4, 1.5, k * 0.5); b.barrier(k * 2.05, f - 0.42, 0.13, Math.PI / 2, 1.7); b.barrier(k * 1.35, f - 1.15, 0.13, 0.12 * k, 1.1); b.tube('dark', [k * (s.w - 0.4), B.top + 0.1, 0.9], [k * (m.w - 0.25), M.top - 0.6, 0.6], 0.07, STEEL); }
    }
  },
  supply(b, t) {
    if (t === 0) { // fenced yard: tarped crates and a fuel tank
      ground(b, F, 0, 3); const e = F - 0.72, g = DOOR_M; b.loft('hull', [{ y: 0.14, w: e, d: e, c: 0.9 }, { y: 0.18, w: e - 0.03, d: e - 0.03, c: 0.9 }], 0x7c7a6e); const P: [number, number][] = [[g, e], [e - 0.7, e], [e, e - 0.7], [e, 0], [e, -e + 0.7], [e - 0.7, -e], [0, -e], [-e + 0.7, -e], [-e, -e + 0.7], [-e, 0], [-e, e - 0.7], [-e + 0.7, e], [-g, e]];
      for (let i = 0; i < P.length - 1; i++) b.fence(P[i], P[i + 1], 0.7, 2.65); for (const k of [1, -1]) { b.tube('dark', [k * g, 0.15, e], [k * g, 2.95, e], 0.07, 0x7d8078, 8); b.fence([k * g, e], [k * (g + 0.12), e + 0.0], 0.25, 2.5, false); b.fence([k * g, e], [k * (g - 0.12), e - 1.15], 0.25, 2.5); } b.tube('dark', [-g, 2.95, e], [g, 2.95, e], 0.06, 0x7d8078, 8); b.box('hull', 1.9, 0.42, 0.06, [0, 3.2, e], 0x6e6d62); b.sign('supply', [0, 3.2, e + 0.035], 1.75, 0.34);
      tarped(b, -1.75, 0.18, -1.7, 1.5, 1.35, 1.35); tarped(b, -1.95, 0.18, 0.15, 1.15, 0.85, 1.2); crate(b, -1.85, 0.18, 1.6, 0.8, 0.2); crate(b, -1.8, 0.76, 1.58, 0.6, -0.15); crate(b, 0.1, 0.18, -2.2, 0.75, 0.1); drum(b, 0.85, 0.18, -2.35); drum(b, 1.45, 0.18, -2.4); drum(b, 1.15, 0.18, -1.85, 0x8a4a32);
      b.cyl('hull', 0.62, 0.62, 2.1, [1.75, 1.05, 0.25], 0xc4c5bd, 20, [Math.PI / 2, 0, 0]); for (const s of [1, -1]) { b.geo('hull', new THREE.SphereGeometry(0.62, b.q ? 18 : 10, 6, 0, 6.2832, 0, Math.PI / 2).scale(1, 0.36, 1), [1.75, 1.05, 0.25 + s * 1.05], 0xc4c5bd, [s * Math.PI / 2, 0, 0]); b.box('dark', 1.0, 0.5, 0.16, [1.75, 0.42, 0.25 + s * 0.65], DARK); b.cyl('dark', 0.64, 0.64, 0.05, [1.75, 1.05, 0.25 + s * 0.65], 0x55574f, 20, [Math.PI / 2, 0, 0]); }
      b.cyl('dark', 0.16, 0.16, 0.18, [1.75, 1.74, 0.25], 0x55574f, 10); b.tube('dark', [1.75, 1.8, 0.25], [1.05, 1.8, 0.25], 0.04, 0xb23c2a); b.tube('dark', [1.05, 1.8, 0.25], [1.05, 0.2, 0.25], 0.04, 0xb23c2a); b.sign('skull', [1.12, 1.1, 0.75], 0.42, 0.42, -Math.PI / 2); crate(b, 1.9, 0.18, 2.05, 0.7, -0.1);
    }
    if (t === 1) { // depot: an open bay under a roof with cargo and a crane
      ground(b, F, 0, 4, 1.45); const W = 2.5, H = 1.95, s: Shell = { ...PAD_S, h: 2.75, door: [W, H] }, B = bunker(b, s), z = s.d; porch(b, z - 0.1, { w: W, h: H, glow: 0xb5722c, lit: 0.55, deep: 0.35, room: 2.2 }); for (const [x, y, q] of [[-0.8, 0, 1.7], [-0.1, 0, 1.75], [-0.45, 0.42, 1.7], [0.85, 0, 1.1]]) crate(b, x, 0.17 + y, z - q, 0.58, 0.1 * x); for (const q of [0.4, 1.4]) b.box('glow', 1.5, 0.04, 0.12, [0, 0.15 + H - 0.06, z - q], 0xffe0b0);
      board(b, 'supply', s, 2.7); sideKit(b, s.w, 1); sideKit(b, s.w, -1);
      for (let i = 0; i < 3; i++) b.slab('hull', 0.42, 0.5, 0.95, [s.w + 0.18, 0.15 + i * 0.5, 0.9 - (i % 2) * 0.12], 0x6f7355, 0.04); for (const [x, q, y] of [[-2.35, 2.5, 0], [-2.85, 2.05, 0], [-2.95, 2.62, 0], [2.35, 2.62, 0]]) drum(b, x * 0.93, 0.15 + y, q, x < -2.9 ? 0x8a4a32 : 0x55603f);
      railing(b, B.rw + 0.1, B.rd + 0.1, B.top); tarped(b, -1.0, B.top, 0.75, 1.35, 0.7, 0.95); tarped(b, -1.15, B.top, -0.75, 1.0, 0.95, 1.1); crate(b, 0.55, B.top, 1.15, 0.6, 0.1); drum(b, 0.2, B.top, -1.1); drum(b, -0.2, B.top, -1.45); b.cyl('hull', 0.52, 0.6, 0.35, [1.05, B.top + 0.17, -0.55], HULL2, 14); b.sign('hazard', [1.05, B.top + 0.16, 0.06], 0.75, 0.16);
    }
    if (t === 2) { // hub: heavy deck and a gantry crane over the containers
      ground(b, F, 0, 0); const e = F - 0.05, y = 0.95; b.loft('hull', [{ y: 0.12, w: e, d: e, c: 1.05 }, { y: 0.4, w: e, d: e, c: 1.05 }, { y: y - 0.12, w: e - 0.3, d: e - 0.3, c: 1, s: 0.8 }, { y: y - 0.1, w: e - 0.12, d: e - 0.12, c: 1.05, s: 1.1 }, { y, w: e - 0.12, d: e - 0.12, c: 1.05 }], HULL2);
      for (const [x, z, a] of [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]]) for (const u of [-0.55, 0, 0.55]) { const px = x * (e - 0.1) + z * u * e, pz = z * (e - 0.1) + x * u * e; if (z === 1 && u >= 0) continue; b.box('hull', 0.5, 0.72, 0.3, [px, 0.5, pz], HULL, [0, a, 0]); b.box('glow', 0.3, 0.05, 0.02, [px + x * 0.16, 0.66, pz + z * 0.16], AMBER, [0, a, 0]); }
      for (let i = 0; i < 4; i++) b.slab('hull', DOOR_M * 2, 0.2 + i * 0.2, 0.36, [0, 0.12, e - 0.1 - i * 0.34], 0x8f8d80, 0.02); b.sign('supply', [1.95, 0.6, e - 0.06], 1.2, 0.24, 0, 0xffffff, -0.3); b.sign('hazard', [-1.95, 0.6, e - 0.06], 1.3, 0.2, 0, 0xffffff, -0.3);
      for (const s of [1, -1]) { for (const u of [1, -1]) { b.beam('hull', [s * 2.75, y, u * 2.3], [s * 2.45, 5.3, u * 0.75], 0.36, 0.42, HULL); b.slab('hull', 0.75, 0.28, 0.75, [s * 2.75, y, u * 2.3], HULL2, 0.05); b.box('glow', 0.07, 0.3, 0.2, [s * 2.95, 1.75, u * 2.02], AMBER); } b.beam('hull', [s * 2.45, 5.3, -1.0], [s * 2.45, 5.3, 1.0], 0.4, 0.45, HULL2); b.beam('hull', [s * 2.62, 3.1, -1.45], [s * 2.62, 3.1, 1.45], 0.16, 0.2, HULL2); }
      for (const u of [0.5, -0.5]) { b.beam('hull', [-3.55, 5.62, u], [3.55, 5.62, u], 0.26, 0.42, HULL); for (let i = 0; i < 7; i++) b.box('dark', 0.05, 0.36, 0.29, [-3.1 + i * 1.03, 5.62, u], DARK); } for (const x of [-3.5, 0.0, 3.5]) b.box('hull', 0.2, 0.3, 1.2, [x, 5.6, 0], HULL2); b.slab('hull', 1.1, 0.75, 1.15, [1.6, 5.84, 0], HULL, 0.08); b.box('glow', 0.04, 0.22, 0.75, [1.04, 6.25, 0], WARM); b.mast(1.9, 0.3, 6.58, 7.7, 0.1, 0.05, 3); b.sign('hazard', [0, 5.62, 0.64], 1.9, 0.2);
      const cont = (x: number, z: number, L: number, tint: number, yy = y) => { b.box('cor', L, 1.05, 0.95, [x, yy + 0.55, z], tint); for (const s of [1, -1]) for (const q of [1, -1]) { b.box('dark', 0.08, 1.1, 0.08, [x + s * L / 2, yy + 0.55, z + q * 0.47], 0x3d3f38); } for (const q of [1, -1]) for (const h of [0.03, 1.07]) b.box('dark', L, 0.07, 0.07, [x, yy + h, z + q * 0.47], 0x3d3f38); };
      cont(-0.85, -1.65, 2.6, 0xc7a06a); cont(1.65, -1.7, 1.5, 0x9fb0a0); crate(b, 1.7, y, 1.55, 0.75, 0.1); crate(b, -2.25, y, 1.55, 0.7, -0.15); drum(b, -1.6, y, 1.9, 0x8a4a32); drum(b, 2.5, y, 1.0);
    }
  },
  reactor(b, t) {
    ground(b, F, 0, t === 2 ? 4 : 5, DOOR_M, t === 2 ? (x, z) => z > F - 1.4 && Math.abs(x) < 2.7 : undefined); const s: Shell = t === 2 ? { ...PAD_S, door: [1.25, 2.15] } : PAD_S, B = bunker(b, s); sideKit(b, s.w, 1, CYAN); sideKit(b, s.w, -1); board(b, 'reactor', s, 2.1); b.sign('volt', [-1.65, 1.75, s.d - 0.09], 0.42, 0.42);
    porch(b, s.d - 0.1, t === 2 ? { glow: 0xe0933a, lit: 0.8 } : {}); const y = B.top;
    if (t === 0) { b.loft('hull', [{ y, w: 1.05, d: 1.05, c: 0.42 }, { y: y + 0.3, w: 0.98, d: 0.98, c: 0.4 }, { y: y + 0.36, w: 0.8, d: 0.8, c: 0.33, s: 1.15 }], HULL2); b.cyl('hull', 0.55, 0.68, 0.45, [0, y + 0.58, 0], HULL, 12); b.geo('hull', new THREE.SphereGeometry(0.55, 14, 6, 0, 6.2832, 0, Math.PI / 2).scale(1, 0.55, 1), [0, y + 0.8, 0], HULL2); for (let i = 0; i < 6; i++) { const a = i * 1.047; b.tube('dark', [Math.cos(a) * 0.9, y + 0.3, Math.sin(a) * 0.9], [Math.cos(a) * 0.9, y + 0.95, Math.sin(a) * 0.9], 0.03, 0x85887f, 5); } b.geo('dark', new THREE.TorusGeometry(0.9, 0.025, 5, 24), [0, y + 0.95, 0], 0x85887f, [Math.PI / 2, 0, 0]); b.tube('dark', [0, y + 1.05, 0], [0, y + 2.1, 0], 0.045, 0x85887f); for (const q of [1.35, 1.6]) b.cyl('dark', 0.13, 0.13, 0.04, [0, y + q, 0], 0x85887f, 10); }
    if (t === 1) { cooling(b, -1.05, y, -0.85, 0.98, 3.1); cooling(b, 1.1, y, -0.7, 0.92, 2.75); cage(b, 0, y, 1.05, 0.42, 1.0); for (const k of [1, -1]) { b.tube('dark', [k * 0.45, y + 0.2, 1.05], [k * 1.3, y + 0.2, 0.95], 0.08, STEEL); b.tube('dark', [k * 1.3, y + 0.2, 0.95], [k * 1.3, y + 0.2, 0.2], 0.08, STEEL); } b.tube('dark', [-0.35, y + 0.16, -0.4], [0.5, y + 0.16, -0.2], 0.1, STEEL); railing(b, B.rw + 0.1, B.rd + 0.1, y); }
    if (t === 2) { b.loft('hull', [{ y, w: 0.95, d: 0.95, c: 0.35, z: -0.25 }, { y: y + 0.7, w: 0.85, d: 0.85, c: 0.33, z: -0.25 }, { y: y + 0.78, w: 0.98, d: 0.98, c: 0.38, z: -0.25, s: 1.1 }, { y: y + 0.95, w: 0.95, d: 0.95, c: 0.37, z: -0.25 }], HULL2); cage(b, 0, y + 0.95, -0.25, 0.78, 1.95); b.mast(0, -0.25, y + 3.1, y + 4.3, 0.16, 0.04, 4); cooling(b, -1.45, y, -0.95, 0.6, 1.9); cooling(b, 1.45, y, -0.95, 0.6, 1.9); cooling(b, 0.0, y, 1.15, 0.5, 1.45);
      for (const k of [1, -1]) { b.barrier(k * 1.85, F - 0.4, 0.13, Math.PI / 2, 1.5); b.tube('dark', [k * 0.9, y + 0.35, -0.3], [k * 1.4, y + 0.35, -0.35], 0.09, STEEL); b.box('dark', 0.16, 0.5, 0.16, [k * 1.75, y + 0.25, 0.9], DARK); b.geo('dark', new THREE.SphereGeometry(0.12, 10, 7), [k * 1.75, y + 0.6, 0.9], 0xb9a26a); } }
  },
  barracks(b, t) {
    if (t === 0) { // long hut: rusty corrugated roof over plate walls
      ground(b, F, 0, 5); const w = 2.75, d = 2.35, h = 2.35; b.loft('hull', [{ y: 0.15, w, d, c: 0.12 }, { y: 0.65, w, d, c: 0.12 }, { y: 0.7, w: w - 0.1, d: d - 0.1, c: 0.1, s: 1.12 }, { y: 0.15 + h, w: w - 0.14, d: d - 0.14, c: 0.1, s: 0.72 }], 0x9a8f7e, false);
      b.loft('cor', [{ y: 0.05 + h, w: w + 0.22, d: d + 0.24, c: 0.05, s: 0.7 }, { y: 0.14 + h, w: w + 0.22, d: d + 0.24, c: 0.05 }, { y: 0.95 + h, w: w - 0.55, d: d - 1.15, c: 0.05, s: 1.1 }, { y: 1.0 + h, w: w - 0.62, d: d - 1.22, c: 0.05 }], 0xc3b8a4);
      for (const [x, z, a, e, q] of [[-0.9, 0, 1.2, 0.95, 0], [1.05, -0.25, 0.9, 1.1, 0]]) { b.box('rust', a, 0.035, e, [x, 1.03 + h, z], 0xd2b9a4); void q; } b.slab('hull', 0.55, 0.3, 0.55, [0.2, 1.0 + h, 0.3], HULL2); b.cyl('dark', 0.12, 0.12, 0.7, [-1.75, 1.3 + h, -0.4], 0x55503f, 10); b.cyl('dark', 0.2, 0.05, 0.14, [-1.75, 1.7 + h, -0.4], 0x55503f, 10);
      for (const u of [-2.0, -1.2, 1.2, 2.0]) { b.box('hull', 0.16, h - 0.1, 0.12, [u, 0.15 + h / 2, d - 0.04], HULL2); b.box('hull', 0.16, h - 0.1, 0.12, [u, 0.15 + h / 2, -d + 0.04], HULL2); } porch(b, d - 0.2, { deep: 0.35, h: 1.95 }); b.sign('barracks', [1.62, 2.15, d - 0.07], 0.72, 0.15);
      for (const k of [1, -1]) { b.sign('vent', [k * (w - 0.1), 1.75, 0.6], 0.8, 0.5, k * Math.PI / 2); b.box('rust', 0.03, 0.7, 0.9, [k * (w - 0.08), 1.6, -0.75], 0xc7ab95); b.sign('vent', [k * 1.62, 1.6, d - 0.09], 0.55, 0.42); }
    } else {
      ground(b, F, 0, t === 2 ? 4 : 3, DOOR_M, t === 2 ? (x, z) => z > F - 1.4 && Math.abs(x) < 2.7 : undefined); const s: Shell = { ...PAD_S, h: t === 2 ? 2.85 : 2.6, door: t === 2 ? [1.6, 2.2] : [1.5, 1.95] }, B = bunker(b, s), y = B.top; sideKit(b, s.w, 1); sideKit(b, s.w, -1); board(b, t === 2 ? 'academy' : 'barracks', s, 2.3);
      if (t === 1) { // drill yard: fence, lit door, watchtower
        porch(b, s.d - 0.1, { w: 1.5, h: 1.95, glow: 0xf0a548, lit: 0.85, deep: 0.45 }); const e = F - 0.3, P: [number, number][] = [[1.5, e], [e - 1.0, e], [e, e - 1.0], [e, -e + 1.0], [e - 1.0, -e]]; for (const k of [1, -1]) for (let i = 0; i < P.length - 1; i++) b.fence([P[i][0] * k, P[i][1]], [P[i + 1][0] * k, P[i + 1][1]], 0.75, 2.3); b.fence([-e + 1, -e], [e - 1, -e], 0.75, 2.3, false);
        const tx = 0.35, tz = -0.45, y1 = y + 2.5; b.mast(tx, tz, y, y1, 0.72, 0.5, 3, 0x6a6c62, 0.05); b.slab('hull', 1.75, 0.12, 1.75, [tx, y1, tz], HULL2, 0.04); for (const k of [1, -1]) { b.slab('hull', 1.7, 0.62, 0.08, [tx, y1 + 0.1, tz + k * 0.82], HULL, 0.02); b.slab('hull', 0.08, 0.62, 1.7, [tx + k * 0.82, y1 + 0.1, tz], HULL, 0.02); for (const q of [1, -1]) b.tube('dark', [tx + k * 0.8, y1, tz + q * 0.8], [tx + k * 0.8, y1 + 1.55, tz + q * 0.8], 0.05, 0x5b5d54); }
        b.loft('cor', [{ y: y1 + 1.5, w: 1.12, d: 1.12, c: 0.05, x: tx, z: tz, s: 0.7 }, { y: y1 + 1.58, w: 1.12, d: 1.12, c: 0.05, x: tx, z: tz }, { y: y1 + 2.05, w: 0.12, d: 0.12, c: 0.02, x: tx, z: tz, s: 1.1 }], 0x9c9a88); b.tube('dark', [tx, y1 + 2.0, tz], [tx, y1 + 2.7, tz], 0.025, 0x85887f, 5); for (let i = 0; i < 9; i++) b.box('dark', 0.36, 0.03, 0.03, [tx, y + 0.25 + i * 0.27, tz + 0.74 - i * 0.022], 0x7d8078);
        b.tube('dark', [-2.0, y, 1.1], [-2.0, y + 1.0, 1.1], 0.045, STEEL); b.box('dark', 0.5, 0.36, 0.3, [-2.0, y + 1.1, 1.1], 0x34362f, [0.2, -0.5, 0]); b.box('glow', 0.4, 0.27, 0.02, [-2.08, y + 1.07, 1.25], 0xfff0cc, [0.2, -0.5, 0]); railing(b, B.rw + 0.1, B.rd + 0.1, y);
      } else { // academy: training rack in a lattice cube, two finials, banners, blue portal
        porch(b, s.d - 0.1, { w: 1.6, h: 2.2, glow: CYAN, deep: 0.5 }); for (const k of [1, -1]) { b.sign('banner', [k * 1.55, 1.75, s.d + 0.07], 0.55, 1.4); b.box('dark', 0.66, 0.06, 0.06, [k * 1.55, 2.47, s.d + 0.08], 0x9a7a35); spire(b, k * 1.75, y, 1.0, 1.75); b.barrier(k * 1.95, F - 0.4, 0.13, Math.PI / 2, 1.5); b.barrier(k * (F - 0.4), 1.2, 0.13, 0, 1.5); }
        b.slab('hull', 2.5, 0.3, 1.9, [0, y, -0.55], HULL2, 0.08); const X = 1.0, Z = 0.75, h = 1.9; for (const u of [-1, 0, 1]) for (const v of [-1, 1]) b.beam('dark', [u * X, y + 0.3, -0.55 + v * Z], [u * X, y + 0.3 + h, -0.55 + v * Z], 0.08, 0.08, 0x54564e); for (let i = 0; i <= 3; i++) { const yy = y + 0.34 + i * h / 3; for (const v of [-1, 1]) b.beam('dark', [-X, yy, -0.55 + v * Z], [X, yy, -0.55 + v * Z], 0.07, 0.07, 0x54564e); for (const u of [-1, 0, 1]) b.beam('dark', [u * X, yy, -0.55 - Z], [u * X, yy, -0.55 + Z], 0.07, 0.07, 0x54564e); }
        for (let i = 0; i < 3; i++) for (let j = 0; j < (b.q ? 4 : 2); j++) { const n = b.q ? 4 : 2; b.cyl('hull', 0.17, 0.17, 1.55, [-X + (j + 0.5) * 2 * X / n, y + 0.68 + i * h / 3, -0.55], 0x6d6c62, 12, [Math.PI / 2, 0, 0]); b.cyl('dark', 0.12, 0.12, 0.02, [-X + (j + 0.5) * 2 * X / n, y + 0.68 + i * h / 3, 0.235], 0x15160f, 12, [Math.PI / 2, 0, 0]); } b.tube('dark', [0.7, y + 2.2, -0.9], [0.7, y + 3.3, -0.9], 0.03, 0x85887f, 5); b.tube('dark', [-0.7, y + 2.2, -0.9], [-0.7, y + 2.9, -0.9], 0.03, 0x85887f, 5);
      }
    }
  },
};
const CACHE = new Map<string, Built>();
function built(id: string, tier: number): Built | null { const mk = MAKE[id]; if (!mk) return null; const k = `${id}:${tier}:${matQuality()}`; let r = CACHE.get(k); if (!r) { const b = new Kit(); mk(b, tier); r = b.done(); CACHE.set(k, r); } return r; }
function bagMesh(m: Float32Array, c: Float32Array, n: number) { const im = new THREE.InstancedMesh(bagGeo(), bagMat(), n); im.instanceMatrix = new THREE.InstancedBufferAttribute(m, 16); im.instanceColor = new THREE.InstancedBufferAttribute(c, 3); im.name = 'bld_bags'; im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); return im; }
let bagM: [THREE.Material, THREE.Material] | null = null;
/** The burlap surface without vertex colours (the sacks are tinted per instance). */
function bagMat() { const s = surf('bag'); if (bagM?.[0] !== s) { const m = s.clone() as THREE.MeshStandardMaterial; m.vertexColors = false; bagM = [s, m]; } return bagM![1]; }
export const BUILDING_3D_IDS = Object.keys(MAKE);
/** First-person model of base building `id` at `tier` (0..2), standing on y = 0 inside its footprint, door at +Z. */
export function buildingMesh3d(id: string, tier: number): { root: THREE.Group; height: number } | null {
  const t = Math.max(0, Math.min(2, tier)), r = built(id, t); if (!r) return null; const root = new THREE.Group();
  for (const p of r.parts) { const m = new THREE.Mesh(p.g, surf(p.k)); m.name = 'bld_' + p.k; m.castShadow = p.k !== 'glow' && p.k !== 'sign' && p.k !== 'link'; m.receiveShadow = p.k !== 'glow'; if (p.k === 'link') m.renderOrder = 1; root.add(m); }
  if (r.bags) root.add(bagMesh(r.bags.m, r.bags.c, r.bags.n));
  root.userData.building3d = id + ':' + t; root.userData.textured = true; return { root, height: r.height };
}

// ---------------------------------------------------------------------------------------------- moving parts
/** What the building is doing, for the parts that follow it. */
export interface BaseFx extends TierFx { /** HQ gun: aim (map radians) and recoil 0..1 */ gun?(aim: number, recoil: number): void }
const roofY = (s: Shell) => 0.15 + s.h + s.roof + 0.05;
/** A small group built with the kit (crane jib, gun, dish). */
function piece(name: string, f: (b: Kit) => void) { const b = new Kit(); f(b); const g = new THREE.Group(); g.name = name; for (const p of b.done().parts) { const m = new THREE.Mesh(p.g, surf(p.k)); m.castShadow = p.k !== 'glow'; g.add(m); } return g; }
/** Soft vapour: one draw of camera-facing puffs rising from `src` (x, y, z, radius). */
function steam(src: [number, number, number, number][], n: number, rise: number) {
  const N = src.length * n, pos = new Float32Array(N * 3), a = new Float32Array(N * 3); src.forEach((s, i) => { for (let k = 0; k < n; k++) { const j = i * n + k; pos.set([s[0], s[1], s[2]], j * 3); a.set([k / n + i * 0.13, s[3], (k * 2.4 + i) % 6.283], j * 3); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(src[0][0], src[0][1] + rise / 2, src[0][2]), rise + 3);
  const u = { t: { value: 0 }, vh: { value: 700 } }, m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `uniform float t, vh; attribute vec3 a; varying float k; void main() { k = fract(a.x + t * 0.11); vec3 p = position + vec3(cos(a.z) * a.y * 0.3 + k * k * 1.6, k * ${rise.toFixed(2)}, sin(a.z) * a.y * 0.3 + k * k * 0.5); vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = min(220.0, (a.y * 1.5 + k * 1.9) * projectionMatrix[1][1] * vh * 0.5 / max(0.5, -v.z)); }`,
    fragmentShader: 'varying float k; void main() { vec2 c = gl_PointCoord - 0.5; float d = dot(c, c) * 4.0; if (d > 1.0) discard; float s = 1.0 - d; gl_FragColor = vec4(vec3(0.93, 0.94, 0.95), s * s * 0.30 * smoothstep(0.0, 0.12, k) * (1.0 - k)); }' });
  const pts = new THREE.Points(g, m); pts.name = 'fx_steam'; pts.renderOrder = 3; pts.onBeforeRender = (r) => { u.vh.value = r.getRenderTarget()?.height ?? r.domElement.height; }; return { pts, tick(dt: number) { u.t.value += dt; } };
}
let soft: THREE.Texture | null = null;
/** Light spilling out of a doorway: a soft pool on the ground and a haze in the opening. */
function spill(w: number, h: number, z: number, c: number) {
  soft ??= (() => { const n = 64, cv = document.createElement('canvas'); cv.width = cv.height = n; const x = cv.getContext('2d')!, g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.42)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); return new THREE.CanvasTexture(cv); })();
  const m = halo(c, 0.3), g = new THREE.Group(); m.map = soft; const f = new THREE.Mesh(new THREE.PlaneGeometry(w * 2.4, h * 1.7), m), p = new THREE.Mesh(new THREE.PlaneGeometry(w * 3, 3.4).rotateX(-Math.PI / 2), m); f.position.set(0, h * 0.55, z); p.position.set(0, 0.3, z + 0.7); f.name = p.name = 'fx_portal'; g.add(f, p); return { g, m };
}
const halo = (c: number, o: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
const orb = (r: number, m: THREE.Material, p: V3, name: string) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), m); o.position.set(...p); o.name = name; return o; };
/** The flag on the HQ mast: a sheet from the sign texture that ripples. */
function flag(x: number, y: number, z: number) {
  const g = new THREE.PlaneGeometry(1.35, 0.9, 12, 1), uv = g.attributes.uv, [a, b, w, h] = SIGN.flag, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (a + uv.getX(i) * w) / 1024, 1 - (b + (1 - uv.getY(i)) * h) / 512); g.translate(0.675, 0, 0); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
  const mt = (surf('sign') as THREE.MeshStandardMaterial).clone(); mt.side = THREE.DoubleSide; mt.alphaTest = 0; const m = new THREE.Mesh(g, mt); m.name = 'hq_flag'; m.position.set(x, y, z); m.castShadow = true; m.frustumCulled = false;
  return { m, tick(t: number) { for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 1.35; p.setZ(i, Math.sin(u * 7 - t * 5.2) * 0.11 * u + Math.sin(u * 3 - t * 2.1) * 0.08 * u); } p.needsUpdate = true; g.computeVertexNormals(); } };
}
export const BASE_FX: Record<string, (tier: number, glb?: boolean) => BaseFx | null> = {
  /** HQ: the base gun that follows its target; the flag; dishes that search the sky; the citadel's portal light. */
  hq(tier) {
    const group = new THREE.Group(), s = HQ_S[tier], y = tier === 2 ? roofY(s) : roofY(s), gx = tier === 2 ? 0 : 1.55, gz = tier === 2 ? 2.05 : 1.05, twin = tier === 2;
    const head = new THREE.Group(); head.name = 'hq_gun'; head.position.set(tier === 2 ? 1.75 : gx, y, tier === 2 ? 1.95 : gz); void gx; void gz;
    const base = piece('hq_gun_base', (b) => { b.cyl('hull', 0.42, 0.5, 0.2, [0, 0.1, 0], HULL2, 12); }); base.position.copy(head.position); group.add(base);
    const rot = piece('hq_gun_rot', (b) => { b.loft('hull', [{ y: 0.2, w: 0.34, d: 0.4, c: 0.12 }, { y: 0.55, w: 0.34, d: 0.4, c: 0.12, s: 1.1 }, { y: 0.72, w: 0.2, d: 0.26, c: 0.08, s: 1.15 }], HULL); b.box('dark', 0.1, 0.26, 0.5, [-0.38, 0.45, -0.05], OLIVE); b.box('glow', 0.05, 0.05, 0.02, [0.2, 0.62, 0.36], 0xff5a3a); });
    const barrel = piece('hq_gun_barrel', (b) => { for (const k of twin ? [-0.14, 0.14] : [0]) { b.tube('dark', [k, 0.48, 0.3], [k, 0.48, 1.35], 0.05, 0x3a3c36, 9); b.cyl('dark', 0.08, 0.08, 0.2, [k, 0.48, 1.3], 0x2a2c27, 9, [Math.PI / 2, 0, 0]); b.box('dark', 0.13, 0.13, 0.4, [k, 0.48, 0.5], 0x45473f); } });
    head.add(rot, barrel); group.add(head); const fl = tier === 0 ? flag(-0.3, y + 2.35, -0.2) : null; if (fl) { group.add(fl.m, piece('hq_flagpole', (b) => { b.tube('dark', [-0.32, y, -0.2], [-0.32, y + 2.95, -0.2], 0.04, 0xa5a89f, 7); b.geo('dark', new THREE.SphereGeometry(0.07, 8, 6), [-0.32, y + 2.98, -0.2], 0xc9a24a); })); }
    const dish = (r: number, x: number, h: number, z: number) => { const d = new THREE.Group(); d.name = 'hq_dish'; d.position.set(x, y + h, z); const p = piece('dish', (b) => { const q: [number, number][] = []; for (let i = 0; i <= 7; i++) { const u = i / 7; q.push([u * r, u * u * r * 0.38]); } for (let i = 7; i >= 0; i--) { const u = i / 7; q.push([u * r, u * u * r * 0.38 - 0.03]); } b.lathe('hull', q.map(([a, c]) => [Math.max(0.001, a), c] as [number, number]).reverse(), [0, 0, 0], 0xc9c8bc, 26); for (let i = 0; i < 3; i++) { const a = i * 2.094; b.tube('dark', [Math.cos(a) * r * 0.8, r * 0.25, Math.sin(a) * r * 0.8], [0, r * 0.8, 0], 0.018, 0x85887f, 4); } b.cyl('dark', 0.06, 0.09, 0.16, [0, r * 0.8, 0], 0x3a3c36, 8); b.box('dark', 0.22, 0.22, 0.22, [0, -0.12, 0], 0x55574f); }); p.rotation.x = 0.85; d.add(p); group.add(d); return d; };
    const dishes = tier === 1 ? [dish(1.35, -1.45, 1.35, -0.9), dish(0.75, 1.55, 1.2, -1.2)] : []; const light = tier === 2 ? spill(1.5, 2.5, s.d + 0.5, CYAN) : null; if (light) group.add(light.g);
    let t = 0; return { group, gun(aim, recoil) { const want = Math.PI / 2 - aim; let d = (want - head.rotation.y) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; head.rotation.y += d * 0.25; barrel.position.z = -0.16 * recoil; },
      update(dt) { if (!dt) return; t += dt; fl?.tick(t); dishes.forEach((d, i) => { d.rotation.y = Math.sin(t * (0.22 + i * 0.13) + i * 2) * 1.5; }); if (light) light.m.opacity = 0.32 + Math.sin(t * 1.7) * 0.07; } };
  },
  /** Reactor: a breathing core; from tier 1 vapour over the cooling towers and rings round the core; at tier 2 arcs to the insulators. */
  reactor(tier, glb = false) {
    const group = new THREE.Group(), y = roofY(PAD_S); if (tier === 2) group.add(spill(1.25, 2.1, PAD_S.d + 0.4, 0xffa040).g);
    // the TRELLIS.2 reactor (bldg_reactor_trellis.glb, 3.2 m tall) carries its plasma cage around y 2.3 m, lower than the procedural roof these accents were placed for
    const c: V3 = glb ? [0, 2.3, 0] : tier === 0 ? [0, y + 0.95, 0] : tier === 1 ? [0, y + 0.55, 1.05] : [0, y + 1.95, -0.25], r = glb ? [0.2, 0.26, 0.36][tier] : [0.2, 0.27, 0.6][tier];
    const core = orb(r, new THREE.MeshBasicMaterial({ color: tier === 0 ? 0x8fdcff : 0xbdeaff, toneMapped: false }), c, 'reactor_core'), glow = orb(r * 1.45, halo(0x2f9dff, 0.42), c, 'fx_core_glow'), glow2 = orb(r * 2.1, halo(0x2f8dff, 0.13), c, 'fx_core_glow2'); group.add(core, glow, glow2); if (tier === 0) core.scale.y = 0.5;
    const rings: THREE.Mesh[] = []; for (let i = 0; i < tier; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(r * (1.2 + i * 0.13), 0.022, 6, 36), new THREE.MeshBasicMaterial({ color: i ? 0xfff0c0 : 0x9fe4ff, toneMapped: false })); m.name = 'reactor_ring'; m.position.set(...c); group.add(m); rings.push(m); }
    const st = tier === 0 || matQuality() < 1 ? null : glb ? (tier === 1 ? steam([[-0.8, 2.12, 0.1, 0.42], [0.8, 2.12, -0.1, 0.4]], 9, 3.2) : steam([[-0.85, 2.15, 0.1, 0.3], [0.85, 2.15, -0.1, 0.3], [0, 2.0, 0.8, 0.26]], 7, 2.6)) : tier === 1 ? steam([[-1.05, y + 3.1, -0.85, 0.5], [1.1, y + 2.75, -0.7, 0.47]], 9, 5) : steam([[-1.45, y + 1.9, -0.95, 0.32], [1.45, y + 1.9, -0.95, 0.32], [0, y + 1.45, 1.15, 0.27]], 7, 3.6); if (st) group.add(st.pts);
    let roll: (() => void) | null = null; if (tier === 2) { const S = 7, n = 4, a = new Float32Array(n * S * 6), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xa8e2ff, transparent: true, opacity: 0.95, toneMapped: false })); l.name = 'fx_arcs'; l.frustumCulled = false; group.add(l); const to: V3[] = glb ? [[1.0, 1.95, 0.35], [-1.0, 1.95, 0.35], [0.75, 2.05, -0.7], [-0.75, 2.05, -0.7]] : [[1.75, y + 0.68, 0.9], [-1.75, y + 0.68, 0.9], [1.45, y + 1.95, -0.95], [-1.45, y + 1.95, -0.95]];
      roll = () => { let k = 0; for (const e of to) { let px = c[0] + (e[0] - c[0]) * 0.28, py = c[1], pz = c[2]; const sx = px, sy = py, sz = pz; for (let s = 1; s <= S; s++) { const u = s / S, j = s < S ? 0.2 : 0, qx = sx + (e[0] - sx) * u + (Math.random() - 0.5) * j, qy = sy + (e[1] - sy) * u + (Math.random() - 0.5) * j + Math.sin(u * 3.14) * 0.3, qz = sz + (e[2] - sz) * u + (Math.random() - 0.5) * j; a.set([px, py, pz, qx, qy, qz], k); k += 6; px = qx; py = qy; pz = qz; } } g.attributes.position.needsUpdate = true; }; roll(); }
    let t = 0, z = 0; return { group, update(dt) { if (!dt) return; t += dt; const p = 1 + Math.sin(t * (1.6 + tier)) * 0.07; glow.scale.setScalar(p); glow2.scale.setScalar(2 - p); st?.tick(dt); rings.forEach((m, i) => { m.rotation.z += dt * (0.9 + i * 0.5) * (i % 2 ? -1 : 1); m.rotation.x = Math.PI / 2 + Math.sin(t * 0.8 + i * 2) * 0.7; }); if (roll && (z += dt) > 0.07) { z = 0; roll(); } } };
  },
  /** Supply: the depot's roof crane slews with its hook; the hub's gantry lifts a container. */
  supply(tier) {
    if (tier < 1) return null; const group = new THREE.Group(); let t = 0;
    if (tier === 1) { const y = roofY({ ...PAD_S, h: 2.75 }) + 0.35, jib = piece('supply_crane', (b) => { b.loft('hull', [{ y: 0, w: 0.42, d: 0.5, c: 0.1 }, { y: 0.6, w: 0.36, d: 0.45, c: 0.1, s: 1.1 }, { y: 0.75, w: 0.2, d: 0.3, c: 0.06, s: 1.15 }], HULL); b.box('glow', 0.45, 0.16, 0.02, [0, 0.45, 0.47], WARM); b.beam('hull', [0, 0.55, 0.1], [0, 1.75, 2.1], 0.2, 0.26, HULL2); b.beam('dark', [0, 1.75, 2.1], [0, 2.1, 2.75], 0.12, 0.16, 0x55574f); b.tube('dark', [0, 0.2, 0.4], [0, 1.2, 1.35], 0.05, 0xb9bbb2, 8); b.sign('hazard', [0.105, 1.15, 1.1], 1.2, 0.14, Math.PI / 2, 0xffffff); b.box('hull', 0.6, 0.45, 0.35, [0, 0.35, -0.55], HULL2); b.tube('dark', [0, 2.1, 2.72], [0, 1.15, 2.72], 0.012, 0x222320, 4); b.box('dark', 0.12, 0.2, 0.12, [0, 1.08, 2.72], YEL); b.geo('dark', new THREE.TorusGeometry(0.08, 0.022, 5, 10, 4.4), [0, 0.93, 2.72], 0x33352e); });
      jib.position.set(1.05, y, -0.55); group.add(jib); const beacon = orb(0.07, new THREE.MeshBasicMaterial({ color: AMBER, toneMapped: false }), [0, 0.84, 0], 'supply_lamp'), ring = orb(0.2, halo(AMBER, 0.3), [0, 0.84, 0], 'fx_beacon'); jib.add(beacon, ring); return { group, update(dt) { if (!dt) return; t += dt; jib.rotation.y = 0.5 + Math.sin(t * 0.16) * 1.3; const on = (t % 1.1) < 0.5; beacon.visible = ring.visible = on; } }; }
    const L = piece('supply_freight', (b) => { b.box('cor', 2.3, 1.0, 0.95, [0, 0.5, 0], 0x9aa6a8); for (const s of [1, -1]) for (const q of [1, -1]) { b.box('dark', 0.08, 1.05, 0.08, [s * 1.15, 0.5, q * 0.47], 0x3d3f38); b.box('dark', 2.3, 0.07, 0.07, [0, s > 0 ? 1.02 : 0, q * 0.47], 0x3d3f38); } b.sign('volt', [0.7, 0.55, 0.49], 0.4, 0.4); b.box('dark', 2.0, 0.08, 0.7, [0, 1.12, 0], YEL); for (const s of [1, -1]) b.box('glow', 0.06, 0.06, 0.02, [s * 1.0, 0.15, 0.5], 0xff4a2a); });
    const tr = piece('supply_trolley', (b) => { b.slab('hull', 0.95, 0.3, 1.35, [0, 5.84, 0], HULL2, 0.05); for (const s of [1, -1]) b.box('glow', 0.12, 0.08, 0.02, [s * 0.35, 5.98, 0.69], AMBER); }), ropes = [1, -1].map((s) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 5).translate(0, -0.5, 0), surfPlain()); m.position.set(s * 0.6, 5.6, 0); return m; }); const car = new THREE.Group(); car.add(tr, L, ...ropes); group.add(car);
    const place = () => { const c = (t * 0.09) % 1, lift = c < 0.3 ? c / 0.3 : c < 0.7 ? 1 : (1 - c) / 0.3, go = c < 0.3 ? 0 : c < 0.7 ? (c - 0.3) / 0.4 : 1, e = lift * lift * (3 - 2 * lift), k = go * go * (3 - 2 * go); L.position.y = 0.97 + e * 2.6; car.position.x = -0.85 + (Math.floor(t * 0.09) % 2 ? 1 - k : k) * 1.0; for (const r of ropes) r.scale.y = 5.6 - (L.position.y + 1.15); }; place();
    return { group, update(dt) { if (!dt) return; t += dt; place(); } };
  },
  /** Barracks: a searchlight sweeps from the watchtower; the academy's portal glows. */
  barracks(tier) {
    if (tier < 1) return null; const group = new THREE.Group(); let t = 0;
    if (tier === 1) { group.add(spill(1.5, 1.95, PAD_S.d + 0.35, 0xffb050).g); const y = roofY({ ...PAD_S, h: 2.6 }), g = new THREE.Group(); g.name = 'barracks_flood'; g.position.set(0.35, y + 3.3, -0.45); const lamp = piece('barracks_lampbox', (b) => { b.cyl('dark', 0.2, 0.16, 0.34, [0, 0, 0.95], 0x34362f, 12, [Math.PI / 2, 0, 0]); b.cyl('glow', 0.17, 0.17, 0.02, [0, 0, 1.13], 0xfff3d2, 12, [Math.PI / 2, 0, 0]); }); lamp.rotation.x = 0.38; const beam = new THREE.Mesh(new THREE.ConeGeometry(1.5, 9, 20, 1, true).translate(0, -4.5, 0).rotateX(-Math.PI / 2), halo(0xfff0c8, 0.05)); beam.position.z = 1.1; beam.name = 'fx_beam'; (beam.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide; lamp.add(beam); g.add(lamp); group.add(g); const red = orb(0.06, new THREE.MeshBasicMaterial({ color: 0xff3a2a, toneMapped: false }), [0.35, y + 5.25, -0.45], 'barracks_lamp'); group.add(red); return { group, update(dt) { if (!dt) return; t += dt; g.rotation.y = Math.sin(t * 0.35) * 1.4; red.visible = (t % 1.4) < 0.3; } }; }
    const p = spill(1.6, 2.2, PAD_S.d + 0.45, CYAN); group.add(p.g); return { group, update(dt) { if (!dt) return; t += dt; p.m.opacity = 0.32 + Math.sin(t * 1.5) * 0.07; } };
  },
};
let plain: THREE.Material | null = null;
function surfPlain() { return (plain ??= new THREE.MeshBasicMaterial({ color: 0x20211d })); }
/** Concrete block under a building whose ground falls away: same outline as its slab, `d` metres deep. */
export function foundation(half: number, d: number): THREE.Group {
  const g = piece('pad_foundation', (b) => b.loft('conc', [{ y: -d, w: half, d: half, c: 1.15, s: 0.75 }, { y: 0, w: half - 0.01, d: half - 0.01, c: 1.15 }], 0xa8a599, false)); g.children.forEach((m) => { m.name = 'pad_foundation'; }); return g;
}
/** Scaffold shown while a building goes up or is upgraded: tubes, planks and an amber lamp, `h` metres tall round half size `f`. */
export function scaffold(f: number, h: number): THREE.Group {
  const g = piece('scaffold', (b) => { const e = f - 0.55, n = 3, lv = Math.max(1, Math.round(h / 1.9)), H = lv * 1.9; for (const s of [1, -1]) for (const ax of [0, 1]) { const P = (u: number, y: number, o = 0): V3 => (ax ? [s * (e + o), y, u * e] : [u * e, y, s * (e + o)]); for (let i = 0; i <= n; i++) { const u = -1 + (2 * i) / n; if (!ax && s > 0 && Math.abs(u) < 0.5) { /* the way in stays open */ } b.tube('dark', P(u, 0), P(u, H + 0.9), 0.035, 0xb39a4a, 6); }
    for (let l = 1; l <= lv; l++) { const y = l * 1.9; b.tube('dark', P(-1, y), P(1, y), 0.03, 0xa9aca3, 5); b.tube('dark', P(-1, y + 0.8), P(1, y + 0.8), 0.025, 0xa9aca3, 5); b.beam('bag', P(-1, y + 0.03, -0.25), P(1, y + 0.03, -0.25), 0.5, 0.05, 0x9a7a4e); } b.tube('dark', P(-1, 0.1), P(-1 + 2 / n, 1.9), 0.022, 0xa9aca3, 5); b.tube('dark', P(1, 0.1), P(1 - 2 / n, 1.9), 0.022, 0xa9aca3, 5); } });
  g.name = 'scaffold'; return g;
}
