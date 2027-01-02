// t301: how monsters take a hit, what a blast does to your ears, how danger is felt and the fight music that follows it. Plain node, no browser.
// Usage: npm run test:combatfeel
import { Ears, HEARING } from '../src/audio/hearing';
import { fightBar, FIGHT_CH, FIGHT_GAIN, Heat } from '../src/audio/music/fight';
import { LEVEL } from '../src/audio/music/band';
import { isDrum, RATE, render, zoneOf } from '../src/audio/music/instruments';
import { BAR, barAt, chord, STEP, type Note, type Pitched } from '../src/audio/music/tune';
import { dangerFrom, threatOf } from '../src/fps/dangerSense';
import { HitReact, REACT, type React } from '../src/fps/hitReact';
import type { Enemy } from '../src/entities/Enemy';
let fails = 0; const check = (ok: unknown, m: string) => { if (!ok) fails++; console.log(ok ? '  ✓' : '  ✗', m); };

console.log('taking a hit');
const mob = (o: { boss?: boolean; heavy?: boolean; hp?: number } = {}) => ({ uid: 5, x: 0, y: 0, hp: o.hp ?? 100, maxHp: o.hp ?? 100, shield: 0, alive: true, data: { boss: o.boss, heavy: o.heavy }, blow: { n: 0, x: 0, y: 0, zone: '', boom: false, amt: 0 }, blowSeen: 0 }) as unknown as Enemy;
/** hit e (facing +x, yaw 0) from (fx, fy) and watch it for a second: the strongest lean, roll, twist and lift */
const DT = 1 / 60;
const struck = (h: HitReact, e: Enemy, r: React, fx: number, fy: number, dmg: number, zone = '', o: { boom?: boolean; guest?: boolean; busy?: boolean; secs?: number; dist?: number; yaw?: number } = {}) => {
  Object.assign(e.blow, { n: e.blow.n + 1, x: fx, y: fy, zone, boom: !!o.boom, amt: dmg }); if (!o.guest) e.hp -= dmg; const m = { lean: 0, roll: 0, twist: 0, up: 0, px: 0, pz: 0, end: 0 };
  for (let i = 0; i < (o.secs ?? 1.2) / DT; i++) { h.tick(DT); const q = h.step(r, e, o.yaw ?? 0, DT, o.dist ?? 10, !!o.busy, !!o.guest); for (const k of ['lean', 'roll', 'twist', 'up', 'px', 'pz'] as const) if (Math.abs(q[k]) > Math.abs(m[k])) m[k] = q[k]; m.end = Math.abs(q.lean) + Math.abs(q.roll) + Math.abs(q.twist) + q.up; } return m;
};
const once = (fx: number, fy: number, dmg: number, zone = '', o = {}, who = {}) => { const h = new HitReact(() => undefined), e = mob(who); return struck(h, e, h.fresh(e), fx, fy, dmg, zone, o); };
{
  const front = once(100, 0, 10), back = once(-100, 0, 10), left = once(0, -100, 10), right = once(0, 100, 10);
  check(front.lean > 0.05 && front.px < 0 && back.lean < -0.05 && back.px > 0, `shot from the front it leans back (${front.lean.toFixed(2)}), from behind it pitches forward (${back.lean.toFixed(2)})`);
  check(left.roll > 0.05 && left.pz > 0 && right.roll < -0.05 && right.pz < 0, `from a side it goes to the other (${left.roll.toFixed(2)} / ${right.roll.toFixed(2)})`);
  const turned = once(100, 0, 10, '', { yaw: Math.PI }); check(turned.lean < -0.05 && turned.px < 0, 'the same shot at a beast that faces away: pitched forward, pushed the same way over the ground');
  check(front.end < 0.01, 'and it is back in step a second later');
  const head = once(100, 0, 10, 'head'), leg = once(100, 0, 10, 'legL'), arm = once(100, 0, 10, 'armL'), arm2 = once(100, 0, 10, 'armR'), boom = once(100, 0, 10, '', { boom: true });
  check(head.lean > front.lean * 1.15, `a head shot snaps it back further (${head.lean.toFixed(2)})`); check(leg.lean < -0.03, `a leg shot makes it stumble towards you (${leg.lean.toFixed(2)})`);
  check(arm.twist > 0.05 && arm2.twist < -0.05, `an arm shot turns it, each arm its own way (${arm.twist.toFixed(2)} / ${arm2.twist.toFixed(2)})`); check(boom.up > 0.03 && front.up === 0, 'a blast lifts it');
  const tap = once(100, 0, 0.5), big = once(100, 0, 30), heavy = once(100, 0, 10, '', {}, { heavy: true }), boss = once(100, 0, 10, '', {}, { boss: true });
  check(tap.lean < front.lean && front.lean < big.lean, `harder hits move it more (${[tap, front, big].map((q) => q.lean.toFixed(2)).join(' < ')})`); check(boss.lean < heavy.lean && heavy.lean < front.lean, `bigger beasts less (${[boss, heavy, front].map((q) => q.lean.toFixed(2)).join(' < ')})`);
  check(once(100, 0, 90, '', { boom: true }).lean <= REACT.lean[0] * 1.85, 'never past its limit'); check(once(100, 0, 30, '', { dist: 90 }).lean === 0, 'far away nothing is worked out');
  const far = new HitReact(() => undefined), fe = mob(), fr = far.fresh(fe); struck(far, fe, fr, 100, 0, 30, '', { dist: 90, secs: 0.1 }); check(Math.abs(struck(far, fe, fr, 100, 0, 0.001).lean - once(100, 0, 0.001).lean) < 0.01, 'and no old hit is saved up for when you come near');
}
{ // full auto: 12 small hits a second must not pin it
  const h = new HitReact(() => undefined), e = mob({ hp: 5000 }), r = h.fresh(e); let first = 0, last = 0; for (let i = 0; i < 24; i++) { const m = struck(h, e, r, 100, 0, 20, '', { secs: 1 / 12 }); if (!i) first = m.lean; last = m.lean; } check(last < first * 1.1, `under a stream of bullets it braces (${first.toFixed(3)} → ${last.toFixed(3)})`);
}
{ let cries = 0; const h = new HitReact(() => cries++), e = mob(), r = h.fresh(e); struck(h, e, r, 100, 0, 15, '', { secs: 0.1 }); const a = h.stats.staggers; struck(h, e, r, 100, 0, 30, '', { secs: 0.1 }); check(!a && h.stats.staggers === 1 && cries === 1, 'enough damage in a short time: it staggers and cries out, once'); struck(h, e, r, 100, 0, 45, '', { secs: 0.1 }); check(h.stats.staggers === 1, 'and not again right away'); }
{ const calm = once(100, 0, 40), busy = once(100, 0, 40, '', { busy: true }); check(Math.abs(busy.lean) < Math.abs(calm.lean) * 0.5, 'while it strikes the strike stays readable'); }
{ // a co-op guest: the health follows a moment later
  const h = new HitReact(() => undefined), e = mob(), r = h.fresh(e), m = struck(h, e, r, 0, -100, 12, '', { guest: true, secs: 0.1 }); e.hp -= 12; for (let i = 0; i < 20; i++) { h.tick(DT); h.step(r, e, 0, DT, 10, false, true); } check(m.roll > 0.05 && h.stats.hits === 1, 'a guest sees the same side, once per hit');
  e.hp -= 20; for (let i = 0; i < 60; i++) h.tick(DT); h.step(r, e, 0, DT, 10, false, true); check(h.stats.hits === 2, 'and a blow only the host saw still shows');
  const d = new HitReact(() => undefined), b = mob(), s = d.fresh(b); b.hp -= 30; for (let i = 0; i < 10; i++) d.step(s, b, 0, DT, 10, false, false); check(d.stats.hits === 0 && d.out.lean === 0, 'fire and acid eating at it do not push it');
}

console.log('your ears');
{
  const A = {}, B = {}, ears = () => { const e = new Ears(); e.health(1, A, 0); return e; };
  check(ears().blast('explosion', 2, 1) === 0, 'a blast beside you that does you no harm does nothing (a friend\'s grenade)');
  let e = ears(); e.blast('explosion', 3, 1); const k = e.health(0.7, A, 1.2); check(k > 0.5, `one that hurts shuts your ears (${k.toFixed(2)})`);
  e = ears(); e.health(0.7, A, 1); check(e.blast('explosion', 3, 1.3) > 0.5, 'also when the wound comes first (a guest)'); e = ears(); e.blast('explosion', 3, 1); check(e.health(0.7, A, 2) === 0, 'a bite a second later has nothing to do with it');
  e = ears(); check(e.health(0.5, A, 1) === 0, 'a bite alone does not either'); e = ears(); e.blast('explosion', 30, 1); check(e.health(0.7, A, 1.1) === 0, 'nor a blast 30 m away'); check(ears().blast('nuke', 20, 1) > 0.5, 'a nuke is always felt');
  e = ears(); e.blast('explosion', 3, 1); check(e.health(0.3, B, 1.1) === 0, 'changing bodies is no wound');
  e = ears(); e.blast('explosion', 1, 1); const a = e.health(0.7, A, 1.1); e.blast('explosion', 1, 2); const b = e.health(0.4, A, 2.1); check(b < a, `a second one right after does less (${a.toFixed(2)}, ${b.toFixed(2)})`); check(e.ring(0.9, 1) && !e.ring(0.9, 5) && !e.ring(0.4, 50), 'the ring is rare');
  const beats = (hp: number, secs: number) => { const q = new Ears(); q.health(hp, A, 0); const out: number[] = []; for (let t = 0; t < secs; t += 0.05) { const v = q.beat(t); if (v) out.push(v); } return out; };
  check(!beats(0.5, 20).length && !beats(0, 20).length, 'no heartbeat when you are fine, or dead'); check(beats(0.05, 10).length > beats(0.28, 10).length && beats(0.05, 10)[0] > beats(0.28, 10)[0], `faster and louder the closer you are (${beats(0.28, 10).length} and ${beats(0.05, 10).length} in ten seconds)`); const l = beats(0.1, 30); check(l[l.length - 1] < l[0] * 0.5, 'and it fades into the background if it goes on'); check(HEARING.pair < 1, 'pairs are close together');
}

console.log('danger');
const bug = { r: 12, boss: false, heavy: false, mild: false }, many = (n: number, d: number) => dangerFrom(n * threatOf(bug, d), 1, false);
check(many(0, 1) === 0 && many(3, 10) < 0.5 && many(10, 10) > 0.6, `three bugs ${many(3, 10).toFixed(2)}, ten ${many(10, 10).toFixed(2)}`); check(many(10, 34) < 0.15 && many(50, 60) === 0, 'far away they are none of your business'); check(dangerFrom(threatOf({ ...bug, boss: true }, 20), 1, false) > 0.5, 'a boss at 20 m is a fight by itself'); check(dangerFrom(0, 0.1, true) === 0, 'hurt but alone: calm');
{ const run = (raw: (t: number) => number, secs: number) => { const h = new Heat(), on: number[] = []; let was = false; for (let t = 100; t < 100 + secs; t += 0.125) { h.step(t, 0.125, raw(t - 100)); if (h.on !== was) { was = h.on; on.push(+(t - 100).toFixed(1)); } } return on; };
  check(!run(() => 0.4, 120).length, 'a few bugs never start the music'); const f = run((t) => (t < 30 ? 0.8 : 0), 90); check(f.length === 2 && f[0] > 0.8 && f[0] < 5 && f[1] > 35 && f[1] < 50, `a fight starts it after ${f[0]} s and it lets go ${(f[1] - 30).toFixed(0)} s after the last of them`); check(run((t) => (t % 12 < 8 ? 0.85 : 0.1), 120).length === 1, 'short gaps in a fight do not stop it'); }

console.log('the fight music');
const bars = ([1, 2, 3] as const).map((l) => Array.from({ length: 8 }, (_, k) => fightBar(k, l)));
check(bars.flat().every((b) => b.every((n) => n.s >= 0 && n.s < 16 && n.s + (isDrum(n.i) ? 0 : n.d) <= 16.01 && n.v > 0 && n.v <= 1.2)), 'every note fits its bar');
const sour: string[] = []; bars.forEach((L, l) => L.forEach((b, k) => { for (const n of b) if (!isDrum(n.i) && !chord(FIGHT_CH[k]).pcs.includes(n.m % 12)) sour.push(`${l + 1}/${k}:${n.i}${n.m}`); })); check(!sour.length, `every note belongs to its chord ${sour.slice(0, 5).join(' ')}`);
const stretched = bars.flat(2).filter((n) => !isDrum(n.i) && Math.abs(n.m - zoneOf(n.i as Pitched, n.m)) > 1); check(!stretched.length, `no note is stretched ${stretched.slice(0, 3).map((n) => n.i + n.m).join(' ')}`);
check(bars[0].flat().length < bars[1].flat().length && bars[1].flat().length < bars[2].flat().length, `it grows: ${bars.map((b) => Math.round(b.flat().length / 8)).join(', ')} notes a bar`);
/** dry mono sum of some bars, as the band would play them: rms and peak */
const clips = new Map<string, Float32Array>(), level = (list: Note[][]) => { const d = new Float32Array(Math.ceil((list.length * BAR + 3) * RATE)); list.forEach((b, k) => { for (const n of b) { const z = isDrum(n.i) ? 0 : zoneOf(n.i as Pitched, n.m), key = n.i + z, c = clips.get(key) ?? render(n.i, z); clips.set(key, c); const at = Math.round((k * BAR + n.s * STEP) * RATE), rate = isDrum(n.i) ? 1 : 2 ** ((n.m - z) / 12), N = Math.min(c.length / rate, isDrum(n.i) || n.i === 'pop' || n.i === 'bells' ? 1e9 : n.d * STEP * RATE), v = n.v * LEVEL[n.i][0]; for (let i = 0; i < N - 1; i++) d[at + i] += c[Math.floor(i * rate)] * v; } }); let e = 0, p = 0; const N = list.length * BAR * RATE; for (let i = 0; i < N; i++) { e += d[i] * d[i]; p = Math.max(p, Math.abs(d[i])); } return { rms: Math.sqrt(e / N), peak: p }; };
const tune = level(Array.from({ length: 16 }, (_, k) => barAt(k + 12).notes)), L = bars.map(level).map((q) => ({ rms: q.rms * FIGHT_GAIN, peak: q.peak * FIGHT_GAIN })), db = (x: number) => (20 * Math.log10(x / tune.rms)).toFixed(1);
check(L[0].rms < L[1].rms && L[1].rms < L[2].rms, `louder with the danger: ${L.map((q) => db(q.rms)).join(', ')} dB beside the tune`); check(L[2].rms < tune.rms * 1.3 && L.every((q) => q.peak < tune.peak * 1.05) && L[0].rms > tune.rms * 0.35, `and no louder than the tune (peaks ${L.map((q) => q.peak.toFixed(2)).join(', ')}, the tune ${tune.peak.toFixed(2)})`);
console.log(fails ? `FAIL (${fails})` : 'PASS'); process.exit(fails ? 1 : 0);
