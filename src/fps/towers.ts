// t229: the wooden watch towers you can go up: the stairs are ground, the cabin is a floor over open ground (you can also walk
// under it), and the door stands open. Measured on public/assets/props/ob_watch_tower.glb at the size openProps places it.
import * as THREE from 'three';
import type { Loft } from '../data/terrain';

const FLOOR = 3.5, X0 = -1.4, X1 = 1.4, Z0 = -2.45, Z1 = 0.24; // cabin (m, the tower's own axes; the stairs come up to its +z side)
const SX0 = 0.02, SX1 = 1.44, SZ = 2.86, SLOPE = 1.33;           // stairs: from z = SZ on the ground up to the door

/** `root`: the placed props. Opens the doors and returns the lofts for data/terrain.ts. `S` = metres per map px. */
export function watchTowers(root: THREE.Object3D, S: number): Loft[] {
  const out: Loft[] = [];
  for (const t of root.children) if (t.name === 'openprop_ob_watch_tower') {
    const k = t.scale.x; let door: THREE.Object3D | null = null; t.traverse((o) => { if (/door/i.test(o.name) && !door) door = o; });
    if (door) { // swing it in on its hinge, flat along the cabin's side
      const d = door as THREE.Object3D, hx = 1.27 / k, hz = -0.12 / k; d.updateMatrix();
      const m = new THREE.Matrix4().makeTranslation(hx, 0, hz).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(-hx, 0, -hz)).multiply(d.matrix);
      m.decompose(d.position, d.quaternion, d.scale);
    }
    t.updateMatrixWorld(true);
    const inv = t.matrixWorld.clone().invert(), p = new THREE.Vector3(), base = t.position.y, at = (x: number, y: number) => p.set(x * S, base, y * S).applyMatrix4(inv).multiplyScalar(k);
    out.push({
      x: t.position.x / S, y: t.position.z / S, r: 3.4 / S, h: base + FLOOR, on: false,
      floor: (x, y) => { const q = at(x, y); return q.x > X0 && q.x < X1 && q.z > Z0 && q.z < Z1 && (q.z < -0.05 || (q.x > SX0 && q.x < SX1)); },
      stair: (x, y) => { const q = at(x, y); return q.x > SX0 && q.x < SX1 && q.z >= Z1 && q.z < SZ ? base + Math.min(FLOOR, (SZ - q.z) * SLOPE) : null; },
    });
  }
  return out;
}
