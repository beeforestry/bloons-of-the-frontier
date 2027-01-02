// DESTRUCTION step 2, in first person: craters are real holes in the ground. The triangles of the ground meshes under a crater are taken
// out and put back as a finer patch of the same material, pushed down into a bowl with a rim; loose earth is laid over it. The heights
// come from the same function feet, wheels and shots use (dentAt through setDents), so what you see is what you stand in.
// Nothing stalls a frame: the ground's triangles are sorted into squares beforehand (groundBins.ts), the picture of the earth is painted
// over a few frames before the hole opens, so is the new piece of ground worked out (only the swap is one step), and a big ground's collider is remade a square or two a frame.
// Works on any indexed ground mesh, so the files that build the terrain stay as they are. Its own chunk, loaded with the 3D view.
import * as THREE from 'three';
import type { MeshBVH } from 'three-mesh-bvh';
import { CRATER, dentAt, type Crater } from '../data/craters';
import { bareH, floorH } from '../data/terrain';
import type { Game } from '../game/Game';
import { REACH, SOIL, craterSteps } from '../render/cratersFx';
import { GroundBins } from './groundBins';
import { groundTex } from './groundTex';
import { finish, slice, type Steps } from './slices';

export interface CraterWorld {
  occl: { add(o: THREE.Object3D): void; drop(o: THREE.Object3D): void; pending: number };
  phys: () => { add(o: THREE.Object3D): void; drop(o: THREE.Object3D): void } | null;
  /** the ground, coarse and fine */ ground: () => (THREE.Object3D | null | undefined)[];
  /** t288: about to change the ground, so whoever else cut it puts it back first */ before?: () => void; /** t288: the triangles they have cut out of a mesh (place in its index, its three corners) */ under?: (m: THREE.Mesh) => Iterable<[number, [number, number, number]]>; /** a fresh hole: throw some earth about */ dug: (c: Crater, y: number) => void;
}
type Geo = THREE.BufferGeometry & { boundsTree?: MeshBVH };
/** What was cut out of one ground mesh, and the patch lying there instead. */
interface Cut { at: number[]; tri: number[]; patch: THREE.Mesh | null; soil: THREE.Mesh[] }
/** What is about to change in one ground mesh. */
interface Plan { m: THREE.Mesh; geo: Geo; made: [Crater, Cut][] }
interface Soil { key: string; mat: THREE.Material; tex: THREE.Texture }
/** A collider with more indices than this is remade in tiles, so a new hole costs one of them and not the whole land. */
const BIG = 60000, TILE = 24;
/** The ground is opened up, and loose earth lies, this far out (bowl radii). */
const OUT = 1.9;

/** Milliseconds a frame for sorting, painting and colliders; for working out the new ground. */
const PACE = 3, DIG = 5;

const _v = new THREE.Vector3(), keyOf = (q: Crater) => q.x + ',' + q.y + ',' + q.r;
export class Craters3d {
  readonly group = new THREE.Group(); stats = { cuts: 0, patches: 0, tris: 0, ms: 0, last: 0 };
  private ver = -1; private had: Crater[] = []; private cuts = new Map<THREE.Mesh, Map<number, Cut>>(); private soils = new Map<number, Soil>(); private clods: THREE.InstancedMesh | null = null;
  private S: number; private detail = { value: groundTex('dirt') }; private first = true;
  constructor(private g: Game, scene: THREE.Scene, private w: CraterWorld, private light: boolean) { this.S = g.map.mpp ?? 0.05; this.group.name = 'craters'; scene.add(this.group);
    const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; const m = new THREE.Mesh(new THREE.PlaneGeometry(), this.mat(t)); m.name = 'crater_warm'; m.visible = false; this.group.add(m); } // never drawn: its shader is built behind the deploy curtain
  private bins = new Map<THREE.BufferGeometry, { s: Steps<GroundBins> | null; b: GroundBins | null }>(); private painting: { key: string; s: Steps<HTMLCanvasElement> } | null = null; private idle = 0;
  /** Sort the ground meshes that aren't yet, for about `ms`. True = all done. */
  private sort(ms: number): boolean {
    const end = performance.now() + ms; for (const m of this.meshes()) { const geo = m.geometry as Geo; let e = this.bins.get(geo); if (!e || (e.b && e.b.tree !== geo.boundsTree && !this.cuts.get(m)?.size)) this.bins.set(geo, (e = { s: GroundBins.make(geo, TILE), b: null }));
      while (!e.b) { const r = e.s!.next(); if (r.done) { e.b = r.value; e.s = null; } else if (performance.now() >= end) return false; } }
    return true;
  }

  update() {
    if (this.w.occl.pending) return; // (the ray index sorts a mesh's triangles once: wait until it has)
    const c = this.g.craters, t0 = performance.now(), note = () => { this.stats.last = performance.now() - t0; this.stats.ms = Math.max(this.stats.ms, this.stats.last); };
    if (this.job) { if (slice(this.job, this.first ? 12 : this.dig)) this.job = null; note(); return; }
    if (c.ver === this.ver) { if (this.todo.size) this.tile(PACE); else if (this.idle-- <= 0 && this.sort(PACE)) this.idle = 60; return; }
    if (!this.sort(this.first ? 12 : PACE * 2)) { note(); return; }
    for (const q of c.list) if (this.soils.get(q.id)?.key !== keyOf(q)) { if (this.paint(q, this.first ? 12 : PACE)) this.soil(q); note(); return; } // the picture first, then the hole
    this.job = this.change(); if (slice(this.job, this.first ? 12 : this.dig)) this.job = null; note();
  }
  private job: Steps | null = null; /** tests: 0 = a single step a frame */ dig = DIG;
  /** From the craters shown to those there are now. Works on a copy of the list: another blast meanwhile is the next change. */
  private *change(): Steps {
    const key = keyOf, ver = this.g.craters.ver, L = this.g.craters.list.map((q) => ({ ...q })), now = new Set(L.map(key)), was = new Set(this.had.map(key)), changed = [...L.filter((q) => !was.has(key(q))), ...this.had.filter((q) => !now.has(key(q)))], fresh = this.first ? [] : L.filter((q) => !was.has(key(q)));
    const mates = [...changed, ...L.filter((q) => !changed.includes(q) && changed.some((o) => Math.hypot(o.x - q.x, o.y - q.y) * this.S < (o.r + q.r) * OUT))].sort((a, b) => a.id - b.id); // a neighbour's rim reaches into this one's patch; by number, so the shared ground goes to the same one whatever came first
    const plans: Plan[] = []; if (changed.length) for (const m of this.meshes()) if (changed.some((q) => this.near(m, q))) { plans.push(yield* this.plan(m, mates, L)); yield; }
    if (plans.length) this.w.before?.(); for (const p of plans) if (p.m.geometry === p.geo) this.swap(p, mates); else for (const [, k] of p.made) this.lift(k); // (all in one step, or there would be gaps)
    this.first = false; this.ver = ver; this.had = L; if (!changed.length) return; yield;
    this.lay(); for (const q of fresh) this.w.dug(q, floorH(this.g.map, q.x, q.y));
  }
  private meshes() { const out: THREE.Mesh[] = []; for (const r of this.w.ground()) r?.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry.index && m.geometry.attributes.normal && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && !(m.material as THREE.Material).transparent) out.push(m); }); return out; }
  private near(m: THREE.Mesh, q: Crater) {
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox!, e = m.matrixWorld.elements, x = q.x * this.S - e[12], z = q.y * this.S - e[14], R = q.r * OUT + 0.1; return x > b.min.x - R && x < b.max.x + R && z > b.min.z - R && z < b.max.z + R;
  }
  /** What to cut out of a ground mesh under the craters in `mates`, and the patches to lay there. Changes nothing yet: what `mates` and the tunnels have cut out is read as if it were back. */
  private *plan(m: THREE.Mesh, mates: Crater[], all: Crater[]): Steps<Plan> {
    const geo = m.geometry as Geo, I = geo.index!.array, S = this.S, mine = mates.filter((q) => all.includes(q) && this.near(m, q)), had = this.cuts.get(m), back = new Map<number, [number, number, number]>(this.w.under?.(m) ?? []); for (const q of mates) { const old = had?.get(q.id), t = old?.tri; if (old) for (let k = 0; k < old.at.length; k++) back.set(old.at[k], [t![k * 3], t![k * 3 + 1], t![k * 3 + 2]]); }
    const P = geo.attributes.position as THREE.BufferAttribute, ox = m.matrixWorld.elements[12], oy = m.matrixWorld.elements[13], oz = m.matrixWorld.elements[14], made: [Crater, Cut][] = mine.map((q) => [q, { at: [], tri: [], patch: null, soil: [] }]);
    if (made.length) this.bins.get(geo)!.b!.near(mine.map((q) => ({ x: q.x * S - ox, z: q.y * S - oz, r: q.r * OUT })), (o) => {
      const r = back.get(o), a = r ? r[0] : I[o], b = r ? r[1] : I[o + 1], c = r ? r[2] : I[o + 2]; if (a === b || b === c || a === c) return; const ax = P.getX(a) + ox, bx = P.getX(b) + ox, cx = P.getX(c) + ox, az = P.getZ(a) + oz, bz = P.getZ(b) + oz, cz = P.getZ(c) + oz; let cut: Cut | null = null;
      for (const [q, k] of made) { const x = q.x * S, z = q.y * S, R = q.r * OUT, dx = Math.max(Math.min(ax, bx, cx) - x, 0, x - Math.max(ax, bx, cx)); if (dx >= R) continue; const dz = Math.max(Math.min(az, bz, cz) - z, 0, z - Math.max(az, bz, cz)); if (dx * dx + dz * dz < R * R) { cut = k; break; } }
      if (!cut) return; const mx = (ax + bx + cx) / 3 / S, mz = (az + bz + cz) / 3 / S, y = (P.getY(a) + P.getY(b) + P.getY(c)) / 3 + oy; if (Math.abs(bareH(this.g.map, mx, mz) - y) > 1.2) return; // (a sea floor or the coarse land sunk under the fine one)
      cut.at.push(o); cut.tri.push(a, b, c);
    });
    for (const [q, cut] of made) { if (!cut.at.length) continue; yield; const close = all.filter((o) => Math.hypot(o.x - q.x, o.y - q.y) * S < (o.r + q.r) * OUT + 6), p = (cut.patch = yield* this.patch(m, cut, close));
      for (const o of close) { yield; const e = this.earth(p, o); if (e) cut.soil.push(e); } }
    return { m, geo, made };
  }
  /** Put the ground mesh back together under `mates`, then open it as planned. */
  private swap({ m, geo, made }: Plan, mates: Crater[]) {
    const ix = geo.index!, I = ix.array as Uint16Array | Uint32Array, ph = this.w.phys(); let had = this.cuts.get(m), touched = false; if (!had) this.cuts.set(m, (had = new Map()));
    for (const q of mates) { const old = had.get(q.id); if (!old) continue; for (let k = 0; k < old.at.length; k++) { const o = old.at[k]; I[o] = old.tri[k * 3]; I[o + 1] = old.tri[k * 3 + 1]; I[o + 2] = old.tri[k * 3 + 2]; } this.lift(old); had.delete(q.id); touched = true; }
    for (const [q, cut] of made) { const p = cut.patch; if (!p) continue; touched = true; for (const o of cut.at) I[o + 1] = I[o + 2] = I[o]; had.set(q.id, cut); this.group.add(p, ...cut.soil); p.updateMatrixWorld(true); this.w.occl.add(p); ph?.add(p); }
    if (!touched) return; ix.needsUpdate = true; this.stats.cuts++; if (ph) { if (ix.count > BIG) this.tiled(m, mates, ph); else { ph.drop(m); ph.add(m); } }
  }
  /** t288: every ground mesh now, the patches in the craters too. */
  grounds() { return [...this.meshes(), ...(this.group.children as THREE.Mesh[]).filter((m) => m.name === 'crater_ground' || m.name === 'crater_earth')]; }
  /** t288: this ground mesh changed near these spots: its collider again. */
  collide(m: THREE.Mesh, at: { x: number; y: number; r: number }[]) { const ph = this.w.phys(); if (!ph) return; if (m.geometry.index!.count > BIG && this.bins.get(m.geometry)?.b) this.tiled(m, at, ph); else { ph.drop(m); ph.add(m); } }
  private tiles = new Map<THREE.Mesh, Map<string, THREE.Mesh>>(); /** squares still to be made; `whole` = the mesh's old collider stays until the last one is in */ private todo = new Map<THREE.Mesh, { want: Set<string>; whole: boolean }>();
  /** The collider of a big ground mesh, in squares of TILE metres: only those near a changed crater are built again, a few ms a frame. */
  private tiled(m: THREE.Mesh, near: { x: number; y: number; r: number }[], ph: NonNullable<ReturnType<CraterWorld['phys']>>) {
    const all = !this.tiles.has(m), job = this.todo.get(m) ?? { want: new Set<string>(), whole: all }, rest = job.want; job.want = new Set(); if (all) this.tiles.set(m, new Map());
    for (const q of near) { const R = q.r * OUT + 7, x = q.x * this.S - m.matrixWorld.elements[12], z = q.y * this.S - m.matrixWorld.elements[14]; for (let i = Math.floor((x - R) / TILE); i <= (x + R) / TILE; i++) for (let j = Math.floor((z - R) / TILE); j <= (z + R) / TILE; j++) job.want.add(i + ',' + j); }
    for (const k of all ? this.bins.get(m.geometry)!.b!.tiles(TILE) : rest) job.want.add(k); this.todo.set(m, job);
  }
  private tile(ms: number) {
    const end = performance.now() + ms, ph = this.w.phys(); if (!ph) { this.todo.clear(); return; }
    for (const [m, job] of this.todo) { const I = m.geometry.index!.array, P = m.geometry.attributes.position as THREE.BufferAttribute, T = this.tiles.get(m)!, B = this.bins.get(m.geometry)?.b; if (!B) { this.todo.delete(m); continue; }
      for (const k of job.want) { job.want.delete(k); const was = T.get(k); if (was) { ph.drop(was); was.removeFromParent(); was.geometry.dispose(); T.delete(k); }
        const [i, j] = k.split(',').map(Number), at = new Map<number, number>(), V: number[] = [], J: number[] = []; for (const o of B.tile(i, j, TILE)) { if (I[o] === I[o + 1]) continue; for (let n = 0; n < 3; n++) { const v = I[o + n]; let u = at.get(v); if (u == null) { u = V.length / 3; at.set(v, u); V.push(P.getX(v), P.getY(v), P.getZ(v)); } J.push(u); } }
        if (J.length) { const t = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(V), 3)), this.plain); t.geometry.setIndex(J); t.matrixAutoUpdate = false; t.matrix.copy(m.matrixWorld); this.unseen.add(t); t.updateMatrixWorld(true); T.set(k, t); ph.add(t); }
        if (performance.now() >= end) break; }
      if (job.want.size) return; if (job.whole) ph.drop(m); this.todo.delete(m); }
  }
  private unseen = new THREE.Group(); private plain = new THREE.MeshBasicMaterial();
  private lift(c: Cut) { for (const e of c.soil) { e.removeFromParent(); e.geometry.dispose(); } c.soil = []; if (!c.patch) return; this.w.occl.drop(c.patch); this.w.phys()?.drop(c.patch); c.patch.removeFromParent(); c.patch.geometry.dispose(); c.patch = null; }
  /** The cut triangles again, each split n x n, every vertex attribute carried along, pushed down into the craters. */
  private *patch(m: THREE.Mesh, cut: Cut, L: Crater[]): Steps<THREE.Mesh> {
    const src = m.geometry.attributes as Record<string, THREE.BufferAttribute>, P = src.position, S = this.S, ox = m.matrixWorld.elements[12], oz = m.matrixWorld.elements[14]; let edge = 0;
    for (let k = 0; k < cut.tri.length; k += 3) for (let j = 0; j < 3; j++) { const a = cut.tri[k + j], b = cut.tri[k + ((j + 1) % 3)]; edge = Math.max(edge, Math.hypot(P.getX(a) - P.getX(b), P.getZ(a) - P.getZ(b))); }
    const n = Math.max(1, Math.min(12, Math.ceil(edge / (this.light ? 0.85 : 0.5)))), per = ((n + 1) * (n + 2)) / 2, T = cut.at.length, count = per * T, geo = new THREE.BufferGeometry(), bary: number[] = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) bary.push(1 - (i + j) / n, i / n, j / n);
    for (const [name, a] of Object.entries(src)) { const z = a.itemSize, A = a.array as Float32Array, out = new (A.constructor as Float32ArrayConstructor)(count * z), round = !(A instanceof Float32Array);
      for (let t = 0, w = 0; t < T; t++) { if (t % 64 === 63) yield; const p = cut.tri[t * 3] * z, q = cut.tri[t * 3 + 1] * z, r = cut.tri[t * 3 + 2] * z; for (let v = 0; v < per; v++) { const u0 = bary[v * 3], u1 = bary[v * 3 + 1], u2 = bary[v * 3 + 2]; for (let c = 0; c < z; c++) { const x = A[p + c] * u0 + A[q + c] * u1 + A[r + c] * u2; out[w++] = round ? Math.round(x) : x; } } }
      geo.setAttribute(name, new THREE.BufferAttribute(out, z, a.normalized)); }
    const pos = geo.attributes.position as THREE.BufferAttribute, nor = geo.attributes.normal as THREE.BufferAttribute, col = geo.attributes.color as THREE.BufferAttribute | undefined, e = 0.06 / S;
    for (let i = 0; i < count; i++) { if (i % 512 === 511) yield; const x = (pos.getX(i) + ox) / S, y = (pos.getZ(i) + oz) / S, d = dentAt(L, x, y, S); if (!d) continue; pos.setY(i, pos.getY(i) - d);
      const gx = (dentAt(L, x + e, y, S) - dentAt(L, x - e, y, S)) / 0.12, gz = (dentAt(L, x, y + e, S) - dentAt(L, x, y - e, S)) / 0.12; _v.set(nor.getX(i), nor.getY(i), nor.getZ(i)); if (_v.y > 0.01) _v.multiplyScalar(1 / _v.y); _v.x += gx; _v.z += gz; _v.normalize(); nor.setXYZ(i, _v.x, _v.y, _v.z); if (col && d > 0) col.setX(i, col.getX(i) * (1 - 0.22 * Math.min(1, d))); }
    const idx = new Uint32Array(n * n * 3 * T); let k = 0;
    for (let t = 0; t < T; t++) { let row = t * per; for (let i = 0; i < n; i++) { const len = n - i + 1; for (let j = 0; j < len - 1; j++) { idx[k++] = row + j; idx[k++] = row + len + j; idx[k++] = row + j + 1; if (j < len - 2) { idx[k++] = row + j + 1; idx[k++] = row + len + j; idx[k++] = row + len + j + 1; } } row += len; } }
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); const out = new THREE.Mesh(geo, m.material); out.name = 'crater_ground'; out.receiveShadow = m.receiveShadow; out.castShadow = m.castShadow; out.matrixAutoUpdate = false; out.matrix.copy(m.matrixWorld); this.stats.patches++; this.stats.tris += idx.length / 3; return out;
  }

  // ------------------------------------------------------------------ loose earth
  private mat(tex: THREE.Texture) {
    const m = new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    m.onBeforeCompile = (sh) => { sh.uniforms.tEarth = this.detail; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vEa;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEa = position.xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vEa; uniform sampler2D tEarth;').replace('#include <map_fragment>', `#include <map_fragment>
  { vec3 ea = texture2D(tEarth, vEa * 0.55).rgb * 0.6 + texture2D(tEarth, vEa.yx * 0.17 + 0.3).rgb * 0.4; float el = dot(ea, vec3(0.3, 0.6, 0.1)) / 0.13; diffuseColor.rgb *= clamp(el, 0.45, 1.7); diffuseColor.a = smoothstep(0.12, 0.7, diffuseColor.a * (0.55 + 0.5 * el)); }`); };
    m.customProgramCacheKey = () => 'crater-earth'; return m;
  }
  /** Paint a crater's picture for about `ms`; true once it can be used. */
  private paint(c: Crater, ms: number): boolean { const key = keyOf(c); if (this.made?.key === key) return true; if (this.painting?.key !== key) this.painting = { key, s: this.art(c) }; const end = performance.now() + ms; do { const r = this.painting!.s.next(); if (r.done) { this.made = { key, cv: r.value }; this.painting = null; return true; } } while (performance.now() < end); return false; }
  private made: { key: string; cv: HTMLCanvasElement } | null = null; private art(c: Crater) { return craterSteps(c, this.g.map.id, (this.light ? 56 : 96) / (c.r * REACH), true); }
  /** The picture of a crater's bare earth, made once. */
  private soil(c: Crater) {
    const key = keyOf(c), was = this.soils.get(c.id); if (was?.key === key) return was.mat; if (was) this.drop(was);
    const tex = new THREE.CanvasTexture(this.made?.key === key ? this.made.cv : finish(this.art(c))); this.made = null; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const mat = this.mat(tex); this.soils.set(c.id, { key, mat, tex }); return mat;
  }
  /** Bare earth over one crater: the very triangles of the patch, so it can't sink into the ground. */
  private earth(patch: THREE.Mesh, c: Crater): THREE.Mesh | null {
    const P = patch.geometry.attributes.position as THREE.BufferAttribute, src = patch.geometry.index!.array, x = c.x * this.S - patch.matrix.elements[12], z = c.y * this.S - patch.matrix.elements[14], n = P.count, U = new Float32Array(n * 2), near = new Uint8Array(n), I: number[] = [], R = c.r * OUT;
    for (let i = 0; i < n; i++) { const dx = P.getX(i) - x, dz = P.getZ(i) - z, w = this.wide(c); near[i] = dx * dx + dz * dz < R * R ? 1 : 0; U[i * 2] = 0.5 + dx / w; U[i * 2 + 1] = 0.5 - dz / w; }
    for (let k = 0; k < src.length; k += 3) if (near[src[k]] || near[src[k + 1]] || near[src[k + 2]]) I.push(src[k], src[k + 1], src[k + 2]); if (!I.length) return null;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', P); geo.setAttribute('normal', patch.geometry.attributes.normal); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(I), 1) : new THREE.BufferAttribute(new Uint16Array(I), 1));
    const m = new THREE.Mesh(geo, this.soil(c)); m.name = 'crater_earth'; m.receiveShadow = true; m.renderOrder = 1; m.matrixAutoUpdate = false; m.matrix.copy(patch.matrix); return m;
  }
  /** Width (m) of the ground a crater's picture covers: an odd number of pixels, the crater in the middle one. */
  private wide(c: Crater) { const k = (this.light ? 56 : 96) / (c.r * REACH); return (Math.ceil(c.r * REACH * k) * 2 + 1) / k; }
  private lay() {
    const L = this.had, here = new Set(L.map((c) => c.id)); for (const [id, s] of this.soils) if (!here.has(id)) { this.drop(s); this.soils.delete(id); }
    this.scatter(L, (x, z) => floorH(this.g.map, x / this.S, z / this.S));
  }
  private drop(s: Soil) { s.mat.dispose(); s.tex.dispose(); }
  private scatter(L: readonly Crater[], H: (x: number, z: number) => number) {
    const each = this.light ? 8 : 22; if (!this.clods) { const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const k = 0.8 + 0.35 * Math.abs(Math.sin(p.getX(i) * 7 + p.getY(i) * 5 + p.getZ(i) * 9)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.75, p.getZ(i) * k); } g.computeVertexNormals();
      this.clods = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ map: groundTex('dirt') }), each * CRATER.cap); this.clods.name = 'crater_clods'; this.clods.frustumCulled = false; this.clods.castShadow = !this.light; this.clods.receiveShadow = true; this.group.add(this.clods); }
    const o = new THREE.Object3D(), col = new THREE.Color(), soil = SOIL[this.g.map.id] ?? SOIL.morro; let n = 0;
    for (const c of L) { let s = (c.id * 7919 + c.x * 31 + c.y) % 2147483647 || 1; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); r(); r();
      for (let i = 0; i < each; i++) { const a = r() * 6.283, d = c.r * (0.25 + 1.45 * Math.sqrt(r())), z = 0.035 + 0.15 * r() ** 3, x = c.x * this.S + Math.cos(a) * d, y = c.y * this.S + Math.sin(a) * d, t = 0.75 + 0.5 * r(); o.position.set(x, H(x, y) + z * 0.3, y); o.rotation.set(r() * 6, r() * 6, r() * 6); o.scale.setScalar(z); o.updateMatrix(); this.clods.setMatrixAt(n, o.matrix); this.clods.setColorAt(n++, col.setRGB((soil[0] / 150) * t, (soil[1] / 150) * t, (soil[2] / 150) * t)); } }
    this.clods.count = n; this.clods.instanceMatrix.needsUpdate = true; if (this.clods.instanceColor) this.clods.instanceColor.needsUpdate = true;
  }
  /** Tests / overlay. */
  info() { return { ...this.stats, ms: +this.stats.ms.toFixed(1), last: +this.stats.last.toFixed(1), holes: this.had.length, soils: this.soils.size, cutMeshes: [...this.cuts.values()].filter((m) => m.size).length }; }
  dispose() { this.job = null; for (const m of this.cuts.values()) for (const c of m.values()) this.lift(c); this.cuts.clear(); this.todo.clear(); this.bins.clear(); for (const s of this.soils.values()) this.drop(s); this.soils.clear(); this.clods?.geometry.dispose(); this.group.removeFromParent(); }
}
