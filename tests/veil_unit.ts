// t285, without a browser: the Beekeeper's smoke hides bugs, in every mode. npm run test:smoke      other dice: SEED=2
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { VEIL } from '../src/game/veil';
import { TargetingMode } from '../src/core/types';
import { resolveMap } from '../src/data/maps';
import { inRange, pickTarget, seen } from '../src/systems/TargetingSystem';
import { Overrun } from '../src/overrun/Overrun';
import type { Enemy } from '../src/entities/Enemy';
let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DT = 1 / 30, run = (g: Game, s: number, each?: () => void) => { for (let t = 0; t < s; t += DT) { g.update(DT); each?.(); } }, all = { hitsAir: true, hitsGround: true, antiAir: true };
const pick = (g: Game, from: { x: number; y: number }, r = 900) => pickTarget(g.enemies, from, r, TargetingMode.First, all);
for (const map of ['morro', 'tropical']) {
  const M = resolveMap(map), at = 900, hold = (es: Enemy[], where = at) => () => { for (const e of es) if (e.alive) { e.progress = where; e.speedK = 0; e.hp = e.maxHp; } };
  { // on the lanes: what it hides, from whom, for how long
    const g = new Game(M), k = g.spawnEnemy('apiarist', at), a = g.spawnEnemy('hunter', at), b = g.spawnEnemy('charger', at), lead = g.spawnEnemy('lead', at), moab = g.spawnEnemy('moab', at), gar = g.spawnEnemy('gargoyle', at), titan = g.spawnEnemy('bile_titan', at), out = g.spawnEnemy('hunter', at + 420), es = [k, a, b, lead, moab, gar, titan]; k.fumeT = 0.2; const keep = () => { hold(es)(); hold([out], at + 420)(); }; keep();
    const far = () => ({ x: a.x + 300, y: a.y }), near = () => ({ x: a.x + VEIL.near, y: a.y }); run(g, 0.15, keep); assert(pick(g, far())); assert(!a.veil);
    run(g, 1.2, keep); assert.equal(g.veils.list.length, 1); assert(a.veil && b.veil, 'bugs on the ground are hidden'); for (const e of [k, lead, moab, gar, titan, out]) assert.equal(e.veil, 0, `${e.data.id} is not`);
    const S = inRange(g.enemies, far(), 900, all); assert(!S.includes(a) && !S.includes(b) && S.includes(k) && S.includes(titan) && S.includes(out)); assert(seen(a, near()) && !seen(a, far())); for (const e of es.slice(3)) e.alive = false; k.alive = false; out.alive = false; assert.equal(pick(g, far()), null, 'nobody to shoot at'); assert(pick(g, near()), 'from close by there is');
    const h = a.hp; g.splash(a.x, a.y, 30, 5, 'magic'); assert(a.hp < h, 'what lands in there still hurts'); let hid = 1.2; for (; a.veil && hid < 9; hid += DT) { g.update(DT); keep(); } assert(hid > 3.9 && hid < 4.9, `hidden for ${hid.toFixed(1)} s`); assert(pick(g, far())); run(g, 2, keep); assert.equal(g.veils.list.length, 0);
  }
  { // explosions clear it; small ones, and ones beside it, don't
    const g = new Game(M), k = g.spawnEnemy('apiarist', at), a = g.spawnEnemy('hunter', at), keep = hold([k, a]); k.fumeT = 0.1; keep(); run(g, 0.9, keep); k.fumeT = 99; assert(a.veil); g.splash(a.x, a.y, 10, 1, 'explosive'); g.splash(a.x + 900, a.y, 60, 1, 'explosive'); g.splash(a.x, a.y, 60, 1, 'magic'); assert.equal(g.veils.stats.blasts, 0);
    let n = 0; for (; a.veil && n < 9; n++) { for (let i = 0; i < 9; i++) g.splash(a.x + 30, a.y, 50, 1, 'explosive'); run(g, 0.35, keep); } assert(n >= 2 && n <= 3, `${n} explosions`); assert.equal(g.veils.stats.blown, 1);
  }
  { // one who stands still keeps one cloud going; one who walks leaves no more than two; a charmed one hides nobody
    const g = new Game(M), k = g.spawnEnemy('apiarist', at); run(g, 20, hold([k])); assert.equal(g.veils.list.length, 1); assert(g.veils.shut(g.veils.list[0])); const w = g.spawnEnemy('apiarist', 100); w.maxHp = w.hp = 1e6; k.alive = false; let most = 0; run(g, 30, () => { most = Math.max(most, g.veils.list.filter((v) => g.veils.shut(v) && v.by === w).length); }); assert(most >= 1 && most <= 2, `${most} at once`);
    const c = new Game(M), m = c.spawnEnemy('apiarist', at); c.hypnotize(m, null as never, 1, 1); c.smokeCloud(m.x, m.y, 400, 6, 4, 0.3, true); run(c, 2); assert.equal(c.veils.list.length, 0);
  }
  { // towers and troops hold their fire, go on when it clears, and a tower says why
    const g = new Game(M); g.res.load({ credits: 1e6, scrap: 1e5 }, true); let at2 = 300, ok = false; for (; at2 < g.path.length - 300 && !ok; at2 += 60) { const q = g.path.at(at2); for (let n = 0; n < 16 && !ok; n++) ok = !!g.placeTower('dart_monkey', { x: q.x + Math.cos(n * 0.393) * 160, y: q.y + Math.sin(n * 0.393) * 160 }); } at2 -= 60; assert(ok, 'a place for a tower'); const k = g.spawnEnemy('apiarist', at2), a = g.spawnEnemy('ironback', at2), keep = hold([k, a], at2); keep(); run(g, 0.05, keep); const t = g.towers[0]; assert(t.reach > 150 && Math.hypot(t.x - a.x, t.y - a.y) > VEIL.near + 30);
    const words: string[] = [], fx = g.fx.bind(g); g.fx = ((f: { text?: string }) => { if (f.text) words.push(f.text); fx(f as never); }) as never; k.fumeT = 0.05; run(g, 0.8, keep); k.alive = false; run(g, 1, hold([a], at2)); const s0 = t.combat!.shotCount; run(g, 2.4, hold([a], at2)); assert(a.veil); assert.equal(t.combat!.shotCount, s0, 'no shot into the smoke'); assert(words.some((q) => /can't see/.test(q)), 'and it says so'); run(g, 4, hold([a], at2)); assert(t.combat!.shotCount > s0, 'then it fires again');
  }
  { // a guest draws the host's clouds and makes none
    const g = new Game(M), k = g.spawnEnemy('apiarist', at), a = g.spawnEnemy('hunter', at), keep = hold([k, a]); k.fumeT = 0.1; keep(); run(g, 1, keep); const s = JSON.parse(JSON.stringify(g.veils.snap())); assert.equal(s.length, 1);
    const c = new Game(M); c.net = 'client' as never; c.syncing = true; const q = c.spawnEnemy('hunter', at), p = c.spawnEnemy('apiarist', at); c.syncing = false; p.fumeT = 0.1; const kq = hold([q, p]); kq(); run(c, 1, kq); assert.equal(c.veils.list.length, 0); c.veils.load(s); run(c, 0.1, kq); assert.equal(c.veils.list.length, 1); assert(q.veil); c.veils.load(undefined); run(c, 0.1, kq); assert(!q.veil); c.veils.load([[1, NaN, 2, 3, 4, 5]] as never); assert.equal(c.veils.list.length, 0);
  }
  for (const hiveRounds of [false, true]) { // survival and Hive Rounds: squadmates look for somebody else, a person's Beekeeper hides his hive too
    const g = new Game(M); g.mode = 'overrun' as never; const ov = new Overrun(g, { minutes: hiveRounds ? 0 : 10, hiveRounds, bots: 1, humans: [0], localPid: 0 }); assert.equal(ov.action(0, 'pick', { id: 'marine' }), ''); ov.pack = { update() {}, heading: () => null, size: 0, steered: 0 } as never; ov.noSpawn = true; run(g, 1.5); for (const e of [...ov.mobs]) { e.alive = false; ov.mobs.delete(e); } g.enemies.length = 0;
    const S = g.map.mpp!, bot = ov.players.find((p) => p.bot && p.unit?.alive)!.unit!, home = { x: bot.x, y: bot.y }, spot = ov.landNear({ x: bot.x + 16 / S, y: bot.y }), k = ov.spawnMob('apiarist', spot, 1), a = ov.spawnMob('hunter', spot, 1), b = ov.spawnMob('charger', spot, 1), es = [k, a, b];
    const keep = () => { for (const u of g.units) { u.health.hp = u.health.max; u.smokedT = 0; } bot.x = home.x; bot.y = home.y; for (const e of es) if (e.alive) { e.x = spot.x; e.y = spot.y; e.stunT = 1; e.hp = e.maxHp; } }; keep(); k.turnedBy = 7; ov.powers.use(k, 1); const v = g.veils.list[0]; assert(v, 'his own puff has a thick heart'); assert(Math.abs(v.r * S - VEIL.meM) < 0.1); v.x = spot.x; v.y = spot.y; run(g, 1, keep); k.alive = false; ov.mobs.delete(k); run(g, 0.5, keep); assert(a.veil && b.veil);
    const brain = ov.brains!.of(ov.players.find((p) => p.unit === bot)!) as unknown as { target: Enemy | null }; run(g, 1.5, keep); assert(a.veil); assert(!brain.target, 'the squadmate has nobody to shoot at'); v.dur = v.t; run(g, 1.2, keep); assert(!a.veil);
    const w = ov.spawnMob('apiarist', spot, 1); w.fumeT = 0.01; w.stunT = 0; g.update(DT); g.update(DT); assert(g.veils.list.some((q) => q.by === w && Math.abs(q.r * S - VEIL.ovM) < 0.1), 'an AI one in survival');
  }
  console.log(map, 'ok');
}
console.log('smoke: ok');
