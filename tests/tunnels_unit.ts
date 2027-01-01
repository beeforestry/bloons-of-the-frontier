// t288: tunnels (src/data/tunnels.ts, src/game/tunnels.ts), without a browser: npm run test:tunnels
// Where they fit, two levels on one spot, hunters come in through the mouths and never bite through the ground, bosses and heavy blasts
// bring the roof down, two holes join under a really heavy blast, bought at a crater, kept in saves, the same for host and guest.
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { applySave, snapshot, type SaveData } from '../src/game/Save';
import { resolveMap } from '../src/data/maps';
import { TUNNEL, along, covered, spot, trenchAt } from '../src/data/tunnels';
import { CLIMB, groundH, roofLevel, setBores, standH } from '../src/data/terrain';
import { Sync, DEFAULT_SETTINGS, type MpSettings } from '../src/net/Sync';
import { Overrun } from '../src/overrun/Overrun';

const part = (name: string, f: () => void) => { const t = Date.now(); f(); console.log(`✓ ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); };
const DT = 1 / 30, fresh = (map: string) => { const g = new Game(resolveMap(map)); g.res.load({ credits: 1e6, scrap: 1e4 }, true); return g; };
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const place = (g: Game) => { for (let i = 0; i < 4000; i++) { const q = g.tunnels.plan(rnd() * g.map.width, rnd() * g.map.height, rnd() * 6.283); if (q) return q; } return null; };

part('where they fit', () => {
  const g = fresh('morro'), S = g.map.mpp!; let n = 0; for (let i = 0; i < 150; i++) { const q = place(g); assert(q); n++; for (let t = 0; t <= q!.len; t += 1) { const p = spot(q!, t, 0, S); assert(groundH(g.map, p.x, p.y) - TUNNEL.deep > g.map.terrain!.water, 'above the sea'); } }
  assert(n === 150); assert.equal(place(fresh('tropical')), null, 'Isla de Cabras lies too low over the sea'); assert(TUNNEL.deep / TUNNEL.ramp < CLIMB.maxSlope * 0.8, 'the ramps can be walked');
  for (let i = 0; i < 6; i++) { const q = place(g); if (q) g.tunnels.dig(q); } assert.equal(g.tunnels.list.length, TUNNEL.cap);
});
part('two levels', () => {
  const g = fresh('morro'), S = g.map.mpp!, q0 = place(g)!; g.tunnels.dig(q0); const q = g.tunnels.list[0], at = (t: number, s = 0) => spot(q, t, s, S), me = { x: 0, y: 0 }, go = (t: number, s = 0) => { const p = at(t, s); me.x = p.x; me.y = p.y; roofLevel(g.map, p.x, p.y); return standH(g.map, p.x, p.y) - groundH(g.map, p.x, p.y); };
  setBores(g.map.id, S, () => g.tunnels.list); let last = 0, step = 0; for (let t = -2; t < q.len + 2; t += 0.1) { const h = go(t) + groundH(g.map, me.x, me.y); if (t > -2) step = Math.max(step, Math.abs(h - last) / 0.1); last = h; } assert(step < 1, `a smooth way through (${step.toFixed(2)})`);
  go(q.len / 2, 6); assert(Math.abs(go(q.len / 2, 1)) < 0.01, 'from the side: on top'); assert(go(q.len / 2) > -0.01); go(-1); go(3); assert(go(q.len / 2) < -2.5, 'through the mouth: below'); assert(Math.abs(go(q.len / 2, 3)) < 0.01); assert(trenchAt(g.tunnels.list, at(2).x, at(2).y, S) > 1); setBores(null);
});
part('hunters', () => {
  const g = fresh('morro'), S = g.map.mpp!; const ov = new Overrun(g, { localPid: 0, humans: [0], bots: 0, minutes: 10 } as never); ov.action(0, 'pick', { cls: 'marine', id: 'marine' }); for (let i = 0; i < 30 * 6 && !ov.me?.unit; i++) g.update(DT);
  const u = ov.me!.unit!; assert(u, 'a survivor'); (ov as never as { noSpawn: boolean }).noSpawn = true; u.dropT = 0; u.safeUntil = -1; const q0 = place(g)!; g.tunnels.dig(q0); const q = g.tunnels.list[0], put = (o: { x: number; y: number }, t: number, s = 0) => { const p = spot(q, t, s, S); o.x = p.x; o.y = p.y; };
  const walk = (o: { x: number; y: number }, t: number) => { for (let k = -1; k <= t; k += 0.5) { put(o, k); g.tunnels.step(DT); } }; walk(u, q.len / 2); assert(g.tunnels.hidden(u), 'below');
  for (const e of [...ov.mobs]) { e.alive = false; } ov.spawnMob('hunter', spot(q, q.len / 2, 1.0, S), 1); const e = [...ov.mobs].find((o) => o.alive)!; assert(e, 'a bug'); e.hp = e.maxHp = 1e6; put(e, q.len / 2, 0.4); let hp0 = u.health.hp; let bit = -1, came = -1, wentTop = false;
  for (let i = 0; i < 30 * 40 && bit < 0; i++) { put(u, q.len / 2); g.update(DT); if (u.health.hp < hp0 - 0.5 || !u.alive) { bit = i * DT; came = g.tunnels.hidden(e) ? 1 : 0; } else if (!g.tunnels.hidden(e) && g.tunnels.where(e) && covered(q, along(q, e.x, e.y, S).t)) wentTop = true; hp0 = u.health.hp; }
  assert(wentTop, 'it starts over your head'); assert(bit > 1, `it takes the way round (${bit.toFixed(1)} s)`); assert.equal(came, 1, 'and bites from below'); console.log(`  over your head -> bite: ${bit.toFixed(1)} s`);
  put(e, q.len / 2, 5); g.tunnels.step(DT); assert(!ov.canSee(e, u), 'no sight through the ground'); put(e, q.len / 2 + 4, 0); assert(!ov.canSee(e, u)); walk(e, q.len / 2 - 3); assert(ov.canSee(e, u), 'but along the passage');
  u.health.hp = u.health.max; walk(u, q.len / 2); const h = u.health.hp; g.splash(u.x, u.y, 90, 999, 'explosive'); assert.equal(g.tunnels.list.length, 0, 'a heavy blast brings the roof down'); assert(u.health.hp < h - u.health.max * 0.1 && !g.tunnels.hidden(u));
});
part('buying and joining', () => {
  const g = fresh('morro'), S = g.map.mpp!, ov = new Overrun(g, { localPid: 0, humans: [0], bots: 0, minutes: 10 } as never); ov.action(0, 'pick', { cls: 'marine', id: 'marine' }); for (let i = 0; i < 180 && !ov.me?.unit; i++) g.update(DT); const p = ov.me!, u = p.unit!; u.dropT = 0; p.points = 1000;
  assert.match(ov.action(0, 'tunnel', { a: 0 }), /crater/); let ok = ''; for (let i = 0; i < 200; i++) { const q = place(g)!; g.time += 5; g.splash(q.x, q.y, 90, 200, 'explosive'); if (!g.craters.at(q.x, q.y)) continue; u.x = q.x; u.y = q.y; ok = ov.action(0, 'tunnel', { a: q.a }); if (!ok) break; }
  assert.equal(ok, ''); assert.equal(p.points, 1000 - TUNNEL.cost); assert.equal(g.tunnels.list.length, 1); assert(!g.craters.at(u.x, u.y), 'the mouth takes the place of the hole');
  const h = fresh('morro'); let n = 0; for (let i = 0; i < 60 && !n; i++) { h.craters.load(null); const q = place(h)!, b = spot(q, 24, 0, S); h.time += 5; h.splash(b.x, b.y, 90, 200, 'explosive'); h.time += 5; h.splash(q.x, q.y, 90, 999, 'explosive'); n = h.tunnels.list.length; } assert.equal(n, 1, 'two holes join');
  const save = JSON.parse(JSON.stringify(snapshot(h, 'normal' as never))) as SaveData, k = fresh('morro'); applySave(k, save); assert.deepEqual(k.tunnels.state(), h.tunnels.state()); for (const bad of [5, {}, [[1]], [[1, 2, 3, 4, 'x']], [null], [[1, -5, 9, 300, 2000]], [[1, 100, 100, 0, 99999]]]) k.tunnels.load(bad); assert.equal(k.tunnels.list.length, 0);
});
part('online', () => {
  type Msg = Record<string, unknown>; const net = (role: 'host' | 'client') => ({ role, code: 'TEST', run: 1, conns: new Map<number, unknown>(), cards: new Map(), onMsg: (_p: number, _m: Msg) => {}, onLeave: () => {}, onJoin: () => {}, onStatus: () => {}, send: () => {}, broadcast: () => {}, close: () => {} });
  const S: MpSettings = { ...DEFAULT_SETTINGS, mode: 'coop', waveTimer: 0 }, P = [{ pid: 0, name: 'A', ready: true }, { pid: 1, name: 'B', ready: true }], hn = net('host'), cn = net('client'); hn.conns.set(1, {}); cn.conns.set(0, {});
  const hg = fresh('morro'), cg = fresh('morro'), host = new Sync(hg, hn as never, S, P as never, 0), guest = new Sync(cg, cn as never, S, P as never, 1); hn.send = hn.broadcast = ((...a: unknown[]) => cn.onMsg(0, JSON.parse(JSON.stringify(a[a.length - 1])))) as never;
  const tick = (s: number) => { for (let t = 0; t < s; t += DT) { hg.update(DT); host.update(DT); cg.update(DT); } }; tick(0.3); const q = place(hg)!; assert(!cg.tunnels.dig(q), 'a guest digs nothing by itself'); hg.tunnels.dig(q); tick(0.5); assert.deepEqual(cg.tunnels.state(), hg.tunnels.state()); assert.equal(cg.tunnels.list.length, 1); cg.tunnels.load(null); tick(3); assert.equal(cg.tunnels.list.length, 1, 'lost on the way: it comes again'); hg.tunnels.load(null); tick(3); assert.equal(cg.tunnels.list.length, 0); host.dispose(); guest.dispose();
});
console.log('tunnels: all good');
