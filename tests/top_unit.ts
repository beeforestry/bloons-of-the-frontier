// Units seen from above: every sheet is there, its pictures lie on it, every heading and pose has one, the shadow falls down the sun's way: npm run test:top
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { BUGGY, BUGS, BUILT, GUNS, HEADS, SCORPION, SCOUT, TANK, TOP, TOP_SHARP, TROOP, fromAbove, topFrame, towerTop } from '../src/render/topArt';
import { BUILDINGS } from '../src/data/buildings';
import { SUN } from '../src/render/tidebreakerArt';
import { TOWERS } from '../src/data/towers';
import { UNITS } from '../src/data/units';
import { ENEMIES } from '../src/data/enemies';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import MANIFEST from '../src/render/art.manifest.json';

const webp = (b: Buffer): [number, number] => (b.toString('latin1', 12, 16) === 'VP8X' ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] : [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]);
const avif = (b: Buffer): [number, number] => { const i = b.indexOf('ispe'); assert(i > 0, 'an AVIF picture'); return [b.readUInt32BE(i + 8), b.readUInt32BE(i + 12)]; };
const DIR = 'public/assets/v3/top/', named = (d: string, x: string) => readdirSync(d).filter((f) => f.endsWith(x)).map((f) => f.replace(x, '')).sort(), files = named(DIR, '.webp');
assert.deepEqual(files, Object.keys(TOP).sort(), 'one small sheet per entry'); assert.deepEqual(named(DIR + 'big', '.avif'), files, 'and a big one'); let bytes = 0, more = 0, px = 0;
for (const [k, s] of Object.entries(TOP)) {
  const b = readFileSync(`${DIR}${k}.webp`), B = readFileSync(`${DIR}big/${k}.avif`), [sw, sh] = webp(b), [bw, bh] = avif(B), w = sw * 2, h = sh * 2, n1 = s.c * s.n * 6; bytes += b.length; more += B.length; px = Math.max(px, bw * bh);
  assert(b.length < 3.5e5 && B.length < 6e5 && w <= 4096 && h <= 4096 && w * h < 12e6, `${k}: ${b.length} and ${B.length} bytes, ${w} x ${h}`); for (let i = 0; i < n1; i += 6) assert(s.r[i] + s.r[i + 2] <= bw && s.r[i + 1] + s.r[i + 3] <= bh, `${k} ${i / 6} lies on the big sheet`); assert.equal(s.r.length, s.c * s.n * 12, `${k}: a picture and a shadow for every pose and heading`); assert(!(MANIFEST as Record<string, unknown>)['top/' + k], 'asked for when first drawn');
  for (let i = 0; i < s.r.length; i += 6) { const [x, y, W, H, ox, oy] = s.r.slice(i, i + 6), q = i / 6 >= s.c * s.n ? 2 : 1; assert(x >= 0 && y >= 0 && x + W <= w && y + H <= h && W > 0 && H > 0, `${k} ${i / 6} lies on the sheet`); assert(ox <= W * q && oy <= H * q && ox + W * q > -40 && oy + H * q > -60, `${k} ${i / 6} is near its spot`); }
  const mid = (o: number) => { let x = 0, y = 0, n = s.c * s.n; for (let i = 0; i < n; i++) { const r = s.r.slice((o + i) * 6, (o + i) * 6 + 6), q = o ? 2 : 1; x += (r[4] + r[2] * q / 2) / n; y += (r[5] + r[3] * q / 2) / n; } return [x, y]; }, body = mid(0), shade = mid(s.c * s.n); assert(shade[1] > body[1] - 2 && shade[0] > body[0] - 2, `${k}: its shadow falls down the map and to the right (flat things: under them)`);
}
assert(SUN.y > SUN.x && SUN.x > 0); console.log(`✓ ${files.length} small sheets, ${(bytes / 1024) | 0} KB in all, and ${(more / 1024) | 0} KB of big ones for up close, the largest ${(px / 1e6).toFixed(2)} million pixels`);

for (let a = -9; a < 9; a += 0.017) for (const s of Object.values(TOP).slice(0, 3)) { const f = topFrame(s, 0, a), d = (f.i % s.n) * (Math.PI * 2 / s.n) + f.turn - a; assert(Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < 1e-9 && Math.abs(f.turn) <= Math.PI / s.n + 1e-9 && f.i >= 0 && f.i < s.n); } console.log('✓ headings');

// every unit on the map is drawn from above, in all its looks
for (const t of TOWERS) for (let i = 0; i < 3; i++) {
  if (t.kind === 'path') { if (!i) assert.equal(TOP[t.sprite + '_0']?.n, 1, t.id); continue; } if (t.id === 'unsc_destroyer') continue; // (ten looks, below)
  assert(fromAbove(t.sprite, i), `${t.id} look ${i}`); const k = towerTop(t.sprite, i); if (!k) continue; const s = TOP[k.head ?? k.foot];
  if (k.head) { assert(HEADS[t.sprite.replace('proc:', '')], `${t.id}: where its shots leave it`); assert.equal(TOP[k.foot].n, 1, `${t.id}: its foot stands still`); assert.equal(s.n, 16); }
  if (s.n === 16 && !k.head) { assert([1, 2, 3].includes(s.c), `${t.id}: a gun, a blow, or a throw`); assert(Math.abs(s.u - SCOUT.ppu * TOP_SHARP) < 0.02, `${t.id}: as large as the other scouts`); }
}
for (const k of Object.keys(GUNS)) assert(TOWERS.some((t) => t.sprite === k), k); for (let i = 0; i < 10; i++) assert.equal(TOP['ship_' + i]?.n, 16, `ship look ${i}`);
for (const u of UNITS) for (let i = 0; i < u.tiers.length; i++) {
  if (u.id === 'scorpion') { assert(TOP['bulwark_' + SCORPION[Math.min(2, i)]]); continue; } if (u.flies) { assert.equal(TOP['heli_' + i]?.n, 16, `${u.id} look ${i}`); assert(existsSync(`public/assets/military/${u.id}_${i}.glb`)); continue; } const s = TOP[`${u.sprite}_${i}`]; assert(s, `${u.id} look ${i}`); if (u.id === 'warthog') { assert(TOP[`warthog_${i}_gun`] && BUGGY.gun[i] > 1); continue; }
  assert(s.c === TROOP.aim + 1 || s.c === TROOP.aim + 2, `${u.id}: a stride, ready, and the blow where there is one`); assert.equal(s.n, 16);
}
for (const [k, b] of Object.entries(BUGS)) { assert(TOP[k] && TOP[k].c >= b.poses, k); assert(Object.values(ENEMIES).some((e) => e.sprite === k), k); assert.equal(TOP[k].n === 1, !!b.round, k); }
for (const e of Object.values(ENEMIES)) if (!['worm_swarm', 'vine_wall', 'hive_nest', 'rift_carrier'].includes(e.sprite)) assert(BUGS[e.sprite], `${e.id} is seen from above`); for (const k of ['vine_wall', 'hive_nest', 'rift_carrier', 'bee_drone', 'drop_pod', 'pad_0', 'pad_1', 'obs_log', 'obs_rock', 'env_bunker', 'env_garita', 'env_ruins', 'env_watchtower']) assert(TOP[k], k);
for (const b of Object.values(BUILDINGS)) for (let i = 0; i < 3; i++) assert(TOP[`${b.sprite}_${i}`]?.n === 1 && BUILT[b.sprite], `${b.id} ${i}`);
for (let i = 0; i < 10; i++) assert(TOP[`bulwark_${i}`] && TOP[`bulwarkgun_${i}`] && TANK.gun[i] > 3, `tank look ${i}`); console.log('✓ every look');

{ // the 3/4 paintings are still there: buttons, cards and the stand-in
  for (const k of ['dart_monkey_0', 'dart_monkey_1', 'dart_monkey_2', 'marine_0', 'bug_scavenger', 'bug_gargoyle', 'bulwark_0', 'bulwark_9']) assert(existsSync(`public/assets/v3/${k}.webp`), k);
  const g = new Game(resolveMap('morro')); g.res.load({ credits: 1e6, scrap: 1e4 }, true); const e = g.spawnEnemy('scavenger', 300, 0, 0, 1); e.maxHp = e.hp = 1e6; const sq = g.deploySquad('marine', { x: e.x + 40, y: e.y + 60 }); assert(sq); let seen = false; for (let i = 0; i < 300 && !seen; i++) { const u = sq!.units[0]; e.x = u.x + 60; e.y = u.y + 60; e.stunT = 1; g.update(1 / 30); if (g.time - u.aimedT < 0.1) { seen = true; assert(Math.abs(u.aimed - Math.PI / 4) < 0.5, `looks at its target: ${u.aimed}`); } } assert(seen, 'a trooper shot'); console.log('✓ troopers know where they aim');
}
