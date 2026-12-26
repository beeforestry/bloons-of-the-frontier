// t210: what a turned player's (or AI squadmate's) monster can do besides biting: the giants' stomping steps, the blimp's flight and
// ramming, the Beekeeper's smoke and bees, and the bosses' two abilities each. Distances in metres; the host decides every hit.
import type { Game } from '../game/Game';
import type { Enemy } from '../entities/Enemy';
import { Unit } from '../entities/Unit';
import type { Tower } from '../entities/Tower';
import type { Overrun } from './Overrun';
import { dist } from '../core/math';
import { MELEE, type HurtBy } from '../systems/Melee';
import { standH } from '../data/terrain';
import { blockDepth } from '../data/osmBlocks';
import { BOSS_ABIL, FLY, LOB, SMOKE, STOMP, ovMonster } from './data';

export type LobKind = 'bomb' | 'rock' | 'bee' | 'shell';
/** Something thrown or dropped by a monster: map px across, metres up. */
export interface Lob { id: number; k: LobKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; tgt?: Unit | Tower | null; /** t212: who called the shell in; t214: whose shield threw it back */ pid?: number; back?: boolean }
type Flyer = Enemy['ov'];

export class Powers {
  lobs: Lob[] = []; private nextId = 1; private landed = new Set<number>();
  private drops: { e: Enemy; n: number; t: number }[] = []; private rams = new WeakMap<object, number>(); private top = NaN;
  /** test hooks */
  stats = { stomps: 0, stompHits: 0, rams: 0, booms: 0, stings: 0 };
  constructor(private ov: Overrun) {}
  private get g(): Game { return this.ov.g; }
  private px(m: number) { return this.ov.px(m); }
  /** Hurt every survivor and tower that `inside` says yes to (b = its body radius, px). Returns how many. */
  strike(dmg: number, inside: (o: Unit | Tower, b: number) => boolean, by?: HurtBy): number {
    const g = this.g; let n = 0; if (!this.ov.host) return 0;
    for (const u of [...g.units]) if (u.alive && u.dropT <= 0 && inside(u, this.px(this.ov.unitBody(u)))) { this.hurt(u, dmg, by); n++; }
    for (const t of [...g.towers]) if (t.alive && !t.disabled && inside(t, g.towerRadius(t.data.id))) { t.takeDamage(g, dmg); n++; }
    return n;
  }
  private hurt(o: Unit | Tower, dmg: number, by?: HurtBy) { if (!this.ov.host) return; if (!(o instanceof Unit)) { o.takeDamage(this.g, dmg); return; } if (o.takeDamage(this.g, dmg, by) > 0) { const p = this.ov.player(o.squad.owner); if (p) { p.hurtT = 0; this.ov.medals.hurt(p); } } }

  /** Shake the view of whoever is near (x, y): full strength up close, nothing from `far` metres. */
  private quake(x: number, y: number, k: number, far = 24) { const u = this.ov.me?.unit?.alive ? this.ov.me.unit : this.ov.me?.enemy, d = u ? Math.hypot(u.x - x, u.y - y) * this.ov.S : far; if (d < far) this.g.shake(k * (1 - d / far)); }
  /** Height difference (m) between something and a spot on the ground. */
  private step1(o: { x: number; y: number }, x: number, y: number) { return Math.abs(standH(this.g.map, o.x, o.y) - standH(this.g.map, x, y)); }

  // ------------------------------------------------------------------ abilities
  /** Ability `n` (1 or 2) of monster `e`, once its cooldown allowed it. The host decides what it does; on the others' screens (told by the
   *  host, Sync 'pow') it is only seen and heard. */
  use(e: Enemy, n: 1 | 2) {
    const g = this.g, host = this.ov.host, A = BOSS_ABIL, ca = Math.cos(e.ang), sa = Math.sin(e.ang), px = (m: number) => this.px(m), at = (m: number) => ({ x: e.x + ca * px(m), y: e.y + sa * px(m) });
    switch (e.data.id + n) {
      case 'brood1': this.hatch(e, 'scavenger', 3, 0.8); break;
      case 'apiarist1': { const c = at(SMOKE.aheadM); g.smokeCloud(c.x, c.y, px(SMOKE.r), SMOKE.dur, SMOKE.last, SMOKE.slow); g.fx({ kind: 'dust', x: c.x, y: c.y, r: px(SMOKE.r * 0.6), color: '#e9c98a', dur: 0.8 }); break; }
      case 'apiarist2':
        if (host) for (let i = 0; i < LOB.bee.n; i++) { const a = e.ang + (i - (LOB.bee.n - 1) / 2) * 0.28; this.lobs.push({ id: this.nextId++, k: 'bee', x: e.x, y: e.y, z: standH(g.map, e.x, e.y) + 1.7, vx: Math.cos(a) * px(5), vy: Math.sin(a) * px(5), vz: 1.2, t: LOB.bee.life, tgt: null }); }
        break;
      case 'bile_titan1': {
        const c = at(A.acidAheadM), r = px(A.acidM); this.strike(A.acidDmg, (o, b) => Math.hypot(o.x - c.x, o.y - c.y) < r + b, { x: e.x, y: e.y, k: 'blast', e });
        g.fx({ kind: 'ring', x: c.x, y: c.y, r, color: '#b6ff4a', dur: 0.6 }); g.fx({ kind: 'dust', x: c.x, y: c.y, r, color: '#8fe03a', dur: 0.8 }); break;
      }
      case 'bile_titan2': this.hatch(e, 'scavenger', 4, 2.6); break;
      case 'boss_scarab1': {
        const w = px(A.laserWideM); let L = px(A.laserM);
        for (let d = px(2); d < L; d += px(1)) if (!this.ov.canSee(e, { x: e.x + ca * d, y: e.y + sa * d }, 2.2, 1)) { L = d; break; } // a wall stops it
        for (const u of g.units) { // t214: a raised shield in the beam sends it back into the walker
          const dx = u.x - e.x, dy = u.y - e.y, along = dx * ca + dy * sa; if (!host || !u.alive || along <= 0 || along > L || Math.abs(dy * ca - dx * sa) > w + px(0.5) || !g.melee.deflect(u, e.x, e.y, A.laserDmg)) continue;
          L = along - px(0.6); e.takeDamage(g, MELEE.back, 'energy', { x: u.x, y: u.y }, { src: u, ap: true }); g.fx({ kind: 'beam', x: u.x, y: u.y - 14, x2: e.x, y2: e.y - 18, color: '#9fd8ff', width: 5, dur: 0.35 }); break;
        }
        this.strike(A.laserDmg, (o, b) => { const dx = o.x - e.x, dy = o.y - e.y, along = dx * ca + dy * sa; return along > 0 && along < L + b && Math.abs(dy * ca - dx * sa) < w + b; });
        g.fx({ kind: 'beam', x: e.x, y: e.y - 14, x2: e.x + ca * L, y2: e.y + sa * L, color: '#ff5a3a', width: 6, dur: 0.35 }); break;
      }
      case 'boss_scarab2': this.hatch(e, 'hunter', 2, 3); break;
      case 'boss_dreadnought1': {
        const r = px(A.smashM); this.strike(A.smashDmg, (o, b) => dist(o, e) < r + b && this.step1(o, e.x, e.y) < 4, { x: e.x, y: e.y, k: 'blast', e });
        g.fx({ kind: 'boom', x: e.x, y: e.y, r, dur: 0.5 }); g.shock(e.x, e.y, r * 1.2, 0.4); this.quake(e.x, e.y, 9, 40); break;
      }
      case 'boss_dreadnought2': if (host) { const v = this.throwV(e); this.lobs.push({ id: this.nextId++, k: 'rock', ...at(1.5), z: standH(g.map, e.x, e.y) + 4.2, vx: ca * px(v), vy: sa * px(v), vz: LOB.rock.up, t: 6 }); } break;
      case 'boss_weaver1': if (host) { let a = e.ang; if (!e.manual) { const o = this.ov.nearest(e); if (o) a = Math.atan2(o.y - e.y, o.x - e.x) + (Math.random() - 0.5) * 0.05; } g.webs.cast(e, a); } break; // t217
      case 'boss_weaver2': g.fx({ kind: 'dust', x: e.x, y: e.y, r: px(1.6), color: '#8d8a94', dur: 0.4 }); break; // the dash itself is in Overrun.monsterAbility
      case 'boss_zeppelin1': if (host) this.drops.push({ e, n: FLY.carpet, t: 0 }); break;
      case 'boss_zeppelin2': this.hatch(e, 'scavenger', 4, 1.6); break;
      default: return false;
    }
    return true;
  }
  /** How hard to throw the boulder: at whoever is nearest in front of it, else a good way ahead. */
  private throwV(e: Enemy) {
    const g = this.g, R = LOB.rock, z0 = standH(g.map, e.x, e.y) + 4.2; let v: number = R.v, bd = Infinity;
    for (const o of [...g.units.filter((u) => u.alive && u.dropT <= 0), ...g.towers.filter((t) => t.alive && !t.disabled)]) {
      const da = Math.atan2(o.y - e.y, o.x - e.x) - e.ang, d = dist(o, e) * this.ov.S + (o instanceof Unit ? 0 : 6); if (Math.abs(Math.atan2(Math.sin(da), Math.cos(da))) > 0.35 || d >= bd || d > 34) continue;
      bd = d; const t = (R.up + Math.sqrt(Math.max(1, R.up * R.up + 2 * R.g * (z0 - standH(g.map, o.x, o.y))))) / R.g; v = Math.max(2, Math.min(24, (dist(o, e) * this.ov.S - 1.5) / t));
    }
    return v;
  }
  private hatch(e: Enemy, id: string, n: number, m: number) {
    if (this.ov.host) for (let i = 0; i < n && this.ov.mobs.size < 44; i++) { const a = (i / n) * 6.283 + 0.4; this.ov.spawnMob(id, this.ov.landNear({ x: e.x + Math.cos(a) * this.px(m), y: e.y + Math.sin(a) * this.px(m) }), 1); }
    this.g.fx({ kind: 'ring', x: e.x, y: e.y, r: this.px(m), color: '#e8c35a', dur: 0.4 });
  }
  /** The blimp's own weapon (click): one bomb straight down, carrying some of its speed. */
  bomb(e: Enemy, spread = 0) {
    const v = e.ov.vel ?? [0, 0, 0], s = () => this.px((Math.random() * 2 - 1) * spread);
    this.lobs.push({ id: this.nextId++, k: 'bomb', x: e.x, y: e.y, z: (e.ov.alt ?? standH(this.g.map, e.x, e.y) + 6) - 1.6, vx: this.px(v[0]) * 0.8 + s(), vy: this.px(v[1]) * 0.8 + s(), vz: Math.min(0, v[2]), t: 9 });
  }

  /** t236: a charmed monster throws bees, a boulder or bombs at the hive: they fly like ones a shield sent back. */
  send(k: 'bee' | 'rock' | 'bomb', e: Enemy, to: { x: number; y: number }, i: number) {
    const m = this.g.map, d = Math.max(1, dist(e, to)), a = Math.atan2(to.y - e.y, to.x - e.x), z = (e.ov.alt ?? standH(m, e.x, e.y) + (k === 'rock' ? 4.2 : 1.7)), base = { id: this.nextId++, k, back: true, pid: -1, tgt: null };
    if (k === 'bee') { const b = a + (i - (LOB.bee.n - 1) / 2) * 0.28; this.lobs.push({ ...base, x: e.x, y: e.y, z, vx: Math.cos(b) * this.px(5), vy: Math.sin(b) * this.px(5), vz: 1.2, t: LOB.bee.life }); return; }
    const spread = k === 'bomb' ? 4 : 0, tx = to.x + this.px((Math.random() * 2 - 1) * spread), ty = to.y + this.px((Math.random() * 2 - 1) * spread), t = Math.max(0.8, (d * this.ov.S) / 18) + i * 0.18, G = LOB[k].g;
    this.lobs.push({ ...base, x: e.x, y: e.y, z, vx: (tx - e.x) / t, vy: (ty - e.y) / t, vz: (standH(m, tx, ty) - z) / t + G * t / 2, t: 9 });
  }
  /** t212: a mortar shell of a survivor's barrage, falling from `z` (it hurts monsters, not people). */
  shell(x: number, y: number, z: number, pid: number) { this.lobs.push({ id: this.nextId++, k: 'shell', x, y, z, vx: 0, vy: 0, vz: -34, t: 9, pid }); }

  // ------------------------------------------------------------------ the giants' steps
  /** `m` metres walked: every stride puts a foot down, and whoever is under it gets hurt. */
  stomp(e: Enemy, m: number, run: boolean) {
    const st = STOMP[e.data.id]; if (!st || m <= 0) return;
    const ov = e.ov, g = this.g; ov.stride = (ov.stride ?? 0) + m; if (ov.stride < STOMP.strideM) return;
    ov.stride = 0; ov.foot = -(ov.foot ?? 1); this.stats.stomps++;
    const r = this.px(this.ov.bodyM(e) + STOMP.reachM), side = this.px(this.ov.bodyM(e) * 0.4) * ov.foot, x = e.x - Math.sin(e.ang) * side, y = e.y + Math.cos(e.ang) * side;
    g.fx({ kind: 'dust', x, y, r: r * (run ? 0.8 : 0.55), color: '#b59c7a', dur: 0.5 }); if (run) g.shock(x, y, r * 1.1, 0.3);
    const me = this.ov.me, mine = me?.enemy === e, near = mine ? 0 : me?.unit ? dist(me.unit, e) * this.ov.S : 99;
    if (near < 22) { g.shake((run ? 5 : 2.5) * (1 - near / 24)); g.fpAudio?.shot('step', (run ? 5 : 3) * (1 - near / 26)); }
    if (this.ov.host) this.stats.stompHits += this.strike(run ? st.run : st.walk, (o, b) => Math.hypot(o.x - x, o.y - y) < r + b && this.step1(o, x, y) < 2.5, { x: e.x, y: e.y, k: 'blast', e }); // not through the wall they stand on
  }

  // ------------------------------------------------------------------ the blimp
  /** Ground (or roof of a building) under a map point, metres. */
  private floor(x: number, y: number) { return standH(this.g.map, x, y) + (blockDepth(this.g.map, x, y) > 0.35 ? FLY.roofM : 0); }
  /** Highest it can float: a fair way over the highest point of the map. */
  private ceil() {
    if (Number.isNaN(this.top)) { const m = this.g.map; let h = -Infinity; for (let y = 0; y < m.height; y += 40) for (let x = 0; x < m.width; x += 40) h = Math.max(h, standH(m, x, y)); this.top = h + FLY.ceilM; }
    return this.top;
  }
  /** One step of flight. (wx, wy, wz) = where it wants to go (world axes, -1..1), `k` scales its speed. */
  fly(e: Enemy, dt: number, wx: number, wy: number, wz: number, run: boolean, k = 1) {
    const g = this.g, m = g.map, ov: Flyer = e.ov, c = ovMonster(e.data.id), max = (run ? c.run : c.mps) * (1 - e.slowAmt) * k;
    const L = Math.max(1, Math.hypot(wx, wy, wz)), v = (ov.vel ??= [0, 0, 0]), f = 1 - Math.exp(-dt * FLY.drag); ov.alt ??= this.floor(e.x, e.y) + 8;
    v[0] += ((wx / L) * max - v[0]) * f; v[1] += ((wy / L) * max - v[1]) * f; v[2] += ((wz / L) * max * 0.8 - v[2]) * f;
    let nx = e.x + this.px(v[0] * dt), ny = e.y + this.px(v[1] * dt), alt = ov.alt + v[2] * dt;
    if (nx < 12 || nx > m.width - 12) { nx = e.x; v[0] *= -0.3; } if (ny < 12 || ny > m.height - 12) { ny = e.y; v[1] *= -0.3; }
    const need = this.floor(nx, ny) + FLY.clearM;
    if (alt < need) {
      if (need - alt > 1.5) { nx = e.x; ny = e.y; v[0] *= 0.6; v[1] *= 0.6; } // a wall face: it can't go through, it rises over it
      alt = Math.max(this.floor(nx, ny) + Math.min(FLY.clearM, 1), Math.min(need, alt + FLY.riseM * dt)); if (v[2] < 0) v[2] = 0;
    }
    e.x = nx; e.y = ny; ov.alt = Math.min(alt, this.ceil()); if (ov.alt >= this.ceil() && v[2] > 0) v[2] = 0;
    e.progress = 0; this.ram(e, v); // a guest's own blimp bounces off on its screen too; only the host's copy hurts
  }
  /** Whoever its hull runs into gets hurt, the faster the harder; it bounces off. */
  private ram(e: Enemy, v: [number, number, number]) {
    const g = this.g, sp = Math.hypot(v[0], v[1], v[2]); if (sp < FLY.ramMin) return;
    const R = this.ov.bodyM(e), nx = e.x + Math.cos(e.ang) * this.px(R * 0.6), ny = e.y + Math.sin(e.ang) * this.px(R * 0.6), z = e.ov.alt!; let hit = 0;
    const touch = (o: Unit | Tower, body: number, h: number) => {
      const d = Math.min(Math.hypot(o.x - e.x, o.y - e.y), Math.hypot(o.x - nx, o.y - ny)) * this.ov.S, top = standH(g.map, o.x, o.y) + h;
      if (d > R * 0.8 + body || z - R * 0.75 > top || z + R < top - h) return;
      if (g.time - (this.rams.get(o) ?? -9) < FLY.ramEvery) return;
      this.rams.set(o, g.time); this.hurt(o, FLY.ramDmg + FLY.ramPerMps * sp, { x: e.x, y: e.y, k: 'blast', e }); hit++;
      g.fx({ kind: 'splat', x: o.x, y: o.y, r: 14, color: '#c0392b', dur: 0.3 });
      if (this.ov.host && o instanceof Unit && o.alive) for (let i = 0; i < 5; i++) { const x = o.x + this.px(v[0] / sp * 0.4), y = o.y + this.px(v[1] / sp * 0.4); if (!g.walkable(x, y, o.x, o.y) || (g.footRule && o.manual && g.footRule(o, o.x, o.y, x, y))) break; o.x = x; o.y = y; } // shoved along
    };
    for (const u of [...g.units]) if (u.alive && u.dropT <= 0) touch(u, this.ov.unitBody(u), u.data.vehicle ? 2.4 : 1.9);
    for (const t of [...g.towers]) if (t.alive && !t.disabled) touch(t, g.towerRadius(t.data.id) * this.ov.S, 3.4);
    if (!hit) return;
    this.stats.rams += hit; v[0] *= -0.35; v[1] *= -0.35; v[2] = Math.max(1.5, v[2] * -0.4);
    g.sfx('smash', e.x, e.y); this.quake(e.x, e.y, 7); g.shock(e.x, e.y, this.px(R * 1.3), 0.35);
  }
  /** An AI squadmate's blimp: cruises over the walls to the nearest survivor, dives to ram, climbs away and comes round again. */
  drive(e: Enemy, dt: number, k: number) {
    const g = this.g, ov = e.ov; let u: Unit | null = null, bd = Infinity;
    for (const q of g.units) if (q.alive && q.dropT <= 0) { const d = dist(q, e); if (d < bd) { bd = d; u = q; } }
    if (!u) { this.fly(e, dt, 0, 0, 0, false, k); return; }
    const d = bd * this.ov.S, want = Math.atan2(u.y - e.y, u.x - e.x), since = g.time - (this.rams.get(u) ?? -9), away = since < 2.6, alt = ov.alt ?? 0, uh = standH(g.map, u.x, u.y);
    let da = want - e.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); e.ang += Math.max(-1.6 * dt, Math.min(1.6 * dt, da));
    const goal = away || d > 16 ? Math.max(uh, this.floor(e.x, e.y)) + 9 : uh + 1.8, a = e.ang;
    this.fly(e, dt, Math.cos(a), Math.sin(a), Math.max(-1, Math.min(1, (goal - alt) / 3)), d > 22, k);
    e.pathLen = bd;
    if (d < 3.5 && ov.biteCd <= 0) { ov.biteCd = ovMonster(e.data.id).every; ov.bites++; this.bomb(e); }
  }

  // ------------------------------------------------------------------ per step
  step(dt: number) {
    const g = this.g, host = this.ov.host;
    for (const d of this.drops) if ((d.t -= dt) <= 0) { d.t = FLY.carpetGap; d.n--; if (d.e.alive && host) this.bomb(d.e, 5); }
    this.drops = this.drops.filter((d) => d.n > 0 && d.e.alive);
    for (const l of this.lobs) {
      l.t -= dt; if (host && !l.back && l.k !== 'shell') this.parry(l);
      if (l.k === 'bee') { this.bee(l, dt, host); continue; }
      const P = LOB[l.k as 'bomb' | 'rock' | 'shell']; l.vz -= P.g * dt; l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt;
      if (l.z > standH(g.map, l.x, l.y) + 0.25 && l.t > 0) continue;
      l.t = 0; this.land(l);
    }
    this.lobs = this.lobs.filter((l) => l.t > 0); if (this.lobs.length > 60) this.lobs.splice(0, this.lobs.length - 60);
  }
  /** A bomb or boulder comes down. */
  private land(l: Lob) {
    const g = this.g, P = LOB[l.k as 'bomb' | 'rock' | 'shell'], r = this.px(P.r); if (!this.ov.host) { if (this.landed.has(l.id)) return; this.landed.add(l.id); }
    if (l.k === 'shell') { this.ov.medals.land(l.x, l.y, l.pid ?? -1); g.fx({ kind: 'boom', x: l.x, y: l.y, r, dur: 0.6 }); g.shock(l.x, l.y, r * 1.4, 0.4); g.sfx('explosion', l.x, l.y); this.quake(l.x, l.y, 7, 34); return; }
    this.stats.booms++; if (l.back) this.pay(l.x, l.y, this.px(MELEE.backR), MELEE.back, l.pid!); else this.strike(P.dmg, (o, b) => Math.hypot(o.x - l.x, o.y - l.y) < r + b && this.step1(o, l.x, l.y) < 5, { x: l.x - l.vx * 0.3, y: l.y - l.vy * 0.3, k: 'blast' });
      g.fx({ kind: l.k === 'rock' ? 'dust' : 'boom', x: l.x, y: l.y, r, dur: 0.5, ...(l.k === 'rock' ? { color: '#a89478' } : {}) }); if (l.k === 'rock') g.shock(l.x, l.y, r * 1.2, 0.35);
      g.sfx(l.k === 'rock' ? 'smash' : 'explosion', l.x, l.y); this.quake(l.x, l.y, l.k === 'rock' ? 5 : 3, 18);
  }
  // ------------------------------------------------------------------ t214: thrown back
  /** A raised shield in the way of something thrown: off it flies, where its bearer looks. */
  private parry(l: Lob) {
    const g = this.g; for (const u of g.units) {
      if (!u.mel || !u.alive || (u.x - l.x) ** 2 + (u.y - l.y) ** 2 > this.px(l.k === 'bee' ? 1.4 : 2) ** 2) continue;
      const h = l.z - standH(g.map, u.x, u.y); if (h > 3.4 || h < -0.5) continue;
      const v = Math.hypot(l.vx, l.vy) || 1, from = l.k === 'bomb' ? { x: u.x + Math.cos(u.manual?.aim ?? 0) * 9, y: u.y + Math.sin(u.manual?.aim ?? 0) * 9 } : { x: u.x - (l.vx / v) * 20, y: u.y - (l.vy / v) * 20 };
      if (!g.melee.deflect(u, from.x, from.y, l.k === 'bee' ? LOB.bee.dmg : LOB[l.k as 'bomb' | 'rock'].dmg)) continue;
      const a = u.manual?.aim ?? 0, s = this.px(l.k === 'bee' ? 13 : 20); l.back = true; l.pid = u.squad.owner; l.tgt = null; l.t = l.k === 'bee' ? 4 : 6;
      l.x = u.x + Math.cos(a) * this.px(0.9); l.y = u.y + Math.sin(a) * this.px(0.9); l.z = Math.max(l.z, standH(g.map, u.x, u.y) + 1.3); l.vx = Math.cos(a) * s; l.vy = Math.sin(a) * s; l.vz = l.k === 'bee' ? 0.5 : 4; return;
    }
  }
  /** What a thrown-back shot does to the hive around (x, y): the bearer's kills, and they mend the shield. */
  private pay(x: number, y: number, r: number, dmg: number, pid: number) {
    const g = this.g, u = this.ov.player(pid)?.unit; let n = 0;
    for (const e of [...g.enemies]) if (e.alive && !e.ally && Math.hypot(e.x - x, e.y - y) < r + this.px(this.ov.bodyM(e))) { e.takeDamage(g, dmg, 'explosive', { x, y }, { src: u ?? null, ap: true, antiAir: true, shieldBreak: 4 }); n++; if (!e.alive && u) g.melee.reward(u, e); }
    return n;
  }
  /** A bee homes in on the nearest survivor (or tower) in sight, stings once and is spent. */
  private bee(l: Lob, dt: number, host: boolean) {
    const g = this.g, B = LOB.bee;
    if (host && l.back) { // sent back: it goes for the hive now
      let o: Enemy | null = null, bd = this.px(B.seek); for (const e of g.enemies) if (e.alive && !e.ally) { const d = dist(e, l); if (d < bd) { bd = d; o = e; } }
      if (o) { const a = Math.atan2(o.y - l.y, o.x - l.x), k = 1 - Math.exp(-dt * 6); l.vx += (Math.cos(a) * this.px(B.v) - l.vx) * k; l.vy += (Math.sin(a) * this.px(B.v) - l.vy) * k; if (bd < this.px(this.ov.bodyM(o) + 0.6)) { l.t = 0; this.pay(l.x, l.y, this.px(0.7), 120, l.pid!); return; } }
    } else if (host) {
      if (!l.tgt?.alive) {
        l.tgt = null; let bd = this.px(B.seek);
        for (const u of g.units) if (u.alive && u.dropT <= 0) { const d = dist(u, l); if (d < bd) { bd = d; l.tgt = u; } }
        if (!l.tgt) for (const t of g.towers) if (t.alive && !t.disabled) { const d = dist(t, l); if (d < bd * 0.6) { bd = d; l.tgt = t; } }
      }
      const o = l.tgt;
      if (o) {
        const dx = (o.x - l.x) * this.ov.S, dy = (o.y - l.y) * this.ov.S, dz = standH(g.map, o.x, o.y) + 1.3 - l.z, d = Math.hypot(dx, dy, dz) || 1, k = 1 - Math.exp(-dt * 5);
        l.vx += (this.px(dx / d * B.v) - l.vx) * k; l.vy += (this.px(dy / d * B.v) - l.vy) * k; l.vz += (dz / d * B.v - l.vz) * k;
        if (d < 0.9) { l.t = 0; this.stats.stings++; this.hurt(o, B.dmg, { x: l.x - l.vx * 0.2, y: l.y - l.vy * 0.2, k: 'shot' }); g.fx({ kind: 'splat', x: o.x, y: o.y, r: 5, color: '#ffd84a', dur: 0.2 }); return; }
      }
    }
    l.x += l.vx * dt; l.y += l.vy * dt; l.z = Math.max(standH(g.map, l.x, l.y) + 0.6, l.z + l.vz * dt); // over the walls, never through the ground
  }
  // ------------------------------------------------------------------ network
  snap(): (string | number)[][] { const r = (v: number) => Math.round(v * 10) / 10; return this.lobs.map((l) => [l.id, l.k, r(l.x), r(l.y), r(l.z), r(l.vx), r(l.vy), r(l.vz)]); }
  load(s: (string | number)[][]) {
    const now = new Set(s.map((r) => +r[0])); for (const l of this.lobs) if (l.k !== 'bee' && !now.has(l.id)) this.land(l); // came down between two snapshots
    this.lobs = s.filter((r) => !this.landed.has(+r[0])).map(([id, k, x, y, z, vx, vy, vz]) => ({ id: +id, k: k as LobKind, x: +x, y: +y, z: +z, vx: +vx, vy: +vy, vz: +vz, t: 9 }));
    if (!s.length) this.landed.clear();
  }
}
