// =============================================================================
// Acoustic surroundings for first person: a few rays from the ear through the BVH-indexed world (the same meshes
// the hitscan uses) tell the mix how boxed in you are. 8 horizontal rays (walls within 14 m, closer counts more)
// + 3 rays up (roof within 12 m), spread over frames (22 rays/s desktop, 11 touch, none on the low tier); smoothed, so a tunnel fades in over ~half a second instead of snapping. Also the line-of-sight test that
// dulls positional sounds behind walls (budgeted). Rays skip meshes whose world bounding sphere the segment misses,
// which makes them several times cheaper than a plain loop over every fort chunk.
// =============================================================================
import * as THREE from 'three';

interface RayWorld { ready: THREE.Mesh[] }

const WALL_M = 14, ROOF_M = 12, DIRS = 8;
const UPS: [number, number, number][] = [[0, 1, 0], [0.35, 1, 0], [-0.2, 1, 0.3]];

export class SpaceProbe {
  walls = 0; roof = 0; probes = 0; rays = 0;
  private i = 0; private w = 0; private r = 0; private tw = 0; private tr = 0;
  private d = new THREE.Vector3(); private rc = new THREE.Raycaster(); private hits: THREE.Intersection[] = [];
  private spheres = new WeakMap<THREE.Mesh, THREE.Sphere>();
  /** LOS budget: ray tests per 100 ms window (positional voices past it assume a clear line). */
  losN = 0; losBlocked = 0; private losWin = 0; private losUsed = 0;
  constructor() { (this.rc as THREE.Raycaster & { firstHitOnly?: boolean }).firstHitOnly = true; }

  /** nearest world hit along a unit ray within far (m), or Infinity */
  ray(world: RayWorld, o: THREE.Vector3, dir: THREE.Vector3, far: number): number {
    this.rays++;
    this.rc.set(o, dir); this.rc.near = 0.05; this.rc.far = far;
    let best = Infinity;
    for (const m of world.ready) {
      if (!m.visible || !m.parent) continue;
      let sp = this.spheres.get(m);
      if (!sp) { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); sp = m.geometry.boundingSphere!.clone().applyMatrix4(m.matrixWorld); this.spheres.set(m, sp); }
      // segment vs sphere: closest approach of the ray (clamped to [0, far]) within the radius
      const cx = sp.center.x - o.x, cy = sp.center.y - o.y, cz = sp.center.z - o.z, tc = Math.max(0, Math.min(far, cx * dir.x + cy * dir.y + cz * dir.z));
      const ex = cx - dir.x * tc, ey = cy - dir.y * tc, ez = cz - dir.z * tc;
      if (ex * ex + ey * ey + ez * ez > sp.radius * sp.radius) continue;
      this.hits.length = 0; m.raycast(this.rc, this.hits);
      for (const h of this.hits) if (h.distance < best) best = h.distance;
    }
    return best;
  }

  private lastT = 0; private credit = 0;
  /** LOS rays allowed per 100 ms */
  losBudget = 4;
  /** rate = rays per second (22 = a full 11-ray probe every 0.5 s; 0 = off, e.g. the low tier). Wall-clock timed, so
   *  the probe keeps pace on slow or clamped frames. */
  update(world: RayWorld, eye: THREE.Vector3, rate = 22) {
    const now = performance.now(), dt = this.lastT ? Math.min(1, (now - this.lastT) / 1000) : 1 / 60; this.lastT = now;
    if (rate <= 0) { this.tw = 0; this.tr = 0; } else {
      this.credit = Math.min(DIRS + UPS.length, this.credit + dt * rate);
      for (; this.credit >= 1; this.credit--) this.step(world, eye);
    }
    const s = 1 - Math.exp(-dt * 5);
    this.walls += (this.tw - this.walls) * s; this.roof += (this.tr - this.roof) * s;
  }
  private step(world: RayWorld, eye: THREE.Vector3) {
    const k = this.i;
    if (k < DIRS) {
      const a = (k / DIRS) * Math.PI * 2 + 0.2; this.d.set(Math.cos(a), 0, Math.sin(a));
      const h = this.ray(world, eye, this.d, WALL_M); if (h < WALL_M) this.w += 1 - 0.5 * (h / WALL_M);
    } else {
      const u = UPS[k - DIRS]; this.d.set(u[0], u[1], u[2]).normalize();
      if (this.ray(world, eye, this.d, ROOF_M) < ROOF_M) this.r++;
    }
    if (++this.i >= DIRS + UPS.length) { this.tw = Math.min(1, this.w / (DIRS * 0.75)); this.tr = this.r / UPS.length; this.w = 0; this.r = 0; this.i = 0; this.probes++; }
  }

  /** true when a wall stands between the ear and (x, y, z) metres. */
  blocked(world: RayWorld, eye: THREE.Vector3, x: number, y: number, z: number): boolean {
    const now = performance.now();
    if (now - this.losWin > 100) { this.losWin = now; this.losUsed = 0; }
    if (this.losUsed >= this.losBudget) return false;
    this.losUsed++; this.losN++;
    this.d.set(x - eye.x, y - eye.y, z - eye.z); const len = this.d.length(); if (len < 2) return false;
    this.d.divideScalar(len);
    const b = this.ray(world, eye, this.d, len) < len - 1.2;
    if (b) this.losBlocked++;
    return b;
  }
}
