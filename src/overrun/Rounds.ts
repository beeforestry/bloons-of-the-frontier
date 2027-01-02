import { isLevi } from '../game/leviathan';
import { isBalloon } from './balloons';
import { RACK_PIERCE } from '../game/Game';
import type { Overrun } from './Overrun';
import type { Unit } from '../entities/Unit';
import type { Enemy } from '../entities/Enemy';
import type { UnitTier, Vec } from '../core/types';
import { dist } from '../core/math';
import { standH } from '../data/terrain';
import { RIFT } from '../game/rift';
import { ovUnit } from './data';

export const guns = {
  marine: { name: 'M4', color: '#68ffbe', damage: 21, rate: 8, range: 260 },
  spartan: { name: 'Heavy DMR', color: '#ffc257', damage: 80, rate: 2.4, range: 430 },
  sniper_monkey: { name: 'Marksman', color: '#65ddff', damage: 240, rate: 0.8, range: 820 },
};
export type Gun = keyof typeof guns;
export type Rack = Vec & { gun: Gun };
export type Arrival = Vec & { kind: 'breach' | 'carrier'; angle: number; elapsed: number; unloadAt: number; endAt: number; size: number; landingSites?: Vec[]; aborted?: boolean };
export const SIGNAL = { radiusM: 4.5, supplySeconds: 4, rescueSeconds: 12, pickupSeconds: 4, supplyPoints: 100 } as const;
export type SignalPost = Vec & { kind: 'supply' | 'rescue'; seconds: number; required: number; inRange: boolean };
type Reinforcement = { point: Vec; id: string; role?: 'warden' | 'lancer' };
const waves = [
  ['scavenger','scavenger','hunter','scavenger','hunter'],
  ['hunter','scavenger','worm_swarm','red','red','blue','scavenger','scavenger','charger','hunter'],
  ['charger','hunter','hunter','gargoyle','gargoyle','scavenger','ironback','green','blue','blue','hunter','charger','scavenger','hunter','changa'],
  ['ironback','hunter','worm_swarm','gargoyle','gargoyle','gargoyle','scavenger','hunter','pink','yellow','green','charger','mender','hunter','armadillo','changa','worm_swarm','scavenger','hunter','charger'],
  ['charger','hunter','worm_swarm','gargoyle','gargoyle','apiarist','bramble','gargoyle','hunter','scavenger','charger','hunter','lead','ceramic','mender','ironback','armadillo','changa','worm_swarm','charger','changa','armadillo','hunter','scavenger','bile_titan'],
];

export class Rounds {
  weapon: Gun = 'marine';
  racks: Rack[] = [];
  round = 0;
  exploring = true;
  wait = 4;
  elapsed = 0;
  signal: SignalPost | null = null;
  supplied = false;
  pickup: number | null = null;
  begin() {
    if (!this.ov.g.paused && this.ov.phase === 'live') this.exploring = false;
  }
  private queue: string[] = [];
  private delay = 0;
  arrival: Arrival | null = null;
  private manifest: Reinforcement[] = [];
  /** t246: the carrier of this arrival: it can be shot down */ ship: Enemy | null = null;
  private group = 0;
  private tracking = new WeakMap<Enemy, { at: Vec; time: number }>();
  constructor(readonly ov: Overrun) {}
  /** t258: whoever has to be beaten: not the Leviathan of the last round, that one is there to run from. */
  private get hive() { let n = 0; for (const e of this.ov.mobs) if (!isLevi(e) && !e.data.mirror) n++; return n; }
  get remaining() { return this.queue.length + this.manifest.length + this.hive; }
  get status() {
    if (this.pickup !== null) return 'Rescue inbound';
    if (this.signal?.kind === 'rescue') return 'Extraction · ' + Math.floor(100 * this.signal.seconds / this.signal.required) + '%';
    if (this.exploring) return 'Explore';
    if (this.arrival && this.manifest.length) {
      return 'R' + this.round + '/5 · ' + (this.arrival.kind === 'carrier' ? 'Carrier inbound' : 'Hive breach');
    }
    return this.wait > 0 ? 'R' + (this.round + 1) + '/5 · ' + Math.ceil(this.wait) + 's'
      : 'R' + this.round + '/5 · ' + this.remaining + ' left';
  }
  // Check the entire approach on the same grid that handles first-person movement.
  clearRoute(a: Vec, b: Vec) { return this.ov.clearWalk(a, b); }
  private spot(u: Unit, angle: number, metres: number) {
    for (const scale of [1, .72, .48, .3]) for (let i = 0; i < 32; i++) {
      const a = angle + i * 2.4, r = this.ov.px(metres * scale);
      const p = { x: u.x + r*Math.cos(a), y: u.y + r*Math.sin(a) };
      if (this.racks.every(b => dist(b,p) > this.ov.px(3)) && this.clearRoute(u,p)) return p;
    }
  }
  start(u: Unit) {
    const map = this.ov.g.map, a = Math.atan2(map.height/2-u.y, map.width/2-u.x);
    const add = (gun: Gun, angle: number, d: number) => {
      const p = this.spot(u,angle,d);
      if (p) this.racks.push({ ...p, gun });
    };
    add('sniper_monkey',a,8);
    add('spartan',a+1.6,17);
    add('marine',a-2,25);
  }
  private deploySignal(u: Unit, kind: SignalPost['kind']) {
    const angle = Math.atan2(this.ov.g.map.height / 2 - u.y, this.ov.g.map.width / 2 - u.x);
    // Use the same walkable approach as the racks. An isolated player can always call for rescue.
    const at = this.spot(u, angle, kind === 'rescue' ? 23 : 15) ?? u;
    this.signal = { x: at.x, y: at.y, kind, seconds: 0, required: kind === 'rescue' ? SIGNAL.rescueSeconds : SIGNAL.supplySeconds, inRange: false };
    this.ov.onFeed(kind === 'rescue' ? 'Rescue frequency open. Reach the blue beacon.' : 'Field relay online until the end of round 3. Link up for supplies.');
    this.ov.g.sfx('radioCall', at.x, at.y);
  }
  private linkSignal(u: Unit, dt: number) {
    const post = this.signal;
    if (!post) return;
    post.inRange = dist(u, post) <= this.ov.px(SIGNAL.radiusM) && this.clearRoute(u, post);
    if (!post.inRange) return;
    if (post.seconds === 0 && post.kind === 'rescue') {
      this.queue.push('hunter', 'scavenger', 'scavenger');
      this.delay = 0;
    }
    const previousSeconds = post.seconds;
    post.seconds = Math.min(post.required, post.seconds + dt);
    if (post.seconds < post.required && Math.floor(post.seconds / 3) > Math.floor(previousSeconds / 3)) {
      this.ov.g.sfx('radioPulse', post.x, post.y);
    }
    if (post.seconds < post.required) return;
    if (post.kind === 'rescue') {
      this.pickup = 0;
      this.ov.onFeed('Signal locked. Rescue flight on final approach.');
      this.ov.g.sfx('radioLock', post.x, post.y);
      return;
    }
    this.ov.earn(SIGNAL.supplyPoints);
    u.health.heal(u.health.max);
    this.supplied = true;
    this.signal = null;
    this.ov.onFeed('Supplies received · health restored · +' + SIGNAL.supplyPoints + ' points');
    this.ov.g.sfx('upgrade', post.x, post.y);
  }
  active(u: Unit) { return this.ov.me?.unit === u && !u.data.vehicle && u.alive && !ovUnit(u.data.id).own; } // t214: a knight keeps his sword, t257: a ranger the bow, and so on
  near(u: Unit) {
    const map = this.ov.g.map;
    return this.active(u) && this.racks.find(b => dist(b,u) <= this.ov.px(2.5) &&
      Math.abs(standH(map,b.x,b.y) - standH(map,u.x,u.y)) < 1.8 && this.clearRoute(u,b)) || undefined;
  }
  swap(u: Unit) {
    const b = this.near(u);
    if (!b || this.ov.g.paused || this.ov.phase !== 'live' || !u.manual) return;
    [this.weapon,b.gun] = [b.gun,this.weapon];
    u.cooldown = Math.max(u.cooldown,.32);
  }
  tier(t: UnitTier): UnitTier {
    const w = guns[this.weapon];
    return { ...t, stats: { ...t.stats, attackRate: w.rate, damage: w.damage, range: w.range },
      weapon: { name: w.name, type: 'ballistic', hitscan: true, hitsAir: true, antiAir: true, armorPiercing: this.weapon !== 'marine', pierce: RACK_PIERCE[this.weapon] } };
  }
  private get most() { return 6 + 2 * this.round; }
  private planArrival(u: Unit) {
    const desired = Math.min(this.round < 3 ? 2 : 3, this.queue.length, this.most - this.hive);
    const angle = Math.random() * Math.PI * 2;
    const center = this.spot(u, angle, 33) ?? this.spot(u, angle, 23);
    if (!center || dist(center, u) < this.ov.px(7)) return false;
    const carrier = this.round >= 2 && (this.group + this.round) % 2 === 0
      && this.queue[0] !== 'bile_titan';
    const points = [center];
    const spacing = this.ov.px(2.1);
    for (let i = 0; i < 12 && points.length < desired; i++) {
      const a = angle + i * Math.PI / 6;
      const p = { x: center.x + Math.cos(a) * spacing, y: center.y + Math.sin(a) * spacing };
      if (points.every(q => dist(p, q) >= spacing * .8) && this.clearRoute(center, p)) points.push(p);
    }
    this.group++;
    this.manifest = points.map((point, i) => {
      const id = this.queue.shift()!;
      const role = carrier && id !== 'bile_titan' && id !== 'mender' && id !== 'armadillo' && id !== 'chupacabra' && id !== 'changa' && !isBalloon(id) ? (i === 0 ? 'warden' : 'lancer') : undefined;
      return { point, id, role };
    });
    this.arrival = {
      ...center, angle: Math.atan2(center.y - u.y, center.x - u.x),
      kind: carrier ? 'carrier' : 'breach', elapsed: 0,
      unloadAt: carrier ? 3.5 : 2.1, endAt: carrier ? 6.4 : 3.1, size: points.length, landingSites: carrier ? points : undefined,
    };
    if (carrier) this.ship = this.ov.g.rifts.launch(center, RIFT.missionHp, { ang: this.arrival.angle, drop: this.arrival.unloadAt, end: this.arrival.endAt, aboard: points.length, sites: points, own: true });
    this.ov.onFeed(carrier ? 'Carrier detected · shoot it down before it unloads' : 'Hive breach · watch the ground signal');
    this.ov.g.sfx('ability', center.x, center.y);
    return true;
  }

  step(dt: number, spawn: (id: string, p: Vec, mul: number) => Enemy) {
    const u = this.ov.me?.unit;
    if (!u?.alive || this.exploring || dt <= 0) return;
    this.elapsed += dt;
    if (this.pickup !== null) {
      this.pickup = Math.min(SIGNAL.pickupSeconds, this.pickup + dt);
      return this.pickup >= SIGNAL.pickupSeconds;
    }
    this.linkSignal(u, dt);
    if (this.pickup !== null) return;
    if (this.wait > 0) {
      this.wait = Math.max(0, this.wait - dt);
      if (this.wait) return;
      const w = waves[this.round++], more = w.filter((id) => id !== 'bile_titan'); // t231: more bugs each round, as healthy as the first ones
      this.queue = [...more.slice(0, 3 * (this.round - 1)), ...w];
      { // GMMG-48: more bugs by day, fewer at night; the Bile Titan comes more often toward night
        const m = this.ov.g.dayMix, titans = this.queue.filter((id) => id === 'bile_titan').length, rest = this.queue.filter((id) => id !== 'bile_titan');
        const want = Math.max(1, Math.round(rest.length * m.mob)), out: string[] = [];
        for (let i = 0; i < want; i++) out.push(rest[Math.floor((i * rest.length) / want) % rest.length]);
        const bt = titans ? Math.max(m.boss >= 1.5 ? 2 : 0, Math.round(titans * m.boss)) : m.boss > 1.5 && this.round >= 3 ? 1 : 0;
        for (let i = 0; i < bt; i++) out.push('bile_titan');
        if (this.ov.g.chupas.night && this.round >= 3) for (let i = 0; i < (this.round >= 5 ? 2 : 1); i++) out.splice(Math.floor(out.length * (0.35 + 0.35 * i)), 0, 'chupacabra'); // t289: by night
        this.queue = out;
      }
      this.group = 0;
      this.delay = 0;
      if (this.round === waves.length) { const e = this.ov.spawnLeviathan(.3); if (e) { e.ov.abil2Cd = 1e6; this.ov.onFeed('The Leviathan cannot be stopped in time · stay off the red marks and reach the rescue'); } } // t258
    }
    if (this.arrival) {
      this.arrival.elapsed += dt;
      if (this.ship && !this.ship.alive && this.arrival.kind === 'carrier') { // t246: down in flames, and whoever was still aboard with it
        if (this.manifest.length) this.ov.onFeed('Carrier down · nobody aboard made it out');
        this.ship = null; this.manifest = []; this.arrival.aborted = true; this.arrival.endAt = Math.min(this.arrival.endAt, this.arrival.elapsed + 1.4); this.arrival.unloadAt = Math.min(this.arrival.unloadAt, this.arrival.elapsed);
      }
      if (this.manifest.length && this.arrival.elapsed >= this.arrival.unloadAt) {
        const blocked = this.manifest.some(({ point }) => !this.ov.g.walkable(point.x, point.y)
          || dist(u, point) < this.ov.px(2.5));
        if (blocked) {
          this.arrival.aborted = true;
          this.queue.unshift(...this.manifest.map(({ id }) => id));
        } else {
          for (const { id, point, role } of this.manifest) {
            const enemy = spawn(id, point, 1); enemy.ov.biteK = 1 + .1 * (this.round - 1);
            if (role) {
              enemy.ov.reinforcement = role;
              enemy.ov.biteCd = 1 + (enemy.uid % 4) * .22;
            }
          }
          this.ov.g.sfx('ability', this.arrival.x, this.arrival.y);
        }
        this.manifest = []; if (this.ship) { const f = this.ov.g.rifts.of(this.ship); if (f) f.aboard = 0; }
      }
      if (this.arrival.elapsed >= this.arrival.endAt) {
        this.ov.g.rifts.dismiss(this.ship); this.ship = null;
        this.arrival = null;
        this.delay = 1.3;
      }
    } else if (this.queue.length && this.hive < this.most && (this.delay -= dt) <= 0) {
      if (!this.planArrival(u)) {
        // A player on an isolated ledge still gets a wave at a valid ground entrance.
        const point = this.ov.spawnPoint(), g = this.ov.g;
        if (g.walkable(point.x, point.y) && g.grid.isLandAt(point.x, point.y) && dist(point, u) > this.ov.px(7)) {
          const id = this.queue.shift()!;
          this.manifest = [{ id, point }];
          this.arrival = { ...point, kind: 'breach', angle: 0, elapsed: 0, unloadAt: 2.1, endAt: 3.1, size: 1 };
          this.ov.onFeed('Hive breach · outer approach');
        }
        this.delay = 1.2;
      }
    }
    for (const e of this.ov.mobs) {
      if (isLevi(e) || e.data.mirror) continue;
      const tracked = this.tracking.get(e);
      // Ranged units are allowed to hold their position while they have a clear shot.
      const holding = e.ov.reinforcement === 'warden' && dist(e, u) < this.ov.px(22) && this.clearFire(e, u);
      if (!tracked || holding || dist(tracked.at, e) > this.ov.px(2) || dist(e, u) < this.ov.px(5)) {
        this.tracking.set(e, { at: { x: e.x, y: e.y }, time: 0 });
      } else if ((tracked.time += dt) > 18 && !this.arrival) {
        const exit = this.spot(u, Math.random() * Math.PI * 2, 28);
        if (exit && dist(exit, u) > this.ov.px(9) && !this.clearFire(exit, u)) {
          Object.assign(e, exit);
          this.tracking.delete(e);
        } else if (tracked.time > 32) {
          // A disconnected nav island must never permanently block a round. Requeue its count.
          this.ov.recycleMob(e);
          this.queue.unshift(e.data.id);
          this.tracking.delete(e);
        }
      }
    }
    if (this.queue.length || this.arrival || this.hive || this.signal?.kind === 'rescue') return;
    if (this.round === waves.length) {
      this.deploySignal(u, 'rescue');
      return;
    }
    this.wait = 14;
    if (this.round === 2) this.deploySignal(u, 'supply');
    else {
      if (this.round === 3) this.signal = null;
      this.ov.onFeed('Sector clear · regroup and swap weapons');
    }
  }

  clearFire(a: Vec, b: Vec) {
    const g = this.ov.g, steps = Math.max(1, Math.ceil(dist(a, b) / this.ov.px(.75)));
    const from = standH(g.map, a.x, a.y) + 1.05;
    const to = standH(g.map, b.x, b.y) + 1.2;
    for (let i = 1; i < steps; i++) {
      const t = i / steps, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
      if (standH(g.map, x, y) > from + (to - from) * t - .12 || !g.walkable(x, y)) return false;
    }
    return true;
  }
}
