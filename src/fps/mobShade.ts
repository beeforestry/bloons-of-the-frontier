// Shadows under the mobs when the sun's own shadows are off (phones on Medium, everybody on Low): without one a bug seems to float and
// a balloon has no place above the ground. One flat instanced patch per mob: as long and wide as its body, turned with it, lying on the
// slope, and pushed away from the sun by the height it flies at. One draw call for the whole horde.
import * as THREE from 'three';

const CAP = 420, LIFT = 0.07, N = 64, UP = new THREE.Vector3(0, 1, 0);
export interface Shade { /** m */ x: number; z: number; /** height of its underside above the ground, m */ up: number; ang: number; /** half its length and width, m */ hl: number; hw: number }

function patch() { // black, dark in the middle, gone at the rim
  const d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const r = Math.min(1, Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2) / (N / 2)), k = r < 0.35 ? 1 : 1 - (r - 0.35) / 0.65; d[(y * N + x) * 4 + 3] = 255 * k * k * (3 - 2 * k); }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export class MobShade {
  readonly mesh: THREE.InstancedMesh; private n = 0; private sx = 0; private sz = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private t = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private nor = new THREE.Vector3();
  constructor(scene: THREE.Scene, dark = 0.5) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x05080c, map: patch(), transparent: true, opacity: dark, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat, CAP); this.mesh.name = 'mob-shade'; this.mesh.count = 0; this.mesh.visible = false; this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(this.mesh);
  }
  /** `sun` points at the sun. A low one throws a shadow at most as far as the mob is high. */
  begin(sun: THREE.Vector3) { this.n = 0; const l = Math.hypot(sun.x, sun.z) || 1, k = Math.min(1, l / Math.max(0.05, sun.y)) / l; this.sx = -sun.x * k; this.sz = -sun.z * k; }
  put(o: Shade, h: (x: number, z: number) => number) {
    if (this.n >= CAP) return; const far = Math.max(0, o.up) + Math.min(o.hw, 1.5) * 0.35, x = o.x + this.sx * far, z = o.z + this.sz * far, r = Math.min(1.2, o.hw), clamp = (v: number) => Math.max(-1.2, Math.min(1.2, v));
    const y = h(x, z), dx = clamp((h(x + r, z) - h(x - r, z)) / (2 * r)), dz = clamp((h(x, z + r) - h(x, z - r)) / (2 * r)); this.nor.set(-dx, 1, -dz).normalize(); // (a wall beside it tilts the patch no further than a steep bank)
    this.q.setFromUnitVectors(UP, this.nor).multiply(this.t.setFromAxisAngle(UP, -o.ang)); this.mesh.setMatrixAt(this.n++, this.m.compose(this.p.set(x, y + LIFT, z), this.q, this.s.set(o.hl * 1.25, 1, o.hw * 1.25)));
  }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; }
}
