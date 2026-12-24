// t214 first-person sword unit test (no browser): the blade is where the rules say it is, and never jumps between blows.
// Usage: npx tsx tests/fp_melee.ts
import * as THREE from 'three';
import { FpMelee, type BladeOwner } from '../src/fps/fpMelee';
import { SWINGS, bladeAt, idleMelee, type MeleeState, type SwingKind } from '../src/data/melee';
let fails = 0, passes = 0;
const check = (ok: boolean, msg: string) => { if (ok) { passes++; console.log('  ✓', msg); } else { fails++; console.log('  ✗', msg); } };
const DT = 1 / 60, ALL: SwingKind[] = ['slashR', 'slashL', 'over', 'stab', 'bash'];
type Step = { swing: SwingKind; feint?: number; combo?: boolean } | { idle: number; block?: number; jolt?: boolean; parry?: boolean; run?: boolean };
interface Frame { m: MeleeState; run: boolean }
/** The same clock the rules run on: a phase's leftover time carries into the next one. */
function play(seq: Step[], shield: number): Frame[] {
  const out: Frame[] = [], push = (o: Partial<MeleeState>, run = false) => out.push({ m: { ...idleMelee(shield), ...o }, run });
  for (const s of seq) {
    if ('swing' in s) { const S = SWINGS[s.swing]; let over = 0; for (const [phase, T] of [[0, S.windup], [1, S.release], [2, S.recover]] as const) { if (phase === 2 && s.combo) break; let t = over; for (; t < T; t += DT) { if (phase === 0 && s.feint && t / T > s.feint) break; push({ swing: s.swing, phase, k: t / T }); } if (phase === 0 && s.feint) break; over = t - T; } }
    else for (let i = 0; i < s.idle * 60; i++) { const t = i * DT; push({ block: s.block ? Math.min(s.block, t / 0.14) : 0, jolt: s.jolt ? Math.max(0, 1 - t / 0.25) : 0, parry: s.parry ? Math.max(0, 1 - t / 0.5) : 0 }, s.run); }
  }
  return out;
}
const bearing = (v: THREE.Vector3) => Math.atan2(v.x, -v.z), turn = (a: number) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
for (const owner of ['knight', 'soldier'] as BladeOwner[]) for (const portrait of [false, true]) {
  const name = `${owner}, ${portrait ? 'portrait' : 'landscape'}`, sh = owner === 'knight' ? 1 : -1; console.log(name);
  const f = new FpMelee(owner), e = { portrait, v: 0, sprint: false, bob: 0 }, tip = new THREE.Vector3(), last = new THREE.Vector3(), base = new THREE.Vector3();
  const calls = f.group.children.filter((o) => (o as THREE.Mesh).isMesh).length; check(f.tris <= 12000 && calls <= 8, `${f.tris} triangles in ${calls} draw calls`);
  const show = (fr: Frame) => { e.sprint = fr.run; e.v = fr.run ? 6 : 1.5; e.bob += 0.16; f.update(DT, fr.m, e); last.copy(tip); tip.copy(f.tip.position); base.copy(f.base.position); };
  // the bearing of the tip in every slash, fresh and out of every combo
  for (const kind of ['slashR', 'slashL'] as const) {
    let worst = 0; for (const before of [null, ...ALL]) { for (const fr of play([{ idle: 0.4 }], sh)) show(fr); const pre = before ? play([{ swing: before, combo: true }], sh) : []; for (const fr of pre) show(fr); for (const fr of play([{ swing: kind }], sh)) { show(fr); if (fr.m.phase === 1) worst = Math.max(worst, turn(bearing(tip) - bladeAt(SWINGS[kind], fr.m.k))); } }
    check(worst < 0.35, `${kind}: the tip keeps to bladeAt within ${worst.toFixed(3)} rad`);
  }
  // no jumps: every combo, every feint, guard up and down, hits on it. In a release the blade may be as fast as the blow is.
  let jump = 0, where = '', free = 0, bad = 0; const seqs: Step[][] = [];
  for (const a of ALL) { for (const b of ALL) seqs.push([{ idle: 0.3 }, { swing: a, combo: true }, { swing: b }, { idle: 0.3 }]); for (const k of [0.3, 0.6, 0.9]) seqs.push([{ idle: 0.3 }, { swing: a, feint: k }, { idle: 0.1 }, { swing: 'slashR', feint: 0.5 }, { swing: a }, { idle: 0.2, block: 1 }, { idle: 0.3, block: 1, jolt: true }, { idle: 0.4, block: 1, parry: true }, { idle: 0.5, run: true }, { swing: a }]); }
  for (const s of seqs) { const fr = play(s, sh); fr.forEach((x, i) => { show(x); if (!i) return; const d = tip.distanceTo(last), rel = x.m.phase === 1 && x.m.swing && fr[i - 1].m.phase === 1; if (rel) free = Math.max(free, d); else if (d > jump) { jump = d; where = `${fr[i - 1].m.swing}:${fr[i - 1].m.phase} -> ${x.m.swing}:${x.m.phase} ${x.m.k.toFixed(2)}`; }
    if (![tip.x, tip.y, tip.z, base.x, base.y, base.z].every(Number.isFinite)) bad++; }); }
  check(!bad, 'every pose is finite'); check(jump <= 0.26, /* a metre of sword turned end for end in a 0.28 s wind-up already averages 0.2 */ `outside a release the tip never moves more than ${jump.toFixed(3)} m in a 60th (${where})`); check(free < 0.6, `in a release at most ${free.toFixed(3)} m in a 60th`);
  // nothing pokes through the near plane (3 cm) into the middle of the view
  let near = 9, at = ''; const p = new THREE.Vector3(), M = new THREE.Matrix4(), hx = Math.tan(36 * Math.PI / 180) * (portrait ? 0.5 : 16 / 9), hy = Math.tan(36 * Math.PI / 180), ms = f.group.children.filter((o) => (o as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh[];
  for (const a of ALL) play([{ idle: 0.05 }, { swing: a }, { idle: 0.3, block: 1 }], sh).forEach((x, i) => { show(x); if (i % 3) return; for (const m of ms) { const P = m.geometry.attributes.position, I = m.geometry.attributes.skinIndex, W = m.geometry.attributes.skinWeight, B = m.skeleton.bones.map((b, j) => M.clone().multiplyMatrices(b.matrixWorld, m.skeleton.boneInverses[j]));
    for (let v = 0; v < P.count; v += 2) { p.fromBufferAttribute(P, v).applyMatrix4(B[W.getX(v) >= 0.5 ? I.getX(v) : I.getY(v)]); const d = -p.z; if (d > 0 && d < near && Math.abs(p.x) < d * hx && Math.abs(p.y) < d * hy) { near = d; at = `${m.name} ${x.m.swing}:${x.m.phase} ${x.m.k.toFixed(2)}`; } } } });
  check(near > 0.05, `nearest thing in view is ${(near * 100).toFixed(1)} cm away (${at})`);
  f.dispose();
}
console.log(`${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
