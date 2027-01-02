// The Weaver's silk. A thrown web flies a long way and hooks the first troop, survivor or tower it meets: the prey moves and shoots slower
// and is drawn a little closer, hardly hurt, until the Weaver gets there and eats it. The host decides everything; guests get rows
// (Sync WB) and only pull the survivor they steer themselves, whose position they own. Works on lanes (px) and in survival (metres).
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import { Unit } from '../entities/Unit';
import type { Tower } from '../entities/Tower';
import { dist } from '../core/math';
import { standH } from '../data/terrain';
import { BOSS_AI } from '../overrun/data';

export type WebPrey = Unit | Tower;
export const WEB = {
  /** survival, in metres: flight speed, reach, how close it must pass, how far the AI dares a throw */
  v: 44, reachM: 48, hitM: 1.25, aiM: 38,
  /** seconds a hook holds, then how long the prey can't be hooked again */
  hold: 5, free: 2.5,
  /** the prey walks this much slower and shoots this much slower */
  slow: 0.55, rate: 0.4,
  /** drawn towards the Weaver (m/s) until this close (m) */
  pullM: 1.7, stopM: 3.4,
  /** the sting of the hook; holding you doesn't hurt */
  dmg: 4,
  /** the web snaps when the Weaver loses this share of its health to it, or the prey gets this many times the reach away */
  snap: 0.05, far: 1.25,
  /** eating something in a web: bite × this, and this share of the Weaver's health back */
  eat: 1.7, heal: 0.03,
  /** most prey one Weaver holds at once */
  max: 3,
} as const;
/** z: metres above sea level (survival); on lanes it stays 0 and nothing blocks the flight. */
export interface WebShot { id: number; src: Enemy; x: number; y: number; z: number; vx: number; vy: number; vz: number; left: number; tgt: WebPrey | null; home: boolean }
export interface WebTie { src: Enemy; tgt: WebPrey; t: number; hp: number }
type Row = (number | string)[];

export class Webs {
  shots: WebShot[] = []; ties: WebTie[] = []; private nextId = 1;
  /** test hooks */ stats = { thrown: 0, hooked: 0, snapped: 0, cut: 0, meals: 0 };
  constructor(private g: Game) {}
  private get S() { return this.g.map.mpp ?? 0.05; }
  tied(src: Enemy, tgt: WebPrey) { return this.ties.some((t) => t.src === src && t.tgt === tgt); }
  hold(tgt: WebPrey) { return this.ties.find((t) => t.tgt === tgt) ?? null; }
  /** What this Weaver has hooked, nearest first. */
  prey(src: Enemy) { return this.ties.filter((t) => t.src === src).map((t) => t.tgt).sort((a, b) => dist(a, src) - dist(b, src)); }
  private free(o: WebPrey) { return o.alive && o.webFreeT <= 0 && !this.hold(o) && (o instanceof Unit ? !o.isWorker && o.dropT <= 0 && !o.garrison : !o.disabled); }

  /** Throw one. `a` = direction; `home` = lanes: it always finds `tgt`. */
  shoot(src: Enemy, a: number, reach: number, v: number, tgt: WebPrey | null = null, home = false) {
    const g = this.g, z = src.hunt ? standH(g.map, src.x, src.y) + 2.6 : 0, d = tgt ? Math.max(1, dist(tgt, src)) : reach;
    const vz = src.hunt ? (((tgt ? standH(g.map, tgt.x, tgt.y) + 1.2 : z - 1.4) - z) / d) * v : 0; // at whoever is in front, up on a wall or below it
    this.shots.push({ id: this.nextId++, src, x: src.x, y: src.y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz, left: reach, tgt, home });
    src.castT = 0.55; this.stats.thrown++; g.noise('h_web', src.x, src.y, { lift: 2 });
  }
  /** Survival: throw along `a`. Someone within a few degrees of it only sets the height; the direction stays yours. */
  cast(src: Enemy, a: number) {
    const g = this.g, reach = WEB.reachM / this.S; let best: WebPrey | null = null, bd = Infinity;
    for (const o of [...g.units, ...g.towers]) {
      if (!this.free(o)) continue; const d = dist(o, src), da = Math.atan2(o.y - src.y, o.x - src.x) - a, off = Math.abs(Math.atan2(Math.sin(da), Math.cos(da))) * d * this.S;
      if (d < reach && off < 2.2 + (o instanceof Unit ? 0 : 1.5) && Math.cos(da) > 0 && d < bd) { bd = d; best = o; }
    }
    this.shoot(src, a, reach, WEB.v / this.S, best);
  }
  private hook(src: Enemy, tgt: WebPrey) {
    const g = this.g; if (tgt instanceof Unit && g.melee.deflect(tgt, src.x, src.y, 12)) return; // a raised shield turns it
    if (this.ties.filter((t) => t.src === src).length >= WEB.max) this.drop(this.ties.find((t) => t.src === src)!);
    this.ties.push({ src, tgt, t: WEB.hold, hp: src.hp }); this.stats.hooked++;
    if (tgt instanceof Unit) tgt.takeDamage(g, WEB.dmg, { x: src.x, y: src.y, k: 'shot', e: src }); else tgt.takeDamage(g, WEB.dmg);
    g.fx({ kind: 'text', x: tgt.x, y: tgt.y - 34, text: '🕸 WEBBED', color: '#eef2ff', dur: 0.9 }); g.fx({ kind: 'ring', x: tgt.x, y: tgt.y, r: 26, color: '#eef2ff', dur: 0.35 }); g.noise('h_web', tgt.x, tgt.y, { lift: 1, rate: 0.7 });
  }
  private drop(t: WebTie, why = '') {
    this.ties = this.ties.filter((q) => q !== t); t.tgt.webbedT = 0; t.tgt.webFreeT = WEB.free;
    if (why) this.g.fx({ kind: 'text', x: t.tgt.x, y: t.tgt.y - 34, text: why, color: '#9ff0b0', dur: 0.8 });
  }
  /** t235: this Weaver changed sides: everybody it held is free. */
  release(src: Enemy) { for (const t of this.ties.filter((q) => q.src === src)) this.drop(t); this.shots = this.shots.filter((s) => s.src !== src); }
  /** The Weaver bites `tgt`: how much harder, because it is caught (and it feeds on it). */
  meal(src: Enemy, tgt: WebPrey) {
    if (!src.data.webber || !this.tied(src, tgt)) return 1;
    const ai = !!this.g.overrun?.tamed?.(src), heal = src.maxHp * WEB.heal * (ai ? BOSS_AI.feed : 1); this.stats.meals++; if (!this.g.isClient) src.hp = Math.min(src.maxHp, src.hp + heal);
    this.g.fx({ kind: 'text', x: src.x, y: src.y - 40, text: `+${Math.round(heal)}`, color: '#7dffa0', dur: 0.7 });
    return ai ? BOSS_AI.eat : WEB.eat;
  }

  // ------------------------------------------------------------------ on the lanes
  /** Tower defence: hooks whoever is near, bends its walk towards the catch and stops to eat it. True while it stays where it is on its lane. */
  think(e: Enemy, dt: number): boolean {
    const g = this.g, w = e.data.webber!; if (e.ally) return false;
    if (!g.isClient && (e.webT -= dt) <= 0) { const n = this.volley(e, e.bossPhase >= 2 ? 2 : 1); e.webT = n ? w.every : 0.5; }
    let near: WebPrey | null = null; for (const o of this.prey(e)) { near = o; break; }
    const p = e.route ?? g.paths[e.lane] ?? g.path, at = p.at(e.progress);
    const side = near ? (near.x - at.x) * -Math.sin(at.ang) + (near.y - at.y) * Math.cos(at.ang) : 0, want = Math.max(-w.stray, Math.min(w.stray, side)), st = 46 * dt;
    e.divert += Math.max(-st, Math.min(st, want - e.divert));
    const eat = near && dist(near, e) < e.data.radius + (near instanceof Unit ? 24 : g.towerRadius(near.data.id) + 22) ? near : null;
    if (near && !eat) { const along = (near.x - at.x) * Math.cos(at.ang) + (near.y - at.y) * Math.sin(at.ang); return along < 26 && along > -60 && Math.abs(side) < w.stray + e.data.radius + 40 && Math.abs(want - e.divert) > 1; } // beside it: waits on the lane while it goes over
    if (!eat) return false; const tie = this.hold(eat); if (tie) tie.t = Math.max(tie.t, 1.5); if (g.isClient) return true;
    e.webChew -= dt; if (e.webChew <= 0) {
      e.webChew = 0.8; e.ov.biteCd = 0.8; const n = (e.data.meleeDps ?? 20) * this.meal(e, eat);
      if (eat instanceof Unit) eat.takeDamage(g, n, { x: e.x, y: e.y, k: 'bite', e }); else eat.takeDamage(g, n);
      g.fx({ kind: 'text', x: eat.x, y: eat.y - 24, text: 'CHOMP', color: '#ff8a5a', dur: 0.45 }); g.fx({ kind: 'splat', x: eat.x, y: eat.y, r: 12, color: '#c0392b', dur: 0.25 }); g.noise('h_feed', eat.x, eat.y, { lift: 1 });
    }
    return true;
  }
  /** Up to `n` webs at the nearest free prey (troops before towers). Returns how many it threw. */
  volley(e: Enemy, n: number) {
    const g = this.g, r = e.data.webber!.range, list = ([...g.units, ...g.towers] as WebPrey[]).filter((o) => this.free(o) && dist(o, e) < r && !this.shots.some((s) => s.tgt === o)).sort((a, b) => dist(a, e) + (a instanceof Unit ? 0 : 60) - dist(b, e) - (b instanceof Unit ? 0 : 60)).slice(0, n);
    for (const o of list) this.shoot(e, Math.atan2(o.y - e.y, o.x - e.x), r * 1.6, 620, o, true);
    return list.length;
  }

  // ------------------------------------------------------------------ per step
  step(dt: number) {
    const g = this.g, host = !g.isClient;
    for (const l of [g.units, g.towers] as WebPrey[][]) for (const o of l) { if (o.webbedT > 0) o.webbedT -= dt; if (o.webFreeT > 0) o.webFreeT -= dt; }
    if (!this.shots.length && !this.ties.length) return;
    for (const s of this.shots) this.fly(s, dt, host);
    this.shots = this.shots.filter((s) => s.left > 0);
    for (const t of [...this.ties]) this.pull(t, dt, host);
  }
  private fly(s: WebShot, dt: number, host: boolean) {
    const g = this.g, S = this.S, v = Math.hypot(s.vx, s.vy); if (!s.src.alive) { s.left = 0; return; }
    if (s.home && s.tgt?.alive) { const a = Math.atan2(s.tgt.y - s.y, s.tgt.x - s.x); s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v; }
    const n = Math.max(1, Math.ceil((v * dt * S) / 0.6)), h = dt / n; // small steps: it must not skip over a thin wall or a person
    for (let i = 0; i < n && s.left > 0; i++) {
      s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h; s.left -= v * h;
      if (s.src.hunt) { const gh = standH(g.map, s.x, s.y); if (gh > s.z + 0.15 || (g.blocks.depth(s.x, s.y) > 0.35 && s.z < gh + 6)) { s.left = 0; g.fx({ kind: 'splat', x: s.x, y: s.y, r: 8, color: '#eef2ff', dur: 0.3 }); return; } }
      if (!host) continue;
      if (s.home) { if (!s.tgt?.alive) s.left = 0; else if (dist(s, s.tgt) < 14) { s.left = 0; if (this.free(s.tgt)) this.hook(s.src, s.tgt); } continue; }
      for (const o of [...g.units, ...g.towers]) {
        if (!this.free(o)) continue; const u = o instanceof Unit, r = (u ? WEB.hitM + (o.data.vehicle ? 1.2 : 0) : WEB.hitM * 0.6 + g.towerRadius(o.data.id) * S) / S; if ((o.x - s.x) ** 2 + (o.y - s.y) ** 2 > r * r) continue;
        const up = s.z - standH(g.map, o.x, o.y); if (up < -0.6 || up > (u ? 2.9 : 4.5)) continue;
        s.left = 0; this.hook(s.src, o); break;
      }
    }
  }
  private pull(t: WebTie, dt: number, host: boolean) {
    const g = this.g, { src: e, tgt: o } = t, S = this.S, d = dist(e, o); t.t -= dt; o.webbedT = 0.25;
    if (host) {
      if (e.hp > t.hp) t.hp = e.hp; // it healed: the shots that free someone count from here
      if (!e.alive || !o.alive || t.t <= 0 || (o instanceof Unit && (o.garrison || o.dropT > 0)) || (!(o instanceof Unit) && o.disabled)) { this.drop(t); return; }
      if (t.hp - e.hp > e.maxHp * WEB.snap) { this.stats.snapped++; this.drop(t, 'WEB SNAPPED'); return; }
      if (d > (e.hunt ? WEB.reachM / S : e.data.webber!.range * 1.6) * WEB.far) { this.drop(t); return; }
      const f = o instanceof Unit ? o.mel : null; if (f?.swing && f.phase === 1) { this.stats.cut++; this.drop(t, 'CUT FREE'); return; } // a blade goes through it
      const p = o instanceof Unit ? g.overrun?.player?.(o.squad.owner) : null; if (p) p.hurtT = 0; // no healing up inside it
    } else if (t.t <= 0) { this.drop(t); return; }
    if (!(o instanceof Unit) || o.data.vehicle || d < WEB.stopM / S || (host ? !!o.manual?.at : !o.manual)) return;
    const st = (e.hunt ? WEB.pullM / S : e.data.webber!.pull) * dt, x = o.x + ((e.x - o.x) / d) * st, y = o.y + ((e.y - o.y) / d) * st, ok = (a: number, b: number) => g.walkable(a, b, o.x, o.y) && !(o.manual && g.footRule?.(o, o.x, o.y, a, b));
    if (ok(x, y)) { o.x = x; o.y = y; } else if (ok(x, o.y)) o.x = x; else if (ok(o.x, y)) o.y = y;
  }

  // ------------------------------------------------------------------ network
  snap(): Row[] {
    const r = (v: number) => Math.round(v * 10) / 10;
    return [...this.shots.map((s) => [0, s.id, s.src.uid, r(s.x), r(s.y), r(s.z), r(s.vx), r(s.vy), r(s.vz), r(s.left), s.home && s.tgt ? s.tgt.uid : -1]), ...this.ties.map((t) => [1, t.src.uid, t.tgt.uid, r(t.t)])];
  }
  load(rows: Row[] | undefined, local: (uid: number) => object | undefined) {
    const old = new Set(this.shots.map((s) => s.id)), was = this.ties; this.shots = []; this.ties = [];
    for (const q of rows ?? []) {
      const r = q as number[];
      if (r[0] === 0) { const src = local(r[2]) as Enemy | undefined; if (!src) continue; if (!old.has(r[1])) { src.castT = 0.55; this.g.noise('h_web', src.x, src.y, { lift: 2 }); } this.shots.push({ id: r[1], src, x: r[3], y: r[4], z: r[5], vx: r[6], vy: r[7], vz: r[8], left: r[9], tgt: (local(r[10]) as WebPrey | undefined) ?? null, home: r[10] >= 0 }); }
      else { const src = local(r[1]) as Enemy | undefined, tgt = local(r[2]) as WebPrey | undefined; if (src && tgt) this.ties.push({ src, tgt, t: r[3], hp: src.hp }); }
    }
    for (const t of was) if (!this.ties.some((q) => q.tgt === t.tgt)) t.tgt.webbedT = 0;
  }
}
