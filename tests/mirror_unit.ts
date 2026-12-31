// t270, without a browser: the Mirror Stalker. npm run test:mirror      other dice: SEED=2
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { MIRROR } from '../src/game/mirror';
import { resolveMap } from '../src/data/maps';
import { Overrun } from '../src/overrun/Overrun';
import { unitById } from '../src/data/units';
import { Sync, DEFAULT_SETTINGS, type MpSettings } from '../src/net/Sync';
import type { Enemy } from '../src/entities/Enemy';
import type { Unit } from '../src/entities/Unit';
import type { ManualCtl } from '../src/core/types';
let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DT = 1 / 30, HALF = 0.85, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** A match with people in first person who look where `aim` says; what they see is worked out as their screen would: in the cone, no wall between. */
function match(map: string, o: { humans?: number[]; bots?: number; minutes?: number; hive?: boolean } = {}) {
  const g = new Game(resolveMap(map)); g.mode = 'overrun' as never; const humans = o.humans ?? [0], ov = new Overrun(g, { minutes: o.hive ? 0 : o.minutes ?? 10, hiveRounds: !!o.hive, bots: o.bots ?? 0, humans, localPid: 0 }); ov.pack = { update() {}, heading: () => null, size: 0, steered: 0 } as never;
  ov.noSpawn = true; for (const pid of humans) assert.equal(ov.action(pid, 'pick', { id: 'marine' }), ''); const S = g.map.mpp!, aim: Record<number, number> = {}, off: Record<number, string> = {}, fire: Record<number, Enemy | null> = {};
  const on = (u: Unit, e: Enemy, a: number) => Math.abs(wrap(Math.atan2(e.y - u.y, e.x - u.x) - a)) < HALF && ov.canSee(u, e, 1.6, 1.3);
  const step = () => { for (const p of ov.humans()) { const u = p.unit; if (!u?.alive || p.role !== 'survivor') continue; const e = g.mirrors.of(p.pid), a = aim[p.pid] ?? 0; if (off[p.pid] === 'map') { u.manual = null; continue; }
    u.manual = { aim: a, fire: !!fire[p.pid], target: fire[p.pid] ?? null, mx: 0, my: 0, pid: p.pid, ...(off[p.pid] === 'load' ? { load: true } : {}), ...(e ? { sees: on(u, e, a), eyes: [a, HALF] } : {}) } as ManualCtl; } g.update(DT); };
  const run = (s: number, each?: () => void) => { for (let t = 0; t < s; t += DT) { step(); each?.(); } }; run(1); for (const q of ov.players) if (q.unit) q.unit.safeUntil = -1; g.towers.length = 0;
  const dist = (e: Enemy, u: Unit) => Math.hypot(e.x - u.x, e.y - u.y) * S, at = (e: Enemy, u: Unit) => Math.atan2(e.y - u.y, e.x - u.x); return { g, ov, S, aim, off, fire, step, run, dist, at, on };
}
for (const map of ['morro', 'tropical']) {
  console.log(map);
  { // it comes from far off, out of sight; waits at 8 m until it has been seen; watched it is a statue; unwatched it comes closer every time, never into view; then the touch, whatever health
    const M = match(map), { g, ov, aim, dist, at, run, on } = M, p = ov.me!, u = p.unit!; const e = g.mirrors.send(p)!; assert(e, 'it came'); const d0 = dist(e, u); assert(d0 > 18, `${d0.toFixed(0)} m away`); assert(!on(u, e, 0), 'not in front of them');
    let x = e.x, y = e.y, hops: number[] = [], shown = 0; const look = () => { if (e.x !== x || e.y !== y) { if (on(u, e, aim[0] ?? 0)) shown++; hops.push(dist(e, u)); x = e.x; y = e.y; } };
    // never turned round: it creeps up behind, but doesn't touch
    run(70, () => { aim[0] = at(e, u) + Math.PI; look(); }); assert(u.alive && ov.me!.role === 'survivor', 'not touched before it was ever seen'); assert(dist(e, u) > MIRROR.shyM * 0.75 && dist(e, u) < MIRROR.shyM * 1.35, `waits at ${dist(e, u).toFixed(1)} m`);
    assert(!e.mir!.met); const h0 = e.hp; e.takeDamage(g, 50, 'kinetic' as never, u); assert.equal(e.hp, h0, 'nothing hurts it unseen');
    // looked at: a statue for as long as you like, and it bleeds
    let a0 = 0; run(20, () => { aim[0] = at(e, u); a0 ||= e.ang; look(); assert.equal(e.ang, a0); }); assert(e.mir!.met && e.mir!.solid); const n = hops.length; assert.equal(dist(e, u), hops[n - 1], 'it did not move'); assert.equal(g.mirrors.stats.hops, n); e.takeDamage(g, 50, 'kinetic' as never, u); assert(e.hp < h0, 'now it does');
    // push, stun, slow and charm do nothing to it
    e.stunT = 9; e.slowAmt = 0.9; e.pushX = 99; assert.equal(g.hypnotize(e, null, 1), false); assert.equal(ov.charmable(e), false);
    // glances away: one step closer each time it is out of view for a moment; two seconds of looking in between
    const seen: number[] = [dist(e, u)]; for (let i = 0; i < 12 && ov.me!.role === 'survivor'; i++) { const back = at(e, u) + Math.PI, was = g.mirrors.stats.hops; run(1.0, () => { aim[0] = back; look(); }); if (!u.alive) break; assert(g.mirrors.stats.hops - was <= 1, 'one at a time'); run(2, () => { aim[0] = at(e, u); look(); }); if (dist(e, u) < seen[seen.length - 1] - 0.01) seen.push(dist(e, u)); }
    assert(!u.alive, 'touched in the end'); assert(seen.length >= 3, seen.map((q) => q.toFixed(1)).join()); assert.equal(shown, 0, 'never moved in plain view'); assert.equal(g.mirrors.stats.touches, 1); assert(!g.enemies.some((q) => q.alive && q.mir), 'and it is gone'); assert.equal(ov.result, 'turned', 'alone: that was the match');
    console.log(`  from ${d0.toFixed(0)} m, creeping ${hops.slice(0, 8).map((q) => q.toFixed(0)).join(' ')}; then ${seen.map((q) => q.toFixed(1)).join(' ')} m and the touch`);
  }
  { // full health, armour, a knight's shield: one touch. Two people: the first is down and can be revived, the double doesn't stay
    const M = match(map, { humans: [0, 1], bots: 1 }), { g, ov, aim, run, at } = M, p = ov.player(1)!, u = p.unit!, e = g.mirrors.send(p)!; u.armorMax = 999; e.mir!.met = true; let far = 0; run(60, () => { if (!u.alive) return; aim[1] = at(e, u) + Math.PI; far += DT; }); assert(!u.alive); assert.equal(p.downs, 1); assert(p.role === 'down' || p.unit !== u, 'down, or already helped up'); assert(far > 9 && far < 45, `never looking: ${far.toFixed(0)} s`); assert(!e.alive || e.mir!.pid !== 1); assert.equal(ov.phase, 'live'); console.log(`  never looking at it again: ${far.toFixed(0)} s from ${MIRROR.startM} m to the touch`);
  }
  { // running away doesn't help: it comes back as close as it had been
    const M = match(map), { g, ov, aim, run, at, dist, S } = M, u = ov.me!.unit!, e = g.mirrors.send(ov.me!)!; e.mir!.met = true; e.mir!.stage = 12; const d = dist(e, u); run(1.4, () => { aim[0] = at(e, u) + Math.PI; }); assert(dist(e, u) < 12 && d > 18, `${d.toFixed(0)} -> ${dist(e, u).toFixed(1)}`); void S;
  }
  { // on the tactical map or still loading: it creeps up, but stays 10 m off and touches nobody
    const M = match(map), { g, ov, off, run, dist } = M, u = ov.me!.unit!; u.manual = { aim: 0, fire: false, target: null, mx: 0, my: 0, pid: 0 } as never; const e = g.mirrors.send(ov.me!)!; e.mir!.met = true; for (const k of ['map', 'load']) { off[0] = k; run(50); assert(u.alive); assert(dist(e, u) > MIRROR.awayM * 0.75, `${k}: ${dist(e, u).toFixed(1)}`); assert(!g.mirrors.solid(e)); }
  }
  { // teammates: they can shoot it while its player looks, AI and turrets only when it is close to them; the kill pays, and the next one takes its time
    const M = match(map, { humans: [0, 1], bots: 1 }), { g, ov, aim, run, at, dist, S } = M, p = ov.player(0)!, u = p.unit!, mate = ov.player(1)!.unit!, e = g.mirrors.send(p)!; run(0.5, () => { aim[0] = at(e, u) + Math.PI; }); let h = e.hp; e.takeDamage(g, 40, 'kinetic' as never, mate, { src: mate } as never); assert.equal(e.hp, h);
    run(0.5, () => { aim[0] = at(e, u); }); e.takeDamage(g, 40, 'kinetic' as never, mate, { src: mate } as never); assert(e.hp < h, 'a teammate hits it'); assert.equal(g.mirrors.fair(e), dist(e, u) <= MIRROR.helpM); assert.equal(e.targetable, false); let near = null as { x: number; y: number } | null; for (let i = 0; i < 60 && !near; i++) { const q = { x: u.x + Math.cos(i) * 7 / S, y: u.y + Math.sin(i) * 7 / S }; if (ov.reachable(u, q) && ov.canSee(u, q)) near = q; } if (near) { e.x = near.x; e.y = near.y; run(0.2, () => { aim[0] = at(e, u); }); assert(g.mirrors.fair(e)); assert(e.targetable); }
    const pts = ov.player(1)!.points; e.takeDamage(g, 1e6, 'kinetic' as never, mate, { src: mate } as never); assert(!e.alive); const d = g.deaths[g.deaths.length - 1]; assert.equal(d.id, 'mirror'); assert(d.shatter); ov.noSpawn = false; run(0.1); assert(ov.player(1)!.points > pts, 'it pays'); assert.equal(g.mirrors.stats.broken, 1); assert((g.mirrors as unknown as { wait: number }).wait > 60);
  }
  { // its player falls to something else: it goes for somebody else from far away, or it is gone
    const M = match(map, { humans: [0, 1], bots: 1 }), { g, ov, aim, run, dist } = M, e = g.mirrors.send(ov.player(0)!)!; e.mir!.stage = 4; aim[0] = aim[1] = 0; ov.player(0)!.unit!.kill(g); run(0.2); assert(e.alive); assert.equal(e.mir!.pid, 1); assert(!e.mir!.met); assert(dist(e, ov.player(1)!.unit!) > 15); ov.player(1)!.unit!.kill(g); run(0.2); assert(!e.alive);
  }
  { // the same body, class and weapon as its player, also after they change; a guest is told all it has to draw
    const M = match(map), { g, ov, run, aim, at } = M, u = ov.me!.unit!, e = g.mirrors.send(ov.me!)!; let t = g.mirrors.double(e)!; assert.equal(t.data.id, 'marine'); assert.equal(t.x, e.x); ov.me!.cls = 'ranger'; t = g.mirrors.double(e)!; assert.equal(t.data.id, 'ranger'); assert.equal(t.squad.data.id, 'ranger'); assert.equal(t.isWorker, false); assert(unitById('ranger'));
    run(1, () => { aim[0] = at(e, u); }); const r = g.mirrors.snap((o) => (o as Enemy).uid)!; const c = new Game(resolveMap(map)); c.net = 'client' as never; c.syncing = true; const f = c.spawnEnemy('mirror', 0); c.syncing = false; c.mirrors.load(JSON.parse(JSON.stringify(r)), (id) => (id === e.uid ? f : undefined)); assert.deepEqual([f.mir!.pid, f.mir!.solid, f.mir!.met], [0, true, true]);
  }
  for (const hive of [false, true]) { // by itself: not before its time, one at a time, and no round waits for it
    const M = match(map, { hive, minutes: 10 }), { g, ov, aim, step } = M; ov.noSpawn = false; const o = ov as unknown as { spawnT: number; roundDirector(d: number): void; events(d: number, p: number): void; toSpawn: number; restT: number; wildN: number }; o.roundDirector = () => {}; o.events = () => {}; o.spawnT = 1e9; let first = -1, most = 0; if (hive) ov.round = 1;
    for (let i = 0; i < 30 * 150; i++) { if (hive && i === 900) ov.round = 3; if (!g.mirrors.all().length) aim[0] = i * 0.01; step(); const n = g.mirrors.all().length; most = Math.max(most, n); if (n && first < 0) first = i / 30; if (i / 30 > 145 && !n) break; ov.me!.unit!.safeUntil = -1; if (n) { const e = g.mirrors.all()[0]; aim[0] = Math.atan2(e.y - ov.me!.unit!.y, e.x - ov.me!.unit!.x); } }
    assert(first >= (hive ? 30 : MIRROR.first - 2), `first at ${first}`); assert(first < 100, 'and not much later'); assert.equal(most, 1); assert.equal(o.wildN, 0); console.log(`  ${hive ? 'hive rounds' : 'timed'}: the first one after ${first.toFixed(0)} s`);
  }
}
{ // Breakwater: from round 3 on, and the rounds don't count it
  const g = new Game(resolveMap('morro')); g.mode = 'overrun' as never; const ov = new Overrun(g, { rounds: true, minutes: 0, bots: 0, humans: [0], localPid: 0 }); ov.pack = { update() {}, heading: () => null, size: 0, steered: 0 } as never; assert.equal(ov.action(0, 'pick', { id: 'marine' }), ''); const R = ov.rounds!; R.step = () => undefined; const live = (s: number) => { for (let t = 0; t < s; t += DT) { const u = ov.me!.unit!; u.manual = { aim: 0, fire: false, target: null, mx: 0, my: 0, pid: 0 } as never; g.update(DT); } };
  R.round = 2; live(20); assert.equal(g.mirrors.all().length, 0); const left = R.remaining; R.round = 3; live(30); assert.equal(g.mirrors.all().length, 1, 'it comes in Breakwater'); assert.equal(R.remaining, left);
}
{ // online: a guest is hunted. The guest's screen says what it sees, the host decides, and both see the same double in the same place; the guest never sees it glide
  type Msg = Record<string, unknown>; const net = (role: 'host' | 'client') => ({ role, code: 'TEST', run: 1, conns: new Map<number, unknown>(), cards: new Map(), onMsg: (_p: number, _m: Msg) => {}, onLeave: () => {}, onJoin: () => {}, onStatus: () => {}, onEvent: () => {}, onRtt: () => {}, send: (..._a: unknown[]) => {}, broadcast: (..._a: unknown[]) => {}, dispose() {}, close() {} });
  const S0: MpSettings = { ...DEFAULT_SETTINGS, mode: 'overrun', waveTimer: 0 }, Q = [{ pid: 0, name: 'A', ready: true }, { pid: 1, name: 'B', ready: true }], hn = net('host'), cn = net('client'); hn.conns.set(1, {}); cn.conns.set(0, {}); const made = (pid: number, role: string) => { const g = new Game(resolveMap('tropical')); g.mode = 'overrun' as never; g.net = role as never; g.localPid = pid; const ov = new Overrun(g, { minutes: 10, bots: 0, humans: [0, 1], localPid: pid }); ov.pack = { update() {}, heading: () => null, size: 0, steered: 0 } as never; ov.noSpawn = true; return { g, ov }; };
  const H = made(0, 'host'), C = made(1, 'client'), host = new Sync(H.g, hn as never, S0, Q, 0), guest = new Sync(C.g, cn as never, S0, Q, 1); const pass = (to: { onMsg(p: number, m: Msg): void }, from: number) => ((...a: unknown[]) => to.onMsg(from, JSON.parse(JSON.stringify(a[a.length - 1])) as Msg)) as never; hn.send = hn.broadcast = pass(cn, 0); cn.send = cn.broadcast = pass(hn, 1); H.ov.action(0, 'pick', { id: 'marine' }); H.ov.action(1, 'pick', { id: 'spartan' });
  let aim = 0, touched = 0; C.g.mirrors.onTouch = () => touched++; const told: string[] = []; C.ov.onFeed = (t) => told.push(t); const S = H.g.map.mpp!; const tick = () => { H.g.update(DT); host.update(DT); C.g.update(DT); const hu = H.ov.me!.unit; if (hu?.alive) { hu.safeUntil = 1e9; hu.manual = { aim: 0, fire: false, target: null, mx: 0, my: 0, pid: 0 } as never; } const u = C.ov.me?.unit; if (!u?.alive) return; const e = C.g.mirrors.of(1); const sees = !!e && Math.abs(wrap(Math.atan2(e.y - u.y, e.x - u.x) - aim)) < HALF && C.ov.canSee(u, e, 1.6, 1.3); C.g.possessCtl(u, { aim, fire: false, target: null, mx: 0, my: 0, ...(e ? { sees, eyes: [aim, HALF] } : {}) } as ManualCtl); };
  const go = (s: number, f?: () => void) => { for (let t = 0; t < s; t += DT) { tick(); f?.(); } }; go(1); for (const p of H.ov.players) p.unit!.safeUntil = -1; const e = H.g.mirrors.send(H.ov.player(1)!)!; go(0.4); const f = C.g.mirrors.of(1)!; assert(f, 'the guest has it'); assert.equal(C.g.mirrors.double(f)!.data.id, 'spartan'); const u = C.ov.me!.unit!, to = () => Math.atan2(f.y - u.y, f.x - u.x);
  go(1, () => { aim = to(); }); assert(e.mir!.solid, 'the host knows it is watched'); assert(f.mir!.solid && f.mir!.met); const x = e.x, y = e.y; go(4, () => { aim = to(); }); assert.deepEqual([e.x, e.y], [x, y]); let glide = 0, lx = f.x, ly = f.y, jumps = 0; go(3, () => { aim = to() + Math.PI; const d = Math.hypot(f.x - lx, f.y - ly) * S; if (d > 0.01) { jumps++; if (d < 1) glide++; } lx = f.x; ly = f.y; }); assert(jumps >= 1 && glide === 0, `${jumps} jumps, ${glide} of them glides`); go(0.3, () => { aim = to(); }); assert(Math.hypot(f.x - e.x, f.y - e.y) * S < 0.2, 'same place');
  go(40, () => { if (!touched) aim = to() + Math.PI; }); assert.equal(touched, 1, 'the guest is told it was them'); assert.equal(H.ov.player(1)!.downs, 1); assert.equal(C.ov.me!.role, 'down'); assert(told.some((t) => /looks exactly like you/.test(t))); console.log('  online: seen, frozen, moved and touched on both sides'); for (const s of [host, guest]) s.dispose();
}
console.log('mirror: ok'); process.exit(0);
