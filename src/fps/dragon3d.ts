// t272: the black dragon in three dimensions. Two models from the owner's pictures (flying, landed), moved in the vertex shader: wings that beat
// with the tips trailing, a tail that sways, a neck that turns to its prey, a jaw that opens on a glowing throat. The membranes let the sun
// through (subsurface.ts). The same code paints its pictures for the map (art_src/topdown/dragon.html), so both views agree.
import * as THREE from 'three';
import { letLightThrough } from './subsurface';

/** Where things are on a model, in units (it is 1 high, nose toward +x, up = y, its right = +z). */
interface Joints { /** wing root: to the side, up; elbow: further out */ root: number; sy: number; elbow: number; /** the tail starts here */ tail: number; /** neck pivot, the way it runs, and where the turn is complete */ neck: [number, number]; dir: [number, number]; full: number; /** jaw hinge, the mouth's line (slope) */ hinge: [number, number]; slope: number; /** where the fire leaves */ mouth: [number, number]; eye: [number, number, number]; /** chest: its weak spot */ heart: [number, number] }
export const JOINTS: { fly: Joints; stand: Joints } = {
  fly: { root: 0.1, sy: 0.42, elbow: 0.42, tail: -0.12, neck: [0.42, 0.42], dir: [1, 0.05], full: 0.3, hinge: [0.675, 0.432], slope: 0.02, mouth: [0.82, 0.41], eye: [0.742, 0.476, 0.03], heart: [0.4, 0.235] },
  stand: { root: 0.12, sy: 0.5, elbow: 0.36, tail: -0.14, neck: [0.34, 0.45], dir: [0.55, 0.83], full: 0.28, hinge: [0.45, 0.662], slope: -0.24, mouth: [0.6, 0.6], eye: [0.532, 0.717, 0.03], heart: [0.455, 0.4] },
};
/** How it holds itself right now. Angles in radians. */
export interface DragonPose { /** 0 in the air .. 1 standing */ land: number; /** wings: up, and the tips against them */ flap: number; tip: number; /** counts up: the tail's sway */ tail: number; sway: number; /** the neck: to its right, up */ yaw: number; pitch: number; /** 0..1 open */ jaw: number; /** 0..1 fire in the throat */ fire: number }
export const REST: DragonPose = { land: 0, flap: 0, tip: 0, tail: 0, sway: 1, yaw: 0, pitch: 0, jaw: 0, fire: 0 };
/** One wing beat: `u` counts whole beats; the tips lag behind, the way down is faster than the way up. `amp` 0 = gliding. */
export function beat(u: number, amp = 1): { flap: number; tip: number; lift: number } {
  const p = ((u % 1) + 1) % 1, q = p < 0.42 ? (p / 0.42) * 0.5 : 0.5 + ((p - 0.42) / 0.58) * 0.5, a = q * Math.PI * 2, c = Math.cos(a), l = Math.cos(a - 1.05);
  return { flap: amp * (c * 0.66 - 0.36) - (1 - amp) * 0.42, tip: amp * (l - c) * 0.5 - (1 - amp) * 0.08, lift: -Math.sin(a) * amp };
}

const GLSL = /* glsl */`
uniform vec4 uWing; uniform vec4 uNeck; uniform vec4 uTail; varying float vThroat; varying float vGap; varying float vSpan;
mat2 dRot( float a ) { float c = cos( a ), s = sin( a ); return mat2( c, s, - s, c ); }
void dragonPose( inout vec3 p, inout vec3 n ) {
  float sd = p.z < 0. ? - 1. : 1., s = abs( p.z ) - D_ROOT; vThroat = 0.; vSpan = s;
  { vec2 h = p.xy - D_HINGE; float below = D_SLOPE * h.x - h.y, w = smoothstep( - .004, .012, below ) * smoothstep( 0., .03, h.x ) * ( 1. - smoothstep( .06, .09, abs( p.z ) ) );
    vGap = smoothstep( .016, .0, abs( below - .004 ) ) * uNeck.z * smoothstep( - .01, .02, h.x ); vThroat = vGap * smoothstep( .15, .02, h.x );
    mat2 r = dRot( - uNeck.z * D_JAW * w ); p.xy = D_HINGE + r * h; n.xy = r * n.xy; }
  { vec2 h = p.xy - D_NECK; float w = smoothstep( 0., D_FULL, dot( h, D_DIR ) ) * ( 1. - smoothstep( .11, .16, abs( p.z ) ) );
    mat2 r = dRot( uNeck.y * w ); h = r * h; n.xy = r * n.xy; mat2 q = dRot( uNeck.x * w ); vec2 f = q * vec2( h.x, p.z ); p = vec3( D_NECK.x + f.x, D_NECK.y + h.y, f.y ); n.xz = q * n.xz; }
  if ( s > 0. ) { vec2 v = vec2( s, p.y - D_SY ), m = vec2( n.z * sd, n.y ); float e = D_ELBOW - D_ROOT; vec2 o = vec2( e, D_SY * .55 ); mat2 r = dRot( uWing.y * smoothstep( e - .14, e + .2, s ) ); v = o + r * ( v - o ); m = r * m;
    r = dRot( uWing.x * smoothstep( 0., .09, s ) ); v = r * v; m = r * m; p.z = sd * ( v.x + D_ROOT ); p.y = D_SY + v.y; n.z = m.x * sd; n.y = m.y; }
  { float k = max( 0., D_TAIL - p.x ) * ( 1. - smoothstep( .16, .3, abs( p.z ) ) * step( 0., p.y - .3 ) ); p.z += sin( uTail.x - k * 4.5 ) * k * k * .42 * uTail.y; p.y += sin( uTail.x * .7 - k * 3.5 + 1. ) * k * k * .16 * uTail.y; }
}
`;
const num = (x: number) => x.toFixed(4), v2 = (a: [number, number]) => `vec2( ${num(a[0])}, ${num(a[1])} )`;
function defs(J: Joints) { const L = Math.hypot(...J.dir); return { D_ROOT: num(J.root), D_SY: num(J.sy), D_ELBOW: num(J.elbow), D_TAIL: `( ${num(J.tail)} )`, D_NECK: v2(J.neck), D_DIR: v2([J.dir[0] / L, J.dir[1] / L]), D_FULL: num(J.full), D_HINGE: v2(J.hinge), D_SLOPE: `( ${num(J.slope)} )`, D_JAW: num(JAW) }; }
/** rad its jaw drops, wide open */
const JAW = 0.5;
interface DragonU { uWing: { value: THREE.Vector4 }; uNeck: { value: THREE.Vector4 }; uTail: { value: THREE.Vector4 }; uShow: { value: number }; uSkin: { value: THREE.Vector3 }; uMemb: { value: THREE.Vector4 } }

function dress(src: THREE.MeshStandardMaterial, J: Joints, u: DragonU): THREE.MeshStandardMaterial {
  const m = src.clone(); m.defines = { ...m.defines, ...defs(J) }; m.name = 'dragon'; m.envMapIntensity = 0.95; m.customProgramCacheKey = () => 'dragon';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u); sh.vertexShader = GLSL + sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 dP = position; dragonPose( dP, objectNormal );').replace('#include <begin_vertex>', 'vec3 transformed = dP;');
    sh.fragmentShader = 'varying float vThroat; varying float vGap; varying float vSpan; uniform vec4 uNeck; uniform float uShow; uniform vec3 uSkin; uniform vec4 uMemb; float dRed = 0.;\nfloat dNoise( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( .06711056, .00583715 ) ) ) ); }\n' + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif ( uShow < .999 && dNoise( gl_FragCoord.xy ) > uShow ) discard;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
diffuseColor.rgb *= 1. - .9 * saturate( vGap * 1.6 );
dRed = smoothstep( .3, .75, ( diffuseColor.r - max( diffuseColor.g, diffuseColor.b ) ) / max( diffuseColor.r, .02 ) ) * smoothstep( 0., .05, vSpan );
diffuseColor.rgb = mix( min( diffuseColor.rgb * uSkin, vec3( .85 ) ), mix( diffuseColor.rgb, uMemb.rgb * diffuseColor.r, uMemb.w ), dRed );
totalEmissiveRadiance += vec3( 1., .22, .03 ) * vThroat * vThroat * ( .35 + 5. * uNeck.w ) + diffuseColor.rgb * dRed * .16;`);
    letLightThrough(sh, { weight: 'dRed', tint: [3.4, 0.9, 0.4], own: true });
  }; return m;
}
function shadowOf(J: Joints, u: DragonU) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); d.defines = { ...d.defines, ...defs(J) }; d.customProgramCacheKey = () => 'dragonShadow';
  d.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.vertexShader = GLSL + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 dP = position, dN = vec3( 0., 1., 0. ); dragonPose( dP, dN ); vec3 transformed = dP;'); sh.fragmentShader = 'uniform float uShow;\n' + sh.fragmentShader.replace('void main() {', 'void main() { if ( uShow < .5 ) discard;'); }; return d;
}
/** The two files' meshes, positions in plain units. */
export interface DragonTpl { fly: { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }[]; stand: { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }[] }
export function partsOf(scene: THREE.Object3D): DragonTpl['fly'] {
  const out: DragonTpl['fly'] = []; scene.updateMatrixWorld(true);
  scene.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const g = new THREE.BufferGeometry(); if (m.geometry.index) g.setIndex(m.geometry.index);
    for (const [k, a] of Object.entries(m.geometry.attributes)) { const n = a.count, s = a.itemSize, f = new Float32Array(n * s); for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) f[i * s + c] = (a as THREE.BufferAttribute).getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(f, s)); }
    g.applyMatrix4(m.matrixWorld); g.computeBoundingSphere(); g.boundingSphere!.radius *= 1.35; out.push({ geo: g, mat: m.material as THREE.MeshStandardMaterial }); });
  return out;
}
const M1 = new THREE.Matrix4();
/** How far out the skin is at (x, y) on one side. */
function skin(parts: DragonTpl['fly'], x: number, y: number, side: number) { let z = 0.03, bd = 0.02; for (const p of parts) { const a = p.geo.getAttribute('position'); for (let i = 0; i < a.count; i++) { const d = Math.hypot(a.getX(i) - x, a.getY(i) - y) - Math.max(0, a.getZ(i) * side) * 0.12; if (a.getZ(i) * side > 0 && a.getZ(i) * side < 0.1 && d < bd) { bd = d; z = a.getZ(i) * side; } } } return z; }
/** A row of teeth on both sides of a jaw that runs along +x and narrows; `up` = the way they point. */
function teeth(len: number, n: number, up: number) {
  const pos: number[] = [], idx: number[] = []; for (const s of [1, -1]) for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = t * len, z = s * (0.03 - 0.017 * t * t), h = (i === n - 2 ? 0.03 : 0.013 + 0.008 * ((i * 7) % 3) / 2) * up, r = 0.0042, b = pos.length / 3;
    for (let q = 0; q < 5; q++) pos.push(x + Math.cos(q * 1.2566) * r, 0, z + Math.sin(q * 1.2566) * r); pos.push(x - 0.004, h, z * 0.94); for (let q = 0; q < 5; q++) idx.push(b + q, b + 5, b + ((q + 1) % 5)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** One dragon: put `root` where it is, give it a pose every frame. */
export class Dragon3d {
  readonly root = new THREE.Group(); private body = { fly: new THREE.Group(), stand: new THREE.Group() }; private heads: { k: 'fly' | 'stand'; head: THREE.Group; jaw: THREE.Group }[] = [];
  private u: { fly: DragonU; stand: DragonU }; private mats: THREE.Material[] = []; private geos: THREE.BufferGeometry[] = []; pose: DragonPose = { ...REST };
  /** `look`: other colours for its scales and wings (t274: the small ones) */
  constructor(tpl: DragonTpl, look?: { skin: number[]; wing: number[] }) {
    const mk = (): DragonU => ({ uWing: { value: new THREE.Vector4() }, uNeck: { value: new THREE.Vector4() }, uTail: { value: new THREE.Vector4() }, uShow: { value: 1 }, uSkin: { value: new THREE.Vector3(...(look?.skin ?? [1, 1, 1])) }, uMemb: { value: new THREE.Vector4(...(look?.wing ?? [0, 0, 0]), look ? 1 : 0) } }); this.u = { fly: mk(), stand: mk() };
    const eye = new THREE.SphereGeometry(0.0075, 8, 6), bone = new THREE.MeshStandardMaterial({ color: 0xd8c9a6, roughness: 0.45 }), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.16, 0.04) }); this.mats.push(glow, bone);
    for (const k of ['fly', 'stand'] as const) {
      if (!tpl[k].length) continue; const J = JOINTS[k], depth = shadowOf(J, this.u[k]); this.mats.push(depth);
      for (const p of tpl[k]) { const mat = dress(p.mat, J, this.u[k]), m = new THREE.Mesh(p.geo, mat); this.mats.push(mat); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = depth; this.body[k].add(m); }
      // what hangs on the skull: lit eyes, teeth above, teeth on the jaw
      const head = new THREE.Group(), jaw = new THREE.Group(), sl = Math.atan(J.slope), up = new THREE.Mesh(teeth(0.15, 7, -1), bone), low = new THREE.Mesh(teeth(0.13, 6, 1), bone); head.matrixAutoUpdate = false; head.add(jaw); up.position.set(J.hinge[0] - J.neck[0] + 0.015, J.hinge[1] - J.neck[1] + 0.008, 0); up.rotation.z = sl; low.rotation.z = sl; low.position.set(0.012, -0.012, 0); jaw.position.set(J.hinge[0] - J.neck[0], J.hinge[1] - J.neck[1], 0); head.add(up); jaw.add(low);
      for (const s of [1, -1]) { const e = new THREE.Mesh(eye, glow); e.position.set(J.eye[0] - J.neck[0], J.eye[1] - J.neck[1], (skin(tpl[k], J.eye[0], J.eye[1], s) - 0.004) * s); e.scale.set(1.5, 0.75, 1); e.rotation.z = -0.35; head.add(e); }
      this.body[k].add(head); this.heads.push({ k, head, jaw }); this.geos.push(eye, up.geometry, low.geometry);
      this.root.add(this.body[k]);
    }
    this.set(REST);
  }
  set(p: DragonPose) {
    this.pose = { ...p }; const l = Math.max(0, Math.min(1, p.land)); // one fades into the other halfway down
    const mix = Math.max(0, Math.min(1, (l - 0.35) / 0.3)); this.u.fly.uShow.value = 1 - mix; this.u.stand.uShow.value = mix >= 1 ? 1 : mix; this.body.fly.visible = mix < 1; this.body.stand.visible = mix > 0;
    for (const k of ['fly', 'stand'] as const) { const u = this.u[k]; u.uWing.value.set(p.flap, p.tip, 0, 0); u.uNeck.value.set(p.yaw, p.pitch, p.jaw, p.fire); u.uTail.value.set(p.tail, p.sway, 0, 0); }
    for (const h of this.heads) { const J = JOINTS[h.k]; h.head.matrix.makeTranslation(J.neck[0], J.neck[1], 0).multiply(M1.makeRotationY(-p.yaw)).multiply(M1.makeRotationZ(p.pitch)); h.jaw.rotation.z = -p.jaw * JAW; h.jaw.visible = p.jaw > 0.05; h.head.children[1].visible = p.jaw > 0.05; }
  }
  /** A point of the head, where the neck's turn carries it (the same sums as the shader's). */
  private turn(k: 'fly' | 'stand', v: THREE.Vector3): THREE.Vector3 {
    const J = JOINTS[k], L = Math.hypot(...J.dir), hx = v.x - J.neck[0], hy = v.y - J.neck[1], t = Math.max(0, Math.min(1, (hx * J.dir[0] + hy * J.dir[1]) / L / J.full)), w = t * t * (3 - 2 * t), a = this.pose.pitch * w, b = this.pose.yaw * w, x = hx * Math.cos(a) - hy * Math.sin(a), y = hx * Math.sin(a) + hy * Math.cos(a);
    return v.set(J.neck[0] + x * Math.cos(b) - v.z * Math.sin(b), J.neck[1] + y, x * Math.sin(b) + v.z * Math.cos(b));
  }
  private at(out: THREE.Vector3, k: 'fly' | 'stand', x: number, y: number) { this.turn(k, out.set(x, y, 0)); this.root.updateMatrixWorld(); return out.applyMatrix4(this.root.matrixWorld); }
  private get now() { return this.pose.land > 0.5 ? 'stand' as const : 'fly' as const; }
  /** In the world: where its fire leaves, and its weak spot. */
  mouth(out: THREE.Vector3) { const k = this.now; return this.at(out, k, ...JOINTS[k].mouth); }
  heart(out: THREE.Vector3) { const k = this.now; return this.at(out, k, ...JOINTS[k].heart); }
  tint(hex: number | null) { for (const m of this.mats) if (m.name === 'dragon' && m instanceof THREE.MeshStandardMaterial) m.color.setHex(hex ?? 0xffffff); }
  dispose() { for (const m of this.mats) m.dispose(); for (const g of this.geos) g.dispose(); this.root.removeFromParent(); }
}
