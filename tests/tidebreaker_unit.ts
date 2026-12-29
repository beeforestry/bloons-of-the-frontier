// The Tidebreaker Destroyer: its ten looks from every side, the missile's explosion, the map-wide shot (Satellite Link) and the nuke, without a browser: npm run test:destroyer
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Game } from '../src/game/Game';
import { applySave, snapshot, type SaveData } from '../src/game/Save';
import { resolveMap } from '../src/data/maps';
import { allBuilds, artLook, bestStep, leadPath, upKey, type Up } from '../src/data/paths';
import { NUKE } from '../src/data/abilities';
import { SCALE } from '../src/core/scale';
import { DEFAULT_SETTINGS, Sync, type MpSettings } from '../src/net/Sync';
import { Versus } from '../src/net/Versus';
import { driveTidebreaker } from '../src/fps/tidebreaker3d';
import type { BulwarkRig } from '../src/fps/bulwark3d';
import { SUN, TIDE, TIDE_CELLS, TIDE_GUN, tideAt, tideFrames } from '../src/render/tidebreakerArt';
import MANIFEST from '../src/render/art.manifest.json';
import type { Enemy } from '../src/entities/Enemy';

const SHIP = 'unsc_destroyer', DT = 1 / 30, man = MANIFEST as Record<string, number[]>;
let seed = 7; Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const fresh = (map = 'tropical') => { const g = new Game(resolveMap(map)); g.res.load({ credits: 1e6, scrap: 1e4 }, true); return g; };
const run = (g: Game, s: number, each?: () => void) => { for (let t = 0; t < s; t += DT) { each?.(); g.update(DT); } };
const pin = (g: Game, e: Enemy, d: number, lane = 0) => { const at = g.paths[lane].at(d); e.stunT = 1; e.x = at.x; e.y = at.y; };
const wet = (g: Game) => { for (let y = 60; y < g.map.height - 60; y += 40) for (let x = 60; x < g.map.width - 60; x += 40) if (g.isWaterAt(x, y) && g.spotOk(SHIP, x, y)) return { x, y }; throw new Error('no water'); };
const ship = (g: Game, up: Up) => { const c = g.placementSpot(SHIP, wet(g)); assert(c); const t = g.placeTower(SHIP, c!); assert(t); for (let p = 0; p < 3; p++) for (let i = 0; i < up[p]; i++) t!.raise(g, p); assert.equal(upKey(t!.up), upKey(up)); return t!; };
const foe = (g: Game, d: number, hp = 1e6, lane = 0) => { const e = g.spawnEnemy('charger', d, 0, lane, 1); e.maxHp = e.hp = hp; e.shield = 0; return e; };

/** Width and height from a WebP file (VP8X or VP8). */
const webp = (b: Buffer): [number, number] => (b.toString('latin1', 12, 16) === 'VP8X' ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] : [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]);
for (const u of allBuilds()) { const p = leadPath(u); assert.equal(artLook(SHIP, u), p == null ? 0 : p * 3 + bestStep(u), upKey(u)); }
for (let i = 0; i < 10; i++) {
  assert(existsSync(`public/assets/v3/tidebreaker_${i}.webp`) && man[`tidebreaker_${i}`], 'its button'); const top = readFileSync(`public/assets/v3/tidetop_${i}.webp`), side = webp(top); assert(side[0] === side[1] && side[0] % TIDE.cols === 0, `${i}: 16 square headings`); assert(top.length < 4e5, `${top.length} bytes`); assert(!man[`tidetop_${i}`], 'loaded when first worn, not at the start'); const c = TIDE_CELLS[i]; assert(c[0] < -3 && c[0] > -7 && c[1] > 1, `cells ${i}`);
  const f = readFileSync(`public/assets/glb/tidebreaker_${i}.glb`), j = JSON.parse(f.subarray(20, 20 + f.readUInt32LE(12)).toString()), names = j.nodes.map((n: { name?: string }) => n.name); for (const n of ['hull', 'turret', 'gun', 'mg', 'muzzle']) assert(names.includes(n), `model ${i} has ${n}`); assert(f.length < 1.1e6, `model ${i}: ${f.length} bytes`);
  const tris = j.meshes.flatMap((m: { primitives: { indices: number }[] }) => m.primitives).reduce((a: number, p: { indices: number }) => a + j.accessors[p.indices].count / 3, 0); assert(tris < 24000, `model ${i}: ${tris} triangles`);
}
assert(TIDE_GUN[0] > 0 && existsSync('public/assets/v3/fx_mushroom_side.webp')); for (const n of ['puffs', 'blast', 'blast_sh', 'mushroom', 'mushroom_sh', 'missile', 'nuke']) assert(man[`fx_${n}`] && existsSync(`public/assets/v3/fx_${n}.webp`), n); console.log('✓ ten looks: pictures, models, moving parts');

{ // seen from above: whatever way the bow points, the picture next to it is less than half a step off, and the cells lie behind the middle
  for (let a = -9; a < 9; a += 0.013) { const f = tideFrames(a), st = (Math.PI * 2) / TIDE.n, near = (i: number, turn: number) => { const d = i * st + turn - a; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); }; assert(f.a >= 0 && f.a < 16 && f.b >= 0 && f.b < 16 && f.a !== f.b); assert(near(f.a, f.ra) < 1e-9 && near(f.b, f.rb) < 1e-9, `heading ${a}`); assert(Math.abs(f.ra) <= st / 2 + 1e-9 && Math.abs(f.rb) <= st + 1e-9 && f.k <= 0.5 + 1e-9); const [x, y] = tideAt(a, -5, 0); assert(x * Math.cos(a) + (y - 4) * Math.sin(a) < -30); }
  assert(SUN.x > 0 && SUN.y > SUN.x, 'shadows fall down the map, a little to the right'); console.log('✓ headings');
}
{ // from first person: the turrets stay on the target, the hull comes about only when they look far astern, the radar turns
  const node = () => ({ rotation: { x: 0, y: 0, z: 0, set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; } }, position: { x: 1.5 } }), root = node(), rig = { turret: node(), gun: node(), mg: node(), muzzle: node(), gunX: 1.5, yaw: null, x: 0, y: 0 } as unknown as BulwarkRig, st = { aim: 0.4, recoil: 0 };
  const go = (s: number, radar = false) => { for (let t = 0; t < s; t += 1 / 60) driveTidebreaker(root as never, rig, radar, st, 1 / 60, t); }, off = () => { const a = -(root.rotation.y + (rig.turret.rotation as unknown as { y: number }).y) - st.aim; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
  go(0.1); assert(off() < 1e-6); st.aim = 1.8; go(1); assert(off() < 1e-6 && Math.abs(rig.yaw! - 0.4) < 1e-6); st.aim = -2.4; go(5); assert(off() < 1e-6 && Math.abs(rig.yaw! - 0.4) > 0.3); st.recoil = 1; go(0.02); assert(rig.gun.position.x < 1.3); st.recoil = 0; go(0.02); assert.equal(rig.gun.position.x, 1.5); go(1, true); assert((rig.mg!.rotation as unknown as { y: number }).y > 1); console.log('✓ hull, turrets, guns and radar');
}

for (const map of ['tropical', 'morro']) { // the map-wide shot
  const g = fresh(map), t = ship(g, [0, 0, 1]), L = g.paths[0].length; let far = 0; for (let d = 200; d < L - 250; d += 50) { const a = g.paths[0].at(d), b = g.paths[0].at(far); if (Math.hypot(a.x - t.x, a.y - t.y) > Math.hypot(b.x - t.x, b.y - t.y) || !far) far = d; }
  const at = g.paths[0].at(far), D = Math.hypot(at.x - t.x, at.y - t.y), r0 = t.reach; assert(D > r0 * 1.5, `far away: ${D | 0} px, reach ${r0 | 0}`); const e = foe(g, far), pal = foe(g, far), hold = () => { pin(g, e, far); pin(g, pal, far); pal.x += 25; };
  run(g, 5, hold); assert.equal(e.hp, 1e6, 'out of reach before'); t.raise(g, 2); assert(t.reach > 1e4); let shots = 0; const seen = new Set<unknown>(), looks = new Set<string>();
  run(g, 8, () => { hold(); for (const p of g.projectiles) if (p.o.kind === 'missile' && !seen.has(p)) { seen.add(p); shots++; } for (const f of g.effects) looks.add(f.kind); });
  assert(shots >= 4 && e.hp < 1e6 && pal.hp < 1e6, `${shots} shots, ${1e6 - e.hp} and ${1e6 - pal.hp}`); assert(looks.has('blast'), 'the missile has its own explosion'); assert(e.markT > 0 || (e as unknown as Record<string, unknown>).markT !== 0);
  // one that walks: the missile follows it
  e.alive = pal.alive = false; run(g, 4); const w = foe(g, Math.max(100, far - 100)); w.stunT = 0; let hits = 0, hp = w.hp; run(g, 10, () => { if (w.hp < hp) { hits++; hp = w.hp; } }); assert(hits >= 4, `${hits} hits on a walking enemy`); console.log(`✓ ${map}: hits at ${D | 0} px (reach before: ${r0 | 0}), ${hits} hits on a walking one`);
}

const nuke = (g: Game) => g.strikes.find((s) => s.kind === 'nuke');
for (const mode of ['solo', 'coop', 'versus'] as const) { // the nuke
  const g = fresh(); g.mode = mode as never; if (mode === 'versus') g.versus = new Versus(300, 0, 1) as never; const t = ship(g, [0, 2, 0]); assert.equal(t.ability, undefined); assert(!t.useAbility(g)); t.raise(g, 1); assert.equal(t.ability, 'nuke');
  assert.equal(t.abilityCd, NUKE.first); assert(!t.useAbility(g), 'it loads first'); run(g, NUKE.first + 0.1); assert.equal(t.abilityCd <= 0, true); assert(!t.useAbility(g) && t.abilityCd <= 0, 'nobody to aim at: nothing is spent');
  t.disabledT = 0; const L = g.paths[0].length, all: [Enemy, number, number][] = []; for (let i = 0; i < 24; i++) { const l = i % g.paths.length, d = 150 + (i / 24) * (g.paths[l].length - 400); all.push([foe(g, d, 1e6, l), d, l]); } const air = g.spawnEnemy('moab', L * 0.4, 0, 0, 1); air.maxHp = air.hp = 1e6; air.shield = 0;
  const big = all[9]; big[0].maxHp = big[0].hp = 2e6; const hold = () => { t.combat!.cooldown = 9; for (const [e, d, l] of all) pin(g, e, d, l); pin(g, air, L * 0.4); }; hold(); assert(t.useAbility(g)); assert.equal(t.abilityCd, t.abilityMax); assert(!t.useAbility(g), 'once'); const s = nuke(g)!; assert(s && s.nuke!.at === big[0], 'aimed at the strongest');
  const cnt = new Map<Enemy, number>(), hp = new Map(all.map(([e]) => [e, e.hp] as const)); run(g, NUKE.fall - 0.1, hold); for (const [e] of all) assert.equal(e.hp, hp.get(e), 'nothing before it lands'); assert(Math.hypot(s.x - big[0].x, s.y - big[0].y) < 5);
  run(g, 4, () => { hold(); for (const [e] of all) if (e.hp < hp.get(e)!) { cnt.set(e, (cnt.get(e) ?? 0) + 1); hp.set(e, e.hp); } }); for (const [e] of all) assert.equal(cnt.get(e), 1, 'everyone, once'); assert(1e6 - air.hp >= 400, 'balloons too');
  const d = all.map(([e]) => (e === big[0] ? 2e6 : 1e6) - e.hp), edge = Math.min(...d), mid = 2e6 - big[0].hp; assert(mid > edge * 2 && mid < edge * 4.7, `${mid} in the middle, ${edge} at the edge`); assert(edge >= 500, `${edge}`); run(g, NUKE.show); assert(!nuke(g), 'the cloud goes'); assert(SCALE.range > 0);
  const c0 = t.abilityCd; run(g, c0 + 0.1, hold); assert(t.useAbility(g), 'and again after its cooldown'); console.log(`✓ nuke, ${mode}: ${edge | 0} to everyone, ${mid | 0} in the middle, every ${t.abilityMax} s`);
}
{ const g = fresh(), t = ship(g, [0, 3, 2]); assert(t.reach > 1e4 && t.ability === 'nuke', 'one ship can have both'); const n = t.t.combat!.nuke!; (t as unknown as { fused: boolean }).fused = true; t.setUp(g, [0, 3, 2]); assert(t.t.combat!.nuke! > n && t.t.combat!.global === 1, 'fused: a bigger nuke, the same map'); }

{ // an old game: what you had stays, and the ship gains
  const g = fresh(); ship(g, [0, 3, 0]); const s = JSON.parse(JSON.stringify(snapshot(g, 'medium' as never))) as SaveData, back = (o: Record<string, unknown>) => { const k = fresh(); const q = JSON.parse(JSON.stringify(s)) as SaveData; q.towers = [{ ...q.towers[0], ...o } as never]; if (!('up' in o)) delete (q.towers[0] as { up?: string }).up; applySave(k, q); return k.towers[0]; };
  assert.equal(back({ up: '030' }).ability, 'nuke'); assert(back({ up: '002' }).reach > 1e4); assert.equal(back({ up: '003' }).t.combat!.mgDamage! > 0, true); assert.equal(upKey(back({ tier: 2, br: 1 }).up), '030'); assert.equal(upKey(back({ tier: 1 }).up), '200'); console.log('✓ old saves');
}

{ // online: the guest presses, the host decides, both see it once; a guest who comes back does not see it launched twice
  type Msg = Record<string, unknown>; const net = (role: 'host' | 'client') => ({ role, code: 'TEST', run: 1, conns: new Map<number, unknown>(), cards: new Map(), onMsg: (_p: number, _m: Msg) => {}, onLeave: () => {}, onJoin: () => {}, onStatus: () => {}, close() {}, lockSlots() {}, send(_p: number, _m: Msg) {}, broadcast(_m: Msg) {} });
  for (const mode of ['coop', 'versus'] as const) {
    const S: MpSettings = { ...DEFAULT_SETTINGS, mode, credits: 60000, waveTimer: 0, hostRole: mode === 'versus' ? 'invader' : 'defender' }, P = [{ pid: 0, name: 'A', ready: true }, { pid: 1, name: 'B', ready: true }], hn = net('host'), cn = net('client'), wire = (m: Msg) => JSON.parse(JSON.stringify(m)) as Msg; hn.conns.set(1, {}); cn.conns.set(0, {});
    const hg = fresh(), cg = fresh(), host = new Sync(hg, hn as never, S, P, 0), guest = new Sync(cg, cn as never, S, P, 1); hn.send = hn.broadcast = ((...a: unknown[]) => { cn.onMsg(0, wire(a[a.length - 1] as Msg)); }) as never; cn.send = ((_: number, m: Msg) => hn.onMsg(1, wire(m))) as never;
    let flew = 0; const seen = new Set<unknown>(), tick = (s: number, each?: () => void) => { for (let t = 0; t < s; t += DT) { each?.(); hg.update(DT); host.update(DT); cg.update(DT); for (const q of cg.strikes) if (q.kind === 'nuke' && !seen.has(q)) { seen.add(q); flew++; } } };
    tick(0.4); cg.placeTower(SHIP, cg.placementSpot(SHIP, wet(cg))!); tick(0.4); const ht = hg.towers.find((t) => t.owner === 1)!, ct = cg.towers[0]; assert(ht && ct); for (let i = 0; i < 3; i++) { assert(ct.upgrade(cg, 1)); tick(0.3); } assert.equal(upKey(ht.up), '030'); assert.equal(ct.ability, 'nuke'); tick(NUKE.first);
    const e = foe(hg, 700, 1e6), hold = () => pin(hg, e, 700); tick(0.5, hold); const hp = e.hp; ht.combat!.cooldown = 99; tick(3, () => { hold(); ht.combat!.cooldown = 9; }); const h1 = e.hp; ct.useAbility(cg); tick(0.5, () => { hold(); ht.combat!.cooldown = 9; }); assert(nuke(hg), `${mode}: the host launched it`); assert.equal(flew, 1, `${mode}: the guest sees it`); assert(ht.abilityCd > 60 && ct.abilityCd > 60); void hp;
    assert.equal(hg.strikes.filter((q) => q.kind === 'nuke').length, 1); tick(8, () => { hold(); ht.combat!.cooldown = 9; }); assert.equal(flew, 1, `${mode}: once`); assert(h1 - e.hp >= 500, `${mode}: ${h1 - e.hp} damage`); for (const s of [host, guest]) s.dispose(); console.log(`✓ online, ${mode}`);
  }
}
console.log('destroyer: all good');
