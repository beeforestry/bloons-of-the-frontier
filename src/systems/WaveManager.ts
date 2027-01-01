// WAVE MANAGER: builds a spawn timeline per wave, spawns on schedule, detects
// wave clear (pays wave + farm bonuses) and victory after the last wave.
// Runs a difficulty-sized wave list (hand-authored 1-20, procedural after, boss
// finale) and, after victory, endless FREEPLAY with ever-scaling procedural waves.
import { CHUPA } from '../game/chupa';
import { LEVI, leviK, weaken } from '../game/leviathan';
import type { WaveData } from '../core/types';
import type { Game } from '../game/Game';
import { procWave } from '../data/waves';
import { planWave, waveScale, type WavePlan } from './WavePreview';
import { ENEMIES } from '../data/enemies';
import { carryRound } from '../data/daycycle';

export class WaveManager {
  index = 0; // waves completed / index of next wave
  active = false;
  auto = false;
  /** BTD6-style endless mode after victory. */
  freeplay = false;
  private t = 0;
  private queue: { t: number; id: string; lane: number }[] = [];
  hpMul = 1;
  /** Per-map enemy HP ease (tighter / longer-lane maps are a touch more forgiving). */
  mapEase = 1;
  /** t106: Capa-4 power offset (BOOST_HP of the difficulty). */
  boostHp = 0;
  /** Map id used by planWave (Cabras-only 16–21 tweaks). */
  mapId = '';
  constructor(readonly waves: WaveData[], readonly diffHp = 1, readonly diffCount = 1, readonly diffLate = 1) {}
  get total() { return this.waves.length; }
  get current() { return this.active ? this.index + 1 : this.index; }
  get remainingToSpawn() { return this.remoteLeft >= 0 ? this.remoteLeft : this.queue.length; }
  /** Co-op client mirror: the host's spawn-queue length (-1 = this sim owns the queue). */
  remoteLeft = -1;
  /** Wave data for 0-based index i (procedural in freeplay). */
  wave(i: number): WaveData | undefined { return this.waves[i] ?? (this.freeplay ? procWave(i + 1) : undefined); }
  get next(): WaveData | undefined { return this.wave(this.index); }
  /** Pending spawn ids (wave preview for the active wave). */
  pending() { return this.queue.map((q) => q.id); }
  /** Lane-accurate pending queue (for Threat Brief / tests). */
  pendingSpawns() { return this.queue.map((q) => ({ id: q.id, lane: q.lane, t: q.t })); }

  /** Same spawn plan start() will (or did) use. `index` is 0-based. */
  plan(g: Game, index = this.index): WavePlan | null {
    const w = this.wave(index);
    if (!w) return null;
    return planWave({
      mapId: this.mapId, index, wave: w, lanes: Math.max(1, g.paths.length),
      diffHp: this.diffHp, diffCount: this.diffCount, diffLate: this.diffLate,
      mapEase: this.mapEase, boostHp: this.boostHp,
    });
  }

  /** Seconds since the current wave started. */
  get elapsed() { return this.t; }
  /** Share of the current wave's clear bonus paid for calling the next wave early. */
  static readonly EARLY_CALL = 0.25;
  /** True while the current wave has finished spawning but stragglers are still alive,
   *  and another scripted / freeplay wave follows (the finale can't be skipped). */
  get canCallEarly(): boolean {
    return this.active && !this.remainingToSpawn && (this.freeplay || this.index + 1 < this.waves.length);
  }
  /** Cash the early call would pay right now (0 when it isn't available). */
  earlyBonus(g: Game): number {
    if (!this.canCallEarly) return 0;
    const w = this.wave(this.index);
    return w ? Math.round(w.bonus * g.waveBonusMul() * WaveManager.EARLY_CALL) : 0;
  }

  private mobCarry = { v: 0 }; private bossCarry = { v: 0 }; private bossTurn = 0;
  /** GMMG-48: the wave as the hour wants it. Regular mobs are scaled by the day's mob multiplier (1.4x by day, 0.8x at night);
   *  bosses by the boss multiplier (0.6x by day: a lone boss sits a wave out now and then, 2x at night: a second boss joins). Boss health is untouched. */
  private dayMix(g: Game) {
    const m = g.dayMix, lanes = Math.max(1, g.paths.length), isBoss = (id: string) => !!(ENEMIES[id]?.boss || ENEMIES[id]?.bossKit);
    const out: { t: number; id: string; lane: number }[] = [];
    const mobs = this.queue.filter((q) => !isBoss(q.id)), bosses = this.queue.filter((q) => isBoss(q.id) && q.id !== LEVI.id), last = this.queue.filter((q) => q.id === LEVI.id); // t258: the giant comes exactly when it is planned
    if (mobs.length) {
      const want = Math.max(1, carryRound(mobs.length * m.mob, this.mobCarry));
      for (let i = 0; i < want; i++) { const src = mobs[Math.floor((i * mobs.length) / want) % mobs.length]; const t = want > mobs.length ? src.t + ((i % 2) ? 0.35 : 0) : src.t; out.push({ t, id: src.id, lane: want > mobs.length ? (src.lane + (i >= mobs.length ? 1 : 0)) % lanes : src.lane }); }
    }
    if (bosses.length) {
      let want = carryRound(bosses.length * m.boss, this.bossCarry);
      if (m.boss < 1 && bosses.length === 1 && want === 0) { want = 0; } // a lone boss sits this one out by day
      want = Math.min(want, bosses.length * 2 + 1);
      for (let i = 0; i < want; i++) { const src = bosses[i % bosses.length]; out.push({ t: src.t + (i >= bosses.length ? 6 : 0), id: src.id, lane: (src.lane + (i >= bosses.length ? 1 : 0)) % lanes }); }
    } else if (!last.length && m.boss > 1.5 && this.index >= 9 && ++this.bossTurn % 2 === 0) {
      // deep night, later waves: now and then a boss walks in with the wave
      const rota = ['boss_scarab', 'boss_zeppelin', 'boss_dreadnought', 'boss_dragon'];
      out.push({ t: 8, id: rota[this.index % rota.length], lane: 0 });
    }
    const hunters = m.n > CHUPA.dark && !g.versus && this.index >= 6 ? 1 + +(this.index >= 11) + +(this.index >= 19) + +(this.index >= 34) : 0; // t289: after dark, from wave 7 on
    for (let i = 0; i < hunters; i++) out.push({ t: 5 + i * 6, id: CHUPA.id, lane: (this.index + i) % lanes }); if (hunters) g.toast(hunters > 1 ? '🩸 Chupacabras are hunting tonight: keep your troops together' : '🩸 A Chupacabra is hunting tonight: keep your troops together', '#ffb0a0');
    out.push(...last); out.sort((a, b) => a.t - b.t);
    this.queue = out;
  }

  /** GMMG-48 test hook: the spawn queue of the wave under way. */
  testQueue() { return this.queue.map((q) => ({ id: q.id, boss: !!(ENEMIES[q.id]?.boss || ENEMIES[q.id]?.bossKit) })); }

  start(g: Game): boolean {
    // Calling early: close out the wave in progress (normal clear bonus + an early bonus),
    // then send the next one while the last enemies are still on the road.
    if (this.canCallEarly && g.state === 'playing' && this.plan(g, this.index + 1)) {
      const early = this.earlyBonus(g);
      this.finish(g, `Called early! +${early} bonus`);
      g.res.add(early);
      g.stats.earlyCalls++;
    }
    const planned = this.plan(g);
    if (this.active || !planned || g.state !== 'playing') return false;
    this.queue = planned.queue.map((q) => ({ t: q.t, id: q.id, lane: q.lane }));
    this.dayMix(g); // GMMG-48: more mobs by day, more bosses toward night
    this.hpMul = planned.hpMul;
    this.t = 0;
    this.active = true;
    g.onWaveStart();
    g.bus.emit('wave', { wave: this.index + 1, total: this.total, active: true });
    g.bus.emit('toast', { text: `${this.freeplay ? 'Freeplay wave' : 'Wave'} ${this.index + 1} incoming!${planned.boss ? ' ⚠ BOSS WAVE' : ''}`, color: planned.boss ? '#ff6b6b' : undefined });
    if (planned.boss) g.sfx('boss');
    return true;
  }
  /** Debug / test: jump straight to wave n (1-based) without playing the ones before. */
  skipTo(n: number) { if (!this.active) this.index = Math.max(0, n - 1); }

  update(g: Game, dt: number) {
    if (!this.active) {
      if (this.auto && g.state === 'playing') this.start(g);
      return;
    }
    this.t += dt;
    while (this.queue.length && this.queue[0].t <= this.t) { const q = this.queue.shift()!; const e = g.spawnEnemy(q.id, 0, 0, q.lane, this.hpMul); if (q.id === LEVI.id && !this.freeplay) weaken(e, leviK(this.total)); }
    if (!this.queue.length && !g.enemies.some((e) => e.alive)) this.finish(g);
  }
  /** Close out the active wave: clear bonus, wave-end income, contract reset, events. */
  private finish(g: Game, extra = '') {
    const w = this.wave(this.index)!;
    const bonus = Math.round(w.bonus * g.waveBonusMul());
    this.active = false;
    this.index++;
    g.res.add(bonus);
    g.onWaveEnd();
    g.onWaveContractClear();
    g.picks.waveDone(this.index, this.index >= this.waves.length && !this.freeplay); // t268: before the save that the next line sets off
    g.bus.emit('wave', { wave: this.index, total: this.total, active: false });
    g.bus.emit('toast', { text: `Wave ${this.index} cleared! +${bonus}${extra ? ` · ${extra}` : ''}` });
    if (this.index >= this.waves.length && !this.freeplay) g.win();
  }
}

export { waveScale };
