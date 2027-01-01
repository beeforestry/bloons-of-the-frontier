// t275: Cinderwyrm and its young in survival, without a browser: npm run test:dragonsurvival. The hive's own, a player's, and what a guest sees.
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { HUNT, landed } from '../src/game/dragon';
import { Overrun, type OvOpts } from '../src/overrun/Overrun';
import { Sync, DEFAULT_SETTINGS, type MpSettings } from '../src/net/Sync';
import { standH } from '../src/data/terrain';
import { BOSS_ROTA } from '../src/overrun/data';
import type { Enemy } from '../src/entities/Enemy';

const DT = 1 / 30; type Msg = Record<string, unknown>;
const match = (map: string, o: Partial<OvOpts>) => { const g = new Game(resolveMap(map)); g.mode = 'overrun' as never; const ov = new Overrun(g, { minutes: 10, humans: [0], localPid: 0, bots: 0, ...o }); ov.noSpawn = true; return ov; };
const over = (ov: Overrun, e: Enemy) => e.ov.alt! - standH(ov.g.map, e.x, e.y);
assert(BOSS_ROTA.includes('boss_dragon'));
for (const map of ['morro', 'tropical']) {
  { // the hive's own hunts somebody who walks about
    const ov = match(map, {}), g = ov.g; assert.equal(ov.action(0, 'pick', { id: 'marine' }), ''); for (let i = 0; i < 30; i++) g.update(DT); const u = ov.me!.unit!; u.safeUntil = -1; let hurt = 0; u.takeDamage = ((...a: unknown[]) => { hurt++; return +(a[1] as number) * 0; }) as never;
    const e = ov.spawnWild('boss_dragon', 0.5, ov.landNear({ x: u.x + ov.px(35), y: u.y })), hp = e.maxHp; assert(hp > 4000, `${hp}`); let low = 99, high = 0, far = 0, near = 99, marks = 0; const seen = new Set<string>(), x0 = u.x, y0 = u.y;
    for (let t = 0; t < 75; t += DT) { g.update(DT); e.hp = e.maxHp; u.x = x0; u.y = y0; const a = over(ov, e); if (!landed(e) && t > 3) { low = Math.min(low, a); high = Math.max(high, a); } const d = Math.hypot(e.x - u.x, e.y - u.y) * ov.S; if (t > 8) far = Math.max(far, d); near = Math.min(near, d); seen.add(e.drg?.s ?? 'fly'); if (g.drakes.marks().length) marks++; assert(Number.isFinite(e.x + e.y + e.ov.alt!)); }
    const s = ov.dragons.stats; for (const k of ['fly', 'aim', 'run', 'cry', 'dive', 'roar', 'rise']) assert(seen.has(k), `${map}: ${k} (${[...seen]})`); assert(hurt > 0, 'it hurts'); assert(s.balls > 3 && s.young > 0 && marks > 30); assert(far < 90 && high < 60, `${map}: stays about (${far.toFixed(0)} m, ${high.toFixed(0)} m up)`); assert(low > 1, `${map}: ${low}`);
    let kids = 0, puffs = s.puffs; for (const o of ov.mobs) if (o.data.wyrm && o.alive) kids++; assert(kids <= HUNT.brood); assert(puffs > 0, 'the young breathe too');
    e.armor = 0; e.drg = null; const q = (b: boolean) => { e.hp = e.maxHp; e.drg = b ? { s: 'roar', t: 0, dur: 9, x0: 0, y0: 0, x1: 0, y1: 0, a: 0, n: 0, tk: 0, fell: 1 } : null; return e.takeDamage(g, 100, 'normal', null, { antiAir: true }); }, air = q(false), ground = q(true); assert(Math.abs(ground / air - 1.5) < 0.02, `belly open: ${air} -> ${ground}`);
    console.log(`✓ ${map}: AI dragon ${hp} health, ${low.toFixed(1)}-${high.toFixed(1)} m up, ${near.toFixed(0)}-${far.toFixed(0)} m away; 75 s: ${s.streams} streams, ${s.landings} landings, ${s.roars} roars, ${s.balls} fireballs, ${s.young} young (${puffs} bursts)`);
    for (const id of ['wyrm_fire', 'wyrm_iron']) { const w = ov.spawnMob(id, ov.landNear({ x: u.x + ov.px(20), y: u.y }), 1), p0 = s.puffs; e.alive = false; for (let t = 0; t < 14; t += DT) { g.update(DT); w.hp = w.maxHp; w.alive = true; } assert(w.ov.alt! > standH(g.map, w.x, w.y) + 0.5); assert(s.puffs > p0, `${id} breathes`); assert(w.maxHp === HUNT.hp[id]); }
  }
  { // a player's: every power on the key, and no wait over a second
    const ov = match(map, { bots: 1 }), g = ov.g, me = ov.me!; assert.equal(ov.action(0, 'pick', { id: 'boss_dragon', side: 'hive' }), ''); for (let t = 0; t < 60 && me.role !== 'turned'; t += DT) g.update(DT); const e = me.enemy!; assert.equal(e.data.id, 'boss_dragon'); assert(e.maxHp > 5000);
    const c = { mx: 0, my: 0, mz: 0, aim: 0.3, fire: false, ab: 0, ab2: 0, ab3: 0, far: 20 } as never as NonNullable<Enemy['manual']>, go = (s: number, f?: () => void) => { for (let t = 0; t < s; t += DT) { e.manual = c; f?.(); g.update(DT); e.hp = e.maxHp; } }; const x = e.x, y = e.y; go(0.5); c.mx = Math.cos(0.3); c.my = Math.sin(0.3); c.mz = 0.3; go(2); assert(Math.hypot(e.x - x, e.y - y) * ov.S > 6, 'it flies'); c.mx = c.my = c.mz = 0;
    const s = ov.dragons.stats; c.ab = 1; go(1); assert.equal(e.drg?.s, 'run'); go(2); assert.equal(s.streams, 1); c.fire = true; go(2.5); c.fire = false; assert(s.balls >= 2, `${s.balls} fireballs`); c.ab2 = 1; go(1.2); assert.equal(s.roars, 1); assert(s.young > 0);
    c.ab3 = 1; let dn = false; go(3.2, () => { dn ||= landed(e); }); assert(dn && s.landings === 1, 'it lands'); assert(!e.drg && over(ov, e) > 6, 'and is up again'); c.ab = 2; go(1.5); assert.equal(s.streams, 2, 'and can burn again at once'); console.log(`✓ ${map}: a player's dragon does it all`);
  }
}
{ // online: the same at the same time, and a guest decides nothing
  const net = (role: 'host' | 'client') => ({ role, code: 'TEST', run: 1, conns: new Map<number, unknown>(), cards: new Map(), onMsg: (_p: number, _m: Msg) => {}, onLeave: () => {}, onJoin: () => {}, onStatus: () => {}, onEvent: () => {}, onRtt: () => {}, send: () => {}, broadcast: () => {}, toast: () => {}, close: () => {}, rtt: 0 });
  const S: MpSettings = { ...DEFAULT_SETTINGS, mode: 'overrun', waveTimer: 0 }, P = [{ pid: 0, name: 'A', ready: true }, { pid: 1, name: 'B', ready: true }], hn = net('host'), cn = net('client'); hn.conns.set(1, {}); cn.conns.set(0, {});
  const h = match('morro', { humans: [0, 1] }), c = match('morro', { humans: [0, 1], localPid: 1, client: true } as never), host = new Sync(h.g, hn as never, S, P, 0), guest = new Sync(c.g, cn as never, S, P, 1); hn.send = hn.broadcast = ((...a: unknown[]) => cn.onMsg(0, JSON.parse(JSON.stringify(a[a.length - 1])) as Msg)) as never;
  h.action(0, 'pick', { id: 'marine' }); h.action(1, 'pick', { id: 'marine' }); const step = () => { h.g.update(DT); host.update(DT); c.g.update(DT); }; for (let i = 0; i < 60; i++) step(); for (const q of h.g.prey) q.takeDamage = (() => 0) as never; const u = h.me!.unit!, x0 = u.x, y0 = u.y, e = h.spawnWild('boss_dragon', 0.5, h.landNear({ x: u.x + h.px(30), y: u.y })); let same = 0, n = 0, far = 0; const seen = new Set<string>();
  for (let t = 0; t < 50; t += DT) { step(); e.hp = e.maxHp; u.x = x0; u.y = y0; const k = c.g.enemies.find((q) => q.data.drake && q.alive); if (t < 2 || !k) continue; n++; const a = e.drg?.s ?? 'fly', b = k.drg?.s ?? 'fly'; if (a === b) same++; seen.add(b); far = Math.max(far, Math.hypot(k.x - e.x, k.y - e.y, h.px(k.ov.alt! - e.ov.alt!)) * h.S); }
  assert(n > 1000, `${n}`); assert(same / n > 0.95, `${same}/${n}`); for (const s of ['run', 'dive', 'roar']) assert(seen.has(s), s); assert(far < 7, `${far.toFixed(1)} m`); assert.equal(c.dragons.stats.burnt + c.dragons.stats.slammed + c.dragons.stats.young + c.dragons.stats.balls, 0); console.log(`✓ online: same state ${(100 * same / n).toFixed(1)}%, at most ${far.toFixed(1)} m apart`); host.dispose(); guest.dispose();
}
