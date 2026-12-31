// t268, without a browser: one bonus out of three after every fifth wave; what each does, saves, a guest, modes without it. npm run test:picks
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { unitById } from '../src/data/units';
import { ENEMIES } from '../src/data/enemies';
import { applySave, snapshot } from '../src/game/Save';
import { Sync } from '../src/net/Sync';
import { PICK, PICKS, PICK_BY_ID, type PickId } from '../src/systems/Picks';
const g0 = globalThis as Record<string, unknown>; const mem = new Map<string, string>(); g0.localStorage ??= { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) };
const near = (a: number, b: number, m = '') => assert(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${m} ${a} is not ${b}`);
const run = (g: Game, s: number) => { for (let i = 0; i < s * 30; i++) g.update(1 / 30); };
/** Clears the wave under way, or starts one and clears it. */
const clear = (g: Game) => { if (!g.waves.active) assert(g.waves.start(g)); (g.waves as unknown as { queue: unknown[] }).queue.length = 0; for (const e of g.enemies) e.alive = false; g.update(1 / 30); };
const give = (g: Game, id: PickId) => { g.picks.on = [id]; assert(g.pickBonus(id)); };

for (const map of ['tropical', 'morro']) {
  const M = resolveMap(map);
  { // when: after 5, 10, ... and the waves go on whether or not you choose
    const g = new Game(M); let saved = ''; g.bus.on('wave', (w) => { if (!w.active) saved = JSON.stringify(snapshot(g, 'medium')); });
    for (let i = 1; i <= 4; i++) { clear(g); assert.equal(g.picks.on.length, 0, `nothing after wave ${i}`); }
    clear(g); assert.equal(g.waves.index, 5); assert.equal(g.picks.on.length, 3); assert.equal(new Set(g.picks.on).size, 3); assert.deepEqual(g.picks.on.map((id) => PICK_BY_ID[id].kind), ['tower', 'army', 'money']); assert.equal(JSON.parse(saved).pb.on.length, 3, 'the save made at the end of the wave has the three');
    const first = [...g.picks.on]; for (let i = 0; i < 5; i++) clear(g); assert.deepEqual(g.picks.on, first, 'put off: still there'); assert.equal(g.picks.owed, 1);
    assert(!g.pickBonus('nonsense') && !g.pickBonus(PICKS.find((p) => !first.includes(p.id))!.id), 'only one of the three'); assert(g.pickBonus(first[0])); assert.equal(g.picks.on.length, 3, 'the one still owed follows'); assert(g.pickBonus(g.picks.on[1])); assert.equal(g.picks.on.length, 0); assert.equal(g.picks.got.length, 2); assert(!g.pickBonus(first[1]), 'once');
  }
  { // auto waves with nobody at the controls: nothing stops
    const g = new Game(M); g.waves.auto = true; for (let i = 0; i < 12; i++) clear(g); assert(g.waves.index >= 11); assert.equal(g.picks.owed, 1);
  }
  { // what each one does
    const g = new Game(M); g.res.load({ credits: 1e7, scrap: 1e5 }, true); const at = g.paths[0].at(g.paths[0].length * 0.5), put = (id: string) => { for (let r = 60; r < 900; r += 30) for (let a = 0; a < 6.2; a += 0.5) { const c = g.placementSpot(id, { x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r }); if (c) { const t = g.placeTower(id, c); if (t) return t; } } throw new Error('no room for ' + id); };
    const t = put('dart_monkey'), sq = g.spawnSquad(unitById('marine'), at, false), u = sq.units[0], hp = u.health.max, r0 = t.range(100), d0 = u.dmgMul, air = { data: ENEMIES.gargoyle }, plate = { data: ENEMIES.ironback }, plain = { data: ENEMIES.scavenger };
    give(g, 'sharp'); near(t.buffs.totals.dmgPct, PICK.dmg); give(g, 'quick'); near(t.buffs.totals.ratePct, PICK.rate); give(g, 'reach'); near(t.range(100), r0 * (1 + PICK.range)); give(g, 'drill'); near(u.dmgMul, d0 * (1 + PICK.drill)); give(g, 'hide'); near(u.health.max, hp + Math.round(u.data.tiers[0].stats.maxHp * PICK.hide)); near(u.health.hp, u.health.max, 'and they feel it at once');
    near(g.towerDmgMul(plain), 1); give(g, 'sky'); near(g.towerDmgMul(air), 1 + PICK.sky); near(g.towerDmgMul(plain), 1); give(g, 'plate'); near(g.towerDmgMul(plate), 1 + PICK.plate); near(g.towerDmgMul(plain), 1); give(g, 'sky'); near(g.towerDmgMul(air), 1 + 2 * PICK.sky, 'twice adds up');
    const inc = g.incomeMul(), b = g.bountyMul; give(g, 'harvest'); near(g.incomeMul(), inc * (1 + PICK.harvest)); give(g, 'purse'); near(g.bountyMul, b * (1 + PICK.purse)); const c = g.res.credits; give(g, 'crate'); near(g.res.credits - c, PICK.crate(g.waves.index));
    g.hq.health.hp = g.hq.health.max * 0.4; give(g, 'repair'); near(g.hq.health.frac, 0.4 + PICK.hq);
    const t2 = put('dart_monkey'), s2 = g.spawnSquad(unitById('marine'), at, false).units[0]; run(g, 0.7); near(t2.buffs.totals.dmgPct, PICK.dmg, 'whoever comes later too'); assert(s2.health.max > hp);
    // a save, and an old one without it
    const s = JSON.parse(JSON.stringify(snapshot(g, 'medium'))), n = new Game(M); applySave(n, s); assert.deepEqual(n.picks.got, g.picks.got); near(n.towers[0].buffs.totals.ratePct, PICK.rate); assert.equal(n.picks.n('sky'), 2); delete s.pb; const o = new Game(M); applySave(o, s); assert.equal(o.picks.got.length, 0); near(o.towerDmgMul(air), 1);
    const bad = new Game(M); bad.picks.load({ got: ['x', 'sharp'] as never, on: [1, 'crate'] as never, owed: NaN as never }); assert.deepEqual([bad.picks.got, bad.picks.on, bad.picks.owed], [['sharp'], ['crate'], 0]);
  }
  { // long matches: no choice past its limit, never an empty table
    const g = new Game(M); const seen = new Set<string>(); for (let i = 0; i < 80; i++) { g.waves.index = 5 * (i + 1); g.picks.waveDone(g.waves.index, false); assert(g.picks.on.length >= 1); for (const id of g.picks.on) seen.add(id); assert(g.pickBonus(g.picks.on[i % g.picks.on.length])); } for (const p of PICKS) assert(g.picks.n(p.id) <= p.max, p.id); assert(seen.size >= 9, [...seen].join());
  }
  { // not after the last wave, not in Versus
    const g = new Game(M); g.picks.waveDone(20, true); assert.equal(g.picks.on.length, 0); g.mode = 'versus'; g.picks.waveDone(5, false); assert.equal(g.picks.on.length, 0);
  }
  console.log(`  ${map}: ok`);
}
{ // co-op: a guest sees the three, chooses, everybody has it and the crate is shared
  const set = { mode: 'coop', map: 'tropical', credits: 1000, speed: 1, waveTimer: 0, diff: 'medium', hostRole: 'defender', matchMin: 10 } as never, pl = [{ pid: 0, name: 'A', ready: true }, { pid: 1, name: 'B', ready: true }] as never;
  const out: string[] = [], net = (role: string) => ({ role, code: 'TEST', run: 'r', conns: new Map(role === 'host' ? [[1, {}]] : [[0, {}]]), cards: new Map(), send: (_: number, m: { t: string }) => { if (role === 'host' && m.t === 's') out.push(JSON.stringify(m)); }, broadcast() { }, close() { } }) as never;
  const M = resolveMap('tropical'), a = new Game(M), b = new Game(M), H = new Sync(a, net('host'), set, pl, 0) as unknown as { broadcastSnap(): void; exec(p: number, n: string, r: unknown[]): unknown; creditsOf(p: number): number }, G = new Sync(b, net('client'), set, pl, 1); a.mode = b.mode = 'coop';
  const snap = () => { H.broadcastSnap(); G.apply(JSON.parse(out.pop()!)); };
  a.picks.waveDone(5, false); a.waves.index = 5; snap(); assert.deepEqual(b.picks.on, a.picks.on); a.picks.on = ['sky', 'drill', 'crate']; const c0 = H.creditsOf(0), c1 = H.creditsOf(1); H.exec(1, 'pickBonus', ['crate']); assert.deepEqual(a.picks.got, ['crate']);
  const d0 = H.creditsOf(0) - c0, d1 = H.creditsOf(1) - c1; assert(d0 > 0 && d1 > 0 && Math.abs(d0 + d1 - PICK.crate(5)) <= 2, `${d0} and ${d1}`); snap(); assert.deepEqual(b.picks.got, ['crate']); assert.equal(b.picks.on.length, 0); b.picks.waveDone(10, false); assert.equal(b.picks.on.length, 0, 'the host deals'); console.log('  co-op: ok');
}
console.log('picks: ok'); process.exit(0);
