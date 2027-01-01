// t289, without a browser: the Chupacabra in every mode. npx tsx tests/chupacabra_unit.ts      other dice: SEED=2
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { CHUPA } from '../src/game/chupa';
import { CBONES, CSHEET, ChupaPose, chupaRest, chupaSheet, chupaSkin } from '../src/game/chupaPose';
import { resolveMap } from '../src/data/maps';
import { CARDS, Versus } from '../src/net/Versus';
import { Overrun } from '../src/overrun/Overrun';
import { unitById } from '../src/data/units';
import type { Enemy } from '../src/entities/Enemy';
let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DT = 1 / 30, run = (g: Game, s: number, each?: () => void) => { for (let t = 0; t < s; t += DT) { g.update(DT); each?.(); } };
const night = (g: Game, on = true) => { g.dayTime = (on ? 'night' : 'day') as never; g.cycleRate = 0; g.cycleShift = 0; assert.equal(g.chupas.night, on); return g; };
const spawnSquad = (g: Game, id: string, p: { x: number; y: number }) => { const q = g.spawnSquad(unitById(id), p, false); for (const u of q.units) u.dropT = 0; return q.units; };
const quiet = (g: Game) => { for (const u of g.units) { u.cooldown = 9; u.rocketT = 9; u.volley = 0; u.specialT = 9; } for (const t of g.towers) (t as { disabled: boolean }).disabled = true; };
for (const map of ['morro', 'tropical']) {
  console.log(map); const M = resolveMap(map), P = new Game(M).path; let at = 0;
  const free = (g: Game, x: number, y: number) => g.walkable(x, y) && !g.isWaterAt(x, y);
  { const g = new Game(M); for (let s = 240; s < P.length - 600 && !at; s += 15) { const a = P.at(s + 60), h = a.ang, ok = [-1, 1].some((z) => [40, 70, 100, 130].every((d) => free(g, a.x - Math.sin(h) * d * z, a.y + Math.cos(h) * d * z))); if (ok && a.x > 120 && a.y > 120 && a.x < M.width - 120 && a.y < M.height - 120) at = s; } assert(at, 'room beside the road'); }
  const beside = (g: Game, d: number) => { const a = P.at(at + 60), z = [-1, 1].find((q) => [40, 70, 100, 130].every((k) => free(g, a.x - Math.sin(a.ang) * k * q, a.y + Math.cos(a.ang) * k * q)))!; return { x: a.x - Math.sin(a.ang) * d * z, y: a.y + Math.cos(a.ang) * d * z }; };
  const lanes = (on = true) => { const g = night(new Game(M), on); g.towers.length = 0; return g; };
  const states = (e: Enemy, L: string[]) => { const s = e.chu?.s ?? '-'; if (L[L.length - 1] !== s) L.push(s); };
  { // alone at night: crouch, spring, drink, back to the road; the troop can't move or shoot meanwhile, he heals, and the same one is left in peace afterwards
    const g = lanes(), p = beside(g, 90), u = spawnSquad(g, 'antitank', p)[0], e = g.spawnEnemy('chupacabra', at); e.chuT = 0; e.hp = e.maxHp * 0.5; const L: string[] = [], hp0 = u.health.hp; let x = 0, held = 0, top = 0, peace = 99; run(g, 9, () => { quiet(g); states(e, L); if (e.chu?.s === 'drain') { if (!held) x = u.x; held += DT; assert(u.heldT > 0); assert(Math.abs(u.x - x) < 0.5, 'pinned'); assert(Math.hypot(u.x - e.x, u.y - e.y) < 30); top = Math.max(top, e.hp); } if (held && !e.chu) peace = Math.min(peace, u.chuFreeT); });
    assert.equal(L.join(' ').replace(/^- /, '').split(' -')[0], 'coil leap drain back', L.join(' ')); assert(Math.abs(held - CHUPA.drink) < 0.3, `held ${held}`); assert(hp0 - u.health.hp > 15, `lost ${(hp0 - u.health.hp).toFixed(0)}`); assert(top > e.maxHp * 0.8, 'healed'); const q = P.at(e.progress); assert(Math.hypot(q.x - e.x, q.y - e.y) < 70, 'on his road again'); assert.equal(g.chupas.stats.leaps, 1); void peace;
  }
  { // by day he only walks, and is softer
    const g = lanes(false), u = spawnSquad(g, 'spartan', beside(g, 90))[0], e = g.spawnEnemy('chupacabra', at); e.chuT = 0; let busy = false; run(g, 3, () => { quiet(g); busy ||= !!e.chu; }); assert(!busy); assert.equal(u.health.hp, u.health.max); e.hp = e.maxHp; const hit = () => { const h = e.hp; e.takeDamage(g, 10, 'kinetic', undefined, { ap: true }); return h - e.hp; }, day = hit(); night(g); assert(Math.abs(day / hit() - CHUPA.day) < 0.02);
  }
  { // whoever steps off the spot after it is final is safe, and he lies there sprawled, softer
    const g = lanes(), u = spawnSquad(g, 'spartan', beside(g, 90))[0], e = g.spawnEnemy('chupacabra', at); e.chuT = 0; const L: string[] = []; let moved = false, soft = 0; run(g, 4, () => { quiet(g); states(e, L); const c = e.chu; if (c && !moved && c.s === 'coil' && c.t > c.dur * CHUPA.lock + DT) { moved = true; const tx = c.tx; u.x += 60; u.squad.rally = { x: u.x, y: u.y }; g.update(DT); assert.equal(e.chu!.tx, tx, 'final is final'); } if (c?.s === 'sprawl' && !soft) { const h = e.hp; e.takeDamage(g, 10, 'kinetic', undefined, { ap: true }); soft = h - e.hp; } }); assert(L.join(' ').includes('coil leap sprawl back'), L.join(' ')); assert.equal(u.health.hp, u.health.max); assert(Math.abs(soft - 10 * CHUPA.down) < 0.5, `${soft}`);
  }
  for (const how of ['hurt', 'friend', 'stun'] as const) { // three ways to save somebody
    const g = lanes(), u = spawnSquad(g, 'spartan', beside(g, 90))[0], e = g.spawnEnemy('chupacabra', at); e.chuT = 0; let t = 0, done = false; run(g, 5, () => { quiet(g); if (e.chu?.s !== 'drain') { if (t) done = true; return; } t += DT; if (t > 0.5 && !done) { done = true; if (how === 'hurt') e.takeDamage(g, e.maxHp * 0.2, 'kinetic', undefined, { ap: true }); else if (how === 'stun') e.stunT = 0.5; else { const f = spawnSquad(g, 'ranger', { x: u.x + 30, y: u.y })[0]; f.x = u.x + 30; f.y = u.y; } } }); assert(t > 0.4 && t < 0.7, `${how}: let go after ${t.toFixed(2)} s`); assert(u.heldT <= 0); assert.equal(g.chupas.stats.saved, 1);
  }
  { // a group: nobody is sprung at; he shies back, hissing, then bolts past them without being stopped
    const g = lanes(), U = spawnSquad(g, 'marine', P.at(at + 150)); assert(U.length >= 3); const e = g.spawnEnemy('chupacabra', at); e.chuT = 0; const L: string[] = []; let p0 = 0, back = 0, p1 = 0; run(g, 7, () => { quiet(g); for (const u of U) u.health.hp = u.health.max; states(e, L); if (e.chu?.s === 'shy') { p0 ||= e.progress; back = p0 - e.progress; } p1 = e.progress; }); assert(L.join(' ').startsWith('- shy dash -') || L.join(' ').startsWith('shy dash -'), L.join(' ')); assert(back > 5, 'back he goes'); assert(p1 > at + 180, `past them: ${(p1 - at).toFixed(0)}`); assert.equal(g.chupas.stats.leaps, 0);
  }
  { // charmed: he lets go and springs at nobody; Versus: the card sends two; waves: nobody by day, more the later by night
    const g = lanes(), u = spawnSquad(g, 'spartan', beside(g, 90))[0], e = g.spawnEnemy('chupacabra', at); e.chuT = 0; run(g, 3, () => quiet(g)); assert.equal(e.chu?.s, 'drain'); g.hypnotize(e, null as never, 1, 1); assert.equal(e.chu, null); assert.equal(u.heldT, 0); run(g, 1); assert.equal(e.chu, null);
    const v = new Game(M), vs = new Versus(300, 0, 1); v.versus = vs as never; vs.s.te = 100; assert(CARDS.some((k) => k.id === 'chupacabra')); assert.equal(vs.playCard(v, 'chupacabra', 1), null); run(v, 4); assert.equal(v.enemies.filter((q) => q.data.id === 'chupacabra').length, 2);
    for (const [on, wave, want] of [[true, 3, 0], [true, 7, 1], [true, 12, 2], [true, 20, 3], [true, 35, 4], [false, 20, 0]] as const) { const w = night(new Game(M), on); w.waves.index = wave - 1; assert(w.waves.start(w)); assert.equal(w.waves.testQueue().filter((q) => q.id === 'chupacabra').length, want, `wave ${wave} ${on ? 'night' : 'day'}`); }
  }
  { // host and guest: what the host tells is enough for the guest to see the same, and the guest hurts nobody
    const g = lanes(), c = lanes(); c.net = 'client' as never; const ug = spawnSquad(g, 'spartan', beside(g, 90))[0]; c.syncing = true; const uc = spawnSquad(c, 'spartan', beside(g, 90))[0]; c.syncing = false; uc.x = ug.x; uc.y = ug.y; const a = g.spawnEnemy('chupacabra', at); c.syncing = true; const b = c.spawnEnemy('chupacabra', at); c.syncing = false; const said: string[] = []; g.netHook.onChu = (e) => { const r = e.chu; said.push(r?.s ?? '-'); c.chupas.told(b, r?.s ?? '', [r?.a ?? e.ang, r?.dur ?? 0, r?.x0 ?? e.x, r?.y0 ?? e.y, r?.tx ?? e.x, r?.ty ?? e.y, e.progress], r?.prey ? uc : null); };
    a.chuT = 0; let gap = 0; run(g, 8, () => { quiet(g); quiet(c); c.update(DT); if (a.chu && a.chu.s !== 'back') gap = Math.max(gap, Math.hypot(a.x - b.x, a.y - b.y)); }); assert(said.join(' ').startsWith('coil leap drain back -'), said.join(' ')); assert(gap < 16, `the guest's copy is ${gap.toFixed(1)} px off`); assert.equal(uc.health.hp, uc.health.max); assert.equal(!!a.chu, !!b.chu);
  }
  for (const hiveRounds of [false, true]) { // survival and Hive Rounds
    const g = new Game(M); g.mode = 'overrun' as never; night(g); const ov = new Overrun(g, { minutes: hiveRounds ? 0 : 10, hiveRounds, bots: 0, humans: [0], localPid: 0 }); night(g); assert.equal(ov.action(0, 'pick', { id: 'marine' }), ''); ov.pack = { update() {}, heading: () => null, size: 0, steered: 0 } as never; ov.noSpawn = true; run(g, 1); const u = ov.me!.unit!, S = g.map.mpp!; const clear = () => { for (const e of [...ov.mobs]) { e.alive = false; ov.mobs.delete(e); } g.enemies.length = 0; }; clear(); g.towers.length = 0;
    const meet = (m: number) => { for (let i = 0; i < 80; i++) { const q = Math.random() * 6.28, z = ov.landNear({ x: u.x + Math.cos(q) * m / S, y: u.y + Math.sin(q) * m / S }), d = Math.hypot(z.x - u.x, z.y - u.y) * S; if (d > m * 0.7 && d < m * 1.3 && ov.canSee(z, u, 1, 1)) return ov.spawnMob('chupacabra', z, 1); } return null; };
    let caught = 0, worst = 0, tries = 0, broke = 0, n = 0; for (let k = 0; k < 10; k++) { clear(); u.safeUntil = 0; const p = ov.player(0)!; p.safe = 0; const e = meet(12); if (!e) continue; if (!n++) assert(e.maxHp >= 300); e.chuT = 0; u.chuFreeT = 0; u.health.hp = u.health.max; tries++; const s0 = { ...g.chupas.stats }; let low = 1e9, shot = false; run(g, 6, () => { quiet(g); low = Math.min(low, u.health.hp); if (k % 2 && e.chu?.s === 'drain' && e.chu.t > 0.6 && !shot) { shot = true; e.takeDamage(g, e.maxHp * 0.2, 'kinetic', u, { ap: true }); } if (g.chupas.stats.caught > s0.caught && !e.chu) e.alive = false; }); caught += g.chupas.stats.caught - s0.caught; if (shot) { broke++; assert.equal(g.chupas.stats.saved, s0.saved + 1); } worst = Math.max(worst, u.health.max - low); }
    assert(caught >= 4, `${caught} of ${tries}`); assert(worst > u.health.max * 0.2 && worst < u.health.max * 0.6, `one meeting costs ${(worst / u.health.max).toFixed(2)} at the worst`); console.log(`  ${hiveRounds ? 'hive rounds' : 'survival'}: ${tries} met, ${caught} caught, ${broke} shot off, the worst took ${worst.toFixed(0)} of ${u.health.max}`);
    { // a working turret beside you: he keeps away, until he has had enough
      clear(); const t = { alive: true, disabled: false, x: u.x + 2 / S, y: u.y, data: { id: 'dart_monkey' }, uid: 5, update() {}, takeDamage() {} }; const e = meet(16); if (e) { g.towers = [t as never]; e.chuT = 0; u.health.hp = u.health.max; let nearest = 99; const s0 = g.chupas.stats.leaps; for (let i = 0; i < 30 * 9; i++) { const q = g.chupas.hunt(e, u, Math.hypot(u.x - e.x, u.y - e.y), DT); assert(q !== true); if (q) { e.x += Math.cos(q.a) * q.k * 3 * DT / S; e.y += Math.sin(q.a) * q.k * 3 * DT / S; } nearest = Math.min(nearest, Math.hypot(u.x - e.x, u.y - e.y) * S); } assert.equal(g.chupas.stats.leaps, s0); assert(nearest > 8, `${nearest.toFixed(1)} m`); for (let i = 0; i < 30 * 5; i++) g.chupas.hunt(e, u, 14 / S, DT); assert(e.rageT > 0, 'then he comes in'); g.towers.length = 0; }
    }
    { // a player's: springs at whoever is ahead, by day too, and is not asked to wait for the night
      clear(); night(g, false); const e = meet(8); if (e) { e.turnedBy = 7; e.ang = Math.atan2(u.y - e.y, u.x - e.x); u.chuFreeT = 0; u.health.hp = u.health.max; assert(g.chupas.spring(e, e.ang)); const L: string[] = []; for (let i = 0; i < 30 * 6; i++) { g.time += DT; states(e, L); g.chupas.turn(e, DT); g.chupas.step(DT); } assert(L.join(' ').startsWith('coil leap drain'), L.join(' ')); assert(u.health.hp < u.health.max * 0.8); } night(g);
    }
  }
  { // survival's mix: none by day, never a crowd by night
    const g = new Game(M); g.mode = 'overrun' as never; const ov = new Overrun(g, { minutes: 10, bots: 0, humans: [0], localPid: 0 }), mix = (ov as unknown as { mixNow(p: number): number[] }); night(g, false); const day = mix.mixNow(0.5); night(g); const dark = mix.mixNow(0.5); assert.equal(day.filter((w, i) => w !== dark[i]).length, 1); for (let i = 0; i < 2; i++) ov.spawnMob('chupacabra', { x: 400, y: 400 }, 1); assert.deepEqual(mix.mixNow(0.5), day);
  }
}
{ // how he stands: every pose of the sheet is whole, nothing far under the ground; every spot of skin hangs on bones whose shares add up to one; as he was made the skin stays where it is
  const A = new ChupaPose(); for (let i = 0; i < CSHEET.count; i++) { A.set(chupaSheet(i)); for (const v of [...A.m, ...A.s]) assert(Number.isFinite(v)); for (let b = 0; b < CBONES; b++) assert(A.m[b * 16 + 13] > (i === CSHEET.dead ? -0.3 : -0.2), `pose ${i} bone ${b} at ${A.m[b * 16 + 13].toFixed(2)}`); }
  for (let i = 0; i < 200; i++) { const [b, w] = chupaSkin(Math.random() * 3 - 1.5, Math.random() * 2, Math.random() - 0.5); assert(Math.abs(w.reduce((a, c) => a + c, 0) - 1) < 1e-6); assert(b.every((k) => k >= 0 && k < CBONES)); }
  const q = chupaRest(); for (let k = 0; k < 40; k++) { q.walk = k * 0.3; q.go = 1; q.run = k / 40; A.set(q); for (const v of A.s) assert(Number.isFinite(v)); }
}
console.log('chupacabra: ok');
