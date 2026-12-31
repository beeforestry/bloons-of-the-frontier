// npx tsx art_src/topdown/arma_dump.ts : writes arma_poses.json beside it, every pose of the armadillo's sheet (src/game/armaPose.ts) as bone matrices, for armadillo.py.
// After the sheet's own poses: `rest`, and two moments of a swipe.
import fs from 'node:fs'; import { ArmaPose, ARMA_BONES, SHEET, armaRest, sheetPose } from '../../src/game/armaPose';
const p = new ArmaPose(), take = (q: ReturnType<typeof armaRest>) => { p.set(q); return Array.from({ length: ARMA_BONES.length }, (_, b) => Array.from(p.m.subarray(b * 16, b * 16 + 16), (v) => +v.toFixed(4))); };
const poses = Array.from({ length: SHEET.count }, (_, i) => take(sheetPose(i))); poses.push(take(armaRest()), take({ ...armaRest(), swipe: 0.28 }), take({ ...armaRest(), swipe: 0.55 }));
fs.writeFileSync(new URL('./arma_poses.json', import.meta.url), JSON.stringify({ bones: ARMA_BONES, poses })); console.log(poses.length, 'poses');
