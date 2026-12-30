// Craters from heavy explosions (src/data/craters.ts, src/game/craters.ts), without a browser: npm run test:craters -- [part]
// Only heavy blasts dig, only in soft open ground; holes can be walked through, never pile up, are capped, are filled in under a new
// tower, are kept in saves, and a host, a guest and a late joiner have the same ones.
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { applySave, snapshot, type SaveData } from '../src/game/Save';
import { resolveMap } from '../src/data/maps';
import { CRATER, bowl, craterR, dentAt } from '../src/data/craters';
import { softGround } from '../src/data/softGround';
import { CLIMB, groundH, setDents, standH } from '../src/data/terrain';
import { blockDepth } from '../src/data/osmBlocks';
import { Sync, DEFAULT_SETTINGS, type MpSettings } from '../src/net/Sync';

const only = process.argv[2], part = (name: string, f: () => void) => { if (only && only !== name) return; const t = Date.now(); f(); console.log(`✓ ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); };
const DT = 1 / 30, MAPS = ['morro', 'tropical'], fresh = (map: string) => { const g = new Game(resolveMap(map)); g.res.load({ credits: 1e6, scrap: 1e4 }, true); return g; };
let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
/** Open ground where a hole of r metres fits. */
const open = (g: Game, r: number) => { for (let i = 0; i < 20000; i++) { const x = Math.round(rnd() * g.map.width), y = Math.round(rnd() * g.map.height); if (g.craters.free(x, y, r)) return { x, y }; } throw new Error('no open ground'); };

part('shape', () => {
  for (const r of [CRATER.small, 3, CRATER.big]) { const d = Math.min(CRATER.maxDeep, r * CRATER.deep); let steep = 0; for (let q = 0; q < 1.6; q += 0.01) steep = Math.max(steep, Math.abs(bowl(q + 0.01, d) - bowl(q, d)) / (0.01 * r));
    assert(steep < CLIMB.maxSlope * 0.8, `a ${r} m hole can be walked through (${steep.toFixed(2)})`); assert(Math.abs(bowl(0, d) - d) < 0.01 && bowl(1.1, d) < 0 && bowl(CRATER.edge, d) === 0); }
  assert.equal(craterR(60, 999, 0.125), 0, 'a small shell digs nothing'); assert.equal(craterR(120, 20, 0.125), 0, 'nor does a weak blast'); assert(craterR(70, 60, 0.125) >= CRATER.small && craterR(120, 999, 0.125) > craterR(70, 60, 0.125) + 1);
});

part('rules', () => {
  for (const id of MAPS) {
    const g = fresh(id), S = g.map.mpp!; for (let i = 0; i < 2500; i++) { g.time += 1; const x = rnd() * g.map.width, y = rnd() * g.map.height; g.splash(x, y, 70 + rnd() * 60, 200, 'explosive'); }
    const L = g.craters.list; assert(L.length > CRATER.cap * 0.8 && L.length <= CRATER.cap, `${id}: ${L.length} holes`);
    for (const c of L) { assert(softGround(g.map, c.x, c.y, c.r / S) && !g.isWaterAt(c.x, c.y) && c.r >= CRATER.small && c.r <= CRATER.big && c.d <= CRATER.maxDeep && c.d >= CRATER.shallow); if (g.map.terrain) assert(groundH(g.map, c.x, c.y) - c.d > g.map.terrain.water + 0.1, 'its floor stays above the water'); assert(blockDepth(g.map, c.x, c.y) <= 0);
      for (const p of [g.hq, ...g.pads, ...g.props]) assert(Math.hypot(p.x - c.x, p.y - c.y) * S > c.r); for (const o of L) assert(o === c || Math.hypot(o.x - c.x, o.y - c.y) * S > o.r + c.r, 'holes never overlap'); }
    // the fort, the sea and a small shell: no hole
    const n = g.craters.ver; g.time += 9; g.splash(g.hq.x, g.hq.y, 90, 200, 'explosive'); g.splash(L[0].x + 3000 * S, 20, 90, 200, 'explosive'); const o = open(g, 3); g.splash(o.x, o.y, 50, 900, 'explosive'); assert.equal(g.craters.ver, n);
    if (id === 'morro') { g.time += 9; g.splash(2900, 1500, 90, 200, 'explosive'); assert.equal(g.craters.ver, n, 'the fort itself keeps its stone'); }
  }
  // again and again on one spot: one hole that grows to its limit; the walkable ground, the lanes and building there stay
  const g = fresh('morro'), p = open(g, 5.1), was = g.walkable(p.x, p.y); let first = 0; for (let i = 0; i < 40; i++) { g.time += 1; g.splash(p.x, p.y, 80, 200, 'explosive'); first ||= g.craters.list[0].r; } assert.equal(g.craters.list.length, 1); assert(g.craters.list[0].r > first + 0.5); assert.equal(g.walkable(p.x, p.y), was);
  const v = g.craters.ver; g.time += 1; g.splash(p.x, p.y, 80, 200, 'explosive'); assert.equal(g.craters.ver, v, 'then it settles');
});

part('ground', () => {
  const g = fresh('tropical'), p = open(g, 4), S = g.map.mpp!, h0 = standH(g.map, p.x, p.y); g.splash(p.x, p.y, 110, 300, 'explosive'); const c = g.craters.list[0]; assert.equal(standH(g.map, p.x, p.y), h0, 'the rules never feel it');
  setDents(g.map.id, (x, y) => dentAt(g.craters.list, x, y, S)); assert(Math.abs(standH(g.map, c.x, c.y) - (h0 - c.d)) < 0.02, 'in first person you stand on its floor'); assert(standH(g.map, c.x + (c.r * 1.7) / S, c.y) === standH(g.map, c.x + (c.r * 1.7) / S, c.y)); setDents(null); assert.equal(standH(g.map, p.x, p.y), h0);
});

part('building', () => {
  const g = fresh('morro'); let ok = false; for (let i = 0; i < 60 && !ok; i++) { const p = open(g, 3.4); g.time += 1; g.splash(p.x, p.y, 90, 200, 'explosive'); const n = g.craters.list.length, spot = g.placementSpot('dart_monkey', p); if (!spot) continue; const t = g.placeTower('dart_monkey', { ...spot }); if (!t) continue; g.craters.step(1); assert(g.craters.list.length < n || Math.hypot(t.x - p.x, t.y - p.y) > 20); ok = g.craters.list.length < n; } assert(ok, 'a tower goes on a hole, and it is filled in');
});

part('landing', () => {
  const g = fresh('tropical'), p = open(g, 4); g.splash(p.x, p.y, 110, 300, 'explosive'); assert.equal(g.craters.list.length, 1); g.overrun = { uplink: { at: p } } as never;
  g.craters.step(1); assert.equal(g.craters.list.length, 0, 'filled in where the rescue flight sets down'); g.time += 9; g.splash(p.x, p.y, 110, 300, 'explosive'); assert.equal(g.craters.list.length, 0, 'and none is dug there');
});

part('saves', () => {
  const g = fresh('morro'); assert.equal(snapshot(g, 'normal' as never).cr, undefined); for (let i = 0; i < 5; i++) { const p = open(g, 3.6); g.time += 1; g.splash(p.x, p.y, 100, 200, 'explosive'); } assert.equal(g.craters.list.length, 5);
  const save = JSON.parse(JSON.stringify(snapshot(g, 'normal' as never))) as SaveData, h = fresh('morro'); applySave(h, save); assert.deepEqual(h.craters.state(), g.craters.state()); const p = open(h, 3.6); h.time += 1; h.splash(p.x, p.y, 100, 200, 'explosive'); assert.equal(new Set(h.craters.list.map((c) => c.id)).size, 6, 'new ones get their own number');
  delete save.cr; const old = fresh('morro'); applySave(old, save); assert.equal(old.craters.list.length, 0); for (const bad of [5, {}, [[1]], [[1, 2, 3, 4, 'x']], [null], [[1, -5, 9, 300, 80]], [[1, 100, 100, 99999, 80]]]) old.craters.load(bad); assert.equal(old.craters.list.length, 0, 'nonsense digs nothing');
});

part('online', () => {
  type Msg = Record<string, unknown>; let bytes = 0; const net = (role: 'host' | 'client') => ({ role, code: 'TEST', run: 1, conns: new Map<number, unknown>(), cards: new Map(), onMsg: (_p: number, _m: Msg) => {}, onLeave: () => {}, onJoin: () => {}, onStatus: () => {}, onEvent: () => {}, onRtt: () => {}, send: (..._a: unknown[]) => {}, broadcast: (..._a: unknown[]) => {}, dispose() {}, close() {} });
  const wire = (m: Msg) => JSON.parse(JSON.stringify(m)) as Msg, S: MpSettings = { ...DEFAULT_SETTINGS, mode: 'coop', waveTimer: 0 }, P = [{ pid: 0, name: 'A', ready: true }, { pid: 1, name: 'B', ready: true }];
  for (const id of MAPS) {
    const hn = net('host'), cn = net('client'); hn.conns.set(1, {}); cn.conns.set(0, {}); const hg = new Game(resolveMap(id)), cg = new Game(resolveMap(id)), host = new Sync(hg, hn as never, S, P, 0), guest = new Sync(cg, cn as never, S, P, 1);
    let drop = false, to = cn; hn.send = hn.broadcast = ((...a: unknown[]) => { const m = a[a.length - 1] as Msg; if (m.CR) bytes = Math.max(bytes, JSON.stringify(m.CR).length); if (!drop) to.onMsg(0, wire(m)); }) as never;
    const tick = (s: number, g = cg) => { for (let t = 0; t < s; t += DT) { hg.update(DT); host.update(DT); g.update(DT); } }, same = (g: Game) => assert.deepEqual(g.craters.state(), hg.craters.state()); tick(0.3);
    { const p = open(cg, 3); cg.splash(p.x, p.y, 100, 200, 'explosive'); assert.equal(cg.craters.list.length, 0, 'a guest digs nothing by itself'); }
    for (let i = 0; i < 30; i++) { let p; try { p = open(hg, 2.4); } catch { break; } hg.bigBlast(p.x, p.y, 90, 60, 'explosive'); tick(0.55); } same(cg); assert(cg.craters.list.length > 10);
    drop = true; const q = hg.craters.list.pop()!; void q; hg.craters.load(hg.craters.state().slice(1)); tick(0.4); drop = false; tick(3); same(cg); // lost on the way: the full list makes up for it
    const lg = new Game(resolveMap(id)), ln = net('client'), late = new Sync(lg, ln as never, S, P, 1); to = ln; tick(3, lg); same(lg); hg.craters.load(null); tick(3, lg); same(lg); for (const s of [host, guest, late]) s.dispose();
  }
  assert(bytes < 700, `${bytes} bytes about craters`); console.log(`  most crater news: ${bytes} bytes`);
});
console.log('craters: all good');
