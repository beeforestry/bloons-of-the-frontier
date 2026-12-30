// Big groups keep apart (src/game/crowd.ts, src/fps/detourCrowd.ts), without a browser: npm run test:crowd -- [part]
// Squads share a post side by side, troops and hordes don't stand in each other (with and without Detour Crowd), lane enemies spread but
// never get faster or slower, nobody is pushed into a wall or the water, and a guest sees the same places.
import { TROOP } from '../src/render/topArt';
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { CROWD, space, type Body } from '../src/game/crowd';
import { resolveMap } from '../src/data/maps';
import { unitById } from '../src/data/units';
import { standH } from '../src/data/terrain';
import { Overrun } from '../src/overrun/Overrun';
import { Sync, DEFAULT_SETTINGS, type MpSettings } from '../src/net/Sync';
import { getNav } from '../src/fps/navmesh';
import { DetourCrowd } from '../src/fps/detourCrowd';

const only = process.argv[2], part = async (name: string, f: () => void | Promise<void>) => { if (only && only !== name) return; const t = Date.now(); await f(); console.log(`✓ ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); };
const DT = 1 / 30, MAPS = ['morro', 'tropical'], fresh = (map: string) => { const g = new Game(resolveMap(map)); g.res.load({ credits: 1e6, scrap: 1e4 }, true); return g; };
let sd = 11; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); console.warn = () => {}; // (no Worker here: the navmesh is built on the spot)
type P = { x: number; y: number; r: number };
/** Deepest overlap in a crowd, as a share of the two radii, and how many bodies are more than a third inside another. */
const look = (L: P[]) => { let worst = 0; const deep = new Set<P>(); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const k = 1 - Math.hypot(L[i].x - L[j].x, L[i].y - L[j].y) / (L[i].r + L[j].r); worst = Math.max(worst, k); if (k > 0.34) { deep.add(L[i]); deep.add(L[j]); } } return { worst, deep: deep.size / Math.max(1, L.length) }; };
const run = (g: Game, s: number, f?: () => void) => { for (let t = 0; t < s; t += DT) { g.update(DT); f?.(); } };
const troops = (g: Game) => g.units.filter((u) => u.alive && !u.isWorker).map((u) => ({ x: u.x, y: u.y, r: (u.data.vehicle ? CROWD.vehicle : CROWD.troop) / g.map.mpp! }));

await part('spacing', () => {
  const L: Body[] = Array.from({ length: 60 }, (_, i) => { const x = Math.random() * 90, y = Math.random() * 90; return { o: {} as never, x0: x, y0: y, x, y, nx: x, ny: y, r: i % 9 ? 6 : 14, fixed: i === 0 }; }), at = [L[0].x, L[0].y];
  space(L, 60); assert(look(L.map((b) => ({ x: b.nx, y: b.ny, r: b.r }))).worst < 0.05); assert.deepEqual([L[0].nx, L[0].ny], at, 'a fixed body stays');
});

await part('posts', () => {
  for (const id of MAPS) {
    const g = fresh(id), at = { x: g.hq.x + 160, y: g.hq.y + 120 }, sq = Array.from({ length: 7 }, (_, i) => g.spawnSquad(unitById('marine'), { x: g.hq.x + i * 26, y: g.hq.y + 150 }, false)); g.spawnSquad(unitById('marine'), { x: g.hq.x - 260, y: g.hq.y + 300 }, false);
    run(g, 1); assert.deepEqual(g.squads[7].off, { x: 0, y: 0 }, 'a squad on its own keeps its post'); for (const s of sq) g.moveSquad(s, at); run(g, 14); const v = look(troops(g)); assert(v.worst < 0.08, `${id}: seven squads at one post, worst overlap ${(v.worst * 100).toFixed(0)}%`);
    assert.deepEqual(sq[0].off, { x: 0, y: 0 }, 'the first one there has it'); for (const s of sq) { assert.deepEqual(s.rally, at); assert(Math.hypot(s.off.x, s.off.y) < 230 && s.arrived(), `everybody is close by and has arrived (${Math.hypot(s.off.x, s.off.y).toFixed(0)} px)`); for (const u of s.units) assert(g.walkable(u.x, u.y) || !g.isWaterAt(u.x, u.y)); }
    // as drawn (Renderer.unitTop moves a squad's figures apart): nobody's body lies on somebody of another squad
    const seen = sq.map((s) => { const c = s.center, o = (d: number) => Math.max(-14, Math.min(14, d * TROOP.room)); return s.units.map((u) => [u.x + o(u.x - c.x), u.y + o(u.y - c.y)]); }); let near = 1e9;
    for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) for (const p of seen[i]) for (const q of seen[j]) near = Math.min(near, Math.hypot(p[0] - q[0], p[1] - q[1])); assert(near > 36, `${id}: ${near.toFixed(0)} px between two squads' figures`);
    g.moveSquad(sq[3], { x: at.x + 420, y: at.y }); run(g, 1); assert.deepEqual(sq[3].off, { x: 0, y: 0 }, 'a new post of its own: right on it');
  }
});

await part('air', () => {
  for (const id of MAPS) { // an aircraft over a squad moves nobody, and nobody moves it; two aircraft at one post fly side by side
    const g = fresh(id), at = { x: g.hq.x + 160, y: g.hq.y + 120 }, foot = g.spawnSquad(unitById('marine'), at, false); run(g, 4); const was = foot.units.map((u) => [u.x, u.y]);
    const a = g.spawnSquad(unitById('skyranger'), { ...foot.rally }, false); run(g, 4); assert.deepEqual(foot.units.map((u) => [u.x, u.y]), was, 'the troops under it stay'); assert.deepEqual([foot.off, a.off], [{ x: 0, y: 0 }, { x: 0, y: 0 }]);
    const b = g.spawnSquad(unitById('skyranger'), { ...foot.rally }, false); run(g, 8); const [p, q] = [a.units[0], b.units[0]], d = Math.hypot(p.x - q.x, p.y - q.y); assert(d > 2 * 1.9 / (g.map.mpp ?? 0.05) * 0.9, `${id}: ${d.toFixed(0)} px between two gunships`); assert.deepEqual(foot.units.map((u) => [u.x, u.y]), was);
  }
});

await part('lanes', () => {
  for (const id of MAPS) { let deep = 0, n = 0; const g = fresh(id), h = fresh(id); (h.crowds as unknown as { step: () => void }).step = () => {}; // h: without
    const mk = (q: Game) => { sd = 77; for (let i = 0; i < 46; i++) q.spawnEnemy(['red', 'scavenger', 'blue', 'hunter'][i % 4], 200 + i * 14, ((i * 37) % 9) - 4, 0); }; mk(g); mk(h); const half = g.map.pathWidth / 2;
    for (let t = 0; t < 7; t += DT) { g.update(DT); h.update(DT); if (t > 3) { const v = look(g.enemies.map((e) => ({ x: e.x, y: e.y, r: e.data.radius * 0.8 }))); deep += v.deep; n++; } for (const e of g.enemies) assert(Math.abs(e.lateral) <= half + 0.5, 'nobody leaves the road'); }
    const before = look(h.enemies.map((e) => ({ x: e.x, y: e.y, r: e.data.radius * 0.8 }))).deep; assert(deep / n < before * 0.6, `${id}: ${(before * 100).toFixed(0)}% stood deep in another, now ${((100 * deep) / n).toFixed(0)}%`);
    const p = (q: Game) => q.enemies.map((e) => e.data.id + e.progress.toFixed(1)).sort(); assert.deepEqual(p(g), p(h), 'nobody got faster or slower'); }
});

await part('hordes', async () => {
  for (const id of MAPS) for (const engine of [false, true]) {
    sd = 5; const g = fresh(id); g.mode = 'overrun'; const ov = new Overrun(g, { minutes: 5, bots: 0, humans: [0], localPid: 0 }), me = (ov as unknown as { players: { cls: string; unit: { x: number; y: number; health: { hp: number; max: number }; manual: unknown } }[] }).players[0]; me.cls = 'marine'; ov.beginLive?.(false); run(g, 1); const u = me.unit, S = g.map.mpp!; for (const e of g.enemies) e.alive = false;
    if (engine) { const nav = await getNav(g); assert(nav, 'the navmesh is built'); g.crowds.engine = new DetourCrowd(nav, (x, y) => standH(g.map, x, y), 2); }
    for (let i = 0; i < 44; i++) { const a = (i % 11) * 0.09 - 0.5, d = (22 + Math.floor(i / 11) * 2) / S, at = { x: u.x + Math.cos(a) * d, y: u.y + Math.sin(a) * d }; if (g.walkable(at.x, at.y)) ov.spawnMob(['scavenger', 'hunter', 'scavenger', 'charger'][i % 4], at, 900); }
    const n0 = g.enemies.filter((e) => e.alive).length, home = [u.x, u.y]; assert(n0 > 20); const all: number[] = []; let wet = 0; run(g, 12, () => { u.health.hp = u.health.max; const L = g.enemies.filter((e) => e.alive && e.hunt); if (g.time > 4) { const v = look(L.map((e) => ({ x: e.x, y: e.y, r: ov.bodyM(e) / S }))).worst; all.push(v); } for (const e of L) if (g.isWaterAt(e.x, e.y)) wet++; });
    const close = g.enemies.filter((e) => e.alive && Math.hypot(e.x - u.x, e.y - u.y) * S < 9).length; all.sort((a, b) => a - b); const sum = all.reduce((a, b) => a + b, 0) / all.length, worst = all[Math.floor(all.length * 0.95)]; assert(sum < 0.12 && worst < 0.25, `${id}${engine ? ' with Detour' : ''}: deepest overlap ${(sum * 100).toFixed(0)}% on average, ${(worst * 100).toFixed(0)}% nineteen times out of twenty`); // (two that land or leap on one spot need a moment)
    assert.equal(wet, 0, 'nobody is pushed into the sea'); assert(close > n0 * 0.5, `${close} of ${n0} reached the survivor`); if (u.manual) assert.deepEqual([u.x, u.y], home, 'the player is not pushed about');
    if (engine) { const st = (g.crowds.engine as DetourCrowd).stats; assert(st.agents > 10, `${st.agents} led by Detour`); console.log(`  ${id}: Detour leads ${st.agents}, ${st.ms.toFixed(2)} ms a step, worst overlap ${(sum * 100).toFixed(0)}% on average, under ${(worst * 100).toFixed(0)}% nineteen times out of twenty`); for (const e of g.enemies) e.alive = false; run(g, 0.2); g.crowds.engine!.dispose(); g.crowds.engine = null; run(g, 0.2); }
  }
});

await part('online', () => {
  type Msg = Record<string, unknown>; const net = (role: 'host' | 'client') => ({ role, code: 'TEST', run: 1, conns: new Map<number, unknown>(), cards: new Map(), onMsg: (_p: number, _m: Msg) => {}, onLeave: () => {}, onJoin: () => {}, onStatus: () => {}, onEvent: () => {}, onRtt: () => {}, send: (..._a: unknown[]) => {}, broadcast: (..._a: unknown[]) => {}, dispose() {}, close() {} });
  const S: MpSettings = { ...DEFAULT_SETTINGS, mode: 'coop', waveTimer: 0 }, Q = [{ pid: 0, name: 'A', ready: true }, { pid: 1, name: 'B', ready: true }], hn = net('host'), cn = net('client'); hn.conns.set(1, {}); cn.conns.set(0, {});
  const hg = fresh('morro'), cg = fresh('morro'), host = new Sync(hg, hn as never, S, Q, 0), guest = new Sync(cg, cn as never, S, Q, 1); hn.send = hn.broadcast = ((...a: unknown[]) => cn.onMsg(0, JSON.parse(JSON.stringify(a[a.length - 1])) as Msg)) as never;
  const at = { x: hg.hq.x + 160, y: hg.hq.y + 120 }; for (let i = 0; i < 5; i++) { const s = hg.spawnSquad(unitById('marine'), { x: at.x + i * 20, y: at.y + 60 }, false); hg.moveSquad(s, at); } for (let i = 0; i < 20; i++) hg.spawnEnemy('scavenger', 150 + i * 5, 0, 0);
  let far = 0; for (let t = 0; t < 10; t += DT) { hg.update(DT); host.update(DT); cg.update(DT); if (t > 9) { const a = hg.squads.flatMap((s) => s.units.map((u) => [u.x, u.y])), b = cg.squads.flatMap((s) => s.units.map((u) => [u.x, u.y])); assert.equal(a.length, b.length); a.forEach((p, i) => { far = Math.max(far, Math.hypot(p[0] - b[i][0], p[1] - b[i][1])); }); } }
  assert(far < 6, `a guest sees every trooper within ${far.toFixed(1)} px of the host's place`); assert(look(troops(cg)).worst < 0.15); assert.deepEqual(cg.squads.map((s) => s.off), hg.squads.map((s) => s.off)); for (const s of [host, guest]) s.dispose();
});
console.log('crowds: all good'); process.exit(0);
