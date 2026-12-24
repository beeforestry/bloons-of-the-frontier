import * as THREE from 'three'; import type { MeleeState } from '../data/melee'; import { SWINGS, bladeAt } from '../data/melee';
export type BladeOwner = 'knight' | 'soldier';
export class FpMelee { group = new THREE.Group(); tip = new THREE.Object3D(); base = new THREE.Object3D(); private s: THREE.Mesh;
  constructor(readonly owner: BladeOwner) { this.s = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.95, 0.02).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xccd4dd, metalness: 0.8, roughness: 0.3 })); this.s.add(this.tip, this.base); this.tip.position.y = 1; this.base.position.y = 0.1; this.group.add(this.s); }
  update(_dt: number, m: MeleeState, _p: { portrait: boolean; v: number; sprint: number; bob: number }) { const a = m.swing ? bladeAt(SWINGS[m.swing], m.phase === 1 ? m.k : m.phase === 0 ? 0 : 1) : 0.4; this.s.position.set(Math.sin(a) * 0.35, -0.3, -0.45); this.s.rotation.set(m.swing ? -1.35 : -0.3, -a, 0, 'YXZ'); }
  dispose() { this.group.removeFromParent(); } }
