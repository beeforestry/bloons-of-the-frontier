// =============================================================================
// t301: how a walking monster takes a hit in first person. Before, every hit was the same little lean backwards, whoever fired, from wherever. Now
// it goes the way the shot pushed it: shot from the left it rocks to its right, a head shot snaps it back, a leg shot makes it stumble towards you,
// an arm shot turns it, a blast lifts and throws it about. How far depends on how much of its health the hit took and how big the beast is; under a
// stream of bullets it braces instead of being pinned. Enough damage in a short time and it staggers, with a cry you can place.
//
// For the eyes and ears only: nothing here is read by the rules, a staggering monster bites and walks exactly as before, and while it strikes the
// stagger holds back so the strike stays readable. It reads Enemy.blow (host and co-op guests note it alike) and what health the match shows.
// =============================================================================
import type { Enemy } from '../entities/Enemy';

export const REACT = {
  /** spring: stiffness, damping; speed that makes one radian of peak */ k: 140, c: 16, kick: 25,
  /** farthest it leans (rad) and is pushed (x body size): small beasts, heavy ones, bosses */ lean: [0.36, 0.22, 0.085], size: [1, 0.6, 0.24], push: 0.3,
  /** bracing: what each further hit within `braceT` s is worth, and the least */ brace: 0.78, braceT: 0.45, least: 0.3,
  /** stagger: share of its health within about a second, and seconds until the next */ need: [0.34, 0.24, 0.06], again: [1.7, 2.6, 5], stagger: 0.6, /** it forgets damage (1/s) */ forget: 0.9,
  /** farther than this from the eye nothing moves (m) */ far: 70, cryGap: 0.45, cryFar: 45,
};
/** One monster's state; the offsets are in its own frame: f = forward, s = to its side. */
export interface React { n: number; hp: number; sh: number; f: number; vf: number; s: number; vs: number; tw: number; vt: number; up: number; vu: number; grip: number; last: number; sum: number; stag: number; free: number; sf: number; ss: number }
/** What to do with the body this frame: lean (rotation z), roll (rotation x), twist (rotation y), push along the ground (x body size, world), lift. */
export interface Out { lean: number; roll: number; twist: number; px: number; pz: number; up: number; swell: number }
const ZERO: Out = { lean: 0, roll: 0, twist: 0, px: 0, pz: 0, up: 0, swell: 0 };
export const reactClass = (d: { boss?: boolean; heavy?: boolean }) => (d.boss ? 2 : d.heavy ? 1 : 0);

export class HitReact {
  /** read straight after step() */ readonly out: Out = { ...ZERO };
  stats = { hits: 0, staggers: 0, cries: 0, zones: {} as Record<string, number> };
  private cryT = -9; private t = 0;
  /** cry: a monster near you was hurt badly (only when it was seen to come from a hit) */
  constructor(private cry: (e: Enemy, boss: boolean) => void) {}
  fresh(e: Enemy): React { e.blowSeen = e.blow.n; return { n: e.blow.n, hp: e.hp, sh: e.shield, f: 0, vf: 0, s: 0, vs: 0, tw: 0, vt: 0, up: 0, vu: 0, grip: 1, last: -9, sum: 0, stag: 0, free: 0, sf: -1, ss: 0 }; }
  /** Once a frame, before the bodies. */
  tick(dt: number) { this.t += dt; }
  /** yaw = the body's rotation.y; dist = metres from the eye; busy = it is striking now; guest = a co-op mirror, whose health follows a moment later. */
  step(r: React, e: Enemy, yaw: number, dt: number, dist: number, busy: boolean, guest: boolean): Out {
    const o = this.out, R = REACT, b = e.blow, max = Math.max(1, e.maxHp), lost = Math.max(0, r.hp - e.hp) + Math.max(0, r.sh - e.shield), c = reactClass(e.data); r.hp = e.hp; r.sh = e.shield; r.sum = Math.max(0, r.sum - r.sum * R.forget * dt); if (r.free > 0) r.free -= dt;
    if (b.n !== r.n) {
      r.n = b.n; const amt = guest ? b.amt : lost; e.blowSeen = b.n; b.amt = 0;
      if (dist < R.far && dt > 0) this.hit(r, e, yaw, amt / max, c, b.x, b.y, b.zone, b.boom, dist);
    }
    else if (guest && lost > max * 0.04 && this.t - r.last > 0.6 && dist < R.far && dt > 0) this.hit(r, e, yaw, lost / max, c, e.x, e.y, '', false, dist); // a blow only the host saw: backwards, as far as the health says
    if (r.stag > 0) r.stag = Math.max(0, r.stag - dt);
    if (dist >= R.far || (r.stag <= 0 && Math.abs(r.f) + Math.abs(r.s) + Math.abs(r.tw) + r.up < 1e-4 && Math.abs(r.vf) + Math.abs(r.vs) + Math.abs(r.vt) + Math.abs(r.vu) < 1e-3)) { r.f = r.s = r.tw = r.up = r.vf = r.vs = r.vt = r.vu = 0; return Object.assign(o, ZERO); }
    const h = Math.min(dt, 0.25), n = Math.max(1, Math.ceil(h * 120)), q = h / n;
    for (let i = 0; i < n; i++) { r.vf += (-R.k * r.f - R.c * r.vf) * q; r.f += r.vf * q; r.vs += (-R.k * r.s - R.c * r.vs) * q; r.s += r.vs * q; r.vt += (-R.k * r.tw - R.c * r.vt) * q; r.tw += r.vt * q; r.vu += (-R.k * r.up - R.c * r.vu) * q; r.up += r.vu * q; }
    const L = R.lean[c], m = Math.hypot(r.f, r.s); if (m > L) { r.f *= L / m; r.s *= L / m; }
    const g = r.stag > 0 ? Math.sin(Math.PI * Math.min(1, (1 - r.stag / R.stagger) * 1.15)) : 0, hold = busy ? 0.35 : 1, st = Math.max(0, g) * L * 0.8 * hold;
    const f = r.f * hold + r.sf * st, s = r.s * hold + r.ss * st, ca = Math.cos(yaw), sa = Math.sin(yaw);
    o.lean = -f; o.roll = s; o.twist = (r.tw + Math.sin((1 - r.stag / R.stagger) * 9) * st * 0.5) * hold; o.up = Math.max(0, r.up); o.swell = Math.min(1, m / L);
    o.px = (ca * f + sa * s) * R.push; o.pz = (-sa * f + ca * s) * R.push; return o;
  }
  private hit(r: React, e: Enemy, yaw: number, part: number, c: number, fromX: number, fromY: number, zone: string, boom: boolean, dist: number) {
    const R = REACT, head = zone === 'head' || zone.startsWith('core'), leg = zone.startsWith('leg'), arm = zone.startsWith('arm'); this.stats.hits++; this.stats.zones[zone || '-'] = (this.stats.zones[zone || '-'] ?? 0) + 1;
    r.grip = this.t - r.last < R.braceT ? Math.max(R.least, r.grip * R.brace) : 1; r.last = this.t;
    let dx = e.x - fromX, dz = e.y - fromY; const D = Math.hypot(dx, dz), ca = Math.cos(yaw), sa = Math.sin(yaw); if (D < 1) { dx = -ca; dz = sa; } else { dx /= D; dz /= D; } // from nowhere: backwards
    const f = dx * ca - dz * sa, s = dx * sa + dz * ca; part = Math.min(1, part);
    const p = (0.07 + 0.55 * Math.sqrt(part)) * R.size[c] * r.grip * (boom ? 1.5 : head ? 1.3 : leg ? 0.8 : 1), v = Math.min(R.lean[c], p) * R.kick;
    if (leg) { r.vf -= f * v * 0.8; r.vs += s * v * 0.5; r.vt += (zone === 'legL' ? 1 : -1) * v * 0.5; } // the leg goes from under it: it pitches towards the shot
    else if (arm) { r.vf += f * v * 0.45; r.vs += s * v * 0.6; r.vt += (zone === 'armL' ? 1 : -1) * v * 1.1; }
    else { r.vf += f * v; r.vs += s * v; if (!head) r.vt += (((e.uid * 7 + r.n * 13) % 5) - 2) * 0.1 * v; }
    if (boom) r.vu += v * 0.9 * (c ? 0.3 : 1);
    r.sum += part; if (r.sum < R.need[c] || r.free > 0 || !e.alive) return;
    r.sum = 0; r.free = R.again[c]; r.stag = R.stagger; r.sf = leg ? -f : f; r.ss = s; this.stats.staggers++;
    if (dist < R.cryFar && this.t - this.cryT > R.cryGap) { this.cryT = this.t; this.stats.cries++; this.cry(e, c === 2); }
  }
}
