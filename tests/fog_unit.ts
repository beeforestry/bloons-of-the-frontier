// t291, without a browser: every sixth round of Hive Rounds is a Fog Hunt. npm run test:fog      other dice: SEED=2
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Game } from '../src/game/Game';
import { HUNT_FOG, fogKind } from '../src/game/fogRound';
import { VEIL } from '../src/game/veil';
import { Fog3d, FOG3 } from '../src/fps/fog3d';
import { TargetingMode } from '../src/core/types';
import { resolveMap } from '../src/data/maps';
import { ENEMIES } from '../src/data/enemies';
import { OV_PERKS, OV_STATIONS } from '../src/overrun/data';
import { LEVI } from '../src/game/leviathan';
import { pickTarget, seen } from '../src/systems/TargetingSystem';
import { Overrun } from '../src/overrun/Overrun';
import { isVoice } from '../src/audio/bank';
let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any; const DT = 1 / 20, all = { hitsAir: true, hitsGround: true, antiAir: true };

assert.deepEqual([1, 5, 6, 7, 12, 18, 24].map((r) => fogKind(r)?.id ?? ''), ['', '', 'hunter', '', 'chupacabra', 'armadillo', 'hunter']); for (const k of HUNT_FOG.kinds) assert(ENEMIES[k.id] && k.many > 0 && k.cap > 0); assert(isVoice('foghorn'));
const start = (map: string, bots = 2) => { const g = new Game(resolveMap(map)); g.mode = 'overrun' as never; const ov = new Overrun(g, { humans: [0], localPid: 0, bots, minutes: 0, hiveRounds: true } as never) as Any; ov.action(0, 'pick', { id: 'marine' }); return { g, ov }; };
for (const map of ['morro', 'tropical']) {
  const { g, ov } = start(map), S = g.map.mpp ?? 0.05; const horns: string[] = []; g.noiseHook = (n) => { horns.push(n); };
  const go = (r: number) => { for (const e of ov.mobs) e.alive = false; ov.mobs.clear(); g.enemies = []; ov.toSpawn = 0; ov.round = r - 1; ov.restT = 0.02; g.update(DT); assert.equal(ov.round, r); };
  const keep = (s: number, f?: () => void) => { for (let t = 0; t < s; t += DT) { g.update(DT); for (const p of ov.players) if (p.unit) { p.unit.health.hp = p.unit.health.max; p.unit.safeUntil = 1e9; } f?.(); } };
  const clear = () => { let n = 0; while (ov.restT <= 0 && n++ < 400) { ov.toSpawn = 0; for (const e of ov.mobs) if (e.alive) e.takeDamage(g, 1e7, 'explosive', undefined, { antiAir: true }); g.update(DT); } assert(ov.restT > 0, 'cleared'); };
  go(5); keep(2); assert(!ov.fog.any && !ov.fog.kind); assert(ov.swarm, 'round 5 stays a swarm');
  // ---- the round itself
  go(6); assert.equal(ov.fog.kind.id, 'hunter'); assert(horns.includes('foghorn')); assert(!ov.swarm && !ov.raid); const kinds = new Set<string>(); keep(1); assert.equal(ov.mobs.size, 0, 'nothing comes before the fog stands'); keep(11, () => { for (const e of ov.mobs) if (e.alive) kinds.add(e.data.id); }); assert.deepEqual([...kinds], ['hunter'], 'one kind, and no boss'); assert(ov.fog.k === 1 && ov.fog.on);
  // ---- who sees what
  const u = ov.me.unit, e = [...ov.mobs].find((q: Any) => q.alive) as Any, put = (m: number) => { for (const q of ov.mobs) if (q !== e) { q.x = u.x + 400 / S; q.y = u.y; } e.x = u.x + m / S; e.y = u.y; g.veils.step(0); }; for (const p of ov.players) if (p !== ov.me && p.unit) { p.unit.x = u.x - 3 / S; p.unit.y = u.y; }
  put(HUNT_FOG.sightM - 1); assert(e.veil > 0 && seen(e, u)); assert.equal(pickTarget([e], u, 60 / S, TargetingMode.First, all), e); put(HUNT_FOG.sightM + 3); assert(!seen(e, u)); assert(!pickTarget([e], u, 60 / S, TargetingMode.First, all), 'nobody aims at what the fog hides');
  put(HUNT_FOG.sightM + 4); ov.fog.look = 0; ov.fog.step(0.001); assert(ov.fog.lost(e), 'the map leaves it out'); const L = ov.fog.watchers(); assert(ov.fog.eyes(e, L) > 0.3, 'but for its eyes'); put(HUNT_FOG.eyesM + 2); assert.equal(ov.fog.eyes(e, L), 0, 'and not even those further off'); put(8); ov.fog.look = 0; ov.fog.step(0.001); assert(!ov.fog.lost(e));
  const boss = g.spawnEnemy('bile_titan', 0), bal = g.spawnEnemy('red', 0); g.veils.step(0); assert(!boss.veil && !bal.veil, 'a boss or a balloon stands out of any fog'); boss.alive = bal.alive = false;
  // ---- a Beekeeper's smoke inside it hides better still
  g.veils.list.push({ id: 99, x: e.x, y: e.y, r: 10 / S, t: 2, dur: 6, hitAt: -99 }); g.veils.step(0); assert(Math.abs(Math.sqrt(e.veil) - VEIL.nearM / S - e.data.radius) < 1); g.veils.list = [];
  // ---- a guest is told, and sees the same
  const sent = JSON.parse(JSON.stringify(ov.snapshot())); assert.equal(sent.rd[6], 1); const gg = new Game(resolveMap(map)); gg.mode = 'overrun' as never; gg.net = 'client' as never; const guest = new Overrun(gg, { humans: [0, 1], localPid: 1, bots: 0, minutes: 0, hiveRounds: true } as never) as Any, heard: string[] = []; gg.noiseHook = (n) => { heard.push(n); };
  for (let t = 0; t < 5; t += DT) { guest.applySnap(sent, () => undefined); guest.update(gg, DT); } assert.equal(heard.filter((n) => n === 'foghorn').length, 1, 'one horn however often it is told'); assert.equal(guest.fog.k, 1); assert.equal(guest.fog.kind.id, 'hunter'); sent.rd[6] = 0; for (let t = 0; t < 6; t += DT) { guest.applySnap(sent, () => undefined); guest.update(gg, DT); } assert.equal(guest.fog.k, 0);
  // ---- the prize
  const down = ov.players[1]; down.role = 'down'; const had = ov.players.map((p: Any) => p.perks.length); clear(); ov.players.forEach((p: Any, i: number) => assert.equal(p.perks.length, had[i] + 1, 'everybody gets a perk, also who is down')); assert(!ov.fog.kind); down.role = 'survivor'; keep(HUNT_FOG.go + 0.5); assert.equal(ov.fog.k, 0); assert(g.enemies.every((q) => !q.veil), 'everybody in plain sight again'); assert.equal(ov.snapshot().rd[6], 0);
  // ---- with every perk, ★ instead
  for (const p of ov.players) p.perks = [...OV_PERKS]; go(12); assert.equal(ov.fog.kind.id, 'chupacabra'); keep(8); assert(g.chupas.night, 'dark enough for him in any light'); assert(![...ov.mobs].some((q: Any) => q.data.id === 'boss_leviathan')); const pts = ov.me.points; clear(); assert(ov.me.points >= pts + HUNT_FOG.stars); assert.equal(ov.me.perks.length, OV_PERKS.length);
  assert((12 - LEVI.round) % LEVI.rounds === 0, 'the giant was due'); go(13); keep(1); assert([...ov.mobs].some((q: Any) => q.data.id === 'boss_leviathan'), 'it comes a round later'); go(14); keep(1); assert(![...ov.mobs].some((q: Any) => q.data.id === 'boss_leviathan'));
  go(18); assert(!ov.raid && ov.fog.kind.id === 'armadillo'); keep(9); assert([...ov.mobs].every((q: Any) => q.data.id === 'armadillo'));
  // ---- a saved match starts the round again, fog and all
  const save = ov.checkpoint(); assert.equal(save.round, 17); const again = start(map).ov; again.restore(save); again.restT = 0.02; again.g.update(DT); assert.equal(again.round, 18); assert.equal(again.fog.kind?.id, 'armadillo');
  console.log(`  ✓ ${map}: rounds 5 to 18, sight, eyes, guests, prizes, saves`);
}
for (const map of ['morro', 'tropical']) { // ---- t302: Overrun without a limit: stations at a quarter of the price, and a Fog Hunt by the clock
  const g = new Game(resolveMap(map)); g.mode = 'overrun' as never; const ov = new Overrun(g, { humans: [0], localPid: 0, bots: 1, minutes: -1 } as never) as Any; ov.action(0, 'pick', { id: 'marine' });
  const ids = ov.stations.map((s: Any) => s.id); for (const st of OV_STATIONS) assert(ids.includes(st.id), st.id); for (const s of ov.stations) assert(g.walkable(s.x, s.y), `${s.id} stands on open ground`);
  const me = ov.me, u = me.unit, go = (id: string) => { const s = ov.stations.find((q: Any) => q.id === id); u.x = s.x; u.y = s.y; return ov.buy(me, id); };
  me.points = 624; assert.match(go('ironhide'), /625/); me.points = 625; assert.equal(go('ironhide'), ''); assert.equal(me.points, 0); assert(me.perks.includes('ironhide')); me.points = 1250; assert.equal(go('forge'), ''); assert.equal(me.forge, 1); me.points = 5000; const mean = (() => { let n = 0; for (let i = 0; i < 400; i++) { const was = me.points = 5000; me.perks = [...OV_PERKS]; ov.buy(me, 'cache'); n += go('cache') ? 0 : me.points - was; me.points = was; } return n / 400; })(); assert(mean < -50, `the cache costs more than it pays (${mean.toFixed(0)})`);
  me.perks = []; for (const p of ov.players) p.perks = [];
  const keep = (s: number) => { for (let t = 0; t < s; t += DT) { g.update(DT); for (const p of ov.players) if (p.unit) { p.unit.health.hp = p.unit.health.max; p.unit.safeUntil = 1e9; } } };
  ov.surgeT = 999; ov.weaverCame = true; ov.weaverT = 30; ov.elapsed = HUNT_FOG.at - 1; keep(0.5); assert(!ov.fog.kind); for (const e of ov.mobs) e.alive = false; ov.mobs.clear(); keep(1); assert.equal(ov.fog.kind.id, 'hunter'); const boss = ov.weaverT, surge = ov.surgeT; keep(12); assert([...ov.mobs].filter((e: Any) => e.alive).every((e: Any) => e.data.id === 'hunter')); assert(ov.mobs.size > 0); assert.equal(ov.weaverT, boss, 'bosses wait'); assert.equal(ov.surgeT, surge, 'the surge waits');
  const sent = JSON.parse(JSON.stringify(ov.snapshot())); assert.equal(sent.fg[0], 0); const gg = new Game(resolveMap(map)); gg.mode = 'overrun' as never; gg.net = 'client' as never; const guest = new Overrun(gg, { humans: [0, 1], localPid: 1, bots: 0, minutes: -1 } as never) as Any; for (let t = 0; t < 5; t += DT) { guest.applySnap(sent, () => undefined); guest.update(gg, DT); } assert.equal(guest.fog.kind.id, 'hunter'); assert.equal(guest.fog.k, 1); assert.equal(guest.fogLeft, sent.fg[1]); delete sent.fg; guest.applySnap(sent, () => undefined); assert(!guest.fog.kind);
  keep(HUNT_FOG.lasts); assert(!ov.fog.kind); assert(ov.players.filter((p: Any) => p.role === 'survivor').every((p: Any) => p.perks.length >= 1), 'the prize'); assert(ov.fogAt > ov.elapsed + 300);
  const sv = ov.checkpoint(); const g2 = new Game(resolveMap(map)); g2.mode = 'overrun' as never; const o2 = new Overrun(g2, { humans: [0], localPid: 0, bots: 1, minutes: -1 } as never) as Any; o2.restore(sv); assert(o2.fogAt > o2.elapsed); assert.equal(o2.fogN, 1); assert(o2.stations.length >= 7);
  console.log(`  ✓ ${map}: Overrun's stations and Fog Hunt`);
}
{ // ---- first person: it takes the far view and gives it back exactly
  (globalThis as Any).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1), cam = new THREE.PerspectiveCamera(); scene.fog = new THREE.Fog(0xa3aab8, 260, 3200); const fog = scene.fog as THREE.Fog, F = new Fog3d(scene, sun, hemi), { g, ov } = start('tropical', 0); g.veils.hideable = () => true;
  const e = ov.spawnMob('hunter', { x: 800, y: 800 }, 1); cam.position.set(800 * ov.S + 22, 1.6, 800 * ov.S); e.ang = 0; const look = () => F.update(ov.fog, g, cam, ov.S, () => 0, false, null, () => null); ov.fog.set('hunter'); for (let t = 0; t < 6; t += DT) { ov.fog.step(DT); sun.intensity = 3; look(); }
  assert(Math.abs(fog.far - FOG3.far) < 0.01 && fog.near <= FOG3.near + 0.01 && sun.intensity < 1); assert.equal(F.shown, 2, 'two eyes'); e.ang = Math.PI; look(); assert.equal(F.shown, 0, 'not from behind'); ov.fog.set(null); for (let t = 0; t < 6; t += DT) { ov.fog.step(DT); look(); }
  assert.deepEqual([fog.near, fog.far, sun.intensity, hemi.intensity, fog.color.getHex()], [260, 3200, 3, 1, 0xa3aab8], 'all as it was'); F.dispose(); console.log('  ✓ first person: closes in to ' + FOG3.far + ' m and gives everything back');
}
console.log('all good'); process.exit(0);
