// t257: follows each monster through its attack and says how it stands this frame. Both views use it (fps/attacks3d.ts, render/Renderer.ts).
// It keeps its own clock from the moment it first sees an attack, so a slow device or a guest's late news never skips the blow.
import type { Enemy } from '../entities/Enemy';
import { hitKind, type Act, type ActKind } from '../game/acts';
import { COIL_S, REST, attackPose, coilPose, mixPose, moveLen, restPose, type Pose } from './attackMoves';

export interface Track { act: Act; k: ActKind; pose: Pose; from: Pose; /** seconds since the blow (negative = gathering), this frame and the one before */ p: number; p0: number; t: number; side: number; /** seconds between its plain hits, 0 = not known */ every: number; hitAt: number; /** 0..1 drawn back for the next plain hit */ coil: number; idle: boolean }
const tmp = restPose();
export class AttackTrack {
  private m = new WeakMap<Enemy, Track>();
  /** Call once a frame. null = it stands and walks as ever. */
  step(e: Enemy, time: number, dt: number): Track | null {
    const a = e.act; if (!a) return null; let s = this.m.get(e);
    if (!s || s.act.n !== a.n) {
      const late = time - a.at, len = a.wind + moveLen(a.k), hit = a.k === hitKind(e.data.id);
      if (!s) this.m.set(e, s = { act: a, k: a.k, pose: restPose(), from: restPose(), p: 0, p0: 0, t: 0, side: 1, every: 0, hitAt: -9, coil: 0, idle: false });
      else if (s.idle) Object.assign(s.pose, REST);
      Object.assign(s.from, s.pose); s.act = a; s.k = a.k; s.idle = late > len + 0.5; s.t = Math.max(0, Math.min(0.1, late)); s.p0 = -a.wind - 1e-3; s.p = s.t - a.wind;
      if (hit) { const gap = time - s.hitAt; s.every = gap > 0.3 && gap < 2.6 ? gap : 0; s.hitAt = time; s.side = -s.side; } else s.every = 0;
    } else { if (s.idle) return null; s.p0 = s.p; s.t += dt; s.p = s.t - s.act.wind; }
    if (s.idle) return null;
    const len = s.act.wind + moveLen(s.k); if (s.t < len) attackPose(s.pose, s.k, s.t, s.act.wind, s.from, s.side); else Object.assign(s.pose, REST);
    const q = s.every ? Math.max(0, Math.min(1, (s.t - s.every + COIL_S) / COIL_S)) * Math.max(0, Math.min(1, 1 - (s.t - s.every - 0.25) / 0.2)) : 0;
    s.coil = q; if (q > 0) mixPose(s.pose, s.pose, coilPose(tmp, s.k, 1, -s.side), q);
    else if (s.t >= len && (!s.every || s.t > s.every)) s.idle = true;
    return s;
  }
  at(e: Enemy) { const s = this.m.get(e); return s && !s.idle ? s : null; }
}
