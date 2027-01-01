// t285 a distant tower is a light copy drawn in one go with every other distant tower of its kind. The detailed model (8,000 triangles and its
// own draw for each mesh) steps aside as soon as its stand-in is there, and comes back before you are near enough to tell. Only towers with a
// light file (assets/solid/lite) do this; the glow, rings and sparks of a tier stay with the tower.
import * as THREE from 'three';
import { lightSolid } from './glbModels';
import { still } from './solid3d';

/** metres from the eye; `back` keeps a tower on the line from flickering */
export const TOWER_FAR = { high: 36, other: 24, back: 4 };
export interface FarTower { root: THREE.Object3D; head: THREE.Object3D; model?: THREE.Object3D }
interface Part { mesh: THREE.InstancedMesh; local: THREE.Matrix4; head: boolean }
interface Kind { parts: Part[]; n: number; tris: number }
const START = 16, M = new THREE.Matrix4(), B = new THREE.Matrix4(), BALL = new THREE.Sphere(), SEE = new THREE.Frustum();

export class TowerFar {
  private kinds = new Map<string, Kind | 'asked' | 'none'>(); private far = new WeakSet<THREE.Object3D>(); private bodies = new WeakMap<THREE.Object3D, THREE.Mesh[]>();
  /** of the last frame: towers standing in, of those in view, draws used, triangles saved */
  stats = { far: 0, drawn: 0, draws: 0, saved: 0 };
  private zoom = 1;
  constructor(private scene: THREE.Scene, private limit: number) {}
  private ask(key: string) {
    this.kinds.set(key, 'asked'); const p = lightSolid(key); if (!p) { this.kinds.set(key, 'none'); return; }
    void p.then((g) => {
      if (this.kinds.get(key) !== 'asked') return; const s = still(g.clone(true)), parts: Part[] = []; let tris = 0; s.updateMatrixWorld(true);
      s.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; let top: THREE.Object3D = m; while (top.parent && top.parent !== s) top = top.parent; parts.push({ mesh: this.batch(m.geometry, m.material as THREE.Material, START), local: m.matrixWorld.clone(), head: top.name.startsWith('head') }); tris += (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3; });
      this.kinds.set(key, parts.length ? { parts, n: 0, tris } : 'none');
    }).catch((err) => { console.warn('far tower', key, err); this.kinds.set(key, 'none'); });
  }
  private batch(g: THREE.BufferGeometry, m: THREE.Material, cap: number) { const im = new THREE.InstancedMesh(g, m, cap); im.name = 'farTower'; im.count = 0; im.visible = false; im.frustumCulled = false; im.receiveShadow = true; im.raycast = () => {}; this.scene.add(im); return im; }
  /** The camera as it stands now. */
  begin(cam: THREE.PerspectiveCamera) { this.zoom = Math.max(1, 0.7 / Math.tan((cam.fov * Math.PI) / 360)); // (a scope brings them near)
    SEE.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.stats = { far: 0, drawn: 0, draws: 0, saved: 0 }; for (const k of this.kinds.values()) if (typeof k === 'object') k.n = 0; }
  /** A placed tower (root, head and scale set for this frame): draw it here if it is far enough, and say so. `shown` = it would be drawn at all. */
  put(key: string, t: FarTower, eye: THREE.Vector3, shown: boolean, /** the one you steer */ mine = false): boolean {
    const p = t.root.position, d = Math.hypot(p.x - eye.x, p.z - eye.z), was = this.far.has(t.root), want = !mine && !!t.model && d > this.limit * this.zoom - (was ? TOWER_FAR.back : 0);
    if (want && !this.kinds.has(key)) this.ask(key); const k = this.kinds.get(key), on = want && typeof k === 'object';
    if (on !== was) { this.meshes(t).forEach((m) => { m.visible = !on; }); if (on) this.far.add(t.root); else this.far.delete(t.root); }
    if (!on || !shown) return on; this.stats.far++; BALL.center.set(p.x, p.y + 1.5, p.z); BALL.radius = 8; if (!SEE.intersectsSphere(BALL)) return true;
    t.root.updateMatrix(); t.head.updateMatrix(); t.model!.updateMatrix();
    for (const q of k.parts) { if (k.n >= q.mesh.instanceMatrix.count) this.grow(k); q.mesh.setMatrixAt(k.n, M.multiplyMatrices(B.multiplyMatrices(t.root.matrix, q.head ? t.head.matrix : t.model!.matrix), q.local)); }
    k.n++; this.stats.drawn++; this.stats.saved += Math.max(0, this.trisOf(t) - k.tris); return true;
  }
  end() { for (const k of this.kinds.values()) if (typeof k === 'object') for (const q of k.parts) { q.mesh.count = k.n; q.mesh.visible = k.n > 0; if (k.n) { q.mesh.instanceMatrix.needsUpdate = true; this.stats.draws++; } } }
  private grow(k: Kind) { for (const q of k.parts) { const o = q.mesh, n = this.batch(o.geometry, o.material as THREE.Material, o.instanceMatrix.count * 2); n.instanceMatrix.array.set(o.instanceMatrix.array); this.scene.remove(o); o.dispose(); q.mesh = n; } }
  /** The detailed model's own meshes, without what a tier adds to it. */
  private meshes(t: FarTower): THREE.Mesh[] { let l = this.bodies.get(t.root); if (!l) { l = []; t.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).name === 'solid') l!.push(m); }); this.bodies.set(t.root, l); } return l; }
  private trisOf(t: FarTower) { let n = (t.root.userData.tris as number) ?? 0; if (!n) { for (const m of this.meshes(t)) n += (m.geometry.index?.count ?? 0) / 3; t.root.userData.tris = n; } return n; }
  dispose() { for (const k of this.kinds.values()) if (typeof k === 'object') for (const q of k.parts) { this.scene.remove(q.mesh); q.mesh.dispose(); } this.kinds.clear(); }
}
