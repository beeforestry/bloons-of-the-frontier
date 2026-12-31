// t257, t266: the Worm King's blows, and one of him as both views follow him: src/game/kingPose.ts holds the shapes, this reads the fight.
import type { Enemy } from '../entities/Enemy';
import { KingPose, STRANDS, kingAge, type KingBlow } from '../game/kingPose';
import { curve } from './attackMoves';
import type { Track } from './attackTrack';

/** How far a neck is whipped down (1 = flat ahead), by seconds after the blow. The giants take turns to bite; all three come down for the lash and, one after the other, to open the ground. */
const FANGS = [[0, 0], [0.04, -0.12], [0.1, 1.05, 1], [0.2, 0.95], [0.5, 0]] as const, LASH = [[0, -0.1], [0.07, 1.3, 1], [0.24, 1.2], [0.6, 0]] as const, PLUNGE = [[0, -0.1], [0.09, 1.45, 1], [0.35, 1.35], [0.75, 0]] as const, SHED = [[0, 0], [0.08, 1], [0.35, 0.8], [0.7, 0]] as const;
function down(k: Track, i: number): number { if (k.p < 0) return 0; if (k.k === 'fangs') { const o = (i + k.act.n) % 3; return curve(FANGS, k.p - o * 0.07) * (o ? 0.8 : 1); } return k.k === 'lash' ? curve(LASH, k.p - i * 0.03) : k.k === 'erupt' ? curve(PLUNGE, k.p - i * 0.14) : 0; }
export function blowOf(k: Track | null): KingBlow | null { return k ? { act: k.act, down: [down(k, 0), down(k, 1), down(k, 2)], wild: k.k === 'shed' ? curve(SHED, k.p) : 0, coil: k.coil } : null; }

/** The moments that throw earth: he churns it as he moves, breaks out of it, falls on it, goes back under. */
export type KingWord = 'dust' | 'break' | 'fall' | 'sink';
export class KingMind {
  readonly pose = new KingPose(); private bite: number | undefined; private said = -1; private stride = 0; /** seconds since he died, -1 = alive */ dead = -1; age = 0; x = 0; y = 0;
  constructor(readonly e: Enemy, private readonly S: number) {}
  /** One frame, x and y in metres. wind: 0..1 while he rears back for a blow; hold: his picture is not here yet. */
  step(time: number, dt: number, yaw: number, wind: number, tk: Track | null, hold = false, floor?: (a: number, b: number) => number): KingPose {
    const e = this.e, bc = e.ov.biteCd ?? 0, bit = this.bite !== undefined && bc > this.bite + 0.05; this.bite = bc; this.age = kingAge(e, time, hold); if (this.dead >= 0) this.dead += dt; else { this.x = e.x * this.S; this.y = e.y * this.S; }
    return this.pose.step({ x: this.x, y: this.y, yaw, time: time + e.uid, dt, wind, hp: Math.max(0, e.hp / Math.max(1, e.maxHp)), still: this.dead < 0 && (e.el?.frozenT > 0 || e.stunT > 0), age: this.age, dead: this.dead, blow: this.dead < 0 ? blowOf(tk) : null, bit, floor });
  }
  die() { this.dead = 0; this.said = 100; }
  /** What has happened since the last call: ahead / aside of him and how wide, metres. */
  tell(f: (k: KingWord, a: number, b: number, r: number) => void) {
    const was = this.said, d = this.dead, now = (this.said = d >= 0 ? 100 + d : this.age); if (was < 0) { if (now > 0.4) return; } const on = (t: number) => was < t && now >= t;
    if (on(0.05)) f('dust', 0, 0, 2.2); if (on(103.1)) f('sink', 0, 0, 2.4);
    STRANDS.forEach((c, i) => { if (on(c.out + 0.06)) f('break', c.a, c.b, i ? 1.5 : 2.6); if (!c.coil && on(101.32 + i * 0.16)) f('fall', c.h * 0.6, [0.6, 1.6, -1.6][i], i ? 1.6 : 2.4); });
    const n = Math.floor(this.pose.walked / 0.8); if (d < 0 && n !== this.stride) { this.stride = n; f('dust', -1.2 - Math.random() * 1.2, (Math.random() - 0.5) * 2.4, 1); }
  }
}
