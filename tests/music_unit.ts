// The music: every bar adds up, every long note fits its chord, every clip is in tune and clean, the loop has no gap, and the player obeys the
// volume, On / Soft / Off, a hidden tab and a page that got stuck. Runs without a browser. Usage: npm run test:music
import { backOff, Music } from '../src/audio/music';
import { LEVEL } from '../src/audio/music/band';
import { isDrum, RATE, render, zoneOf } from '../src/audio/music/instruments';
import { BAR, barAt, chord, INTRO_BARS, LOOP, LOOP_BARS, melody, PARTS, type Inst, type Pitched } from '../src/audio/music/tune';
let fails = 0; const check = (ok: unknown, m: string) => { if (!ok) fails++; console.log(ok ? '  ✓' : '  ✗', m); };

console.log('the tune'); const all = [...INTRO_BARS, ...LOOP_BARS];
check(LOOP_BARS.length === 80 && Math.abs(LOOP_BARS.length * BAR - 192) < 1e-6, `the loop is ${LOOP_BARS.length} bars, ${(LOOP_BARS.length * BAR).toFixed(0)} s`);
check(all.every((b) => b.notes.length && b.notes.every((n) => n.s >= 0 && n.s < 16 && n.d > 0 && n.v > 0 && n.v <= 1.2)), 'every note starts inside its bar'); check(new Set(LOOP).size === Object.keys(PARTS).length - 1, 'every part is used');
check(barAt(INTRO_BARS.length + LOOP_BARS.length) === LOOP_BARS[0] && barAt(INTRO_BARS.length + LOOP_BARS.length * 7 + 3) === LOOP_BARS[3], 'after the last bar comes the first again, without the intro');
const off: string[] = []; for (const [k, p] of Object.entries(PARTS)) for (const l of p.lead) { const ch = p.ch.split(' ').map((c) => c.split('/')); melody(l.tune).forEach((bar, b) => bar.forEach(([s, m, d]) => { const c = ch[b][s >= 8 && ch[b][1] ? 1 : 0]; if (d >= 3 && !chord(c).pcs.includes(m % 12)) off.push(`${k}${b + 1}:${m}`); })); }
check(!off.length, `every long melody note belongs to its chord ${off.join(' ')}`);

console.log('the instruments'); const want = new Map<string, [Inst, number]>(); for (const b of all) for (const n of b.notes) { const z = isDrum(n.i) ? 0 : zoneOf(n.i as Pitched, n.m); want.set(n.i + z, [n.i, z]); if (!isDrum(n.i) && Math.abs(n.m - z) > 1) want.set('far ' + n.i + n.m, [n.i, z]); }
check(![...want.keys()].some((k) => k.startsWith('far')), 'no note is stretched by more than a semitone'); check([...want.values()].every(([i]) => LEVEL[i]), 'each has a place in the mix');
const bad: string[] = [], sour: string[] = []; let sec = 0; const t0 = performance.now();
for (const [i, z] of want.values()) {
  const d = render(i, z); sec += d.length / RATE; let pk = 0, sum = 0, ok = true; for (const v of d) { if (!Number.isFinite(v)) ok = false; pk = Math.max(pk, Math.abs(v)); sum += v; } if (!ok || pk > 2.5 || pk < 0.15 || Math.abs(d[0]) > 0.05 || Math.abs(d[d.length - 1]) > 0.01 || Math.abs(sum / d.length) > 0.02) bad.push(`${i}${z} peak ${pk.toFixed(2)}`);
  if (z && !['accordion', 'strings', 'timpani'].includes(i)) { // phase of the fundamental, 80 ms apart: how far from the right pitch
    const f = 440 * 2 ** ((z - 69) / 12), w = Math.round(RATE * 0.12), at = (s: number) => { let a = 0, b = 0; for (let k = 0; k < w; k++) { const x = d[s + k] * (0.5 - 0.5 * Math.cos((2 * Math.PI * k) / w)), p = (2 * Math.PI * f * (s + k)) / RATE; a += x * Math.cos(p); b -= x * Math.sin(p); } return Math.atan2(b, a); }, h = Math.round(RATE * 0.02); let tot = 0;
    for (let k = 0; k < 6; k++) { let q = at(1600 + (k + 1) * h) - at(1600 + k * h); q -= 2 * Math.PI * Math.round(q / (2 * Math.PI)); tot += q; } const cents = 1200 * Math.log2(1 + tot / 6 / ((2 * Math.PI * h) / RATE) / f); if (Math.abs(cents) > 4) sour.push(`${i}${z} ${cents.toFixed(1)}`);
  }
}
check(!bad.length, `${want.size} clips, ${sec.toFixed(0)} s, made in ${(performance.now() - t0).toFixed(0)} ms: clean ${bad.join('; ')}`); check(!sour.length, `in tune to 4 cents ${sour.join('; ')}`);

console.log('the player'); // a pretend browser: just enough of WebAudio to see when each bar is handed over
const store = new Map<string, string>([['bof.music', '1']]), started: number[] = []; let now = 0, live: FakeCtx | null = null;
const param = () => ({ value: 1, setValueAtTime() { /* */ }, setTargetAtTime(v: number) { this.value = v; }, cancelScheduledValues() { /* */ } }), node = () => ({ gain: param(), pan: param(), playbackRate: param(), buffer: null, normalize: true, onended: null, connect() { /* */ }, disconnect() { /* */ }, start(t: number) { started.push(t); }, stop() { /* */ } });
class FakeCtx { state = 'suspended'; sampleRate = 48000; destination = {}; held = 0; from = 0; constructor() { live = this; } get currentTime() { return this.state === 'running' ? now - this.held : this.from; } resume() { if (this.state !== 'running') { this.held = now - this.from; this.state = 'running'; } return Promise.resolve(); } suspend() { this.from = this.currentTime; this.state = 'suspended'; return Promise.resolve(); } createGain = node; createStereoPanner = node; createConvolver = node; createBufferSource = node; createBuffer(ch: number, n: number) { const d = Array.from({ length: ch }, () => new Float32Array(n)); return { length: n, getChannelData: (c: number) => d[c] }; } }
const on: Record<string, (() => void)[]> = {}, timers = new Map<number, { f: () => void; at: number; every: number }>(); let id = 0; const hear = (e: string, f: () => void) => { (on[e] ??= []).push(f); }, doc = { hidden: false, addEventListener: hear };
const set = (f: () => void, ms = 0, every = 0) => { timers.set(++id, { f, at: now + ms / 1000, every: every / 1000 }); return id; }, clear = (k: number) => void timers.delete(k);
Object.assign(globalThis, { document: doc, localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }, AudioContext: FakeCtx, setTimeout: set, clearTimeout: clear }); Object.assign(globalThis, { window: { addEventListener: hear, AudioContext: FakeCtx, setInterval: (f: () => void, ms: number) => set(f, ms, ms), setTimeout: set } , clearInterval: clear });
const run = (s: number, step = 0.02) => { const end = now + s; while (now < end - 1e-9) { now += step; for (const [k, t] of [...timers]) if (timers.has(k) && t.at <= now) { if (t.every) t.at = now + t.every; else timers.delete(k); t.f(); } } }, fire = (e: string) => on[e]?.forEach((f) => f());
const m = new Music(); check(m.level === 1, 'remembers Soft'); let heard = -1; m.onChange(() => { heard = m.level; }); m.setVolume(0.35); m.listen(); run(1); check(!live, 'silent until the first tap'); m.setLevel(2); check(heard === 2 && store.get('bof.music') === '2', 'On is saved');
let said = false; m.onChange(() => { said = m.playing; }); fire('pointerdown'); run(4); check(said, 'tells its buttons that it plays'); check(m.playing && m.info().state === 'running', `playing after a tap (bar ${m.info().bar})`); const at = m.info().bar; run(24); check(m.info().bar === at + 10, 'ten bars every 24 seconds');
const first = [...started].sort((a, b) => a - b); let gap = 0; for (let i = 1; i < first.length; i++) gap = Math.max(gap, first[i] - first[i - 1]); check(gap < 0.35, `never a hole in the beat (longest ${gap.toFixed(2)} s)`);
let scene = { paused: false, fp: false, over: false, loud: 0 }; m.scene = () => scene; run(0.5); const full = m.info().gain; scene = { ...scene, loud: 0.3 }; run(0.5); check(m.info().gain < full * 0.6 && m.info().gain > full * 0.5, 'steps back in a loud battle'); scene = { ...scene, loud: 0, fp: true }; run(0.5); check(Math.abs(m.info().gain - full * 0.7) < 0.002, 'and in first person'); check(backOff({ paused: true, fp: false, over: false, loud: 0 }) < 0.4, 'and while paused'); scene = { ...scene, fp: false };
doc.hidden = true; fire('visibilitychange'); run(0.5); const c0 = m.info(); run(60); check(m.info().state === 'suspended' && m.info().bar === c0.bar && m.info().clock === c0.clock, 'a hidden tab stops it dead'); doc.hidden = false; fire('visibilitychange'); run(3); check(m.info().state === 'running' && m.info().bar <= c0.bar + 2, 'and it goes on where it was');
started.length = 0; now += 20; const late = m.info().clock; run(1); check(started.length && Math.min(...started) >= late - 0.01, 'a page stuck for 20 s: no pile of late notes');
m.setVolume(0); run(1); check(m.info().state === 'suspended', 'muted = stopped'); fire('click'); run(1); check(m.info().state === 'suspended', '…also after a tap'); m.setVolume(0.7); run(1); check(m.info().state === 'running' && Math.abs(m.info().gain - 0.7 * 0.86) < 0.002, 'follows the volume button'); m.setLevel(0); run(1); check(m.info().state === 'suspended' && !m.playing, 'Off');
console.log(fails ? `FAIL (${fails})` : 'PASS'); process.exit(fails ? 1 : 0);
