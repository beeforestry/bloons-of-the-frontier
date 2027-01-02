// t108 GMMG-3: first-person leg walk cycle for the legged enemy GLBs (bugs, Scarab Walker, Leviathan, the Dreadnought biped).
// The GLBs are single static meshes, so the gait is a vertex-shader warp: vertices low in the model (legs) and — for the
// many-legged bugs — out to the sides swing forward/back along the body and lift, in diagonal pairs (trot), more at the feet.
// Phase comes from the distance each enemy actually walked (per-instance aWalk for the instanced bugs, a uniform for bosses).
import * as THREE from 'three';
import type { CreatureOpts } from './creature';
import { GORE, STUMP } from './creature';
import { remakeCreature } from './trooper3d';
import { BEND_GLSL, bendUniforms, newBend, type BodyKind } from './attackBend';

export interface WalkBox { h: number; x: number; z: number }
export const walkInfo = { materials: 0 };
/** Model-space extents (height, half width, half length) of a set of geometries. */
export function walkBox(geos: THREE.BufferGeometry[]): WalkBox {
  const b = new THREE.Box3(), t = new THREE.Box3();
  for (const g of geos) { g.computeBoundingBox(); if (g.boundingBox) b.union(t.copy(g.boundingBox)); }
  return { h: Math.max(0.1, b.max.y), x: Math.max(0.05, b.max.x, -b.min.x), z: Math.max(0.05, b.max.z, -b.min.z) };
}
const f = (n: number) => n.toFixed(4);
/** Clone `mat` with the leg warp. biped = two legs under the body (no side mask). */
export function walkMaterial(mat: THREE.Material, box: WalkBox, biped = false, kind: BodyKind = biped ? 1 : 0): THREE.Material {
  if (mat.userData.creature) { walkInfo.materials++; const c = remakeCreature(mat.userData.creature as CreatureOpts); (c.userData.bend as ReturnType<typeof newBend>).box.value.set(box.x, box.h, 'skin' in (mat.userData.creature as object) ? 3 : kind); return c; } // t201: rigged in the mesh
  const m = mat.clone(), u = { value: 0 }, bend = newBend(); bend.box.value.set(box.x, box.h, kind); const gone = { value: 0 }, gore = { value: new THREE.Color(0x5a0d08) }; /* t293: a boss's arms (limbs3d.ts marks them) */ m.userData.walkU = u; m.userData.bend = bend; Object.assign(m.userData, { goneU: gone, goreU: gore }); walkInfo.materials++;
  const top = box.h * (biped ? 0.4 : 0.48);
  const amp = (biped ? 0.16 : 0.13) * box.z, lift = box.h * (biped ? 0.06 : 0.1);
  const prev = mat.onBeforeCompile?.bind(mat), key = `walk293${biped ? 'b' : 'm'}${f(top)}${f(amp)}`;
  m.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.uniforms.uWalkU = u; Object.assign(sh.uniforms, bendUniforms(bend)); const uc = { value: 0 }; sh.uniforms.uCripple = uc; m.userData.crippleU = uc; Object.assign(sh.uniforms, { uGone: gone, uGore: gore });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWalk; uniform float uWalkU;\nattribute float aCripple; uniform float uCripple; varying float vCripple; attribute vec4 aLost; uniform float uGone; varying vec3 vObj;\n' + STUMP + BEND_GLSL).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = bofAtk(objectNormal, position, 0.0);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  float wph = uWalkU + aWalk;
  float hw = 1.0 - smoothstep(0.0, ${f(top)}, transformed.y);
  // Models face +X. Separate the feet across Z and sweep along the heading.
  float side = smoothstep(-0.12, 0.12, transformed.z / ${f(box.z)});
  float row = clamp(transformed.x / ${f(box.x)}, -1.0, 1.0);
  float phase = wph + side * 3.141593 ${biped ? '' : '+ row * 4.712389'};
  float foot = hw * ${biped ? '1.0' : `smoothstep(0.18, 0.72, abs(transformed.z) / ${f(box.z)})`};
  float swing = max(0.0, cos(phase));
  transformed.x += sin(phase) * ${f(amp)} * foot;
  transformed.y += swing * swing * ${f(lift)} * foot;
  // t177: broken legs collapse: the lower (leg) vertices shrink in toward the body and drop, so the mob sags
  float cr = max(aCripple - 2.0 * floor(aCripple * 0.5 + 0.01), uCripple); vCripple = cr * hw; vObj = position;
  transformed.xz *= 1.0 - 0.62 * cr * hw;
  transformed.y *= 1.0 - 0.45 * cr * hw;
  if (limbGone(aLost.w, uGone)) { vec3 ld = position - aLost.xyz; float ll = length(ld); transformed = aLost.xyz + ld * min(1.0, 0.09 * (1.0 + 0.4 * sin(position.x * 41.0) * sin(position.y * 37.0 + position.z * 31.0)) / max(ll, 1e-4)); vCripple = 2.0; } // t293: what is past the cut (aLost: where it is, and whose) shrinks to a stump
  transformed = bofAtk(transformed, position, 1.0); // t257
}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCripple; varying vec3 vObj; uniform vec3 uGore;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.32, 0.2, 0.16), min(1.0, vCripple) * 0.85);\n' + GORE);
  };
  const pk = mat.customProgramCacheKey?.bind(mat); m.customProgramCacheKey = () => (pk ? pk() : '') + key + ':' + f(box.x) + ':' + f(box.z) + ':' + f(lift);
  return m;
}
/** GLBs that walk on legs (balloons, blimps and the flying Gargoyle don't). */
export const WALK_GLB: Record<string, 'many' | 'biped'> = {
  bug_scavenger: 'many', bug_hunter: 'many', bug_charger: 'many', bug_brood: 'many', bug_ironback: 'many', bug_warden: 'many', bug_mender: 'many', bug_changa: 'many', bug_apiarist: 'biped',
  bug_titan: 'many', boss_scarab: 'many', boss_leviathan: 'many', boss_dreadnought: 'biped',
  'solid/bug_titan': 'many', 'solid/boss_scarab': 'many', 'solid/boss_leviathan': 'many', 'solid/boss_dreadnought': 'biped', // t253
  bile_titan_trellis: 'many', boss_scarab_trellis: 'many', boss_leviathan_trellis: 'many', boss_dreadnought_trellis: 'biped',
};
/** Metres walked per full gait cycle for a model drawn at scale k. */
export const strideM = (k: number, biped: boolean) => (biped ? 1.6 : 0.9) * k;
