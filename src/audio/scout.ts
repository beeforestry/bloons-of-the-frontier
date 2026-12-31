// The ears of the game: watches what goes on (attacks, bites, shields, steps, repairs, engines, what breaks) and makes it heard. It only
// reads, never decides anything, and it reads what a co-op guest's screen shows just as well as the host's, so everybody hears the same
// match. Sounds with a clear moment in the rules (a shot, a wall coming down) are called where they happen instead: Game.noise.
import type { Game, NoiseOpts, Sfx3dName } from '../game/Game';
import type { LoopAt } from './Sfx';
import type { Enemy } from '../entities/Enemy';
import { Unit, WorkerUnit } from '../entities/Unit';
import type { Tower } from '../entities/Tower';
import { FLIGHT } from '../data/units';
import { NUKE } from '../data/abilities';
import { standH } from '../data/terrain';
import { actVoice, biteVoice, callVoice, motorVoice, pitchOf, roarVoice } from '../game/voices';
import { hitKind } from '../game/acts';

/** Where the player's ears are, map px, and how far small things carry from there. */
export interface Ear { x: number; y: number; r: number; fp: boolean }
interface Seen { act: number; shield: number; down: boolean; bite: number; leap: boolean; walk: number; x: number; y: number; phase: number; hyp: boolean }
interface Later { at: number; n: Sfx3dName; e: Enemy | null; x: number; y: number; o: NoiseOpts }

export class SoundScout {
  private foes = new WeakMap<Enemy, Seen>(); private men = new Map<Unit, { drop: boolean; mend: number }>(); private guns = new WeakMap<Tower, { off: boolean }>(); private bars = new Map<object, { hp: number; x: number; y: number; pod: boolean }>(); private fell = new WeakMap<object, number>();
  private later: Later[] = []; private callT = 0; private loopT = 0; private hq = -1; private hqT = -9; private crater = -1; private last = -1; private first = true;
  /** tests: how often each kind of thing was heard */ stats: Record<string, number> = {};
  constructor(private g: Game, private ear: () => Ear, private loops: (l: LoopAt[]) => void) {}
  private say(k: string, n: Sfx3dName, x: number, y: number, o?: NoiseOpts) { this.stats[k] = (this.stats[k] ?? 0) + 1; this.g.noise(n, x, y, o); }
  private lift(e: Enemy) { return e.ov.alt != null ? Math.max(0.5, e.ov.alt - standH(this.g.map, e.x, e.y)) : e.data.air || e.data.flying ? 5 : 0.6 + e.data.radius * 0.04; }
  private mine(e: Enemy) { return !!e.manual && e.manual.pid === this.g.localPid; }
  /** A monster's own noise: from your own throat when it is you. */
  private cry(k: string, e: Enemy, n: Sfx3dName, o: NoiseOpts = {}, ear?: Ear) {
    if (ear?.fp && this.mine(e) && this.g.fpAudio) { this.stats[k] = (this.stats[k] ?? 0) + 1; this.g.fpAudio.shot(n as never, o.k); return; } this.say(k, n, e.x, e.y, { lift: this.lift(e), ...o });
  }
  /** Once a frame. */
  update(dt: number) {
    const g = this.g; if (g.paused || g.state !== 'playing') { if ((this.loopT -= dt) <= 0) { this.loopT = 0.2; this.loops([]); } return; }
    if (g.time === this.last) return; const step = this.last < 0 ? 0 : Math.max(0, Math.min(0.25, g.time - this.last)); this.last = g.time; const ear = this.ear();
    this.foeStep(step, ear); this.ownStep(step, ear); this.world();
    if (this.later.length) { const due = this.later.filter((q) => q.at <= g.time); if (due.length) { this.later = this.later.filter((q) => q.at > g.time); for (const q of due) if (!q.e) this.say('later', q.n, q.x, q.y, q.o); else if (q.e.alive) this.cry('blow', q.e, q.n, q.o, ear); } }
    if ((this.loopT -= dt) <= 0) { this.loopT = 0.12; this.loops(this.running(ear)); } this.first = false;
  }
  // ------------------------------------------------------------------ the hive
  private foeStep(dt: number, ear: Ear) {
    const g = this.g, near: Enemy[] = [], r2 = ear.r * ear.r;
    for (const list of [g.enemies, g.allies]) for (const e of list) {
      if (!e.alive) continue; const d = e.data; let s = this.foes.get(e);
      if (!s) { this.foes.set(e, (s = { act: e.act?.n ?? 0, shield: e.shield, down: e.shieldDown, bite: 0.2 + Math.random() * 0.5, leap: false, walk: 0, x: e.x, y: e.y, phase: e.bossPhase, hyp: e.ally })); if (d.boss && !this.first && !e.ally) this.later.push({ at: g.time + 0.45, n: roarVoice(d.id), e, x: e.x, y: e.y, o: { k: 1 } }); if (!e.act) continue; s.act = 0; }
      if (e.bossPhase !== s.phase) { s.phase = e.bossPhase; this.cry('roar', e, roarVoice(d.id), { rate: 1.08 }, ear); }
      const a = e.act; if (a && a.n !== s.act) { // a new attack: a growl while it gathers itself, the blow when it falls
        s.act = a.n; const v = actVoice(d.id, a.k), o: NoiseOpts = { rate: a.k === hitKind(d.id) || a.k === 'hatch' ? pitchOf(d) : 1 };
        if (a.wind > 0.3) { const c = callVoice(d) ?? 'l_props'; if (c !== 'l_props') this.cry('gather', e, c, { k: 1.5, rate: 0.85 }, ear); if (v) this.later.push({ at: a.at + a.wind, n: v, e, x: e.x, y: e.y, o }); } else if (v) this.cry('attack', e, v, o, ear);
      }
      if (e.shieldDown && !s.down) this.cry('shield', e, 'shieldbreak', { k: d.boss ? 1.2 : 1, rate: d.boss ? 0.8 : 1 }); else if (e.shield < s.shield - 0.01 && !e.shieldDown) this.cry('shield', e, 'shieldhit', { rate: d.boss ? 0.8 : 1 });
      s.down = e.shieldDown; s.shield = e.shield; const mx = e.x - s.x, my = e.y - s.y; s.x = e.x; s.y = e.y; const dx = e.x - ear.x, dy = e.y - ear.y, close = dx * dx + dy * dy < r2; if (!close) continue;
      if (!e.hunt) { // on the lanes there are no single bites in the rules, only a steady hurt: teeth now and then
        if (e.leapAnim && !s.leap) this.cry('leap', e, 'h_pounce', { k: 0.8 }); s.leap = !!e.leapAnim;
        if (d.meleeDps && d.family === 'bug' && ((e.blockedBy && !e.leapAnim) || e.atBase || (e.ally && e.blockedBy))) { if ((s.bite -= dt) <= 0) { s.bite = 0.55 + Math.random() * 0.5 + d.radius * 0.008; this.cry('bite', e, biteVoice(d.id), { rate: pitchOf(d) }); } } else s.bite = Math.min(s.bite, 0.3);
      }
      if (d.heavy && !d.flying && !d.air && !d.vine && !d.nest && d.id !== 'boss_leviathan' && !(d.boss && e.hunt)) { const m = Math.hypot(mx, my); if (m < 40) s.walk += m; if (s.walk > 26 + d.radius) { s.walk = 0; this.cry('step', e, 'heavystep', { lift: 0.2, k: 0.35 + d.radius * 0.014, rate: pitchOf(d) }); } } // (a hunting boss's and the Leviathan's steps come from where they crush: powers.ts, leviathan.ts)
      if (!this.mine(e) && callVoice(d)) near.push(e);
    }
    if ((this.callT -= dt) <= 0) { // the closer and the more of them, the more often one of them is heard
      this.callT = near.length ? (ear.fp ? 0.9 : 1.6) * (0.6 + Math.random() * 0.9) * Math.max(1, 2.4 - 0.35 * near.length) / Math.min(2, 1 + near.length / 25) : 0.5; if (!near.length) return;
      let e = near[0], bd = Infinity; for (let i = 0; i < Math.min(5, near.length); i++) { const q = near[Math.floor(Math.random() * near.length)], d = Math.hypot(q.x - ear.x, q.y - ear.y) / (1 + q.data.radius * 0.03); if (d < bd) { bd = d; e = q; } }
      this.cry('call', e, callVoice(e.data)!, { k: ear.fp ? 1 : 0.8, rate: e.data.id === 'rift_lancer' ? 0.8 : e.data.id === 'boss_weaver' ? 1.45 : e.data.id === 'boss_worms' ? 0.6 : pitchOf(e.data) });
    }
  }
  // ------------------------------------------------------------------ your side
  private ownStep(dt: number, ear: Ear) {
    const g = this.g, was = this.men; this.men = new Map();
    for (const u of g.units) {
      if (!u.alive) continue; const m = was.get(u) ?? { drop: u.dropT > 0, mend: 0 }; this.men.set(u, m);
      if (m.drop && u.dropT <= 0) { m.drop = false; if (u.index === 0) this.say('land', u.data.id === 'odst' || u.data.hero ? 'pod' : 'heavystep', u.x, u.y, { lift: 0.3, k: u.data.vehicle ? 1.3 : 0.8 }); }
      if (u instanceof WorkerUnit && u.task?.kind === 'repair' && Math.hypot(u.task.tower.x - u.x, u.task.tower.y - u.y) <= 36 && (m.mend -= dt) <= 0) { m.mend = 0.75 + Math.random() * 0.5; this.say('mend', 'mend', u.x, u.y, { lift: 1 }); }
    }
    for (const [u] of was) if (!this.men.has(u) && !(u.alive && g.units.includes(u)) && u.health.hp <= 0.5) this.say('down', u.data.vehicle ? 'grenade' : 'down', u.x, u.y, { lift: 0.4 });
    for (const t of g.towers) { const s = this.guns.get(t); if (!s) { this.guns.set(t, { off: t.disabled }); continue; } if (t.disabled !== s.off) { s.off = t.disabled; if (t.alive) this.say('power', s.off ? t.data.id === 'stone_wall' ? 'rubble' : 'powerdown' : 'powerup', t.x, t.y, { lift: 1.5 }); } }
    const seen = this.bars; this.bars = new Map();
    for (const b of g.barriers) { if (!b.alive) continue; const o = seen.get(b); this.bars.set(b, { hp: b.hp, x: b.x, y: b.y, pod: b.isPod }); if (o && b.hp < o.hp - 0.01 && !o.pod && g.time - (this.fell.get(b) ?? -9) > 0.45) { this.fell.set(b, g.time); this.say('barrier', 'woodhit', b.x, b.y, { lift: 0.8 }); } }
    for (const [b, o] of seen) if (!this.bars.has(b) && !o.pod && o.hp < 60) this.say('barrier', 'woodbreak', o.x, o.y, { lift: 0.8 });
    if (!g.overrun) { const hp = g.hq.health.hp; if (this.hq >= 0 && hp < this.hq - 0.01 && g.time - this.hqT > 1.4) { this.hqT = g.time; this.say('base', 'basehit', g.hq.x, g.hq.y, { lift: 3, k: ear.fp ? 1 : 0.9 }); } this.hq = hp; }
  }
  private world() {
    const g = this.g;
    for (const s of g.strikes) { const t = this.fell.get(s) ?? 0; this.fell.set(s, s.t || 1e-6); if (s.kind === 'nuke' && t < NUKE.fall - 1.2 && s.t >= NUKE.fall - 1.2) this.say('fall', 'nukefall', s.x, s.y, { lift: 40 }); else if (s.kind === 'mac' && !t) this.say('fall', 'nukefall', s.x, s.y, { lift: 40, rate: 1.4, k: 0.9 }); }
    const c = g.craters.list, id = c.length ? c[c.length - 1].id : 0; if (this.crater >= 0 && id > this.crater) { const q = c[c.length - 1]; this.later.push({ at: g.time + 0.16, n: 'earth', e: null, x: q.x, y: q.y, o: { lift: 0.5 } }); } this.crater = id;
  }
  // ------------------------------------------------------------------ what keeps going
  private running(ear: Ear): LoopAt[] {
    const g = this.g, out: LoopAt[] = [], R = ear.r * 2.2, add = (key: string, id: string, x: number, y: number, lift: number, k: number, rate: number) => { const n = motorVoice(id); if (n && Math.hypot(x - ear.x, y - ear.y) < R) out.push({ key, n, x, y, lift, k, rate }); };
    for (const u of g.units) if (u.alive && u.data.vehicle && u.dropT <= 0 && !(ear.fp && u.manual?.pid === g.localPid)) { const go = u.moving; add('u' + u.uid, u.data.id, u.x, u.y, u.data.flies ? FLIGHT.m : 1.2, u.data.flies || go ? 1 : 0.35, u.data.flies ? (go ? 1.06 : 1) : go ? 1.1 : 0.72); }
    for (const t of g.towers) if (t.alive && t.moveTo && !(ear.fp && t.manual?.pid === g.localPid)) add('t' + t.uid, t.data.id, t.x, t.y, 1.2, 1, 1);
    for (const list of [g.enemies, g.allies]) for (const e of list) if (e.alive && (e.data.ship || e.data.boss) && motorVoice(e.data.id)) add('e' + e.uid, e.data.id, e.x, e.y, this.lift(e), 1, e.data.id === 'moab' ? 1.12 : 1);
    const hives = new Map<Tower, number>(); for (const p of g.projectiles) if (p.alive && p.waiting && p.o.hive) hives.set(p.o.hive, (hives.get(p.o.hive) ?? 0) + 1);
    for (const [t, n] of hives) if (Math.hypot(t.x - ear.x, t.y - ear.y) < ear.r) out.push({ key: 'b' + t.uid, n: 'l_swarm', x: t.x, y: t.y, lift: 2, k: Math.min(1, 0.35 + n * 0.07), rate: 1 });
    return out;
  }
}
