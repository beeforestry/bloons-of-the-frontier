// t266: how the Worm King holds himself this frame, for both views: the map strings pictures of his rings along these spines (render/kingArt.ts), first person
// bends its model with them (fps/wormKing.ts). Metres from his place: x ahead, y up, z to his right. Pure drawing: nothing here touches a rule.
// Three giants rear up out of the ground and two bends of a body as thick as they are roll through it behind them. He is born out of the earth, and dying
// he screams, falls limp and sinks back into it.
import type { Enemy } from '../entities/Enemy';
import type { Act } from './acts';

/** Rings of a body: one bone each, and one more that carries the head. */
export const KRINGS = 24, KNODES = KRINGS + 1;
/** reach (m), thickness, foot: ahead / aside (m), phase; when it breaks out of the ground, seconds after he does. coil = a bend without a head: which way it runs, and its radius. */
export interface Strand { h: number; r: number; a: number; b: number; p: number; out: number; king?: boolean; coil?: { dir: number; arc: number } }
export const STRANDS: readonly Strand[] = [
  { h: 4.75, r: 0.56, a: 0.1, b: 0, p: 0, out: 0.42, king: true }, { h: 3.45, r: 0.41, a: -0.4, b: 1.15, p: 2.1, out: 0.7 }, { h: 3.05, r: 0.37, a: -0.3, b: -1.2, p: 4.3, out: 0.86 },
  { h: 4.3, r: 0.43, a: -0.75, b: -0.62, p: 1.1, out: 1.0, coil: { dir: Math.PI - 0.32, arc: 0.95 } }, { h: 3.9, r: 0.38, a: -1.35, b: 0.95, p: 3.6, out: 1.2, coil: { dir: Math.PI + 0.5, arc: 0.8 } },
];
/** Seconds: coming out of the ground, and dying until he is gone. */
export const KING_RISE = 2, KING_DIE = 4.6;
const ss = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, wrap = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));

/** Whose first sight either view had, and when (game time), so changing the view does not bring him up twice. */
const born = new WeakMap<Enemy, number>();
/** Seconds since he came out of the ground. A view that has nothing to draw yet passes hold: he waits for it, if he has only just come. */
export function kingAge(e: Enemy, time: number, hold = false): number { let b = born.get(e); if (b === undefined || (hold && time - b < 3)) born.set(e, (b = time)); return time - b; }

/** What the attack he is in the middle of does with each giant (0..1 down on the ground), and how wildly they thrash. */
export interface KingBlow { act: Act | null; down: readonly [number, number, number]; wild: number; coil: number }
export interface KingIn { x: number; y: number; yaw: number; time: number; dt: number; /** 0..1 while he rears back for a blow */ wind: number; hp: number; still: boolean; age: number; /** seconds since he died, -1 = alive */ dead: number; blow: KingBlow | null; /** his plain bite has just landed */ bit: boolean; /** ground height against his own, metres, at a spot ahead / aside */ floor?: (a: number, b: number) => number }

export class KingPose {
  /** Per strand and node: place, thickness (m), and the way its back looks. */
  readonly pos = new Float32Array(STRANDS.length * KNODES * 3); readonly rad = new Float32Array(STRANDS.length * KNODES); readonly back = new Float32Array(STRANDS.length * KNODES * 3); readonly dir = new Float32Array(STRANDS.length * KNODES * 3);
  /** How far each giant's jaws are open; how much of a strand is out of the ground. */
  readonly open = new Float32Array(STRANDS.length); readonly shown = new Float32Array(STRANDS.length);
  size = 1; yaw = 0; /** 0..1: how high the broken ground stands */ mound = 0; /** 0..1: life gone out of the hide */ pale = 0; /** m/s */ speed = 0; walked = 0;
  private rear = 0; private strike = 0; private lx = NaN; private ly = NaN; private side = 0; /** his own time: it nearly stops when he is frozen or stunned */ private t = 0;

  step(q: KingIn): this {
    const dt = q.dt, dead = q.dead >= 0, d = q.dead; if (Number.isNaN(this.lx)) { this.lx = q.x; this.ly = q.y; this.yaw = q.yaw; this.size = 0.72 + 0.28 * q.hp; this.t = q.time % 600; } this.t += dt * (q.still ? 0.1 : 1); const T = this.t;
    const mv = Math.min(1, Math.hypot(q.x - this.lx, q.y - this.ly)); this.lx = q.x; this.ly = q.y; if (dt > 0) { this.speed += (mv / dt - this.speed) * Math.min(1, dt * 5); if (!dead) this.walked += mv; }
    const turn = wrap(q.yaw - this.yaw); if (!dead) { this.yaw = wrap(this.yaw + turn * Math.min(1, dt * 7)); this.side += (Math.max(-0.8, Math.min(0.8, turn)) - this.side) * Math.min(1, dt * 6); }
    if (!dead) this.size += (0.72 + 0.28 * q.hp - this.size) * Math.min(1, dt * 3);
    if (q.bit || (this.rear > 0.6 && q.wind <= 0 && !q.blow)) this.strike = 1; this.strike = q.blow ? 0 : Math.max(0, this.strike - dt * 2.4); this.rear += ((dead ? 0 : q.wind) - this.rear) * Math.min(1, dt * 9); if (q.blow && q.blow.coil > 0) this.rear = Math.max(this.rear, q.blow.coil * 0.75);
    const hit = this.strike > 0 ? Math.sin(Math.min(1, (1 - this.strike) * 1.6) * Math.PI) : 0, go = Math.min(1, this.speed / 4), age = q.age;
    // now and then, when nothing else goes on, the great one lifts his head and opens up
    const cyc = T % 9.5, call = dead || q.still || this.rear > 0.1 || q.blow ? 0 : ss(cyc, 7.2, 7.7) * (1 - ss(cyc, 8.7, 9.3)), roar = ss(age, 1.0, 1.25) * (1 - ss(age, 1.75, 2.1));
    this.mound = ss(age, 0, 0.55) * (dead ? 1 - ss(d, KING_DIE - 0.9, KING_DIE) : 1); this.pale = dead ? ss(d, 0.9, 3.2) : 0;
    const scream = dead ? ss(d, 0, 0.12) * (1 - ss(d, 0.75, 1.1)) : 0, sink = dead ? ss(d, 2.7, KING_DIE) : 0;
    STRANDS.forEach((c, i) => {
      const K = this.size, em = ss(age, c.out, c.out + 0.62), pop = Math.sin(Math.min(1, Math.max(0, (age - c.out - 0.15) / 0.9)) * Math.PI) * (age < c.out + 1.1 ? 1 : 0), tt = T * (0.9 + (i % 3) * 0.13) + c.p, o = i * KNODES;
      const R = c.r * (0.7 + 0.3 * K) * (1 - 0.18 * sink), H = c.h * K, L = H / KRINGS, w = q.blow?.wild ?? 0, fall = dead ? Math.pow(Math.min(1, Math.max(0, (d - 0.8 - i * 0.16) / 0.55)), 2) : 0, limp = dead ? ss(d, 0.8 + i * 0.16, 1.5 + i * 0.16) : 0;
      let px = c.a * 1.1, py = -0.35 - sink * 1.5 * R / 0.4, pz = c.b * 1.05;
      if (c.coil) { // a bend of the body: up out of one hole, over and down into another, and the hide slides through it as he goes
        const beat = 0.5 + 0.5 * Math.sin(this.walked * 1.5 + c.p * 2 + T * 0.7), low = (1 - em) * 1.9 + sink * 1.2 + limp * 0.25 + (0.42 - 0.2 * go) * beat * (1 - limp) + 0.1, arc = c.coil.arc * K * (1 + 0.08 * Math.sin(tt * 1.3)), A = Math.PI * arc, slide = dead ? 0.3 : ((this.walked * 0.9 + T * 0.12) % (L * 4)) + L * 0.2;
        const dir = c.coil.dir + 0.12 * Math.sin(tt * 0.7) - this.side * 0.5, cx = Math.cos(dir), cz = Math.sin(dir); py = -low * K;
        for (let j = 0; j < KNODES; j++) { // counted from the far hole, so the hide runs forwards
          const s = (KNODES - 1 - j) * L - (KRINGS * L - A) * 0.5 - slide + L * 2, u = Math.max(0, Math.min(A, s)) / arc, over = s < 0 ? s : s > A ? A - s : 0, sway = 0.16 * Math.sin(u * 2 + tt), X = px + cx * arc * (1 - Math.cos(u)) - cz * sway, Z = pz + cz * arc * (1 - Math.cos(u)) + cx * sway, Y = py + arc * Math.sin(u) * (1 - 0.25 * limp) + over;
          this.put(o + j, X, Y, Z, R * (1 + 0.06 * Math.sin(tt * 3 - j * 0.9)));
        }
        this.open[i] = 0; this.shown[i] = em > 0 && arc - low * K + R > 0 ? 1 : 0; this.turn(i, cx, 0, cz); return;
      }
      const lag = q.blow ? q.blow.down[i as 0 | 1 | 2] : Math.max(0, hit - i * 0.12), wild = Math.max(w, scream), lift = this.rear * 0.75 + call * (c.king ? 0.45 : 0.15) + scream * 0.55 + pop * 0.5, hid = (1 - em) * (H + 0.6), lieTo = [0.18, 0.75, -0.7][i], away = c.b * 0.3; py -= hid;
      for (let j = 0; j < KNODES; j++) {
        const s = j / KRINGS, a = j * L - hid - 0.35; // metres of it above the ground
        // it climbs out nearly straight, arches over and looks ahead; it draws itself up before a blow and whips down with it
        let up = 1.7 - 1.95 * Math.pow(s, 1.9) + lift * s - lag * (1.15 * s + 0.35 * s * s) + 0.11 * Math.sin(tt * 1.7 - s * 3.4) + 0.05 * Math.sin(tt * 3.1 - s * 6) - go * 0.16 * s * (1 + Math.sin(this.walked * 1.5 - s * 3 + c.p));
        let sd = (0.36 * Math.sin(tt * 1.1 - s * 3) + away * (1 - s) + 0.12 * Math.sin(tt * 0.43 + 1) * s) * Math.max(0, 1 - lag * 0.7) + this.side * s * 0.7 + wild * (c.b * 0.5 + 0.55 * Math.sin(q.time * 24 + i * 2 - s * 4) * s);
        if (limp > 0) { const m = Math.max(fall, limp * 0.35); up += (1.5 * Math.exp(-s * 7.5) - 0.05 - up) * m; sd += (lieTo + 0.5 * Math.sin(s * 5 + c.p) - sd) * m; if (d > 1.2) up += 0.1 * Math.sin(d * 9 + i) * Math.exp(-(d - 1.2) * 2.4) * s; }
        const g = ss(a, -0.1, 0.35); up = 1.5708 + (up - 1.5708) * g; sd *= g;
        const cu = Math.cos(up); let vx = cu * Math.cos(sd), vy = Math.sin(up), vz = cu * Math.sin(sd) + sd * 0.4 * g; const l = 1 / Math.hypot(vx, vy, vz); vx *= l; vy *= l; vz *= l;
        const taper = 1.16 - 0.36 * s, swell = 1 + (0.07 + 0.2 * w) * Math.sin(tt * 3 - s * 9 + w * q.time * 18) * (1 - limp), r = R * taper * swell * (1 - 0.12 * limp);
        if (j) { const e = L * (1 + lag * 0.35); px += vx * e; py += vy * e; pz += vz * e; if (a > 0.5) { const f = (q.floor ? q.floor(px, pz) : 0) + r * 0.82 - sink * 1.5 * R / 0.4; if (py < f) py += (f - py) * 0.9; } }
        this.put(o + j, px, py, pz, r);
      }
      this.open[i] = Math.max(0, Math.min(1, (0.32 + 0.13 * Math.sin(tt * 1.3) * Math.sin(tt * 0.47 + 1) + (lag > 0 ? lag * 0.5 : 0) + this.rear * 0.8 + w * 0.7 + call * (c.king ? 0.75 : 0.35) + Math.max(roar, pop * 0.6) * 0.8 + scream) * (1 - limp) + limp * (0.34 + 0.06 * i)));
      this.shown[i] = em > 0 && sink < 1 ? 1 : 0; this.turn(i, -1, 0, 0);
    });
    return this;
  }
  private put(k: number, x: number, y: number, z: number, r: number) { const p = this.pos; p[k * 3] = x; p[k * 3 + 1] = y; p[k * 3 + 2] = z; this.rad[k] = r; }
  /** Directions along a strand, and its back carried on without twist from (bx, by, bz). */
  private turn(i: number, bx: number, by: number, bz: number) {
    const p = this.pos, o = i * KNODES;
    for (let j = 0; j < KNODES; j++) {
      const a = (o + Math.max(0, j - 1)) * 3, b = (o + Math.min(KNODES - 1, j + 1)) * 3, k = (o + j) * 3; let x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2]; const l = 1 / (Math.hypot(x, y, z) || 1); x *= l; y *= l; z *= l;
      const q = bx * x + by * y + bz * z; bx -= x * q; by -= y * q; bz -= z * q; const n = 1 / (Math.hypot(bx, by, bz) || 1); bx *= n; by *= n; bz *= n; this.dir[k] = x; this.dir[k + 1] = y; this.dir[k + 2] = z; this.back[k] = bx; this.back[k + 1] = by; this.back[k + 2] = bz;
    }
  }
}
