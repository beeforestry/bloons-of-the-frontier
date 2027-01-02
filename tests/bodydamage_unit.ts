// t293: where an enemy is hit matters. npm run test:bodydamage      other dice: SEED=2
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as THREE from 'three';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { ENEMIES } from '../src/data/enemies';
import { Sync } from '../src/net/Sync';
import { Overrun } from '../src/overrun/Overrun';
import { ARMS, ARM_L, ARM_R, BODY, HEAD, HURT, LEGS, LEG_L, LEG_R, LIMB_BIT, armK, crawling, stray } from '../src/game/limbs';
import { leftIndex, markParts } from '../src/fps/limbs3d';
import { crawlPose, limbPlan } from '../src/render/limbArt';
import { TOP } from '../src/render/topArt';
import type { Enemy } from '../src/entities/Enemy';
import type { HitOpts } from '../src/core/types';
let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const M = resolveMap('tropical'), DT = 1 / 30, ids = Object.keys(BODY), run = (g: Game, s: number, f?: () => void) => { for (let t = 0; t < s; t += DT) { g.update(DT); f?.(); } };
/** A shot with the crosshair on `zone`, `n` points, past plates. */
const aimed = (g: Game, e: Enemy, zone: HitOpts['zone'], n: number, o: Partial<HitOpts> = {}) => e.takeDamage(g, n, 'kinetic', { x: e.x - Math.cos(e.ang) * 60, y: e.y - Math.sin(e.ang) * 60 }, { zone, zoneUid: e.uid, ap: true, antiAir: true, ...o } as HitOpts);
const fresh = (id: string) => { const g = new Game(M); g.waves.update = () => {}; const e = g.spawnEnemy(id, 700)!; e.shield = 0; e.maxShield = 0; e.armor = 0; e.chuT = e.rollT = 99; return { g, e }; };

{ // the head: more harm; a shot there that kills takes it off, anywhere else or a blast does not
  for (const id of ids) { if (!BODY[id].head && BODY[id].limps) continue; const { g, e } = fresh(id), h = e.hp; aimed(g, e, 'body', h * 0.02); const body = h - e.hp, h2 = e.hp; aimed(g, e, 'head', h * 0.02); const head = h2 - e.hp, want = ENEMIES[id].boss ? HURT.headBoss : HURT.head; assert(Math.abs(head / body - want) < 0.02 || ENEMIES[id].roller || ENEMIES[id].prowler, `${id}: head x${(head / body).toFixed(2)}`); assert.equal(e.gone & HEAD, 0); }
  for (const [zone, type, off] of [['head', 'kinetic', true], ['body', 'kinetic', false]] as const) { const { g, e } = fresh('hunter'); void type; aimed(g, e, zone, e.maxHp * 5); assert.equal(!!(e.gone & HEAD), off); const d = g.deaths[g.deaths.length - 1]; assert.equal(!!((d.gone ?? 0) & HEAD), off, 'the death tells it'); }
  const c = fresh('charger'); aimed(c.g, c.e, 'head', 1e5); assert.equal(c.e.gone & ARMS, ARMS, 'pincers go with the head they grow on'); console.log('  heads: ok');
}
{ // the legs: slower when hurt, slower still with a side gone, then it crawls
  for (const id of ids) { const { g, e } = fresh(id), B = BODY[id], pace: number[] = [e.crippleK]; if (id === 'bramble') { aimed(g, e, 'legs', e.maxHp * 0.3); assert.equal(e.gone, 0); continue; }
    for (const z of ['legL', 'legR'] as const) { let n = 0; const was = pace[pace.length - 1]; while (n++ < 60 && !(z === 'legL' ? (e.gone & LEG_L) || e.limbs[2] === 0 : (e.gone & LEG_R) || e.lame)) { e.hp = e.maxHp; aimed(g, e, z, e.maxHp * 0.02); } assert(n < 60, `${id} ${z}`); pace.push(e.crippleK); assert(e.crippleK <= was); }
    if (B.limps) { assert(e.lame && !(e.gone & LEGS) && e.crippleK === HURT.boss, `${id} limps`); } else assert(crawling(e.gone) && e.crippleK === HURT.crawl && pace[1] === HURT.side, `${id}: ${pace}`); }
  const a = fresh('ironback'), b = fresh('ironback'); b.e.gone = LEGS; const x = a.e.progress, y = b.e.progress; run(a.g, 2); run(b.g, 2); const k = (b.e.progress - y) / (a.e.progress - x); assert(k > HURT.crawl * 0.8 && k < HURT.crawl * 1.25, `crawls at ${k.toFixed(2)}`); console.log('  legs: ok');
}
{ // the arms: weaker blows; a leaper without legs stays down
  assert.equal(armK(0), 1); assert(armK(ARM_L) === HURT.one && armK(ARMS) === HURT.none && armK(ARM_R, true) === HURT.oneBoss && armK(ARMS, true) === HURT.noneBoss); for (const id of ids) { const { g, e } = fresh(id); for (const [z, bit] of [['armL', ARM_L], ['armR', ARM_R]] as const) { let n = 0; while (!(e.gone & bit) && n++ < 40) { e.hp = e.maxHp; aimed(g, e, z, e.maxHp * 0.02); } assert(e.gone & bit, `${id} ${z}`); } assert(e.armK < 1); }
  console.log('  arms: ok');
}
{ // a shield covers all of it; nobody's aim: towers and blasts find limbs now and then
  const { g, e } = fresh('warden'); e.shield = e.maxShield = 500; aimed(g, e, 'legL', 200); assert.equal(e.limbs[2], -1); const seen = { leg: 0, arm: 0, head: 0 }; for (let i = 0; i < 20000; i++) { const s = stray('kinetic', Math.random(), Math.random()); if (s === 'head') seen.head++; else if (s != null) seen[s > 1 ? 'leg' : 'arm']++; }
  assert(Math.abs(seen.leg / 20000 - HURT.leg) < 0.02 && Math.abs(seen.arm / 20000 - HURT.armed) < 0.02 && Math.abs(seen.head / 20000 - HURT.skull) < 0.02); assert.equal(stray('explosive', 0.01, 0.1), null);
  const q = fresh('charger'); for (let i = 0; i < 12; i++) { q.e.hp = q.e.maxHp; q.e.takeDamage(q.g, q.e.maxHp * 0.15, 'explosive', { x: q.e.x + 20, y: q.e.y }, {}); } assert(crawling(q.e.gone), 'blown off its feet'); console.log('  shields, towers, blasts: ok');
}
{ // a Mender Beetle gives limbs back; so does time to a monster somebody plays
  const { e } = fresh('hunter'); e.gone = ARM_L | LEGS; assert(e.regrow1()); assert.equal(e.gone, LEGS); assert(e.regrow1(true)); assert.equal(e.gone, 0); const p = fresh('hunter'); p.e.turnedBy = 0; p.e.gone = LEGS; p.e.limbT = 0; assert.equal(p.e.crippleK, HURT.crawlMe); run(p.g, HURT.back + 1); assert.equal(p.e.gone, 0, 'grown back'); console.log('  healing: ok');
}
{ // co-op: the host decides, a guest sees the same limbs gone, and the same head
  const set = { mode: 'coop', map: 'tropical', credits: 1000, speed: 1, waveTimer: 0, diff: 'medium', hostRole: 'defender', matchMin: 10 } as never, pl = [{ pid: 0, name: 'A', ready: true }, { pid: 1, name: 'B', ready: true }] as never, out: string[] = [];
  const net = (role: string) => ({ role, code: 'TEST', run: 'r', conns: new Map(role === 'host' ? [[1, {}]] : [[0, {}]]), cards: new Map(), send: (_: number, m: { t: string }) => { if (role === 'host' && m.t === 's') out.push(JSON.stringify(m)); }, broadcast() {}, close() {} }) as never, a = new Game(M), b = new Game(M), H = new Sync(a, net('host'), set, pl, 0) as unknown as { broadcastSnap(): void }, G = new Sync(b, net('client'), set, pl, 1); a.mode = b.mode = 'coop';
  const snap = () => { H.broadcastSnap(); G.apply(JSON.parse(out.pop()!)); }, e = a.spawnEnemy('hunter', 500)!, t = a.spawnEnemy('bile_titan', 300)!; snap(); for (let gone = 0; gone < 32; gone += 2) { e.gone = gone; t.lame = !t.lame; snap(); const f = b.enemies.find((q) => q.data.id === 'hunter')!, u = b.enemies.find((q) => q.data.id === 'bile_titan')!; assert.equal(f.gone, gone); assert.equal(u.lame, t.lame); assert.equal(f.crippleK, e.crippleK); }
  e.gone = ARM_R; aimed(a, e, 'head', 1e5); snap(); const d = b.deaths.find((q) => q.id === 'hunter')!; assert.equal(d.gone, HEAD | ARM_R); console.log('  online: ok');
}
{ // survival: the same rules there, and a crawler still gets to you
  const g = new Game(M); g.mode = 'overrun' as never; const ov = new Overrun(g, { minutes: 10, bots: 0, humans: [0], localPid: 0 }); ov.pack = { update() {}, heading: () => null, size: 0, steered: 0 } as never; ov.noSpawn = true; ov.action(0, 'pick', { id: 'marine' }); run(g, 1); const u = ov.me!.unit!, e = ov.spawnMob('scavenger', { x: u.x + 200, y: u.y }, 1)!; aimed(g, e, 'legL', e.maxHp * 0.4); e.hp = e.maxHp; aimed(g, e, 'legR', e.maxHp * 0.4); e.hp = e.maxHp; assert(crawling(e.gone)); console.log('  survival: ok');
}
{ // the map's pictures: every one that can lose something knows where it is, in every pose; first person: a model without a limb is smaller
  for (const id of ids) { const sp = ENEMIES[id].sprite, s = TOP[sp]; assert(s && existsSync(`public/assets/v3/top/${sp}.webp`)); for (let p = 0; p < s.c; p++) { const P = limbPlan(sp, p); if (!P) { assert.equal(id, 'armadillo'); continue; } assert(P.limbs[0].length && P.limbs[1].length, `${id}: arms`); if (!BODY[id].limps) assert(P.limbs[2].length && P.limbs[3].length, `${id}: legs`); const half = Math.max(s.r[2], s.r[3]) / s.u * 1.2; for (const l of P.limbs.flat()) for (const j of l) assert(j.every(Number.isFinite) && Math.hypot(j[0], j[1]) < half + 1, `${id} ${p}`); } if (!BODY[id].limps) assert(crawlPose(sp).drop > 0.2); }
  const B = BODY.boss_scarab, pts: number[] = [], box = (x: number, y: number, z: number, r: number) => { const g = new THREE.BoxGeometry(r, r, r).translate(x, y, z).toNonIndexed(); pts.push(...g.getAttribute('position').array); }; for (const q of B.body) box(q[0], q[1], q[2], q[3]); for (const i of [0, 1]) for (const l of B.limbs[i]) for (const q of l) box(q[0], q[1], q[2], q[3] * 0.6); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3)); markParts(g, 'boss_scarab', false); const n = g.getAttribute("position").count, l = leftIndex(g, ARM_L)!.count, both = leftIndex(g, ARMS)!.count; assert(l < n && both < l, `${n} ${l} ${both}`); console.log('  pictures and models: ok');
}
assert.deepEqual([...LIMB_BIT], [ARM_L, ARM_R, LEG_L, LEG_R]); console.log('body damage: ok'); process.exit(0);
