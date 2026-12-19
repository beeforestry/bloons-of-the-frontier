// t140: pack steering for Overrun's hunting bugs, with yuka (MIT, Mugen87, github.com/Mugen87/yuka). It runs host-side
// only; clients mirror the host's positions. Each bug is a yuka Vehicle, and each survivor is a MovingEntity whose
// velocity is measured from its movement. Three behaviours are blended:
//  - pursuit: aim where the survivor is going, not where it is (a sprinting player gets cut off, not tailed)
//  - separation: spread out from packmates within ~3 m
//  - alignment: roughly share the pack's heading, so a pack moves as a wave
// yuka only proposes a heading. The bug still moves through Overrun.moveMonster (walkable checks, sidesteps), the flanking
// slot bends that heading, and the flow field overrides it when there's no straight line (see Overrun.stepMonster).
import { MovingEntity, Vehicle, PursuitBehavior, SeparationBehavior, AlignmentBehavior, Vector3 } from 'yuka';

interface Agent { v: Vehicle; pursuit: PursuitBehavior; x: number; y: number; seen: number }
interface Prey { m: MovingEntity; x: number; y: number }

export class PackSteer {
  private bugs = new Map<object, Agent>(); private prey = new Map<object, Prey>(); private tick = 0;
  private f = new Vector3();
  steered = 0;
  constructor(private S: number) {}
  /** Once per sim step, before the bugs move: survivors' velocities, bug positions/velocities, neighbourhoods. */
  update(dt: number, survivors: { x: number; y: number }[], bugs: { key: object; x: number; y: number; speedM: number }[]) {
    const S = this.S, t = ++this.tick, live = new Set<object>();
    for (const u of survivors) {
      let p = this.prey.get(u);
      if (!p) { p = { m: new MovingEntity(), x: u.x, y: u.y }; p.m.maxSpeed = 12; this.prey.set(u, p); }
      const vx = ((u.x - p.x) * S) / Math.max(dt, 1e-3), vz = ((u.y - p.y) * S) / Math.max(dt, 1e-3);
      p.m.velocity.set(p.m.velocity.x * 0.7 + vx * 0.3, 0, p.m.velocity.z * 0.7 + vz * 0.3); // smoothed: teleports/respawns don't fling it
      if (p.m.velocity.length() > 15) p.m.velocity.set(0, 0, 0);
      p.m.position.set(u.x * S, 0, u.y * S); p.x = u.x; p.y = u.y; live.add(u);
    }
    for (const k of [...this.prey.keys()]) if (!live.has(k)) this.prey.delete(k);
    const list: Agent[] = [];
    for (const e of bugs) {
      let a = this.bugs.get(e.key);
      if (!a) {
        const v = new Vehicle(), pursuit = new PursuitBehavior(undefined, 0.8), sep = new SeparationBehavior(), ali = new AlignmentBehavior();
        sep.weight = 0.6; ali.weight = 0.25; pursuit.weight = 1.2;
        v.steering.add(pursuit); v.steering.add(sep); v.steering.add(ali); v.maxForce = 40;
        a = { v, pursuit, x: e.x, y: e.y, seen: t }; this.bugs.set(e.key, a);
      }
      const v = a.v; v.maxSpeed = Math.max(0.5, e.speedM);
      v.velocity.set(((e.x - a.x) * S) / Math.max(dt, 1e-3), 0, ((e.y - a.y) * S) / Math.max(dt, 1e-3));
      if (v.velocity.length() > v.maxSpeed * 3) v.velocity.set(0, 0, 0); // a teleport, a leap landing
      v.position.set(e.x * S, 0, e.y * S); a.x = e.x; a.y = e.y; a.seen = t; list.push(a);
    }
    for (const [k, a] of this.bugs) if (a.seen !== t) this.bugs.delete(k);
    for (const a of list) { // neighbours within 3 m (n <= ~40, so a plain double loop)
      a.v.neighbors.length = 0;
      for (const b of list) if (b !== a && a.v.position.squaredDistanceTo(b.v.position) < 9) a.v.neighbors.push(b.v);
    }
  }
  /** yuka's proposed heading (radians, map space) for this bug chasing `target`, or null. */
  heading(e: object, target: object, dt: number): number | null {
    const a = this.bugs.get(e), p = this.prey.get(target); if (!a || !p) return null;
    a.pursuit.evader = p.m;
    const f = a.v.steering.calculate(Math.max(dt, 1e-3), this.f);
    const vx = a.v.velocity.x + f.x * 0.25, vz = a.v.velocity.z + f.z * 0.25; // the velocity a quarter second on (frame-rate independent)
    if (Math.hypot(vx, vz) < 1e-3) return null;
    this.steered++;
    return Math.atan2(vz, vx);
  }
  get size() { return this.bugs.size; }
}
