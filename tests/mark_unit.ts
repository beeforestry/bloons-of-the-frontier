// t249 marking an enemy, without a browser: npm run test:mark
// Every tower and troop that can reach the marked enemy shoots it first; who may mark; how it ends; what a guest sees. Also the balloon models.
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { MARK } from '../src/game/mark';
import { resolveMap } from '../src/data/maps';
import { pickTarget, pickTargets } from '../src/systems/TargetingSystem';
import { TargetingMode } from '../src/core/types';
import { Tower } from '../src/entities/Tower';
import { towerById } from '../src/data/towers';
import { Overrun } from '../src/overrun/Overrun';
import { DEFAULT_SETTINGS, Sync, type MpSettings } from '../src/net/Sync';
import { bloonMesh } from '../src/fps/bloonMesh';

const DT = 1 / 30, run = (g: Game, s: number, each?: () => void) => { for (let t = 0; t < s; t += DT) { g.update(DT); each?.(); } };
const field = (map: string) => { const g = new Game(resolveMap(map)), at = 900, row = [0, 40, 80, 120].map((d) => { const e = g.spawnEnemy('ceramic', at + d, 0, 0, 1); e.hp = e.maxHp = 1e6; return e; }); return { g, row, mid: g.paths[0].at(at + 60) }; };
const ALL = { hitsAir: true, hitsGround: true, antiAir: true };

for (const map of ['morro', 'tropical']) {
  console.log(map);
  { // before every priority, for one shot and for many; out of reach, smoke and a gun that can't hit it still count
    const { g, row, mid } = field(map); for (const mode of Object.values(TargetingMode)) for (const e of row) { assert(g.mark.press(e)); assert.equal(pickTarget(g.enemies, mid, 400, mode, ALL), e, mode); const many = pickTargets(g.enemies, mid, 400, mode, ALL, 3); assert.equal(many[0], e); assert.equal(new Set(many).size, 3); }
    assert.equal(g.enemies.filter((e) => e.marked).length, 1, 'one mark, the newest'); const e = row[3]; e.targetable = false; assert.notEqual(pickTarget(g.enemies, mid, 400, TargetingMode.First, ALL), e, 'smoke hides it'); e.targetable = true;
    assert.equal(pickTarget(g.enemies, { x: e.x + 3000, y: e.y }, 200, TargetingMode.First, ALL), null, 'no longer reach'); assert.notEqual(pickTarget(g.enemies, mid, 400, TargetingMode.First, { ...ALL, hitsAir: false }), e, 'a ground gun leaves a balloon');
  }
  { // a real tower turns to it, and goes back to its own priority when the mark runs out
    const { g, row, mid } = field(map), a = g.paths[0].at(960).ang, t = new Tower(towerById('dart_monkey'), { c: 0, r: 0, x: mid.x + Math.cos(a + 1.57) * 70, y: mid.y + Math.sin(a + 1.57) * 70 } as never, g); g.towers.push(t); t.targeting = TargetingMode.First; const home = row.map((e) => e.progress);
    const still = () => row.forEach((e, i) => { e.progress = home[i]; }); const lost = () => row.map((e) => e.maxHp - e.hp); run(g, 3, still); let was = lost(); assert(was[3] > 0 && !was[0], 'first in line, first shot');
    g.mark.press(row[0]); run(g, 1, still); was = lost(); run(g, 5, still); let now = lost(); assert(now[0] > was[0], 'now the marked one'); assert.equal(now[3], was[3], 'and nobody else');
    run(g, MARK.s - 5.5, still); assert(!g.mark.e && !row[0].marked, 'it runs out'); run(g, 1, still); was = lost(); run(g, 3, still); now = lost(); assert(now[3] > was[3]); assert.equal(now[0], was[0]);
  }
  { // it ends with the enemy; a balloon that loses a layer keeps it; a click finds what is under it
    const { g, row } = field(map); g.mark.press(row[1]); assert.equal(g.mark.at(row[1]), row[1]); assert.equal(g.mark.at({ x: -500, y: -500 }), null); { const a = g.paths[0].at(900).ang, w = row[0].data.radius + 40, far = { x: row[0].x - Math.sin(a) * w, y: row[0].y + Math.cos(a) * w }; assert.equal(g.mark.at(far), null); assert(g.mark.at(far, 0.3), 'zoomed out, a thumb is wide'); } row[1].hp = 1; row[1].takeDamage(g, 2, 'explosive', undefined, {}); run(g, 0.1); if (row[1].alive) assert.equal(g.mark.e, row[1], 'a layer less, still marked');
    row[1].alive = false; run(g, 0.1); assert.equal(g.mark.e, null); assert(!g.mark.press(row[1]), 'not a dead one'); row[2].ally = true as never; assert(!g.mark.press(row[2]), 'not a friend');
  }
  { // survival: survivors mark, the hive's side doesn't
    const g = new Game(resolveMap(map)); g.mode = 'overrun' as never; const ov = new Overrun(g, { humans: [0, 1], localPid: 0, bots: 0, minutes: 10 }); ov.action(0, 'pick', { id: 'marine' }); ov.action(1, 'pick', { id: 'charger', side: 'hive' }); ov.noSpawn = true; ov.noEvents = true; run(g, 1);
    const u = ov.me!.unit!, e = g.spawnEnemy('charger', 0, 0, 0, 1); assert.equal(ov.player(1)!.side, 'hive'); assert(!g.mark.may(1)); g.mark.put(e, 1); assert.equal(g.mark.e, null); assert(g.mark.press(e)); assert.equal(g.mark.e, e); assert(u.alive);
    assert.equal(pickTarget(g.enemies, e, 300, TargetingMode.Last, ALL), e); ov.me!.role = 'turned' as never; assert(!g.mark.press(e), 'turned: no more');
  }
  type Msg = Record<string, unknown>; const net = (role: 'host' | 'client') => ({ role, code: 'TEST', run: 1, conns: new Map<number, unknown>(), cards: new Map(), onMsg: (_p: number, _m: Msg) => {}, onLeave: () => {}, onJoin: () => {}, onStatus: () => {}, close() {}, lockSlots() {}, send(_p: number, _m: Msg) {}, broadcast(_m: Msg) {} });
  for (const [mode, role] of [['coop', 'defender'], ['versus', 'invader'], ['versus', 'defender']] as const) { // a host and a guest in one process
    const S: MpSettings = { ...DEFAULT_SETTINGS, mode, waveTimer: 0, hostRole: role }, P = [{ pid: 0, name: 'A', ready: true }, { pid: 1, name: 'B', ready: true }], hn = net('host'), cn = net('client'), wire = (m: Msg) => JSON.parse(JSON.stringify(m)) as Msg; hn.conns.set(1, {}); cn.conns.set(0, {});
    const hg = new Game(resolveMap(map)), cg = new Game(resolveMap(map)), host = new Sync(hg, hn as never, S, P, 0), guest = new Sync(cg, cn as never, S, P, 1); hn.send = hn.broadcast = ((...a: unknown[]) => { cn.onMsg(0, wire(a[a.length - 1] as Msg)); }) as never; cn.send = ((_: number, m: Msg) => hn.onMsg(1, wire(m))) as never;
    const tick = (s: number) => { for (let t = 0; t < s; t += DT) { hg.update(DT); host.update(DT); cg.update(DT); } }, es = [600, 700].map((d) => hg.spawnEnemy('ceramic', d, 0, 0, 1)); tick(0.4); assert.equal(cg.enemies.length, 2);
    const copy = (i: number) => cg.enemies.reduce((a, b) => (Math.abs(b.progress - es[i].progress) < Math.abs(a.progress - es[i].progress) ? b : a)), guestMay = role !== 'defender' || mode === 'coop', hostMay = role === 'defender';
    assert.equal(cg.mark.press(copy(0)), guestMay); if (!guestMay) guest.op('mark', { u: es[0].uid }); tick(0.3); assert.equal(hg.mark.e, guestMay ? es[0] : null, `${mode}: the guest`); assert.equal(cg.mark.e, guestMay ? copy(0) : null, 'and sees it'); if (guestMay) { assert.equal(cg.mark.pid, 1); assert(copy(0).marked && Math.abs(cg.mark.t - hg.mark.t) < 0.3); }
    assert.equal(hg.mark.press(es[1]), hostMay); tick(0.3); assert.equal(cg.mark.e, hostMay ? copy(1) : guestMay ? copy(0) : null); assert(cg.enemies.filter((e) => e.marked).length <= 1);
    tick(MARK.s); assert.equal(hg.mark.e, null); assert.equal(cg.mark.e, null, 'it runs out for both'); assert(!cg.enemies.some((e) => e.marked)); host.dispose(); guest.dispose();
  }
}
for (const id of ['red', 'blue', 'green', 'yellow', 'pink', 'lead', 'ceramic']) { // the models: whole, light, and where the old ones were
  const m = bloonMesh('bloon_' + id)!; assert([...m.pos, ...m.nor, ...m.col].every(Number.isFinite)); assert(m.pos.length === m.nor.length && m.pos.length === m.col.length); assert(m.pos.length / 9 < 3800, id); let r = 0, top = 0; for (let i = 0; i < m.pos.length; i += 3) { r = Math.max(r, Math.hypot(m.pos[i], m.pos[i + 2])); top = Math.max(top, m.pos[i + 1]); } assert(r > 0.5 && r < 0.72 && top > 0.55 && top < 0.76, `${id} ${r} ${top}`);
  let inward = 0; for (let i = 0; i < m.pos.length; i += 9) { const p = (k: number) => m.pos[i + k], a = [p(3) - p(0), p(4) - p(1), p(5) - p(2)], b = [p(6) - p(0), p(7) - p(1), p(8) - p(2)], n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; if (n[0] * m.nor[i] + n[1] * m.nor[i + 1] + n[2] * m.nor[i + 2] < -1e-9) inward++; } assert(inward < m.pos.length / 9 / 50, `${id}: ${inward} faces turned inside out`);
}
console.log('mark: all passed');
