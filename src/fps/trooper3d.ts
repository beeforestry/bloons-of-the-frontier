// t207: soldiers and the Futuristic Beekeeper as textured meshes (TRELLIS bodies painted with their own 2D art, art_src/glb_t207/)
// on a real leg skeleton. The bones live in the vertex shader: every leg is solved from a foot path (heel strike, planted sole,
// heel lift, swing) back to the hip, so a planted foot stays where it is on the ground while the body passes over it.
// `legPose` is the same maths in TypeScript (weak points, tests/walk_gait.ts). Keep the two in step.
import * as THREE from 'three';
import { GORE, STUMP, creatureTime, creatureMaterial, creatureDepth, type CreatureOpts } from './creature';
import { BEND_GLSL, bendUniforms, newBend, type Bend } from './attackBend';

type V3 = [number, number, number];
/** Bind pose in model metres, right leg / arm (+z) first. Written into each GLB by art_src/glb_t207/scripts/export.py. */
export interface TrooperRig {
  H: [V3, V3]; K: [V3, V3]; A: [V3, V3];
  /** foot: heading and up in the bind pose */ fd: [V3, V3]; fu: [V3, V3];
  /** ankle height, ankle → ball and ankle → heel along the sole */ ha: number; ball: number; heel: number;
  /** how far the hips sink while walking, shoulder twist, forward lean */ drop: number; twist: number; lean: number;
  /** between the eyes, on the visor */ eye?: V3;
  /** free arms: shoulder, elbow, angle in the bind pose */ arm?: { S: [V3, V3]; E: [V3, V3]; a: [number, number] };
}
/** Metres per full cycle (two steps) when nothing says otherwise; must match strideM() for bipeds. */
export const STRIDE = 1.6;
/** People take longer steps the faster they go: 1.5 m a cycle at a stroll, about 4 m running. */
export const stepLen = (v: number) => Math.min(4.4, Math.max(1.1, 0.85 + 0.5 * v));
const REACH = 0.8, BACK = 0.05, TOE_OFF = -0.75, STRIKE = 0.28;
/** Part of the cycle a foot stays planted. The ground it covers is what a leg can reach, so long steps leave the ground in between: a run. */
const stance = (D: number) => Math.min(0.6, Math.max(0.19, REACH / D)), runOf = (st: number) => Math.min(1, Math.max(0, (0.6 - st) / 0.3));

const mix = (a: number, b: number, t: number) => a + (b - a) * t, sst = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Foot of one leg at cycle position t (0 = heel strike): ankle x and height, sole pitch (toe up > 0). */
export function footPath(r: Pick<TrooperRig, 'ha' | 'ball' | 'heel'>, t: number, D = STRIDE): { x: number; y: number; pitch: number } {
  const st = stance(D), run = runOf(st), e = D * st / 2; let x: number, pitch: number, lift = 0;
  if (t < st) { x = e - D * t; pitch = STRIKE * (1 - run * 0.7) * (1 - sst(0, 0.15 * st, t)) + TOE_OFF * sst(0.5 * st, st, t); }
  else { const u = (t - st) / (1 - st), w = u - run * 0.1 * Math.sin(Math.PI * u), m = -Math.min(D * (1 - st), 0.8), u2 = w * w, u3 = u2 * w; x = -e * (2 * u3 - 3 * u2 + 1) + m * (u3 - 2 * u2 + w) + e * (3 * u2 - 2 * u3) + m * (u3 - u2); pitch = mix(TOE_OFF, STRIKE * (1 - run * 0.7), sst(0.08, 0.85, u)); lift = (0.09 + 0.17 * run) * Math.sin(Math.PI * Math.pow(u, 0.85 - 0.1 * run)); }
  const px = pitch < 0 ? r.ball : -r.heel, c = Math.cos(pitch), s = Math.sin(pitch); // the sole rolls over the ball or the heel
  return { x: x - BACK + px - px * c - r.ha * s, y: r.ha * c - px * s + lift, pitch };
}
/** On a hill the hips sink until the lower foot reaches the ground: standing by as much as that foot is down, walking by less (the knees bend anyway). */
export const hipDrop = (r: TrooperRig, s: readonly [number, number], g: number) => mix(Math.max(0, ...r.A.map((a) => -s[0] * a[0] - s[1] * a[2])), 0.25 * Math.abs(s[0]) + 0.1 * Math.abs(s[1]), g);
/** One leg in model space, before the hips turn to the direction of travel (aStep.x). */
export function legPose(r: TrooperRig, i: 0 | 1, ph: number, g: number, cripple = 0, D = STRIDE, /** t284: rise per metre ahead and to the right */ slope: readonly [number, number] = [0, 0]): { H: THREE.Vector3; K: THREE.Vector3; A: THREE.Vector3; pitch: number } {
  const tr = ph / (Math.PI * 2), t = ((tr + i * 0.5) % 1 + 1) % 1, f = footPath(r, t, D), st = stance(D), run = runOf(st), sd = i ? -1 : 1, H0 = new THREE.Vector3(...r.H[i]), K0 = new THREE.Vector3(...r.K[i]), A0 = new THREE.Vector3(...r.A[i]);
  const H = H0.clone().add(new THREE.Vector3(0.03 * sd * Math.cos(tr * Math.PI * 2) * g, (-r.drop - 0.05 * run + mix(0.026, -0.035, run) * Math.cos((tr - st / 2) * Math.PI * 4)) * g - 0.12 * cripple - hipDrop(r, slope, g), 0.022 * Math.cos((tr - st / 2) * Math.PI * 2) * g));
  const A = A0.clone().lerp(new THREE.Vector3(H0.x + f.x, f.y, H0.z * 0.8), g); A.y += slope[0] * A.x + slope[1] * A.z; const l1 = K0.distanceTo(H0), l2 = A0.distanceTo(K0);
  const v = A.clone().sub(H), d = Math.min(v.length(), (l1 + l2) * 0.998), u = v.normalize(); A.copy(H).addScaledVector(u, d);
  const u0 = A0.clone().sub(H0).normalize(), kp = K0.clone().sub(H0); kp.addScaledVector(u0, -kp.dot(u0)).normalize(); kp.lerp(new THREE.Vector3(1, 0, 0.1 * sd), g); kp.addScaledVector(u, -kp.dot(u)).normalize();
  const c = (l1 * l1 - l2 * l2 + d * d) / (2 * d); return { H, K: H.clone().addScaledVector(u, c).addScaledVector(kp, Math.sqrt(Math.max(0, l1 * l1 - c * c))), A, pitch: f.pitch };
}

const v3 = (a: V3) => `vec3(${a.map((n) => n.toFixed(4)).join(',')})`, fl = (n: number) => n.toFixed(4);
/** aStep = (hips turned towards the direction of travel, metres per cycle; 0 = STRIDE; rise per metre ahead, and to the right + 1: a body without the attribute reads (0,0,0,1)). aSk = (thigh, shin, foot weight, side ±1) for legs, (arm, forearm weight, 0, side ±2) for arms, (cape, 0, 0, 0) for loose cloth; whatever is left rides on the body. */
function rigGLSL(r: TrooperRig): string {
  return `
attribute vec4 aSk; attribute float aWalk; attribute float aGait; attribute float aCripple; attribute vec4 aStep; uniform float uWalkU; uniform float uCripple; uniform float uCreT; uniform float uGone;
varying float vCripple;${STUMP}
mat3 tFrame(vec3 u, vec3 p) { u = normalize(u); vec3 y = normalize(p - u * dot(u, p)); return mat3(u, y, cross(u, y)); }
vec3 tRotY(vec3 v, float a) { float s = sin(a), c = cos(a); return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
vec3 tRotZ(vec3 v, float a) { float s = sin(a), c = cos(a); return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }
vec3 bofRig(vec3 p, float isP) {
  vec4 sk = aSk; float gone = floor(aCripple * 0.5 + 0.01) + uGone; vCripple = max(aCripple - 2.0 * floor(aCripple * 0.5 + 0.01), uCripple) * step(0.5, abs(sk.w)) * step(abs(sk.w), 1.5);
  if (gone > 0.5 && abs(sk.w) > 0.5) { // t293: an arm or a leg shot off
    bool rt = sk.w > 0.0, leg = abs(sk.w) < 1.5; if (limbGone(leg ? (rt ? 5.0 : 4.0) : rt ? 3.0 : 2.0, gone) && (leg ? sk.x + sk.y + sk.z > 0.5 : sk.x > 0.35)) { float off = leg ? step(0.4, sk.y + sk.z) : step(0.4, sk.y);
      vec3 q = leg ? stump(p, rt ? ${v3(r.H[0])} : ${v3(r.H[1])}, rt ? ${v3(r.K[0])} : ${v3(r.K[1])}, isP, off) : ${r.arm ? `stump(p, rt ? ${v3(r.arm.S[0])} : ${v3(r.arm.S[1])}, rt ? ${v3(r.arm.E[0])} : ${v3(r.arm.E[1])}, isP, off)` : 'p'}; if (off > 0.5) { p = q; sk.y = 0.0; if (leg) { sk.x = 1.0; sk.z = 0.0; } vCripple = 2.0; } }
  }
  float cyc = (uWalkU + aWalk) / 6.2831853, g = aGait, cr = max(aCripple - 2.0 * floor(aCripple * 0.5 + 0.01), uCripple), side = sk.w, D = aStep.y > 0.01 ? aStep.y : ${fl(STRIDE)}, st = clamp(${fl(REACH)} / D, 0.19, 0.6), run = clamp((0.6 - st) / 0.3, 0.0, 1.0), T = aStep.x * g; vec2 sl = tRotY(vec3(aStep.z, 0.0, aStep.w - 1.0), T).xz; // (the slope as the turned legs see it)
  vec3 sway = vec3(0.0, (${fl(-r.drop)} - 0.05 * run + mix(0.026, -0.035, run) * cos((cyc - st * 0.5) * 12.5663706)) * g - 0.12 * cr - mix(max(0.0, max(-dot(sl, ${v3(r.A[0])}.xz), -dot(sl, ${v3(r.A[1])}.xz))), 0.25 * abs(sl.x) + 0.1 * abs(sl.y), g), 0.022 * cos((cyc - st * 0.5) * 6.2831853) * g);
  float swing = cos(cyc * 6.2831853) * g, hipY = ${fl(r.H[0][1])};
  // body: hips turn with the leading leg, shoulders against it, a slight lean into the walk
  float yb = position.y, up = smoothstep(hipY, hipY + 0.42, yb);
  if (abs(side) < 0.5) up = max(up, smoothstep(0.24, 0.34, length(position.xz - vec2(${fl(r.H[0][0])}, 0.0))) * smoothstep(hipY - 0.02, hipY + 0.06, yb)); // rifle and elbows hang from the shoulders, not the waist
  vec3 b = p - isP * vec3(0.0, hipY, 0.0); b = tRotY(b, mix(0.07, ${fl(-r.twist)}, up) * swing); b = tRotZ(b, -(${fl(r.lean)} + 0.1 * run + 0.25 * aStep.z) * g * up); b += isP * (vec3(0.0, hipY, 0.0) + sway); vec3 legB = b; b = tRotY(b, -T * (1.0 - up));
  if (abs(side) < 0.5) { b.xy += isP * sk.x * g * vec2(-0.1 - 0.4 * run, 0.05 + 0.2 * run) * (1.0 + 0.12 * sin(cyc * 12.5663706 + position.z * 5.0)); return b; } // capes stream back, clear of the heels
${r.arm ? `  if (abs(side) > 1.5) {
    bool R = side > 0.0; vec3 S = R ? ${v3(r.arm.S[0])} : ${v3(r.arm.S[1])}, E = R ? ${v3(r.arm.E[0])} : ${v3(r.arm.E[1])}; float bind = R ? ${fl(r.arm.a[0])} : ${fl(r.arm.a[1])}, a = (R ? -0.5 : 0.5) * (1.0 + 0.5 * run) * swing, hit = 1.0 - aAtk.w; // t257: hit = arms brought up by an attack, one a little behind the other
    vec3 f = tRotZ(p - E * isP, (0.18 + 0.7 * run + 0.4 * max(0.0, a)) * g + 0.35 * max(0.0, hit) * (1.0 - 0.5 * hit)) + E * isP; vec3 q = mix(p, f, sk.y); q = tRotZ(q - S * isP, (a * (1.0 - min(1.0, abs(hit))) - bind * max(g, min(1.0, abs(hit))) + hit * (R ? 1.45 : 1.15)) * sk.x) + S * isP; return q + b - p; }
` : ''}  bool R = side > 0.0; float sd = R ? 1.0 : -1.0, t = fract(cyc + (R ? 0.0 : 0.5));
  vec3 H0 = R ? ${v3(r.H[0])} : ${v3(r.H[1])}, K0 = R ? ${v3(r.K[0])} : ${v3(r.K[1])}, A0 = R ? ${v3(r.A[0])} : ${v3(r.A[1])}, fd0 = R ? ${v3(r.fd[0])} : ${v3(r.fd[1])}, fu0 = R ? ${v3(r.fu[0])} : ${v3(r.fu[1])};
  float e = D * st * 0.5, x, pit, lift = 0.0, hs = ${fl(STRIKE)} * (1.0 - run * 0.7);
  if (t < st) { x = e - D * t; pit = hs * (1.0 - smoothstep(0.0, 0.15 * st, t)) + ${fl(TOE_OFF)} * smoothstep(0.5 * st, st, t); }
  else { float u = (t - st) / (1.0 - st), w = u - run * 0.1 * sin(3.14159265 * u), m = -min(D * (1.0 - st), 0.8), u2 = w * w, u3 = u2 * w; x = -e * (2.0 * u3 - 3.0 * u2 + 1.0) + m * (u3 - 2.0 * u2 + w) + e * (3.0 * u2 - 2.0 * u3) + m * (u3 - u2); pit = mix(${fl(TOE_OFF)}, hs, smoothstep(0.08, 0.85, u)); lift = (0.09 + 0.17 * run) * sin(3.14159265 * pow(u, 0.85 - 0.1 * run)); }
  float px = pit < 0.0 ? ${fl(r.ball)} : ${fl(-r.heel)}, cp = cos(pit), sp = sin(pit);
  vec3 H = H0 + sway + vec3(0.03 * sd * swing, 0.0, 0.0), A = mix(A0, vec3(H0.x + x - ${fl(BACK)} + px - px * cp - ${fl(r.ha)} * sp, ${fl(r.ha)} * cp - px * sp + lift, H0.z * 0.8), g); A.y += dot(sl, A.xz);
  float l1 = distance(H0, K0), l2 = distance(K0, A0), d = min(distance(A, H), (l1 + l2) * 0.998); vec3 u = normalize(A - H); A = H + u * d;
  vec3 u0 = normalize(A0 - H0), kp = K0 - H0; kp = normalize(kp - u0 * dot(kp, u0)); kp = mix(kp, vec3(1.0, 0.0, 0.1 * sd), g); kp = normalize(kp - u * dot(kp, u));
  float c = (l1 * l1 - l2 * l2 + d * d) / (2.0 * d); vec3 K = H + u * c + kp * sqrt(max(0.0, l1 * l1 - c * c));
  vec3 pole0 = normalize(vec3(fd0.x, 0.0, fd0.z)), head = normalize(vec3(1.0, 0.0, 0.14 * sd)), pole = normalize(mix(pole0, head, g)), fd = normalize(mix(fd0, vec3(head.x * cp, sp, head.z * cp), g));
  vec3 fu = mix(fu0, vec3(-head.x * sp, cp, -head.z * sp), g);
  fd = normalize(fd + vec3(0.0, dot(sl, fd.xz), 0.0)); fu -= vec3(sl.x, 0.0, sl.y); // the sole lies along the hill
  vec3 o = legB * max(0.0, 1.0 - sk.x - sk.y - sk.z);
  o += sk.x * (tFrame(K - H, pole) * ((p - H0 * isP) * tFrame(K0 - H0, pole0)) + H * isP);
  o += sk.y * (tFrame(A - K, pole) * ((p - K0 * isP) * tFrame(A0 - K0, pole0)) + K * isP);
  o += sk.z * (tFrame(fd, fu) * ((p - A0 * isP) * tFrame(fd0, fu0)) + A * isP);
  return tRotY(o, -T * (1.0 - up * max(0.0, 1.0 - sk.x - sk.y - sk.z)));
}`;
}
const keys = new WeakMap<TrooperRig, string>(); let nk = 0;
const keyOf = (r: TrooperRig) => { let k = keys.get(r); if (!k) keys.set(r, k = `trooper${nk++}`); return k; };

export interface TrooperSkin { map: THREE.Texture; rig: TrooperRig; /** t252: folds, straps and buckles as a relief picture */ relief?: THREE.Texture; /** t253: roughness + metal and glow pictures: then nothing is guessed from the colours */ orm?: THREE.Texture; shine?: THREE.Texture; both?: boolean }
/** Lit, textured, walking. Saturated bright texels (visors, muzzles) glow a little. */
export function trooperMaterial(s: TrooperSkin, corpse = false, loose = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: s.map, roughness: 0.74, metalness: 0.08 }), u = { value: 0 }, cr = { value: 0 }; m.name = 'creature'; if (s.relief) m.normalMap = s.relief; if (s.orm) { m.roughness = m.metalness = 1; m.roughnessMap = m.metalnessMap = s.orm; } if (s.shine && !corpse) { m.emissiveMap = s.shine; m.emissive.set(0xffffff); m.emissiveIntensity = 1.5; } m.envMapIntensity = 0.8; if (loose || s.both) m.side = THREE.DoubleSide; // a torn-off piece is a shell: show its dark lining
  const bend = newBend(), gone = { value: 0 }, gore = { value: new THREE.Color(0x5a0d08) }; Object.assign(m.userData, { creature: { skin: s, corpse }, walkU: u, crippleU: cr, bend, goneU: gone, goreU: gore }); const glsl = BEND_GLSL + rigGLSL(s.rig);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uWalkU: u, uCripple: cr, uCreT: creatureTime, uGone: gone, uGore: gore, ...bendUniforms(bend) });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${glsl}\nvarying vec3 vObj;`).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = bofAtk(normalize(bofRig(objectNormal, 0.0)), position, 0.0);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;\ntransformed = bofAtk(bofRig(transformed, 1.0), position, 1.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCripple; varying vec3 vObj; uniform vec3 uGore;\nfloat tH(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\nfloat tN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(tH(i), tH(i + vec3(1,0,0)), f.x), mix(tH(i + vec3(0,1,0)), tH(i + vec3(1,1,0)), f.x), f.y), mix(mix(tH(i + vec3(0,0,1)), tH(i + vec3(1,0,1)), f.x), mix(tH(i + vec3(0,1,1)), tH(i + vec3(1,1,1)), f.x), f.y), f.z); }')
      .replace('#include <color_fragment>', `#include <color_fragment>
  { float near = 1.0 / (1.0 + dot(vViewPosition, vViewPosition) * 0.03); diffuseColor.rgb *= 1.0 + (tN(vObj * 90.0) * 0.6 + tN(vObj * 38.0) * 0.4 - 0.5) * 0.34 * near; } // cloth and paint grain up close
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.32, 0.2, 0.16), min(1.0, vCripple) * 0.85);
  ${GORE}
  ${loose ? 'if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.13, 0.085, 0.07);' : ''}
  ${corpse ? `{ float L = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, L * vec3(0.92, 1.0, 0.78), 0.72); float rot = smoothstep(0.55, 0.72, tN(vObj * 7.0 + 11.0)), bl = smoothstep(0.64, 0.76, tN(vObj * vec3(17.0, 7.0, 17.0) + 50.0) * 0.72 + tN(vObj * 43.0) * 0.28);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.05, 0.025), rot * 0.6); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.009, 0.007), bl * 0.85); }` : ''}`)
      .replace('#include <emissivemap_fragment>', corpse ? '' : s.orm ? '#include <emissivemap_fragment>' : '#include <emissivemap_fragment>\n  { vec3 q = diffuseColor.rgb; float hi = max(q.r, max(q.g, q.b)), lo = min(q.r, min(q.g, q.b)); totalEmissiveRadiance += q * smoothstep(0.86, 0.96, (hi - lo) / (hi + 1e-3)) * smoothstep(0.22, 0.5, hi) * 0.9; }');
  };
  m.customProgramCacheKey = () => keyOf(s.rig) + (s.relief ? 'r' : '') + (s.orm ? 'o' : '') + (s.shine ? 's' : '') + (corpse ? 'c' : '') + (loose ? 'l' : ''); return m;
}
/** Any walking material again (own uniforms), optionally as a corpse. `u` = material.userData.creature */
export const remakeCreature = (u: CreatureOpts & { skin?: TrooperSkin }, corpse?: boolean, loose = false): THREE.MeshStandardMaterial => (u.skin ? trooperMaterial(u.skin, corpse ?? u.corpse, loose) : creatureMaterial({ ...u, corpse: corpse ?? u.corpse }));
/** The shadow material that takes the same steps as this geometry. */
export const depthFor = (g: THREE.BufferGeometry, /** t257: its own copy, for bodies that attack */ bend?: Bend): THREE.Material => (g.userData.rig ? trooperDepth(g.userData.rig as TrooperRig, bend) : bend ? creatureDepth(bend) : (plainDepth ??= creatureDepth()));
let plainDepth: THREE.Material | null = null;
const depths = new Map<string, THREE.MeshDepthMaterial>();
export function trooperDepth(rig: TrooperRig, bend?: Bend): THREE.MeshDepthMaterial {
  const k = keyOf(rig); let m = bend ? undefined : depths.get(k); if (m) return m; m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); const z = { value: 0 }, glsl = BEND_GLSL + rigGLSL(rig), b = bend ?? newBend();
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uWalkU: z, uCripple: z, uCreT: creatureTime, uGone: z, ...bendUniforms(b) }); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${glsl}`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = bofAtk(bofRig(transformed, 1.0), position, 1.0);'); };
  m.customProgramCacheKey = () => k + '-depth'; if (!bend) depths.set(k, m); return m;
}
const pictures = (m: THREE.MeshStandardMaterial) => ({ relief: m.normalMap ?? undefined, orm: m.roughnessMap ?? undefined, shine: m.emissiveMap ?? undefined, both: m.side === THREE.DoubleSide });
/** Turn a loaded trooper GLB (meshes `near` and `lo`, rig in the extras) into the group the game instances. */
export function buildTrooper(scene: THREE.Object3D, lo: boolean): THREE.Group {
  const g = new THREE.Group(); let pick: THREE.Mesh | null = null, first: THREE.Mesh | null = null, rig: TrooperRig | undefined, map: THREE.Texture | null = null, mat: THREE.MeshStandardMaterial | null = null;
  scene.updateMatrixWorld(true); scene.traverse((o) => { rig ??= o.userData.rig as TrooperRig | undefined; const m = o as THREE.Mesh; if (!m.isMesh) return; first ??= m; mat ??= m.material as THREE.MeshStandardMaterial; map ??= mat.map; if ((m.name.startsWith('lo') || m.parent?.name.startsWith('lo')) === lo) pick ??= m; });
  const src = (pick ?? first) as THREE.Mesh | null; if (!src || !rig || !map) throw new Error('trooper GLB without mesh, rig or texture');
  (map as THREE.Texture).anisotropy = 4; const q = src.geometry, geo = new THREE.BufferGeometry(), n = q.getAttribute('position').count, F = THREE.Float32BufferAttribute;
  const plain = (name: string, size: number) => { const a = q.getAttribute(name), out = new Float32Array(n * size); for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k); return new F(out, size); }; // quantised in the file
  geo.setAttribute('position', plain('position', 3)); geo.setAttribute('normal', plain('normal', 3)); geo.setAttribute('uv', plain('uv', 2)); geo.setAttribute('aSk', plain('_ask', 4)); geo.setIndex(q.index); geo.applyMatrix4(src.matrixWorld);
  const w = geo.getAttribute('aSk'); for (let i = 0; i < n; i++) w.setW(i, Math.round(w.getW(i) * 2)); // stored halved: -1..1
  geo.userData.rig = rig; geo.computeBoundingBox(); geo.computeBoundingSphere(); const mesh = new THREE.Mesh(geo, trooperMaterial({ map, rig, ...(mat ? pictures(mat) : {}) })); mesh.name = 'creature'; g.add(mesh); g.userData.tris = (geo.index?.count ?? n) / 3; return g;
}
