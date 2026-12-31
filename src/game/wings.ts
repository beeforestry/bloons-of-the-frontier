// t267: how the Hive Gargoyle flies, and how it comes down. Drawings only (the map and first person both ask here): where it is, how fast it
// goes and what it hits are decided where they always were (Enemy.ts on the lanes, overrun/wasps.ts in survival). What you see follows from how
// it moves, so a guest sees the same as the host: it leans into a turn, drops its nose to speed up, sweeps its wings back when it dives, and a
// shot one loses a wing and spins to the ground.
import type { DeathEvent } from '../systems/Deaths';

export const winged = (id: string) => id === 'gargoyle';
export const WING = {
  /** m it flies above a lane, and map px of height per metre in the drawings */ laneM: 6.5, pxM: 7,
  /** m it sways to either side on a lane */ weave: 1.1, /** wing beats a second */ beat: 7,
  /** lying on the ground, s, the last of it sinking away */ lie: 2.8, gone: 0.7,
  /** how many fall at once (map, first person, first person on phones) */ max2d: 16, max3d: 10, maxTouch: 5,
} as const;

export interface WingPose { /** m above the ground (lanes only; in survival the game says) */ alt: number; /** m to its right of where it is */ side: number; /** rad: right side down */ bank: number; /** rad: nose up */ pitch: number; /** rad, counts up */ beat: number; /** 0 open, 1 swept back for a dive */ sweep: number; /** 0..1 just spat */ spit: number }
interface St extends WingPose { x: number; y: number; a: number; at: number; h: number; vx: number; vy: number; turn: number; climb: number; acid: number; spitT: number }
/** What it needs to know of an enemy. */
export interface Flyer { uid: number; x: number; y: number; ang: number; acidT: number; ov: { alt?: number }; slowAmt: number }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));

export class Wings {
  private st = new WeakMap<object, St>();
  /** `now` = game time (s), `mpp` = metres per map px, `gh` = the ground under it (m). */
  pose(e: Flyer, now: number, mpp: number, gh = 0): WingPose {
    const lane = e.ov.alt == null, h = lane ? 0 : e.ov.alt! - gh; let s = this.st.get(e);
    if (!s) this.st.set(e, s = { x: e.x, y: e.y, a: e.ang, at: now, h, vx: 0, vy: 0, turn: 0, climb: 0, acid: e.acidT, spitT: 9, alt: lane ? WING.laneM : h, side: 0, bank: 0, pitch: 0, beat: e.uid * 1.7, sweep: 0, spit: 0 });
    const dt = now - s.at; if (dt <= 0) return s; if (dt > 0.25) { s.x = e.x; s.y = e.y; s.a = e.ang; s.h = h; }
    const q = Math.min(dt, 0.1), k = 1 - Math.exp(-q * 7), mx = ((e.x - s.x) * mpp) / dt, my = ((e.y - s.y) * mpp) / dt, ca = Math.cos(e.ang), sa = Math.sin(e.ang);
    s.at = now; s.x = e.x; s.y = e.y; s.vx += (clamp(mx, 30) - s.vx) * k; s.vy += (clamp(my, 30) - s.vy) * k; s.turn += (clamp(wrap(e.ang - s.a) / dt, 5) - s.turn) * k; s.a = e.ang; s.climb += (clamp((h - s.h) / dt, 14) - s.climb) * k; s.h = h;
    const ahead = s.vx * ca + s.vy * sa, across = -s.vx * sa + s.vy * ca, dive = !lane && s.climb < -2.5 && ahead > 6 ? 1 : 0, w = now * 0.95 + e.uid * 2.1, slow = 1 - 0.6 * e.slowAmt;
    // it spat: the head goes down and the body kicks up behind it
    if (e.acidT > s.acid + 1) s.spitT = 0; s.acid = e.acidT; s.spitT += dt; s.spit = s.spitT < 0.5 ? Math.sin((s.spitT / 0.5) * Math.PI) : 0;
    const sway = lane ? WING.weave * (Math.sin(w) + 0.35 * Math.sin(w * 2.3 + 1)) / 1.35 : 0, lean = lane ? 0.62 * (Math.cos(w) + 0.8 * Math.cos(w * 2.3 + 1)) / 1.35 : 0;
    s.side += (sway - s.side) * Math.min(1, q * 3); s.alt = lane ? WING.laneM + 0.45 * Math.sin(w * 1.3 + 2) - 0.7 * s.spit : h;
    const bank = clamp(s.turn * 0.34 + across * 0.05 + lean, 0.85), pitch = clamp(s.climb * 0.055 - Math.max(0, ahead) * 0.012 - Math.min(0, ahead) * 0.3 - 0.45 * s.spit, 0.8);
    s.bank += (bank - s.bank) * (1 - Math.exp(-q * 6)); s.pitch += (pitch - s.pitch) * (1 - Math.exp(-q * 8)); s.sweep += (dive - s.sweep) * (1 - Math.exp(-q * 11));
    s.beat += q * Math.PI * 2 * (WING.beat * slow * (1 + clamp(s.climb, 6) * 0.09) * (1 - 0.72 * s.sweep)); return s;
  }
}

/** One of them coming down. */
export interface Fall { seq: number; uid: number; /** map px */ x: number; y: number; /** where it flew */ a: number; /** m above the ground */ h: number; /** m/s */ vx: number; vy: number; /** the side that lost its wing: 1 right, -1 left */ lost: 1 | -1; burn: boolean; /** s to the ground */ T: number; t: number; hit: boolean }
export interface FallPose { x: number; y: number; h: number; yaw: number; /** rad: right side down */ roll: number; pitch: number; beat: number; /** 1, then 0 as it goes */ k: number; /** the wing it lost, by itself */ wing: { x: number; y: number; h: number; yaw: number; roll: number; k: number } }
/** Shot, burnt or shocked: it falls in one piece. Blown up or frozen, it breaks as before. */
export const spins = (d: DeathEvent) => winged(d.id) && !d.layer && d.cause !== 'boom' && d.cause !== 'ice';
export function fallOf(d: DeathEvent, gh: number): Fall {
  const h = Math.max(0.5, d.alt != null ? d.alt - gh : WING.laneM), lost = d.uid % 2 ? 1 : -1, fx = Math.cos(d.ang) * 2.4 + d.dx * 2.2, fy = Math.sin(d.ang) * 2.4 + d.dy * 2.2;
  return { seq: d.seq, uid: Math.abs(d.uid), x: d.x, y: d.y, a: d.ang, h, vx: fx, vy: fy, lost, burn: d.cause === 'burn', T: Math.min(1.5, 0.42 + 0.115 * h), t: 0, hit: false };
}
export const fallOver = (f: Fall) => f.t > f.T + WING.lie;
/** Where a falling one is now. */
export function fallPose(f: Fall, mpp: number): FallPose {
  const k = Math.min(1, f.t / f.T), after = Math.max(0, f.t - f.T), spin = f.lost * (8.5 + (f.uid % 3)), run = f.T * (1 - Math.exp(-f.t * 1.6 / f.T)) / 1.6 + 0.22 * (1 - Math.exp(-after * 6)), R = 0.55 * Math.sin(k * Math.PI * 0.9);
  const yaw = f.a + spin * f.T * (k * 0.35 + 0.65 * k * k) + f.lost * 0.5 * (1 - Math.exp(-after * 5)), c = f.a + spin * f.t;
  // it turns over on the side that has nothing to hold it, and lies on its back; the legs and the last wing give out in three goes
  const twitch = after > 0 ? [0.25, 0.8, 1.35].reduce((n, t0) => n + Math.max(0, 1 - Math.abs(after - t0) / 0.14), 0) : 0, over = 1 - Math.exp(-after * 9);
  const roll = f.lost * (0.95 * Math.sin(Math.min(1, k * 1.6) * Math.PI / 2) + 0.35 * Math.sin(f.t * 13) * (1 - over) + (2.85 - 0.95) * over + twitch * 0.12), pitch = -0.55 * Math.sin(k * Math.PI * 0.5) * (1 - over) + 0.18 * Math.sin(f.t * 9) * (1 - k);
  const left = WING.lie - after, sink = after > 0 && left < WING.gone ? Math.max(0, left / WING.gone) : 1;
  // the torn wing drops like a leaf, swinging from side to side
  const w = f.t, drop = Math.max(0, f.h + 0.4 - 2.6 * w), land = (f.h + 0.4) / 2.6, on = Math.min(w, land), sw = Math.sin(on * 4.2 + f.uid) * 0.7, side = f.a + f.lost * Math.PI / 2;
  return {
    x: f.x + (f.vx * run + Math.cos(c) * R - Math.cos(f.a) * R * 0.4) / mpp, y: f.y + (f.vy * run + Math.sin(c) * R - Math.sin(f.a) * R * 0.4) / mpp, h: f.h * (1 - k * k) + 0.35 * Math.sin(k * Math.PI), yaw, roll, pitch, beat: f.uid + (k < 1 ? f.t * 62 : 0) + twitch * 1.6, k: sink,
    wing: { x: f.x + (Math.cos(side) * (0.9 + on * 0.8) + Math.cos(f.a) * sw) / mpp, y: f.y + (Math.sin(side) * (0.9 + on * 0.8) + Math.sin(f.a) * sw) / mpp, h: drop, yaw: f.a + on * 2.2 * f.lost, roll: Math.sin(on * 5 + f.uid) * 0.8 * (w < land ? 1 : 0), k: sink },
  };
}
/** Those coming down in one view. It reads the deaths by itself; `land` is called once for each that hits the ground. */
export class Falls {
  list: Fall[] = []; private cur = -1; stats = { fell: 0, landed: 0 };
  constructor(public max: number) {}
  /** Another match, or this view was away: what died meanwhile is gone. */
  take(deaths: DeathEvent[], seq: number, ground: (x: number, y: number) => number, now: number): Fall[] {
    if (this.cur < 0 || this.cur > seq) { this.cur = seq; this.list.length = 0; return []; } const out: Fall[] = [];
    for (const d of deaths) if (d.seq > this.cur && spins(d) && (d.time == null || now - d.time < 0.75)) { const f = fallOf(d, ground(d.x, d.y)); this.list.push(f); out.push(f); this.stats.fell++; while (this.list.length > this.max) this.list.shift(); }
    this.cur = seq; return out;
  }
  step(dt: number, land: (f: Fall) => void) { for (const f of this.list) { f.t += dt; if (!f.hit && f.t >= f.T) { f.hit = true; this.stats.landed++; land(f); } } if (this.list.some(fallOver)) this.list = this.list.filter((f) => !fallOver(f)); }
}
