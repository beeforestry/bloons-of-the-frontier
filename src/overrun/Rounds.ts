import type { Overrun } from './Overrun';
import type { Unit } from '../entities/Unit';
import type { Enemy } from '../entities/Enemy';
import type { UnitTier, Vec } from '../core/types';
import { dist } from '../core/math';
import { standH } from '../data/terrain';

export const guns = {
  marine: { name: 'M4', color: '#68ffbe', damage: 21, rate: 8, range: 260 },
  spartan: { name: 'Heavy DMR', color: '#ffc257', damage: 80, rate: 2.4, range: 430 },
  sniper_monkey: { name: 'Marksman', color: '#65ddff', damage: 240, rate: 0.8, range: 820 },
};
export type Gun = keyof typeof guns;
export type Rack = Vec & { gun: Gun };
const waves = [
  ['scavenger','scavenger','hunter','scavenger','hunter'],
  ['hunter','scavenger','hunter','scavenger','scavenger','charger','hunter'],
  ['charger','hunter','hunter','scavenger','ironback','hunter','charger','scavenger','hunter'],
  ['ironback','hunter','charger','scavenger','hunter','charger','hunter','ironback','scavenger','hunter','charger'],
  ['charger','hunter','ironback','hunter','scavenger','charger','hunter','ironback','hunter','charger','hunter','scavenger','bile_titan'],
];

export class Rounds {
  weapon: Gun = 'marine';
  racks: Rack[] = [];
  round = 0;
  exploring = true;
  wait = 4;
  begin() {
    if (!this.ov.g.paused && this.ov.phase === 'live') this.exploring = false;
  }
  private queue: string[] = [];
  private delay = 0;
  private tracking = new WeakMap<Enemy, { at: Vec; time: number }>();
  constructor(readonly ov: Overrun) {}
  get status() {
    if (this.exploring) return 'Explore';
    return this.wait > 0 ? 'R' + (this.round + 1) + '/5 · ' + Math.ceil(this.wait) + 's'
      : 'R' + this.round + '/5 · ' + (this.queue.length + this.ov.mobs.size) + ' left';
  }
  // Check the entire approach on the same grid that handles first-person movement.
  private clear(a: Vec, b: Vec) {
    const n = Math.ceil(dist(a,b) / this.ov.px(0.45)), g = this.ov.g;
    let x = a.x, y = a.y;
    for (let i = 1; i <= n; i++) {
      const nx = a.x + (b.x-a.x)*i/n, ny = a.y + (b.y-a.y)*i/n;
      if (Math.abs(standH(g.map,nx,ny) - standH(g.map,x,y)) > .95 || !g.walkable(nx,ny,x,y) || !g.grid.isLandAt(nx,ny)) return false;
      x = nx; y = ny;
    }
    return true;
  }
  private spot(u: Unit, angle: number, metres: number) {
    for (const scale of [1, .72, .48, .3]) for (let i = 0; i < 32; i++) {
      const a = angle + i * 2.4, r = this.ov.px(metres * scale);
      const p = { x: u.x + r*Math.cos(a), y: u.y + r*Math.sin(a) };
      if (this.racks.every(b => dist(b,p) > this.ov.px(3)) && this.clear(u,p)) return p;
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
  active(u: Unit) { return this.ov.me?.unit === u && !u.data.vehicle && u.alive; }
  near(u: Unit) {
    const map = this.ov.g.map;
    return this.active(u) && this.racks.find(b => dist(b,u) <= this.ov.px(2.5) &&
      Math.abs(standH(map,b.x,b.y) - standH(map,u.x,u.y)) < 1.8 && this.clear(u,b)) || undefined;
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
      weapon: { name: w.name, type: 'ballistic', hitscan: true, hitsAir: true, antiAir: true, armorPiercing: this.weapon !== 'marine' } };
  }
  step(dt: number, spawn: (id: string, p: Vec, mul: number) => void) {
    const u = this.ov.me?.unit;
    if (!u?.alive || this.exploring) return;
    if (this.wait > 0) {
      this.wait = Math.max(0,this.wait-dt);
      if (this.wait) return;
      this.queue = [...waves[this.round++]];
      this.delay = 0;
    }
    const point = () => this.spot(u, Math.random()*Math.PI*2, 25+Math.random()*12) ?? this.ov.spawnPoint();
    if (this.queue.length && (this.delay -= dt) <= 0 && this.ov.mobs.size < 8) {
      spawn(this.queue.shift()!,point(),1 + .1*(this.round-1));
      this.delay = 2.2 - this.round*.24;
    }
    for (const e of this.ov.mobs) {
      const s = this.tracking.get(e);
      if (!s || dist(s.at,e) > this.ov.px(2) || dist(e,u) < this.ov.px(5)) {
        this.tracking.set(e,{at:{x:e.x,y:e.y},time:0});
      } else if ((s.time += dt) > 12) {
        Object.assign(e,point());
        this.tracking.delete(e);
      }
    }
    if (this.queue.length || this.ov.mobs.size) return;
    if (this.round === waves.length) return true;
    this.wait = 14;
    this.ov.onFeed('Sector clear · regroup and swap weapons');
  }
}
