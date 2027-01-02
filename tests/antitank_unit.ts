// npx tsx tests/antitank_unit.ts
// The Anti-Tank Trooper: six rockets a pull and exactly 7 seconds to load them, the AK-47 in between, the swap, and that he does his job in Tower Defense, survival,
// Hive Rounds and Breakwater, in a player's hands, as an AI squadmate and on the autopilot.
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { Overrun } from '../src/overrun/Overrun';
import { OV_UNITS } from '../src/overrun/data';
import { ROCKET, unitById } from '../src/data/units';
import { Mag } from '../src/fps/perks';
import { keyRows, type KeyCtx } from '../src/fps/keyGuide';
import type { Enemy } from '../src/entities/Enemy';
import type { ManualCtl } from '../src/core/types';

let pass = 0; const ok = (c: unknown, m: string) => { assert.ok(c, m); pass++; console.log('  ✓', m); };
const DT = 1 / 60, D = unitById('antitank'); type Mode = 'timed' | 'endless' | 'hive' | 'breakwater';
function match(mode: Mode = 'timed', map = 'tropical', cls = 'antitank') {
  const g = new Game(resolveMap(map)); g.mode = 'overrun';
  const ov = new Overrun(g, { humans: [0], localPid: 0, minutes: mode === 'timed' ? 3 : 0, bots: 0, rounds: mode === 'breakwater', hiveRounds: mode === 'hive', endless: mode === 'endless' } as ConstructorParameters<typeof Overrun>[1]);
  assert.equal(ov.action(0, 'pick', { id: cls }), ''); for (let i = 0; i < 90 && ov.phase !== 'live'; i++) ov.update(g, 0.1);
  ov.noSpawn = true; ov.noEvents = true; const u = ov.me!.unit!; u.dropT = 0; for (const e of g.enemies) e.alive = false;
  const m: ManualCtl = { aim: 0, fire: false, target: null, mx: 0, my: 0, pid: 0, atk: 0, atkK: 0 }; u.manual = m; u.possessedBy = 0; u.squad.manual = true; ov.applyPerks(ov.me!); const px = (n: number) => ov.px(n);
  const run = (s: number, each?: (t: number) => void) => { for (let t = 0; t < s - 1e-9; t += DT) { each?.(t); g.time += DT; u.update(g, DT); for (const p of [...g.projectiles]) p.update(g, DT); g.projectiles = g.projectiles.filter((p) => p.alive); } };
  const bug = (id: string, dm: number, a = 0, hp = 0): Enemy => { const at = { x: u.x + Math.cos(a) * px(dm), y: u.y + Math.sin(a) * px(dm) }, e = ov.spawnMob(id, at, 1)!; if (hp) e.hp = e.maxHp = hp; Object.assign(e, at); return e; };
  run(DT * 2); return { g, ov, u, m, px, run, bug };
}
/** Tower Defense: one squad of `id` beside the road. */
function td(id = 'antitank', tier = 0) {
  const g = new Game(resolveMap('tropical')); if (tier) (g as unknown as { unitTiers: Record<string, number> }).unitTiers[id] = tier; const p = g.paths[0].at(g.paths[0].length * 0.55), sq = g.spawnSquad(unitById(id), { x: p.x, y: p.y }, false); for (const u of sq.units) { u.dropT = 0; u.x = p.x; u.y = p.y; } sq.stance = 'hold';
  const put = (kind: string, d: number, hp: number, a = 0) => { const e = g.spawnEnemy(kind, 0, 0, 0); e.stunT = 1e9; (e as { shield: number }).shield = 0; e.hp = e.maxHp = hp; e.x = p.x + Math.cos(a) * d; e.y = p.y + Math.sin(a) * d; return e; };
  const run = (s: number, each?: () => void) => { for (let t = 0; t < s - 1e-9; t += DT) { each?.(); g.time += DT; for (const u of sq.units) u.update(g, DT); for (const q of [...g.projectiles]) q.update(g, DT); g.projectiles = g.projectiles.filter((q) => q.alive); } }; return { g, sq, u: sq.units[0], put, run };
}

console.log('The volley');
{
  const M = match(), e = M.bug('bile_titan', 14, 0, 1e6), at: number[] = []; let was = 0; M.m.target = e; M.m.alt = true; M.m.fire = true;
  const t0 = M.g.time; M.run(16, () => { while (was < M.u.rockets) { was++; at.push(M.g.time - t0); } });
  ok(at.length === 18, `held down for 16 s he fires three volleys of six (${at.length} rockets)`); ok(at[5] - at[0] < 0.6, `six leave within ${(at[5] - at[0]).toFixed(2)} s`); ok(Math.abs(at[6] - at[0] - ROCKET.every) < 0.05 && Math.abs(at[12] - at[6] - ROCKET.every) < 0.05, `the next volley comes ${(at[6] - at[0]).toFixed(2)} s after the first one began`); ok(ROCKET.every === 7, 'seven seconds, as asked');
  const F = match(); F.u.pkRate = 2; F.u.stimT = 99; F.m.alt = F.m.fire = true; F.bug('bile_titan', 14, 0, 1e6); let n = 0; F.run(12, () => { n = F.u.rockets; }); ok(n === 12, 'nothing that speeds up a gun shortens it');
  ok(F.g.projectiles.length < 13, 'and spent rockets are gone');
}
{
  const M = match(), e = M.bug('bile_titan', 7, 0, 1e6); M.m.target = e; M.m.fire = true; M.run(1); const ak = 1e6 - e.hp; ok(ak > 10 && M.u.rockets === 0, 'with the AK-47 in hand the trigger fires bullets, no rocket'); M.m.fire = false; M.m.alt = true; M.run(1); const h = e.hp; ok(M.u.alt && M.u.rockets === 0 && h === 1e6 - ak, 'the launcher comes up and waits for the trigger');
  M.m.fire = true; M.run(DT); M.m.fire = false; M.run(2); ok(M.u.rockets === 6 && e.hp < h - 300, `one tap is a whole volley (${Math.round(h - e.hp)} damage to one boss)`); M.m.alt = false; M.m.fire = true; const h2 = e.hp; M.run(2); ok(M.u.rockets === 6 && e.hp < h2 && M.u.rocketT > 0, 'the AK-47 fires while the tubes load'); 
  M.m.fire = false; M.m.alt = true; M.run(0.5); M.u.rocketT = 0.2; M.m.fire = true; M.run(DT); M.m.fire = false; M.run(1); ok(M.u.rockets === 12, 'a tap a moment too early still counts');
}
{
  const M = match(), row = [-0.32, -0.16, 0, 0.16, 0.32].map((a) => M.bug('hunter', 15, a)); M.m.alt = true; M.run(0.5); M.m.fire = true; let t = 0; M.run(1.6, () => { M.m.aim = -0.34 + Math.min(1, t / 0.45) * 0.68; t += DT; }); ok(row.filter((e) => !e.alive).length >= 4, `swept across, one volley takes ${row.filter((e) => !e.alive).length} Hunters of 5`);
  const N = match(), air = N.bug('gargoyle', 12, 0, 900); N.m.alt = true; N.m.target = air; N.run(0.5); N.m.fire = true; N.run(1.5); ok(air.hp < 900, 'rockets reach what flies');
  const W = match(), b = W.bug('bile_titan', 20, 0, 1e5); W.m.reach = W.px(8); W.m.alt = true; W.m.target = b; W.run(0.5); W.m.fire = true; W.run(1.5); ok(b.hp === 1e5 && W.u.rockets === 6, 'a wall stops them');
}
console.log('In every mode');
{
  const dps = (mode: Mode, cls = 'antitank') => { const M = match(mode, 'tropical', cls), e = M.bug('bile_titan', 9, 0, 1e7); M.m.target = e; M.run(21, () => { M.m.fire = true; M.m.alt = cls === 'antitank' && (M.u.volley > 0 || M.u.rocketT <= 0); }); return (1e7 - e.hp) / 21; };
  for (const [mode, a, b] of [['timed', 90, 330], ['endless', 90, 330], ['hive', 90, 330], ['breakwater', 250, 1300]] as const) { const d = dps(mode); ok(d > a && d < b, `${mode}: ${Math.round(d)} damage a second to a boss with both weapons in turn (a Marine there: ${Math.round(dps(mode, 'marine'))})`); }
  const c = OV_UNITS.find((u) => u.id === 'antitank')!; ok(c.own && !c.vehicle && /7 seconds/.test(c.blurb), 'his card says what he does'); const g = new Mag(); g.set('antitank', []); ok(g.size === 30, 'thirty rounds in the AK-47'); g.shot(); g.set('', []); g.set('antitank', []); ok(g.left === 29, 'and it keeps them while the launcher is up');
  const B = match('breakwater'); ok(!B.ov.rounds!.active(B.u), 'in Breakwater he keeps his own weapons');
  const K = (o: Partial<KeyCtx>) => keyRows({ who: 'trooper', survival: true, sword: false, knight: false, canSword: true, arm: 'gun', scope: false, night: false, breakwater: false, powers: [], ...o }).flatMap(([, r]) => r.map((q) => q.join(' '))).join('|'); ok(/Q Rocket launcher/.test(K({ rockets: false })) && /Q Back to the AK-47/.test(K({ rockets: true })) && !/Rocket/.test(K({})), 'the key list names the swap, for him only');
}
{
  const g = new Game(resolveMap('tropical')); g.mode = 'overrun'; const ov = new Overrun(g, { humans: [0], localPid: 0, minutes: 3, bots: 3 }); ov.action(0, 'pick', { id: 'marine' }); for (let i = 0; i < 90 && ov.phase !== 'live'; i++) ov.update(g, 0.1); ov.noSpawn = true; ov.noEvents = true; for (const e of g.enemies) e.alive = false;
  const b = ov.players.find((p) => p.cls === 'antitank'); ok(b?.bot && b.unit, 'an AI squadmate comes as one'); const u = b!.unit!, at = { x: u.x + ov.px(12), y: u.y }, e = ov.spawnMob('bile_titan', at, 1)!; e.hp = e.maxHp = 1e6; let ak = 0; for (let t = 0; t < 12; t += 1 / 30) { g.update(1 / 30); if (!u.alt && u.manual?.fire) ak++; if (!u.alive) break; }
  ok(u.rockets >= 6 && u.rockets % 6 === 0, `he turns the launcher on a boss (${u.rockets} rockets in 12 s)`); ok(ak > 10, 'and fires his AK-47 in between');
}
console.log('Tower Defense');
{
  const A = td(), e = A.put('ironback', 100, 5000); A.run(0.4); ok(A.u.volley > 0 || A.u.rockets > 0, 'he fires at armour as soon as it is in reach'); A.run(1.5); const h = e.hp; ok(A.u.rockets === 6 && h < 5000 - 60, `${Math.round(5000 - h)} damage from the first volley`); A.run(4); ok(A.u.rockets === 6 && e.hp < h, 'the AK-47 goes on while he loads'); A.run(2); ok(A.u.rockets === 12, 'and the second volley comes after seven seconds');
  const S = td(), s = S.put('red', 90, 1); S.run(1.5); void s; ok(S.u.rockets === 0, 'no volley for one small balloon'); const P = td(), pack = [0, 1, 2, 3].map((i) => P.put('scavenger', 110, 12, i * 0.1)); P.run(1.8); ok(P.u.rockets === 6 && pack.every((q) => !q.alive), 'a pack gets one, and is gone');
  const V = td(), F = V.put('bile_titan', 215, 1e5); V.run(0.6); ok(V.u.rockets > 0 && F.hp <= 1e5, 'the launcher reaches farther than the rifle'); V.sq.stance = 'retreat'; const r = V.u.rockets; V.run(1); ok(V.u.rockets <= 6 && V.u.rockets >= r, 'an order to fall back does not start another');
  const T = [0, 1, 2].map((k) => { const Q = td('antitank', k), e2 = Q.put('bile_titan', 90, 1e6); Q.run(21); return (1e6 - e2.hp) / 21; }); ok(T[0] < T[1] && T[1] < T[2], `each research step hits harder (${T.map((x) => x.toFixed(0)).join(', ')} damage a second to a boss)`);
  const cost = (id: string, k: number) => { const Q = td(id, k), e2 = Q.put('bile_titan', 60, 1e6); Q.run(21); return (1e6 - e2.hp) / 21; }; console.log('    beside him, tier 1: marine', cost('marine', 0).toFixed(1), 'odst', cost('odst', 0).toFixed(1), 'antitank', cost('antitank', 0).toFixed(1), 'scorpion', cost('scorpion', 0).toFixed(1)); void D;
}
console.log(`\n${pass} checks passed`);
