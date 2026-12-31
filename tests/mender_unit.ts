// t265, without a browser: the Mender Beetle in every mode. npx tsx tests/mender_unit.ts      other dice: SEED=2
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { MEND } from '../src/game/mender';
import { resolveMap } from '../src/data/maps';
import { buildWaves, procWave } from '../src/data/waves';
import { CARDS, Versus } from '../src/net/Versus';
import { Overrun } from '../src/overrun/Overrun';
import type { Enemy } from '../src/entities/Enemy';
let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const run = (g: Game, s: number, each?: () => void) => { for (let t = 0; t < s; t += 1 / 30) { g.update(1 / 30); each?.(); } };
const hit = (g: Game, e: Enemy, n: number) => e.takeDamage(g, n, 'magic', { x: e.x - 50, y: e.y }, { ap: true, antiAir: true });
for (const map of ['morro', 'tropical']) {
  console.log(map); const M = resolveMap(map), at = 600, fix = (es: Enemy[]) => () => { for (const e of es) if (e.alive) { e.progress = at; e.speedK = 0; } };
  { // lanes: hurt bugs get a share back, whole ones nothing; the wind-up comes first; two Menders do not add up; neither heals itself or the other
    const g = new Game(M), m = g.spawnEnemy('mender', at), n = g.spawnEnemy('mender', at), a = g.spawnEnemy('charger', at), b = g.spawnEnemy('ironback', at), far = g.spawnEnemy('charger', at + 400), all = [m, n, a, b]; far.speedK = 0; fix(all)();
    run(g, 4, fix(all)); assert.equal(g.menders.stats.pulses, 0, 'nobody hurt, no pulse'); a.hp = 30; m.hp = n.hp = 40; far.hp = 30; let wound = 0; for (let i = 0; i < 90 && !g.menders.stats.pulses; i++) { g.update(1 / 30); fix(all)(); if (m.mending || n.mending) wound++; }
    assert(wound > 18 && wound < 27, `${wound} frames of warning`); assert.equal(Math.round(a.hp * 10) / 10, 30 + 90 * MEND.share); assert.equal(g.menders.pulses[0].hits.length, 1); run(g, 0.4, fix(all)); assert(a.hp < 30 + 90 * MEND.share + 0.1, 'one heal, not two');
    run(g, 16, fix(all)); assert(a.hp > 75, `charger back at ${a.hp}`); assert.equal(m.hp, 40); assert.equal(n.hp, 40); assert.equal(far.hp, 30, 'out of reach'); assert(b.hp <= b.maxHp && a.hp <= a.maxHp); 
    const per = (a.hp - 40.8) / 16; assert(per < 90 * MEND.share / MEND.every * 1.2, `${per.toFixed(1)} a second with two of them`); m.stunT = 5; n.alive = false; a.hp = 30; const p = g.menders.stats.pulses; run(g, 4, fix(all)); assert.equal(g.menders.stats.pulses, p, 'stunned: no healing');
  }
  { // a boss gets little
    const g = new Game(M), m = g.spawnEnemy('mender', at), t = g.spawnEnemy('bile_titan', at); fix([m, t])(); t.hp = 100; run(g, 3.6, fix([m, t])); const n = g.menders.stats.pulses; assert(n >= 1); assert(Math.abs(t.hp - 100 - n * t.maxHp * MEND.boss) < 0.5, `titan +${(t.hp - 100).toFixed(1)}`);
  }
  { // balloons: a lost layer grows back, no higher than it was, and pays nothing twice; what two came out of does not close again
    const g = new Game(M), m = g.spawnEnemy('mender', at), p = g.spawnEnemy('pink', at), l = g.spawnEnemy('lead', at); fix([m, p, l])(); hit(g, p, 5); assert.equal(p.data.id, 'yellow'); hit(g, p, 4); assert.equal(p.data.id, 'green'); const paid = g.res.credits, kills = g.stats.kills; hit(g, l, 6); assert.equal(l.data.id, 'pink'); assert(!l.canRegrow); const paid2 = g.res.credits, kills2 = g.stats.kills; assert(paid2 > paid && kills2 > kills); const pinks = g.enemies.filter((e) => e.alive && e.data.id === 'pink');
    run(g, 9.5, () => { fix([m, p])(); for (const e of pinks) if (e.alive) e.progress = Math.min(e.progress, at); }); assert.equal(p.data.id, 'pink', 'whole again'); assert(!p.canRegrow); run(g, 7, fix([m, p])); assert.equal(p.data.id, 'pink'); assert.equal(l.data.id, 'pink');
    const c0 = g.res.credits, k0 = g.stats.kills; hit(g, p, 5); hit(g, p, 4); assert.equal(p.data.id, 'green'); assert.equal(g.res.credits, c0, 'no money for the same layers again'); assert.equal(g.stats.kills, k0); hit(g, p, 3); assert(g.res.credits > c0 && g.stats.kills === k0 + 1, 'the next one is new'); m.alive = false;
  }
  { // charmed: it heals your side and no longer the hive
    const g = new Game(M), m = g.spawnEnemy('mender', at), a = g.spawnEnemy('charger', at + 40); a.speedK = 0; g.hypnotize(m, null as never, 1, 1); assert(m.ally); const u = { alive: true, garrison: null, dropT: 0, x: m.x, y: m.y, health: { hp: 50, max: 100, heal(n: number) { this.hp += n; } } }; const units = g.units; const pat = (g.menders as unknown as { patients(e: Enemy): unknown[] }); g.units = [u as never]; assert.deepEqual(pat.patients(m), [u]); a.hp = 10; assert(!pat.patients(m).includes(a)); g.units = units;
  }
  { // Versus
    const g = new Game(M), vs = new Versus(300, 0, 1); g.versus = vs as never; vs.s.te = 100; assert(CARDS.some((c) => c.id === 'mender')); assert.equal(vs.playCard(g, 'mender', 1), null); run(g, 3); assert.equal(g.enemies.filter((e) => e.data.id === 'mender').length, 1, 'the card sends one');
  }
  { // a guest: it draws the pulse and changes nobody's health
    const g = new Game(M); g.net = 'client' as never; g.syncing = true; const m = g.spawnEnemy('mender', at), a = g.spawnEnemy('charger', at); g.syncing = false; a.hp = 30; fix([m, a])(); run(g, 5, fix([m, a])); assert(g.menders.stats.pulses > 0 && g.menders.stats.healed === 0); assert.equal(a.hp, 30);
  }
  for (const hiveRounds of [false, true]) { // survival and Hive Rounds: health for guns, it hangs back while it has company, bites when alone; it comes by itself
    const g = new Game(M); g.mode = 'overrun' as never; const ov = new Overrun(g, { minutes: hiveRounds ? 0 : 10, hiveRounds, bots: 0, humans: [0], localPid: 0 }); assert.equal(ov.action(0, 'pick', { id: 'marine' }), ''); ov.pack = { update() {}, heading: () => null, size: 0, steered: 0 } as never; ov.noSpawn = true; run(g, 1); const u = ov.me!.unit!; for (const e of [...ov.mobs]) { e.alive = false; ov.mobs.delete(e); } g.enemies.length = 0;
    const keep = () => { for (const q of g.units) { q.health.hp = q.health.max; q.cooldown = 9; } }, S = g.map.mpp!, d = (e: Enemy) => Math.hypot(e.x - u.x, e.y - u.y) * S, spot = (k: number) => ov.landNear({ x: u.x + k / S, y: u.y });
    const m = ov.spawnMob('mender', spot(26), 1), c = ov.spawnMob('charger', spot(22), 1); assert.equal(m.maxHp, 260); let near = 99, pulses = 0; c.hp = c.maxHp * 0.3; for (let i = 0; i < 30 * 14; i++) { keep(); g.update(1 / 30); near = Math.min(near, d(m)); c.alive = true; if (c.hp > c.maxHp * 0.9) c.hp = c.maxHp * 0.3; pulses = g.menders.stats.pulses; }
    assert(pulses >= 2, `${pulses} pulses`); assert(near > MEND.holdM - 5, `it came as near as ${near.toFixed(1)} m`); c.alive = false; ov.mobs.delete(c); g.enemies = g.enemies.filter((e) => e !== c); let close = 99; for (let i = 0; i < 30 * 25 && close > 3; i++) { keep(); g.update(1 / 30); close = Math.min(close, d(m)); } assert(close < 3.5, `alone it comes in (${close.toFixed(1)} m)`);
    console.log(`  ${hiveRounds ? 'hive rounds' : 'survival'}: ${pulses} pulses, kept ${near.toFixed(0)} m away, alone ${close.toFixed(1)} m`);
  }
}
{ // waves: it comes from wave 6 on, in the hand-made ones and in the endless ones
  const W = buildWaves(20), has = W.map((w, i) => (w.groups.some((q) => q.enemy === 'mender') ? i + 1 : 0)).filter(Boolean); assert.equal(has[0], 6); console.log('  waves with one:', has.join()); assert(procWave(24).groups.some((q) => q.enemy === 'mender'));
}
console.log('mender: ok');
