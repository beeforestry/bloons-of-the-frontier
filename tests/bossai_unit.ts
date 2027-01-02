// t299, without a browser: a boss the computer plays wears you down, one a person plays still ends you; the musket hits like a cannon. npm run test:bossai      (how long fights last: tests/boss_balance.ts)
import assert from 'node:assert/strict';
import { Game, FP_DMG } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { Overrun } from '../src/overrun/Overrun';
import { BOSS_AI, BOSS_ROTA, OV_FOE, OV_MONSTERS, OV_UNITS, RISEN } from '../src/overrun/data';
import { MUSKET } from '../src/data/arms';
import { WEB } from '../src/game/webs';
import type { ManualCtl } from '../src/core/types';
const DT = 1 / 30, run = (g: Game, s: number) => { for (let t = 0; t < s; t += DT) g.update(DT); };
const match = (cls = 'marine', humans = [0]) => { const g = new Game(resolveMap('tropical')); g.mode = 'overrun' as never; const ov = new Overrun(g, { minutes: 10, bots: 0, humans, localPid: 0 }); ov.pack = { update() {}, heading: () => null, size: 0, steered: 0 } as never; ov.noSpawn = true; for (const h of humans) ov.action(h, 'pick', { id: cls }); run(g, 1); for (const p of ov.players) if (p.unit) p.unit.safeUntil = -1; return { g, ov, u: ov.me!.unit! }; };
{ // no big blow of a computer's boss takes more than its share, a second one in the same breath does nothing, whatever class you are
  for (const c of OV_UNITS.filter((q) => !q.vehicle)) for (const id of BOSS_ROTA) {
    const { g, ov, u } = match(c.id), e = id === 'boss_weaver' ? ov.spawnWeaver(0.5) : ov.spawnWild(id, 0.5), by = { x: e.x, y: e.y, k: 'blast' as const, e, slay: true }; assert(ov.tamed(e));
    const a = u.takeDamage(g, 48, by); assert(Math.abs(a / u.health.max - BOSS_AI.blow) < 0.01, `${id} on ${c.id}: ${(a / u.health.max).toFixed(2)}`); assert.equal(u.takeDamage(g, 48, by), 0); g.time += BOSS_AI.gap + 0.01; assert(u.takeDamage(g, 48, by) > 0); assert(u.alive);
    assert.equal(ov.foeHit(10, e), 10 * BOSS_AI.foe);
  }
  const { g, ov, u } = match(), L = ov.spawnWild('boss_leviathan', 0.5), t = u.takeDamage(g, 99999, { x: L.x, y: L.y, k: 'blast', e: L, slay: true }); assert(Math.abs(t / u.health.max - BOSS_AI.foot) < 0.01 && u.alive, 'its foot');
}
{ // a person's boss: as before, one blow and it is over. An AI squadmate's, or one whose player left: the computer's rules
  const { g, ov, u } = match('knight', [0, 1]), p = ov.player(1)!; p.unit!.kill(g); p.downs = 9; p.role = 'turning'; p.mon = 'boss_dreadnought'; p.bossWait = true; p.respawnT = 0.1; run(g, 1); const e = p.enemy!; assert(e?.alive && e.turnedBy === 1);
  assert(!ov.tamed(e)); assert.equal(ov.foeHit(10, e), 10 * OV_FOE * RISEN.dmg); p.bot = true; assert(ov.tamed(e)); p.bot = false; ov.playerLeft(1); assert(ov.tamed(e)); (ov as unknown as { gone: Set<number> }).gone.clear();
  u.takeDamage(g, 48, { x: e.x, y: e.y, k: 'blast', e, slay: true }); assert(!u.alive, 'one blow');
}
{ // the Weaver: the computer's bites as usual and mends little; a webbed bite never ends anybody at once. Ordinary bugs bite as they always did
  const { g, ov, u } = match(), w = ov.spawnWeaver(0.5); g.webs.ties.push({ src: w, tgt: u, t: 5, hp: w.hp }); w.hp = w.maxHp * 0.5; const h = w.hp; assert.equal(g.webs.meal(w, u), BOSS_AI.eat); assert(Math.abs((w.hp - h) / w.maxHp - WEB.heal * BOSS_AI.feed) < 1e-6);
  const b = ov.spawnMob('hunter', { x: u.x + 200, y: u.y }, 1); assert(!ov.tamed(b)); assert.equal(ov.foeHit(10, b), 10);
}
{ // one musket ball in survival: more than any other single bullet or arrow by far, and enough for most bugs; a Marine's rifle is a little stronger than it was
  const { g, ov, u } = match('musketeer'), e = ov.spawnMob('brood', { x: u.x + ov.px(8), y: u.y }, 20); let top = 0; const was = e.takeDamage; e.takeDamage = function (...a) { top = Math.max(top, (a[4] as { crit?: boolean })?.crit ? 0 : a[1]); return was.apply(this, a); } as typeof was;
  for (let i = 0; i < 400; i++) { u.manual = { aim: Math.atan2(e.y - u.y, e.x - u.x), fire: true, target: e, mx: 0, my: 0, pid: 0 } as ManualCtl; g.update(DT); if (!u.alive) break; u.health.hp = u.health.max; }
  const less = OV_MONSTERS.filter((m) => !m.boss && m.hp < top).length; console.log(`  one ball: ${top.toFixed(0)}, more than the health of ${less} of ${OV_MONSTERS.filter((m) => !m.boss).length} kinds of bugs a person can be`); assert(top > 330 && top < 480, `${top}`); assert(MUSKET.dmg * FP_DMG.musketeer > 2.2 * 2.8 * 5.5); assert(FP_DMG.marine > 10);
}
{ // one dart drops a Hunter, whoever's health it has, and hits harder than an arrow or a rifle round
  const { g, ov, u } = match('monkey_soldier'), e = ov.spawnMob('brood', { x: u.x + ov.px(6), y: u.y }, 20); let top = 0; const was = e.takeDamage; e.takeDamage = function (...a) { top = Math.max(top, (a[4] as { crit?: boolean })?.crit ? 0 : a[1]); return was.apply(this, a); } as typeof was;
  for (let i = 0; i < 200; i++) { u.manual = { aim: Math.atan2(e.y - u.y, e.x - u.x), fire: true, target: e, mx: 0, my: 0, pid: 0 } as ManualCtl; g.update(DT); u.health.hp = u.health.max; } console.log(`  one dart: ${top.toFixed(0)}`); assert(top >= OV_MONSTERS.find((m) => m.id === 'hunter')!.hp && top < 200, `${top}`);
}
console.log('Bosses the computer plays, the musket and the dart: all fine');
