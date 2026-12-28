// t247 lighthouses on land in every mode, and the destroyer's missiles, without a browser: npx tsx tests/coast_unit.ts [morro|tropical]
import assert from 'node:assert/strict';
import { Game, MISSILE } from '../src/game/Game';
import { applySave, snapshot } from '../src/game/Save';
import { resolveMap } from '../src/data/maps';
import { TOWERS } from '../src/data/towers';
import { OV_SHOP, RND } from '../src/overrun/data';
import { Versus } from '../src/net/Versus';
import { Overrun } from '../src/overrun/Overrun';
import type { Enemy } from '../src/entities/Enemy';
import type { Tower } from '../src/entities/Tower';

const LIGHT = 'unsc_beacon', SHIP = 'unsc_destroyer';
let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const run = (g: Game, s: number, each?: () => void) => { for (let t = 0; t < s; t += 1 / 30) { each?.(); g.update(1 / 30); } };
const fresh = (map: string) => { const g = new Game(resolveMap(map)); g.res.load({ credits: 1e6, scrap: 1e4 }, true); return g; };
/** The free spot for `id` closest to a lane, dry or wet, and how far along that lane it lies. */
function spot(g: Game, id: string, wet: boolean) {
  let best: { x: number; y: number; lane: number; d: number } | null = null, bd = Infinity;
  for (let y = 60; y < g.map.height - 60; y += 40) for (let x = 60; x < g.map.width - 60; x += 40) {
    if (g.isWaterAt(x, y) !== wet) continue; const nl = g.nearestLane({ x, y }); if (nl.dist >= bd || nl.d < 200 || nl.d > g.paths[nl.lane].length - 250 || !g.spotOk(id, x, y)) continue;
    if (!wet && g.nearWater(x, y, 120)) continue; // well inland: not a shore spot under another name
    bd = nl.dist; best = { x, y, lane: nl.lane, d: nl.d };
  }
  assert(best, `${g.map.id}: a ${wet ? 'water' : 'land'} spot for ${id}`); return best!;
}
const place = (g: Game, id: string, s: { x: number; y: number }) => { const c = g.placementSpot(id, s); assert(c); const t = g.placeTower(id, c!); assert(t, id); return t!; };
const pin = (g: Game, e: Enemy, at: { x: number; y: number }) => { e.stunT = 1; e.x = at.x; e.y = at.y; };
const only = process.argv[2];

for (const map of ['morro', 'tropical']) {
  if (only && only !== map) continue; console.log(map);
  { // where things may stand
    const g = fresh(map), n = { land: 0, dart: 0, water: 0, shipLand: 0, dartWater: 0, lane: 0 };
    for (let y = 24; y < g.map.height; y += 48) for (let x = 24; x < g.map.width; x += 48) { const w = g.isWaterAt(x, y), L = g.spotOk(LIGHT, x, y); if (w) { if (L) n.water++; if (g.spotOk('dart_monkey', x, y)) n.dartWater++; } else { if (L) n.land++; if (g.spotOk('dart_monkey', x, y)) n.dart++; if (g.spotOk(SHIP, x, y)) n.shipLand++; } }
    for (const p of g.paths) for (let d = 0; d < p.length; d += 40) if (g.spotOk(LIGHT, p.at(d).x, p.at(d).y)) n.lane++;
    console.log('  spots', JSON.stringify(n)); assert(n.land > n.dart * 0.6, 'the lighthouse stands on most ground a small tower can'); assert(n.water > 1000, 'and still on water'); assert.equal(n.shipLand, 0, 'the destroyer stays on water'); assert.equal(n.dartWater, 0); assert.equal(n.lane, 0, 'never on the road');
  }
  for (const mode of ['solo', 'coop', 'versus'] as const) { // the lanes: it is built inland, burns a bug down, and the heat builds up
    const g = fresh(map); g.mode = mode as never; if (mode === 'versus') g.versus = new Versus(300, 0, 1) as never;
    const s = spot(g, LIGHT, false), t = place(g, LIGHT, s), e = g.spawnEnemy('charger', s.d, 0, s.lane, 1); e.maxHp = e.hp = 1e5; const at = g.paths[s.lane].at(s.d);
    run(g, 2, () => pin(g, e, at)); const a = 1e5 - e.hp; run(g, 2, () => pin(g, e, at)); const m = e.hp; run(g, 2, () => pin(g, e, at)); const b = m - e.hp; // (2 s in between: next to each other a lucky crit can hide the build-up) assert(a > 5 && b > a, `${mode}: ${a} then ${b}`); assert.equal(t.combat!.beamTo, e); console.log(`  ${mode}: on land, ${Math.round(a)} damage in the first 2 s, ${Math.round(b)} in seconds 5 and 6`);
  }
  { // a saved game brings it back where it stood
    const g = fresh(map), s = spot(g, LIGHT, false), t = place(g, LIGHT, s), h = fresh(map); applySave(h, JSON.parse(JSON.stringify(snapshot(g, '' as never)))); const q = h.towers.find((o) => o.data.id === LIGHT); assert(q && Math.hypot(q.x - t.x, q.y - t.y) < 1, 'saved and loaded on land');
  }
  for (const [name, o] of [['timed survival', { minutes: 10 }], ['survival without a limit', { minutes: -1 }], ['Hive Rounds', { minutes: 0, hiveRounds: true }], ['Last Signal', { minutes: 0, rounds: true }]] as const) {
    const g = new Game(resolveMap(map)); g.mode = 'overrun' as never; const ov = new Overrun(g, { humans: [0], localPid: 0, bots: 0, ...o }); assert.equal(ov.action(0, 'pick', { id: 'marine' }), ''); ov.pack = { update() {}, heading: () => null, size: 0, steered: 0 } as never; ov.noSpawn = true; ov.noEvents = true;
    const p = ov.me!, u = p.unit!, keep = () => { u.health.hp = u.health.max; u.dropT = 0; }; run(g, 0.5, keep); assert.equal(ov.phase, 'live', name); u.manual = { mx: 0, my: 0, aim: 0, fire: false, target: null } as never;
    const it = OV_SHOP.find((q) => q.id === LIGHT)!, cost = ov.shopCost(it); assert.equal(cost, it.cost * ('hiveRounds' in o ? RND.shopMul : 1)); assert(!OV_SHOP.some((q) => q.id === SHIP), 'the destroyer is not a survival tower');
    let why = 'no spot', at = { x: 0, y: 0 }; p.points = cost - 1; assert(/Need/.test(ov.place(p, LIGHT, { x: u.x + 80, y: u.y }))); p.points = cost + 5e4;
    for (let d = 60; d < 500 && why; d += 20) for (let a = 0; a < 24 && why; a++) { at = { x: u.x + Math.cos(a * 0.262) * d, y: u.y + Math.sin(a * 0.262) * d }; if (!g.isWaterAt(at.x, at.y)) why = ov.place(p, LIGHT, at); }
    assert.equal(why, '', name); const t = g.towers.find((q) => q.data.id === LIGHT) as Tower; assert(!g.isWaterAt(t.x, t.y)); assert.equal(p.points, 5e4);
    const spots = { x: t.x + 120, y: t.y }, e = ov.spawnMob('hunter', spots, 1)!; e.maxHp = e.hp = 1e5; run(g, 3, () => { keep(); pin(g, e, spots); }); assert(1e5 - e.hp > 20, `${name}: it burns ${1e5 - e.hp}`);
    u.x = t.x + 30; u.y = t.y; assert.equal((ov as unknown as { manageTower(...a: unknown[]): string }).manageTower(p, 'upgrade', t.uid, 0), '', name); assert.equal(t.tier, 1);
    console.log(`  ${name}: ${cost} ★, ${Math.round(Math.hypot(at.x - u.x, at.y - u.y) * ov.S)} m away, ${Math.round(1e5 - e.hp)} damage in 3 s`);
  }
  { // the destroyer's missiles: up, over, down, with the blast where they land
    const g = fresh(map), s = spot(g, SHIP, true), t = place(g, SHIP, s), at = { x: t.x + 190, y: t.y - 60 }; assert(g.isWaterAt(t.x, t.y));
    for (let tier = 0; tier < 3; tier++) {
      if (tier) t.raise(g, 0); g.projectiles.length = 0; const c = t.t.combat!, e = g.spawnEnemy('charger', 0, 0, 0, 1), mate = g.spawnEnemy('charger', 0, 0, 0, 1), far = g.spawnEnemy('charger', 0, 0, 0, 1); for (const q of [e, mate, far]) q.maxHp = q.hp = 1e5;
      const hold = () => { pin(g, e, at); pin(g, mate, { x: at.x + 20, y: at.y + 10 }); pin(g, far, { x: at.x + 40 + c.splash! * 2 + 40, y: at.y }); }; hold(); g.towerFire(t, [e], c, 1);
      const L = g.projectiles.filter((p) => p.o.kind === 'missile'), n = c.shots ?? 1; assert.equal(L.length, n); const p = L[0], hs: number[] = [], xs: number[] = [], as: number[] = []; t.disabledT = 99;
      while (p.alive) { hold(); g.update(1 / 60); if (p.alive) { hs.push(p.height); xs.push(Math.hypot(p.x - t.x, p.y - t.y + 16)); as.push(p.angle); } assert(hs.length < 300); }
      const top = hs.indexOf(Math.max(...hs)), k = hs.length, D = Math.hypot(at.x - t.x, at.y - t.y + 16); for (let i = 1; i < k; i++) assert(i <= top ? hs[i] >= hs[i - 1] : hs[i] <= hs[i - 1], 'one climb, one drop');
      assert(top > k * 0.4 && top < k * 0.6); assert(hs[top] > MISSILE.arc); const q = Math.floor(k * 0.15); assert(hs[q] > xs[q] * 2, `leaves the deck almost straight up (${hs[q] | 0} up, ${xs[q] | 0} across)`); assert(hs[k - 1 - q] > (D - xs[k - 1 - q]) * 2, 'and comes down almost straight'); assert(as[2] < -1 && as[2] > -2.2, 'nose up'); assert(as[k - 2] > 1 && as[k - 2] < 2.2, 'nose down');
      for (let i = 0; i < 30; i++) { hold(); g.update(1 / 60); } t.disabledT = 0; assert(1e5 - e.hp >= c.damage * n * 0.99, 'hits what it was fired at'); assert(mate.hp < 1e5, 'and who stands beside it'); assert.equal(far.hp, 1e5, 'not who stands clear');
      console.log(`  missile tier ${tier + 1}: ${n} a volley, ${(k / 60).toFixed(2)} s, ${Math.round(hs[top] * g.map.mpp!)} m up`); for (const z of [e, mate, far]) z.alive = false; run(g, 0.1);
    }
    // balloons too; and in a guest's game the missile flies but the host decides who is hurt
    const b = g.spawnEnemy('moab', 0, 0, 0, 1), hp = b.hp + b.shield; const hold = () => pin(g, b, at); run(g, 4, hold); assert(b.hp + b.shield < hp, 'reaches balloons');
    const c = fresh(map), t2 = place(c, SHIP, s), f = c.spawnEnemy('charger', 0, 0, 0, 1), h0 = f.hp; c.net = 'client' as never; pin(c, f, at); c.towerFire(t2, [f], t2.t.combat!, 1); assert(c.projectiles.some((p) => p.o.kind === 'missile')); run(c, 3, () => pin(c, f, at)); assert.equal(f.hp, h0);
  }
}
assert.deepEqual(TOWERS.filter((t) => t.placeOn === 'amphibious').map((t) => t.id), [LIGHT]);
console.log('coast: all good');
