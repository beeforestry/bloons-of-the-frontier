// t258, without a browser: hundreds of towers, anywhere on the map, on the host's and on a guest's side. npx tsx tests/towers_unit.ts
import assert from 'node:assert/strict';
import { Game, TOWER_MAX } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { TOWERS } from '../src/data/towers';
import { Overrun } from '../src/overrun/Overrun';
import { OV_SHOP } from '../src/overrun/data';
import { Sync } from '../src/net/Sync';
import { PROX, proxReach, updateProximity } from '../src/systems/Proximity';
import { inRange, pickTarget } from '../src/systems/TargetingSystem';
import { TargetingMode } from '../src/core/types';
let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const g0 = globalThis as Record<string, unknown>; const mem = new Map<string, string>(); g0.localStorage ??= { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) };
const MIX = TOWERS.filter((t) => (t.placeOn ?? 'land') === 'land' && (t.footprint ?? 1) === 1 && t.kind !== 'path' && t.kind !== 'farm').map((t) => t.id);
const fill = (g: Game, n: number, step = 24) => { let k = 0; const from = g.towers.length; for (let x = 20; x < g.map.width && g.towers.length - from < n; x += step) for (let y = 20; y < g.map.height && g.towers.length - from < n; y += step) { const id = MIX[k % MIX.length]; if (g.spotOk(id, x, y)) { g.res.load({ credits: 1e7, scrap: 0 }, true); if (g.placeTower(id, { ...g.grid.worldToCell({ x, y }), x, y })) k++; } } return g.towers.length - from; };

for (const map of ['morro', 'tropical']) {
  { // tower defense: far past any number a match reaches, up to the guard; then a plain reason, and selling one makes room
    const g = new Game(resolveMap(map)); assert.equal(fill(g, 1e9, 20), TOWER_MAX, 'the guard is the only number'); assert(g.towersFull);
    const free = { x: 0, y: 0 }; assert.match(g.spotWhy(MIX[0], g.hq.x + 300, g.hq.y), /all the game can carry/); assert.equal(g.placementSpot(MIX[0], free), null);
    const t0 = performance.now(); for (let i = 0; i < 40; i++) g.update(1 / 20); const ms = (performance.now() - t0) / 40; assert(ms < 60, `${ms.toFixed(1)} ms a step with ${TOWER_MAX} towers`);
    const s = g.towers[5], at = { x: s.x, y: s.y }; g.sellTower(s); assert(!g.towersFull); assert(g.placementSpot(s.data.id, at)); console.log(`  ${map}: ${TOWER_MAX} towers ok, ${ms.toFixed(1)} ms a step`);
  }
  { // the same neighbours and the same targets as the plain way of looking
    const g = new Game(resolveMap(map)); fill(g, 260, 34); updateProximity(g); let some = 0;
    for (const t of g.towers) { let e = null, ed = Infinity, s = null, sd = Infinity; if (t.t.combat) for (const o of g.towers) { if (o === t || o.disabled) continue; const d = Math.hypot(o.x - t.x, o.y - t.y); if (d > proxReach(g, t, o)) continue; if (o.elem && PROX.elems.includes(o.elem) && o.elem !== t.elem && o.t.combat?.status && d < ed) { ed = d; e = o; } if (o.t.aura && o.data.kind !== 'combat' && d < sd) { sd = d; s = o; } }
      assert.equal(t.prox?.elemFrom ?? null, e); assert.equal(t.prox?.support ?? null, s); if (e || s) some++; }
    assert(some > 20, `${some} with a neighbour`);
    for (let i = 0; i < 60; i++) g.spawnEnemy(['charger', 'hunter', 'red'][i % 3], g.paths[0].length * Math.random(), 0, 0, 1);
    for (const mode of Object.values(TargetingMode)) for (const t of g.towers.slice(0, 60)) { const f = { hitsAir: true, hitsGround: true }, a = pickTarget(g.enemies, t, 500, mode, f), l = inRange(g.enemies, t, 500, f); assert.equal(!!a, l.length > 0); assert(!a || l.includes(a)); if (a && mode === TargetingMode.Close) assert(l.every((x) => Math.hypot(x.x - t.x, x.y - t.y) >= Math.hypot(a.x - t.x, a.y - t.y) - 1e-6)); }
    console.log(`  ${map}: neighbours and targets ok (${some} neighbours)`);
  }
  { // survival: anywhere on the map, however far from you
    const g = new Game(resolveMap(map)); g.mode = 'overrun'; const ov = new Overrun(g, { humans: [0], localPid: 0, bots: 0, minutes: 10 } as never); ov.action(0, 'pick', { id: 'marine' }); for (let i = 0; i < 40; i++) g.update(1 / 20);
    const p = ov.me!, id = OV_SHOP[0].id; p.points = 1e6; let far = 0; for (let x = 40; x < g.map.width; x += 160) for (let y = 40; y < g.map.height; y += 160) if (g.spotOk(id, x, y)) { assert.equal(ov.action(0, 'place', { id, x, y }), '', 'placed'); far = Math.max(far, Math.hypot(x - p.unit!.x, y - p.unit!.y)); }
    assert(far > 2000, `${far} px off`); console.log(`  ${map}: survival towers up to ${Math.round(far / 8)} m away ok (${g.towers.length})`);
  }
}
{ // online: over 80 towers a guest gets the list once a second and only what changed in between, and ends with the same towers
  const set = { mode: 'coop', map: 'tropical', credits: 1e6, speed: 1, waveTimer: 0, diff: 'medium', hostRole: 'defender', matchMin: 10 } as never, pl = [{ pid: 0, name: 'A', ready: true }, { pid: 1, name: 'B', ready: true }] as never;
  const out: string[] = [], net = (role: string) => ({ role, code: 'TEST', run: 'r', conns: new Map(role === 'host' ? [[1, {}]] : [[0, {}]]), cards: new Map(), send: (_: number, m: { t: string }) => { if (role === 'host' && m.t === 's') out.push(JSON.stringify(m)); }, broadcast() { }, close() { } }) as never;
  const a = new Game(resolveMap('tropical')), b = new Game(resolveMap('tropical')); const H = new Sync(a, net('host'), set, pl, 0) as unknown as { broadcastSnap(): void }, G = new Sync(b, net('client'), set, pl, 1);
  const key = (g: Game) => g.towers.filter((t) => t.alive).map((t) => `${t.data.id}@${Math.round(t.x)},${Math.round(t.y)}:${t.up}:${Math.round(t.health.hp)}`).sort();
  const snap = () => { H.broadcastSnap(); const s = out.pop()!; G.apply(JSON.parse(s)); return s; };
  const run = (g: Game, n: number) => { (H as unknown as { inExec: boolean }).inExec = true; const k = fill(g, n, 30); (H as unknown as { inExec: boolean }).inExec = false; return k; };
  run(a, 60); snap(); assert.deepEqual(key(b), key(a)); run(a, 240); const big = snap().length; assert.deepEqual(key(b), key(a), 'new ones at once'); let small = 0; for (let i = 0; i < 14; i++) small = Math.max(small, snap().length);
  assert(small < big * 0.35, `quiet ones ${small} of ${big}`); a.towers[7].health.damage(20); snap(); assert.deepEqual(key(b), key(a), 'a hurt one at once');
  const s = a.towers[9]; a.grid.releaseOwner(s); s.remove(); a.towers = a.towers.filter((t) => t.alive); snap(); assert.deepEqual(key(b), key(a), 'a sold one at once'); console.log(`  online: ok, ${a.towers.length} towers, ${(big / 1024).toFixed(0)} KB once a second, ${(small / 1024).toFixed(1)} KB in between`);
}
console.log('towers: ok'); process.exit(0);
