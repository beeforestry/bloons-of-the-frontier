// t258, without a browser: the Hive Leviathan: its feet, whom they crush, how slow it is, and when it comes. npm run test:leviathan      other dice: SEED=2
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { LEVI, feet, isLevi, landing, leviK } from '../src/game/leviathan';
import { DIFFICULTIES } from '../src/data/difficulty';
import { buildWaves } from '../src/data/waves';
import { BOSS_ROTA } from '../src/overrun/data';
import { Overrun } from '../src/overrun/Overrun';
import { Danger3D } from '../src/fps/danger3d';
import { applySave, snapshot } from '../src/game/Save';
import { Sync } from '../src/net/Sync';
import * as THREE from 'three';
let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const g0 = globalThis as Record<string, unknown>; const mem = new Map<string, string>(); g0.localStorage ??= { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) };
const S = 0.125, run = (g: Game, s: number, stop?: () => boolean | void) => { let t = 0; for (; t < s; t += 1 / 30) { g.update(1 / 30); if (stop?.()) break; } return t; };
const D = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

{ // six feet, each down half of the time and still while it is; it lands where the mark said
  let slip = 0; const at = (w: number) => feet((w / S) * Math.cos(0.7), (w / S) * Math.sin(0.7), 0.7, w, S), down = new Map<number, { x: number; y: number }>();
  for (let w = 0; w < 30; w += 0.05) { const a = at(w); assert.equal(a.length, 6); a.forEach((f, i) => { if (f.up > 0) { down.delete(i); return; } const p = down.get(i); if (!p) down.set(i, f); else if (i < 4 && w > 11) slip = Math.max(slip, D(p, f) * S); }); assert(a.filter((f) => f.up === 0).length >= 2, 'it never hangs in the air'); }
  assert(slip < 0.8, `a foot slides ${slip.toFixed(2)} m while it stands`); // of the 10 m it walks meanwhile; the back pair swings less
  for (let i = 0; i < 6; i++) for (const w of [0.3, 3.1, 7.7, 15]) { const f = at(w)[i], p = landing((w / S) * Math.cos(0.7), (w / S) * Math.sin(0.7), 0.7, w, i, S), q = at(w + f.left + 1e-6)[i]; assert(D(p, q) * S < 0.01, 'lands on its mark'); assert.equal(q.n, f.n + 1); assert(f.left > 0 && f.left <= LEVI.strideM + 1e-9); }
  console.log('  feet: ok');
}
{ // it ends every tower defense run, and nothing before
  assert(!(BOSS_ROTA as readonly string[]).includes(LEVI.id));
  for (const d of DIFFICULTIES) { const W = buildWaves(d.waves), n = W.map((w) => w.groups.filter((q) => q.enemy === LEVI.id).reduce((s, q) => s + q.count, 0)); assert.equal(n[d.waves - 1], 1, d.id); assert.equal(n.slice(0, -1).reduce((a, b) => a + b, 0), 0, `${d.id}: only at the end`); }
  assert(leviK(40) < leviK(60) && leviK(60) < leviK(100)); console.log('  last wave: ok');
}
for (const map of ['morro', 'tropical']) {
  { // tower defense: every hour of the day brings exactly one; slow; whatever is under a foot is gone, whatever isn't stands
    for (const time of ['day', 'dusk', 'night'] as const) { const g = new Game(resolveMap(map)); g.dayTime = time as never; g.waves.skipTo(g.waves.total); g.waves.start(g); assert.equal(g.waves.testQueue().filter((q) => q.id === LEVI.id).length, 1, time); }
    const g = new Game(resolveMap(map)); g.res.load({ credits: 1e9, scrap: 1e9 }, true); g.levi.woke = true; const e = g.spawnEnemy(LEVI.id, g.paths[0].length * 0.3, 0, 0, 1); e.hp = e.maxHp = 1e9; e.shield = 0; run(g, 2);
    const p0 = e.progress; run(g, 10); const v = (e.progress - p0) * S / 10; assert(v > 0.5 && v < 1.4, `${v.toFixed(2)} m/s`);
    let hit = 0, safe = 0;
    for (let k = 0; k < 40 && hit < 3; k++) { // a turret and a trooper right on a mark, a turret well off every mark
      const i = feet(e.x, e.y, e.ang, e.walked, S).findIndex((f) => f.left < 2.5 && f.left > 1); if (i < 0) { run(g, 0.5); continue; }
      const p = landing(e.x, e.y, e.ang, e.walked, i, S, e.faceTo!); assert(g.levi.marks().some((m) => D(m, p) < 12), 'marked'); const c = g.placementSpot('dart_monkey', p), t = c && D(c as never, p) < 10 ? g.placeTower('dart_monkey', c) : null; g.res.load({ credits: 1e9, scrap: 1e9 }, true);
      const c2 = g.placementSpot('dart_monkey', { x: e.x - Math.sin(e.ang) * 90, y: e.y + Math.cos(e.ang) * 90 }), far = c2 ? g.placeTower('dart_monkey', c2) : null; const sq = g.deploySquad?.('marine', p.x, p.y); if (sq) for (const q of sq.units) { q.x = p.x; q.y = p.y; q.dropT = 0; q.squad.rally = { ...p }; }
      run(g, 5); if (t) { assert(!t.alive && !g.towers.includes(t), 'the turret under the foot is gone'); hit++; } if (far) { assert(far.alive, 'under its belly nothing happens'); safe++; g.sellTower(far); }
    }
    assert(hit > 0, 'nothing could be built under a foot'); assert(g.levi.stats.steps > 5); console.log(`  ${map} tower defense: ok (${v.toFixed(2)} m/s, ${hit} turrets, ${g.levi.stats.troops} troops crushed, ${safe} under its belly unharmed)`);
  }
  { // too many turrets wake it, once a match, only while a wave is on; the save remembers
    const g = new Game(resolveMap(map)); g.res.load({ credits: 1e9, scrap: 1e9 }, true); const need = g.levi.crowd; assert(need > 45 && need < 130, `${need}`);
    const put = (n: number) => { for (let x = 30; x < g.map.width && g.towers.length < n; x += 60) for (let y = 30; y < g.map.height && g.towers.length < n; y += 60) g.placeTower('dart_monkey', x, y); };
    put(need - 1); g.waves.start(g); run(g, 6); assert.equal(g.levi.all.length, 0); put(need); run(g, 3); assert.equal(g.levi.all.length, 1, 'awake'); const e = g.levi.all[0]; assert(e.maxHp < 6000, `early in a run it is weaker: ${e.maxHp}`);
    e.alive = false; run(g, 3); assert.equal(g.levi.all.length, 0, 'once'); const s = snapshot(g, 'medium'), h = new Game(resolveMap(map)); applySave(h, JSON.parse(JSON.stringify(s))); assert(h.levi.woke); console.log(`  ${map} crowd: ok (${need} turrets)`);
  }
  const match = (o: { minutes: number; hiveRounds?: boolean; rounds?: boolean; bots?: number }) => { const g = new Game(resolveMap(map)); g.mode = 'overrun' as never; const ov = new Overrun(g, { humans: [0], localPid: 0, bots: 0, ...o }); ov.action(0, 'pick', { id: 'marine' }); return ov; };
  const heal = (ov: Overrun) => { for (const p of ov.players) if (p.unit) p.unit.health.hp = p.unit.health.max; };
  { // survival: it walks slowly over walls and water, right past whoever stands still, and its foot kills; who steps off the mark lives
    const ov = match({ minutes: 10 }), g = ov.g; ov.noSpawn = true; run(g, 1); const e = ov.spawnLeviathan(1)!; assert(e); assert.equal(ov.spawnLeviathan(1), null, 'one at a time'); const u = ov.me!.unit!, d0 = D(e, u) * S; assert(d0 > 30 && d0 < 90, `${d0} m off`);
    e.ov.abilCd = e.ov.abil2Cd = e.ov.abil3Cd = 1e9; let best = Infinity, top = 0, was = { x: e.x, y: e.y }; const home = { x: u.x, y: u.y };
    const t = run(g, 120, () => { heal(ov); if (u.alive) { u.x = home.x; u.y = home.y; } const v = D(e, was) * S * 30; top = Math.max(top, v); was = { x: e.x, y: e.y }; best = Math.min(best, ...feet(e.x, e.y, e.ang, e.walked, S).filter((f) => f.up === 0).map((f) => D(f, home) * S)); return !u.alive || ov.me!.role !== 'survivor'; });
    assert(top < LEVI.farMps + 0.2, `${top.toFixed(1)} m/s`); assert(best < 9, `its feet pass ${best.toFixed(1)} m off`);
    const ov2 = match({ minutes: 10 }), g2 = ov2.g; ov2.noSpawn = true; run(g2, 1); const e2 = ov2.spawnLeviathan(1)!; e2.ov.abilCd = e2.ov.abil2Cd = e2.ov.abil3Cd = 1e9; const v2 = ov2.me!.unit!; let kill = 0;
    run(g2, 60, () => { heal(ov2); const m = [...g2.levi.marks()].sort((a, b) => b.k - a.k)[0]; kill = g2.levi.stats.troops; if (!m || !v2.alive) return kill > 0; v2.x = m.x; v2.y = m.y; v2.dropT = 0; v2.squad.rally = { x: m.x, y: m.y }; kill = g2.levi.stats.troops; return kill > 0; }); assert(kill > 0, 'standing on the mark kills');
    console.log(`  ${map} survival: ok (rose ${d0.toFixed(0)} m off, at most ${top.toFixed(1)} m/s, feet pass ${best.toFixed(1)} m from someone standing still, ${t.toFixed(0)} s)`);
  }
  { // when: the last minute; ten minutes without a limit; late rounds; the last round of Last Signal
    const a = match({ minutes: 10 }); run(a.g, 1); a.timeLeft = LEVI.k + 50; run(a.g, 0.5, () => heal(a)); assert.equal(a.g.levi.all.length, 0, 'not before'); a.timeLeft = 59.9; run(a.g, 0.5); assert.equal(a.g.levi.all.length, 1, 'the last minute');
    const b = match({ minutes: -1 }); run(b.g, 1); b.elapsed = LEVI.first - 0.2; run(b.g, 1, () => heal(b)); assert.equal(b.g.levi.all.length, 1, 'no limit');
    const c = match({ minutes: 0, hiveRounds: true }) as unknown as { round: number; startRound(): void; g: Game }; for (const [r, n] of [[10, 0], [11, 0], [12, 1]] as const) { c.round = r; c.startRound(); assert.equal(c.g.levi.all.length, n, `round ${r + 1}`); } // (round 12 is a Fog Hunt, which has the round to itself: t291)
    console.log(`  ${map} when: ok`);
  }
  { // the marks in first person
    const ov = match({ minutes: 10 }); ov.noSpawn = true; run(ov.g, 1); const e = ov.spawnLeviathan(1)!; e.ov.abilCd = e.ov.abil2Cd = e.ov.abil3Cd = 1e9; run(ov.g, 30, () => { heal(ov); return ov.g.levi.marks().length > 0; }); const sc = new THREE.Scene(), d = new Danger3D(sc, S, () => 0); d.sync(ov.powers, ov.g.levi.marks()); assert.equal(d.shown, ov.g.levi.marks().length); d.sync(null, []); assert.equal(d.shown, 0);
  }
}
{ // online: a guest sees its feet where the host has them
  const set = { mode: 'coop', map: 'tropical', credits: 1e6, speed: 1, waveTimer: 0, diff: 'medium', hostRole: 'defender', matchMin: 10 } as never, pl = [{ pid: 0, name: 'A', ready: true }, { pid: 1, name: 'B', ready: true }] as never, out: string[] = [];
  const net = (role: string) => ({ role, code: 'TEST', run: 'r', conns: new Map(role === 'host' ? [[1, {}]] : [[0, {}]]), cards: new Map(), send: (_: number, m: { t: string }) => { if (role === 'host' && m.t === 's') out.push(JSON.stringify(m)); }, broadcast: () => {} }) as never;
  const a = new Game(resolveMap('tropical')), b = new Game(resolveMap('tropical')), H = new Sync(a, net('host'), set, pl, 0) as unknown as { broadcastSnap(): void }, G = new Sync(b, net('client'), set, pl, 1);
  const e = a.spawnEnemy(LEVI.id, 700, 0, 0, 1); for (let i = 0; i < 300; i++) { a.update(1 / 30); b.update(1 / 30); if (i % 3 === 0) { H.broadcastSnap(); G.apply(JSON.parse(out.pop()!)); } }
  const f = b.enemies.find(isLevi)!, A = feet(e.x, e.y, e.ang, e.walked, S), B = feet(f.x, f.y, f.ang, f.walked, S), off = Math.max(...A.map((p, i) => D(p, B[i]) * S)); assert(off < 1.6, `${off.toFixed(2)} m apart`); console.log(`  online: ok (feet within ${off.toFixed(2)} m)`);
}
console.log('leviathan: ok'); process.exit(0);
