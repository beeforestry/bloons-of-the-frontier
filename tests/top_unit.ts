// Units seen from above: every sheet is there, its pictures lie on it, every heading and pose has one, the shadow falls down the sun's way: npm run test:top
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { BUGS, SCOUT, TANK, TOP, TOP_SHARP, TROOP, topFrame } from '../src/render/topArt';
import { SUN } from '../src/render/tidebreakerArt';
import { TOWERS } from '../src/data/towers';
import { UNITS } from '../src/data/units';
import { ENEMIES } from '../src/data/enemies';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import MANIFEST from '../src/render/art.manifest.json';

const webp = (b: Buffer): [number, number] => (b.toString('latin1', 12, 16) === 'VP8X' ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] : [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]);
const files = readdirSync('public/assets/v3/top').map((f) => f.replace('.webp', '')).sort(); assert.deepEqual(files, Object.keys(TOP).sort(), 'one sheet per entry'); let bytes = 0, px = 0;
for (const [k, s] of Object.entries(TOP)) {
  const b = readFileSync(`public/assets/v3/top/${k}.webp`), [w, h] = webp(b); bytes += b.length; px = Math.max(px, w * h); assert(b.length < 6e5 && w <= 2048 && h <= 2048, `${k}: ${b.length} bytes, ${w} x ${h}`); assert.equal(s.r.length, s.c * s.n * 12, `${k}: a picture and a shadow for every pose and heading`); assert(!(MANIFEST as Record<string, unknown>)['top/' + k], 'asked for when first drawn');
  for (let i = 0; i < s.r.length; i += 6) { const [x, y, W, H, ox, oy] = s.r.slice(i, i + 6), q = i / 6 >= s.c * s.n ? 2 : 1; assert(x >= 0 && y >= 0 && x + W <= w && y + H <= h && W > 0 && H > 0, `${k} ${i / 6} lies on the sheet`); assert(ox <= W * q && oy <= H * q && ox + W * q > -40 && oy + H * q > -60, `${k} ${i / 6} is near its spot`); }
  const mid = (o: number) => { let x = 0, y = 0, n = s.c * s.n; for (let i = 0; i < n; i++) { const r = s.r.slice((o + i) * 6, (o + i) * 6 + 6), q = o ? 2 : 1; x += (r[4] + r[2] * q / 2) / n; y += (r[5] + r[3] * q / 2) / n; } return [x, y]; }, body = mid(0), shade = mid(s.c * s.n); assert(shade[1] > body[1] && shade[0] > body[0], `${k}: its shadow falls down the map and to the right`);
}
assert(SUN.y > SUN.x && SUN.x > 0); console.log(`✓ ${files.length} sheets, ${(bytes / 1024) | 0} KB in all, the largest ${(px / 1e6).toFixed(2)} million pixels`);

for (let a = -9; a < 9; a += 0.017) for (const s of Object.values(TOP).slice(0, 3)) { const f = topFrame(s, 0, a), d = (f.i % s.n) * (Math.PI * 2 / s.n) + f.turn - a; assert(Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < 1e-9 && Math.abs(f.turn) <= Math.PI / s.n + 1e-9 && f.i >= 0 && f.i < s.n); } console.log('✓ headings');

// a unit is drawn from above in all its looks or in none
for (const t of TOWERS) { const has = [0, 1, 2].map((i) => !!TOP[`${t.sprite}_${i}`]); assert(has.every((v) => v === has[0]), t.id); if (has[0]) for (let i = 0; i < 3; i++) assert(TOP[`${t.sprite}_${i}`].c === 3 && Math.abs(TOP[`${t.sprite}_${i}`].u - SCOUT.ppu * TOP_SHARP) < 0.01, `${t.id}: ready, drawn back, let go`); }
for (const u of UNITS) { const has = u.tiers.map((_, i) => !!TOP[`${u.sprite}_${i}`]); assert(has.every((v) => v === has[0]), u.id); if (has[0]) for (let i = 0; i < u.tiers.length; i++) assert.equal(TOP[`${u.sprite}_${i}`].c, TROOP.aim + 1, u.id); }
for (const [k, b] of Object.entries(BUGS)) { assert(TOP[k] && TOP[k].c === b.poses, k); assert(Object.values(ENEMIES).some((e) => e.sprite === k)); }
for (let i = 0; i < 10; i++) assert(TOP[`bulwark_${i}`] && TOP[`bulwarkgun_${i}`] && TANK.gun[i] > 3, `tank look ${i}`); console.log('✓ every look');

{ // the 3/4 paintings are still there: buttons, cards and the stand-in
  for (const k of ['dart_monkey_0', 'dart_monkey_1', 'dart_monkey_2', 'marine_0', 'bug_scavenger', 'bug_gargoyle', 'bulwark_0', 'bulwark_9']) assert(existsSync(`public/assets/v3/${k}.webp`), k);
  const g = new Game(resolveMap('morro')); g.res.load({ credits: 1e6, scrap: 1e4 }, true); const e = g.spawnEnemy('scavenger', 300, 0, 0, 1); e.maxHp = e.hp = 1e6; const sq = g.deploySquad('marine', { x: e.x + 40, y: e.y + 60 }); assert(sq); let seen = false; for (let i = 0; i < 300 && !seen; i++) { g.update(1 / 30); e.x = sq!.units[0].x + 60; e.y = sq!.units[0].y + 60; const u = sq!.units[0]; if (g.time - u.aimedT < 0.1) { seen = true; assert(Math.abs(u.aimed - Math.PI / 4) < 0.5, `looks at its target: ${u.aimed}`); } } assert(seen, 'a trooper shot'); console.log('✓ troopers know where they aim');
}
