// First-person combat FX, part 2 (AAA polish pass). Since t292 what they throw goes into the one particle pool (vfx3d.ts); here is only when and how much:
//   * Sparks: hot streaks that fly off stone / metal when a shot hits a wall, bounce and fade. With '⚡ Reduce flashing' they are fewer and dimmer.
//   * MuzzleSmoke: barrel heat builds up while you fire; hot barrels shed grey wisps that curl up from the muzzle,
//     and keep smoking for a moment after you let go of the trigger.
// Caps are lower on phones and on the low quality tier.
import * as THREE from 'three';
import type { Vfx3D } from './vfx3d';

export type FxTier = 'high' | 'medium' | 'low';

// ---------------------------------------------------------------- sparks
export class Sparks {
  fx: Vfx3D | null = null; spawned = 0; private live: number[] = []; private cap = 64;
  /** A shot hit a hard surface at `p` with surface normal `n`. `dir` is the bullet direction. */
  burst(p: THREE.Vector3, n: THREE.Vector3, dir: THREE.Vector3, tier: FxTier, reduce: boolean) {
    const N = tier === 'low' ? 2 : reduce ? 3 : tier === 'medium' ? 5 : 7, r = Math.random, k = -2 * dir.dot(n), a = reduce ? 0.5 : 1;
    for (let i = 0; i < N; i++) { // the bullet thrown back off the surface, and scattered
      let x = (dir.x + n.x * k) * 0.5 + n.x * 0.6 + (r() - 0.5) * 1.1, y = (dir.y + n.y * k) * 0.5 + n.y * 0.6 + (r() - 0.2) * 1.1, z = (dir.z + n.z * k) * 0.5 + n.z * 0.6 + (r() - 0.5) * 1.1; const v = (4 + r() * 6) / (Math.hypot(x, y, z) || 1); x *= v; y *= v; z *= v;
      const life = 0.18 + r() * 0.22, hot = r(); this.fx?.emit('streak', { x: p.x + n.x * 0.04, y: p.y + n.y * 0.04, z: p.z + n.z * 0.04, vx: x, vy: y, vz: z, life, s0: 0.022, s1: 0.008, grav: 14, drag: 2.5, r: 1, g: 0.55 + hot * 0.35, b: 0.15 + hot * 0.25, a, hot: 8, gy: n.y > 0.5 ? p.y : p.y - 3, bounce: 0.3 });
      if (this.live.length >= this.cap) this.live.shift(); this.live.push(life); this.spawned++;
    }
  }
  update(dt: number) { if (!this.live.length) return; let w = 0; for (const t of this.live) if (t > dt) this.live[w++] = t - dt; this.live.length = w; }
  get liveCount() { return this.live.length; }
}

// ---------------------------------------------------------------- muzzle smoke
export class MuzzleSmoke {
  fx: Vfx3D | null = null;
  /** barrel heat 0..1 (+ per shot, cools over ~2 s) */
  heat = 0; emitted = 0; private out: number[] = []; private idleT = 0;
  constructor(private cap = 24) {}
  /** One shot left the barrel at world position `at`. */
  shot(at: THREE.Vector3, weaponK = 1) {
    this.heat = Math.min(1, this.heat + 0.07 * weaponK);
    if (Math.random() < 0.25 + this.heat * 0.6) this.emit(at, 0.06 + this.heat * 0.07, 0.6 + this.heat * 0.5, 0.18 + this.heat * 0.12);
  }
  /** Per frame: `at` = muzzle world position, `firing` = trigger held. */
  update(dt: number, at: THREE.Vector3 | null, firing: boolean, tier: FxTier) {
    const cap = tier === 'low' ? 8 : tier === 'medium' ? 16 : this.cap;
    this.heat = Math.max(0, this.heat - dt * (firing ? 0.12 : 0.45));
    // a hot barrel keeps smoking after you stop
    if (at && !firing && this.heat > 0.18) { this.idleT -= dt; if (this.idleT <= 0) { this.idleT = 0.07 + (1 - this.heat) * 0.12; this.emit(at, 0.035 + this.heat * 0.03, 0.9 + this.heat * 0.6, 0.12 + this.heat * 0.1, cap); } }
    if (this.out.length) { let w = 0; for (const t of this.out) if (t > dt) this.out[w++] = t - dt; this.out.length = w; }
  }
  private emit(at: THREE.Vector3, size: number, life: number, rise: number, cap = this.cap) {
    if (this.out.length >= cap) return; const r = Math.random;
    this.fx?.emit(r() < 0.6 ? 'wisp' : 'smoke', { x: at.x, y: at.y, z: at.z, vx: (r() - 0.5) * 0.25, vy: rise, vz: (r() - 0.5) * 0.25, grav: -0.35, drag: 0.8, life, s0: size * 2.2, s1: size * 7, rot: (r() - 0.5) * 0.8, spin: (r() - 0.5) * 0.8, a: 0.4, r: 0.56, g: 0.54, b: 0.51 });
    this.out.push(life); this.emitted++;
  }
  get live() { return this.out.length; }
}
