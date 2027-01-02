// t200: first-person weapons modelled in code (original designs, no downloads): carbine, marksman rifle and heavy rifle in gloved hands.
// Hard-surface parts are bevelled extrusions of real side profiles; the bevels are baked paler (vertex colours) so edges read as worn
// metal, and the whole gun merges into one mesh per material. Barrel along -Z, top +Y, origin at the top of the pistol grip.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assetUrl } from '../assetUrl';
import { handsReady } from './fpHands';
import { fitted, GunHands } from './gripHands';
import { CAMOS, RETICLES, type CamoId, type ReticleId } from '../data/looks';

export type FpGunKind = 'carbine' | 'marksman' | 'heavy';
/** Weapon held on foot -> model (guns of the 2D troop / survival class). */
export const FP_GUN: Record<string, FpGunKind> = { marine: 'carbine', odst: 'carbine', sniper_monkey: 'marksman', spartan: 'heavy', super_monkey: 'heavy' };
export type V2 = [number, number]; export type V3 = [number, number, number];
export type Mat = 'steel' | 'poly' | 'tan' | 'dark' | 'bright' | 'glove' | 'pad' | 'cloth' | 'glass' | 'glow' | 'holo' | 'wood' | 'brass';

/** What a gun looks like beyond its model: colour of the lit parts and reticle, shape on the glass, paint. */
export interface GunLook { sleeve?: number; glow?: number; reticle?: ReticleId; camo?: CamoId }

/** The sight's window: coated glass (a faint tint, a slanting sheen, a darker rim) with the reticle glowing on it. Its uv is metres from the aiming point. */
function holo(glow: number, kind: number): THREE.Material {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { uCol: { value: new THREE.Color(glow) }, uKind: { value: kind } },
    vertexShader: 'attribute vec3 color; varying vec2 vP; varying vec2 vS; void main(){ vP = uv; vS = color.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uCol; uniform float uKind; varying vec2 vP; varying vec2 vS;
      float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
      void main(){
        vec2 p = vP * 1000.0; float px = max(fwidth(p.x), fwidth(p.y)), r = length(p), d = 1e3; // millimetres on the glass
        float dotD = r - 0.62;
        if (uKind < 0.5) { d = min(dotD, abs(r - 5.2) - 0.24); vec2 q = abs(p); d = min(d, min(max(q.x - 0.24, abs(q.y - 6.2) - 0.95), max(q.y - 0.24, abs(q.x - 6.2) - 0.95))); }
        else if (uKind < 1.5) d = r - 0.85;
        else if (uKind < 2.5) { vec2 q = abs(p); d = min(r - 0.4, min(max(q.x - 0.22, abs(q.y - 3.6) - 1.9), max(q.y - 0.22, abs(q.x - 3.6) - 1.9))); }
        else if (uKind < 3.5) { vec2 q = vec2(abs(p.x), p.y); d = min(seg(q, vec2(0.0), vec2(2.7, -3.1)) - 0.36, max(q.x - 0.2, abs(q.y + 6.0) - 1.1)); }
        else { d = min(dotD, max(abs(r - 4.7) - 0.34, 1.6 - abs(p.x) + min(p.y, 0.0) * 8.0)); d = min(d, max(abs(r - 4.7) - 0.34, -p.y)); }
        float on = 1.0 - smoothstep(-px * 0.5, px * 0.8, d), halo = exp(-max(d, 0.0) * 1.5) * 0.3;
        vec2 e = min(vS, 1.0 - vS); float rim = 1.0 - smoothstep(0.0, 0.16, min(e.x, e.y));
        float sheen = smoothstep(0.10, 0.0, abs(vS.x * 0.55 + vS.y - 1.12)) * 0.11 + smoothstep(0.035, 0.0, abs(vS.x * 0.55 + vS.y - 0.93)) * 0.07;
        vec3 glass = mix(vec3(0.16, 0.42, 0.46), vec3(0.36, 0.20, 0.42), vS.y); float a = 0.075 + rim * 0.16 + sheen, k = clamp(on + halo, 0.0, 1.0);
        vec3 c = mix(mix(glass, vec3(0.85, 0.95, 1.0), clamp(sheen * 5.0, 0.0, 1.0)), mix(uCol, vec3(1.0), on * 0.35), k);
        gl_FragColor = vec4(c, clamp(a + k, 0.0, 1.0));
        #include <colorspace_fragment>
      }`,
  });
}

const TL = new THREE.TextureLoader(), texs = new Map<string, THREE.Texture>();
function tex(n: string, rep: number, srgb = false) {
  const k = n + rep; let t = texs.get(k); if (t) return t;
  t = TL.load(assetUrl(`assets/tex/${n}.webp`)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  texs.set(k, t); return t;
}
function material(m: Mat, sleeve: number, glow: number, reticle = 0): THREE.Material {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const n = (v: number) => new THREE.Vector2(v, v);
  switch (m) {
    case 'steel': return std({ color: 0x37352f, metalness: 0.62, roughness: 0.56, normalMap: tex('iron_n', 5), normalScale: n(0.16) });
    case 'bright': return std({ color: 0x9a9da0, metalness: 0.95, roughness: 0.28 });
    case 'poly': return std({ color: 0x23231f, metalness: 0.0, roughness: 0.66, normalMap: tex('leather_n', 9), normalScale: n(0.22) });
    case 'tan': return std({ color: 0x8b7450, metalness: 0.0, roughness: 0.68, normalMap: tex('leather_n', 9), normalScale: n(0.2) });
    case 'dark': return std({ color: 0x0b0c0d, metalness: 0.2, roughness: 0.8 });
    case 'glove': return std({ color: 0x4b4a3f, metalness: 0, roughness: 0.88, normalMap: tex('leather_n', 14), normalScale: n(0.5) });
    case 'pad': return std({ color: 0x17181a, metalness: 0, roughness: 0.6 });
    case 'cloth': return std({ color: sleeve, metalness: 0, roughness: 1, normalMap: tex('fabric_n', 5), normalScale: n(0.6) });
    case 'glass': return new THREE.MeshStandardMaterial({ color: 0x27404a, metalness: 0.9, roughness: 0.06, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide });
    case 'wood': return std({ color: 0x6b4426, metalness: 0, roughness: 0.55, map: tex('wood', 5, true), normalMap: tex('wood_n', 5), normalScale: n(0.25) }); // t221: stocks and bows
    case 'brass': return std({ color: 0xb98a3c, metalness: 0.9, roughness: 0.32 });
    case 'holo': return holo(glow, reticle);
    case 'glow': return new THREE.MeshBasicMaterial({ color: glow, toneMapped: false, vertexColors: true });
  }
}

/** t212: a paint (data/looks.ts) over the gun's body and furniture, drawn in code in the gun's own space. */
function paint(g: THREE.Group, id?: CamoId) {
  const C = id && id !== 'none' ? CAMOS[id] : null; if (!C) return;
  for (const n of ['steel', 'poly', 'tan']) {
    const mesh = g.getObjectByName('fpgun_' + n) as THREE.Mesh | undefined; if (!mesh) continue; const m = mesh.material as THREE.MeshStandardMaterial;
    m.color.set(0xffffff); if (C.metal != null) m.metalness = C.metal; else if (n === 'steel') m.metalness = 0.25; if (C.rough != null) m.roughness = C.rough;
    const u = { cA: { value: new THREE.Color(C.c[0]) }, cB: { value: new THREE.Color(C.c[1]) }, cC: { value: new THREE.Color(C.c[2]) } };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGun;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGun = position;');
      const S = C.scale.toFixed(1), pat = C.kind === 'hex' ? `vec2 h = q.zy * vec2(1.0, 1.1547); float row = floor(h.y); vec2 f = vec2(fract(h.x + 0.5 * mod(row, 2.0)) - 0.5, fract(h.y) - 0.5); f = abs(f); float e = max(f.x, f.x * 0.5 + f.y * 0.866); vec3 cc = mix(mix(cC, cA, smoothstep(0.0, 0.38, e)), cB, smoothstep(0.40, 0.45, e));`
        : C.kind === 'stripe' ? `vec2 w = floor(vec2(q.z + q.y, q.z - q.y)); float t = mod(w.x + w.y, 2.0); vec3 cc = mix(cA, mix(cB, cC, 0.5 + 0.5 * sin((q.z + q.y) * 3.14)), t);`
        : C.kind === 'solid' ? `float t = 0.5 + 0.5 * sin(q.z * 1.7 + sin(q.y * 2.3) * 1.4); float en = smoothstep(0.93, 0.99, sin(q.z * 0.9 + 1.8 * sin(q.y * 1.1))); vec3 cc = mix(mix(cA, cC, t * 0.35), cB, en);`
        : `float v = gn(q) + 0.5 * gn(q * 2.1 + 7.0), v2 = gn(q * 1.25 + 31.0) + 0.5 * gn(q * 2.6 + 3.0); vec3 cc = cA; cc = mix(cc, cB, smoothstep(0.80, 0.83, v)); cc = mix(cc, cC, smoothstep(0.92, 0.95, v2));`;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vGun; uniform vec3 cA, cB, cC;
float gh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float gn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(gh(i), gh(i + vec3(1,0,0)), f.x), mix(gh(i + vec3(0,1,0)), gh(i + vec3(1,1,0)), f.x), f.y), mix(mix(gh(i + vec3(0,0,1)), gh(i + vec3(1,0,1)), f.x), mix(gh(i + vec3(0,1,1)), gh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n{ vec3 q = vGun * ${S}; ${pat} diffuseColor.rgb = cc * clamp(vColor * 0.95, 0.35, 1.5); }`);
    };
    m.customProgramCacheKey = () => 'gun_' + id;
  }
}

/** Collects parts per material, with baked shading in the vertex colours. */
export class Kit {
  parts = new Map<Mat, THREE.BufferGeometry[]>();
  add(m: Mat, g: THREE.BufferGeometry, wear = 1, shade = 1) {
    const q = g.index ? g.toNonIndexed() : g, n = q.attributes.normal, c = new Float32Array(n.count * 3);
    for (let i = 0; i < n.count; i++) { // faces that point along no axis are the bevels: paler, like finish worn off an edge
      const a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)), d = Math.abs(n.getZ(i)), hi = Math.max(a, b, d), edge = wear > 1 && hi < 0.9 ? 1 + (wear - 1) * 2.1 : 1;
      const under = 0.74 + 0.26 * Math.min(1, Math.max(0, n.getY(i) * 0.5 + 0.75)), v = edge * under * shade; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v;
    }
    q.setAttribute('color', new THREE.BufferAttribute(c, 3));
    if (!q.attributes.uv) q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.count * 2), 2));
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) q.deleteAttribute(k);
    (this.parts.get(m) ?? this.parts.set(m, []).get(m)!).push(q); return this;
  }
  /** Side profile [z, y] (metres) extruded across the gun, centred on x, with bevelled edges. */
  side(m: Mat, pts: V2[], w: number, o: { x?: number; bevel?: number; wear?: number; holes?: V2[][]; shade?: number } = {}) {
    const bv = Math.min(o.bevel ?? 0.0022, w * 0.45), s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y)));
    for (const h of o.holes ?? []) s.holes.push(new THREE.Path(h.map(([z, y]) => new THREE.Vector2(-z, y))));
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-4, w - bv * 2), bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 1, curveSegments: 6 });
    g.translate(0, 0, -(w - bv * 2) / 2).rotateY(Math.PI / 2).translate(o.x ?? 0, 0, 0); // shape x (= -z) ends up along -Z
    return this.add(m, g, o.wear ?? 1.7, o.shade);
  }
  box(m: Mat, w: number, h: number, d: number, x: number, y: number, z: number, o: { wear?: number; rx?: number; shade?: number } = {}) {
    const a = d / 2, b = h / 2, r = o.rx ?? 0, rot = (p: V2): V2 => [z + p[0] * Math.cos(r) + p[1] * Math.sin(r), y + p[1] * Math.cos(r) - p[0] * Math.sin(r)];
    return this.side(m, ([[-a, -b], [a, -b], [a, b], [-a, b]] as V2[]).map(rot), w, { x, bevel: Math.min(0.0016, w * 0.3, h * 0.3, d * 0.3), wear: o.wear, shade: o.shade });
  }
  /** Tube along Z from z0 (back) to z1 (front). */
  tube(m: Mat, r0: number, r1: number, z0: number, z1: number, y: number, x = 0, seg = 20, shade = 1) {
    return this.add(m, new THREE.CylinderGeometry(r1, r0, z0 - z1, seg).rotateX(-Math.PI / 2).translate(x, y, (z0 + z1) / 2), 1, shade);
  }
  ring(m: Mat, ro: number, ri: number, z0: number, z1: number, y: number, x = 0, seg = 24) {
    const pts = [new THREE.Vector2(ri, z1), new THREE.Vector2(ro, z1), new THREE.Vector2(ro, z0), new THREE.Vector2(ri, z0), new THREE.Vector2(ri, z1)];
    return this.add(m, new THREE.LatheGeometry(pts, seg).rotateX(Math.PI / 2).translate(x, y, 0).toNonIndexed(), 1);
  }
  pin(m: Mat, r: number, x0: number, x1: number, y: number, z: number, seg = 12) { return this.add(m, new THREE.CylinderGeometry(r, r, x1 - x0, seg).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, y, z)); }
  /** Picatinny rail: a base strip with a tooth every 10 mm. */
  rail(z0: number, z1: number, y: number, m: Mat = 'steel') {
    this.box(m, 0.0155, 0.004, z0 - z1, 0, y + 0.002, (z0 + z1) / 2);
    for (let z = z0 - 0.004; z > z1 + 0.003; z -= 0.0102) this.box(m, 0.021, 0.0048, 0.0054, 0, y + 0.006, z, { wear: 1.9 });
  }
  capsule(m: Mat, a: THREE.Vector3, b: THREE.Vector3, r: number, shade = 1, sx = 1) {
    const d = b.clone().sub(a), g = new THREE.CapsuleGeometry(r, Math.max(1e-4, d.length()), 3, 10); g.scale(sx, 1, 1);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); const c = a.clone().add(b).multiplyScalar(0.5); return this.add(m, g.translate(c.x, c.y, c.z), 1, shade);
  }
  /** `over`: this weapon's own finish for a material. */
  build(sleeve: number, glow: number, reticle = 0, over: Partial<Record<Mat, THREE.MeshStandardMaterialParameters>> = {}) {
    const out = new THREE.Group();
    for (const [m, gs] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(gs)!, material(m, sleeve, glow, reticle)); if (over[m]) (mesh.material as THREE.Material).setValues(over[m]!); mesh.name = 'fpgun_' + m; mesh.castShadow = mesh.receiveShadow = false; mesh.userData.lifted = true; // own finish: no self-glow
      if (m === 'glass' || m === 'holo') mesh.renderOrder = 4; out.add(mesh); for (const g of gs) g.dispose();
    }
    return out;
  }
}

const slot = (z: number, y: number, l: number, h: number): V2[] => { const r = h / 2, o: V2[] = []; for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * Math.PI; o.push([z + l / 2 - r + Math.cos(a) * r, y + Math.sin(a) * r]); } for (let i = 0; i <= 6; i++) { const a = Math.PI / 2 + (i / 6) * Math.PI; o.push([z - l / 2 + r + Math.cos(a) * r, y + Math.sin(a) * r]); } return o; };

/** Free-float handguard: slotted side plates and floor over a dark core, so you see into the slots. */
function handguard(k: Kit, m: Mat, z0: number, z1: number, y: number, h: number, w: number, slotL = 0.034) {
  const L = z0 - z1, n = Math.floor((L - 0.02) / (slotL + 0.012)), holes = (yy: number, hh: number) => Array.from({ length: n }, (_, i) => slot(z0 - L / 2 + ((i - (n - 1) / 2) * (slotL + 0.012)), yy, slotL, hh));
  const t = 0.0045, c = 0.009;
  for (const s of [-1, 1]) k.side(m, [[z0, y - h / 2 + c], [z1 + 0.012, y - h / 2 + c], [z1, y - h / 2 + c + 0.012], [z1, y + h / 2 - c], [z0, y + h / 2 - c]], t, { x: s * (w / 2 - t / 2), bevel: 0.0011, holes: holes(y, 0.0085) });
  for (const s of [-1, 1]) for (const v of [-1, 1]) { // chamfer plates between the sides and the top / floor
    const g = new THREE.BoxGeometry(c * 1.52, t, L - 0.004).rotateZ(-s * v * Math.PI / 4).translate(s * (w / 2 - c / 2 - 0.0006), y + v * (h / 2 - c / 2 - 0.0006), (z0 + z1) / 2); k.add(m, g, 1.35);
  }
  k.box(m, w - c * 2, t, L, 0, y + h / 2 - t / 2, (z0 + z1) / 2); k.box(m, w - c * 2, t, L - 0.012, 0, y - h / 2 + t / 2, (z0 + z1) / 2 + 0.006);
  k.tube('dark', w * 0.3, w * 0.3, z0, z1 + 0.004, y, 0, 14);
}

/** A gloved hand whose fingers wrap an axis (a grip, a handguard). Local frame: axis = Y, fingers sweep from angle a0 to a1 around it. flip = 1 builds a right hand; flip = -1 builds a left hand. */
export function wrapHand(k: Kit, o: { at: V3; axis: V3; from: V3; r: number; sweep: number; gap?: number; wrist: V3; elbow: V3; trigger?: V3; thumb: [number, number]; flip?: number; /** one-colour sleeve instead of the soldiers' camouflage */ plain?: boolean; /** support thumb lies forward along the side of the fore-end */ forwardThumb?: boolean }) {
  const V = (p: V3) => new THREE.Vector3(...p), ax = V(o.axis).normalize(), at = V(o.at), u = V(o.from).addScaledVector(ax, -V(o.from).dot(ax)).normalize(), v = new THREE.Vector3().crossVectors(ax, u).multiplyScalar(o.flip ?? 1);
  const P = (t: number, h: number, r: number) => at.clone().addScaledVector(ax, h).addScaledVector(u, Math.cos(t) * r).addScaledVector(v, Math.sin(t) * r);
  const gap = o.gap ?? 0.0195, wrist = V(o.wrist);
  for (let i = 0; i < 4; i++) {
    const h = (1.5 - i) * gap, fr = [0.0098, 0.0104, 0.01, 0.0088][i], reach = [0.94, 1, 0.97, 0.86][i], kn = P(-0.12, h, o.r + 0.013);
    let p = kn;
    if (i === 0 && o.trigger) { // index finger along the receiver / on the trigger
      const t = V(o.trigger), mid = kn.clone().lerp(t, 0.55).addScaledVector(u, 0.006); k.capsule('glove', kn, mid, fr * 1.04); k.capsule('glove', mid, t, fr * 0.94);
    } else for (let j = 1; j <= 3; j++) { const t = -0.12 + (o.sweep * reach * j) / 3, q = P(t, h, o.r + 0.0085 - j * 0.0007); k.capsule('glove', p, q, fr * (1.05 - j * 0.05), 1 - j * 0.03); p = q; }
    const back = kn.clone().lerp(wrist, 0.9).addScaledVector(ax, h * 0.25); k.capsule('glove', kn, back, 0.0128, 1, 1.05); // back of the hand
    const d = back.clone().sub(kn).normalize(); k.capsule('pad', kn.clone().addScaledVector(u, 0.0062).addScaledVector(d, -0.004), kn.clone().addScaledVector(u, 0.0068).addScaledVector(d, 0.013), 0.0082); // knuckle guard
  }
  const pc = P(-0.9, 0, o.r + 0.004); k.capsule('glove', pc.clone().addScaledVector(ax, 0.02), pc.clone().addScaledVector(ax, -0.022), 0.0185); k.capsule('glove', pc, wrist, 0.021);
  if (o.forwardThumb) {
    const base = P(-0.65, -0.3 * gap, o.r + 0.014), t0 = P(-1.05, 0.65 * gap, o.r + 0.012), t1 = P(o.thumb[0], 1.8 * gap, o.r + 0.009), t2 = P(o.thumb[1], 2.85 * gap, o.r + 0.008);
    k.capsule('glove', base, t0, 0.0145); k.capsule('glove', t0, t1, 0.0125); k.capsule('glove', t1, t2, 0.0108);
  } else {
    const t0 = P(o.thumb[0] * 0.45, 1.3 * gap, o.r + 0.012), t1 = P(o.thumb[0], 1.75 * gap, o.r + 0.0095), t2 = P(o.thumb[1], 1.95 * gap, o.r + 0.0085);
    k.capsule('glove', wrist.clone().lerp(t0, 0.5), t0, 0.0145); k.capsule('glove', t0, t1, 0.0125); k.capsule('glove', t1, t2, 0.0108);
  }
  forearm(k, o.wrist, o.elbow, o.plain);
}
/** Wrist cuff with a strap, then a folded sleeve down to the elbow. `bare`: an arm with nothing on, in the sleeve's colour. */
export function forearm(k: Kit, from: V3, elbow: V3, plain = false, bare = false) {
  const wrist = new THREE.Vector3(...from), el = new THREE.Vector3(...elbow), dir = el.clone().sub(wrist).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), L = wrist.distanceTo(el);
  const lathe = (m: Mat, prof: V2[], folds = 0) => { const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 28), a = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), t = Math.atan2(z, x), f = 1 + folds * (Math.sin(y * 95 + Math.sin(t * 2 + y * 20) * 1.7) * 0.6 + Math.sin(t * 3 + y * 46) * 0.4); a.setXYZ(i, x * f * 1.07, y, z * f * 0.95); }
    const dye = folds ? Array.from({ length: a.count }, (_, i) => { // soft camouflage blotches, darker in the folds
      const x = a.getX(i) * 40, y = a.getY(i) * 26, z = a.getZ(i) * 40, v = Math.sin(x + Math.sin(y * 1.3 + z)) + Math.sin(y * 1.7 + z * 0.8 + 2) + 0.6 * Math.sin(z * 1.9 - y * 0.6);
      return (plain ? 0.95 : v > 0.75 ? 0.42 : v < -0.7 ? 1.25 : 0.8) * (0.86 + 0.14 * Math.sin(a.getY(i) * 95)); }) : null, ix = g.index;
    g.computeVertexNormals(); k.add(m, g.applyQuaternion(q).translate(wrist.x, wrist.y, wrist.z), 1);
    if (dye && ix) { const c = k.parts.get(m)!.slice(-1)[0].attributes.color as THREE.BufferAttribute; for (let i = 0; i < c.count; i++) { const v = c.getX(i) * dye[ix.getX(i)]; c.setXYZ(i, v, v, v); } } };
  if (bare) { const a: V2[] = [[0.001, 0.0], [0.022, 0.002], [0.0285, 0.012], [0.0318, 0.024], [0.0345, 0.042]]; for (let i = 1; i <= 26; i++) { const t = i / 26; a.push([0.0345 + 0.0175 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5), 0.042 + t * (L - 0.042)]); } lathe('cloth', a, 0.01); return; }
  lathe('glove', [[0.001, -0.012], [0.024, -0.01], [0.0275, 0.004], [0.0285, 0.03], [0.031, 0.05], [0.029, 0.054]]);
  lathe('pad', [[0.0282, 0.012], [0.0302, 0.013], [0.0306, 0.027], [0.0287, 0.028]]);
  const sl: V2[] = [[0.0285, 0.043], [0.034, 0.041], [0.0365, 0.046], [0.0365, 0.06], [0.0345, 0.064]]; for (let i = 0; i <= 44; i++) { const t = i / 44; sl.push([0.035 + 0.019 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5), 0.066 + t * (L - 0.066)]); }
  lathe('cloth', sl, 0.06);
}

export interface FpGun { group: THREE.Group; mag?: THREE.Group; /** jointed hands, when they could be loaded */ hands?: GunHands; muzzle: THREE.Vector3; /** height of the sight line above the origin */ sight: number; base: V3; phoneBase: V3; /** where it sits while aiming, if not with a sight at the eye */ aim?: V3; /** where the flashlight is clamped on, if not over the barrel */ torch?: V3 }

/** `bare`: without the hands modelled here (fpHands.ts puts its own on). The magazine is a group of its own, so a hand can take it out. */
export function fpGun(kind: FpGunKind, o: GunLook = {}, bare = handsReady()): FpGun {
  const k = new Kit(), mz = new Kit(), hv = kind === 'heavy', mk = kind === 'marksman', body: Mat = mk ? 'tan' : 'poly', W = hv ? 0.046 : 0.036, B = 0.03; // B = bore height
  const front = hv ? -0.33 : mk ? -0.42 : -0.34, muzzle = hv ? -0.47 : mk ? -0.66 : -0.475;
  // receivers
  k.side('steel', [[0.085, 0.012], [-0.115, 0.012], [-0.115, 0.05], [-0.1, 0.054], [0.078, 0.054], [0.085, 0.048]], W);
  k.side('steel', [[0.085, 0.013], [0.085, -0.004], [0.05, -0.012], [-0.012, -0.012], [-0.022, -0.02], [-0.026, -0.052], [-0.094, -0.058], [-0.1, -0.02], [-0.114, 0.0], [-0.114, 0.013]], W * 0.92, { shade: 0.86 });
  k.box('steel', W + 0.0045, 0.006, 0.17, 0, 0.0125, -0.012, { shade: 0.7 });
  for (const [z, y, r] of [[0.062, 0.003, 0.0042], [-0.1, 0.003, 0.0042], [0.012, -0.003, 0.003], [-0.012, 0.001, 0.003]]) k.pin('bright', r, -W / 2 - 0.0008, W / 2 + 0.0008, y, z);
  k.side('dark', slot(-0.045, 0.034, 0.062, 0.019), 0.0012, { x: W / 2 + 0.0004, bevel: 0.0003 }); k.side('bright', slot(-0.043, 0.034, 0.054, 0.012), 0.0016, { x: W / 2 + 0.0006, bevel: 0.0004 }); // ejection port + bolt
  k.box('steel', 0.004, 0.026, 0.006, W / 2 + 0.002, 0.034, -0.008, { wear: 2 }); // case deflector
  k.pin('steel', 0.0062, -W / 2 - 0.005, -W / 2, -0.001, 0.03); k.box('bright', 0.003, 0.0055, 0.019, -W / 2 - 0.006, 0.0015, 0.024, { rx: 0.5 }); // safety lever
  k.box('steel', 0.004, 0.014, 0.012, -W / 2 - 0.002, 0.0, -0.07); k.box('steel', 0.0035, 0.024, 0.008, -W / 2 - 0.002, 0.003, -0.036); // bolt catch, mag release fence
  k.box('steel', 0.05, 0.007, 0.012, 0, 0.049, 0.09, { wear: 2 }); k.box('steel', 0.012, 0.0065, 0.03, 0, 0.0485, 0.08); // charging handle
  for (let i = 0; i < 6; i++) k.box('dark', 0.0012, 0.026, 0.0028, -W / 2 - 0.0002, 0.036, 0.06 - i * 0.0062, { wear: 1, shade: 1.6 }); // cocking serrations
  // trigger group
  { const g = new THREE.TorusGeometry(0.02, 0.0024, 6, 18, Math.PI).rotateX(Math.PI).rotateY(Math.PI / 2).scale(2.2, 1.15, 1.25).translate(0, -0.011, 0.0); k.add('steel', g); }
  k.side('bright', [[0.004, -0.01], [0.0, -0.01], [-0.004, -0.02], [-0.001, -0.029], [0.002, -0.028], [0.0, -0.019]], 0.006, { bevel: 0.001 });
  // pistol grip, stippled panel
  const gx = 0.03; k.side(body === 'tan' ? 'tan' : 'poly', [[gx - 0.006, -0.008], [gx + 0.032, -0.006], [gx + 0.04, -0.016], [gx + 0.042, -0.05], [gx + 0.058, -0.104], [gx + 0.052, -0.112], [gx + 0.02, -0.114], [gx + 0.014, -0.106], [gx + 0.006, -0.06], [gx - 0.004, -0.03]], 0.031, { bevel: 0.0075, wear: 1.15 });
  // magazine
  if (hv) { // drum with an energy window
    mz.side('poly', [[-0.03, -0.045], [-0.09, -0.05], [-0.094, -0.08], [-0.03, -0.075]], 0.028, { bevel: 0.003 });
    mz.add('steel', new THREE.CylinderGeometry(0.052, 0.052, 0.05, 32).rotateZ(Math.PI / 2).translate(0, -0.118, -0.062), 1); for (const s of [-1, 1]) { mz.add('poly', new THREE.CylinderGeometry(0.043, 0.047, 0.006, 32).rotateZ(s * -Math.PI / 2).translate(s * 0.027, -0.118, -0.062), 1.3); mz.add('glow', new THREE.TorusGeometry(0.029, 0.0022, 6, 32).rotateY(Math.PI / 2).translate(s * 0.0305, -0.118, -0.062)); mz.pin('bright', 0.007, s > 0 ? 0.028 : -0.033, s > 0 ? 0.033 : -0.028, -0.118, -0.062); }
  } else { const n = 9, F: V2[] = [], R: V2[] = [], len = mk ? 0.1 : 0.15;
    for (let i = 0; i <= n; i++) { const t = i / n, y = -0.045 - t * len, c = -0.018 * t * t * (mk ? 0.3 : 1.3); R.push([-0.03 + c, y]); F.push([-0.091 + c * 1.12, y - t * 0.006]); }
    mz.side(body, [...R, ...F.reverse()], 0.0235, { bevel: 0.003, wear: 1.3 });
    for (let i = 2; i < n; i += 1) { const t = i / n, y = -0.045 - t * len, c = -0.018 * t * t * (mk ? 0.3 : 1.3); mz.box(body, 0.0252, 0.003, 0.048, 0, y, -0.061 + c * 1.06, { rx: -0.05 - t * 0.12, wear: 1.3, shade: 0.85 }); }
    mz.box(body, 0.028, 0.009, 0.07, 0, -0.045 - len - 0.004, -0.0815 + (mk ? 0.014 : 0), { rx: -0.1, wear: 1.3 }); }
  // barrel, gas block, muzzle device
  handguard(k, body, -0.116, front, B + 0.002, hv ? 0.06 : 0.05, hv ? 0.056 : 0.045);
  const br = hv ? 0.0135 : 0.0088; k.tube('steel', br * 1.12, br, front + 0.02, muzzle + 0.03, B); k.tube('steel', br * 1.5, br * 1.5, front - 0.002, front - 0.014, B);
  if (hv) { k.tube('steel', 0.023, 0.023, front - 0.01, muzzle + 0.035, B, 0, 8); for (let i = 0; i < 4; i++) k.ring('glow', 0.0237, 0.0215, front - 0.026 - i * 0.021, front - 0.0305 - i * 0.021, B, 0, 8); k.ring('steel', 0.026, 0.014, muzzle + 0.036, muzzle, B, 0, 8); k.tube('dark', 0.0142, 0.0142, muzzle + 0.03, muzzle + 0.004, B); }
  else { const r = mk ? 0.0145 : 0.0125, L = mk ? 0.062 : 0.05; k.ring('steel', r, 0.0052, muzzle + L, muzzle, B); k.tube('dark', 0.0054, 0.0054, muzzle + L, muzzle + 0.002, B);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.box('dark', 0.004, 0.0125, mk ? 0.01 : 0.007, s * (r - 0.0012), B, muzzle + 0.011 + i * (mk ? 0.016 : 0.0125), { wear: 1 }); k.ring('bright', r + 0.0006, 0.006, muzzle + L + 0.004, muzzle + L, B); }
  // full-length top rail
  k.rail(0.076, front + 0.002, 0.054);
  // stock: buffer tube, cheek riser, skeleton body, rubber pad
  k.tube('steel', 0.0145, 0.0145, 0.2, 0.084, B - 0.004); k.ring('steel', 0.0185, 0.0145, 0.1, 0.086, B - 0.004);
  k.side(body, [[0.125, B + 0.016], [0.255, B + 0.016], [0.262, B + 0.008], [0.262, -0.082], [0.244, -0.086], [0.225, -0.06], [0.16, -0.012], [0.125, -0.002]], 0.034, { bevel: 0.004, wear: 1.2, holes: [[[0.18, -0.006], [0.234, -0.05], [0.244, -0.05], [0.244, -0.003]]] });
  k.side('pad', [[0.262, B + 0.012], [0.274, B + 0.008], [0.277, -0.04], [0.273, -0.086], [0.262, -0.084]], 0.033, { bevel: 0.004, wear: 1.2 });
  // sights
  const top = 0.0644; let sight: number;
  if (mk) { // long scope in two rings
    sight = top + 0.034; const y = sight; for (const z of [0.045, -0.075]) { k.box('steel', 0.026, 0.017, 0.016, 0, top + 0.006, z); k.ring('steel', 0.0205, 0.0165, z + 0.008, z - 0.008, y); }
    k.ring('poly', 0.0168, 0.0145, 0.07, -0.11, y); k.ring('poly', 0.0225, 0.0185, 0.105, 0.07, y); k.ring('poly', 0.0275, 0.0235, -0.13, -0.19, y); k.ring('poly', 0.0276, 0.0148, -0.108, -0.131, y);
    k.add('steel', new THREE.CylinderGeometry(0.0105, 0.0115, 0.02, 20).translate(0, y + 0.024, -0.018), 1.3); k.pin('steel', 0.0105, 0.014, 0.036, y, -0.018, 20); k.box('steel', 0.024, 0.024, 0.026, 0, y, -0.018);
    k.add('glass', new THREE.CircleGeometry(0.0235, 28).rotateY(Math.PI).translate(0, y, -0.182)); k.add('glass', new THREE.CircleGeometry(0.0186, 28).translate(0, y, 0.1));
    k.add('dark', new THREE.CircleGeometry(0.0184, 28).translate(0, y, 0.068), 1);
  } else { // open red-dot sight you really look through
    sight = top + 0.0265; const z0 = -0.012, z1 = -0.062, w = 0.0175, h0 = top + 0.009, h1 = top + 0.046, t = 0.0032, rr = 0.006;
    k.box('steel', 0.03, 0.01, 0.046, 0, top + 0.004, (z0 + z1) / 2); k.pin('bright', 0.0045, 0.015, 0.0195, top + 0.004, -0.024); k.pin('bright', 0.0045, 0.015, 0.0195, top + 0.004, -0.05);
    const round = (hw: number, a: number, b: number, r: number) => { const s: THREE.Vector2[] = []; for (const [cx, cy, q] of [[hw - r, b - r, 0], [-hw + r, b - r, 1], [-hw + r, a + r, 2], [hw - r, a + r, 3]]) for (let i = 0; i <= 4; i++) { const n = (q + i / 4) * Math.PI / 2; s.push(new THREE.Vector2(cx + Math.cos(n) * r, cy + Math.sin(n) * r)); } return s; };
    const sh = new THREE.Shape(round(w + t, h0 - t * 0.6, h1 + t, rr + t)); sh.holes.push(new THREE.Path(round(w, h0 + 0.002, h1, rr)));
    k.add('poly', new THREE.ExtrudeGeometry(sh, { depth: z0 - z1 - 0.003, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0015, bevelSegments: 1, bevelOffset: -0.0012 }).translate(0, 0, z1 + 0.0015), 1.6);
    { const hg = new THREE.PlaneGeometry(w * 2, h1 - h0 - 0.002).translate(0, (h0 + h1) / 2, z1 + 0.012), q = hg.toNonIndexed(), P = q.attributes.position, uv = q.attributes.uv, frac: number[] = []; // uv: metres from the aiming point; colour: where on the pane
      for (let i = 0; i < P.count; i++) { frac.push(uv.getX(i), uv.getY(i), 0); uv.setXY(i, P.getX(i), P.getY(i) - sight); }
      k.add('holo', q); k.parts.get('holo')![0].setAttribute('color', new THREE.BufferAttribute(new Float32Array(frac), 3)); }
  }
  // hands: right on the grip, left under the handguard (fingers curl up its right side, thumb forward along its left side)
  if (!bare) wrapHand(k, { at: [0, -0.056, 0.055], axis: [0, 1, -0.34], from: [1, 0, 0.1], r: 0.0175, sweep: 2.75, flip: 1, wrist: [0.022, -0.075, 0.125], elbow: [0.13, -0.27, 0.36], trigger: [0.012, -0.018, 0.0], thumb: [-2.3, -3.2] });
  const lz = front + (hv ? 0.085 : mk ? 0.12 : 0.085), lr = hv ? 0.032 : 0.0265;
  if (!bare) wrapHand(k, { at: [0, B, lz], axis: [0, 0, -1], from: [-0.35, -1, 0], r: lr, sweep: 2.0, gap: 0.021, flip: -1, wrist: [-0.05, -0.045, lz + 0.075], elbow: [-0.2, -0.27, lz + 0.31], thumb: [-1.25, -1.3], forwardThumb: true });
  const glow = o.glow ?? (hv ? 0x55e0ff : 0xff3b28), group = k.build(o.sleeve ?? 0x474b34, glow, Math.max(0, RETICLES.indexOf(o.reticle ?? 'ring'))), mag = mz.build(0, glow); paint(group, o.camo); paint(mag, o.camo); group.name = 'fpgun_' + kind; mag.name = 'fpgun_mag'; group.add(mag);
  const hands = bare && handsReady() ? new GunHands(kind, { glove: 'tac', sleeve: o.sleeve ?? 0x6d7355, camo: true }, group, mag) : undefined;
  return { group, mag, hands, muzzle: new THREE.Vector3(0, B, muzzle - 0.01), sight, base: hv ? [0.15, -0.15, -0.27] : [0.135, -0.137, -0.255], phoneBase: hv ? [0.1, -0.18, -0.4] : [0.09, -0.165, -0.39] };
}

/** Anatomical right and left hands for the scanned / Kenney guns and the Aegis Beam. */
export function fittedGunHands(kind: string, L: number, sleeve: number, beam = false): THREE.Group[] {
  if (!beam && fitted(kind)) { const g = new THREE.Group(); g.name = 'fp_hands'; g.userData.hands = new GunHands(kind, { glove: 'plain', tint: 0x675f52, sleeve }, g); return [g]; }
  const pistol = kind === 'pistol', rocket = kind === 'rocket';
  const scale = L / 0.86;
  let right: V3, left: V3 | null = null, rr = 0.02, lr = 0.022;
  if (pistol) {
    right = [0, 0.043, 0.068]; rr = 0.021;
  } else if (rocket) {
    right = [0.067, 0.085, 0.005]; rr = 0.038;
    left = [-0.105, 0.132, -0.318]; lr = 0.035;
  } else if (beam) {
    right = [0, 0.052, 0.19]; rr = 0.023;
    left = [0, 0.058, -0.124]; lr = 0.027;
  } else {
    // Poly Haven bolt-action rifle, scaled per weapon: wrist of the stock behind the trigger, wooden fore-end in front.
    const cx = -0.0065 * scale;
    right = [cx, 0.067 * scale, 0.255 * scale]; rr = THREE.MathUtils.clamp(0.019 * scale, 0.014, 0.027);
    left = [cx, 0.096 * scale, 0.055 * scale]; lr = THREE.MathUtils.clamp(0.017 * scale, 0.012, 0.025);
  }
  const out: THREE.Group[] = [];
  const finish = (k: Kit, name: string) => {
    const h = k.build(sleeve, 0xffffff, 0, { glove: { color: 0x5a4a3a } });
    h.name = name; h.userData.glove = true; out.push(h);
  };
  {
    const k = new Kit(), [x, y, z] = right, vertical = pistol || rocket || beam;
    wrapHand(k, { plain: true, at: right, axis: vertical ? [0, 1, rocket ? 0 : -0.25] : [0, 0.42, -0.9], from: [1, 0, 0.1], r: rr, sweep: 2.65, flip: 1,
      wrist: [x + 0.025, y - 0.035, z + 0.065], elbow: [x + 0.14, y - 0.27, z + 0.38], thumb: [-2.1, -2.9] });
    finish(k, 'fp_right_hand');
  }
  if (left) {
    const k = new Kit(), [x, y, z] = left;
    if (rocket || beam) {
      wrapHand(k, { plain: true, at: left, axis: rocket ? [0.8, 0.6, 0] : [0, 1, 0], from: [-1, 0, 0.1], r: lr, sweep: 2.5, flip: -1,
        wrist: [x - 0.025, y - 0.03, z + 0.07], elbow: [x - 0.2, y - 0.3, z + 0.4], thumb: [-2.1, -3.0] });
    } else {
      wrapHand(k, { plain: true, at: left, axis: [0, 0, -1], from: [-0.35, -1, 0], r: lr, sweep: 2.0, gap: 0.021, flip: -1,
        wrist: [x - 0.05, y - 0.075, z + 0.075], elbow: [x - 0.2, y - 0.3, z + 0.31], thumb: [-1.25, -1.3], forwardThumb: true });
    }
    finish(k, 'fp_left_hand');
  }
  return out;
}
