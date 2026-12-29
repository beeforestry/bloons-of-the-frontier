// t207: the soldiers' and Beekeeper's steps, checked in numbers: a planted boot must stay put while the body moves over it, never sink
// into the ground, knees bend forward, and bones keep their length — from a stroll to a sprint. Same maths as the shader (trooper3d.ts).
// Usage: npx tsx tests/walk_gait.ts
import fs from 'node:fs';
import { legPose, footPath, stepLen, type TrooperRig } from '../src/fps/trooper3d';
let bad = 0; const check = (ok: boolean, n: string, d = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n, d); };
const dir = new URL('../public/assets/solid/', import.meta.url).pathname; interface Doc { nodes: { name: string; extras?: { rig?: TrooperRig } }[] }
const doc = (f: string): Doc => { const b = fs.readFileSync(dir + f); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); }, rigOf = (f: string) => doc(f).nodes.find((n) => n.extras?.rig?.H)?.extras?.rig;
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.glb') && rigOf(f)); // t253: everybody who walks on two legs
check(files.length >= 26, 'nine Marines, Paladins, Rangers, the Watch, farmhands, monkey soldiers, the Beekeeper and the Rift Lancer walk', String(files.length));
for (const f of files) {
  const r = rigOf(f)!;
  let slide = 0, sink = 0, back = 0, stretch = 0, air = 0;
  for (const v of [0.6, 1.5, 3, 6, 9]) {
    const D = stepLen(v), N = 240; const st = Math.min(0.6, Math.max(0.19, 0.8 / D));
    for (const i of [0, 1] as const) {
      let ref: number | null = null, prevDown = false;
      for (let q = 0; q < N * 2; q++) {
        const c = q / N, t = ((c + i * 0.5) % 1 + 1) % 1, L = legPose(r, i, c * Math.PI * 2, 1, 0, D), p = footPath(r, t, D).pitch, down = t < st;
        const at = (l: number) => [L.A.x + l * Math.cos(p) + r.ha * Math.sin(p), L.A.y + l * Math.sin(p) - r.ha * Math.cos(p)] as const, toe = at(r.ball), heel = at(-r.heel), low = toe[1] < heel[1] ? toe : heel;
        sink = Math.max(sink, -Math.min(toe[1], heel[1])); if (down) air = Math.max(air, low[1]);
        const world = low[0] + D * c - (low === toe ? r.ball : -r.heel); // the same boot, whichever end touches
        if (down && !prevDown) ref = world; if (down && ref != null) slide = Math.max(slide, Math.abs(world - ref)); prevDown = down;
        const mid = L.H.clone().lerp(L.A, L.H.distanceTo(L.K) / (L.H.distanceTo(L.K) + L.K.distanceTo(L.A))); back = Math.max(back, mid.x - L.K.x);
        const l = (a: number[], c2: number[]) => Math.hypot(a[0] - c2[0], a[1] - c2[1], a[2] - c2[2]); stretch = Math.max(stretch, Math.abs(L.H.distanceTo(L.K) - l(r.H[i], r.K[i])), Math.abs(L.K.distanceTo(L.A) - l(r.K[i], r.A[i])));
      }
    }
  }
  const cm = (n: number) => (n * 100).toFixed(1) + ' cm'; check(slide < 0.03 && sink < 0.015 && air < 0.04 && back < (f.startsWith('farmhand') /* legs like roots */ ? 0.02 : 0.005) && stretch < 1e-3, f.replace('.glb', ''), `slide ${cm(slide)}, sink ${cm(sink)}, off the ground ${cm(air)}, knee back ${cm(back)}, stretch ${cm(stretch)}`);
}
console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
