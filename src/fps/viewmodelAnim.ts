// First-person combat feel, part 2 (AAA polish pass): procedural viewmodel animation and camera beats
// that Possess.ts layers on top of its sway / bob / recoil (src/fps/weaponFeel.ts):
//   * reload motion: the gun tilts and drops, the magazine comes out (a jerk down), goes in (a jolt up),
//     the bolt is racked (a pull back), then the gun settles back with a small overshoot;
//   * kill confirm: a ~40 ms hitstop on the viewmodel and local effects, a quick FOV punch-in and a light
//     camera thump;
//   * drop / landing: stepping off a ledge no longer teleports the eye down a storey. The eye falls with gravity
//     and dips on landing, and the gun dips with it;
//   * eased ADS: the aim pose and FOV follow a smoothstep curve instead of a straight ramp.
// Everything here is pure math on small state (no three.js objects); camera kicks are scaled by the screen-shake
// setting (Full 1 / Reduced 0.4 / Off 0).
import { spring, ease, type Spring } from './weaponFeel';

export const COMBAT_FEEL = {
  /** kill confirm: hitstop length (s) and how slow time runs during it, FOV punch (deg), camera thump (rad) */
  hitstop: 0.042, hitstopScale: 0.08, killFov: 2.6, bossFov: 4.2, killThump: 0.012,
  /** FOV punch spring */
  fovK: 260, fovC: 20,
  /** drops: smallest drop that becomes a fall (m), gravity (m/s²), landing dip per (m/s) of fall speed, its cap (m) */
  dropMin: 0.28, gravity: 18, landDip: 0.012, landMax: 0.1, dipK: 170, dipC: 15,
  /** steps up: more than this in a 60th of a second (m) is smoothed, lagging at most liftMax (m) and catching up at liftV (m/s) or faster */
  liftMin: 0.11, liftMax: 1.2, liftV: 1.2,
  /** reload pose: tilt (rad), drop (m), mag-out jerk, mag-in jolt, rack pull (m) */
  reloadRoll: 0.42, reloadPitch: 0.22, reloadDrop: 0.075, magOut: 0.035, magIn: 0.03, rack: 0.03,
};

/** Smooth bump centred on `c`, `w` wide each side (0 outside). */
const bump = (p: number, c: number, w: number) => { const t = Math.abs(p - c) / w; return t >= 1 ? 0 : 0.5 + 0.5 * Math.cos(t * Math.PI); };

export interface VmPose { x: number; y: number; z: number; rx: number; ry: number; rz: number }

/** Reload pose offsets for progress p (0 = just started, 1 = done). */
export function reloadPose(p: number, out: VmPose): VmPose {
  const C = COMBAT_FEEL;
  out.x = out.y = out.z = out.rx = out.ry = out.rz = 0;
  if (!(p > 0 && p < 1)) return out;
  // envelope: tip in over the first 18%, hold, come back over the last 15%
  const env = p < 0.18 ? ease(p / 0.18) : p > 0.85 ? ease((1 - p) / 0.15) : 1;
  const out1 = bump(p, 0.3, 0.09), in1 = bump(p, 0.58, 0.07), rack = bump(p, 0.76, 0.07);
  out.rz = C.reloadRoll * env;                                // roll the gun onto its side
  out.rx = C.reloadPitch * env + in1 * 0.12 - out1 * 0.08;   // muzzle up a little; mag-in rocks it
  out.ry = -0.12 * env;
  out.x = -0.03 * env;
  out.y = -C.reloadDrop * env - out1 * C.magOut + in1 * C.magIn;
  out.z = 0.02 * env + rack * C.rack;
  return out;
}

export class CombatFeel {
  /** FOV punch (deg, negative = zoom in), landing dip (m), eye drop offset (m above the ground eye) */
  readonly fov: Spring = { x: 0, v: 0 }; readonly dip: Spring = { x: 0, v: 0 };
  drop = 0; dropV = 0; lift = 0;
  /** hitstop time left (s) */
  stopT = 0;
  /** counters for tests */
  stats = { kills: 0, hitstops: 0, falls: 0, lands: 0, maxDrop: 0, reloadFrames: 0, maxFovPunch: 0 };
  private lastEye = NaN; private lastX = NaN; private lastZ = NaN;
  private pose: VmPose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  /** time-scale for the viewmodel / local fx this frame (hitstop) */
  get timeScale() { return this.stopT > 0 ? COMBAT_FEEL.hitstopScale : 1; }

  /** The enemy you hit just died. Returns a camera pitch impulse (rad/s) for the caller's punch spring. */
  onKill(boss: boolean, shake: number): number {
    const C = COMBAT_FEEL; this.stats.kills++;
    this.stopT = C.hitstop; this.stats.hitstops++;
    this.fov.v -= (boss ? C.bossFov : C.killFov) * 32 * Math.max(0.35, shake);
    return C.killThump * 30 * shake;
  }
  /** Ground eye height in, smoothed eye height out (troops on foot only; others pass `onFoot` false). */
  eye(y: number, dt: number, onFoot: boolean, shake: number, x = 0, z = 0, hop = true): number {
    const C = COMBAT_FEEL, jumped = Math.hypot(x - this.lastX, z - this.lastZ) > 2.5; this.lastX = x; this.lastZ = z; // teleports / respawns don't fall
    if (!onFoot || jumped || !Number.isFinite(this.lastEye) || dt <= 0) { this.lastEye = y; this.drop = 0; this.dropV = 0; this.lift = 0; return y; }
    const fell = this.lastEye - y; this.lastEye = y;
    if (fell > C.dropMin && fell < 45) { if (this.drop <= 0) this.stats.falls++; this.drop += fell; this.stats.maxDrop = Math.max(this.stats.maxDrop, this.drop); }
    else if (fell < -0.02 && this.drop > 0) this.drop = Math.max(0, this.drop + fell); // stepping back up eats the fall
    else if (hop && fell < -C.liftMin * Math.max(dt, 1 / 60) * 60) this.lift = Math.min(C.liftMax, this.lift - fell); // t209: hopping up onto a ledge: rise over a moment instead of in one frame
    this.lift = Math.max(0, this.lift - (C.liftV + this.lift * 6) * dt);
    if (this.drop > 0) {
      this.dropV += C.gravity * dt; this.drop -= this.dropV * dt;
      if (this.drop <= 0) { this.drop = 0; const k = Math.min(C.landMax, this.dropV * C.landDip); this.dip.v -= k * 30 * Math.max(0.3, shake); this.dropV = 0; this.stats.lands++; }
    }
    return y + this.drop - this.lift;
  }
  /** Advance springs / timers. `dt` is the real frame time. */
  update(dt: number) {
    const st = Math.min(dt, 0.1) * this.timeScale;
    this.stopT = Math.max(0, this.stopT - dt);
    spring(this.fov, 0, COMBAT_FEEL.fovK, COMBAT_FEEL.fovC, st);
    spring(this.dip, 0, COMBAT_FEEL.dipK, COMBAT_FEEL.dipC, st);
    this.stats.maxFovPunch = Math.max(this.stats.maxFovPunch, -this.fov.x);
  }
  /** Reload pose for the remaining reload time (0 = not reloading). */
  reload(reloadT: number, dur: number): VmPose {
    const p = reloadT > 0 && dur > 0 ? 1 - reloadT / dur : 0;
    if (p > 0) this.stats.reloadFrames++;
    return reloadPose(p, this.pose);
  }
  state() { return { fovPunch: +this.fov.x.toFixed(3), dip: +this.dip.x.toFixed(4), drop: +this.drop.toFixed(3), stop: +this.stopT.toFixed(3), ...this.stats, maxDrop: +this.stats.maxDrop.toFixed(2), maxFovPunch: +this.stats.maxFovPunch.toFixed(2) }; }
}
