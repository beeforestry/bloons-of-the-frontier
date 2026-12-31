// The Anti-Tank Trooper's two weapons as he holds them, after Rafa's pictures of him and modelled in code like the other guns (fpGuns.ts):
// an AK-47 with orange wood and a curved orange magazine, and the boxed six-tube launcher, two tubes wide and three high.
// Both keep the grip, the fore-end and the magazine where the carbine and the heavy rifle have theirs, so the fitted hands of those lie on them.
import * as THREE from 'three';
import { RETICLES } from '../data/looks';
import { handsReady } from './fpHands';
import { Kit, wrapHand, type FpGun, type GunLook, type Mat, type V2 } from './fpGuns';
import { GunHands } from './gripHands';
import { wearPlates } from './fpPlates';

/** Per tier, as on his body (art_src/topdown/heavy.py): the plate, the marks on it, the sleeves and the lamps. */
const LOOKS = [
  { plate: 0x665f49, mark: 0, sleeve: 0x23262f, lamp: 0xff5a34 },
  { plate: 0x84714c, mark: 0xc8641e, sleeve: 0x2b2a28, lamp: 0xffa234 },
  { plate: 0x3a3e44, mark: 0xa02418, sleeve: 0x1c1d22, lamp: 0xff3020 },
] as const;
const WOOD = { color: 0xb4531f, roughness: 0.62 }, BAKELITE = { color: 0xa8441a, roughness: 0.36 };

/** Field paint: blotchy, dusty towards the bottom, rubbed through to the primer along the edges and in a few scratches (all in the shader, nothing to download). */
function worn(g: THREE.Group, name: string, chip: number) {
  const m = (g.getObjectByName('fpgun_' + name) as THREE.Mesh | undefined)?.material as THREE.MeshStandardMaterial | undefined; if (!m) return;
  m.onBeforeCompile = (s) => {
    s.uniforms.uChip = { value: new THREE.Color(chip) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGun;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGun = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vGun; uniform vec3 uChip;
float wh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float wn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(wh(i), wh(i + vec3(1,0,0)), f.x), mix(wh(i + vec3(0,1,0)), wh(i + vec3(1,1,0)), f.x), f.y), mix(mix(wh(i + vec3(0,0,1)), wh(i + vec3(1,0,1)), f.x), mix(wh(i + vec3(0,1,1)), wh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float e = smoothstep(1.02, 1.5, vColor.r), big = wn(vGun * vec3(26.0, 34.0, 16.0)), mid = wn(vGun * 85.0 + 9.0), fine = wn(vGun * 330.0 + 3.0), run = wn(vGun * vec3(210.0, 9.0, 210.0) + 5.0);
  vec3 c = diffuseColor.rgb / max(vColor.r, 0.2) * min(vColor.r, 1.12); c *= 0.80 + 0.34 * big + 0.12 * (mid - 0.5) - 0.13 * smoothstep(0.55, 0.9, run);
  float rub = smoothstep(0.62 - 0.36 * e, 0.70 - 0.30 * e, mid * 0.6 + fine * 0.4) * (0.12 + 0.88 * e); diffuseColor.rgb = mix(c, uChip * (0.8 + 0.4 * fine), clamp(rub, 0.0, 1.0)); }`);
  };
  m.customProgramCacheKey = () => 'worn';
}

export function fpAk(tier = 0, o: GunLook = {}, bare = handsReady()): FpGun {
  const k = new Kit(), mz = new Kit(), W = 0.034, B = 0.03, L = LOOKS[tier] ?? LOOKS[0];
  // receiver: a stamped box with a rounded, ribbed cover
  k.side('steel', [[0.09, 0.044], [0.09, -0.002], [0.07, -0.01], [-0.02, -0.01], [-0.026, -0.014], [-0.096, -0.014], [-0.112, 0.0], [-0.112, 0.044]], W, { shade: 0.95 });
  { const n = 9, half: V2[] = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [Math.cos(a) * W * 0.5, 0.043 + Math.sin(a) * 0.0165]; }), s = new THREE.Shape(half.map(([x, y]) => new THREE.Vector2(x, y)));
    k.add('steel', new THREE.ExtrudeGeometry(s, { depth: 0.168, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.002, bevelSegments: 1, bevelOffset: -0.001 }).translate(0, 0, -0.084), 1.4);
    for (let i = 0; i < 3; i++) k.add('steel', new THREE.TorusGeometry(W * 0.5, 0.0017, 5, 14, Math.PI).scale(1, 0.98, 1).translate(0, 0.0435, 0.052 - i * 0.03), 1.5); }
  k.box('steel', 0.0022, 0.0045, 0.11, W / 2 + 0.0008, 0.016, -0.02, { wear: 2 }); k.box('dark', 0.0012, 0.011, 0.062, W / 2 + 0.0004, 0.0425, -0.032); // the groove of the selector, the slot the bolt runs in
  k.side('steel', [[0.052, 0.028], [-0.03, 0.02], [-0.034, 0.013], [0.05, 0.016]], 0.0026, { x: W / 2 + 0.0022, bevel: 0.0006, wear: 2.2 }); // the big selector lever
  k.tube('bright', 0.0052, 0.0052, -0.004, -0.058, 0.043, W / 2 - 0.0025); k.pin('bright', 0.0042, W / 2 - 0.002, W / 2 + 0.021, 0.043, -0.012); // bolt carrier and its handle
  for (const [z, y] of [[0.074, 0.006], [0.03, 0.0], [0.004, 0.0], [-0.1, 0.022]]) k.pin('bright', 0.0032, -W / 2 - 0.0009, W / 2 + 0.0009, y, z);
  // trigger, its guard, the magazine catch
  k.add('steel', new THREE.TorusGeometry(0.021, 0.0021, 6, 18, Math.PI).rotateX(Math.PI).rotateY(Math.PI / 2).scale(2, 1.2, 1.15).translate(0, -0.009, -0.001));
  k.side('bright', [[0.004, -0.008], [0.0, -0.008], [-0.005, -0.019], [-0.002, -0.029], [0.002, -0.028], [0.0, -0.018]], 0.006, { bevel: 0.001 }); k.side('steel', [[-0.022, -0.012], [-0.026, -0.036], [-0.021, -0.037], [-0.015, -0.012]], 0.012, { bevel: 0.001 });
  const gx = 0.03; k.side('poly', [[gx - 0.004, -0.008], [gx + 0.028, -0.006], [gx + 0.036, -0.018], [gx + 0.042, -0.055], [gx + 0.057, -0.1], [gx + 0.05, -0.11], [gx + 0.02, -0.112], [gx + 0.013, -0.104], [gx + 0.006, -0.058], [gx - 0.003, -0.028]], 0.03, { bevel: 0.0078, wear: 1.15 });
  // the magazine: long, orange, bent forward, ribbed
  { const n = 12, F: V2[] = [], R: V2[] = [], at = (t: number): [number, number, number] => { const a = 0.05 + t * 0.62, r = 0.33; return [-0.061 - r * (Math.cos(0.05) - Math.cos(a)), -0.018 - r * (Math.sin(a) - Math.sin(0.05)), a]; };
    for (let i = 0; i <= n; i++) { const [z, y, a] = at(i / n), h = 0.0305; R.push([z + Math.cos(a) * h, y + Math.sin(a) * h * 0.55]); F.push([z - Math.cos(a) * h, y - Math.sin(a) * h * 0.55]); }
    mz.side('tan', [...R, ...F.reverse()], 0.0245, { bevel: 0.0032, wear: 1.25 });
    for (const s of [-1, 1]) for (const d of [-0.012, 0.012]) for (let i = 1; i < n; i++) { const [z, y, a] = at((i + 0.3) / n); mz.box('tan', 0.0022, 0.0165, 0.0055, s * 0.0124, y, z + d, { rx: a, wear: 1.5, shade: 0.9 }); }
    const [z, y, a] = at(1); mz.box('steel', 0.028, 0.006, 0.066, 0, y - 0.002, z, { rx: a * 0.9, wear: 1.6 }); }
  // rear sight, gas tube over the barrel, orange wood above and below, front sight and the slanted brake
  k.side('steel', [[-0.1, 0.044], [-0.1, 0.06], [-0.112, 0.064], [-0.142, 0.06], [-0.148, 0.03], [-0.142, 0.012], [-0.11, 0.012]], 0.03, { bevel: 0.0024, wear: 1.9 });
  k.side('steel', [[-0.092, 0.0605], [-0.14, 0.0635], [-0.142, 0.06], [-0.092, 0.057]], 0.014, { bevel: 0.0008, wear: 1.9 }); for (const s of [-1, 1]) k.box('steel', 0.0058, 0.0092, 0.0035, s * 0.0048, 0.0668, -0.0935, { wear: 1.8 });
  k.tube('steel', 0.0092, 0.0092, -0.142, -0.34, 0.052);
  const guard = (m: Mat, y0: number, y1: number, z0: number, z1: number, w: number) => k.side(m, [[z0, y0 + 0.004], [z0 - 0.008, y0], [z1 + 0.012, y0 + 0.001], [z1, y0 + 0.006], [z1, y1], [z0, y1]], w, { bevel: 0.0068, wear: 1.12 });
  guard('wood', 0.004, 0.0385, -0.15, -0.302, 0.043); guard('wood', 0.0405, 0.0655, -0.15, -0.29, 0.033);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) k.side('dark', [[-0.182 - i * 0.052, 0.0365], [-0.214 - i * 0.052, 0.0365], [-0.217 - i * 0.052, 0.0405], [-0.214 - i * 0.052, 0.0445], [-0.182 - i * 0.052, 0.0445], [-0.179 - i * 0.052, 0.0405]], 0.004, { x: s * 0.0162, bevel: 0.0008 });
  k.box('steel', 0.046, 0.04, 0.007, 0, 0.0225, -0.305, { wear: 1.9 }); k.tube('steel', 0.0092, 0.0078, -0.14, -0.5, B); k.tube('bright', 0.0024, 0.0024, -0.3, -0.49, B - 0.016);
  k.side('steel', [[-0.335, 0.02], [-0.335, 0.05], [-0.352, 0.064], [-0.366, 0.06], [-0.372, 0.02]], 0.02, { bevel: 0.0026, wear: 1.8 });
  k.side('steel', [[-0.446, 0.018], [-0.446, 0.036], [-0.452, 0.058], [-0.468, 0.058], [-0.474, 0.036], [-0.474, 0.018]], 0.019, { bevel: 0.0024, wear: 1.8 }); k.tube('steel', 0.0021, 0.0017, -0.459, -0.4615, 0.066); k.box('steel', 0.0024, 0.0165, 0.0026, 0, 0.0635, -0.46);
  for (const s of [-1, 1]) k.side('steel', [[-0.452, 0.056], [-0.4525, 0.073], [-0.4675, 0.073], [-0.468, 0.056]], 0.0024, { x: s * 0.0086, bevel: 0.0006, wear: 2 }); // the ears beside the post
  k.add('steel', new THREE.CylinderGeometry(0.0118, 0.0118, 0.036, 16, 1).rotateX(-Math.PI / 2).translate(0, B, -0.508), 1.2); k.side('dark', [[-0.522, 0.018], [-0.532, 0.018], [-0.52, 0.043], [-0.5265, 0.043]], 0.026, { bevel: 0.0004 }); k.tube('dark', 0.0052, 0.0052, -0.52, -0.5285, B);
  // orange wooden stock
  { const s = new THREE.Shape(([[0.088, 0.038], [0.12, 0.034], [0.3, 0.012], [0.305, -0.085], [0.296, -0.092], [0.16, -0.03], [0.118, -0.008], [0.088, 0.0]] as V2[]).map(([z, y]) => new THREE.Vector2(-z, y)));
    k.add('wood', new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelOffset: -0.012, bevelSegments: 5 }).translate(0, 0, -0.006).rotateY(Math.PI / 2)); } k.side('steel', [[0.304, 0.012], [0.311, 0.01], [0.314, -0.088], [0.304, -0.09]], 0.035, { bevel: 0.0015, wear: 1.6 });
  if (!bare) {
    wrapHand(k, { at: [0, -0.056, 0.055], axis: [0, 1, -0.34], from: [1, 0, 0.1], r: 0.0175, sweep: 2.75, flip: 1, wrist: [0.022, -0.075, 0.125], elbow: [0.13, -0.27, 0.36], trigger: [0.012, -0.018, 0.0], thumb: [-2.3, -3.2], plain: true });
    wrapHand(k, { at: [0, B, -0.245], axis: [0, 0, -1], from: [-0.35, -1, 0], r: 0.0265, sweep: 2.0, gap: 0.021, flip: -1, wrist: [-0.05, -0.045, -0.17], elbow: [-0.2, -0.27, 0.065], thumb: [-1.25, -1.3], forwardThumb: true, plain: true });
  }
  const group = k.build(L.sleeve, 0xffffff, 0, { wood: WOOD, steel: { color: 0x2c2b28 } }), mag = mz.build(0, 0xffffff, 0, { tan: BAKELITE }); group.name = 'fpgun_ak47'; mag.name = 'fpgun_mag'; group.add(mag);
  const hands = bare && handsReady() ? new GunHands('carbine', { glove: 'plain', tint: 0x26272b, sleeve: L.sleeve }, group, mag) : undefined; wearPlates(hands, tier);
  return { group, mag, hands, muzzle: new THREE.Vector3(0, B, -0.535), sight: 0.0712, base: [0.125, -0.128, -0.31], phoneBase: [0.085, -0.135, -0.34], aim: [0, -0.0712, -0.25], torch: [0.026, B - 0.004, -0.395] };
}

/** The launcher, and what moves on it: a lamp for every tube (lit = loaded), the smoke-black holes are its own. */
export interface FpLauncher extends FpGun { /** how many tubes are full: they empty from the first on (`leaving`) and fill from the first on */ load(n: number, leaving?: boolean): void; /** where each tube ends, in the order they fire */ mouths: THREE.Vector3[] }
export function fpLauncher(tier = 0, o: GunLook = {}, bare = handsReady()): FpLauncher {
  const k = new Kit(), L = LOOKS[tier] ?? LOOKS[0], X = 0.028, Y = 0.178, z0 = 0.055, z1 = -0.42, w = 0.156, h = 0.222, c = 0.026; // the box: its middle, back, front, size, how much its long edges are cut
  const oct = (d: number, holes: boolean): THREE.Shape => { const a = w / 2 + d, b = h / 2 + d, q = c + d * 0.4, s = new THREE.Shape(([[a, -b + q], [a, b - q], [a - q, b], [-a + q, b], [-a, b - q], [-a, -b + q], [-a + q, -b], [a - q, -b]] as V2[]).map(([x, y]) => new THREE.Vector2(x, y)));
    if (holes) for (const [x, y] of AT) { const p = new THREE.Path(); p.absarc(x, y, 0.0285, 0, Math.PI * 2, true); s.holes.push(p); } return s; };
  const AT: V2[] = [[-0.0345, 0.066], [0.0345, 0.066], [-0.0345, 0], [0.0345, 0], [-0.0345, -0.066], [0.0345, -0.066]];
  const slab = (m: Mat, from: number, to: number, d: number, wear = 1.5, holes = false, shade = 1, bevel = 0.0022) => k.add(m, new THREE.ExtrudeGeometry(oct(d, holes), { depth: from - to - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, bevelOffset: -bevel, curveSegments: 14 }).translate(X, Y, to + bevel), wear, shade);
  slab('tan', z0 - 0.03, z1 + 0.012, -0.0045, 1.3); slab('tan', z0, z0 - 0.034, 0.003, 1.9, true); slab('tan', z0 - 0.034, z0 - 0.07, 0.003, 1.9); slab('tan', z1 + 0.075, z1 + 0.012, 0.003, 1.9); slab('tan', -0.165, -0.185, 0.0015, 1.9); slab('steel', -0.016, -0.0195, 0.0036, 1.9); slab('steel', z1 + 0.082, z1 + 0.0785, 0.0036, 1.9);
  slab('tan', z1 + 0.012, z1, 0.001, 1.9, true); slab('dark', z1 + 0.03, z1 + 0.012, -0.008, 1); // the front plate with its six holes, black behind
  for (const [x, y] of AT) { k.ring('steel', 0.0305, 0.0262, z1 + 0.004, z1 - 0.007, Y + y, X + x, 26); k.tube('dark', 0.0262, 0.0262, z1 + 0.012, z1 + 0.01, Y + y, X + x, 22); k.tube(tier ? 'bright' : 'poly', 0.021, 0.006, z1 + 0.012, z1 - 0.001, Y + y, X + x, 16, tier === 1 ? 0.9 : 0.75); }
  for (const [x, y] of AT) { k.ring('steel', 0.0308, 0.0262, z0 + 0.005, z0 - 0.006, Y + y, X + x, 26); k.tube('dark', 0.0264, 0.0264, z0 - 0.0325, z0 - 0.0335, Y + y, X + x, 22); k.ring('poly', 0.0285, 0.0258, z0 - 0.004, z0 - 0.033, Y + y, X + x, 22); }
  if (L.mark) slab('brass', -0.23, -0.262, 0.0004, 1.2);
  // side plates, ribs, bolts, the vent on the left that you look at, warning stripes on the back edge
  const Lx = X - w / 2; k.box('tan', 0.008, 0.13, 0.125, Lx - 0.001, Y - 0.002, -0.09, { wear: 1.8 }); k.box('tan', 0.006, 0.1, 0.1, Lx - 0.001, Y - 0.006, -0.262, { wear: 1.8 }); k.box('tan', 0.004, 0.066, 0.066, Lx - 0.004, Y - 0.006, -0.262, { wear: 1.8 });
  for (let i = 0; i < 5; i++) k.box('dark', 0.004, 0.0065, 0.07, Lx - 0.0045, Y - 0.018 - i * 0.0125, -0.088, { shade: 1.5 }); k.box('steel', 0.007, 0.018, 0.03, Lx - 0.007, Y + 0.018, -0.262 + 0.0, { wear: 2 }); k.pin('bright', 0.003, Lx - 0.013, Lx - 0.004, Y + 0.018, -0.252, 8); // vents, a hatch and its latch
  k.capsule('dark', new THREE.Vector3(Lx - 0.007, Y - 0.075, -0.03), new THREE.Vector3(Lx - 0.007, Y - 0.075, -0.2), 0.0055); k.capsule('dark', new THREE.Vector3(Lx - 0.007, Y - 0.075, -0.2), new THREE.Vector3(Lx - 0.004, Y - 0.045, -0.225), 0.0055); // the firing cable
  for (let i = 0; i < 4; i++) k.side('dark', [[-0.33 + i * -0.011, Y - 0.05], [-0.3345 + i * -0.011, Y - 0.05], [-0.3405 + i * -0.011, Y - 0.026], [-0.336 + i * -0.011, Y - 0.026]], 0.0012, { x: Lx - 0.0036, bevel: 0.0002, shade: 1.3 });
  for (const z of [0.036, 0.004, -0.36, -0.395]) for (const y of [-0.06, 0.0, 0.06]) k.pin('bright', 0.0042, Lx - 0.0055, Lx, Y + y, z, 8);
  // carrying rail on top, padded rest under the back, strut down to the grip
  k.side('steel', [[-0.03, Y + h / 2 - 0.002], [-0.042, Y + h / 2 + 0.022], [-0.232, Y + h / 2 + 0.022], [-0.245, Y + h / 2 - 0.002], [-0.232, Y + h / 2 - 0.002], [-0.222, Y + h / 2 + 0.012], [-0.052, Y + h / 2 + 0.012], [-0.042, Y + h / 2 - 0.002]], 0.018, { x: X, bevel: 0.0024, wear: 1.8 });
  k.side('pad', [[0.058, Y - h / 2 - 0.018], [0.0, Y - h / 2 - 0.018], [-0.008, Y - h / 2 + 0.004], [0.058, Y - h / 2 + 0.004]], 0.1, { x: X, bevel: 0.006, wear: 1.2 });
  k.side('steel', [[0.075, 0.07], [0.085, 0.014], [0.05, -0.006], [-0.03, -0.01], [-0.06, 0.014], [-0.33, 0.052], [-0.33, 0.072]], 0.03, { x: 0.002, bevel: 0.003, wear: 1.7 }); // the frame that carries grip and fore-end
  k.add('steel', new THREE.TorusGeometry(0.02, 0.0024, 6, 18, Math.PI).rotateX(Math.PI).rotateY(Math.PI / 2).scale(2.2, 1.15, 1.25).translate(0, -0.009, 0)); k.side('bright', [[0.004, -0.008], [0.0, -0.008], [-0.004, -0.018], [-0.001, -0.027], [0.002, -0.026], [0.0, -0.017]], 0.006, { bevel: 0.001 });
  const gx = 0.03; k.side('poly', [[gx - 0.006, -0.008], [gx + 0.032, -0.006], [gx + 0.04, -0.016], [gx + 0.042, -0.05], [gx + 0.058, -0.104], [gx + 0.052, -0.112], [gx + 0.02, -0.114], [gx + 0.014, -0.106], [gx + 0.006, -0.06], [gx - 0.004, -0.03]], 0.031, { bevel: 0.0075, wear: 1.15 });
  k.side('poly', [[-0.16, 0.004], [-0.17, -0.0005], [-0.31, -0.0005], [-0.32, 0.006], [-0.32, 0.054], [-0.31, 0.0605], [-0.17, 0.0605], [-0.16, 0.054]], 0.054, { bevel: 0.0075, wear: 1.15 }); for (let i = 0; i < 6; i++) k.side('poly', [[-0.178 - i * 0.022, -0.002], [-0.187 - i * 0.022, -0.002], [-0.187 - i * 0.022, 0.062], [-0.178 - i * 0.022, 0.062]], 0.057, { bevel: 0.004, wear: 1.3, shade: 0.9 });
  // the sight: a flip-up frame on the left of the box, its glass where your eye is, and the six lamps on the block under it
  const sx = Lx - 0.036, sy = Y + 0.046, sz = -0.07; k.box('steel', 0.036, 0.034, 0.075, Lx - 0.02, sy - 0.047, sz + 0.004, { wear: 1.8 }); k.box('steel', 0.03, 0.012, 0.05, sx + 0.004, sy - 0.031, sz, { wear: 1.8 });
  { const a = 0.0225, b = 0.021, t = 0.0034, r = 0.005, R = (hw: number, hh: number, rr: number) => { const s: THREE.Vector2[] = []; for (const [cx, cy, q] of [[hw - rr, hh - rr, 0], [-hw + rr, hh - rr, 1], [-hw + rr, -hh + rr, 2], [hw - rr, -hh + rr, 3]]) for (let i = 0; i <= 4; i++) { const n = (q + i / 4) * Math.PI / 2; s.push(new THREE.Vector2(cx + Math.cos(n) * rr, cy + Math.sin(n) * rr)); } return s; };
    const sh = new THREE.Shape(R(a + t, b + t, r + t)); sh.holes.push(new THREE.Path(R(a, b, r))); k.add('poly', new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0015, bevelSegments: 1, bevelOffset: -0.0012 }).translate(sx, sy, sz - 0.015), 1.6);
    const hg = new THREE.PlaneGeometry(a * 2, b * 2).translate(sx, sy, sz - 0.008).toNonIndexed(), P = hg.attributes.position, uv = hg.attributes.uv, frac: number[] = []; for (let i = 0; i < P.count; i++) { frac.push(uv.getX(i), uv.getY(i), 0); uv.setXY(i, P.getX(i) - sx, P.getY(i) - sy); }
    k.add('holo', hg); k.parts.get('holo')![0].setAttribute('color', new THREE.BufferAttribute(new Float32Array(frac), 3)); }
  if (!bare) {
    wrapHand(k, { at: [0, -0.056, 0.055], axis: [0, 1, -0.34], from: [1, 0, 0.1], r: 0.0175, sweep: 2.75, flip: 1, wrist: [0.022, -0.075, 0.125], elbow: [0.13, -0.27, 0.36], trigger: [0.012, -0.018, 0.0], thumb: [-2.3, -3.2], plain: true });
    wrapHand(k, { at: [0, 0.03, -0.245], axis: [0, 0, -1], from: [-0.35, -1, 0], r: 0.032, sweep: 2.0, gap: 0.021, flip: -1, wrist: [-0.05, -0.045, -0.17], elbow: [-0.2, -0.27, 0.065], thumb: [-1.25, -1.3], forwardThumb: true, plain: true });
  }
  const group = k.build(L.sleeve, o.glow ?? L.lamp, Math.max(0, RETICLES.indexOf(o.reticle ?? 'ring')), { tan: { color: L.plate, roughness: 0.62 }, brass: { color: L.mark || 0xffffff, metalness: 0, roughness: 0.6 }, dark: { color: 0x070707, metalness: 0, roughness: 1, envMapIntensity: 0.2 } }); group.name = 'fpgun_launcher'; worn(group, 'tan', tier === 2 ? 0x8a8f96 : 0x4a4236); if (L.mark) worn(group, 'brass', 0x6a6456);
  // the back ends of the rockets, seen in the open tubes: gone as they leave, there again as each is loaded
  const tk = new Kit(); tk.tube('tan', 0.0235, 0.0235, 0, -0.012, 0, 0, 20); tk.ring('brass', 0.0238, 0.0205, 0.0012, -0.004, 0, 0, 20); tk.tube('dark', 0.0125, 0.008, 0.003, -0.008, 0, 0, 16); tk.ring('steel', 0.0152, 0.0122, 0.0055, -0.004, 0, 0, 16); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.785; tk.box('steel', 0.0022, 0.0075, 0.005, Math.cos(a) * 0.0187, Math.sin(a) * 0.0187, 0.001); }
  const tail = tk.build(0, 0xffffff, 0, { tan: { color: 0x59603f, roughness: 0.6 }, brass: { color: 0xc99a2a, metalness: 0.1, roughness: 0.55 } }), tails = AT.map(([x, y]) => { const t = tail.clone(); t.position.set(X + x, Y + y, z0 - 0.016); group.add(t); return t; });
  const lamps: THREE.Mesh[] = AT.map((_, i) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0036, 0.0036, 0.003, 12).rotateX(Math.PI / 2).translate(Lx - 0.031 + (i % 2) * 0.017, sy - 0.0385 - (i >> 1) * 0.0098, sz + 0.0432), new THREE.MeshBasicMaterial({ color: L.lamp, toneMapped: false })); m.name = 'fpgun_lamp' + i; m.userData.lifted = true; group.add(m); return m; });
  const hands = bare && handsReady() ? new GunHands('heavy', { glove: 'plain', tint: 0x26272b, sleeve: L.sleeve }, group, null) : undefined, on = new THREE.Color(L.lamp), off = new THREE.Color(0x1a1512); wearPlates(hands, tier);
  return { group, hands, muzzle: new THREE.Vector3(X, Y, z1 - 0.02), sight: sy, base: [0.205, -0.31, -0.36], phoneBase: [0.15, -0.33, -0.4], aim: [-sx, -sy, -0.36], torch: [Lx - 0.02, Y - 0.092, -0.3],
    load: (n, leaving = false) => { for (let i = 0; i < AT.length; i++) { const full = leaving ? i >= AT.length - n : i < n; (lamps[i].material as THREE.MeshBasicMaterial).color.copy(full ? on : off); tails[i].visible = full; } }, mouths: AT.map(([x, y]) => new THREE.Vector3(X + x, Y + y, z1 - 0.02)) };
}
