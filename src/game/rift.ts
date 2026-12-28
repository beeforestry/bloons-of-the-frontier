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

export const RIFT = {
  ship: 'rift_carrier', troop: 'rift_lancer',
  /** seconds: in place, doors open (they jump), turning away, gone */
  inS: 2.3, dropS: 5.2, awayS: 0.6, goneS: 3,
  /** metres: hover height, how much higher and how far off it comes from */ hoverM: 8, skyM: 28, farM: 78,
  /** the wreck: seconds it falls from hover height (longer from higher up), how long it smoulders */ fallS: 1.05, wreckS: 5,
  /** on the lanes: lancers aboard, where on the lane it lands them (share of its length), blast radius (px) and damage (x the wave's health).
   *  t248: never closer than `hqM` metres to the HQ or `padM` to the base's building pads; a road with no such spot gets no ships (road()). */
  td: { load: 4, /** px between them */ gap: 46, from: 0.14, to: 0.3, hqM: 200, padM: 150, blast: 100, dmg: 110 },
  /** survival: lancers aboard, ships at once (a phone that hosts: one), ship and lancer health, landing distance from a survivor (m), blast (m) and damage */
  ov: { load: 3, max: 2, hp: 620, hpMate: 0.35, troopHp: 190, nearM: 18, farM: 32, blastM: 6.5, dmg: 520 },
  /** Last Signal: its health there */ missionHp: 420,
} as const;
export interface Flight { ship: Enemy; t: number; x: number; y: number; ang: number; drop: number; end: number; aboard: number; /** where they come down */ sites: Vec[]; lane: number; d: number; hpMul: number; bite: number; pay: number; /** Last Signal lands its own troops */ own: boolean }
export interface Wreck { id: number; x: number; y: number; ang: number; alt: number; alt0: number; vx: number; vy: number; t: number; dur: number; hit: boolean; down: boolean; src: Enemy['lastSrc']; hpMul: number }
type Row = number[];
const ease = (v: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Rifts {
  flights: Flight[] = []; wrecks: Wreck[] = [];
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
    const g = this.g, c = { x: g.map.width / 2, y: g.map.height / 2 }, f: Flight = { ship, t: 0, x: at.x, y: at.y, ang: Math.atan2(at.y - c.y, at.x - c.x) + (Math.random() - 0.5) * 0.7, drop: RIFT.dropS, end: RIFT.dropS + RIFT.goneS, aboard: RIFT.td.load, sites: [], lane: ship.lane, d: 0, hpMul: 1, bite: 1, pay: 1, own: false, ...o };
    this.flights.push(f); this.stats.ships++; this.put(f); return f;
  }
  private put(f: Flight) {
    const e = f.ship, p = this.pose(f), g = this.g; e.x = p.x; e.y = p.y; e.ang = p.ang; e.ov.alt = standH(g.map, f.x, f.y) + p.up;
    if (g.overrun) { let bd = Infinity; for (const u of g.units) if (u.alive) bd = Math.min(bd, dist(u, e)); e.progress = 0; e.pathLen = Number.isFinite(bd) ? bd : 99999; } else e.progress = f.d;
  }
  /** t248: the stretch of a road where a ship may land (px along it): on the map, a little way in, all four lancers far enough from the base. */
  zone(lane: number): [number, number] | null {
    const g = this.g, m = g.map, p = g.paths[lane], T = RIFT.td; if (!p) return null; const hq = this.px(T.hqM), pad = this.px(T.padM), half = (T.load - 1) / 2 * T.gap;
    const ok = (d: number) => { for (const o of [-half, 0, half]) { const a = p.at(d + o); if (a.x < 0 || a.y < 0 || a.x > m.width || a.y > m.height || dist(a, g.hq) < hq || m.pads.some(([x, y]) => dist(a, { x, y }) < pad)) return false; } return true; };
    const end = Math.min(p.length - 260, p.length * T.to), run = (d: number): [number, number] | null => { while (d <= end && !ok(d)) d += 10; if (d > end) return null; let b = d; while (b + 10 <= end && ok(b + 10)) b += 10; return [d, b]; };
    return run(p.length * T.from) ?? run(half);
  }
  /** t248: the road a ship really takes: the one asked for, or the next with room to land far from the base (El Morro's south road has none). */
  road(lane: number): number {
    const n = this.g.paths.length; for (let i = 0; i < n; i++) if (this.zone((lane + i) % n)) return (lane + i) % n; return lane;
  }
  /** Lanes: over the road a little way in, past the first towers. */
  private lane(e: Enemy): Flight {
    const g = this.g, T = RIFT.td; e.lane = this.road(e.lane); const p = g.paths[e.lane] ?? g.path, z = this.zone(e.lane) ?? [p.length * T.from, p.length * T.from], d = z[0] + Math.random() * (z[1] - z[0]), at = p.at(d), hpMul = Math.max(0.2, e.maxHp / e.data.hp);
    g.toast('🛸 Rift Carrier inbound. Shoot it down before it unloads!', '#c79aff'); g.sfx('boss', at.x, at.y);
    return this.fly0(e, at, { d, hpMul, sites: Array.from({ length: T.load }, (_, i) => p.at(d + (i - (T.load - 1) / 2) * T.gap)) });
  }
  /** Survival: room for another one? */
  get room() { return this.flights.length < (this.g.overrun?.phoneHost ? 1 : RIFT.ov.max); }
  /** A ship over a point (survival, Last Signal). `hp` = its whole health. */
  launch(at: Vec, hp: number, o: Partial<Flight>): Enemy {
    const g = this.g, e = g.spawnEnemy(RIFT.ship, 0, 0, 0, 1); e.maxHp = e.hp = Math.round(hp); this.fly0(e, at, o); g.sfx('boss', at.x, at.y); return e;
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
      else e = g.spawnEnemy(RIFT.troop, Math.max(0, f.d + (i - (n - 1) / 2) * RIFT.td.gap), (i % 2 ? 1 : -1) * 12, f.lane, f.hpMul);
      g.fx({ kind: 'ring', x: e.x, y: e.y, r: 34, color: '#c79aff', dur: 0.45 }); g.fx({ kind: 'dust', x: e.x, y: e.y, r: 24, color: '#9a8fae', dur: 0.5 });
    }
    g.sfx('smash', f.x, f.y);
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
      const f: Flight = old ?? { ship, t: q[1], x: q[2], y: q[3], ang: q[4], drop: q[5], end: q[6], aboard: q[7], sites, lane: 0, d: 0, hpMul: 1, bite: 1, pay: 1, own: false };
      if (Math.abs(f.t - q[1]) > 0.35) f.t = q[1]; f.aboard = q[7]; this.flights.push(f); this.put(f);
    }
  }
}
