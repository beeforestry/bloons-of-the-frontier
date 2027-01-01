// npx tsx art_src/topdown/chupa_dump.ts : writes chupa_poses.json beside it for chupa.py: every pose of the Chupacabra's sheet (src/game/chupaPose.ts) as what each bone does to the skin,
// where the bones were when the skin was made, how thick he is round them. After the sheet's own poses: `rest`, and two moments of a swipe.
import fs from 'node:fs'; import { CBONES, CHUPA_BONES, CSHEET, ChupaPose, chupaFrames, chupaRest, chupaSheet, chupaThick } from '../../src/game/chupaPose';
const p = new ChupaPose(), cut = (a: Float32Array) => Array.from({ length: CBONES }, (_, b) => Array.from(a.subarray(b * 16, b * 16 + 16), (v) => +v.toFixed(4))), take = (q: ReturnType<typeof chupaRest>) => cut(p.set(q).s);
const poses = Array.from({ length: CSHEET.count }, (_, i) => take(chupaSheet(i))); poses.push(take(chupaRest()), take({ ...chupaRest(), swipe: 0.28 }), take({ ...chupaRest(), swipe: 0.55 }));
fs.writeFileSync(new URL('./chupa_poses.json', import.meta.url), JSON.stringify({ bones: CHUPA_BONES, rest: cut(chupaFrames()), thick: CHUPA_BONES.map((_, b) => chupaThick(b)), poses })); console.log(poses.length, 'poses');
