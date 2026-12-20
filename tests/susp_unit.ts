// t147 suspension rig unit test (no browser): synthetic ground under the wheels, check pose, settling and driving loads.
// Usage: npx tsx tests/susp_unit.ts
import { newRig, stepRig, SUSP } from '../src/fps/suspension';
let fails = 0, passes = 0;
const check = (ok: boolean, msg: string) => { if (ok) { passes++; console.log('  ✓', msg); } else { fails++; console.log('  ✗', msg); } };
const deg = (r: number) => +(r * 180 / Math.PI).toFixed(2);
const run = (spec: keyof typeof SUSP, ground: (x: number, z: number) => number, path: (t: number) => [number, number, number], T: number, dt = 1 / 60) => {
  const r = newRig(), log: { t: number; y: number; p: number; r: number }[] = [];
  for (let t = 0; t <= T; t += dt) { const [x, z, a] = path(t); stepRig(r, SUSP[spec], x, z, a, ground(x, z), dt, (gx, gz) => ground(gx, gz)); log.push({ t, y: r.y, p: r.pitch, r: r.roll }); }
  return { r, log };
};
console.log('Suspension rig');
// flat: settles level at ground height
{ const { r } = run('warthog', () => 2, () => [0, 0, 0], 2); check(Math.abs(r.y - 2) < 1e-3 && Math.abs(r.pitch) < 1e-4 && Math.abs(r.roll) < 1e-4, `flat ground: level at the ground (${r.y.toFixed(3)} m)`); }
// 10° ramp rising along +x: parked facing +x → nose up 10°; facing -x → nose down
{ const s = Math.tan(10 * Math.PI / 180), g = (x: number) => x * s;
  const up = run('warthog', g, () => [5, 0, 0], 3).r, down = run('warthog', g, () => [5, 0, Math.PI], 3).r;
  check(Math.abs(deg(up.pitch) - 10) < 0.3, `10° ramp, facing uphill: nose up ${deg(up.pitch)}°`);
  check(Math.abs(deg(down.pitch) + 10) < 0.3, `…facing downhill: nose down ${deg(down.pitch)}°`);
  const side = run('warthog', g, () => [5, 0, Math.PI / 2], 3).r;   // forward +z, body right = -x (downhill side)
  check(Math.abs(Math.abs(deg(side.roll)) - 10) < 0.3 && Math.abs(deg(side.pitch)) < 0.3, `…across it: rolls ${deg(side.roll)}°, no pitch`);
  // check roll direction: +roll lowers the body-right side; body right faces -x = downhill, so roll must be positive
  check(side.roll > 0, 'the downhill side sits lower (roll sign)'); }
// pulling away squats (nose up), braking dives (nose down)
{ const acc = run('warthog', () => 0, (t) => [Math.min(t, 1) ** 2 * 4, 0, 0], 0.5).log, mx = Math.max(...acc.map((q) => q.p));
  check(mx > 0.01, `pulling away: nose rises ${deg(mx)}°`);
  const brake = run('warthog', () => 0, (t) => [t < 1 ? t * 12 : 12 + Math.min(0.6, t - 1) * 12 - (Math.min(0.6, t - 1) ** 2) * 10, 0, 0], 1.5).log.filter((q) => q.t > 1);
  check(Math.min(...brake.map((q) => q.p)) < -0.01, `braking: nose dips ${deg(Math.min(...brake.map((q) => q.p)))}°`); }
// steady turn at 10 m/s: leans out of the turn (turning toward body right = positive yaw rate → outer side is the left)
{ const R = 20, w = 10 / R, { log } = run('warthog', () => 0, (t) => [R * Math.sin(w * t), R - R * Math.cos(w * t), w * t], 3);
  const lr = log.at(-1)!.r; check(lr < -0.01, `cornering at 10 m/s: leans ${deg(lr)}° out of the turn`); }
// a 15 cm kerb: body rises, overshoots a little, settles; never sinks below the ground
{ const g = (x: number) => (x > 0 ? 0.15 : 0), { log } = run('warthog', g, (t) => [-3 + t * 6, 0, 0], 2.5);
  const y = log.map((q) => q.y), last = y.at(-1)!;
  check(Math.abs(last - 0.15) < 0.01, `over a 15 cm kerb: settles on top (${last.toFixed(3)} m)`);
  check(Math.max(...log.map((q) => Math.abs(q.p))) > 0.01, `…pitching as each axle climbs it (${deg(Math.max(...log.map((q) => Math.abs(q.p))))}°)`); }
// the tracked Scorpion is stiffer: smaller transient pitch over the same kerb
{ const g = (x: number) => (x > 0 ? 0.15 : 0), path = (t: number): [number, number, number] => [-4 + t * 6, 0, 0];
  const wp = Math.max(...run('warthog', g, path, 2.5).log.map((q) => Math.abs(q.p))), sp = Math.max(...run('scorpion', g, path, 2.5).log.map((q) => Math.abs(q.p)));
  check(sp < wp, `Scorpion pitches less over the kerb (${deg(sp)}° vs ${deg(wp)}°)`); }
// stable at a low frame rate (10 fps) on a bumpy road
{ const g = (x: number, z: number) => Math.sin(x * 2.1) * 0.08 + Math.sin(z * 1.7) * 0.05, { log } = run('scorpion', g, (t) => [t * 8, 0, 0], 6, 1 / 10);
  check(log.every((q) => Number.isFinite(q.y) && Math.abs(q.p) < 0.3 && Math.abs(q.r) < 0.3), 'stable at 10 fps on a bumpy road'); }
console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
