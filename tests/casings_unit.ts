// Spent cartridge cases (src/game/casings.ts, src/render/casingsFx.ts), without a browser: npm run test:casings
// Only what fires cartridges throws them; they fly in one piece, land and lie still; they fade; there are never more than the cap and never more a
// second than the screen can show; a crater wipes them; nothing of the match changes because of them; and a full house costs next to nothing.
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { Brass, CASES, Case, fallOf, flyAt, type Fall } from '../src/game/casings';
import { towerVoice, unitVoice } from '../src/game/voices';
import { resolveMap } from '../src/data/maps';
import { TOWERS, towerById } from '../src/data/towers';
import { UNITS, SURVIVAL_UNITS, unitById } from '../src/data/units';
import { paintCase } from '../src/render/casingsFx';
import type { Tower } from '../src/entities/Tower';
import type { Unit } from '../src/entities/Unit';

const only = process.argv[2], part = (name: string, f: () => void) => { if (only && only !== name) return; const t = Date.now(); f(); console.log(`✓ ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); };
const DT = 1 / 60, fresh = (map = 'morro') => { const g = new Game(resolveMap(map)); g.res.load({ credits: 1e6, scrap: 1e4 }, true); return g; };
const squad = (g: Game, id: string): Unit => { const s = g.spawnSquad(unitById(id), { x: 900, y: 900 }, false); for (const u of s.units) u.dropT = 0; return s.units[0]; };
const tower = (id: string) => ({ data: towerById(id), t: towerById(id).tiers[0], x: 900, y: 900, aim: 0 }) as unknown as Tower;

part('who', () => {
  const g = fresh(), B = g.brass, guns: Record<string, Case> = { unsc_autoturret: Case.Heavy, unsc_firebase: Case.Rifle, sniper_monkey: Case.Heavy, unsc_flak: Case.Flak, unsc_tank: Case.Shell };
  for (const d of TOWERS) { const n = B.n, t = tower(d.id); B.tower(t, towerVoice(t)); assert.equal(B.n - n, d.id in guns ? 1 : 0, d.id); if (B.n > n) assert.equal(B.kind[n], guns[d.id], d.id); B.step(1); }
  { const n = B.n, t = tower('unsc_tank'); B.tower(t, towerVoice(t, true), true); assert.equal(B.kind[n], Case.Heavy, 'the roof gunner'); const m = B.n, s = tower('unsc_destroyer'); B.tower(s, towerVoice(s, true), true); assert.equal(B.n, m, 'the ship keeps its own'); }
  const want: Record<string, (Case | null)[]> = { marine: [1, 1, 1], odst: [0, 1, 1], antitank: [2, 2, 2], warthog: [3, null, 3], scorpion: [5, 5, 5], skyranger: [3, 3, null] };
  for (const d of [...UNITS, ...SURVIVAL_UNITS]) for (const [i, t] of d.tiers.entries()) { B.step(1); const n = B.n, u = { data: d, x: 900, y: 900, aimed: 0, manual: null, netAim: null, garrison: null, squad: { units: [1], center: { x: 900, y: 900 } } } as unknown as Unit; B.unit(u, unitVoice(u, t.weapon, t.stats.range >= 60));
    const c = want[d.id]?.[i] ?? null; assert.equal(B.n - n, c === null ? 0 : 1, `${d.id} ${i}`); if (c !== null) assert.equal(B.kind[n], c, `${d.id} ${i}`); }
});

part('flight', () => { // without a jump, never under the ground, still at the end, to the right of who fired
  const o = {} as Fall, p = { d: 0, z: 0 }; for (const [c, C] of CASES.entries()) for (const [h, v, vz] of [[1.35, 1.7, 1.7], [6.5, 0.9, 0.4], [0.05, 2, 1]]) { fallOf(h, v, vz, C.hop, o); let d = 0, z = h; for (let t = 0; t < o.rest + 0.2; t += 1 / 240) { flyAt(o, t, h, v, vz, C.hop, p); assert(p.z >= -1e-6, `${c}`); assert(p.d >= d - 1e-6); assert(Math.abs(p.z - z) < 0.07 && p.d - d < 0.02); d = p.d; z = p.z; } assert.equal(p.z, 0); assert(Math.abs(p.d - o.far) < 1e-6); assert(o.rest < 3); }
  const g = fresh(), B = g.brass, S = g.map.mpp!; for (const id of ['unsc_autoturret', 'unsc_tank', 'sniper_monkey', 'unsc_flak']) for (let k = 0; k < 12; k++) { const n = B.n; B.step(1); B.tower(tower(id), towerVoice(tower(id))); fallOf(B.up[n], B.v[n], B.vz[n], CASES[B.kind[n]].hop, o); const y = (B.y[n] - 900) * S + Math.sin(B.way[n]) * o.far; assert(y > 0.9, `${id} ${y}`); assert(Math.hypot((B.x[n] - 900) * S, (B.y[n] - 900) * S) < 2.5); }
});

part('fading', () => {
  const g = fresh(), B = g.brass; B.tower(tower('unsc_autoturret'), 'chaingun'); assert.equal(B.fade(0), 1); let last = 1, s = 0; for (; s < 90 && last > 0; s++) { B.step(1); const a = B.fade(0); assert(a <= last && last - a < 0.16); last = a; } assert.equal(last, 0); assert(s > 50 && s < 75, `gone after ${s} s`);
});

part('cap', () => {
  const g = fresh(), B = ((g as unknown as { brass: Brass }).brass = new Brass(g, 200)); for (let k = 0; k < 900; k++) { B.step(0.1); B.tower(tower('unsc_autoturret'), 'chaingun'); } assert.equal(B.x.length, 200); assert.equal(B.fade(B.n - 200), 0); assert(B.fade(B.n - 1) === 1); let d = 0; for (let i = B.n - 199; i < B.n; i++) d = Math.max(d, Math.abs(B.fade(i) - B.fade(i - 1))); assert(d < 0.2, `no jump ${d}`);
});

part('a full house', () => { // 1200 turrets and 300 marines firing as fast as they can
  const g = fresh(), B = g.brass, u = squad(g, 'marine'); const T = Array.from({ length: 1200 }, (_, i) => Object.assign(tower('unsc_autoturret'), { x: 300 + (i % 40) * 30, y: 300 + Math.floor(i / 40) * 30 })); const t0 = process.hrtime.bigint(), by = new Map<number, number>(); let was = 0;
  for (let k = 0; k < 60 * 20; k++) { for (let i = k % 6; i < T.length; i += 6) { const n = B.n; B.tower(T[i], 'chaingun'); if (B.n > n && k > 120) by.set(Math.floor(i / 300), (by.get(Math.floor(i / 300)) ?? 0) + 1); } for (let i = 0; i < 30; i++) B.unit(u, 'rifle'); B.step(DT); if (k === 120) was = B.n; }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 1200, a = (B.n - was) / 18; assert(a > 20 && a < 60, `${a} a second`); assert(by.size === 4 && [...by.values()].every((n) => n > 30), 'from every corner: ' + [...by.values()]); assert(ms < 0.5, `${ms} ms a tick`); console.log(`  ${a.toFixed(0)} a second, ${ms.toFixed(3)} ms a tick`);
});

part('first person', () => { // what is near the eye comes first; your own gun's are thrown by the view
  const g = fresh(), B = g.brass, u = squad(g, 'marine'); B.look(900, 900, 200, u); B.unit(u, 'rifle'); assert.equal(B.n, 0); B.look(900, 900, 200, null); B.unit(u, 'rifle'); assert.equal(B.n, 1); B.hand('rifle', 901, 901, 1.4, u, 1, 2, 1.5); assert.equal(B.own[1], 1); B.hand('dart', 901, 901, 1.4, u, 1, 2, 1.5); B.hand('musket', 901, 901, 1.4, u, 1, 2, 1.5); assert.equal(B.n, 2);
});

part('craters', () => {
  const g = fresh(), B = g.brass; for (let i = 0; i < 20; i++) { B.step(1); B.tower(Object.assign(tower('unsc_autoturret'), { x: 900 + i * 20 }), 'chaingun'); } const was = B.wiped; g.time += 9; g.splash(1100, 900, 100, 300, 'explosive'); assert.equal(g.craters.list.length, 1); B.step(DT); assert.equal(B.wiped, was + 1); const c = g.craters.list[0], S = g.map.mpp!; for (let i = 0; i < 20; i++) assert.equal(B.life[i] > 0, Math.hypot(B.x[i] - c.x, B.y[i] - c.y) * S >= c.r * 1.3);
});

part('only to look at', () => { // the same match with and without them
  const run = (on: boolean) => { let s = 9; const was = Math.random; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647); try { const g = fresh(); if (!on) { g.brass.unit = () => {}; g.brass.tower = () => {}; } g.spawnSquad(unitById('marine'), { x: 700, y: 700 }, false); g.spawnSquad(unitById('scorpion'), { x: 760, y: 700 }, false); for (const u of g.units) u.dropT = 0; const es = [0, 1, 2].map((i) => { const e = g.spawnEnemy('charger', 0, 0, 0, 3); e.x = 800 + i * 10; e.y = 720; e.stunT = 99; return e; });
    for (let i = 0; i < 400; i++) g.update(DT); if (on) assert(g.brass.n > 10, `${g.brass.n} thrown`); return JSON.stringify([s, g.units.map((u) => [u.x, u.y, u.health.hp]), es.map((e) => [e.x, e.y, e.hp]), g.res.credits]); } finally { Math.random = was; } };
  assert.equal(run(true), run(false));
});

part('pictures', () => { // each kind in 16 directions, inside its cell, lit from the sun's side
  for (let c = 0; c < CASES.length; c++) { const p = paintCase(c as Case); for (let d = 0; d < 16; d++) { let n = 0, sum = 0; for (let j = 0; j < p.h; j++) for (let i = 0; i < p.h; i++) { const a = p.flying[(j * p.w + d * p.h + i) * 4 + 3]; if (a > 128) { n++; sum += p.flying[(j * p.w + d * p.h + i) * 4]; } if (i === 0 || j === 0 || i === p.h - 1 || j === p.h - 1) assert.equal(p.lying[(j * p.w + d * p.h + i) * 4 + 3], 0, `${c} ${d} touches its edge`); } assert(n > 250, `${c} ${d}: ${n}`); assert(sum / n > 90); } }
});
