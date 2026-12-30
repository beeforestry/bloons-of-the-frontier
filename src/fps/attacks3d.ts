// t257: the attacks of the hive in the 3D view: how each monster stands this frame (attackTrack.ts) put onto its model, and what the blow
// throws about (attackFx.ts). Possess.ts asks `begin` for every monster it draws, poses it with `rigid` and `setBend`, then calls `fx`.
import * as THREE from 'three';
import type { Enemy } from '../entities/Enemy';
import type { Pose } from './attackMoves';
import { AttackFx, type Body, type Prey } from './attackFx';
import { AttackTrack, type Track } from './attackTrack';
import type { Bend } from './attackBend';

const body: Body = { x: 0, y: 0, z: 0, a: 0, L: 1, H: 1, mine: false };
export class Attacks3d {
  private track = new AttackTrack(); /** the attack of the monster being drawn */ now: Track | null = null;
  constructor(readonly fxs: AttackFx, private prey: (e: Enemy, reachM: number) => Prey | null) {}
  begin(e: Enemy, time: number, dt: number) { return (this.now = this.track.step(e, time, dt)); }
  /** The part of the pose that moves the whole body. `k` = scale it is drawn at, `up` = metres per unit of height it leaps. */
  rigid(o: THREE.Object3D, p: Pose, L: number, up: number) {
    const a = -o.rotation.y; o.rotation.order = 'YXZ'; o.position.x += Math.cos(a) * p.fwd * L; o.position.z += Math.sin(a) * p.fwd * L; o.position.y += p.up * up;
    o.rotation.x += p.roll; o.rotation.y -= p.yaw; o.rotation.z -= p.pitch; const w = Math.sqrt(1 / Math.max(0.4, p.sx * p.sy)); o.scale.x *= p.sx; o.scale.y *= p.sy; o.scale.z *= w;
  }
  /** Boss materials carry the bend themselves. Arms with joints of their own leave `claw` out. */
  bend(bs: Bend[] | undefined, p: Pose | null, joints = false) { if (bs) for (const b of bs) { const v = b.atk.value; if (p) v.set(p.lean * (joints ? 0.4 : 1), p.front * (joints ? 0.35 : 1), p.tail, joints ? 0 : p.claw); else if (v.lengthSq() > 0) v.set(0, 0, 0, 0); } }
  /** Blood, dust and the rest, for the monster last begun. a = heading on the map, L and H = its half length and height in metres. */
  fx(e: Enemy, x: number, y: number, z: number, a: number, L: number, H: number, cam: THREE.Vector3, mine: boolean) {
    const s = this.now; if (!s) return; Object.assign(body, { x, y, z, a, L, H, mine }); this.fxs.run(body, s, () => this.prey(e, L), Math.hypot(x - cam.x, z - cam.z));
  }
  at(e: Enemy) { return this.track.at(e); }
}
