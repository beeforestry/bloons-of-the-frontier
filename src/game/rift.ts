// t246: the Rift Carrier. A black dropship flies in from outside, hovers over its landing ring, opens its bay and lets Rift Lancers down
// ahead of the hive. Until the doors open they are all still aboard: shoot it down first and they die with it. Shoot it down later and the
// wreck falls on whatever stands below. In every mode: lanes (also Versus), survival, Hive Rounds and Last Signal.
// The ship is an ordinary enemy (aircraft), so every weapon that reaches the sky already works on it; where it is follows from its clock
// alone, so guests fly it by themselves between snapshots (Sync RF). The host decides who lands and what the wreck hits.
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import type { DeathEvent } from '../systems/Deaths';
import type { Vec } from '../core/types';
import { standH } from '../data/terrain';
import { dist } from '../core/math';
import { PathSystem } from '../systems/PathSystem';
import { suffix } from '../systems/Shortcuts';

export const RIFT = {
  ship: 'rift_carrier', troop: 'rift_lancer',
  /** seconds: in place, doors open (they jump), turning away, gone */
  inS: 2.3, dropS: 5.2, awayS: 0.6, goneS: 3,
  /** metres: hover height, how much higher and how far off it comes from */ hoverM: 8, skyM: 28, farM: 78,
  /** the wreck: seconds it falls from hover height (longer from higher up), how long it smoulders */ fallS: 1.05, wreckS: 5,
  /** on the lanes: lancers aboard, blast radius (px) and damage (x the wave's health). t248: a landing keeps `hqM` metres from the HQ, `padM` from the base's building pads, `fortM` from the fort's sentry boxes and `towerM` from any tower;
   *  its lancers walk at most `walkM` to a road and have at least `leastM` to go to the HQ */
  td: { load: 4, /** px between them */ gap: 46, hqM: 100, padM: 25, fortM: 35, towerM: 14, walkM: 110, leastM: 105, blast: 100, dmg: 110 },
  /** survival: lancers aboard, ships at once (a phone that hosts: one), ship and lancer health, landing distance from a survivor (m), blast (m) and damage */
  ov: { load: 3, max: 2, hp: 620, hpMate: 0.35, troopHp: 190, nearM: 18, farM: 32, blastM: 6.5, dmg: 520 },
  /** Last Signal: its health there */ missionHp: 420,
} as const;
export interface Flight { ship: Enemy; t: number; x: number; y: number; ang: number; drop: number; end: number; aboard: number; /** where they come down */ sites: Vec[]; /** t248, lanes, host: the way its lancers take */ track?: Track; hpMul: number; bite: number; pay: number; /** Last Signal lands its own troops */ own: boolean }
export interface Wreck { id: number; x: number; y: number; ang: number; alt: number; alt0: number; vx: number; vy: number; t: number; dur: number; hit: boolean; down: boolean; src: Enemy['lastSrc']; hpMul: number }
/** t248: from the landing spot (x, y) to lane `lane` at `d1`, then along it. The lancers on it carry it as their `route`. */
export interface Track { id: number; lane: number; d1: number; x: number; y: number; path: PathSystem; riders: Set<Enemy> }
type Row = number[];
const ease = (v: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Rifts {
  flights: Flight[] = []; wrecks: Wreck[] = []; tracks: Track[] = []; private nextTrack = 1;
  /** test hooks */ stats = { ships: 0, downed: 0, saved: 0, landed: 0, crushed: 0 };
  constructor(private g: Game) {}
  private px(m: number) { return m / (this.g.map.mpp ?? 0.05); }
  private get far() { return Math.max(620, this.px(RIFT.farM)); }
  of(e: Enemy) { return this.flights.find((f) => f.ship === e); }
  /** Still in the air, for whoever counts what is left of a round. */
  get aboard() { let n = 0; for (const f of this.flights) if (f.ship.alive) n += f.aboard; return n; }
  get busy() { return this.flights.length + this.wrecks.length > 0; }
  /** How far the doors are open (0..1). */
  doors(f: Flight) { return ease(f.t, f.drop - 1.5, f.drop - 0.7) * (1 - ease(f.t, f.drop + 0.2, f.drop + 0.9)); }
  /** Where a ship is `t` seconds into its flight: map px, metres above the ground at its ring, heading, roll. */
  pose(f: Flight, t = f.t) {
    const inn = 1 - ease(t, 0, RIFT.inS), off = ease(t, f.drop + RIFT.awayS, f.end), R = this.far;
    // t248: on the lanes it swings round and leaves the way it came, not across the base
    const td = !this.g.overrun, turn = td ? 2.3 : 0.56, out = f.ang + turn, yaw = (td ? ease(t, f.drop, f.drop + 1.5) : off) * turn;
    return { x: f.x + (Math.cos(f.ang) * inn - Math.cos(out) * off) * R, y: f.y + (Math.sin(f.ang) * inn - Math.sin(out) * off) * R, up: RIFT.hoverM + inn * RIFT.skyM + off * (RIFT.skyM + 6), ang: f.ang + Math.PI + yaw, lean: off - inn };
  }
  /** Where a shot fired now would meet it (Enemy.predict). */
  ahead(e: Enemy, t: number): Vec { const f = this.of(e); if (!f) return { x: e.x, y: e.y }; const p = this.pose(f, f.t + t); return { x: p.x, y: p.y }; }

  // ------------------------------------------------------------------ flights
  private fly0(ship: Enemy, at: Vec, o: Partial<Flight>): Flight {
    const g = this.g, c = g.overrun ? { x: g.map.width / 2, y: g.map.height / 2 } : g.hq, f: Flight = { ship, t: 0, x: at.x, y: at.y, ang: Math.atan2(at.y - c.y, at.x - c.x) + (Math.random() - 0.5) * 0.7, drop: RIFT.dropS, end: RIFT.dropS + RIFT.goneS, aboard: RIFT.td.load, sites: [], hpMul: 1, bite: 1, pay: 1, own: false, ...o };
    this.flights.push(f); this.stats.ships++; this.put(f); return f;
  }
  private put(f: Flight) {
    const e = f.ship, p = this.pose(f), g = this.g; e.x = p.x; e.y = p.y; e.ang = p.ang; e.ov.alt = standH(g.map, f.x, f.y) + p.up;
    if (g.overrun) { let bd = Infinity; for (const u of g.prey) if (u.alive) bd = Math.min(bd, dist(u, e)); e.progress = 0; e.pathLen = Number.isFinite(bd) ? bd : 99999; } else if (f.track) { e.progress = 0; e.pathLen = f.track.path.length; }
  }
  // t248: on the lanes a ship comes down anywhere on dry land its lancers can walk from, but never on the base or on somebody's tower
  /** Clear ground for a landing: on the map, no water, off the base, no tower in the way. */
  private ground(a: Vec): boolean {
    const g = this.g, m = g.map, T = RIFT.td; if (a.x < 60 || a.y < 60 || a.x > m.width - 60 || a.y > m.height - 60 || dist(a, g.hq) < this.px(T.hqM) || m.pads.some(([x, y]) => dist(a, { x, y }) < this.px(T.padM)) || m.envs?.some(([, x, y]) => dist(a, { x, y }) < this.px(T.fortM))) return false; // fortM: not in El Morro's moat, under its sentry boxes
    return !g.isWaterAt(a.x, a.y) && !g.towers.some((t) => t.alive && dist(t, a) < this.px(T.towerM)) && g.walkable(a.x, a.y);
  }
  private build(id: number, lane: number, d1: number, x: number, y: number): Track {
    const p = this.g.paths[lane], t: Track = { id, lane, d1, x, y, path: new PathSystem([{ x, y }, ...suffix(p, d1)], this.g.map.pathWidth), riders: new Set() }; this.tracks.push(t); return t;
  }
  /** The lancers' way from `c`: straight to the closest dry road they can reach on foot, and along it from there. */
  private way(c: Vec): Omit<Track, 'path' | 'riders' | 'id'> | null {
    const g = this.g, T = RIFT.td, far = this.px(T.walkM), least = this.px(T.leastM), near: { lane: number; d: number; w: number }[] = [];
    const wet = (p: PathSystem, d: number) => { for (let q = d; q <= Math.min(p.length, d + 500); q += 50) { const a = p.at(q); if (g.isWaterAt(a.x, a.y)) return true; } return false; }; // not from a breakwater onto the road over the sea
    g.paths.forEach((p, lane) => { for (let d = 60; d < p.length - 260; d += 50) { const w = dist(c, p.at(d)); if (w < far && w + p.length - d >= least && !wet(p, d)) near.push({ lane, d, w }); } });
    near.sort((a, b) => a.w - b.w); for (let i = 0; i < near.length && i < 30; i += 3) { const n = near[i]; if (g.vines.clear(c, g.paths[n.lane].at(n.d))) return { lane: n.lane, d1: n.d, x: Math.round(c.x), y: Math.round(c.y) }; }
    return null;
  }
  /** Lanes: a random spot, and the way from there. Every one of the four needs clear ground under it. */
  private spot(): Track {
    const g = this.g, m = g.map, T = RIFT.td, half = (T.load - 1) / 2 * T.gap;
    for (let i = 0; i < 500; i++) {
      const c = { x: 60 + Math.random() * (m.width - 120), y: 60 + Math.random() * (m.height - 120) }; if (!this.ground(c)) continue; const w = this.way(c); if (!w) continue;
      const t = this.build(this.nextTrack, w.lane, w.d1, w.x, w.y); if ([half, ...Array.from({ length: T.load }, (_, k) => k * T.gap)].every((d) => this.ground(t.path.at(d)))) { this.nextTrack++; return t; } this.tracks.pop();
    }
    // no room anywhere (a map full of towers): on the road, as far out as it goes on land
    const lane = Math.floor(Math.random() * g.paths.length), p = g.paths[lane]; let d = 60; while (d < p.length * 0.3 && (g.isWaterAt(p.at(d).x, p.at(d).y) || p.at(d).x < 60 || p.at(d).y < 60 || p.at(d).x > m.width - 60 || p.at(d).y > m.height - 60)) d += 20;
    const a = p.at(d); return this.build(this.nextTrack++, lane, d, a.x, a.y);
  }
  /** Lanes: over its landing spot. */
  private lane(e: Enemy): Flight {
    const g = this.g, T = RIFT.td, track = this.spot(), at = track.path.at((T.load - 1) / 2 * T.gap), hpMul = Math.max(0.2, e.maxHp / e.data.hp); e.lane = track.lane;
    g.toast('🛸 Rift Carrier inbound. Shoot it down before it unloads!', '#c79aff'); g.noise('horn', at.x, at.y, { lift: 12, rate: 0.8 });
    return this.fly0(e, at, { track, hpMul, sites: Array.from({ length: T.load }, (_, i) => track.path.at(i * T.gap)) });
  }
  /** Survival: room for another one? */
  get room() { return this.flights.length < (this.g.overrun?.phoneHost ? 1 : RIFT.ov.max); }
  /** A ship over a point (survival, Last Signal). `hp` = its whole health. */
  launch(at: Vec, hp: number, o: Partial<Flight>): Enemy {
    const g = this.g, e = g.spawnEnemy(RIFT.ship, 0, 0, 0, 1); e.maxHp = e.hp = Math.round(hp); this.fly0(e, at, o); g.noise('horn', at.x, at.y, { lift: 12, rate: 0.8 }); return e;
  }
  /** One step of a ship (Enemy.update; an EMP holds it where it is, cold slows it). */
  fly(e: Enemy, dt: number) {
    const g = this.g; let f = this.of(e); if (!f) { if (g.isClient || g.overrun) return; f = this.lane(e); }
    f.t += dt * (1 - 0.6 * e.slowAmt); this.put(f); if (g.isClient) return;
    if (!f.own && f.aboard && f.t >= f.drop) this.land(f);
    if (f.t >= f.end) { this.flights = this.flights.filter((q) => q !== f); e.alive = false; }
  }
  private land(f: Flight) {
    const g = this.g, ov = g.overrun; const n = f.aboard; f.aboard = 0; this.stats.landed += n;
    for (let i = 0; i < n; i++) {
      const at = f.sites[i % f.sites.length] ?? f; let e: Enemy;
      if (ov?.spawnMob) { e = ov.spawnMob(RIFT.troop, ov.landNear?.(at) ?? at, 1, f.bite, f.pay); e.ov.biteCd = 0.8; }
      else {
        e = g.spawnEnemy(RIFT.troop, i * RIFT.td.gap, (i % 2 ? 1 : -1) * 12, f.track?.lane ?? 0, f.hpMul); if (f.track) { e.route = f.track.path; e.pathLen = e.route.length; f.track.riders.add(e); }
        const q = (e.route ?? g.path).at(e.progress); e.x = q.x - Math.sin(q.ang) * e.lateral; e.y = q.y + Math.cos(q.ang) * e.lateral; e.ang = q.ang;
      }
      g.fx({ kind: 'ring', x: e.x, y: e.y, r: 34, color: '#c79aff', dur: 0.45 }); g.fx({ kind: 'dust', x: e.x, y: e.y, r: 24, color: '#9a8fae', dur: 0.5 });
    }
    g.noise('pod', f.x, f.y, { lift: 0.5 });
  }
  /** Gone without a shot (Last Signal calls it off). */
  dismiss(e: Enemy | null) { if (!e) return; this.flights = this.flights.filter((f) => f.ship !== e); e.alive = false; }

  // ------------------------------------------------------------------ shot down
  /** Host: it was destroyed. Whoever is still aboard dies with it and pays as if you had fought them. */
  downed(e: Enemy) {
    const g = this.g, n = this.of(e)?.aboard ?? 0; this.stats.downed++; this.stats.saved += n;
    if (g.overrun) g.overrun.shipDown?.(e, n);
    else { const d = g.troopBounty(RIFT.troop) * n; if (n) { g.res.add(d); g.stats.kills += n; } g.toast(n ? `💥 Dropship down with ${n} lancers aboard!` : '💥 Dropship down!', '#ffd84a'); }
    g.fx({ kind: 'text', x: e.x, y: e.y - 60, text: n ? `DROPSHIP DOWN · ${n} ABOARD` : 'DROPSHIP DOWN', color: '#ffd84a', dur: 1.6 });
  }
  /** Everyone (a guest hears of it with the deaths): it stops flying and starts falling. */
  fall(ev: Omit<DeathEvent, 'seq'>) {
    const g = this.g, f = this.flights.find((q) => q.ship.uid === ev.uid), e = f?.ship, gh = standH(g.map, ev.x, ev.y), alt = Math.max(gh + 3, e?.ov.alt ?? gh + RIFT.hoverM);
    const at = f ? this.pose(f, Math.max(0, f.t - 0.1)) : null, now = f ? this.pose(f) : null, cap = this.px(16), vx = at && now ? (now.x - at.x) * 10 : 0, vy = at && now ? (now.y - at.y) * 10 : 0, v = Math.hypot(vx, vy), k = v > cap ? cap / v : 1;
    this.wrecks.push({ id: ev.uid, x: ev.x, y: ev.y, ang: now?.ang ?? ev.ang, alt, alt0: alt, vx: vx * k, vy: vy * k, t: 0, dur: RIFT.fallS * Math.sqrt(Math.max(0.5, (alt - gh) / RIFT.hoverM)), hit: false, down: false, src: e?.lastUnitSrc ?? e?.lastSrc ?? null, hpMul: f?.hpMul ?? 1 });
    if (this.wrecks.length > 4) this.wrecks.shift(); if (f) this.flights = this.flights.filter((q) => q !== f);
    g.fx({ kind: 'boom', x: ev.x, y: ev.y, r: 46, dur: 0.5 }); g.sfx('explosion', ev.x, ev.y); g.shake(6);
  }
  private crash(w: Wreck) {
    const g = this.g, ov = g.overrun, r = ov ? this.px(RIFT.ov.blastM) : RIFT.td.blast; w.down = true;
    if (!g.isClient) {
      const dmg = ov ? RIFT.ov.dmg : RIFT.td.dmg * w.hpMul, was = g.enemies.filter((e) => e.alive).length;
      g.splash(w.x, w.y, r, dmg, 'explosive', { x: w.x, y: w.y }, 'boom_fire', { src: w.src, ap: true }); this.stats.crushed += Math.max(0, was - g.enemies.filter((e) => e.alive).length);
    }
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + w.id, q = r * 0.45; g.fx({ kind: 'boom', x: w.x + Math.cos(a) * q, y: w.y + Math.sin(a) * q * 0.7, r: r * 0.42, dur: 0.45 + i * 0.12 }); }
    g.fx({ kind: 'boom_fire', x: w.x, y: w.y, r, dur: 0.7 }); g.fx({ kind: 'dust', x: w.x, y: w.y, r: r * 1.1, color: '#6a6070', dur: 0.9 }); g.shock(w.x, w.y, r * 1.6, 0.5); g.shake(14); g.sfx('mac', w.x, w.y);
  }
  step(dt: number) {
    this.flights = this.flights.filter((f) => f.ship.alive);
    if (this.tracks.length && !this.g.isClient) { for (const t of this.tracks) for (const e of t.riders) if (!e.alive || e.route !== t.path) t.riders.delete(e); this.tracks = this.tracks.filter((t) => t.riders.size || this.flights.some((f) => f.track === t)); }
    if (!this.wrecks.length) return; const g = this.g;
    for (const w of this.wrecks) {
      w.t += dt; if (w.down) continue; const gh = standH(g.map, w.x, w.y), k = Math.min(1, w.t / w.dur);
      w.x += w.vx * dt; w.y += w.vy * dt; w.vx *= 1 - 0.5 * dt; w.vy *= 1 - 0.5 * dt; w.alt = Math.max(gh, w.alt0 + (gh - w.alt0) * k * k); if (k >= 1 || w.alt <= gh + 0.05) this.crash(w);
    }
    this.wrecks = this.wrecks.filter((w) => w.t < w.dur + RIFT.wreckS);
  }

  // ------------------------------------------------------------------ network (a wreck needs none: guests start it from the death)
  snap(): Row[] { const r = (v: number) => Math.round(v * 100) / 100; return this.flights.map((f) => [f.ship.uid, r(f.t), Math.round(f.x), Math.round(f.y), r(f.ang), r(f.drop), r(f.end), f.aboard, ...f.sites.flatMap((s) => [Math.round(s.x), Math.round(s.y)])]); }
  load(rows: Row[] | undefined, local: (uid: number) => object | undefined) {
    const was = this.flights; this.flights = [];
    for (const q of rows ?? []) {
      const ship = local(q[0]) as Enemy | undefined; if (!ship) continue; const old = was.find((f) => f.ship === ship), sites: Vec[] = []; for (let i = 8; i + 1 < q.length; i += 2) sites.push({ x: q[i], y: q[i + 1] });
      const f: Flight = old ?? { ship, t: q[1], x: q[2], y: q[3], ang: q[4], drop: q[5], end: q[6], aboard: q[7], sites, hpMul: 1, bite: 1, pay: 1, own: false };
      if (Math.abs(f.t - q[1]) > 0.35) f.t = q[1]; f.aboard = q[7]; this.flights.push(f); this.put(f);
    }
  }
  /** t248: the ways its lancers are on, so a guest sees them cross the field and not the road. */
  snapTracks(): Row[] { return this.tracks.filter((t) => t.riders.size).map((t) => [t.id, t.lane, t.d1, t.x, t.y, ...[...t.riders].map((e) => e.uid)]); }
  loadTracks(rows: Row[] | undefined, local: (uid: number) => object | undefined) {
    const was = this.tracks; this.tracks = [];
    for (const q of rows ?? []) {
      if (!this.g.paths[q[1]]) continue; const old = was.find((t) => t.id === q[0]); let t = old; if (t) this.tracks.push(t); else t = this.build(q[0], q[1], q[2], q[3], q[4]);
      t.riders.clear(); for (const uid of q.slice(5)) { const e = local(uid) as Enemy | undefined; if (e) { e.route = t.path; t.riders.add(e); } }
    }
  }
}
