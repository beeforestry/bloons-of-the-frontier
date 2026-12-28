// t248 who may be a boss, and how soon, without a browser: npx tsx tests/boss_places_unit.ts
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { DOWN } from '../src/overrun/data';
import { Overrun, type OvOpts, type OvPlayer } from '../src/overrun/Overrun';

const run = (g: Game, s: number, each?: () => boolean | void) => { let t = 0; for (; t < s; t += 1 / 30) { g.update(1 / 30); if (each?.()) break; } return t; };
const match = (map: string, o: Partial<OvOpts>) => { const g = new Game(resolveMap(map)); g.mode = 'overrun' as never; const ov = new Overrun(g, { minutes: 10, humans: [0], localPid: 0, bots: 0, ...o }); ov.noSpawn = true; return ov; };
const rises = (ov: Overrun, p: OvPlayer) => run(ov.g, 60, () => p.role === 'turned');
const near = (a: number, b: number, m: string) => assert(Math.abs(a - b) < 0.3, `${m}: ${a.toFixed(2)} s, not ${b}`);
const fell = (ov: Overrun, p: OvPlayer) => { p.enemy!.alive = false; ov.g.update(1 / 60); assert.equal(p.role, 'turning'); };
const hive = (ov: Overrun, pid: number, id: string) => ov.action(pid, 'pick', { id, side: 'hive' });

for (const map of ['morro', 'tropical']) {
  for (const [name, o] of [['timed', {}], ['no limit', { minutes: -1 }], ['Hive Rounds', { minutes: 0, hiveRounds: true }], ['AI enemies', { hive: 7 }]] as const) {
    const ov = match(map, o), me = ov.me!; assert.equal(hive(ov, 0, 'bile_titan'), ''); near(rises(ov, me), DOWN.turnBoss, `${name}: a boss from the start`); assert.equal(me.enemy!.data.id, 'bile_titan');
    // a boss that fell costs the long wait, and no detour over a mob shortens it
    fell(ov, me); assert.equal(ov.action(0, 'turn', { id: 'hunter' }), ''); near(me.respawnT, DOWN.againMob, 'a mob after the boss'); assert.equal(ov.action(0, 'turn', { id: 'boss_scarab' }), ''); near(me.respawnT, DOWN.againBoss, 'and back');
  }
  { // started as a mob: the first boss is still quick, whether before it rises or after it fell
    const ov = match(map, {}), me = ov.me!; hive(ov, 0, 'hunter'); assert.equal(ov.action(0, 'turn', { id: 'boss_weaver' }), ''); near(me.respawnT, DOWN.turnBoss, 'changed your mind'); ov.action(0, 'turn', { id: 'hunter' }); near(me.respawnT, DOWN.turnMob, 'and again');
    rises(ov, me); fell(ov, me); ov.action(0, 'turn', { id: 'boss_weaver' }); near(me.respawnT, DOWN.againMob + DOWN.turnBoss - DOWN.turnMob, 'a mob fell, now a boss'); rises(ov, me); assert.equal(me.mon, 'boss_weaver');
  }
  { // an AI squadmate that turned holds no place against a person, neither risen nor waiting; for another AI it does
    const ov = match(map, { humans: [0, 1], bots: 2 }), me = ov.me!, a = ov.player(10)!, b = ov.player(11)!; ov.action(1, 'pick', { id: 'marine' }); hive(ov, 0, 'hunter');
    const turn = (q: OvPlayer, id: string) => { q.unit!.alive = false; q.downs = 1; run(ov.g, 0.1); assert.equal(q.role, 'turning'); q.mon = id; q.bossWait = id === 'bile_titan'; };
    turn(a, 'bile_titan'); a.respawnT = 0; run(ov.g, 0.1); assert.equal(a.role, 'turned'); assert.equal(a.enemy!.data.id, 'bile_titan'); assert(ov.bossFull(b), 'an AI leaves it at one'); assert.equal(ov.bossFull(me), '');
    assert.equal(ov.action(0, 'turn', { id: 'boss_scarab' }), ''); rises(ov, me); assert.equal(me.enemy!.data.id, 'boss_scarab'); assert(a.enemy?.alive, 'the AI keeps its own');
    fell(ov, me); a.enemy!.alive = false; ov.g.update(1 / 60); a.mon = 'bile_titan'; a.bossWait = true; assert.equal(ov.action(0, 'turn', { id: 'boss_scarab' }), ''); assert.equal(a.mon, 'hunter', 'a waiting AI steps back');
  }
  { // people: two places, the third hears who has them, already on the start screen, and gets the next one
    const ov = match(map, { humans: [0, 1, 2, 3], bots: 0 }), me = ov.me!; assert.equal(hive(ov, 1, 'bile_titan'), ''); assert.equal(ov.bossFull(me), ''); assert.equal(hive(ov, 2, 'boss_weaver'), '');
    const why = hive(ov, 0, 'boss_scarab'); assert.match(why, /full: .+ and .+ falls/); assert.equal(me.role, 'pick'); assert.equal(me.cls, ''); assert.equal(hive(ov, 0, 'hunter'), ''); ov.action(3, 'pick', { id: 'marine' }); assert.equal(ov.phase, 'live');
    // what a guest is sent says the same
    const c = new Game(resolveMap(map)); c.mode = 'overrun' as never; c.net = 'client' as never; const cl = new Overrun(c, { minutes: 10, humans: [0, 1, 2, 3], localPid: 0, bots: 0 }); cl.applySnap(JSON.parse(JSON.stringify(ov.snapshot())), () => undefined); assert.equal(cl.bossFull(cl.me!), ov.bossFull(me)); assert(cl.bossFull(cl.me!));
    const p1 = ov.player(1)!; rises(ov, p1); assert(ov.action(0, 'turn', { id: 'boss_scarab' })); fell(ov, me); assert.equal(ov.action(0, 'turn', { id: 'boss_scarab' }), ov.bossFull(me));
    fell(ov, p1); assert.equal(p1.mon, '', 'with others in the hive a boss is chosen anew'); assert.equal(ov.bossFull(me), ''); assert.equal(ov.action(0, 'turn', { id: 'boss_scarab' }), '');
    assert(ov.action(1, 'turn', { id: 'bile_titan' }), 'the place is gone'); ov.action(1, 'turn', { id: 'hunter' }); near(p1.respawnT, DOWN.againMob, 'a mob needs no boss wait'); ov.playerLeft(2); assert.equal(ov.action(1, 'turn', { id: 'bile_titan' }), '', 'whoever left holds none'); near(p1.respawnT, DOWN.againBoss, 'once, not twice');
  }
  console.log(map, 'ok');
}
console.log('boss places: all passed');
