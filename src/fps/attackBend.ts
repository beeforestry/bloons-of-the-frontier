// t257: the part of an attack that a rigid model can't do by itself: the body thrusts ahead while its feet stay planted, the fore body rears
// or snaps down, the abdomen curls, forelegs, scythes or arms come up and strike. Bent in the vertex shader by where a point sits on the body,
// so it works on any model of the hive: the sculpted bugs, the textured ones, the scanned bosses and whatever replaces them.
//   aAtk = thrust ahead, fore body up, abdomen up, 1 - claw (so a mesh without the attribute, which reads 0 0 0 1, stands still)
//   uAtk = the same for a boss drawn on its own (claw as it is), uAtkBox = half length, height, kind (0 many legs, 1 two legs, 2 scythes, 3 two legs on a skeleton of their own, trooper3d.ts, which lifts the arms itself)
import * as THREE from 'three';
import type { Pose } from './attackMoves';

export type BodyKind = 0 | 1 | 2 | 3;
export interface Bend { atk: { value: THREE.Vector4 }; box: { value: THREE.Vector3 } }
export const newBend = (): Bend => ({ atk: { value: new THREE.Vector4() }, box: { value: new THREE.Vector3() } });
export const bendUniforms = (b: Bend) => ({ uAtk: b.atk, uAtkBox: b.box });
export const BEND_GLSL = `
attribute vec4 aAtk; uniform vec4 uAtk; uniform vec3 uAtkBox;
vec3 atkTurn(vec3 p, vec2 c, float a, float isP) { float s = sin(a), k = cos(a); vec2 q = p.xy - c * isP; return vec3(q.x * k - q.y * s + c.x * isP, q.x * s + q.y * k + c.y * isP, p.z); }
vec3 bofAtk(vec3 p, vec3 o, float isP) {
  float L = uAtkBox.x, H = uAtkBox.y; if (L < 0.01) return p;
  vec4 A = vec4(aAtk.xyz + uAtk.xyz, 1.0 - aAtk.w + uAtk.w); if (dot(abs(A), vec4(1.0)) < 0.001) return p;
  if (uAtkBox.z > 0.5 && (uAtkBox.z < 1.5 || uAtkBox.z > 2.5)) { // two legs: bends at the hips, arms turn about the shoulders
    float up = smoothstep(0.44 * H, 0.64 * H, o.y), arm = smoothstep(0.085 * H, 0.125 * H, abs(o.z)) * smoothstep(0.38 * H, 0.45 * H, o.y) * (1.0 - smoothstep(0.8 * H, 0.86 * H, o.y));
    if (uAtkBox.z < 2.5) p = atkTurn(p, vec2(0.0, 0.76 * H), A.w * 1.75 * arm, isP);
    p = atkTurn(p, vec2(0.0, 0.5 * H), A.y * up, isP);
    p.x += isP * A.x * L * smoothstep(0.02 * H, 0.55 * H, o.y); return p;
  }
  float up = smoothstep(0.1 * H, 0.52 * H, o.y), fr = smoothstep(-0.2 * L, 0.5 * L, o.x), tl = smoothstep(0.0, 0.75 * L, -o.x);
  if (uAtkBox.z > 1.5) { float arm = smoothstep(0.075 * H, 0.12 * H, abs(o.z)) * smoothstep(0.5 * H, 0.6 * H, o.y) * smoothstep(0.08 * L, 0.2 * L, o.x); p = atkTurn(p, vec2(0.16 * L, 0.68 * H), A.w * 0.85 * arm, isP); }
  else { float leg = smoothstep(0.2 * L, 0.42 * L, o.x) * (1.0 - up); p = atkTurn(p, vec2(0.22 * L, 0.45 * H), max(0.0, A.w) * 1.0 * leg, isP); }
  p = atkTurn(p, vec2(-0.05 * L, 0.32 * H), A.y * fr * up, isP);
  p = atkTurn(p, vec2(0.05 * L, 0.4 * H), -A.z * tl * up, isP);
  p.x += isP * A.x * L * up; return p;
}`;
/** Into a pose's instance slot `i`. */
export const setBend = (a: THREE.InstancedBufferAttribute, i: number, p: Pose | null) => { if (p) a.setXYZW(i, p.lean, p.front, p.tail, 1 - p.claw); else a.setXYZW(i, 0, 0, 0, 1); };
