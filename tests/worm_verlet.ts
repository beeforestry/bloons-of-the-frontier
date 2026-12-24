// t215 worm swarm physics unit test (no browser): stability, piling, climbing, scatter and regroup, frame-rate independence, no garbage.
// Usage: npx tsx tests/worm_verlet.ts
import v8 from 'node:v8'; import vm from 'node:vm';
import * as THREE from 'three';
import { WormSwarm3D } from '../src/fps/wormSwarm';
import { setFineHeights } from '../src/data/terrain';
let fails = 0, passes = 0;
const check = (ok: boolean, msg: string) => { if (ok) { passes++; console.log('  ✓', msg); } else { fails++; console.log('  ✗', msg); } };
const S = 0.125, X0 = 200, Z0 = 200; // metres per map px, and where the heap starts
type Any = any; // the swarm only reads a handful of Game / Enemy fields, so plain objects stand in for them
const seeded = (s: number) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
let uid = 1;
const world = (h: (x: number, z: number) => number = () => 0, extra: Any = {}): Any => { setFineHeights('wormtest', (x, y) => h(x * S, y * S)); return { map: { id: 'wormtest', width: 4000, height: 4000, mpp: S }, towers: [], buildings: [], obstacles: [], props: [], barriers: [], parked: [], paused: false, isClient: false, ...extra }; };
const swarm = (x = X0, z = Z0, child = false): Any => ({ uid: uid++, alive: true, x: x / S, y: z / S, ang: 0, scaleMul: child ? 0.68 : 1, isSplitChild: child, splitDone: child, scatterSeq: 0, scatterPower: 0, scatterFx: NaN, scatterFy: NaN, hitFlash: 0, stunT: 0, slowAmt: 0, el: { frozenT: 0 }, ov: {}, data: { id: 'worm_swarm', radius: 17 } });
const hit = (e: Any, power: number, fx = NaN, fz = NaN) => { e.scatterSeq++; e.scatterPower = power; e.scatterFx = fx / S; e.scatterFy = fz / S; };
const rig = (low = false, g = world()) => {
  uid = 1; const w = new WormSwarm3D(new THREE.Scene(), low), es: Any[] = []; // same uids, same worms every run
  const run = (sec: number, dt = 1 / 60, vx = 0, vz = 0, each?: () => void) => { for (let i = 0, n = Math.round(sec / dt); i < n; i++) { for (const e of es) { e.x += vx * dt / S; e.y += vz * dt / S; if (vx || vz) e.ang = Math.atan2(vz, vx); } w.update(dt, g, S, es, () => null); each?.(); } };
  return { w, es, g, run, st: () => w.stats().swarms };
};
const f = (n: number, d = 2) => n.toFixed(d);

for (const low of [false, true]) {
  console.log(low ? 'Light profile' : 'Normal detail');
  // at rest: a heap, not a ball of worms sharing one spot
  { const r = rig(low); r.es.push(swarm()); r.run(4); const s = r.w.stats(), q = s.swarms[0];
    check(low ? s.nodes >= 5 && s.nodes <= 6 : s.nodes >= 7 && s.nodes <= 8, `${s.nodes} nodes per worm, ${q.worms} worms`);
    check(s.meshes === 1 && s.instances <= s.cap && s.instances === q.worms * s.segs, `one mesh, ${s.instances} instances (cap ${s.cap}), ${s.tris} triangles`);
    check(q.height > 0.4 && q.height < 1.6, `piles up: ${f(q.height)} m high, mean radius ${f(q.radius)} m`);
    check(q.overlap < 0.12 && q.deep < 0.02, `worms lie on each other: ${f(q.overlap * 100, 1)}% of the ${q.pairs} touching pairs overlap, ${f(q.deep * 100, 1)}% deeply`);
    check(q.below < 0.02 && !q.bad, `nothing under the ground (${f(q.below, 3)} m)`); }
  // 5000 steps of random frame times, hits, blasts and turns over rough ground
  { const rnd = seeded(7), r = rig(low, world((x, z) => Math.sin(x * 0.7) * 0.5 + Math.cos(z * 0.9) * 0.4 + (Math.floor(x / 4) % 2 ? 1.2 : 0))); for (let i = 0; i < 4; i++) r.es.push(swarm(X0 + i * 3, Z0 + (i % 2) * 2, i > 1));
    let bad = 0, below = 0, far = 0;
    for (let i = 0; i < 5000; i++) { const dt = 0.002 + rnd() ** 3 * 0.12; for (const e of r.es) { e.ang += (rnd() - 0.5) * 0.4; e.x += Math.cos(e.ang) * 3 * dt / S; e.y += Math.sin(e.ang) * 3 * dt / S; if (rnd() < 0.02) { const pw = rnd() < 0.3 ? 2.6 : 0.8; if (rnd() < 0.25) hit(e, pw); else hit(e, pw, e.x * S + (rnd() - 0.5) * 20, e.y * S + (rnd() - 0.5) * 20); } } r.w.update(dt, r.g, S, r.es, () => null); if (i % 100 === 99) for (const q of r.st()) { bad += q.bad; below = Math.max(below, q.below); far = Math.max(far, q.spread); } }
    check(bad === 0, `5000 random steps with hits and blasts: ${bad} NaN`); check(below < 0.1, `…deepest worm under the ground: ${f(below, 3)} m`); check(far < 18, `…farthest worm from its heap: ${f(far)} m`); }
  // a blast throws them all out, then they crawl home
  { const r = rig(low); r.es.push(swarm()); r.run(3); const rest = r.st()[0].radius; hit(r.es[0], 2.6, X0 - 8, Z0); let peak = 0, air = 0, back = 0, t = 0; r.run(4, 1 / 60, 0, 0, () => { t += 1 / 60; const q = r.st()[0]; if (q.radius > peak) peak = q.radius; air = Math.max(air, q.height); if (!back && t > 0.5 && q.radius < rest * 1.35) back = t; });
    check(peak > rest * 2, `blast: mean radius ${f(rest)} → ${f(peak)} m, thrown ${f(air)} m up`); check(back > 0.8 && back < 3.3, `…one heap again after ${f(back)} s`); }
  // the same while the swarm runs on at 3 m/s: the thrown ones catch up
  { const r = rig(low); r.es.push(swarm()); r.run(2, 1 / 60, 3); hit(r.es[0], 2.6, r.es[0].x * S - 8, Z0); let back = 0, t = 0; r.run(6, 1 / 60, 3, 0, () => { t += 1 / 60; const q = r.st()[0]; if (!back && t > 0.8 && q.radius < 0.9) back = t; }); const q = r.st()[0];
    check(back > 0 && back < 4.5, `…and on the run at 3 m/s after ${f(back)} s (farthest worm at the end ${f(q.spread)} m)`); }
  // a bullet only moves the worms it lands on
  { const r = rig(low); r.es.push(swarm()); r.run(3); hit(r.es[0], 0.8, X0 - 10, Z0); let lo = 0; r.run(0.3, 1 / 60, 0, 0, () => { lo = Math.max(lo, r.st()[0].loose); }); check(lo > 0.01 && lo < 0.5, `bullet: at most ${f(lo * 100, 0)}% loosened, the rest hold`); }
  // same scatter at any frame rate
  { const v = [30, 60, 120].map((hz) => { const r = rig(low); r.es.push(swarm()); r.run(3, 1 / hz); hit(r.es[0], 2.6, X0 - 8, Z0); r.run(0.6, 1 / hz); const a = r.st()[0].radius; r.run(3, 1 / hz); return [a, r.st()[0].radius]; }), sp = (k: number) => Math.max(...v.map((q) => q[k])) / Math.min(...v.map((q) => q[k]));
    check(sp(0) < 1.25 && sp(1) < 1.25, `30/60/120 fps: blast radius ${v.map((q) => f(q[0])).join(' / ')} m, after regroup ${v.map((q) => f(q[1])).join(' / ')} m`); }
  // a slow phone: at 12 fps the heap still keeps up with a swarm that runs
  { const lag = (hz: number) => { const r = rig(low); r.es.push(swarm()); r.run(2, 1 / hz); let m = 0; r.run(4, 1 / hz, 3, 0, () => { m = Math.max(m, r.st()[0].radius); }); return m; }, a = lag(60), b = lag(12); check(b < 1.6 && b < a * 1.6, `running at 3 m/s: mean distance from the swarm's spot at most ${f(a)} m at 60 fps, ${f(b)} m at 12 fps`); }
  // over a road barrier 0.85 m high: worms on top of it on the way, all of them down on the far side
  { const g = world(() => 0, { props: [{ kind: 'barrier', x: (X0 + 4) / S, y: Z0 / S, flip: false }] }), r = rig(low, g); r.es.push(swarm()); r.run(2); let top = 0; r.run(4, 1 / 60, 2.4, 0, () => { top = Math.max(top, r.st()[0].onTop); }); r.run(2.5); const q = r.st()[0];
    check(top > 0.05, `barrier: up to ${f(top * 100, 0)}% of the mass on top of it`); check(q.onTop < 0.02 && q.radius < 1.6, `…and spilled down the other side (mean radius ${f(q.radius)} m)`); }
  // a 1.5 m terrace in the terrain itself
  { const r = rig(low, world((x) => (x > X0 + 4 ? 1.5 : 0))); r.es.push(swarm()); r.run(2); let below = 0; r.run(4, 1 / 60, 2.4, 0, () => { below = Math.max(below, r.st()[0].below); }); r.run(2); const q = r.st()[0]; check(q.radius < 1.6 && !q.bad, `terrace 1.5 m: the heap is up there (mean radius ${f(q.radius)} m)`); }
}
console.log('Split and capacity');
{ const r = rig(); const e = swarm(); r.es.push(e); r.run(3); const a = swarm(X0 + 1, Z0, true), b = swarm(X0 - 1, Z0, true); e.alive = false; r.es.length = 0; for (const c of [a, b]) { hit(c, 2.8, X0, Z0); r.es.push(c); } r.run(0.35); const mid = r.st(); r.run(3.5); const end = r.st();
  check(mid.length === 2 && mid.every((q) => q.scale < 1 && q.loose > 0.3), 'split: two smaller heaps burst out of the parent'); check(end.every((q) => q.radius < 1.4 && !q.bad), `…and each pulls itself together (mean radius ${end.map((q) => f(q.radius)).join(', ')} m)`); }
{ const r = rig(); for (let i = 0; i < 30; i++) r.es.push(swarm(X0 + (i % 6) * 4, Z0 + Math.floor(i / 6) * 4)); r.run(1); const s = r.w.stats(); check(s.instances <= s.cap && s.meshes === 1 && s.swarms.every((q) => !q.bad), `30 swarms at once: ${s.swarms.length} drawn, ${s.instances} instances of ${s.cap}`); r.w.dispose(); }
console.log('Garbage');
{ v8.setFlagsFromString('--expose_gc'); const gc = vm.runInNewContext('gc') as () => void, r = rig(); for (let i = 0; i < 5; i++) r.es.push(swarm(X0 + i * 5, Z0)); const none = () => null, step = (n: number) => { for (let i = 0; i < n; i++) { for (const e of r.es) { e.x += 0.3; if (i % 97 === 0) { e.scatterSeq++; e.scatterPower = i % 2 ? 0.8 : 2.6; } } r.w.update(1 / 60, r.g, S, r.es, none); } };
  step(1500); gc(); const live = process.memoryUsage().heapUsed; step(4000); const raw = process.memoryUsage().heapUsed - live; gc(); const kept = process.memoryUsage().heapUsed - live;
  check(raw < 4000 * 4000, `4000 updates of 5 moving swarms: ${f(raw / 4000, 0)} bytes per update before any collection (boxed numbers, no arrays or objects)`); check(kept < 200e3, `…${f(kept / 1024, 1)} KB kept after it`); }
console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
