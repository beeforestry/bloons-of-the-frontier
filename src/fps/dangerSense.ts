// t303: how dangerous it is around you, 0..1, for the music (audio/music/fight.ts). Four times a second it adds up what can hurt you, by how near
// it is: a pack at ten metres is a fight, three bugs are not, a boss is one from far away. Only your own surroundings count, so a friend's fight
// across the map stays theirs, and a co-op guest's copy of the match gives the same answer as the host's.
import type { Game } from '../game/Game';
import { Enemy } from '../entities/Enemy';

export const SENSE = { every: 0.25, near: 35, boss: 130, hurtT: 4 };
interface Foe { x: number; y: number; r: number; boss: boolean; heavy: boolean; /** can't or won't touch you */ mild: boolean }
/** One foe's share at d metres. */
export function threatOf(f: Omit<Foe, 'x' | 'y'>, d: number): number {
  if (f.boss) return d >= SENSE.boss ? 0 : 0.8 * (1 - d / SENSE.boss);
  return d >= SENSE.near ? 0 : (1 - d / SENSE.near) * (0.1 + Math.min(0.2, f.r * 0.006)) * (f.heavy ? 1.8 : 1) * (f.mild ? 0.35 : 1);
}
/** All shares together, with how hurt you are (only counts when there is something near). */
export function dangerFrom(sum: number, hp: number, hurt: boolean): number {
  const s = 1 - Math.exp(-1.4 * sum); return s < 0.08 ? s : Math.min(1, s + 0.22 * Math.min(1, s * 3) * (1 - Math.max(0, Math.min(1, hp))) + (hurt ? 0.12 : 0));
}
export class DangerSense {
  now = 0; private t = 0; private hp = -1; private who: unknown = null; private hurtT = 0; private f = { r: 0, boss: false, heavy: false, mild: false };
  /** Every frame; true when there is a new answer in `now`. */
  update(dt: number, g: Game, me: { x: number; y: number }, hp: number, mpp: number): boolean {
    this.hurtT -= dt; if (me !== this.who) { this.who = me; this.hp = hp; } if (hp < this.hp - 0.005) this.hurtT = SENSE.hurtT; this.hp = hp;
    if ((this.t -= dt) > 0) return false; this.t = SENSE.every; let sum = 0; const f = this.f, R = SENSE.boss / mpp;
    const see = (x: number, y: number) => { const dx = x - me.x, dy = y - me.y; if (dx < R && dx > -R && dy < R && dy > -R) sum += threatOf(f, Math.hypot(dx, dy) * mpp); };
    if (me instanceof Enemy && !me.ally) { // you are the monster: soldiers and guns are what hurts
      f.r = 17; f.boss = f.mild = false; for (const u of g.units) if (u.alive) { f.heavy = !!u.data.vehicle; see(u.x, u.y); } f.heavy = false; f.r = 8; for (const t of g.towers) if (t.alive) see(t.x, t.y);
    } else for (const e of g.enemies) if (e.alive && e !== me && !e.data.mirror) { f.r = e.data.radius; f.boss = !!e.data.boss; f.heavy = !!(e.data.heavy || e.ov?.brute); f.mild = !e.hunt && e.data.family === 'bloon'; see(e.x, e.y); }
    this.now = dangerFrom(sum, hp, this.hurtT > 0); return true;
  }
}
