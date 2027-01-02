// Bends a boss's points for fallen.py with the game's own code: npx tsx fallen_warp.ts dir key
import { readFileSync, writeFileSync } from 'node:fs';
import { FALL, FALL_FRAMES, type P3 } from '../../src/game/bossFall'; import { BUG_FALL, BUG_FRAMES } from '../../src/game/bugFall';
const [dir, key] = process.argv.slice(2), bug = Object.values(BUG_FALL).find((k) => k.sprite === key), K = bug ?? Object.values(FALL).find((k) => k.sprite === key)!, N = bug ? BUG_FRAMES : FALL_FRAMES, b = readFileSync(`${dir}/${key}.pts`), A = new Float32Array(b.buffer, b.byteOffset, b.length / 4);
for (let n = 0; n < N; n++) { const o = new Float32Array(A.length), q = n / (N - 1); let bad = 0; for (let i = 0; i < A.length; i += 3) { const p: P3 = [A[i], A[i + 1], A[i + 2]]; K.warp(p, q); if (!p.every(Number.isFinite)) bad++; o.set(p, i); } if (bad) throw new Error(`${key} ${n}: ${bad} points that are no numbers`); writeFileSync(`${dir}/${key}_${n}.pts`, Buffer.from(o.buffer)); }
writeFileSync(`${dir}/${key}.json`, JSON.stringify({ frames: N, tear: K.tear ?? null, axis: K.axis ?? 0 }));
