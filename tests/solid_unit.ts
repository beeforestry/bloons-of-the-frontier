// t253: the first-person models made from the map pictures' own models (art_src/topdown/solid.py). Every look has both files, small enough, with
// the parts the game moves. Run: npx tsx tests/solid_unit.ts
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';

const DIR = 'public/assets/solid/', list = (d: string) => readdirSync(d).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4)).sort(), full = list(DIR), lite = list(DIR + 'lite/');
assert.deepEqual(full, lite, 'every model has its light copy');
interface Gltf { nodes: { name?: string; mesh?: number; extras?: { rig?: unknown } }[]; meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[]; accessors: { count: number }[]; images?: { mimeType?: string }[] }
const read = (f: string): Gltf => { const b = readFileSync(f); assert.equal(b.toString('latin1', 0, 4), 'glTF', f); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); };
const tris = (g: Gltf, lo: boolean) => g.nodes.filter((n) => n.mesh != null && !!n.name?.startsWith('lo_') === lo).reduce((s, n) => s + g.meshes[n.mesh!].primitives.reduce((a, p) => a + g.accessors[p.indices].count / 3, 0), 0);
const has = (g: Gltf, ...ns: string[]) => ns.every((n) => g.nodes.some((q) => q.name === n || q.name === 'lo_' + n));
let kb = 0, small = 0;
for (const f of full) {
  const a = read(`${DIR}${f}.glb`), b = read(`${DIR}lite/${f}.glb`), ka = statSync(`${DIR}${f}.glb`).size / 1024, kl = statSync(`${DIR}lite/${f}.glb`).size / 1024; kb += ka; small += kl;
  assert(ka < (f.startsWith('antitank') ? 600 : 460), `${f}: ${ka | 0} KB`); assert(kl < (f.startsWith('bulwark') ? 290 : 260), `lite ${f}: ${kl | 0} KB`); assert(tris(a, false) < 17000, `${f}: ${tris(a, false)} triangles`);
  assert((b.images ?? []).every((i) => i.mimeType === 'image/webp'), `lite ${f} opens in every browser`);
  const attr = (n: string) => a.meshes.some((m) => m.primitives.some((p) => n in p.attributes));
  if (/^(unsc_(autoturret|rail|flak)|warthog)_/.test(f)) for (const g of [a, b]) assert(has(g, 'head', 'foot'), `${f}: a gun that turns on its foot`);
  if (/^fp_bracer_/.test(f)) for (const g of [a, b]) assert(has(g, 'arm', 'hand'), `${f}: a shell for the forearm, a plate for the hand`); // fpPlates.ts
  if (/^(bulwark|tidebreaker)_/.test(f)) for (const g of [a, b]) assert(has(g, 'hull', 'turret', 'gun', 'muzzle'), `${f}: hull, turret, gun`);
  if (/^(ranger|line_watch|farmhand|monkey_soldier)_|^bug_lancer$/.test(f)) assert(attr('_ASK') || a.nodes.some((n) => n.extras?.rig) || attr('JOINTS_0') || attr('_WALK'), `${f}: legs that walk`);
}
console.log(`solid: ${full.length} models, ${(kb / 1024).toFixed(1)} MB full, ${(small / 1024).toFixed(1)} MB light, ${(kb / full.length) | 0} KB and ${(small / full.length) | 0} KB each`);
