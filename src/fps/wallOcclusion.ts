// P1b: conservative occlusion by the masonry faces actually drawn at El Morro.
// Each occluder is the intersection of five half-spaces: four planes through the camera around a covered part of a wall,
// and one plane behind all of that wall's geometry. An object is hidden only when its whole bounding box lies inside one.
import * as THREE from 'three';
import type { Game } from '../game/Game';
import { CRATER } from '../data/craters';

interface Quad { s: number; p: THREE.Vector3[]; minX: number; maxX: number; minZ: number; maxZ: number }
interface Occluder { pl: Float64Array; }
interface Damage { x: number; z: number; r: number }

const BINS = 128;
const TAU = Math.PI * 2;

export function shown(o: THREE.Object3D | null, scene?: THREE.Object3D): boolean {
  if (!o) return false;
  let p: THREE.Object3D | null = o;
  while (p) {
    if (!p.visible) return false;
    if (scene && p === scene) return true;
    if (!p.parent) return !scene;
    p = p.parent;
  }
  return false;
}

export function opaque(m: THREE.Material | THREE.Material[]): boolean {
  return Array.isArray(m) ? m.length > 0 && m.every(x => opaque(x)) :
    m.visible && !m.transparent && m.opacity >= 1 && m.alphaTest === 0 && m.depthWrite && m.depthTest &&
    m.colorWrite && !m.clippingPlanes?.length && !((m as THREE.MeshStandardMaterial).alphaMap) &&
    !((m as THREE.MeshStandardMaterial).displacementMap) && !(m as THREE.MeshStandardMaterial).wireframe;
}

export class BoxVolume {
  cx = 0; cy = 0; cz = 0;
  readonly a = new Float64Array(9);

  /** Transform a local box by an affine matrix. Expansion is relative to each half-size plus a share of the largest size. */
  set(box: THREE.Box3, e: ArrayLike<number>, o = 0, parent: THREE.Matrix4 | null = null, expand = 0, share = 0, extra = 0): void {
    const x = (box.min.x + box.max.x) / 2, y = (box.min.y + box.max.y) / 2, z = (box.min.z + box.max.z) / 2;
    const sx = box.max.x - box.min.x, sy = box.max.y - box.min.y, sz = box.max.z - box.min.z;
    const pad = Math.max(sx, sy, sz) * share;
    let hx = sx / 2 * (1 + expand) + pad, hy = sy / 2 * (1 + expand) + pad, hz = sz / 2 * (1 + expand) + pad;
    let cx = e[o]! * x + e[o + 4]! * y + e[o + 8]! * z + e[o + 12]!;
    let cy = e[o + 1]! * x + e[o + 5]! * y + e[o + 9]! * z + e[o + 13]!;
    let cz = e[o + 2]! * x + e[o + 6]! * y + e[o + 10]! * z + e[o + 14]!;
    const a = this.a;
    for (let k = 0; k < 3; k++) {
      const h = k === 0 ? hx : k === 1 ? hy : hz;
      for (let j = 0; j < 3; j++) a[k * 3 + j] = e[o + k * 4 + j]! * h;
    }
    if (parent) {
      const p = parent.elements;
      const nx = p[0]! * cx + p[4]! * cy + p[8]! * cz + p[12]!;
      const ny = p[1]! * cx + p[5]! * cy + p[9]! * cz + p[13]!;
      const nz = p[2]! * cx + p[6]! * cy + p[10]! * cz + p[14]!;
      for (let k = 0; k < 9; k += 3) {
        const ax = a[k]!, ay = a[k + 1]!, az = a[k + 2]!;
        a[k] = p[0]! * ax + p[4]! * ay + p[8]! * az;
        a[k + 1] = p[1]! * ax + p[5]! * ay + p[9]! * az;
        a[k + 2] = p[2]! * ax + p[6]! * ay + p[10]! * az;
      }
      cx = nx; cy = ny; cz = nz;
    }
    this.extra = extra;
    this.cx = cx; this.cy = cy; this.cz = cz;
  }
  extra = 0;
}

export class WallOcclusion {
  enabled = new URLSearchParams(location.search).get('occlusion') !== '0';
  active = false;
  readonly stats = { quads: 0, disabled: 0, occluders: 0, enemies: 0, scenery: 0, rebuilds: 0 };
  private mesh: THREE.Mesh | null = null;
  private quads: Quad[] = [];
  private runs: Quad[][] = [];
  private signature: unknown[] = [];
  private damageSignature = '';
  private list: Occluder[] = [];
  private pool: Occluder[] = [];
  private bins: number[][] = Array.from({ length: BINS }, () => []);
  private eye = new THREE.Vector3(Infinity, Infinity, Infinity);
  private dirty = true;
  private last = -1;
  private frameCamera = new THREE.Vector3();

  begin(scene: THREE.Scene, camera: THREE.PerspectiveCamera, g: Game | null): void {
    this.active = false;
    this.stats.enemies = this.stats.scenery = 0;
    if (!this.enabled || !g || g.map.id !== 'morro') return;
    let mesh = this.mesh;
    if (!mesh || !shown(mesh, scene)) {
      mesh = (scene.getObjectByName('morro_wall_faces') as THREE.Mesh | undefined) ?? null;
    }
    if (!mesh || !mesh.isMesh || !shown(mesh, scene)) { this.clear(); return; }
    const geo = mesh.geometry, pos = geo.attributes.position, index = geo.index;
    if (!pos || !index || !opaque(mesh.material) || !camera.layers.test(mesh.layers) ||
        scene.overrideMaterial || !Array.isArray(mesh.userData.occluderQuads)) { this.clear(); return; }
    mesh.updateWorldMatrix(true, false);
    const dr = geo.drawRange;
    const sig: unknown[] = [mesh, geo, pos, pos instanceof THREE.InterleavedBufferAttribute ? pos.data.version : pos.version,
      index, index.version, index.array, index.count, dr.start, dr.count, geo.groups.length, ...mesh.matrixWorld.elements];
    const S = g.map.mpp ?? 0.125;
    const damage: Damage[] = [];
    for (const c of g.craters?.list ?? []) damage.push({ x: c.x * S, z: c.y * S, r: c.r * CRATER.edge + 0.5 });
    for (const s of g.blocks?.list ?? []) {
      if (s.n >= s.layout.blocks.length && !s.down) continue;
      const at = s.seat ?? null;
      const centers: [number, number][] = [[s.x, s.y]];
      if (at) centers.push(at);
      // Missing blocks can open a view; also stop using adjacent fort faces near the damaged structure.
      for (const [x, y] of centers) {
        const radius = Math.hypot(s.layout.rx, s.layout.rz) * Math.max(1, s.spread) + 0.5;
        damage.push({ x: x * S, z: y * S, r: radius });
      }
    }
    // HP damage does not remove material, but a damaged block beside a face still disables that face conservatively.
    let dsig = '';
    for (const d of damage) dsig += [d.x.toFixed(2), d.z.toFixed(2), d.r.toFixed(2)].join(",") + ";";
    // Geometry groups are not expected on this mesh. If present, only trust a fully drawn mesh.
    if (geo.groups.length) { this.clear(); return; }

    if (sig.length !== this.signature.length || sig.some((v, i) => v !== this.signature[i]) || dsig !== this.damageSignature) {
      this.signature = sig;
      this.damageSignature = dsig;
      this.mesh = mesh;
      this.rebuild(mesh, damage);
    }
    camera.updateMatrixWorld();
    camera.getWorldPosition(this.frameCamera);
    if (this.dirty || this.eye.distanceToSquared(this.frameCamera) > 0) {
      this.eye.copy(this.frameCamera);
      this.prepare();
      this.dirty = false;
    }
    this.active = this.list.length > 0;
  }

  disable(): void { this.active = false; this.stats.enemies = this.stats.scenery = 0; }

  private clear(): void {
    this.active = false;
    this.list.length = 0;
    this.signature = [];
    this.stats.occluders = 0;
    this.dirty = true;
  }

  private rebuild(mesh: THREE.Mesh, damage: Damage[]): void {
    const geo = mesh.geometry, pos = geo.attributes.position!, index = geo.index!;
    const starts = mesh.userData.occluderQuads as number[];
    const wanted = new Set(starts);
    const found = new Map<number, number>();
    const from = Math.max(0, geo.drawRange.start);
    const to = Math.min(index.count, geo.drawRange.start + geo.drawRange.count);
    for (let i = from; i + 2 < to; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      const s = Math.min(a, b, c);
      // First triangle: s, s+1, s+2. Second: s+1, s+3, s+2.
      for (const base of [s, s - 1]) {
        if (!wanted.has(base) || a === b || b === c || a === c) continue;
        if (has(a, b, c, base, base + 1, base + 2)) found.set(base, (found.get(base) ?? 0) | 1);
        if (has(a, b, c, base + 1, base + 3, base + 2)) found.set(base, (found.get(base) ?? 0) | 2);
      }
    }
    this.quads = [];
    let disabled = 0;
    for (const s of starts) {
      if (found.get(s) !== 3 || s + 3 >= pos.count) { disabled++; continue; }
      const p = [0, 1, 2, 3].map(k => new THREE.Vector3().fromBufferAttribute(pos, s + k).applyMatrix4(mesh.matrixWorld));
      if (p.some(v => !Number.isFinite(v.x + v.y + v.z))) { disabled++; continue; }
      const q: Quad = { s, p, minX: Math.min(...p.map(v => v.x)), maxX: Math.max(...p.map(v => v.x)),
        minZ: Math.min(...p.map(v => v.z)), maxZ: Math.max(...p.map(v => v.z)) };
      if (damage.some(d => distanceToQuad(d.x, d.z, q) <= d.r)) { disabled++; continue; }
      this.quads.push(q);
    }
    this.runs = [];
    let cur: Quad[] = [];
    for (const q of this.quads) {
      if (cur.length && (cur[cur.length - 1]!.s + 2 !== q.s || !mergeable(cur, q))) {
        if (cur.length > 1) this.runs.push(cur);
        cur = [];
      }
      cur.push(q);
    }
    if (cur.length > 1) this.runs.push(cur);
    // Individual faces fill in places where a merged face's inner boundary is too small, or the camera is close to one end.
    for (const q of this.quads) this.runs.push([q]);
    this.stats.quads = this.quads.length;
    this.stats.disabled = disabled;
    this.stats.rebuilds++;
    this.dirty = true;
  }

  private prepare(): void {
    this.list.length = 0;
    for (const b of this.bins) b.length = 0;
    this.last = -1;
    const eye = this.eye;
    for (const run of this.runs) {
      const first = run[0]!.p, last = run[run.length - 1]!.p;
      const ax = (first[0]!.x + first[1]!.x) / 2, az = (first[0]!.z + first[1]!.z) / 2;
      const bx = (last[2]!.x + last[3]!.x) / 2, bz = (last[2]!.z + last[3]!.z) / 2;
      let rx = bx - ax, rz = bz - az;
      const len = Math.hypot(rx, rz);
      if (len < 0.1) continue;
      rx /= len; rz /= len;
      let fx = -rz, fz = rx;
      const cx = (ax + bx) / 2, cz = (az + bz) / 2;
      if ((cx - eye.x) * fx + (cz - eye.z) * fz < 0) { fx = -fx; fz = -fz; }
      let Rx = -fz, Rz = fx;
      if (Rx * rx + Rz * rz < 0) { Rx = -Rx; Rz = -Rz; }

      const cols: THREE.Vector3[][] = run.map(q => [q.p[0]!, q.p[1]!]);
      cols.push([last[2]!, last[3]!]);
      const proj: number[] = [];
      let ok = true;
      for (const col of cols) for (const p of col) {
        const x = (p.x - eye.x) * Rx + (p.z - eye.z) * Rz;
        const z = (p.x - eye.x) * fx + (p.z - eye.z) * fz;
        if (z < 0.5) { ok = false; break; }
        proj.push(x / z, (p.y - eye.y) / z);
      }
      if (!ok) continue;
      const n = cols.length;
      let orient = 0;
      for (let i = 0; i < n - 1 && ok; i++) {
        const ids = [i * 4, (i + 1) * 4, (i + 1) * 4 + 2, i * 4 + 2];
        for (let j = 0; j < 4; j++) {
          const p0 = ids[j]!, p1 = ids[(j + 1) % 4]!, p2 = ids[(j + 2) % 4]!;
          const cr = (proj[p1]! - proj[p0]!) * (proj[p2 + 1]! - proj[p1 + 1]!) -
            (proj[p1 + 1]! - proj[p0 + 1]!) * (proj[p2]! - proj[p1]!);
          if (Math.abs(cr) < 1e-8) { ok = false; break; }
          const sg = Math.sign(cr);
          if (!orient) orient = sg;
          else if (orient !== sg) { ok = false; break; }
        }
        if (proj[(i + 1) * 4]! <= proj[i * 4]! || proj[(i + 1) * 4 + 2]! <= proj[i * 4 + 2]!) ok = false;
      }
      if (!ok) continue;
      const L = Math.max(proj[0]!, proj[2]!), H = Math.min(proj[(n - 1) * 4]!, proj[(n - 1) * 4 + 2]!);
      if (H - L < 1e-5) continue;
      const t1 = (proj[(n - 1) * 4 + 1]! - proj[1]!) / (proj[(n - 1) * 4]! - proj[0]!);
      const b1 = (proj[(n - 1) * 4 + 3]! - proj[3]!) / (proj[(n - 1) * 4 + 2]! - proj[2]!);
      let t0 = Infinity, b0 = -Infinity;
      for (let i = 0; i < n; i++) {
        t0 = Math.min(t0, proj[i * 4 + 1]! - t1 * proj[i * 4]!);
        b0 = Math.max(b0, proj[i * 4 + 3]! - b1 * proj[i * 4 + 2]!);
      }
      if (t0 + t1 * L <= b0 + b1 * L && t0 + t1 * H <= b0 + b1 * H) continue;

      const A = new THREE.Vector3().subVectors(last[2]!, first[0]!).add(new THREE.Vector3().subVectors(last[3]!, first[1]!));
      const B = new THREE.Vector3().subVectors(first[1]!, first[0]!).add(new THREE.Vector3().subVectors(last[3]!, last[2]!));
      const N = new THREE.Vector3().crossVectors(A, B).normalize();
      if (N.x * (cx - eye.x) + N.y * ((first[0]!.y + first[1]!.y) / 2 - eye.y) + N.z * (cz - eye.z) < 0) N.negate();
      let D = -Infinity;
      for (const col of cols) for (const p of col) D = Math.max(D, N.dot(p));
      if (N.dot(eye) >= D - 0.1) continue;

      let occ = this.pool[this.list.length];
      if (!occ) { occ = { pl: new Float64Array(20) }; this.pool.push(occ); }
      const pl = occ.pl;
      const add = (k: number, x: number, y: number, z: number) => {
        let nx = Rx * x + fx * z, ny = y, nz = Rz * x + fz * z;
        const l = Math.hypot(nx, ny, nz);
        nx /= l; ny /= l; nz /= l;
        pl[k * 4] = nx; pl[k * 4 + 1] = ny; pl[k * 4 + 2] = nz;
        pl[k * 4 + 3] = -(nx * eye.x + ny * eye.y + nz * eye.z) - 0.02;
      };
      add(0, 1, 0, -L); add(1, -1, 0, H);
      add(2, -b1, 1, -b0); add(3, t1, -1, t0);
      pl[16] = N.x; pl[17] = N.y; pl[18] = N.z; pl[19] = -D - 0.05;

      // The two limiting vertical planes bound a horizontal sector of less than 180 degrees.
      const angle = (u: number) => Math.atan2(Rz * u + fz, Rx * u + fx);
      const forward = -fz * Rx + fx * Rz >= 0;
      const a0 = forward ? angle(L) : angle(H), a1 = forward ? angle(H) : angle(L);
      let delta = a1 - a0;
      while (delta < 0) delta += TAU;
      while (delta >= TAU) delta -= TAU;
      const id = this.list.length;
      this.list.push(occ);
      if (delta <= 0 || delta >= Math.PI) {
        for (const b of this.bins) b.push(id);
      } else {
        const start = binOf(a0), count = Math.min(BINS - 1, Math.floor((a0 + Math.PI + delta) / TAU * BINS) -
          Math.floor((a0 + Math.PI) / TAU * BINS));
        for (let k = 0; k <= count; k++) this.bins[(start + k) % BINS]!.push(id);
      }
    }
    this.stats.occluders = this.list.length;
  }

  hidden(b: BoxVolume): boolean {
    if (!this.active) return false;
    const x = b.cx, y = b.cy, z = b.cz;
    if (!Number.isFinite(x + y + z)) return false;
    const bin = this.bins[binOf(Math.atan2(z - this.eye.z, x - this.eye.x))]!;
    if (!bin.length) return false;
    if (this.last >= 0 && this.inside(this.list[this.last]!, b)) return true;
    for (let i = 0; i < bin.length; i++) {
      const id = bin[i]!;
      if (id === this.last) continue;
      if (this.inside(this.list[id]!, b)) { this.last = id; return true; }
    }
    return false;
  }

  private inside(o: Occluder, b: BoxVolume): boolean {
    const p = o.pl, a = b.a;
    // Depth first removes most objects on the camera's side of the wall.
    for (let j = 0; j < 20; j += 4) {
      const k = j === 0 ? 16 : j - 4;
      const nx = p[k]!, ny = p[k + 1]!, nz = p[k + 2]!;
      const r = Math.abs(nx * a[0]! + ny * a[1]! + nz * a[2]!) +
        Math.abs(nx * a[3]! + ny * a[4]! + nz * a[5]!) +
        Math.abs(nx * a[6]! + ny * a[7]! + nz * a[8]!) + b.extra;
      if (!(nx * b.cx + ny * b.cy + nz * b.cz + p[k + 3]! >= r)) return false;
    }
    return true;
  }
}

function binOf(a: number): number {
  return Math.max(0, Math.min(BINS - 1, Math.floor((a + Math.PI) / TAU * BINS)));
}

function has(a: number, b: number, c: number, x: number, y: number, z: number): boolean {
  return (a === x || a === y || a === z) && (b === x || b === y || b === z) && (c === x || c === y || c === z);
}

function distanceToQuad(x: number, z: number, q: Quad): number {
  const dx = Math.max(q.minX - x, 0, x - q.maxX), dz = Math.max(q.minZ - z, 0, z - q.maxZ);
  return Math.hypot(dx, dz);
}

function mergeable(cur: Quad[], next: Quad): boolean {
  const all = cur.length + 1;
  const f = cur[0]!.p, l = next.p;
  const ax = (f[0]!.x + f[1]!.x) / 2, az = (f[0]!.z + f[1]!.z) / 2;
  const bx = (l[2]!.x + l[3]!.x) / 2, bz = (l[2]!.z + l[3]!.z) / 2;
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
  if (len < 0.1 || len > 100) return false;
  for (let i = 0; i < all; i++) {
    const p = (i < cur.length ? cur[i]! : next).p;
    const mx = (p[0]!.x + p[1]!.x) / 2, mz = (p[0]!.z + p[1]!.z) / 2;
    const ex = (p[2]!.x + p[3]!.x) / 2, ez = (p[2]!.z + p[3]!.z) / 2;
    if ((ex - mx) * dx + (ez - mz) * dz <= 0) return false;
    for (const v of p) if (Math.abs((v.x - ax) * dz - (v.z - az) * dx) / len > 2) return false;
  }
  return true;
}

interface SceneBound { pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute; version: number; box: THREE.Box3 }
const SCENERY = ['fort3d', 'morro_set', 'cemetery', 'osm_buildings', 'openProps'];

/** Scenery hidden from the camera only. Shadow-casting scenery still draws into the sun's shadow map. */
export class SceneryOcclusion {
  private meshes: THREE.Mesh[] = [];
  private roots: (THREE.Object3D | undefined)[] = [];
  private bounds = new WeakMap<THREE.BufferGeometry, SceneBound>();
  private next = 0;
  private volume = new BoxVolume();
  private hiddenMeshes: THREE.Mesh[] = [];
  readonly skip = new Set<THREE.Object3D>();

  private bound(g: THREE.BufferGeometry): THREE.Box3 | null {
    const p = g.attributes.position;
    if (!p) return null;
    const version = p instanceof THREE.InterleavedBufferAttribute ? p.data.version : p.version;
    const old = this.bounds.get(g);
    if (old && old.pos === p && old.version === version) return old.box;
    const box = new THREE.Box3(), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) box.expandByPoint(v.fromBufferAttribute(p, i));
    if (![...box.min.toArray(), ...box.max.toArray()].every(Number.isFinite)) return null;
    this.bounds.set(g, { pos: p, version, box });
    return box;
  }

  cull(scene: THREE.Scene, walls: WallOcclusion, shadow: THREE.Frustum | null): void {
    if (!walls.active) return;
    const now = performance.now();
    const roots = SCENERY.map(n => scene.getObjectByName(n));
    if (now >= this.next || roots.some((r, i) => r !== this.roots[i])) {
      this.next = now + 2000;
      this.roots = roots;
      this.meshes = [];
      for (const r of roots) r?.traverse(o => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return;
        if ((m as unknown as { isBatchedMesh?: boolean }).isBatchedMesh) return;
        this.meshes.push(m);
      });
    }
    for (const m of this.meshes) {
      if (!shown(m, scene) || Object.prototype.hasOwnProperty.call(m, 'onBeforeRender')) continue;
      const g = m.geometry;
      if (g.morphAttributes.position?.length) continue;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      if (mats.some(x => !x || !x.depthTest || (x.depthFunc !== THREE.LessEqualDepth && x.depthFunc !== THREE.LessDepth))) continue;
      const box = this.bound(g);
      if (!box || box.isEmpty()) continue;
      m.updateWorldMatrix(true, false);
      const b = this.volume;
      b.set(box, m.matrixWorld.elements, 0, null, 0, 0, 0.5);
      if (!walls.hidden(b)) continue;
      let casts = !!shadow && m.castShadow;
      if (casts && shadow) {
        const radius = Math.hypot(b.a[0]!, b.a[1]!, b.a[2]!) + Math.hypot(b.a[3]!, b.a[4]!, b.a[5]!) +
          Math.hypot(b.a[6]!, b.a[7]!, b.a[8]!) + b.extra;
        const center = new THREE.Vector3(b.cx, b.cy, b.cz);
        for (let p = 0; p < 4; p++) if (shadow.planes[p]!.distanceToPoint(center) < -radius) { casts = false; break; }
      }
      if (!casts && m.children.length === 0) {
        this.hiddenMeshes.push(m);
        m.visible = false;
      } else this.skip.add(m);
      walls.stats.scenery++;
    }
  }

  restore(): void {
    for (const m of this.hiddenMeshes) m.visible = true;
    this.hiddenMeshes.length = 0;
    this.skip.clear();
  }
}
