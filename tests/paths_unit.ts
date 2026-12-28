// Three upgrade paths of three steps for every tower, without a browser: npm run test:paths -- [part]
// The rule, every purchase, what the texts promise, every mode, AI squadmates, saves (old ones too), a host with a guest, fusion.
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { applySave, snapshot, type SaveData } from '../src/game/Save';
import { resolveMap } from '../src/data/maps';
import { TOWERS, towerById } from '../src/data/towers';
import { PATHS, allBuilds, buildTier, canStep, cleanUp, isLine, openPaths, planNext, shut, stepAt, upCount, upFromTier, upKey, upSpent, type Up } from '../src/data/paths';
import { fusedTier, fusionFee } from '../src/data/fusion';
import { RECIPES } from '../src/data/recipes';
import { OV_SHOP } from '../src/overrun/data';
import { Overrun, type OvSave } from '../src/overrun/Overrun';
import { BotBrain } from '../src/overrun/bots';
import { Versus } from '../src/net/Versus';
import { Sync, DEFAULT_SETTINGS, type MpSettings } from '../src/net/Sync';
import { pathRows } from '../src/ui/upgradePanel';
import type { Enemy } from '../src/entities/Enemy';
import type { Tower } from '../src/entities/Tower';
import type { TowerData } from '../src/core/types';

let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const only = process.argv[2], part = (name: string, f: () => void) => { if (only && only !== name) return; const t = Date.now(); f(); console.log(`✓ ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); };
const DT = 1 / 30, run = (g: Game, s: number, each?: () => void) => { for (let t = 0; t < s; t += DT) { each?.(); g.update(DT); } };
const fresh = (map = 'tropical') => { const g = new Game(resolveMap(map)); g.res.load({ credits: 1e6, scrap: 1e4 }, true); return g; };
const spotCache = new Map<string, { x: number; y: number }>();
/** A free spot for `id`, near a lane. */
function spot(g: Game, id: string) {
  const key = g.map.id + id, old = spotCache.get(key); if (old && g.canPlace(id, g.placementSpot(id, old))) return old;
  let best: { x: number; y: number } | null = null, bd = Infinity;
  for (let y = 60; y < g.map.height - 60; y += 48) for (let x = 60; x < g.map.width - 60; x += 48) { const nl = g.nearestLane({ x, y }); if (nl.dist >= bd || nl.d < 400 || nl.d > g.paths[nl.lane].length - 300 || (!g.gridKind(id) && !g.spotOk(id, x, y)) || !g.canPlace(id, g.placementSpot(id, { x, y }))) continue; bd = nl.dist; best = { x, y }; }
  assert(best, `a spot for ${id} on ${g.map.id}`); spotCache.set(key, best!); return best!;
}
const place = (g: Game, id: string, at = spot(g, id)): Tower => { const c = g.placementSpot(id, at); assert(c, id); const t = g.placeTower(id, c!); assert(t, id); return t!; };
const REAL = TOWERS.filter((t) => !t.hidden), STAND = REAL.filter((t) => t.kind !== 'path' && !isLine(t.id)), ROAD = REAL.filter((t) => t.kind === 'path');
const eq = (a: number, b: number, m: string) => assert(Math.abs(a - b) < 0.011, `${m}: ${a} is not ${b}`);
/** Walk a tower to `up` the way a player would, step by step. */
const buy = (g: Game, t: { up: Up; canUp(p: number): boolean; upgrade(g: Game, p?: number): boolean }, up: Up) => { for (let n = 1; n <= 3; n++) for (let p = 0; p < 3; p++) if (up[p] >= n) assert(t.upgrade(g, p), `path ${p} step ${n}`); assert.equal(upKey(t.up), upKey(up)); };

part('rule', () => {
  assert.equal(REAL.length, 33); let names = new Set<string>(), n = 0;
  for (const d of REAL) { if (isLine(d.id)) continue; const ps = PATHS[d.id]; assert.equal(ps?.length, 3, d.id); for (const p of ps) { assert.equal(p.steps.length, 3, d.id); for (const s of p.steps) { n++; assert(s.cost > 0 && s.blurb.length > 8); names.add(d.id + s.name); } } }
  assert.equal(n, 32 * 9, 'all but the tank'); assert.deepEqual(REAL.filter((d) => isLine(d.id)).map((d) => d.id), ['unsc_tank']); assert.equal(names.size, n, 'nine different names per tower');
  const all = allBuilds(), full = all.filter((u) => !openPaths(u).length).map(upKey).sort();
  assert.deepEqual(full, ['023', '032', '203', '230', '302', '320']); assert(all.every((u) => u.filter((x) => x > 0).length <= 2 && u.filter((x) => x === 3).length <= 1 && upCount(u) <= 5));
  assert.equal(shut([2, 1, 0], 2), 'third'); assert.equal(shut([3, 2, 0], 1), 'side'); assert.equal(shut([3, 2, 0], 0), 'done'); assert.equal(shut([2, 2, 0], 0), '');
  for (const bad of ['333', '330', '221', '999', 'abc', '', null, [3, 3, 3], [-1, 9, 0], {}]) { const u = cleanUp(bad); assert(all.some((x) => upKey(x) === upKey(u)), `${bad} -> ${u}`); }
  for (let s = 0; s < 40; s++) { const u: Up = [0, 0, 0]; for (let k = 0; k < 5; k++) { const p = planNext(u, s); assert(p != null && canStep(u, p)); u[p!]++; } assert.equal(planNext(u, s), null); assert.equal(openPaths(u).length, 0); }
  assert.equal(pathRows('dart_monkey', [3, 2, 0]).map((r) => +!!r.step).join(''), '000'); assert.equal(pathRows('dart_monkey', [2, 0, 1]).map((r) => +!!r.step).join(''), '101');
});

part('buying', () => { // every tower, every finished build: pays the price it shows, gets every step, sells for 70%, and always gets stronger
  const g = fresh();
  for (const d of STAND) for (const key of ['320', '032', '203']) {
    const t = place(g, d.id), up = cleanUp(key); assert.equal(t.tier, 0); assert.equal(t.name ?? t.t.name, d.tiers[0].name); const hp0 = t.health.max; let paid = t.invested; assert.equal(paid, d.tiers[0].cost);
    for (let n = 1; n <= 3; n++) for (let p = 0; p < 3; p++) if (up[p] >= n) { const c = t.upCost(g, p), had = g.res.credits; assert.equal(c, stepAt(d.id, p, n - 1)!.cost); assert(t.upgrade(g, p)); eq(had - g.res.credits, c, `${d.id} pays`); paid += c; assert.equal(t.invested, paid); }
    assert.equal(paid, d.tiers[0].cost + upSpent(d.id, up)); assert.equal(t.tier, 2); assert.equal(t.t.name, PATHS[d.id][up.indexOf(3)].steps[2].name); assert(t.health.max > hp0);
    for (let p = 0; p < 3; p++) { const had = g.res.credits; assert(!t.upgrade(g, p), 'nothing past the end'); assert.equal(g.res.credits, had); } assert.equal(t.upgrade(g), false);
    const had = g.res.credits; g.sellTower(t); eq(g.res.credits - had, Math.floor(paid * 0.7), `${d.id} sells`);
  }
  const poor = place(g, 'dart_monkey'); g.res.load({ credits: 5, scrap: 0 }, true); assert(!poor.upgrade(g, 0)); assert.equal(upCount(poor.up), 0); assert.equal(g.res.credits, 5);
  g.res.load({ credits: 1e6, scrap: 1e4 }, true);
  for (const d of ROAD) for (const key of ['320', '032', '203']) {
    const g2 = fresh(), b = g2.placeBarrier(d.id, g2.paths[0].at(600))!; assert(b); const had = g2.res.credits; buy(g2, b, cleanUp(key)); eq(had - g2.res.credits, upSpent(d.id, cleanUp(key)), d.id); assert(!b.upgrade(g2)); assert.equal(b.maxHp, buildTier(d, b.up).barrier!.hp);
  }
});

// ------------------------------------------------------------------ what the texts promise
const pin = (e: Enemy, x: number, y: number) => { e.x = x; e.y = y; e.stunT = Math.max(e.stunT, 0.2); };
/** A tower with a build on open ground and a tough target next to it that can't leave. */
function duel(d: TowerData, up: Up, id = 'charger', sec = 6, hp = 1e5, n = 1) {
  const g = fresh(), t = place(g, d.id); t.setUp(g, up); g.units.length = 0; const nl = g.nearestLane(t), es: Enemy[] = [];
  for (let i = 0; i < n; i++) { const e = g.spawnEnemy(id, nl.d, 0, nl.lane, 1); e.maxHp = e.hp = hp; es.push(e); } const q = g.paths[nl.lane].at(nl.d);
  const nova0 = g.towerNova.bind(g), spl0 = g.splinter.bind(g); let ring = 0; g.towerNova = (a, b) => { const k = g.projectiles.length; nova0(a, b); ring = Math.max(ring, g.projectiles.length - k); }; g.splinter = (o, x, y, not) => { const k = g.projectiles.length; spl0(o, x, y, not); frag = Math.max(frag, g.projectiles.length - k); };
  let stun = 0, mark = 0, slow = 0, pool = 0, frag = 0, el = '';
  run(g, sec, () => { es.forEach((e, i) => { if (!e.alive) return; if (e.stunFree > g.time && e.stunT > 0.25) stun = Math.max(stun, e.stunT); mark = Math.max(mark, e.markT > 0 ? e.markAmt : 0); slow = Math.max(slow, e.slowT > 0 ? e.slowAmt : 0); for (const k of ['burn', 'chill', 'shock', 'wet'] as const) if (e.el[k] > 0) el = el.includes(k) ? el : el + k; e.x = q.x + i * 26; e.y = q.y; if (e.stunT < 0.05) e.stunT = 0.05; });
    pool = Math.max(pool, g.acidPools.length); });
  return { g, t, es, stun, mark, slow, pool, frag, el, ring, dealt: es.reduce((a, e) => a + hp - (e.alive ? e.hp : 0), 0) };
}
part('texts', () => {
  const bad: string[] = [], ok = (v: boolean, m: string) => { if (!v) bad.push(m); }; const seen: Record<string, number> = {}, hit = (k: string) => { seen[k] = (seen[k] ?? 0) + 1; };
  for (const d of STAND) for (let p = 0; p < 3; p++) for (let i = 0; i < 3; i++) {
    const s = PATHS[d.id][p].steps[i], up: Up = [0, 0, 0]; up[p] = i + 1; const w = `${d.id} ${s.name}`, c = s.c ?? '', has = (k: string) => new RegExp(`(^|\\s)${k}[=+*]`).test(c), T = buildTier(d, up), C = T.combat;
    if (!C && !T.zone) continue; if (!c && !s.z) continue;
    if (['mark', 'stun', 'poolDps', 'frag', 'slow', 'status', 'nova'].some(has) || s.z) {
      const r = duel(d, up, d.hitsGround === false && !C?.ground ? 'moab' : 'charger', has('stun') || has('nova') ? 12 : 7);
      if (has('mark')) { ok(r.mark >= C!.mark! - 1e-9, `${w} marks (${r.mark})`); hit('mark'); }
      if (has('stun')) { ok(r.g.stats.stuns > 0, `${w} stuns`); hit('stun'); }
      if (has('poolDps')) { ok(r.pool > 0, `${w} leaves something on the ground`); hit('pool'); }
      if (has('frag')) { ok(r.frag === C!.frag, `${w} throws splinters (${r.frag})`); hit('frag'); }
      if (has('nova')) { ok(r.ring === C!.nova, `${w} sends out a ring (${r.ring} of ${C!.nova})`); hit('nova'); }
      if (has('slow') && d.hitsGround !== false) { ok(r.slow >= Math.min(0.75, C!.slow!) - 1e-9, `${w} slows (${r.slow} of ${C!.slow})`); hit('slow'); }
      if (has('status')) { ok(r.el, `${w} leaves its element (${r.el})`); hit('element'); }
      if (s.z && /dps/.test(s.z)) { ok(r.dealt > 0, `${w} hurts around it`); hit('ring'); }
    }
    if (has('execute')) { const n = 5, r = duel(d, up, 'charger', 14, 4000); const e = r.es[0]; void n; ok(!e.alive || e.hp > e.maxHp * C!.execute!, `${w} lets nobody live under ${C!.execute}`); hit('execute'); }
    if (has('hot') && d.damageType === 'sharp') { const off = duel(d, [0, 0, 0], 'lead', 3, 500).dealt, onn = duel(d, up, 'lead', 3, 500).dealt; ok(onn > off + 1, `${w} pops Lead (${off} -> ${onn})`); hit('hot'); }
    if (has('air')) { const prev = [...up] as Up; prev[p]--; const r0 = duel(d, prev, 'gargoyle', 4, 500).dealt, r1 = duel(d, up, 'gargoyle', 4, 500).dealt; ok(r1 > r0, `${w} reaches aircraft (${r0} -> ${r1})`); hit('air'); }
    if (has('bossDmg')) { const x = duel(d, up, 'moab', 3, 1e5); ok(x.dealt > 0 || !d.antiAir, w); hit('bossDmg'); }
  }
  console.log('  ', JSON.stringify(seen)); assert.deepEqual(bad, []);
});

part('support', () => { // farms, auras, cover, abilities, moving, discounts: what has no bullets to count
  { // farms: what a wave pays, by path
    const pay = (id: string, key: string, credits = 1000) => { const g = fresh(), t = place(g, id); t.setUp(g, cleanUp(key)); g.res.load({ credits, scrap: 0 }, true); g.hq.health.hp = 100; const b = g.incomeMul(); void b; g.onWaveEnd(); return { cr: g.res.credits - credits, scrap: g.res.dump().scrap, hq: g.hq.health.hp - 100 }; };
    for (const d of STAND.filter((t) => t.kind === 'farm')) for (let p = 0; p < 3; p++) for (let n = 1; n <= 3; n++) {
      const up: Up = [0, 0, 0]; up[p] = n; const f = buildTier(d, up).farm!, r = pay(d.id, upKey(up)); let want = f.waveBonus; if (f.interest) want += Math.min(f.interestCap!, Math.round(1000 * f.interest));
      assert(Math.abs(r.cr - want) <= 2, `${d.id} ${upKey(up)} pays ${r.cr} at the end of a wave, not ${want}`); assert.equal(r.scrap, f.scrapWave ?? 0, d.id); assert.equal(r.hq, f.hqHeal ?? 0, d.id);
    }
    assert(pay('money_monkey', '030', 1e5).cr <= buildTier(towerById('money_monkey'), [0, 3, 0]).farm!.waveBonus + 401, 'interest is capped');
    const g = fresh(), t = place(g, 'money_monkey'); t.setUp(g, [0, 0, 1]); g.units.length = 0; g.waves.start(g); const had = g.res.credits; run(g, 25, () => { g.enemies.length = 0; g.hq.health.hp = g.hq.health.max; }); assert(g.res.credits > had + 10, 'Direct Deposit pays without a collector'); assert.equal(t.farm!.crates, 0);
    const h = fresh(), many = Array.from({ length: 6 }, () => place(h, 'banana_drop')); many[5].setUp(h, [0, 2, 0]); many[4].setUp(h, [0, 1, 0]); assert(h.farmShare(many[4]) < 0.7); assert(h.farmShare(many[5]) >= 0.7 - 1e-9, 'Regulars keep their pay');
  }
  { // everyone close by: faster, harder
    const g = fresh(), a = place(g, 'star_emperor'); let near: Tower | null = null; const mk = (id: string) => { for (let r = 40; r < 200; r += 8) for (let k = 0; k < 16; k++) { const c = g.placementSpot(id, { x: a.x + Math.cos(k * 0.4) * r, y: a.y + Math.sin(k * 0.4) * r }); if (c) { const t = g.placeTower(id, c); if (t) return t; } } return null; };
    near = mk('sunflower'); assert(near); run(g, 0.6); const r0 = a.buffs.totals.ratePct, d0 = a.buffs.totals.dmgPct; near!.setUp(g, [3, 0, 0]); run(g, 0.6); assert(a.buffs.totals.ratePct > r0); eq(a.buffs.totals.dmgPct - d0, near!.t.aura!.dmgPct!, 'Solar Bloom damage');
    const c = mk('unsc_firebase')!; assert(c); c.setUp(g, [0, 0, 3]); run(g, 0.6); assert(a.buffs.totals.dmgPct >= c.t.cover!.dmgPct! - 1e-9, 'War Room'); assert(a.buffs.totals.bonusRangePct > 0.1);
    const dep = mk('unsc_depot'); if (dep) { const full = a.upCost(g, 0); dep.setUp(g, [0, 0, 3]); const cut = a.upCost(g, 0); assert(cut < full * 0.88 && cut > full * 0.8, `Field Workshop: ${full} -> ${cut}`); const had = g.res.credits; assert(a.upgrade(g, 0)); eq(had - g.res.credits, cut, 'pays the lower price'); }
  }
  { // Laser Sweep: sooner, then by itself
    const g = fresh(), t = place(g, 'super_monkey'), nl = g.nearestLane(t), q = g.paths[nl.lane].at(nl.d), max = t.abilityMax; t.setUp(g, [0, 0, 3]); assert(t.abilityMax < max * 0.55, `${max} -> ${t.abilityMax}`);
    const e = g.spawnEnemy('charger', nl.d, 0, nl.lane, 1); e.maxHp = e.hp = 1e6; const n = g.stats.abilities; t.abilityCd = 0; run(g, 3, () => pin(e, q.x, q.y)); assert(g.stats.abilities > n, 'goes off by itself');
  }
  { // the gunship hunts, the Gatling turns
    const g = fresh(), t = place(g, 'unsc_heli'); t.setUp(g, [0, 0, 3]); const lane = g.paths[g.nearestLane(t).lane], e = g.spawnEnemy('charger', 0, 0, 0, 1); e.maxHp = e.hp = 1e6; const ok = Array.from({ length: 60 }, (_, k) => lane.at(lane.length * (k + 1) / 62)).filter((q) => { const d = Math.hypot(q.x - t.x, q.y - t.y); return d < 850 && q.x > 200 && q.y > 200 && q.x < g.map.width - 200 && q.y < g.map.height - 200; }).sort((a, b) => Math.hypot(b.x - t.x, b.y - t.y) - Math.hypot(a.x - t.x, a.y - t.y)); const at = ok[0], d0 = Math.hypot(at.x - t.x, at.y - t.y); run(g, 8, () => pin(e, at.x, at.y)); assert(Math.hypot(at.x - t.x, at.y - t.y) < d0 - 60, `Hunter Patrol goes to them (${d0 | 0} -> ${Math.hypot(at.x - t.x, at.y - t.y) | 0}) `);
    const h = fresh(), r = place(h, 'repeater_gatling'); const nl = h.nearestLane(r), foes = [-90, 90].map((k) => h.paths[nl.lane].at(nl.d + k)); const aims = (up: Up) => { r.setUp(h, up); const s = new Set<number>(); for (const f of foes) { h.enemies.length = 0; const x = h.spawnEnemy('charger', nl.d, 0, nl.lane, 1); x.maxHp = x.hp = 1e6; run(h, 1.5, () => pin(x, f.x, f.y)); if (r.engaged) s.add(Math.round(r.aim * 10)); } return s.size; };
    assert(aims([0, 0, 0]) <= 1); assert.equal(aims([0, 0, 3]), 2, 'Free Turner follows both ways');
  }
  { // Charmcap: more converts, bigger ones, a burst when one falls
    const g = fresh(), t = place(g, 'hypno_shroom'), nl = g.nearestLane(t), q = g.paths[nl.lane].at(nl.d); t.setUp(g, [0, 3, 0]); let most = 0; run(g, 24, () => { if (g.enemies.length < 6) g.spawnEnemy('scavenger', nl.d, 0, nl.lane, 1); for (const e of g.enemies) pin(e, q.x, q.y); most = Math.max(most, t.hypno!.mine.filter((e) => e.alive).length); }); assert(most > 3, `the Choir holds ${most}`);
    t.setUp(g, [0, 0, 3]); const a = t.hypno!.mine.find((e) => e.alive)!; const v = g.spawnEnemy('charger', nl.d, 0, nl.lane, 1); v.maxHp = v.hp = 5000; if (a) { run(g, 0.2, () => { pin(v, q.x, q.y); pin(a, q.x + 12, q.y); }); const hp = v.hp; a.hp = 0.01; run(g, 2.5, () => { pin(v, q.x, q.y); a.x = q.x + 12; a.y = q.y; }); assert(v.hp < hp, 'converts burst'); }
  }
  { // on the road
    const g = fresh(), b = g.placeBarrier('wallnut_barrier', g.paths[0].at(700))!; const e = g.spawnEnemy('charger', 690, 0, 0, 1); e.maxHp = e.hp = 5000; b.setUp([0, 3, 0]); run(g, 2, () => { b.hp = b.maxHp; pin(e, b.x - 10, b.y); }); assert(e.hp < 5000, 'thorns'); const hp = e.hp; b.hp = 1; b.takeDamage(g, 5); assert(!b.alive); assert(e.hp < hp - 50, 'breaks with a blast');
    const s = g.placeBarrier('wallnut_barrier', g.paths[0].at(900))!; s.setUp([0, 0, 3]); s.takeDamage(g, 1e6); assert(s.alive && s.hp > 1, 'sprouts again'); s.takeDamage(g, 1e6); assert(!s.alive, 'once'); const f = g.spawnEnemy('charger', 1100, 0, 0, 1); f.maxHp = f.hp = 1e5; const s2 = g.placeBarrier('wallnut_barrier', g.paths[0].at(1100))!; s2.setUp([0, 0, 1]); run(g, 1, () => pin(f, s2.x - 8, s2.y)); assert(f.slowAmt >= 0.25, 'sap');
    const c = g.placeBarrier('cherry_pod', g.paths[0].at(1400))!; c.setUp([0, 3, 0]); const k = g.spawnEnemy('charger', 1400, 0, 0, 1); k.maxHp = k.hp = 1e5; let booms = 0, was = k.hp; run(g, 16, () => { pin(k, c.x, c.y); if (was - k.hp > 40) booms++; was = k.hp; }); assert.equal(booms, 4, 'the Berry Bush goes off four times'); assert(!c.alive);
    const p1 = g.placeBarrier('cherry_pod', g.paths[0].at(1700))!; p1.setUp([0, 0, 3]); const z = g.spawnEnemy('charger', 1700, 0, 0, 1); z.maxHp = z.hp = 1e5; let st = 0; run(g, 1.2, () => { z.x = p1.x; z.y = p1.y; st = Math.max(st, z.stunT); }); assert(st > 1.9, `Brain Freeze holds a heavy ${st}`);
  }
});

part('fusion', () => {
  const g = fresh(), twin = (id: string, id2 = id): [Tower, Tower] | null => { const a = place(g, id); for (let r = 20; r < 160; r += 4) for (let k = 0; k < 24; k++) { const c = g.placementSpot(id2, { x: a.x + Math.cos(k * 0.262) * r, y: a.y + Math.sin(k * 0.262) * r }); if (c && Math.hypot((c.x ?? 0) - a.x, (c.y ?? 0) - a.y) <= g.towerRadius(id) + g.towerRadius(id2) + 20) { const b = g.placeTower(id2, c); if (b) return [a, b]; } } g.sellTower(a); return null; };
  for (const id of ['dart_monkey', 'unsc_heli', 'tesla_coil', 'sunflower']) {
    const pair = twin(id); assert(pair, `${id}: two side by side`); const [a, b] = pair!; assert.equal(g.fusionPartner(a), null); a.setUp(g, [3, 1, 0]); b.setUp(g, [0, 3, 0]); assert.equal(g.fusionPartner(a), null, 'different paths do not fuse'); assert(!g.fuseTowers(a, b)); b.setUp(g, [2, 0, 0]); assert.equal(g.fusionPartner(a), null, 'an unfinished one does not fuse');
    b.setUp(g, [3, 0, 2]); assert.equal(g.fusionPartner(a), b); const had = g.res.credits, inv = a.invested + b.invested, was = a.t; assert(g.fuseTowers(a, b)); eq(had - g.res.credits, fusionFee(a.data, [3, 1, 0]), 'fee'); assert(a.fused && !b.alive); assert.equal(upKey(a.up), '310'); assert.equal(a.t, fusedTier(a.data, a.up)); if (was.combat) assert(a.t.combat!.damage > was.combat.damage); assert(a.invested >= inv);
    assert(a.upgrade(g, 1), 'a fused tower may still finish its second path'); assert.equal(upKey(a.up), '320'); assert(a.fused); assert(!a.canUp(2)); g.sellTower(a);
  }
  for (const r of RECIPES) { const pair = twin(r.a, r.b[0]); assert(pair, r.id); const [a, b] = pair!; assert.equal(g.recipePartner(a), null); a.setUp(g, [0, 0, 3]); b.setUp(g, [0, 3, 0]); const rp = g.recipePartner(a); assert.equal(rp?.r.id, r.id, 'any finished path on both'); const t = g.fuseRecipe(a, b); assert(t && t.data.id === r.id && t.alive); assert.deepEqual(t!.open, []); assert(!t!.upgrade(g)); run(g, 0.3); g.sellTower(t!); }
});

part('saves', () => {
  const g = fresh(), t1 = place(g, 'dart_monkey'), t2 = place(g, 'tesla_coil'), t3 = place(g, 'banana_drop'); t1.setUp(g, [2, 3, 0]); t2.setUp(g, [0, 1, 2]); const br = g.placeBarrier('wallnut_barrier', g.paths[0].at(800))!; br.setUp([2, 0, 0]); br.hp -= 30;
  const s = JSON.parse(JSON.stringify(snapshot(g, 'medium' as never))) as SaveData, h = fresh(); applySave(h, s); for (const [a, id] of [[t1, 'dart_monkey'], [t2, 'tesla_coil'], [t3, 'banana_drop']] as const) { const b = h.towers.find((x) => x.data.id === id)!; assert.equal(upKey(b.up), upKey(a.up)); assert.equal(b.t.name, a.t.name); }
  assert.equal(h.barriers.length, 1); assert.equal(upKey(h.barriers[0].up), '200'); eq(h.barriers[0].hp, Math.ceil(br.hp), 'the Oakshield keeps its scars'); assert.equal(Math.floor(h.res.credits), Math.floor(g.res.credits));
  // from before the paths: tiers and branches
  const old = (tier: number, br?: number, fu?: number) => { const o = JSON.parse(JSON.stringify(s)) as SaveData; delete (o as { road?: unknown }).road; o.towers = [{ ...o.towers[0], tier, br, fu } as never]; delete (o.towers[0] as { up?: string }).up; const k = fresh(); applySave(k, o); assert.equal(k.towers.length, 1); return k.towers[0]; };
  assert.equal(upKey(old(0).up), '000'); assert.equal(upKey(old(1).up), '200'); assert.equal(upKey(old(2).up), '300'); assert.equal(upKey(old(2, 1).up), '030'); assert.equal(upKey(old(2, 0).up), '300'); const f = old(2, 1, 1); assert(f.fused && upKey(f.up) === '030');
  assert.equal(upKey(upFromTier(9, 5)), '300');
});

part('modes', () => { // a purchase of every path in every mode, by hand and by the AI squad
  { const g = fresh(); g.mode = 'versus' as never; g.versus = new Versus(300, 0, 1) as never; const t = place(g, 'unsc_autoturret'); buy(g, t, [2, 3, 0]); run(g, 2); }
  for (const [name, o] of [['timed', { minutes: 10 }], ['no limit', { minutes: -1 }], ['Hive Rounds', { minutes: 0, hiveRounds: true }], ['Last Signal', { minutes: 0, rounds: true }]] as const) {
    const g = new Game(resolveMap('tropical')); g.mode = 'overrun' as never; const ov = new Overrun(g, { humans: [0], localPid: 0, bots: 0, ...o }); assert.equal(ov.action(0, 'pick', { id: 'marine' }), ''); ov.pack = { update() {}, heading: () => null, size: 0, steered: 0 } as never; ov.noSpawn = true; ov.noEvents = true;
    const p = ov.me!, u = p.unit!, keep = () => { u.health.hp = u.health.max; u.dropT = 0; }; run(g, 0.5, keep); assert.equal(ov.phase, 'live', name);
    for (const it of OV_SHOP) { if (isLine(it.id)) continue; // every tower survival sells
      p.points = 1e6; let why = 'no spot'; for (let d = 60; d < 420 && why; d += 20) for (let a = 0; a < 24 && why; a++) why = ov.place(p, it.id, { x: u.x + Math.cos(a * 0.262) * d, y: u.y + Math.sin(a * 0.262) * d }); if (why) { if (/water/i.test(why)) continue; assert.fail(`${name} ${it.id}: ${why}`); }
      const t = g.towers.find((x) => x.data.id === it.id)!, x0 = u.x, y0 = u.y; u.x = t.x + 20; u.y = t.y; let spent = 0;
      for (const b of [0, 0, 1, 1, 0]) { const c = ov.towerUpCost(t, b); assert(c > 0 && isFinite(c) && c % 10 === 0 || isFinite(c), `${name} ${it.id}`); p.points = c - 1; assert.match(ov.action(0, 'upgrade', { uid: t.uid, b }), /Need/); p.points = c; assert.equal(ov.action(0, 'upgrade', { uid: t.uid, b }), '', `${name} ${it.id} path ${b}`); assert.equal(p.points, 0); spent += c; }
      assert.equal(upKey(t.up), '320'); assert.notEqual(ov.action(0, 'upgrade', { uid: t.uid, b: 2 }), ''); assert.notEqual(ov.action(0, 'upgrade', { uid: t.uid, b: 7 }), ''); const back = ov.towerSell(t); assert(Math.abs(back - (ov.shopCost(it) + spent) / 2) <= 1, `${name} ${it.id} sells for ${back}`);
      u.x = x0; u.y = y0; run(g, 0.2, keep); u.x = t.x; u.y = t.y; p.points = 0; assert.equal(ov.action(0, 'sell', { uid: t.uid }), ''); assert.equal(p.points, back); u.x = x0; u.y = y0;
    }
    if (name === 'timed' || name === 'Hive Rounds') { // the room's copy: comes back with its upgrades; one from before the paths too
      p.points = 1e6; let why = 'x'; for (let d = 60; d < 400 && why; d += 20) for (let a = 0; a < 24 && why; a++) why = ov.place(p, 'unsc_autoturret', { x: u.x + Math.cos(a * 0.262) * d, y: u.y + Math.sin(a * 0.262) * d }); const t = g.towers[0]; t.setUp(g, [1, 0, 3]); const ck = JSON.parse(JSON.stringify(ov.checkpoint())) as OvSave; assert(ck);
      for (const [cut, want] of [[false, '103'], [true, '030']] as const) { const c = JSON.parse(JSON.stringify(ck)) as OvSave; if (cut) { c.tw[0] = c.tw[0].slice(0, 6) as never; c.tw[0][3] = 2; c.tw[0][4] = 1; } const g2 = new Game(resolveMap('tropical')); g2.mode = 'overrun' as never; const o2 = new Overrun(g2, { humans: [0], localPid: 0, bots: 0, ...o }); o2.restore(c); assert.equal(g2.towers.length, 1); assert.equal(upKey(g2.towers[0].up), want); }
    }
  }
});

part('tank', () => { // the Battle Tank keeps its single line: tier 2, then one of two last tiers, with the prices and numbers it always had
  const T = 'unsc_tank', d = towerById(T), twin = (g: Game, a: Tower) => { for (let r = 40; r < 260; r += 6) for (let k = 0; k < 24; k++) { const c = g.placementSpot(T, { x: a.x + Math.cos(k * 0.262) * r, y: a.y + Math.sin(k * 0.262) * r }); if (c && Math.hypot((c.x ?? 0) - a.x, (c.y ?? 0) - a.y) <= g.towerRadius(T) * 2 + 20) { const b = g.placeTower(T, c); if (b) return b; } } throw new Error('no room for a second tank'); };
  assert.deepEqual(allBuilds(T).map(upKey), ['000', '200', '300', '030']);
  for (const [b, key, name, dmg, rate, range, splash] of [[0, '300', 'Siege Breaker', 22.8, 0.75, 275, 74.1], [1, '030', 'Hunter Killer', 20, 0.91, 286, 65]] as const) {
    const g = fresh(), t = place(g, T); assert.equal(t.t.combat!.splash, 45); assert.deepEqual(t.open, [0]); assert(!t.upgrade(g, 1) && !t.upgrade(g, 2)); assert.deepEqual(pathRows(T, t.up).map((r) => [r.p, r.step?.name]), [[0, 'Main Battle Tank']]);
    let had = g.res.credits; assert(t.upgrade(g, 0)); eq(had - g.res.credits, 950, 'tier 2'); assert.equal(t.tier, 1); assert.equal(t.t.name, 'Main Battle Tank'); assert.deepEqual(t.open, [0, 1]); assert.deepEqual(pathRows(T, t.up).map((r) => r.step?.name), ['Siege Breaker', 'Hunter Killer']); assert.equal(t.after(b).name, name);
    had = g.res.credits; assert(t.upgrade(g, b)); eq(had - g.res.credits, 2200, name); assert.equal(upKey(t.up), key); assert.equal(t.tier, 2); assert.equal(t.t.name, name); assert.deepEqual(t.open, []); assert(!t.upgrade(g) && !t.upgrade(g, 1 - b)); assert.equal(t.invested, 1100 + 950 + 2200);
    const c = t.t.combat!; eq(c.damage, dmg, 'damage'); eq(c.fireRate, rate, 'rate'); eq(c.range, range, 'range'); eq(c.splash!, splash, 'splash'); eq(c.secondary!.damage, 1.5, 'roof gunner'); assert.equal(t.elem, 'burn');
    const s = JSON.parse(JSON.stringify(snapshot(g, 'medium' as never))) as SaveData, back = (x: SaveData) => { const h = fresh(); applySave(h, x); return h.towers[0]; }; assert.equal(upKey(back(s).up), key); assert.equal(back(s).t.name, name);
    const o = JSON.parse(JSON.stringify(s)) as SaveData; o.towers = [{ ...o.towers[0], tier: 2, br: b } as never]; delete (o.towers[0] as { up?: string }).up; assert.equal(upKey(back(o).up), key, 'a save from before the paths'); (o.towers[0] as { tier: number }).tier = 1; assert.equal(upKey(back(o).up), '200');
    const t2 = twin(g, t); t2.setUp(g, [...(b ? [3, 0, 0] : [0, 3, 0])] as Up); assert.equal(g.fusionPartner(t), null); t2.setUp(g, t.up); assert.equal(g.fusionPartner(t), t2); had = g.res.credits; assert(g.fuseTowers(t, t2)); eq(had - g.res.credits, 1700, 'fusion fee'); assert(t.fused); assert.equal(t.t.name, name + ' ★ Fused'); assert.deepEqual(t.open, []); assert(back(JSON.parse(JSON.stringify(snapshot(g, 'medium' as never))) as SaveData).fused);
    const v = fresh(), w = place(v, T); w.setUp(v, t.up); const nl = v.nearestLane(w), q = v.paths[nl.lane].at(nl.d), e = v.spawnEnemy('charger', nl.d, 0, nl.lane, 1); e.maxHp = e.hp = 1e5; run(v, 6, () => pin(e, q.x, q.y)); assert(e.hp < 1e5 - 50, 'it shoots'); assert(e.el.burn > 0, 'and burns');
  }
  for (let s = 0; s < 6; s++) { const u = fresh(), t = place(u, T); assert(t.upgrade(u)); assert(t.upgrade(u)); assert(t.main != null); assert(!t.upgrade(u)); }
  for (const bad of ['110', '320', '333', '100', 'x', null]) assert(allBuilds(T).some((u) => upKey(u) === upKey(cleanUp(bad, T))));
  { const g = fresh(); g.mode = 'versus' as never; g.versus = new Versus(300, 0, 1) as never; const t = place(g, T); assert(t.upgrade(g, 0) && t.upgrade(g, 1)); run(g, 2); }
  const it = OV_SHOP.find((s) => s.id === T);
  if (it) for (const b of [0, 1]) {
    const g = new Game(resolveMap('tropical')); g.mode = 'overrun' as never; const ov = new Overrun(g, { humans: [0], localPid: 0, bots: 0, minutes: 10 }); ov.action(0, 'pick', { id: 'marine' }); ov.pack = { update() {}, heading: () => null, size: 0, steered: 0 } as never; ov.noSpawn = true; ov.noEvents = true; const p = ov.me!, u = p.unit!; run(g, 0.5);
    p.points = 1e6; let why = 'x'; for (let r = 60; r < 600 && why; r += 20) for (let a = 0; a < 24 && why; a++) why = ov.place(p, T, { x: u.x + Math.cos(a * 0.262) * r, y: u.y + Math.sin(a * 0.262) * r }); assert.equal(why, ''); const t = g.towers[0]; u.x = t.x + 20; u.y = t.y;
    assert.equal(ov.towerUpCost(t, 0), Math.round((950 / 1100) * it.cost / 10) * 10); assert.notEqual(ov.action(0, 'upgrade', { uid: t.uid, b: 1 }), ''); assert.equal(ov.action(0, 'upgrade', { uid: t.uid, b: 0 }), ''); assert.equal(ov.towerUpCost(t, b), it.cost * 2 - (it.cost * 2) % 10); assert.equal(ov.action(0, 'upgrade', { uid: t.uid, b }), ''); assert.equal(upKey(t.up), b ? '030' : '300'); assert.equal(ov.action(0, 'upgrade', { uid: t.uid, b: 0 }), 'Already fully upgraded');
    const g2 = new Game(resolveMap('tropical')); g2.mode = 'overrun' as never; const o2 = new Overrun(g2, { humans: [0], localPid: 0, bots: 0, minutes: 10 }); o2.restore(JSON.parse(JSON.stringify(ov.checkpoint())) as OvSave); assert.equal(upKey(g2.towers[0].up), upKey(t.up));
  }
  console.log('   survival', it ? `sells it for ${it.cost} ★` : 'does not sell it');
});

part('bots', () => { // AI squadmates walk to their towers and follow a sensible plan to the end
  const g = new Game(resolveMap('tropical')); g.mode = 'overrun' as never; const ov = new Overrun(g, { humans: [0], localPid: 0, bots: 3, minutes: 10 }); ov.action(0, 'pick', { id: 'marine' }); ov.pack = { update() {}, heading: () => null, size: 0, steered: 0 } as never; ov.noSpawn = true; ov.noEvents = true;
  run(g, 90, () => { for (const p of ov.players) if (p.unit) { p.unit.health.hp = p.unit.health.max; if (p.bot) p.points = Math.max(p.points, 5000); } });
  const mine = g.towers.filter((t) => t.alive && ov.player(t.owner)?.bot), ups = mine.map((t) => upKey(t.up)); console.log('  ', ups.join(' ')); assert(mine.length >= 3); assert(ups.filter((u) => u !== '000').length >= 2, 'they upgrade'); assert(mine.every((t) => upKey(cleanUp(t.up)) === upKey(t.up)));
});

part('online', () => { // a host and a guest in one process, wired to each other: buying, seeing, selling, wallets, a late joiner
  type Msg = Record<string, unknown>; const net = (role: 'host' | 'client') => ({ role, code: 'TEST', run: 1, conns: new Map<number, unknown>(), cards: new Map(), onMsg: (_p: number, _m: Msg) => {}, onLeave: () => {}, onJoin: () => {}, onStatus: () => {}, close() {}, lockSlots() {}, send(_p: number, _m: Msg) {}, broadcast(_m: Msg) {} });
  for (const mode of ['coop', 'versus'] as const) {
    const S: MpSettings = { ...DEFAULT_SETTINGS, mode, credits: 60000, waveTimer: 0, hostRole: mode === 'versus' ? 'invader' : 'defender' }, P = [{ pid: 0, name: 'A', ready: true }, { pid: 1, name: 'B', ready: true }];
    const hn = net('host'), cn = net('client'), wire = (m: Msg) => JSON.parse(JSON.stringify(m)) as Msg; hn.conns.set(1, {}); cn.conns.set(0, {});
    const hg = new Game(resolveMap('tropical')), cg = new Game(resolveMap('tropical')); const host = new Sync(hg, hn as never, S, P, 0), guest = new Sync(cg, cn as never, S, P, 1); // (the guest is the one whose clicks count: it was made last)
    hn.send = hn.broadcast = ((...a: unknown[]) => { cn.onMsg(0, wire(a[a.length - 1] as Msg)); }) as never; cn.send = ((_: number, m: Msg) => hn.onMsg(1, wire(m))) as never;
    const tick = (s: number) => { for (let t = 0; t < s; t += DT) { hg.update(DT); host.update(DT); cg.update(DT); } };
    tick(0.4); const at = spot(cg, 'dart_monkey'), c = cg.placementSpot('dart_monkey', at)!; cg.placeTower('dart_monkey', c); tick(0.4); const ht = hg.towers.find((t) => t.owner === 1)!, ct = cg.towers[0]; assert(ht && ct, `${mode}: the guest's tower stands on both sides`);
    const paid = () => host.creditsOf(1); let had = paid(), others = host.creditsOf(0);
    for (const p of [0, 0, 1, 0, 1]) { const cost = ct.upCost(cg, p); assert(isFinite(cost)); assert(ct.upgrade(cg, p)); tick(0.3); assert.equal(upKey(ct.up), upKey(ht.up)); eq(had - paid(), cost, `${mode} pays`); had = paid(); } assert.equal(upKey(ht.up), '320'); assert.equal(ct.t.name, ht.t.name); assert.equal(ct.invested, ht.invested); assert.equal(ct.sellValue, ht.sellValue); assert.equal(host.creditsOf(0), others);
    assert(!ct.upgrade(cg, 2) || (tick(0.3), upKey(ht.up) === '320'), 'the third path stays shut'); tick(0.3); assert.equal(upKey(ct.up), '320');
    cg.placeBarrier('wallnut_barrier', cg.paths[0].at(900)); tick(0.4); const cb = cg.barriers[0], hb = hg.barriers[0]; assert(cb && hb); had = paid(); const bc = cb.upCost(cg, 1); cb.upgrade(cg, 1); tick(0.3); assert.equal(upKey(hb.up), '010'); assert.equal(upKey(cb.up), '010'); eq(had - paid(), bc, 'the Oakshield upgrade'); assert.equal(cb.maxHp, hb.maxHp);
    { host.exec(0, 'placeTower', ['unsc_tank', hg.placementSpot('unsc_tank', spot(hg, 'unsc_tank'))]); tick(0.3); const mine = hg.towers.find((t) => t.data.id === 'unsc_tank'), seen = cg.towers.find((t) => t.data.id === 'unsc_tank'); if (mode === 'coop') assert(mine && seen); if (mine && seen) { for (const [p, key] of [[0, '200'], [1, '030']] as const) { host.exec(0, 'tw.upgrade', [mine, p]); tick(0.3); assert.equal(upKey(mine.up), key); assert.equal(upKey(seen.up), key, 'the guest sees the tank grow'); assert.equal(seen.t.name, mine.t.name); } host.exec(0, 'sellTower', [mine]); tick(0.3); } others = host.creditsOf(0); }
    if (mode === 'coop') { // not somebody else's
      host.exec(0, 'placeTower', ['tesla_coil', hg.placementSpot('tesla_coil', spot(hg, 'tesla_coil'))]); tick(0.3); const mine = hg.towers.find((t) => t.owner === 0)!, seen = cg.towers.find((t) => t.owner === 0)!; assert(mine && seen); seen.upgrade(cg, 0); tick(0.3); assert.equal(upKey(mine.up), '000', "a guest can't upgrade the host's tower"); host.exec(0, 'tw.upgrade', [mine, 2]); tick(0.3); assert.equal(upKey(seen.up), '001');
      others = host.creditsOf(1);
    }
    const lg = new Game(resolveMap('tropical')), ln = net('client'); const late = new Sync(lg, ln as never, S, P, 1); hn.send = hn.broadcast = ((...a: unknown[]) => { ln.onMsg(0, wire(a[a.length - 1] as Msg)); }) as never; for (let t = 0; t < 0.4; t += DT) { hg.update(DT); host.update(DT); } assert.equal(upKey(lg.towers.find((t) => t.owner === 1)!.up), '320', 'somebody who comes back sees the upgrades'); assert.equal(upKey(lg.barriers[0].up), '010');
    assert.deepEqual(host.digest().towers ?? null, late.digest().towers ?? null); void guest; for (const s of [host, guest, late]) s.dispose();
  }
});
console.log('paths: all good');
