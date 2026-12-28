// node --experimental-transform-types art_src/rift/dump.mts <out.json>: the shapes of src/fps/riftMesh.ts as triangles for render.py.
import { writeFileSync } from 'node:fs';
import { CARRIER, LANCER, carrierMesh, lancerMesh, type RiftPart } from '../../src/fps/riftMesh.ts';
type Inst = { part: RiftPart; at: [number, number, number]; /** turn about z (forward pitch), then x (doors) */ rz?: number; rx?: number };
const flat = (list: Inst[]) => {
  const out: RiftPart = { pos: [], nor: [], col: [], gpos: [], gcol: [] };
  for (const { part, at, rz = 0, rx = 0 } of list) {
    const turn = (p: number[], i: number, move: boolean) => { let x = p[i], y = p[i + 1], z = p[i + 2]; [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)]; [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)]; return move ? [x + at[0], y + at[1], z + at[2]] : [x, y, z]; };
    for (let i = 0; i < part.pos.length; i += 3) { out.pos.push(...turn(part.pos, i, true)); out.nor.push(...turn(part.nor, i, false)); }
    for (let i = 0; i < part.gpos.length; i += 3) out.gpos.push(...turn(part.gpos, i, true)); out.col.push(...part.col); out.gcol.push(...part.gcol);
  }
  return out;
};
const lancer = (warden: boolean, swing: number) => { const m = lancerMesh(warden); return flat([{ part: m.body, at: [0, 0, 0] }, { part: m.arms, at: [0, 0, 0] }, { part: m.leg, at: [0, LANCER.hipY, LANCER.hipZ], rz: swing }, { part: m.leg, at: [0, LANCER.hipY, -LANCER.hipZ], rz: -swing }]); };
const carrier = (open: number) => { const m = carrierMesh(); return flat([{ part: m.hull, at: [0, 0, 0] }, ...[1, -1].map((s) => ({ part: s > 0 ? m.door : mirror(m.door), at: [CARRIER.doorX, CARRIER.doorY, CARRIER.doorZ * s] as [number, number, number], rx: open * s }))]); };
function mirror(p: RiftPart): RiftPart { const f = (a: number[]) => a.map((v, i) => (i % 3 === 2 ? -v : v)); return { pos: f(p.pos), nor: f(p.nor), col: p.col, gpos: f(p.gpos), gcol: p.gcol }; }
writeFileSync(process.argv[2], JSON.stringify({ lancer: lancer(false, 0.3), warden: lancer(true, 0.2), carrier: carrier(0), carrier_open: carrier(-1.25) }));
