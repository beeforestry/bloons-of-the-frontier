// t210: what monsters drop, throw and send, in 3D: the blimp's bombs, the Dreadnought's boulder and the Beekeeper's bees (overrun/powers.ts).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Lob, LobKind } from '../overrun/powers';

const tint = (g: THREE.BufferGeometry, hex: number) => {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g;
};
/** All built nose-first along +x. */
const BUILD: Record<LobKind, () => THREE.BufferGeometry> = {
  bomb: () => mergeGeometries([
    tint(new THREE.SphereGeometry(0.3, 14, 10).scale(1.7, 1, 1), 0x2c3138), tint(new THREE.CylinderGeometry(0.305, 0.305, 0.09, 14).rotateZ(Math.PI / 2), 0xd8a02c),
    ...[0, 1, 2, 3].map((i) => tint(new THREE.BoxGeometry(0.34, 0.3, 0.03).translate(-0.55, 0.2, 0).rotateX(i * Math.PI / 2), 0x8a2f2a)),
  ]),
  /** t212: a survivor's mortar shell, with a streak of light behind it so it can be seen coming down */
  shell: () => mergeGeometries([
    tint(new THREE.SphereGeometry(0.16, 12, 8).scale(2.1, 1, 1), 0x4c5236), tint(new THREE.CylinderGeometry(0.165, 0.165, 0.05, 12).rotateZ(Math.PI / 2).translate(0.1, 0, 0), 0xe8b13a),
    ...[0, 1, 2, 3].map((i) => tint(new THREE.BoxGeometry(0.2, 0.17, 0.02).translate(-0.34, 0.11, 0).rotateX(i * Math.PI / 2), 0x3a3f2c)), tint(new THREE.ConeGeometry(0.1, 5, 6).rotateZ(Math.PI / 2).translate(-2.9, 0, 0), 0xffc878),
  ]),
  rock: () => { const g = new THREE.IcosahedronGeometry(0.85, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.16 * Math.sin(x * 5.1 + y * 3.7) + 0.1 * Math.cos(z * 6.3 - x * 2); p.setXYZ(i, x * k, y * k * 0.86, z * k); } g.computeVertexNormals(); return tint(g, 0x8d8474); },
  bee: () => mergeGeometries([
    tint(new THREE.SphereGeometry(0.075, 8, 6).scale(1.5, 1, 1), 0xf2b21c), tint(new THREE.CylinderGeometry(0.078, 0.078, 0.03, 8).rotateZ(Math.PI / 2), 0x241a10), tint(new THREE.SphereGeometry(0.05, 7, 5).translate(0.13, 0, 0), 0x241a10),
    tint(new THREE.BoxGeometry(0.07, 0.006, 0.2).rotateX(0.5).translate(0, 0.09, 0.1), 0xf4f8ff), tint(new THREE.BoxGeometry(0.07, 0.006, 0.2).rotateX(-0.5).translate(0, 0.09, -0.1), 0xf4f8ff),
  ]),
};
const CAP: Record<LobKind, number> = { bomb: 24, rock: 6, bee: 40, shell: 24 };

export class Lobs3d {
  private sets = new Map<LobKind, THREE.InstancedMesh>(); private d = new THREE.Object3D(); private dir = new THREE.Vector3();
  constructor(private scene: THREE.Scene) {}
  private set(k: LobKind) {
    let m = this.sets.get(k);
    if (!m) { m = new THREE.InstancedMesh(BUILD[k](), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: k === 'rock' }), CAP[k]); m.count = 0; m.frustumCulled = false; m.castShadow = k !== 'bee'; m.name = 'lob_' + k; this.sets.set(k, m); this.scene.add(m); }
    return m;
  }
  sync(lobs: Lob[], S: number, time: number) {
    if (!lobs.length && !this.sets.size) return;
    for (const m of this.sets.values()) m.count = 0;
    lobs.forEach((l, i) => {
      const m = this.set(l.k), D = this.d; if (m.count >= CAP[l.k]) return;
      const buzz = l.k === 'bee' ? Math.sin(time * 17 + i * 2.1) * 0.12 : 0; D.position.set(l.x * S, l.z + buzz, l.y * S);
      this.dir.set(l.vx * S, l.vz, l.vy * S); if (this.dir.lengthSq() < 1e-4) this.dir.set(1, 0, 0); this.dir.normalize();
      D.rotation.set(0, Math.atan2(-this.dir.z, this.dir.x), Math.asin(this.dir.y), 'YZX'); if (l.k === 'rock') D.rotateZ(-time * 5);
      D.scale.setScalar(l.k === 'bee' ? 1.5 : 1); D.updateMatrix(); m.setMatrixAt(m.count++, D.matrix);
    });
    for (const m of this.sets.values()) m.instanceMatrix.needsUpdate = true;
  }
}
