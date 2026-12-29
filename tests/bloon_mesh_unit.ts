// t249 the balloon models of first person, without a browser: npx tsx tests/bloon_mesh_unit.ts
import assert from 'node:assert/strict';
import { bloonMesh } from '../src/fps/bloonMesh';
import { blimpMesh } from '../src/fps/blimpMesh';
import { nestMesh } from '../src/fps/nestMesh';

for (const id of ['red', 'blue', 'green', 'yellow', 'pink', 'lead', 'ceramic']) { // the models: whole, light, and where the old ones were
  const m = bloonMesh('bloon_' + id)!; assert([...m.pos, ...m.nor, ...m.col].every(Number.isFinite)); assert(m.pos.length === m.nor.length && m.pos.length === m.col.length); assert(m.pos.length / 9 < 3800, id); let r = 0, top = 0; for (let i = 0; i < m.pos.length; i += 3) { r = Math.max(r, Math.hypot(m.pos[i], m.pos[i + 2])); top = Math.max(top, m.pos[i + 1]); } assert(r > 0.5 && r < 0.72 && top > 0.55 && top < 0.76, `${id} ${r} ${top}`);
  let inward = 0; for (let i = 0; i < m.pos.length; i += 9) { const p = (k: number) => m.pos[i + k], a = [p(3) - p(0), p(4) - p(1), p(5) - p(2)], b = [p(6) - p(0), p(7) - p(1), p(8) - p(2)], n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; if (n[0] * m.nor[i] + n[1] * m.nor[i + 1] + n[2] * m.nor[i + 2] < -1e-9) inward++; } assert(inward < m.pos.length / 9 / 50, `${id}: ${inward} faces turned inside out`);
}
// t251: the airship and the hive nest: whole numbers everywhere, unit normals, the size the game expects
{ const b = blimpMesh(), n = nestMesh();
  for (const [name, m, most] of [['blimp', b, 11000], ['nest', n.body, 6000], ['nest glow', n.glow, 2000]] as const) { const v = m.pos.length / 3; assert(v % 3 === 0 && m.nor.length === m.pos.length && m.col.length === m.pos.length && v / 3 < most, name); for (const a of [m.pos, m.nor, m.col]) assert(a.every(Number.isFinite), name); for (let i = 0; i < m.nor.length; i += 3) assert(Math.abs(Math.hypot(m.nor[i], m.nor[i + 1], m.nor[i + 2]) - 1) < 1e-3, name); assert(m.col.every((c) => c >= 0 && c <= 1), name); }
  const side = (m: { pos: number[] }, k: number) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < m.pos.length; i += 3) { lo = Math.min(lo, m.pos[i]); hi = Math.max(hi, m.pos[i]); } return [lo, hi]; };
  const [x0, x1] = side(b, 0), [y0, y1] = side(b, 1); assert(x1 - x0 > 3.8 && x1 - x0 < 4.3 && y1 < 1.1 && y0 > -1.1, 'as long and as tall as the model it replaces'); const [g0, g1] = side(n.body, 1); assert(g0 < 0 && g1 > 1.8 && g1 < 2.6); }
console.log('balloon models: all passed');
