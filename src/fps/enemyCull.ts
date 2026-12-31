// P1: leave out enemy instances that neither the first-person camera nor the sun's shadow map can see.
// Only the draw sees the compact arrays: every original array is put back right after it, so the simulation,
// aiming and multiplayer read exactly what they read before.
import * as THREE from 'three';

type Attr = THREE.BufferAttribute;
interface SavedAttr { attr: Attr; original: THREE.TypedArray }
interface SavedMesh { mesh: THREE.InstancedMesh; count: number; visible: boolean }
interface Bound { position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute; version: number; box: THREE.Box3 }
interface Group { meshes: THREE.InstancedMesh[]; attrs: Attr[] }

const MARGIN = 2; // metres outside the widened view

export class EnemyCull {
  enabled = new URLSearchParams(location.search).get('cull') !== '0';
  readonly stats = { total: 0, drawn: 0, culled: 0, ms: 0 };
  private view = new THREE.Frustum();
  private shadow = new THREE.Frustum();
  private proj = new THREE.Matrix4();
  private world = new THREE.Matrix4();
  private sphere = new THREE.Sphere();
  private v = new THREE.Vector3();
  private box = new THREE.Box3();
  private center = new THREE.Vector3();
  private lightEye = new THREE.OrthographicCamera();
  private bounds = new WeakMap<THREE.BufferGeometry, Bound>();
  private packed = new WeakMap<Attr, THREE.TypedArray>();
  private savedAttrs: SavedAttr[] = [];
  private savedMeshes: SavedMesh[] = [];
  private used = new Set<Attr>();
  private keep = new Int32Array(512);
  private shadows = false;

  private bound(g: THREE.BufferGeometry): THREE.Box3 | null {
    const p = g.attributes.position;
    if (!p) return null;
    const version = (p as Attr).version ?? 0;
    const old = this.bounds.get(g);
    if (old && old.position === p && old.version === version) return old.box;
    const box = new THREE.Box3();
    for (let i = 0; i < p.count; i++) box.expandByPoint(this.v.fromBufferAttribute(p, i));
    const morphs = g.morphAttributes.position ?? [];
    for (const m of morphs) {
      let mm = 0;
      for (let i = 0; i < m.count; i++) {
        this.v.fromBufferAttribute(m, i);
        if (g.morphTargetsRelative) mm = Math.max(mm, this.v.length());
        else box.expandByPoint(this.v);
      }
      if (g.morphTargetsRelative) box.expandByScalar(mm);
    }
    for (const v of [...box.min.toArray(), ...box.max.toArray()]) if (!Number.isFinite(v)) return null;
    if (box.isEmpty()) box.set(new THREE.Vector3(), new THREE.Vector3());
    this.bounds.set(g, { position: p, version, box });
    return box;
  }

  begin(camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer, sun: THREE.DirectionalLight): void {
    this.restore();
    this.stats.total = this.stats.drawn = this.stats.culled = 0;
    this.stats.ms = 0;
    if (!this.enabled) return;
    camera.updateMatrixWorld();
    this.proj.copy(camera.projectionMatrix);
    const e = this.proj.elements;
    // Widen the view by about 15 % horizontally and vertically (clip x and y).
    for (let i = 0; i < 16; i += 4) { e[i]! *= 0.85; e[i + 1]! *= 0.85; }
    this.proj.multiply(camera.matrixWorldInverse);
    this.view.setFromProjectionMatrix(this.proj, camera.coordinateSystem);

    this.shadows = renderer.shadowMap.enabled && sun.castShadow && sun.visible;
    if (this.shadows) {
      sun.updateWorldMatrix(true, false);
      sun.target.updateWorldMatrix(true, false);
      const l = this.lightEye, sc = sun.shadow.camera;
      l.position.setFromMatrixPosition(sun.matrixWorld);
      l.lookAt(this.v.setFromMatrixPosition(sun.target.matrixWorld));
      l.updateMatrixWorld(true);
      sc.updateProjectionMatrix();
      this.proj.multiplyMatrices(sc.projectionMatrix, l.matrixWorld.invert());
      this.shadow.setFromProjectionMatrix(this.proj, sc.coordinateSystem);
    }
  }

  private group(meshes: THREE.InstancedMesh[]): Group | null {
    const first = meshes.find((m) => m.visible && m.count > 0 && m.parent);
    if (!first) return null;
    const active = meshes.filter((m) => m.visible && m.count > 0 && m.parent);
    if (active.some((m) => m.count !== first.count || m.morphTexture || !m.parent)) return null;
    const attrs = new Set<Attr>();
    for (const m of active) {
      attrs.add(m.instanceMatrix);
      if (m.instanceColor) attrs.add(m.instanceColor);
      for (const a of Object.values(m.geometry.attributes)) {
        if ((a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) {
          if ((a as unknown as { data: { isInstancedInterleavedBuffer?: boolean } }).data.isInstancedInterleavedBuffer) return null;
          continue;
        }
        const b = a as THREE.InstancedBufferAttribute;
        if (b.isInstancedBufferAttribute) {
          if (b.meshPerAttribute !== 1) return null;
          attrs.add(b);
        }
      }
    }
    for (const a of attrs) {
      if (this.used.has(a)) return null;
      if (a.array.length < first.count * a.itemSize) return null;
    }
    return { meshes: active, attrs: [...attrs] };
  }

  cull(meshes: THREE.InstancedMesh[], whole?: THREE.InstancedMesh[]): void {
    if (!this.enabled || !meshes.length) return;
    const t0 = performance.now();
    try { this.compact(meshes, whole); } finally { this.stats.ms += performance.now() - t0; }
  }

  private compact(meshes: THREE.InstancedMesh[], whole?: THREE.InstancedMesh[]): void {
    const g = this.group(meshes);
    if (!g) return;
    for (const a of g.attrs) this.used.add(a);
    const first = g.meshes[0]!, n = first.count;
    // Centre the sphere on the body (feet are at the origin) and leave room for walking, wings and attacks.
    this.box.makeEmpty();
    let known = true;
    const include = (ms: THREE.InstancedMesh[]) => {
      for (const m of ms) { const b = this.bound(m.geometry); if (b) this.box.union(b); else known = false; }
    };
    include(g.meshes);
    if (whole) include(whole);
    this.stats.total += n;
    if (!known || this.box.isEmpty()) { this.stats.drawn += n; return; }
    const c = this.box.getCenter(this.center);
    const cx = c.x, cy = c.y, cz = c.z;
    const local = this.box.max.distanceTo(c) * 1.8;
    const casts = this.shadows && g.meshes.some((m) => m.castShadow);
    for (const m of g.meshes) m.updateWorldMatrix(true, false);
    const same = g.meshes.every((m) => m === first || m.matrixWorld.elements.every((v, i) => v === first.matrixWorld.elements[i]!));
    if (!same) { this.stats.drawn += n; return; }

    if (this.keep.length < n) this.keep = new Int32Array(n);
    const mats = first.instanceMatrix.array, wm = first.matrixWorld;
    const identity = isIdentity(wm);
    let k = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 16;
      let kept = false;
      // Check every part if another mesh in the group has its own transform data.
      for (let j = 0; j < g.meshes.length; j++) {
        const arr = j === 0 ? mats : g.meshes[j]!.instanceMatrix.array;
        if (j > 0 && matches(arr, mats, o)) continue;
        const a0 = arr[o]!, a1 = arr[o + 1]!, a2 = arr[o + 2]!, b0 = arr[o + 4]!, b1 = arr[o + 5]!, b2 = arr[o + 6]!, c0 = arr[o + 8]!, c1 = arr[o + 9]!, c2 = arr[o + 10]!;
        const aa = a0 * a0 + a1 * a1 + a2 * a2, bb = b0 * b0 + b1 * b1 + b2 * b2, cc = c0 * c0 + c1 * c1 + c2 * c2;
        const ab = Math.abs(a0 * b0 + a1 * b1 + a2 * b2), ac = Math.abs(a0 * c0 + a1 * c1 + a2 * c2), bc = Math.abs(b0 * c0 + b1 * c1 + b2 * c2);
        this.sphere.center.set(
          a0 * cx + b0 * cy + c0 * cz + arr[o + 12]!,
          a1 * cx + b1 * cy + c1 * cz + arr[o + 13]!,
          a2 * cx + b2 * cy + c2 * cz + arr[o + 14]!);
        this.sphere.radius = local * Math.sqrt(Math.max(aa + ab + ac, bb + ab + bc, cc + ac + bc)) + MARGIN;
        if (!identity) {
          this.sphere.center.applyMatrix4(wm);
          this.world.copy(wm);
          this.sphere.radius *= scaleBound(this.world);
        }
        const s = this.sphere;
        if (!Number.isFinite(s.center.x + s.center.y + s.center.z + s.radius) || this.view.intersectsSphere(s)) { kept = true; break; }
        if (casts) {
          // Ignore the shadow camera's near and far planes: keeping an extra caster is harmless, losing a shadow is not.
          let inside = true;
          for (let p = 0; p < 4; p++) if (this.shadow.planes[p]!.distanceToPoint(s.center) < -s.radius) { inside = false; break; }
          if (inside) { kept = true; break; }
        }
      }
      if (kept) this.keep[k++] = i;
    }
    this.stats.drawn += k;
    this.stats.culled += n - k;
    if (k === n) return;

    for (const attr of g.attrs) {
      const original = attr.array;
      let packed = this.packed.get(attr);
      if (!packed || packed.length !== original.length || packed.constructor !== original.constructor) {
        packed = new (original.constructor as new (n: number) => THREE.TypedArray)(original.length);
        this.packed.set(attr, packed);
      }
      const size = attr.itemSize;
      for (let j = 0; j < k; j++) {
        const from = this.keep[j]! * size, to = j * size;
        for (let q = 0; q < size; q++) packed[to + q] = original[from + q]!;
      }
      this.savedAttrs.push({ attr, original });
      attr.clearUpdateRanges();
      attr.array = packed;
      attr.needsUpdate = true;
    }
    for (const mesh of g.meshes) {
      this.savedMeshes.push({ mesh, count: mesh.count, visible: mesh.visible });
      mesh.count = k;
      if (k === 0) mesh.visible = false;
    }
  }

  /** Put the original instance data back. The GPU copy is refreshed whenever the next draw needs something else. */
  restore(): void {
    for (const s of this.savedAttrs) {
      s.attr.array = s.original;
      // If the compacted data was not drawn at all, preserve any upload the game had queued by uploading everything.
      s.attr.clearUpdateRanges();
      s.attr.needsUpdate = true;
    }
    for (const s of this.savedMeshes) { s.mesh.count = s.count; s.mesh.visible = s.visible; }
    this.savedAttrs.length = 0;
    this.savedMeshes.length = 0;
    this.used.clear();
  }
}

function matches(a: THREE.TypedArray, b: THREE.TypedArray, o: number): boolean {
  if (a === b) return true;
  for (let i = 0; i < 16; i++) if (a[o + i] !== b[o + i]) return false;
  return true;
}

function isIdentity(m: THREE.Matrix4): boolean {
  const e = m.elements;
  return e[0] === 1 && e[1] === 0 && e[2] === 0 && e[3] === 0 && e[4] === 0 && e[5] === 1 && e[6] === 0 && e[7] === 0 &&
    e[8] === 0 && e[9] === 0 && e[10] === 1 && e[11] === 0 && e[12] === 0 && e[13] === 0 && e[14] === 0 && e[15] === 1;
}

function scaleBound(m: THREE.Matrix4): number {
  const e = m.elements;
  return Math.max(
    Math.hypot(e[0]!, e[1]!, e[2]!) + Math.hypot(e[4]!, e[5]!, e[6]!) + Math.hypot(e[8]!, e[9]!, e[10]!),
    0);
}
