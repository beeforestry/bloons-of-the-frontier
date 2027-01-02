// t286: the thick heart of the Beekeeper's smoke. Every cloud he lets out (Game.smokeCloud) gets one: bugs on the ground inside it are hidden
// from towers, troops and AI squadmates until it clears. What a player can do about it:
//   - shoot the Beekeeper: his own smoke never hides him, and without him no new cloud comes;
//   - blow it away: every explosion in the cloud makes it clear sooner;
//   - get close: whoever stands near a bug sees it through any smoke.
// Balloons, flyers and bosses stand out over it, and bugs at the gate are always seen. Shots already on their way, blasts, pools, spikes and
// lightning hit whoever is in there, and so does a person who aims by eye. The wide thin haze around it does what it always did (slower fire,
// no healing, a slow burn). The host keeps the list; guests are sent it.
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import type { Tower } from '../entities/Tower';
import { canHit } from '../systems/TargetingSystem';

export const VEIL = {
  /** how wide the thick part is: px on the lanes, metres in survival, metres from a player's (or an AI player's) Beekeeper */ r: 150, ovM: 10, meM: 13,
  /** seconds it lasts, the first `thick` and the last `clear` of them too thin to hide anybody */ dur: 6, thick: 0.35, clear: 1.5,
  /** whoever is this close to a bug (to its skin) sees it: px on the lanes, metres in survival */ near: 70, nearM: 7,
  /** an explosion takes this many seconds off a cloud, at most one every `gap` s; smaller ones than `min` px don't count */ blast: 1.5, gap: 0.3, min: 16,
  /** one Beekeeper keeps this many; a puff laid within `join` of the radius of his last one feeds that one */ max: 2, join: 0.5,
  /** how often a tower that finds nobody because of the smoke says so (s) */ word: 4,
} as const;
/** `hitAt`: when the last explosion tore at it (game time, for the drawings too). */
export interface Veil { id: number; x: number; y: number; r: number; t: number; dur: number; hitAt: number; by?: Enemy }
/** id, x, y, r (px), age and life (s) */
export type VeilState = [number, number, number, number, number, number][];

export class Veils {
  list: Veil[] = []; private next = 1; private told = false; private look = 0; private words = new WeakMap<Tower, number>();
  /** test hooks */ stats = { laid: 0, blasts: 0, blown: 0, hid: 0 };
  constructor(private g: Game) {}
  private get S() { return this.g.map.mpp ?? 0.05; }
  /** How far it has spread, px. */
  reach(v: Veil) { return v.r * Math.min(1, 0.4 + v.t * 1.3); }
  /** 0..1: how thick it stands, for the drawings. */
  thick(v: Veil) { return Math.max(0, Math.min(1, v.t / 0.55) * Math.min(1, (v.dur - v.t) / VEIL.clear)); }
  /** Thick enough to hide somebody? */
  shut(v: Veil) { return v.t >= VEIL.thick && v.dur - v.t > VEIL.clear; }

  /** He lets out a cloud here. Host only. */
  lay(x: number, y: number, by: Enemy) {
    const g = this.g; if (g.isClient) return; const r = by.hunt ? (by.turnedBy >= 0 ? VEIL.meM : VEIL.ovM) / this.S : VEIL.r;
    const own = this.list.filter((v) => v.by === by && v.dur - v.t > VEIL.clear), old = own.find((v) => Math.hypot(v.x - x, v.y - y) < r * VEIL.join);
    if (old) { old.dur = old.t + VEIL.dur; return; }
    if (own.length >= VEIL.max) own[0].dur = own[0].t + VEIL.clear;
    if (this.list.length >= 16) this.list.shift(); this.list.push({ id: this.next++, x, y, r, t: 0, dur: VEIL.dur, hitAt: -99, by }); this.stats.laid++;
  }
  /** Can smoke hide this one at all? */
  hideable(e: Enemy) { const d = e.data; return e.alive && !e.ally && !d.smoker && !d.boss && !d.flying && !d.air && !d.ship && !d.nest && !d.vine && !d.mirror && !e.ov.brute && e.ov.alt == null && !e.atBase; }
  /** In the thick of it, and still in plain sight of everybody. */
  above(e: Enemy) { return this.list.length > 0 && !this.hideable(e) && this.list.some((v) => this.shut(v) && (e.x - v.x) ** 2 + (e.y - v.y) ** 2 < this.reach(v) ** 2); }
  /** An explosion of radius r (px). Host only. */
  blast(x: number, y: number, r: number) {
    const g = this.g; if (g.isClient || r < VEIL.min || !this.list.length) return;
    for (const v of this.list) {
      if (g.time - v.hitAt < VEIL.gap || v.dur - v.t <= VEIL.clear || Math.hypot(v.x - x, v.y - y) > this.reach(v) * 0.85 + r * 0.5) continue;
      v.hitAt = g.time; v.dur -= VEIL.blast; this.stats.blasts++;
      if (v.dur - v.t <= VEIL.clear + 0.5) { v.dur = v.t + VEIL.clear * 0.7; this.stats.blown++; g.fx({ kind: 'text', x: v.x, y: v.y - 20, text: '💨 Smoke blown away', color: '#ffe2a6', dur: 1.3 }); }
    }
  }
  /** Once a step, before anybody aims: who is hidden now (Enemy.veil). */
  step(dt: number) {
    const g = this.g; for (const v of this.list) v.t += dt; if (this.list.length) this.list = this.list.filter((v) => v.t < v.dur);
    const shut = this.list.filter((v) => this.shut(v)), near = g.overrun ? VEIL.nearM / this.S : VEIL.near; let n = 0;
    const fog = g.overrun?.fog?.sight ?? Infinity; // t291: the fog of a Fog Hunt hides them all, only from further off
    for (const e of g.enemies) {
      e.veil = 0; if (!(shut.length || fog < 1e9) || !this.hideable(e)) continue; if (fog < 1e9) e.veil = (fog + e.data.radius) ** 2;
      for (const v of shut) { const R = this.reach(v); if ((e.x - v.x) ** 2 + (e.y - v.y) ** 2 <= R * R) { e.veil = (near + e.data.radius) ** 2; n++; break; } }
    }
    if (!n) return; this.stats.hid += n * dt;
    if (!this.told && n > 1) { this.told = true; this.tell(); }
    if ((this.look -= dt) <= 0) { this.look = 0.5; this.blind(); }
  }
  private tell() {
    const g = this.g, t = "💨 The Beekeeper's smoke hides bugs from your towers and troops. Shoot him, or blow it away with explosions!";
    const ov = g.overrun as unknown as { say?(t: string): void } | null; if (ov?.say) { if (!g.isClient) ov.say(t); } else g.toast(t, '#e9c98a');
  }
  /** Towers that hold their fire because whoever is in reach is in the smoke say so. */
  private blind() {
    const g = this.g; let n = 0;
    for (const t of g.towers) {
      if (!t.alive || t.disabled || !t.t.combat || t.manual || g.time - (this.words.get(t) ?? -99) < VEIL.word) continue;
      const R = t.reach, f = { hitsAir: t.data.hitsAir, hitsGround: t.hitsGround, antiAir: t.antiAir }; let hid = false, free = false;
      for (const e of g.enemies) { if (!e.alive || !e.targetable || !canHit(e, f)) continue; const d = (e.x - t.x) ** 2 + (e.y - t.y) ** 2; if (d > (R + e.data.radius) ** 2) continue; if (e.veil && d > e.veil) hid = true; else { free = true; break; } }
      if (!hid || free) continue; this.words.set(t, g.time); g.fx({ kind: 'text', x: t.x, y: t.y - 44, text: "💨 can't see", color: '#e9d2a2', dur: 1.2 }); if (++n >= 5) return;
    }
  }
  snap(): VeilState { return this.list.map((v) => [v.id, Math.round(v.x), Math.round(v.y), Math.round(v.r), Math.round(v.t * 100) / 100, Math.round(v.dur * 100) / 100]); }
  /** A guest takes over the host's list; one it already draws goes on smoothly. */
  load(s?: VeilState) {
    if (!Array.isArray(s)) { this.list = []; return; }
    this.list = s.filter((q) => Array.isArray(q) && q.length >= 6 && q.every((n) => Number.isFinite(n))).slice(0, 16).map(([id, x, y, r, t, dur]) => { const old = this.list.find((v) => v.id === id); return { id, x, y, r, t: old && Math.abs(old.t - t) < 0.4 ? old.t : t, dur, hitAt: old && dur < old.dur - 0.5 ? this.g.time : old?.hitAt ?? -99 }; });
  }
}
