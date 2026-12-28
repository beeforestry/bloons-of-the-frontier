// t249 the balloon models of first person, without a browser: npx tsx tests/bloon_mesh_unit.ts
import assert from 'node:assert/strict';
import { bloonMesh } from '../src/fps/bloonMesh';

for (const id of ['red', 'blue', 'green', 'yellow', 'pink', 'lead', 'ceramic']) { // the models: whole, light, and where the old ones were
  const m = bloonMesh('bloon_' + id)!; assert([...m.pos, ...m.nor, ...m.col].every(Number.isFinite)); assert(m.pos.length === m.nor.length && m.pos.length === m.col.length); assert(m.pos.length / 9 < 3800, id); let r = 0, top = 0; for (let i = 0; i < m.pos.length; i += 3) { r = Math.max(r, Math.hypot(m.pos[i], m.pos[i + 2])); top = Math.max(top, m.pos[i + 1]); } assert(r > 0.5 && r < 0.72 && top > 0.55 && top < 0.76, `${id} ${r} ${top}`);
  let inward = 0; for (let i = 0; i < m.pos.length; i += 9) { const p = (k: number) => m.pos[i + k], a = [p(3) - p(0), p(4) - p(1), p(5) - p(2)], b = [p(6) - p(0), p(7) - p(1), p(8) - p(2)], n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; if (n[0] * m.nor[i] + n[1] * m.nor[i + 1] + n[2] * m.nor[i + 2] < -1e-9) inward++; } assert(inward < m.pos.length / 9 / 50, `${id}: ${inward} faces turned inside out`);
}
console.log('balloon models: all passed');
