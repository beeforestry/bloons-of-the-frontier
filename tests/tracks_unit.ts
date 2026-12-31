// Marks in sand and grass (src/game/tracks.ts, src/data/trackGround.ts, src/render/trackArt.ts), without a browser: npm run test:tracks
// They show on grass and sand only, a little on the paving next to it; they fade; there are never more than the cap; a crater wipes them;
// nothing of the match changes because of them; and a full house costs next to nothing.
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { Tracks } from '../src/game/tracks';
import { resolveMap } from '../src/data/maps';
import { unitById } from '../src/data/units';
import { trackGround } from '../src/data/trackGround';
import { CELLS, trackAtlas } from '../src/render/trackArt';

const only = process.argv[2], part = (name: string, f: () => void) => { if (only && only !== name) return; const t = Date.now(); f(); console.log(`✓ ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); };
const DT = 1 / 60, fresh = (map: string) => { const g = new Game(resolveMap(map)); g.res.load({ credits: 1e6, scrap: 1e4 }, true); return g; };
/** One of them, walked by hand from a to b (px) at `v` px a second; only the marks are stepped. */
const walk = (g: Game, o: { x: number; y: number }, a: [number, number], b: [number, number], v = 60) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / v / DT); for (let i = 0; i <= n; i++) { o.x = a[0] + ((b[0] - a[0]) * i) / n; o.y = a[1] + ((b[1] - a[1]) * i) / n; g.tracks.step(DT); } };
const unit = (g: Game, id: string, at: [number, number]) => { const s = g.spawnSquad(unitById(id), { x: at[0], y: at[1] }, false); g.units = g.units.filter((u) => !s.units.includes(u) || u === s.units[0]); s.units.length = 1; s.units[0].dropT = 0; return s.units[0]; };
const marks = (g: Game) => { const T = g.tracks, out: number[] = []; for (let i = Math.max(0, T.n - T.cap); i < T.n; i++) out.push(i); return out; };

part('ground', () => {
  const m = resolveMap('morro'), t = resolveMap('tropical');
  assert.equal(trackGround(m, 1200, 900), 1, 'the lawn'); assert.equal(trackGround(m, 1000, 1528), 0, 'the paved road'); assert.equal(trackGround(m, 2900, 1500), 0, 'the fort'); assert.equal(trackGround(m, 4300, 200), 0, 'the sea'); assert.equal(trackGround(m, 300, 2700), 0, 'the graveyard');
  assert.equal(trackGround(t, 3000, 870), 2, 'the north beach'); assert.equal(trackGround(t, 2700, 1590), 2, 'the south beach'); assert.equal(trackGround(t, 1300, 1400), 0, 'the asphalt'); assert.equal(trackGround(t, 2000, 400), 0, 'the bay'); assert.equal(trackGround(t, 700, 1250), 1, 'the park');
  assert.equal(trackGround(t, -5, 9), 0); assert.equal(trackGround(t, NaN, 9), 0); assert.equal(trackGround(resolveMap('garden'), -1, 5), 0);
});

part('who', () => {
  for (const [id, cell] of [['scorpion', 0], ['warthog', 1], ['marine', 2], ['monkey_soldier', 3], ['skyranger', -1]] as const) { const g = fresh('morro'), u = unit(g, id, [900, 900]); walk(g, u, [900, 900], [1300, 900]); const L = marks(g);
    if (cell < 0) { assert.equal(L.length, 0, 'an aircraft leaves none'); continue; } const S = g.map.mpp!, p = g.tracks.kind[L[0]]!; assert.equal(p.cell, cell, id); assert(Math.abs(L.length - (400 * S) / p.gap) <= 2, `${id}: ${L.length} marks`); for (const i of L) assert(Math.abs(g.tracks.ang[i]) < 0.01 && Math.abs(g.tracks.y[i] - 900) < 1); }
  for (const [id, n] of [['bile_titan', 1], ['boss_scarab', 1], ['charger', 1], ['scavenger', 0], ['bramble', 0], ['moab', 0]] as const) { const g = fresh('morro'), e = g.spawnEnemy(id, 0, 0, 0, 1); walk(g, e, [900, 900], [1300, 900]); assert.equal(marks(g).length > 5 ? 1 : 0, n, id); }
  const g = fresh('morro'), u = unit(g, 'marine', [900, 900]); for (let i = 0; i < 600; i++) { u.x = 900 + Math.sin(i) * 3; g.tracks.step(DT); } assert.equal(g.tracks.n, 0, 'standing about leaves none');
  walk(g, u, [900, 900], [950, 900]); const n = g.tracks.n; u.x = 1500; g.tracks.step(DT); assert(g.tracks.n - n <= 1, 'nor does being put somewhere else');
});

part('paving', () => { // from the lawn over the paved road: a few faint ones, then none
  const g = fresh('morro'), u = unit(g, 'marine', [1000, 1300]); walk(g, u, [1000, 1300], [1000, 1700]); const T = g.tracks, L = marks(g), hard = L.filter((i) => !trackGround(g.map, T.x[i], T.y[i])), soft = L.filter((i) => trackGround(g.map, T.x[i], T.y[i]));
  assert(hard.length >= 2 && soft.length > 15); for (const i of hard) assert(T.a[i] < 0.5 * T.a[soft[0]]); assert(T.a[hard[0]] > T.a[hard[hard.length - 1]]);
  const g2 = fresh('morro'), v = unit(g2, 'scorpion', [300, 1482]); walk(g2, v, [300, 1482], [1600, 1560]); assert(g2.tracks.n < 14, `a tank on the road all the way: ${g2.tracks.n}`);
});

part('fading', () => {
  const g = fresh('morro'), u = unit(g, 'marine', [900, 900]); walk(g, u, [900, 900], [1000, 900]); const T = g.tracks, i = T.n - 1, a0 = T.fade(i), life = T.life[i]; assert(a0 > 0.5); let last = a0;
  for (let s = 0; s < life + 1; s++) { for (let k = 0; k < 60; k++) T.step(DT); const a = T.fade(i); assert(a <= last + 1e-6 && last - a < 0.08, 'slowly'); last = a; } assert.equal(last, 0);
});

part('cap', () => { // the oldest go first, and have faded by then
  const g = fresh('morro'), T = (g as { tracks: Tracks }).tracks = new Tracks(g, 200), u = unit(g, 'scorpion', [300, 900]); for (let k = 0; k < 6; k++) walk(g, u, k % 2 ? [1500, 900] : [300, 900], k % 2 ? [300, 900] : [1500, 900], 400);
  assert(T.n > 500 && T.x.length === 200); assert.equal(T.fade(T.n - 200), 0); assert(T.fade(T.n - 100) > 0.5); let d = 0; for (let i = T.n - 199; i < T.n; i++) d = Math.max(d, Math.abs(T.fade(i) - T.fade(i - 1))); assert(d < 0.08, `no jump ${d}`);
});

part('craters', () => {
  const g = fresh('morro'); let u = unit(g, 'scorpion', [900, 900]); walk(g, u, [900, 900], [1300, 900]); const T = g.tracks, was = T.wiped; g.time += 9; g.splash(1100, 900, 100, 300, 'explosive'); assert.equal(g.craters.list.length, 1); T.step(DT); assert.equal(T.wiped, was + 1);
  const c = g.craters.list[0], S = g.map.mpp!; for (const i of marks(g)) assert(T.life[i] > 0 === Math.hypot(T.x[i] - c.x, T.y[i] - c.y) * S >= c.r * 1.5);
});

part('only to look at', () => { // the same match with and without them
  const run = (on: boolean) => { let s = 9; const was = Math.random; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647); try { const g = fresh('morro'); if (!on) g.tracks.step = () => {}; g.spawnSquad(unitById('marine'), { x: 700, y: 700 }, false); for (const id of ['charger', 'bile_titan', 'ironback']) g.spawnEnemy(id, 0, 0, 0, 1); for (let i = 0; i < 1800; i++) g.update(1 / 60); return JSON.stringify([g.enemies.map((e) => [e.x, e.y, e.hp]), g.units.map((u) => [u.x, u.y]), g.res.credits]); } finally { Math.random = was; } };
  assert.equal(run(true), run(false));
});

part('shapes', () => {
  let n = 0, worst = 0, at = null as ReturnType<typeof trackAtlas>; while (!at) { const t = performance.now(); at = trackAtlas(2); worst = Math.max(worst, performance.now() - t); n++; } const { w, h, data } = at, W = w * CELLS;
  for (let c = 0; c < CELLS; c++) { let on = 0; for (let j = 0; j < h; j++) { for (let i = 0; i < w; i++) if (data[(j * W + c * w + i) * 4 + 3] > 60) on++; for (const i of [0, w - 1]) assert(data[(j * W + c * w + i) * 4 + 3] < 4, `cell ${c} leaks sideways`); } assert(on > w * h * 0.01, `cell ${c} is empty`); if (![0, 1, 6].includes(c)) for (let i = 0; i < w; i++) assert(data[(c * w + i) * 4 + 3] < 4 && data[((h - 1) * W + c * w + i) * 4 + 3] < 4, `cell ${c} is cut off`); }
  console.log(`  made over ${n} frames, at most ${worst.toFixed(1)} ms in one`);
});

part('cost', () => {
  const g = fresh('morro'), L: { x: number; y: number }[] = []; for (let i = 0; i < 60; i++) L.push(...g.spawnSquad(unitById('marine'), { x: 700 + (i % 10) * 60, y: 700 + Math.floor(i / 10) * 60 }, false).units); for (let i = 0; i < 400; i++) L.push(g.spawnEnemy(i % 4 ? 'charger' : 'bile_titan', 0, 0, 0, 1)); L.forEach((o, i) => { o.x = 500 + (i * 37) % 1000; o.y = 500 + (i * 91) % 800; });
  const ts: number[] = []; for (let i = 0; i < 1200; i++) { L.forEach((o, k) => { o.x += Math.cos(k) * 1.2; o.y += Math.sin(k) * 1.2; }); const t = performance.now(); g.tracks.step(DT); ts.push(performance.now() - t); } ts.sort((a, b) => a - b);
  console.log(`  ${L.length} walking at once: ${ts[600].toFixed(3)} ms a step, 95% under ${ts[1140].toFixed(3)} ms, ${g.tracks.n} marks made`); assert(ts[600] < 1);
});
