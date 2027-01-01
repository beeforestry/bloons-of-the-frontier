// t288: tunnels in first person. The ground over an open ramp is cut out of whichever ground mesh is there (each triangle clipped to the
// ramp's outline, its pieces outside kept), and a dug trench, a timbered mouth and a passage with lanterns are put in. The floors are the
// heights feet stand on (data/terrain.ts). Loaded with the craters' chunk; nothing is made or drawn while there is no tunnel.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TUNNEL, along, covered, floorAt, rampAt, spot, type Tunnel } from '../data/tunnels';
import { bareH } from '../data/terrain';
import type { Game } from '../game/Game';
import { assetUrl } from '../assetUrl';
import { groundTex } from './groundTex';

export interface TunnelWorld {
  occl: { add(o: THREE.Object3D): void; drop(o: THREE.Object3D): void; pending: number }; phys: () => { add(o: THREE.Object3D): void; drop(o: THREE.Object3D): void } | null;
  /** every ground mesh there is now, crater patches too */ ground: () => THREE.Mesh[]; /** a ground mesh changed near these spots: new collider */ collide: (m: THREE.Mesh, at: { x: number; y: number; r: number }[]) => void;
  /** a fresh one: earth flies at both mouths */ burst: (x: number, y: number, z: number) => void;
}
interface Cut { m: THREE.Mesh; at: number[]; tri: number[]; patch: THREE.Mesh | null }
const W = TUNNEL.w, H = TUNNEL.head, R = TUNNEL.ramp, STEP = 0.5, LAMP = 5;
const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const smooth = (x: number) => x * x * (3 - 2 * x);
const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };

/** A strip of quads with light of its own: aLit = how much daylight gets there, how much of a lantern. */
class Sheet {
  p: number[] = []; uv: number[] = []; lit: number[] = []; ix: number[] = [];
  /** rows x cols points from f, facing the side from which (row, col) runs clockwise when `flip` */
  grid(rows: number, cols: number, f: (i: number, j: number) => { p: [number, number, number]; uv: [number, number]; lit: [number, number] }, flip = false) {
    const o = this.p.length / 3; for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { const q = f(i, j); this.p.push(...q.p); this.uv.push(...q.uv); this.lit.push(...q.lit); }
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = o + i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1; this.ix.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); }
  }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aLit', new THREE.Float32BufferAttribute(this.lit, 2)); g.setIndex(this.ix); g.computeVertexNormals(); return g; }
}
/** Daylight that fades down the passage, and the lanterns' warm light: both baked, so nothing costs a light. */
function litMat(map: THREE.Texture, tint: THREE.Color): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ map, color: tint, /* the sun meets some of these sheets from the front: they stop it from either side */ shadowSide: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aLit; varying vec2 vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLit;').replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * vLit.x + diffuseColor.rgb * vec3(1.0, 0.56, 0.22) * vLit.y;');
  };
  m.customProgramCacheKey = () => 'tunnel-lit'; return m;
}

export class Tunnels3d {
  readonly group = new THREE.Group(); stats = { cut: 0, tris: 0, ms: 0 };
  private made = new Map<number, { root: THREE.Group; solid: THREE.Mesh[] }>(); private cuts: Cut[] = []; private ver = 0; private open = true; private first = true; private S: number;
  private mats: { earth: THREE.Material; /** it covers the seam, for the sun too */ lip: THREE.Material; floor: THREE.Material; wood: THREE.Material; glow: THREE.Material; clod: THREE.Material } | null = null;
  constructor(private g: Game, scene: THREE.Scene, private w: TunnelWorld, private light: boolean) { this.S = g.map.mpp ?? 0.05; this.group.name = 'tunnels'; scene.add(this.group); }

  /** Put the ground back as it was (before the craters work on it). */
  close() { if (!this.cuts.length && !this.g.tunnels.list.length) return; this.restore(); this.open = false; }
  /** What is cut out of a ground mesh now: places in its index, and the corners that belong there. */
  *under(m: THREE.Mesh): Generator<[number, [number, number, number]]> { for (const c of this.cuts) if (c.m === m) for (let k = 0; k < c.at.length; k++) yield [c.at[k], [c.tri[k * 3], c.tri[k * 3 + 1], c.tri[k * 3 + 2]]]; }
  update() {
    const t = this.g.tunnels; if ((t.ver === this.ver && this.open) || this.w.occl.pending) return; const t0 = performance.now(); this.restore(); this.ver = t.ver; this.open = true;
    const now = new Set(t.list.map((q) => q.id)); for (const [id, e] of this.made) if (!now.has(id)) { for (const m of e.solid) { this.w.occl.drop(m); this.w.phys()?.drop(m); } e.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); e.root.removeFromParent(); this.made.delete(id); }
    for (const q of t.list) if (!this.made.has(q.id)) { this.build(q); if (!this.first) for (const t of [R * 0.5, q.len - R * 0.5]) { const p = spot(q, t, 0, this.S); this.w.burst(p.x * this.S, bareH(this.g.map, p.x, p.y), p.y * this.S); } }
    this.first = false;
    if (t.list.length) for (const m of this.w.ground()) this.cut(m, t.list); this.stats.ms = Math.max(this.stats.ms, performance.now() - t0);
  }
  private spots(L: readonly Tunnel[]) { return L.flatMap((q) => [R / 2, q.len - R / 2].map((t) => ({ ...spot(q, t, 0, this.S), r: 2.6 }))); }
  private last: { x: number; y: number; r: number }[] = [];
  private restore() {
    for (const c of this.cuts) { const ix = c.m.geometry.index!, I = ix.array; for (let k = 0; k < c.at.length; k++) { I[c.at[k]] = c.tri[k * 3]; I[c.at[k] + 1] = c.tri[k * 3 + 1]; I[c.at[k] + 2] = c.tri[k * 3 + 2]; } ix.needsUpdate = true;
      if (c.patch) { this.w.occl.drop(c.patch); this.w.phys()?.drop(c.patch); c.patch.removeFromParent(); c.patch.geometry.dispose(); } if (c.m.parent) this.w.collide(c.m, this.last); }
    this.cuts = [];
  }
  /** Clip the ramps' outlines out of one ground mesh. */
  private cut(m: THREE.Mesh, L: readonly Tunnel[]) {
    const geo = m.geometry, ix = geo.index, P = geo.attributes.position as THREE.BufferAttribute; if (!ix || !P || !m.parent) return; if (!geo.boundingBox) geo.computeBoundingBox();
    const I = ix.array, S = this.S, e = m.matrixWorld.elements, ox = e[12], oy = e[13], oz = e[14], B = geo.boundingBox!;
    const boxes = L.flatMap((q) => [[0, R], [q.len - R, q.len]].map(([t0, t1]) => { const c = [[t0, -W], [t1, -W], [t1, W], [t0, W]].map(([t, s]) => { const p = spot(q, t, s, S); return [p.x * S - ox, p.y * S - oz]; }); return { c, x0: Math.min(...c.map((p) => p[0])), x1: Math.max(...c.map((p) => p[0])), z0: Math.min(...c.map((p) => p[1])), z1: Math.max(...c.map((p) => p[1])) }; })).filter((b) => b.x1 > B.min.x && b.x0 < B.max.x && b.z1 > B.min.z && b.z0 < B.max.z);
    if (!boxes.length) return; const cut: Cut = { m, at: [], tri: [], patch: null }, names = Object.keys(geo.attributes), at = names.map((n) => geo.attributes[n] as THREE.BufferAttribute), pos = names.indexOf('position'), size = at.reduce((n, a) => n + a.itemSize, 0), off: number[] = []; at.reduce((n, a, i) => ((off[i] = n), n + a.itemSize), 0);
    const out: number[] = [], vert = (v: number) => { const r: number[] = []; for (const a of at) for (let k = 0; k < a.itemSize; k++) r.push(a.getComponent(v, k)); return r; }, X = off[pos], Z = X + 2, mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);
    for (let o = 0; o < ix.count; o += 3) {
      const a = I[o], b = I[o + 1], c = I[o + 2]; if (a === b || b === c || a === c) continue; const ax = P.getX(a), bx = P.getX(b), cx = P.getX(c), lx = Math.min(ax, bx, cx), hx = Math.max(ax, bx, cx); let polys: number[][][] | null = null;
      for (const q of boxes) {
        if (hx <= q.x0 || lx >= q.x1) continue; const az = P.getZ(a), bz = P.getZ(b), cz = P.getZ(c); if (Math.max(az, bz, cz) <= q.z0 || Math.min(az, bz, cz) >= q.z1) continue;
        if (!polys) { const mx = (ax + bx + cx) / 3 + ox, mz = (az + bz + cz) / 3 + oz; if (Math.abs(bareH(this.g.map, mx / S, mz / S) - (P.getY(a) + P.getY(b) + P.getY(c)) / 3 - oy) > 1.6) break; polys = [[vert(a), vert(b), vert(c)]]; } // (not a sea floor far below)
        const next: number[][][] = [];
        for (let poly of polys) for (let i = 0; i < 4 && poly.length > 2; i++) { // what lies outside each edge is kept, the rest goes on to the next edge; what is left after four is the hole
          const [x0, z0] = q.c[i], [x1, z1] = q.c[(i + 1) % 4], d = poly.map((v) => (x1 - x0) * (v[Z] - z0) - (z1 - z0) * (v[X] - x0)), inn: number[][] = [], ext: number[][] = [];
          for (let k = 0; k < poly.length; k++) { const n = (k + 1) % poly.length; (d[k] >= 0 ? inn : ext).push(poly[k]); if (d[k] >= 0 !== d[n] >= 0) { const v = mix(poly[k], poly[n], d[k] / (d[k] - d[n])); inn.push(v); ext.push(v); } }
          if (ext.length > 2) next.push(ext); poly = inn;
        }
        polys = next;
      }
      if (!polys) continue; cut.at.push(o); cut.tri.push(a, b, c); for (const p of polys) for (let k = 2; k < p.length; k++) out.push(...p[0], ...p[k - 1], ...p[k]);
    }
    if (!cut.at.length) return; for (const o of cut.at) I[o + 1] = I[o + 2] = I[o]; ix.needsUpdate = true; this.cuts.push(cut); this.stats.cut++;
    const n = out.length / size; if (n) { const g = new THREE.BufferGeometry(); names.forEach((name, i) => { const a = at[i], arr = new (a.array.constructor as Float32ArrayConstructor)(n * a.itemSize), q = new THREE.BufferAttribute(arr, a.itemSize, a.normalized); for (let v = 0; v < n; v++) for (let k = 0; k < a.itemSize; k++) q.setComponent(v, k, out[v * size + off[i] + k]); g.setAttribute(name, q); });
      g.setIndex(Array.from({ length: n }, (_, i) => i)); const p = (cut.patch = new THREE.Mesh(g, m.material)); p.name = 'tunnel_ground'; p.receiveShadow = m.receiveShadow; p.castShadow = m.castShadow; p.renderOrder = m.renderOrder; p.matrixAutoUpdate = false; p.matrix.copy(m.matrixWorld); this.group.add(p); p.updateMatrixWorld(true); if (m.name !== 'crater_earth') { this.w.occl.add(p); this.w.phys()?.add(p); } }
    this.last = this.spots(L); if (m.name !== 'crater_earth') this.w.collide(m, this.last);
  }

  private kit() {
    if (this.mats) return this.mats; const tl = new THREE.TextureLoader(), wood = tl.load(assetUrl('assets/tex/wood.webp')); wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.colorSpace = THREE.SRGBColorSpace; wood.anisotropy = 4; const dirt = groundTex('dirt');
    return (this.mats = { earth: litMat(dirt, new THREE.Color(0.85, 1.0, 1.25)), lip: litMat(dirt, new THREE.Color(0.85, 1.0, 1.25)), floor: litMat(dirt, new THREE.Color(0.7, 0.82, 1.02)), wood: litMat(wood, new THREE.Color(0.8, 0.98, 1.3)), glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.25, 0.5) }), clod: new THREE.MeshLambertMaterial({ map: dirt }) });
  }
  private build(q: Tunnel) {
    const S = this.S, M = this.kit(), root = new THREE.Group(), o0 = spot(q, 0, 0, S), ox = o0.x * S, oz = o0.y * S, c = Math.cos(q.a), n = Math.sin(q.a), id = q.id * 17 + q.x, ground = (x: number, y: number) => bareH(this.g.map, x, y), top = (t: number, s: number) => { const p = spot(q, t, s, S); return ground(p.x, p.y); };
    root.name = 'tunnel'; root.position.set(ox, 0, oz); const at = (t: number, s: number, y: number): [number, number, number] => [t * c - s * n, y, t * n + s * c]; const L = q.len, in0 = R, in1 = L - R;
    const floor = (t: number) => covered(q, t) ? floorAt(q, t, S, ground) : top(t, 0) - rampAt(q, t);
    const nL = Math.max(2, Math.round((in1 - in0) / LAMP)), lamps = Array.from({ length: nL }, (_, i) => in0 + ((i + 0.5) * (in1 - in0)) / nL);
    const lit = (t: number, s: number, y: number): [number, number] => { const d = covered(q, t) ? Math.min(t - in0, in1 - t) : -1, day = d < 0 ? 1 - 0.45 * Math.min(1, Math.max(0, top(t, s) - y) / TUNNEL.deep) : 0.05 + 0.5 * Math.exp(-d / 2.1); let w = 0; for (const l of lamps) { const r2 = (t - l) ** 2 + (s - 0.75) ** 2 + (y - floor(t) - 1.95) ** 2; w += 1.5 / (0.55 + r2); } return [day, Math.min(1.9, w) * (d < 0 ? 0.35 : 1)]; };
    const N = Math.round(L / (this.light ? STEP * 1.6 : STEP)), T = (i: number) => (i / N) * L, rough = (a: number, b: number, k: number) => (noise(a * 1.7 + id, b * 1.7) - 0.5) * k + (noise(a * 5 + id, b * 5) - 0.5) * k * 0.35;
    // floor: the walking height, with low ruts at the sides
    const F = new Sheet(); F.grid(N, 6, (i, j) => { const t = T(i), s = ((j / 6) * 2 - 1) * (W + 0.05), f = (covered(q, t) ? floor(t) : top(t, s) - rampAt(q, t)), e = Math.abs(s) / W, y = f + (e > 0.8 ? 0.09 : 0) + rough(t, s + 9, 0.05) * Math.min(1, t, L - t); return { p: at(t, s, y), uv: [t * 0.5, s * 0.5], lit: lit(t, s, y) }; });
    // sides: from the floor to the grass in the ramps, to the roof in the passage
    const E = new Sheet(), cols = this.light ? 4 : 7;
    const side = (k: number, t0: number, t1: number, roof: boolean) => { const m = Math.max(2, Math.round((t1 - t0) / (this.light ? 0.8 : STEP))); E.grid(m, cols, (i, j) => { const t = t0 + ((t1 - t0) * i) / m, v = j / cols, lo = (covered(q, t) && roof ? floor(t) : top(t, k * W) - rampAt(q, t)) - 0.05, hi = roof ? floor(t) + H + 0.1 : top(t, k * W) + 0.01, y = lo + (hi - lo) * v, b = rough(t, y + k * 7, 0.2) * Math.sin(v * Math.PI) * Math.min(1, (hi - lo) / 1.2) * Math.min(1, Math.abs(t - in0) * 0.9, Math.abs(t - in1) * 0.9), s = k * (W + 0.03 + b); return { p: at(t, s, y), uv: [t * 0.5, y * 0.5], lit: lit(t, s, y) }; }, k < 0); };
    for (const k of [-1, 1]) { side(k, 0, in0, false); side(k, in1, L, false); side(k, in0, in1, true); }
    { const m = Math.max(2, Math.round((in1 - in0) / (this.light ? 0.8 : STEP))); E.grid(m, 6, (i, j) => { const t = in0 + ((in1 - in0) * i) / m, s = ((j / 6) * 2 - 1) * (W + 0.1), y = floor(t) + H + 0.12 * (1 - (s / W) ** 2) + rough(t, s + 31, 0.14); return { p: at(t, s, y), uv: [t * 0.5, s * 0.5], lit: lit(t, s, y) }; }, true); }
    for (const [t, d] of [[in0, -1], [in1, 1]]) E.grid(3, 8, (i, j) => { const s = ((j / 8) * 2 - 1) * (W + 0.05), lo = floor(t) + H - 0.05, hi = top(t, s) + 0.02, y = lo + ((hi - lo) * i) / 3, z = i === 0 || i === 3 ? 0 : rough(s, y + 50, 0.16); return { p: at(t + d * (0.02 + Math.abs(z)), s, y), uv: [s * 0.5, y * 0.5], lit: [0.8, 0] }; }, d > 0);
    // a lip of thrown-up earth over the cut's edge
    const lip = new Sheet(), ring: [number, number, number, number][] = []; const edge = (t0: number, s0: number, t1: number, s1: number, nt: number, ns: number) => { const k = Math.max(2, Math.round(Math.hypot(t1 - t0, s1 - s0) / 0.35)); for (let i = 0; i <= k; i++) ring.push([t0 + ((t1 - t0) * i) / k, s0 + ((s1 - s0) * i) / k, nt, ns]); };
    for (const end of [0, 1]) { const Z = (t: number) => (end ? L - t : t), u = end ? -1 : 1; ring.length = 0; edge(Z(0.15), -W, Z(R), -W, 0, -1); edge(Z(R), -W, Z(R), W, u, 0); edge(Z(R), W, Z(0.15), W, 0, 1); const K = ring.length - 1;
      lip.grid(K, 4, (i, j) => { const [t, s, nt, ns] = ring[i], f = Math.min(1, Math.min(i, K - i) / 4), v = j / 4, wide = (0.5 + 0.5 * noise(i * 0.45 + id, end * 9)) * (0.4 + 0.6 * f), d = -0.07 + v * wide, tt = t + nt * d, ss = s + ns * d, y = top(tt, ss) + Math.sin(Math.min(1, v * 1.15) * Math.PI) * (0.07 + 0.13 * noise(i * 0.7, id + end)) * f + (j === 4 ? -0.05 : j === 0 ? -0.06 : 0.01); return { p: at(tt, ss, y), uv: [tt * 0.5, ss * 0.5], lit: [1, 0] }; }, !end); }
    // the same earth seen from inside: closes the slit over the mouth's beam
    for (const [t, d] of [[in0, -1], [in1, 1]]) E.grid(1, 8, (i, j) => { const S1 = ((j / 8) * 2 - 1) * (W + 0.12), y = floor(t) + H - 0.05 + i * 0.4; return { p: at(t + d * 0.01, S1, y), uv: [S1 * 0.5, y * 0.5], lit: lit(t - d * 0.01, S1, y) }; }, d < 0);
    // timber: a frame every two metres, boards along the roof, a heavier frame at each mouth
    const beams: THREE.BufferGeometry[] = [], box = (len: number, h: number, d: number, t: number, y: number, s: number, tilt = 0, yaw = 0) => { const g = new THREE.BoxGeometry(d, h, len), uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.25 + hash(t, s) , uv.getY(i) * Math.max(len, h) * 0.5); g.rotateX(tilt).rotateY(yaw).translate(t, y, s); const P = g.attributes.position as THREE.BufferAttribute, l: number[] = []; for (let i = 0; i < P.count; i++) { const a = P.getX(i), b = P.getZ(i), yy = P.getY(i); l.push(...lit(a, b, yy)); } g.setAttribute('aLit', new THREE.Float32BufferAttribute(l, 2)); g.applyMatrix4(new THREE.Matrix4().makeRotationY(-q.a)); beams.push(g); };
    const sets = Math.max(2, Math.round((in1 - in0) / 2)); for (let i = 0; i <= sets; i++) { const t = in0 + ((in1 - in0) * i) / sets, f = floor(t), m = i === 0 || i === sets, d = m ? 0.22 : 0.16, r = () => (hash(id, i * 7 + beams.length) - 0.5) * 0.05; for (const k of [-1, 1]) box(d, H, d, t + r(), f + H / 2 - 0.02, k * (W - d / 2 + 0.03), r()); box(2 * W + (m ? 0.5 : 0.1), d, d + 0.02, t, f + H - d / 2, 0, r() * 0.4); if (m) for (const k of [-1, 1]) box(0.1, 0.62, 0.1, t, f + H - 0.42, k * (W - 0.36), k * 0.78); }
    for (let t = in0; t < in1 - 0.3; t += 2) { const l = Math.min(2, in1 - t); for (let k = 0; k < (this.light ? 4 : 6); k++) { const s = -W + 0.24 + (k * (2 * W - 0.48)) / (this.light ? 3 : 5); if (hash(id + k, t) < 0.16) continue; box(0.3, 0.035, l * (0.94 + 0.05 * hash(k, t)), t + l / 2, floor(t + l / 2) + H + 0.02 - 0.01 * (k % 2), s, 0, (hash(t, k) - 0.5) * 0.04); } }
    const wood = mergeGeometries(beams)!; beams.forEach((b) => b.dispose());
    const glow = lamps.map((t) => new THREE.CylinderGeometry(0.055, 0.065, 0.15, 8).translate(t * c - 0.75 * n, floor(t) + H - 0.42, t * n + 0.75 * c)), iron = lamps.flatMap((t) => [new THREE.CylinderGeometry(0.03, 0.09, 0.06, 8).translate(t * c - 0.75 * n, floor(t) + H - 0.31, t * n + 0.75 * c), new THREE.CylinderGeometry(0.08, 0.08, 0.03, 8).translate(t * c - 0.75 * n, floor(t) + H - 0.51, t * n + 0.75 * c), new THREE.CylinderGeometry(0.008, 0.008, 0.26, 4).translate(t * c - 0.75 * n, floor(t) + H - 0.16, t * n + 0.75 * c)]);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, name: string, cast = true) => { const o = new THREE.Mesh(g, m); o.name = name; o.castShadow = cast; o.receiveShadow = true; root.add(o); this.stats.tris += (g.index ? g.index.count : g.attributes.position.count) / 3; return o; };
    const solid = [add(F.done(), M.floor, 'tunnel_floor', false), add(E.done(), M.earth, 'tunnel_earth')]; add(lip.done(), M.lip, 'tunnel_lip'); add(wood, M.wood, 'tunnel_wood'); add(mergeGeometries(glow)!, M.glow, 'tunnel_lamp', false); add(mergeGeometries(iron)!, new THREE.MeshLambertMaterial({ color: 0x2b2622 }), 'tunnel_iron', false);
    const each = this.light ? 24 : 70, clods = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), M.clod, each), D = new THREE.Object3D(); for (let i = 0; i < each; i++) { const e = i & 1, u = hash(id, i) * (R + 1.2) - 0.4, t = e ? L - u : u, s = (hash(i, id) < 0.5 ? -1 : 1) * (W + 0.1 + 0.9 * hash(i, id + 3) ** 1.5), z = 0.035 + 0.13 * hash(i, 9) ** 3; D.position.set(...at(t, s, top(t, s) + z * 0.4)); D.rotation.set(i, i * 2.1, i * 0.7); D.scale.set(z * 1.2, z * 0.8, z); D.updateMatrix(); clods.setMatrixAt(i, D.matrix); } clods.name = 'tunnel_clods'; clods.castShadow = !this.light; clods.receiveShadow = true; root.add(clods);
    this.group.add(root); root.updateMatrixWorld(true); root.traverse((o) => { o.matrixAutoUpdate = false; }); for (const m of solid) { this.w.occl.add(m); this.w.phys()?.add(m); } this.made.set(q.id, { root, solid });
  }
  info() { return { ...this.stats, tunnels: this.made.size, cuts: this.cuts.length, open: this.open && this.ver === this.g.tunnels.ver }; }
  dispose() { this.restore(); for (const e of this.made.values()) e.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); this.made.clear(); for (const m of Object.values(this.mats ?? {})) m.dispose(); this.group.removeFromParent(); }
}
/** Is this spot of grass gone (an open ramp, or the earth thrown up beside it)? */
export const dug = (L: readonly Tunnel[], x: number, y: number, S: number) => L.some((q) => { const { t, s } = along(q, x, y, S); return Math.abs(s) < W + 0.45 && t > -0.2 && t < q.len + 0.2 && (!covered(q, t) || Math.min(t - R, q.len - R - t) < 0.45); });
