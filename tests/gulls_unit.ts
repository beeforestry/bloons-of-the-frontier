// The gulls (src/game/gulls.ts, src/render/gullArt.ts), without a browser: npm run test:gulls
// They keep to the coast and above the ground, in one piece; they scatter from a blast close by, not from a far or tiny one, and find together
// again; at night they are gone; a match plays out the same with and without them; and they cost next to nothing.
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { coastOf, GULL, Gulls } from '../src/game/gulls';
import { bend, gullMesh, plume, wingsAt, type Part } from '../src/game/gullPose';
import { BEATS, paintGull } from '../src/render/gullArt';
import { groundH } from '../src/data/terrain';
import { resolveMap } from '../src/data/maps';

const part = (name: string, f: () => void) => { const t = Date.now(); f(); console.log(`✓ ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }, F = 1000 / 60;
const fresh = (map = 'morro', phone = false, seed = 7) => { const g = new Game(resolveMap(map)), G = ((g as unknown as { gulls: Gulls }).gulls = new Gulls(g, phone, seed)); let now = 1000; const night = { n: 0 }; Object.defineProperty(g, 'dayMix', { get: () => ({ n: night.n }) }); return { g, G, night, run: (s: number, each?: (t: number) => void) => { for (let t = 0; t < s * 60; t++) { G.advance((now += F)); each?.(t); } } }; };
const birds = (G: Gulls) => G.flocks.flatMap((f) => f.birds);

for (const map of ['tropical', 'morro']) part('along the coast, ' + map, () => {
  const { g, G, run } = fresh(map), S = g.map.mpp!, c = coastOf(g.map, (x, y) => g.isWaterAt(x, y)); assert(c.length > 300, `${c.length} places`); run(0.1); assert.equal(G.flocks.length, GULL.flocks.length); const n = birds(G).length; assert(n >= 27 && n <= 38, `${n}`);
  let near = 0, all = 0, over = 0, banked = 0, flap = 0, low = 0, worst = 99; const was = new Map<object, [number, number, number, number]>(); run(150, (t) => { for (const b of birds(G)) { const w = was.get(b); assert(Number.isFinite(b.x + b.y + b.z + b.ang + b.bank + b.pitch + b.beat)); if (w) assert(Math.hypot(b.x - w[0], b.y - w[1]) < 0.35 && Math.abs(b.z - w[2]) < 0.2, 'no jumps'); was.set(b, [b.x, b.y, b.z, b.ang]);
    const q = (v: number, m: number) => Math.max(0, Math.min(m, v / S)); const up = b.z - groundH(g.map, q(b.x, g.map.width), q(b.y, g.map.height)); if (up < 1.5) low++; worst = Math.min(worst, up); assert(b.z < 75); if (Math.abs(b.bank) > 0.15) banked++; if (b.amp > 0.5) flap++; if (t % 30 === 0) { all++; let d = 1e9; for (const p of c) d = Math.min(d, Math.hypot(p[0] - b.x, p[1] - b.y)); if (d < 30) near++; if (g.isWaterAt(b.x / S, b.y / S)) over++; } } });
  const N = n * 9000; assert(low / N < 0.0005, `${low} of ${N} in the ground, ${worst} m`); assert(near / all > 0.75, `near the coast ${near / all}`); assert(banked / N > 0.03 && flap / N > 0.25 && flap / N < 0.85, `${banked / N} ${flap / N}`); console.log(`  ${n} birds, ${((near / all) * 100).toFixed(0)}% of the time within 30 m of the shore, ${((over / all) * 100).toFixed(0)}% over water, ${((flap / N) * 100).toFixed(0)}% beating their wings, lowest ${worst.toFixed(1)} m above the ground`);
  for (const f of G.flocks) { const x = f.birds.reduce((a, b) => a + b.x, 0) / f.birds.length, y = f.birds.reduce((a, b) => a + b.y, 0) / f.birds.length; for (const b of f.birds) assert(Math.hypot(b.x - x, b.y - y) < 30, 'a flock stays together'); }
});

part('scatter', () => {
  const { g, G, run } = fresh('tropical'), S = g.map.mpp!; run(20); const f = G.flocks[0], mid = () => [0, 1].map((k) => f.birds.reduce((a, b) => a + (k ? b.y : b.x), 0) / f.birds.length), far = (x: number, y: number) => f.birds.reduce((a, b) => a + Math.hypot(b.x - x, b.y - y), 0) / f.birds.length, wide = () => { const [x, y] = mid(); return far(x, y); };
  const [x, y] = mid(), d0 = far(x, y), w0 = wide(), z0 = f.birds.reduce((a, b) => a + b.z, 0) / f.birds.length; g.fx({ kind: 'blast', x: x / S, y: y / S, r: 9, dur: 0.3 }); run(0.2); assert.equal(G.scares, 0, 'a tiny one is nothing to them'); g.fx({ kind: 'blast', x: x / S + 2400, y: y / S, r: 60, dur: 0.3 }); run(0.2); assert(f.birds.every((b) => b.panic <= 0), 'nor a far one');
  const [x1, y1] = mid(); g.fx({ kind: 'boom', x: x1 / S, y: y1 / S, r: 60, dur: 0.3 }); run(0.05); assert.equal(G.scares, 1); assert(f.birds.filter((b) => b.panic > 0).length === f.birds.length); run(2.2); const d1 = far(x1, y1); assert(d1 > d0 + 14, `away: ${d0} to ${d1}`); assert(f.birds.reduce((a, b) => a + b.z, 0) / f.birds.length > z0 + 2, 'and up'); const w1 = wide(); assert(w1 > w0 * 2, `apart: ${w0} to ${w1}`);
  run(28); const w2 = wide(); assert(w2 < w0 * 1.7 + 1, `together again: ${w2}`); console.log(`  ${d0.toFixed(0)} m from the middle before, ${d1.toFixed(0)} m from the blast two seconds later, ${w2.toFixed(0)} m from the middle after half a minute`);
  for (let i = 0; i < 400; i++) { g.fx({ kind: 'boom', x: 2000 + (i % 20) * 30, y: 900, r: 70, dur: 0.3 }); } run(2); for (const b of birds(G)) assert(Number.isFinite(b.x)); // a heavy battle
});

part('night', () => { const { G, run, night } = fresh('tropical'); run(5); night.n = 1; run(70); assert(G.flocks.every((f) => f.gone), 'at their roosts'); night.n = 0; run(30); assert(G.flocks.every((f) => !f.gone)); const c = fresh('morro'); c.night.n = 1; c.run(2); assert(c.G.flocks.length && c.G.flocks.every((f) => f.gone), 'none to begin with'); const p = fresh('morro', true); p.run(1); assert(birds(p.G).length <= 18, 'fewer on a phone'); });

part('the match is the same', () => { // same dice, with and without them, and with the clock standing still
  const real = Math.random, play = (fly: boolean) => { let s = 5; Math.random = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); const g = new Game(resolveMap('tropical')); g.res.load({ credits: 1e6, scrap: 1e4 }, true); let now = 1; for (let i = 0; i < 12; i++) g.spawnEnemy(i % 3 ? 'charger' : 'gargoyle', i % 2, 0, 0, 1); for (let i = 0; i < 900; i++) { if (i % 90 === 0) g.splash(1200 + i, 1400, 60, 5, 'explosive' as never); g.update(1 / 60); if (fly) g.gulls.advance((now += F)); } return JSON.stringify([g.time, s, g.enemies.map((e) => [e.x, e.y, e.hp]), g.units.map((u) => [u.x, u.y])]); };
  try { const a = play(false), b = play(true); assert(a.length > 200); assert.equal(a, b); } finally { Math.random = real; }
});

part('a gull', () => {
  const w = { a1: 0, a2: 0, fold: 0 }; for (const fine of [true, false]) { const m = gullMesh(fine); assert(m.idx.length / 3 < (fine ? 800 : 300)); for (let t = 0; t < m.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => m.idx[t + k]), v = (i: number) => m.pos.slice(i * 3, i * 3 + 3), A = v(a), e = v(b).map((q, i) => q - A[i]), f = v(c).map((q, i) => q - A[i]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], s = m.nor.slice(a * 3, a * 3 + 3), dot = n[0] * s[0] + n[1] * s[1] + n[2] * s[2]; assert(dot > -1e-5, `faces out: part ${m.part[a]}`); } }
  for (let k = 0; k < 20; k++) { wingsAt((k / 20) * 6.283, 1, w); const r: [number, number, number] = [0, 0, 0.7], l: [number, number, number] = [0, 0, -0.7]; bend(r, [0, 1, 0], 1, w); bend(l, [0, 1, 0], -1, w); assert(Math.abs(r[1] - l[1]) < 1e-9 && Math.abs(r[2] + l[2]) < 1e-9 && Math.abs(r[2]) < 0.72 && r[2] > 0.25, 'both wings alike'); }
  for (let p = 0; p < 5; p++) for (let i = 0; i < 400; i++) for (const c of plume(p as Part, (i % 20) / 19, Math.floor(i / 20) / 19)) assert(c >= 0 && c <= 1);
  const t0 = process.hrtime.bigint(); for (let p = 0; p <= BEATS; p++) { const q = paintGull(64, p, 0.6); let on = 0, edge = 0; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (q[(y * 64 + x) * 4 + 3] > 8) { on++; if (!x || !y || x === 63 || y === 63) edge++; } assert(on > 200 && on < 1400 && !edge, `pose ${p}: ${on} px, ${edge} cut off`); } console.log(`  ${(Number(process.hrtime.bigint() - t0) / 9e6).toFixed(1)} ms a picture`);
});

part('cost', () => { const { G, run } = fresh('morro'); run(1); const t0 = process.hrtime.bigint(); run(40); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 2400; assert(ms < 0.4, `${ms}`); console.log(`  ${ms.toFixed(3)} ms a frame for ${birds(G).length} birds`); });
