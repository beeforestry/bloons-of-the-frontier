// Cinderwyrm online (src/game/dragon.ts), without a browser: npm run test:dragon. A guest sees what the host sees, and decides nothing.
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { Sync, DEFAULT_SETTINGS, type MpSettings } from '../src/net/Sync';
import { WYRMS } from '../src/game/dragon';
import type { Enemy } from '../src/entities/Enemy';

const DT = 1 / 30; type Msg = Record<string, unknown>;
const net = (role: 'host' | 'client') => ({ role, code: 'TEST', run: 1, conns: new Map<number, unknown>(), cards: new Map(), onMsg: (_p: number, _m: Msg) => {}, onLeave: () => {}, onJoin: () => {}, onStatus: () => {}, onEvent: () => {}, onRtt: () => {}, send: () => {}, broadcast: () => {}, toast: () => {}, close: () => {}, rtt: 0 });
const S: MpSettings = { ...DEFAULT_SETTINGS, mode: 'coop', waveTimer: 0 }, P = [{ pid: 0, name: 'A', ready: true }, { pid: 1, name: 'B', ready: true }];
for (const id of ['morro', 'tropical']) {
  const hn = net('host'), cn = net('client'); hn.conns.set(1, {}); cn.conns.set(0, {}); const hg = new Game(resolveMap(id)), cg = new Game(resolveMap(id)), host = new Sync(hg, hn as never, S, P, 0), guest = new Sync(cg, cn as never, S, P, 1);
  hn.send = hn.broadcast = ((...a: unknown[]) => cn.onMsg(0, JSON.parse(JSON.stringify(a[a.length - 1])) as Msg)) as never;
  const of = (g: Game): Enemy | undefined => g.enemies.find((e) => e.data.drake && e.alive), e = hg.spawnEnemy('boss_dragon', 300, 0, 0, 1);
  hg.res.load({ credits: 1e6, scrap: 1e4 }, true); for (const d of [500, 700, 900, 1100]) { const p = hg.paths[0].at(d); for (let a = 0; a < 6.3; a += 0.5) hg.placeTower('dart_monkey', { x: p.x + Math.cos(a) * 100, y: p.y + Math.sin(a) * 100 }); } assert(hg.towers.length > 4, `${hg.towers.length} towers`);
  let same = 0, n = 0, far = 0; const seen = new Set<string>();
  for (let t = 0; t < 45; t += DT) {
    if (t > 15 && t < 15 + DT) e.hp = e.maxHp * 0.6; hg.towers.forEach((q) => { q.health.hp = q.health.max; }); e.hp = Math.max(e.hp, e.maxHp * (t > 15 ? 0.6 : 0.9)); hg.update(DT); host.update(DT); cg.update(DT); const c = of(cg); if (t < 2 || !c) continue;
    const a = e.drg?.s ?? 'lane', b = c.drg?.s ?? 'lane'; n++; if (a === b) same++; seen.add(b); far = Math.max(far, Math.hypot(c.x - e.x, c.y - e.y));
  }
  const whelps = (g: Game) => g.enemies.filter((q) => q.alive && q.data.id === 'wyrm_scout').length; assert(n > 1000, 'the guest has the dragon'); assert(same / n > 0.97, `${id}: the same thing at the same time (${same}/${n})`); assert(far < 60, `${id}: never far off (${Math.round(far)} px)`);
  for (const s of ['run', 'dive', 'roar', 'breath', 'rise']) assert(seen.has(s), `${id}: the guest saw ${s} (${[...seen]})`); assert.equal(whelps(cg), whelps(hg), 'no young of its own');
  console.log(`✓ ${id}: same state ${(100 * same / n).toFixed(1)}%, at most ${Math.round(far * 0.125 * 10) / 10} m apart, ${whelps(hg)} young on both`); host.dispose(); guest.dispose();
}
// t274: its young: each kind breathes at what is near its lane, a guest sees every burst and hurts nobody, and only what shoots at the sky hits them
{
  const hn = net('host'), cn = net('client'); hn.conns.set(1, {}); cn.conns.set(0, {}); const hg = new Game(resolveMap('morro')), cg = new Game(resolveMap('morro')), host = new Sync(hg, hn as never, S, P, 0), guest = new Sync(cg, cn as never, S, P, 1);
  hn.send = hn.broadcast = ((...a: unknown[]) => cn.onMsg(0, JSON.parse(JSON.stringify(a[a.length - 1])) as Msg)) as never; hg.res.load({ credits: 1e6, scrap: 1e4 }, true);
  for (let d = 400; d < 2200; d += 150) { const p = hg.paths[0].at(d); for (let a = 0; a < 6.3; a += 0.8) hg.placeTower('dart_monkey', { x: p.x + Math.cos(a) * 100, y: p.y + Math.sin(a) * 100 }); }
  for (const id of Object.keys(WYRMS)) {
    const e = hg.spawnEnemy(id, 300, 0, 0, 1), p0 = { h: hg.drakes.stats.puffs, c: cg.drakes.stats.puffs, b: hg.drakes.stats.burnt }; let low = 1;
    for (let t = 0; t < 18; t += DT) { e.hp = e.maxHp; e.alive = true; hg.update(DT); host.update(DT); cg.update(DT); for (const q of hg.towers) { low = Math.min(low, q.health.hp / q.health.max); } }
    const n = hg.drakes.stats.puffs - p0.h; assert(n >= 3, `${id}: ${n} bursts`); assert.equal(cg.drakes.stats.puffs - p0.c, n, `${id}: the guest saw them all`); assert(hg.drakes.stats.burnt > p0.b, `${id} burns something`); assert.equal(cg.drakes.stats.burnt, 0); assert.equal(e.takeDamage(hg, 5, 'normal'), 0, 'out of reach of what cannot aim up'); console.log(`✓ ${id}: ${n} bursts in 18 s, ${hg.drakes.stats.burnt - p0.b} hits, weakest tower at ${Math.round(low * 100)}%`); e.hp = 0; e.alive = false; for (const q of hg.towers) q.health.hp = q.health.max; hg.update(DT); host.update(DT); cg.update(DT);
  }
  host.dispose(); guest.dispose();
}
