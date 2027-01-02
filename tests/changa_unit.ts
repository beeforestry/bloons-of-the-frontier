// t300, without a browser: the Changa in every mode. npx tsx tests/changa_unit.ts      other dice: SEED=2
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { buried, DIG } from '../src/game/digger';
import { resolveMap } from '../src/data/maps';
import { buildWaves, procWave } from '../src/data/waves';
import { CARDS, Versus } from '../src/net/Versus';
import { Overrun } from '../src/overrun/Overrun';
import { readFileSync } from 'node:fs';
import { BODY } from '../src/game/limbs';
import { BUG_FALL } from '../src/game/bugFall';
import type { Enemy } from '../src/entities/Enemy';
let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const run = (g: Game, s: number, each?: () => void) => { for (let t = 0; t < s; t += 1 / 30) { g.update(1 / 30); each?.(); } };
const until = (g: Game, s: number, ok: () => boolean, each?: () => void) => { for (let t = 0; t < s; t += 1 / 30) { if (ok()) return t; g.update(1 / 30); each?.(); } return ok() ? s : -1; };
const hit = (g: Game, e: Enemy, n: number, type = 'bullet') => e.takeDamage(g, n, type as never, { x: e.x - 50, y: e.y }, { ap: true, antiAir: true });
type Obst = { x: number; y: number; alive: boolean };
for (const map of ['morro', 'tropical']) {
  console.log(map); const M = resolveMap(map);
  /** somebody who stands beside the road, `ahead` px further on than the Changa */
  const post = (g: Game, e: Enemy, ahead: number, side = 20) => { const P = e.route ?? g.paths[e.lane] ?? g.path, p = P.at(e.progress + ahead), q = P.at(e.progress + ahead + 4), a = Math.atan2(q.y - p.y, q.x - p.x); return { x: p.x - Math.sin(a) * side, y: p.y + Math.cos(a) * side }; };
  /** a tower near the road ahead of it that never shoots, so that only the digging counts */
  const tower = (g: Game, e: Enemy, ahead = 120) => { g.res.load({ credits: 1e6, orbs: 99, scrap: 999 } as never); for (let k = ahead; k < ahead + 400; k += 12) for (const side of [44, -44, 60, -60, 80, -80]) { const c = g.placementSpot('dart_monkey', post(g, e, k, side)), q = post(g, e, k, 0); if (!c || Math.hypot((c as never as Obst).x - q.x, (c as never as Obst).y - q.y) > 100) continue; const t = g.placeTower('dart_monkey', c); if (t) { t.update = () => {}; return t; } } throw new Error('no room for a tower'); };
  { // lanes: it walks on past nobody; with a tower ahead it digs in, cannot be hurt down there, and comes up behind it
    const g = new Game(M), e = g.spawnEnemy('changa', 500); run(g, 3); assert.equal(g.diggers.stats.dives, 0, 'nothing to go under, no hole'); const t = tower(g, e);
    const took = until(g, 12, () => !!e.dig); assert(took >= 0, 'it digs in'); assert.equal(e.dig!.s, 'dive'); assert(e.targetable, 'it can be shot while it digs'); const P0 = e.progress, hp0 = e.hp; hit(g, e, 10); assert(e.hp < hp0, 'and hurt'); assert(g.diggers.mark(e), 'the place is marked from the start');
    const place = { ...g.diggers.mark(e)! }; assert(until(g, 3, () => buried(e)) >= 0); assert(!e.targetable, 'nobody aims at it'); const h1 = e.hp; hit(g, e, 50); assert.equal(e.hp, h1, 'no shot reaches it'); let cracks = 0, shots = 0; until(g, 12, () => !buried(e), () => { if (e.dig?.s === 'crack') cracks += 1 / 30; if (e.hp < h1) shots++; });
    assert.equal(shots, 0); assert(cracks > DIG.crack - 0.1 && cracks < DIG.crack + 0.1, `${cracks.toFixed(2)} s of cracks`); assert(Math.hypot(e.x - place.x, e.y - place.y) < 14, 'it comes up where the ground was marked'); const gone = e.progress - P0; assert(gone >= DIG.min && gone <= DIG.max + 5, `a tunnel of ${gone.toFixed(0)} px`);
    run(g, 1); assert(!e.dig && e.targetable); const d0 = g.diggers.stats.dives; run(g, DIG.every - 2); assert.equal(g.diggers.stats.dives, d0, 'not again at once'); assert(t.alive); console.log(`  lanes: tunnel ${gone.toFixed(0)} px, ${g.diggers.stats.ups} up`);
  }
  { // an explosion over it throws it out on its back; there it takes more; ice and a stun bring it up as well
    for (const how of ['boom', 'stun'] as const) { const g = new Game(M), e = g.spawnEnemy('changa', 500); tower(g, e); assert(until(g, 12, () => buried(e)) >= 0); run(g, 0.3); const h = e.hp; if (how === 'boom') { hit(g, e, 40, 'explosive'); const got = h - e.hp; assert(got > 12 && got < 30, `half of an explosion: ${got.toFixed(1)} of 40`); } else { e.stunT = 1; run(g, 0.1); } assert.equal(e.dig?.s, 'flung', how); assert(e.targetable); const x = e.x, h2 = e.hp; hit(g, e, 10); const soft = h2 - e.hp; assert(soft > 12, `on its back a hit of 10 takes ${soft.toFixed(1)}`); run(g, 1); assert(Math.hypot(e.x - x, 0) < 3, 'it lies there'); run(g, 3); assert(!e.dig, 'and gets up'); }
  }
  { // two thousand of an explosion kill it down there like any other, and its heaps go by themselves
    const g = new Game(M), e = g.spawnEnemy('changa', 500); tower(g, e); until(g, 12, () => buried(e)); run(g, 0.5); assert(g.diggers.heaps.length > 3); hit(g, e, 2000, 'explosive'); assert(!e.alive); run(g, DIG.last + 1); assert.equal(g.diggers.heaps.length, 0);
  }
  { // many of them at once: the list of heaps stays short, and every one reaches the end or the gate
    const g = new Game(M); for (let i = 0; i < 24; i++) g.spawnEnemy('changa', 200 + i * 60); for (let i = 0; i < 6; i++) tower(g, g.enemies[i * 3], 260); let most = 0, t0 = performance.now(); run(g, 40, () => { most = Math.max(most, g.diggers.heaps.length); }); assert(most <= DIG.heaps); console.log(`  24 at once: ${g.diggers.stats.dives} dives, at most ${most} heaps, ${((performance.now() - t0) / 1200).toFixed(2)} ms a step`); for (const e of g.enemies) assert(Number.isFinite(e.x + e.y + e.progress));
  }
  { // Versus
    const g = new Game(M), vs = new Versus(300, 0, 1); g.versus = vs as never; vs.s.te = 100; assert(CARDS.some((c) => c.id === 'changa')); assert.equal(vs.playCard(g, 'changa', 1), null); run(g, 3); assert.equal(g.enemies.filter((e) => e.data.id === 'changa').length, 2);
  }
  { // charmed: it fights for you and stays above the ground
    const g = new Game(M), e = g.spawnEnemy('changa', 600); g.hypnotize(e, null as never, 1, 1); assert(e.ally); run(g, 6); assert(!e.dig);
  }
  for (const hiveRounds of [false, true]) { // survival and Hive Rounds: it digs in at some distance, comes under the ground, and breaks through under whoever stands still; who steps off it finds it dazed
    for (const still of [true, false]) {
      const g = new Game(M); g.mode = 'overrun' as never; const ov = new Overrun(g, { minutes: hiveRounds ? 0 : 10, hiveRounds, bots: 0, humans: [0], localPid: 0 }); assert.equal(ov.action(0, 'pick', { id: 'marine' }), ''); ov.pack = { update() {}, heading: () => null } as never; run(g, 0.2); const u = ov.player(0)!.unit!, S = g.map.mpp!;
      for (const e of [...g.enemies]) { e.alive = false; ov.mobs.delete(e); } g.enemies = []; const m = ov.spawnMob('changa', ov.landNear({ x: u.x + 20 / S, y: u.y }), 1); let spot: { x: number; y: number } | null = null, low = 0, lost = 0, hp = u.health.max, seen = new Set<string>(); const keep = () => { u.cooldown = 9; for (const q of [...g.enemies]) if (q !== m) { q.alive = false; ov.mobs.delete(q); } g.enemies = g.enemies.filter((q) => q === m); };
      u.safeUntil = 0; u.health.hp = hp; for (let i = 0; i < 30 * 22 && !seen.has(still ? 'up' : 'miss'); i++) { keep(); g.update(1 / 30); if (spot) { u.x = spot.x; u.y = spot.y; } if (m.dig) seen.add(m.dig.s); if (buried(m)) low += 1 / 30; lost = Math.max(lost, hp - u.health.hp); u.health.hp = hp; if (!still && m.dig?.s === 'crack' && m.dig.t < 0.05) { const a = Math.atan2(u.y - m.y, u.x - m.x); for (let k = 0; k < 12; k++) { const q = { x: m.dig.tx + Math.cos(a + k * 0.55) * 4.5 / S, y: m.dig.ty + Math.sin(a + k * 0.55) * 4.5 / S }, l = ov.landNear(q); if (Math.hypot(l.x - m.dig.tx, l.y - m.dig.ty) * S > 3.5) { spot = l; break; } } }}
      assert(seen.has('dive') && seen.has('crack'), [...seen].join()); assert(low > 0.9 && low < DIG.tire + 2, `${low.toFixed(1)} s below`);
      if (still) { assert(lost >= DIG.survivor * 0.9, `it takes ${lost.toFixed(0)}`); } else { assert(seen.has('miss'), 'who steps off leaves it dazed: ' + [...seen].join()); assert(lost < 1, `and is not hurt (${lost.toFixed(0)})`); }
      if (!still) assert.equal(m.dig?.s, 'miss'); console.log(`  ${hiveRounds ? 'hive rounds' : 'survival'}, ${still ? 'standing still' : 'stepping off'}: ${low.toFixed(1)} s below, lost ${lost.toFixed(0)}`);
    }
  }
  { // a guest: told by the host where and when, it shows the same and hurts nobody
    const H = new Game(M), G = new Game(M); G.net = 'client' as never; G.syncing = true; const h = H.spawnEnemy('changa', 500), q = G.spawnEnemy('changa', 500); G.syncing = false; tower(H, h);
    let told = 0; H.netHook.onDig = (e) => { told++; const d = e.dig; G.diggers.heard(q, d ? d.s : '', d ? [d.a, d.dur, e.x, e.y, d.tx, d.ty, d.to, e.progress] : [0, 0, e.x, e.y, 0, 0, 0, e.progress]); }; let far = 0, apart = 0, n = 0; for (let i = 0; i < 30 * 9; i++) { H.update(1 / 30); G.update(1 / 30); n++; if (h.dig?.s !== q.dig?.s) apart++; far = Math.max(far, Math.hypot(h.x - q.x, h.y - q.y)); } assert(told >= 4, `${told} messages`); assert(apart / n < 0.06, `${apart} of ${n} steps apart`); assert(far < 40, `${far.toFixed(0)} px apart`); console.log(`  a guest: ${told} messages, at most ${far.toFixed(0)} px off`);
  }
}
{ // it comes by itself
  const W = buildWaves(20), has = W.map((w, i) => (w.groups.some((q) => q.enemy === 'changa') ? i + 1 : 0)).filter(Boolean); assert.equal(has[0], 7); console.log('waves with one:', has.join()); assert(procWave(27).groups.some((q) => q.enemy === 'changa')); assert(/'changa'\],/.test(readFileSync('src/overrun/Rounds.ts', 'utf8')));
  assert(BODY.changa && BUG_FALL.changa);
}
console.log('changa: ok');
