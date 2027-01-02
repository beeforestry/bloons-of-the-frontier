// Sounds: every weapon, troop, monster and thing has one, each clip is sound (no silence, no overs, no broken numbers), and the scout tells
// of what happens on the field. Usage: npm run test:sounds. `npm run sounds` also writes every clip as a WAV to listen to (.sounds/).
import fs from 'node:fs';
import { BANK, clip, isVoice, takes, type Voice } from '../src/audio/bank';
import { FORGE_RATE, loudness } from '../src/audio/forge';
import { SoundScout } from '../src/audio/scout';
import { actVoice, biteVoice, callVoice, deathVoice, motorVoice, roarVoice, towerVoice, unitVoice } from '../src/game/voices';
import { POWER, hitKind } from '../src/game/acts';
import { TOWERS } from '../src/data/towers';
import { UNITS } from '../src/data/units';
import { ENEMIES } from '../src/data/enemies';
let fails = 0; const check = (ok: unknown, m: string) => { if (!ok) fails++; console.log(ok ? '  ✓' : '  ✗', m); };
const OLD = new Set('rifle marksman smg chaingun cannon beam rail dart arrow melee musket'.split(' ')), known = (n: string | null) => !!n && (isVoice(n) || OLD.has(n));

console.log('clips'); const names = Object.keys(BANK) as Voice[], bad: string[] = [], dir = process.argv.includes('--wav') ? '.sounds' : ''; let sec = 0; if (dir) fs.mkdirSync(dir, { recursive: true });
for (const n of names) for (let i = 0; i < takes(n); i++) {
  const d = clip(n, i); sec += d.length / FORGE_RATE; let pk = 0, ok = true; for (const v of d) { if (!Number.isFinite(v)) ok = false; pk = Math.max(pk, Math.abs(v)); } const l = loudness(d); if (!ok || pk > 0.97 || pk < 0.1 || l < 0.1 || l > 0.26) bad.push(`${n}${i} peak ${pk.toFixed(2)} loud ${l.toFixed(2)}`);
  if (n.startsWith('l_')) { const jump = Math.abs(d[0] - d[d.length - 1]); let step = 0; for (let k = 1; k < d.length; k++) step = Math.max(step, Math.abs(d[k] - d[k - 1])); if (jump > step * 1.05) bad.push(`${n} clicks where it repeats`); } else if (Math.abs(d[d.length - 1]) > 0.02) bad.push(`${n}${i} is cut off`);
  if (dir) { const b = Buffer.alloc(44 + d.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + d.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(FORGE_RATE, 24); b.writeUInt32LE(FORGE_RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(d.length * 2, 40); d.forEach((v, k) => b.writeInt16LE(Math.round(v * 32767), 44 + k * 2)); fs.writeFileSync(`${dir}/${n}_${i}.wav`, b); }
}
check(!bad.length, `${names.length} sounds, ${sec.toFixed(0)} s in all: none silent, too loud or cut off ${bad.slice(0, 6).join('; ')}`);

// a gun is noise: one clear note left ringing after the crack turns a burst into bells (the AK-47, until Jan 2, 2027). dB by which the strongest note stands out of what is beside it
const note = (d: Float32Array) => { const n = 4096, at = Math.round(0.045 * FORGE_RATE), P: number[] = []; for (let k = 20; k < 900; k++) { let r = 0, m = 0; for (let i = 0; i < n; i++) { const x = (d[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((6.2832 * i) / n)), w = (6.28318530718 * k * i) / n; r += x * Math.cos(w); m += x * Math.sin(w); } P.push(r * r + m * m); }
  let top = 0; for (let k = 40; k < P.length - 40; k++) { let near = 1e-12; for (let j = 6; j <= 40; j++) near += (P[k - j] + P[k + j]) / 70; top = Math.max(top, 10 * Math.log10((P[k - 1] + P[k] + P[k + 1]) / 3 / near)); } return top; };
const guns0 = (['ak', 'mg', 'flak', 'rocketgun'] as const).map((n) => [n, Math.max(...Array.from({ length: takes(n) }, (_, i) => note(clip(n, i))))] as const); check(guns0.every(([, v]) => v < 18), `guns bang, they do not ring: ${guns0.map(([n, v]) => `${n} ${v.toFixed(0)} dB`).join(', ')}`);

console.log('who has one');
const guns = TOWERS.filter((t) => t.tiers.some((x) => x.combat)), tv = guns.map((t) => towerVoice({ data: t } as never)); check(tv.every(known), `all ${guns.length} towers that shoot`); check(new Set(tv).size >= guns.length - 1, `each tower its own (${new Set(tv).size} of ${guns.length})`);
const arms = UNITS.flatMap((u) => u.tiers.map((t) => [u.id, t.weapon.name, unitVoice({ data: u } as never, t.weapon, t.stats.range >= 60)] as const)); check(arms.every((a) => known(a[2])), `all ${arms.length} troop weapons: ${[...new Set(arms.map((a) => a[2]))].join(' ')}`);
const quiet = ['wall', 'road'], acts = Object.entries(POWER).filter(([, k]) => !quiet.includes(k)); check(acts.every(([id, k]) => known(actVoice(id.slice(0, -1), k))), `all ${acts.length} abilities of the playable monsters (barrier and vine road sound where they grow)`);
const foes = Object.values(ENEMIES); check(foes.every((d) => known(biteVoice(d.id)) && known(actVoice(d.id, hitKind(d.id)))), `all ${foes.length} enemies' plain hits`);
check(foes.filter((d) => d.family === 'bug' && !d.vine && !d.ship && !d.mirror /* a statue */).every((d) => known(callVoice(d)) && known(deathVoice(d))), 'every bug has a voice and an end'); check(foes.filter((d) => d.boss).every((d) => known(roarVoice(d.id))), 'every boss a roar');
check(UNITS.filter((u) => u.vehicle).every((u) => motorVoice(u.id)), 'every vehicle an engine');

console.log('the scout'); const heard: string[] = [], foe = (id: string, o = {}) => ({ data: ENEMIES[id], alive: true, x: 100, y: 100, ang: 0, ov: {}, shield: 0, shieldDown: false, bossPhase: 1, hunt: true, ally: false, act: null as unknown, ...o });
const g = { paused: false, state: 'playing', time: 0, localPid: 0, enemies: [] as ReturnType<typeof foe>[], allies: [], units: [] as unknown[], towers: [] as unknown[], barriers: [] as unknown[], strikes: [], craters: { list: [] }, projectiles: [], overrun: null, hq: { x: 0, y: 0, health: { hp: 100 } }, map: {}, noise: (n: string) => heard.push(n) }, loops: string[] = [];
const s = new SoundScout(g as never, () => ({ x: 100, y: 100, r: 900, fp: false }), (l) => { loops.length = 0; loops.push(...l.map((q) => q.n)); }), run = (t: number) => { heard.length = 0; for (let i = 0; i < t * 30; i++) { g.time += 1 / 30; s.update(1 / 30); } return [...heard]; };
run(0.2); const e = foe('hunter'); g.enemies = [e]; run(0.1); e.act = { k: 'pounce', n: 1, at: g.time, wind: 0, ang: 0 }; check(run(0.1).includes('h_pounce'), 'a pounce is heard'); check(!run(0.3).includes('h_pounce'), '…once');
const b = foe('boss_dreadnought'); g.enemies = [b]; check(run(0.7).includes('roar_dead'), 'a boss roars when it shows up'); b.act = { k: 'smash', n: 1, at: g.time, wind: 0.8, ang: 0 }; const early = run(0.5), late = run(0.6); check(!early.includes('h_smash') && early.includes('c_heavy') && late.includes('h_smash'), 'it growls while it gathers itself, and the blow is heard when it falls');
const w = foe('warden', { shield: 50 }); g.enemies = [w]; run(0.1); w.shield = 30; check(run(0.1).includes('shieldhit'), 'a shield rings when hit'); w.shield = 0; w.shieldDown = true; check(run(0.1).includes('shieldbreak'), 'and breaks');
const c = foe('scavenger', { hunt: false, blockedBy: {} }); g.enemies = [c]; check(run(2.5).filter((n) => n === 'h_bite').length >= 2, 'teeth on whoever blocks the lane'); g.enemies = [];
const t = { uid: 1, data: { id: 'unsc_tank' }, alive: true, disabled: false, x: 100, y: 100, moveTo: null as unknown, manual: null }; g.towers = [t]; run(0.1); t.disabled = true; check(run(0.1).includes('powerdown'), 'a tower knocked out'); t.disabled = false; check(run(0.1).includes('powerup'), 'and back'); t.moveTo = {}; run(0.3); check(loops.includes('l_tracks'), 'a tank on the move'); g.towers = [];
g.hq.health.hp = 90; check(run(0.1).includes('basehit'), 'the base under attack'); g.paused = true; run(0.4); check(!loops.length, 'nothing runs on while paused');

console.log('your own weapon'); const src = fs.readFileSync(new URL('../src/fps/Possess.ts', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('.shot(ws)'));
check(src.length === 1 && !src[0].split('.shot(ws)')[0].includes('//'), 'its sound is not commented out (it was, Dec 26 to 31)');
console.log(fails ? `FAIL (${fails})` : 'PASS'); process.exit(fails ? 1 : 0);
