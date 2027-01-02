// t50: real 3D plants + rocks for first person (replaces the cone-tree ring and the billboard props).
// Models: Kenney Nature Kit 2.1 (CC0, see CREDITS_military.md) in public/assets/flora/*.glb (~240 kB total,
// loaded lazily with the Possess chunk). Each model is baked to unit height and drawn as one
// InstancedMesh per material, so a whole map of trees is a handful of draw calls (phone-friendly).
// Burnt variant = same geometry with charred bark, shrunken dead crown (warzone / fortress).
import * as THREE from 'three';
import { ViewSource } from './viewCull';
import { sparse } from './floraFar';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { inBreeze } from './breeze';
import { assetUrl } from '../assetUrl';
import { procTree, procMaterial, hash2, type ProcKind, type ProcPart } from './proctree';
import { palmField, type PalmItem } from './palms';

// t51: fully textured CC0 plants (Grab3D, grab3d.com — see CREDITS_military.md) replace the flat-colour Kenney
// trees/palms/bushes: public/assets/flora_tex/<file>.glb, 512 px WebP base+normal, meshopt, each with a
// simplified "lod1" mesh drawn beyond LOD_FAR metres. Rocks, stumps and logs stay on the Kenney models.
const TEXF: Partial<Record<FloraKind | 'fern' | 'grass' | 'dead', string>> = {
  palm: 'palm', palm_bend: 'palm', palm_tall: 'palm', oak: 'oak', tree: 'oak', tree_detailed: 'jungle',
  pine: 'pine', pine_round: 'pine', bush: 'bush', bush_big: 'bush', fern: 'fern', grass: 'grass', dead: 'dead',
  // t101b: rocks are smooth procedural boulders (Poly Haven Rock 06, CC0) instead of the faceted low-poly Kenney rocks
  rock: 'boulder2', rock_big: 'boulder', rock_small: 'boulder3', rock_tall: 'boulder2',
};
/** Near (full-detail) radius per model, metres; grass is dropped entirely past GRASS_MAX. */
/** t130: Puerto Rico coast (El Morro, Isla de Cabras): no temperate broadleaf trees — palms instead — and the bushes / ferns
 *  are photo-scanned Poly Haven plants (CC0) with alpha-masked leaves. */
const PR_TEXF: Partial<Record<string, string>> = { oak: 'palm', tree: 'palm', tree_detailed: 'palm', bush: 'ph_calathea_orbifolia_01', bush_big: 'ph_shrub_02', fern: 'ph_fern_02' };
const PR_ALT: Partial<Record<string, string>> = { bush: 'ph_shrub_04', fern: 'ph_fern_02' }; // every other bush is the leafy shrub
/** Size factor for the scanned plants (their models are unit height like the rest; these read best a bit larger). */
const PR_SCALE: Record<string, number> = { ph_calathea_orbifolia_01: 0.8, ph_shrub_02: 1.1, ph_shrub_04: 1.2, ph_fern_02: 1.3 };
export const LOD_FAR: Record<string, number> = { ph_fern_02: 10, ph_shrub_02: 14, ph_shrub_04: 12, ph_calathea_orbifolia_01: 10, palm: 22, oak: 20, jungle: 20, pine: 20, dead: 20, bush: 10, fern: 9, grass: 7, boulder: 16, boulder2: 14, boulder3: 11 };
const GRASS_MAX = 34;
/** t141: textured-model files that become procedural trees when floraField(..., { proc: true }). */
const PROCF: Record<string, ProcKind | undefined> = { oak: 'oak', jungle: 'jungle', pine: 'pine', dead: 'dead' };
const tloader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export type TexModel = { lod: THREE.BufferGeometry[]; mat: THREE.MeshStandardMaterial; /** t290: lighter shapes from so many metres on */ away: [number, THREE.BufferGeometry][] };
const texModels = new Map<string, Promise<TexModel>>();
const lowMats = new WeakMap<TexModel, THREE.Material[]>();
/** Burnt variant: the same texture desaturated and charred (warzone palms / dead trees). */
function charred<M extends THREE.Material>(m: M): M {
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(0.62, 0.47, 0.36);'); };
  m.customProgramCacheKey = () => 'charred'; return m;
}
function matFor(tm: TexModel, detail: number, burnt = false): THREE.Material {
  let l = lowMats.get(tm); if (!l) lowMats.set(tm, (l = []));
  if (burnt) return (l[3 + detail] ??= charred(detail === 0 ? new THREE.MeshLambertMaterial({ map: tm.mat.map, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: tm.mat.map, normalMap: detail >= 2 ? tm.mat.normalMap : null, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.4 })));
  if (tm.mat.userData.keep) return detail >= 1 ? tm.mat : (l[0] ??= Object.assign(tm.mat.clone(), { normalMap: null, onBeforeCompile: tm.mat.onBeforeCompile, customProgramCacheKey: tm.mat.customProgramCacheKey })); // t101b boulders: own shader
  if (detail >= 2) return tm.mat;
  return (l[detail] ??= detail === 1
    ? new THREE.MeshStandardMaterial({ map: tm.mat.map, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6, alphaTest: tm.mat.alphaTest })
    : new THREE.MeshLambertMaterial({ map: tm.mat.map, side: THREE.DoubleSide, alphaTest: tm.mat.alphaTest }));
}
/** Unit-height LOD0/LOD1 geometry (base y=0, trunk at origin) + the model's PBR material. */
function loadTex(file: string): Promise<TexModel> {
  let p = texModels.get(file);
  if (!p && /^boulder\d?$/.test(file)) { p = Promise.resolve(boulderModel(+(file.slice(7) || 1))); texModels.set(file, p); }
  if (!p) {
    p = tloader.loadAsync(assetUrl(`assets/flora_tex/${file}.glb`)).then((gl) => {
      gl.scene.updateMatrixWorld(true);
      // meshopt/quantized attributes are normalised ints: de-quantise to float before baking the node transform
      const deq = (src: THREE.BufferGeometry) => { const g = src.clone(); for (const k of ['position', 'normal', 'uv']) { const a = g.getAttribute(k) as THREE.BufferAttribute | undefined; if (!a || a.array instanceof Float32Array) continue;
        const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); } return g; };
      const get = (n: string) => { const m = gl.scene.getObjectByName(n) as THREE.Mesh; return { m, g: deq(m.geometry).applyMatrix4(m.matrixWorld) }; };
      const a = get('lod0'), b = get('lod1');
      a.g.computeBoundingBox(); const box = a.g.boundingBox!, k = 1 / Math.max(1e-3, box.max.y - box.min.y);
      for (const g of [a.g, b.g]) { g.translate(0, -box.min.y, 0); g.scale(k, k, k); }
      const src = a.m.material as THREE.MeshStandardMaterial;
      const mat = new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, roughness: 0.88, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 });
      if (src.alphaTest > 0 || src.transparent) { mat.alphaTest = src.alphaTest || 0.5; mat.userData.cut = true; } // t130: scanned leaf cards (alpha-masked)
      if (mat.normalMap) mat.normalScale.set(0.8, 0.8);
      mat.name = 'flora_tex_' + file;
      return { lod: [a.g, b.g], mat, away: [[32, sparse(b.g, 0.34)], [75, sparse(b.g, 0.13)]] };
    });
    texModels.set(file, p);
  }
  return p;
}

// ---------------------------------------------------------------- t101b: procedural boulders
/** Smooth value-noise on the unit sphere (deterministic per seed). */
function vnoise(x: number, y: number, z: number, seed: number): number {
  const h = (i: number, j: number, k: number) => { let n = (i * 374761393 + j * 668265263 + k * 2147483647 + seed * 144665) | 0; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), u = x - xi, v = y - yi, w = z - zi;
  const f = (t: number) => t * t * (3 - 2 * t), a = f(u), b = f(v), c = f(w);
  const L = (p: number, q: number, t: number) => p + (q - p) * t;
  return L(L(L(h(xi, yi, zi), h(xi + 1, yi, zi), a), L(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), a), b),
    L(L(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), a), L(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), a), b), c);
}
/** One weathered armour-stone: a subdivided icosahedron pushed out by 3-octave noise, squashed and cut by a few flat
 *  cleavage faces (riprap is quarried, not river-rounded), smooth normals, per-triangle planar UVs. Base y=0, unit height,
 *  with ~30 % of it below y=0 so it sits bedded into the bank. */
function boulderGeo(detail: number, seed: number): THREE.BufferGeometry {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const pos = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  const cuts: THREE.Vector3[] = []; for (let i = 0; i < 4; i++) { const a = vnoise(i * 3.1, seed, 0.5, seed) * 6.283, b = (vnoise(seed, i * 2.3, 1.5, seed) - 0.5) * 2.2; cuts.push(new THREE.Vector3(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b))); }
  const sx = 1.05 + vnoise(seed, 1, 2, 7) * 0.45, sz = 0.85 + vnoise(seed, 3, 4, 9) * 0.3, sy = 0.62 + vnoise(seed, 5, 6, 11) * 0.22;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let r = 1, amp = 0.22, fr = 1.6; for (let o = 0; o < 3; o++) { r += (vnoise(v.x * fr + 9, v.y * fr + 3, v.z * fr + 5, seed + o) - 0.5) * amp; amp *= 0.45; fr *= 2.3; }
    for (const c of cuts) { const d = v.dot(c) * r; if (d > 0.78) r *= 0.78 / Math.max(0.78, d) + (d - 0.78) * 0.15; }
    v.multiplyScalar(r); v.x *= sx; v.y *= sy; v.z *= sz; if (v.y < -0.2) v.y = -0.2 + (v.y + 0.2) * 0.35; // flatter underside
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const ng = g.toNonIndexed(), p = ng.attributes.position as THREE.BufferAttribute, n = ng.attributes.normal as THREE.BufferAttribute, uv = new Float32Array(p.count * 2);
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fnm = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < p.count; t += 3) {
    a.fromBufferAttribute(p, t); b.fromBufferAttribute(p, t + 1); c.fromBufferAttribute(p, t + 2); fnm.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a));
    const ax = Math.abs(fnm.x), ay = Math.abs(fnm.y), az = Math.abs(fnm.z);
    for (let k = 0; k < 3; k++) { const q = [a, b, c][k], [u0, v0] = ay >= ax && ay >= az ? [q.x, q.z] : ax >= az ? [q.z, q.y] : [q.x, q.y]; uv[(t + k) * 2] = u0 * 0.45 + seed * 0.37; uv[(t + k) * 2 + 1] = v0 * 0.45 + seed * 0.21; }
  }
  ng.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); void n;
  ng.computeBoundingBox(); const bb = ng.boundingBox!, hgt = bb.max.y - bb.min.y, vis = 0.7;
  // visible part (above y=0) = unit height; the bottom 30 % is bedded below ground
  ng.translate(0, -bb.min.y - hgt * (1 - vis), 0); ng.scale(1 / (hgt * vis), 1 / (hgt * vis), 1 / (hgt * vis));
  return ng;
}
/** t295: one skin and three shapes, however many places ask for them. */
const boulders = new Map<number, TexModel>(); let boulderSkin: THREE.MeshStandardMaterial | null = null;
/** Boulder "model" for the textured LOD path (3 seeded shape variants; each instance also gets its own yaw, tilt and footprint). */
export function boulderModel(seed: number): TexModel { let m = boulders.get(seed); if (!m) boulders.set(seed, (m = makeBoulder(seed))); return m; }
function makeBoulder(seed: number): TexModel {
  const near = boulderGeo(6, seed), far = boulderGeo(2, seed);
  const mat = (boulderSkin ??= boulderMat());
  const size = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); const b = g.boundingBox!; return [b.max.x - b.min.x, b.max.y, b.max.z - b.min.z]; }, [fx, fy, fz] = size(far), like = (det: number) => { const g = boulderGeo(det, seed), [x, y, z] = size(g); return g.scale(fx / x, fy / y, fz / z); };
  return { lod: [near, far], mat, away: [[45, like(1)], [110, like(0)]] };
}
function boulderMat() {
  const L = new THREE.TextureLoader(), map = L.load(assetUrl('assets/tex/lh_rock.webp')), nor = L.load(assetUrl('assets/tex/lh_rock_n.webp'));
  for (const t of [map, nor]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; } map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map, normalMap: nor, color: 0xffffff, roughness: 0.93, metalness: 0, envMapIntensity: 0.5 }); mat.normalScale.set(1.1, 1.1); mat.name = 'flora_tex_boulder'; mat.userData.keep = true;
  // Isla de Cabras riprap is grey limestone / basalt: pull the warm Rock 06 albedo toward a cool grey, keep its detail
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n { float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(vec3(l), diffuseColor.rgb, 0.22) * vec3(0.97, 0.97, 1.0) * 1.15; }'); };
  mat.customProgramCacheKey = () => 'boulder';
  return mat;
}

export const FLORA = {
  palm: 'tree_palmTall', palm_bend: 'tree_palmBend', palm_tall: 'tree_palmDetailedTall',
  oak: 'tree_oak', tree: 'tree_default', tree_detailed: 'tree_detailed', pine: 'tree_pineTallA_detailed', pine_round: 'tree_pineRoundC',
  bush: 'plant_bushDetailed', bush_big: 'plant_bushLarge',
  rock: 'rock_largeC', rock_big: 'rock_largeA', rock_tall: 'rock_tallB', rock_small: 'rock_smallC',
  stump: 'stump_old', stump_round: 'stump_roundDetailed', log: 'log_large',
} as const;
export type FloraKind = keyof typeof FLORA;
const LEAF = /leaf|grass/i, PALM = /palm/;
// realistic tints (the kit's flat colours are cartoon teal/orange)
const COL: Record<string, [number, number]> = { // [normal, burnt]
  leafsGreen: [0x4f7a2c, 0x2b241c], leafsDark: [0x2f5a30, 0x26211b], grass: [0x46702c, 0x2e2820],
  woodBark: [0x6e5238, 0x221c17], woodBarkDark: [0x56402e, 0x1f1a16], woodInner: [0xb89a72, 0x3a2e24],
  dirt: [0x8a857c, 0x4f4b46], _defaultMat: [0x7a6a50, 0x2a2420],
};
const ROCKY = /^rock/;

const loader = new GLTFLoader();
type Part = { geo: THREE.BufferGeometry; mat: string };
const parts = new Map<string, Promise<Part[]>>();
/** Bake a model into unit-height parts (one per material), base at y=0, origin kept (trunk base). */
function load(kind: FloraKind, burnt: boolean): Promise<Part[]> {
  const key = kind + (burnt ? '#b' : '');
  let p = parts.get(key);
  if (!p) {
    p = loader.loadAsync(assetUrl(`assets/flora/${FLORA[kind]}.glb`)).then((gl) => {
      const sc = gl.scene; sc.updateMatrixWorld(true);
      const by = new Map<string, THREE.BufferGeometry[]>();
      sc.traverse((o) => {
        const m = o as THREE.Mesh; if (!m.isMesh) return;
        let geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
        for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal') geo.deleteAttribute(a);
        if (geo.index) geo = geo.toNonIndexed();
        const n = (m.material as THREE.Material).name || '_defaultMat';
        (by.get(n) ?? by.set(n, []).get(n)!).push(geo);
      });
      const all = [...by.values()].flat(), box = new THREE.Box3();
      for (const g of all) { g.computeBoundingBox(); box.union(g.boundingBox!); }
      const k = 1 / Math.max(1e-3, box.max.y - box.min.y);
      const out: Part[] = [];
      for (const [mat, gs] of by) {
        const geo = mergeGeometries(gs)!; geo.translate(0, -box.min.y, 0); geo.scale(k, k, k);
        if (burnt && LEAF.test(mat) && !ROCKY.test(kind)) { // dead crown: shrink toward its own centre + droop
          geo.computeBoundingBox(); const c = geo.boundingBox!.getCenter(new THREE.Vector3());
          const f = PALM.test(kind) ? 0.78 : 0.68;
          geo.translate(-c.x, -c.y, -c.z); geo.scale(f, f * (PALM.test(kind) ? 0.7 : 0.85), f); geo.translate(c.x, c.y - (PALM.test(kind) ? 0.03 : 0.06), c.z);
        }
        geo.computeVertexNormals(); out.push({ geo, mat });
      }
      return out;
    });
    parts.set(key, p);
  }
  return p;
}

export type FloraKey = FloraKind | 'fern' | 'grass' | 'dead';
export interface FloraItem { k: FloraKey; x: number; y: number; z: number; h: number; rot: number; burnt?: boolean; tilt?: number }
const matCache = new Map<string, THREE.MeshLambertMaterial>();
function material(name: string, kind: FloraKind, burnt: boolean) {
  const rock = ROCKY.test(kind), key = name + (burnt ? 'b' : '') + (rock ? 'r' : '');
  let m = matCache.get(key);
  if (!m) {
    const pair = rock && name === 'grass' ? [0x5d6b3e, 0x3a342c] : (COL[name] ?? COL._defaultMat);
    m = new THREE.MeshLambertMaterial({ color: pair[burnt ? 1 : 0], flatShading: true });
    if (burnt && LEAF.test(name) && PALM.test(kind)) m.color.setHex(0x4e3c27); // dead brown palm fronds
    matCache.set(key, m);
  }
  return m;
}

/** All items as instanced meshes (one per kind x variant x material). Resolves once every model is in. */
/** `detail`: 2 = PBR + normal maps (high), 1 = PBR base colour only (medium), 0 = Lambert base colour (low). */
/** opts.proc (t141, El Morro + Isla de Cabras): palms and trees are grown procedurally from seeds (proctree.ts)
 *  instead of the Grab3D GLBs: same spots and heights, each with its own shape variant, yaw, width and tint.
 *  opts.prCoast (or a bare `true`): Puerto Rico coastal scanned plants swap in for the generic textured ones. */
export async function floraField(items: FloraItem[], shadows: boolean, detail = 2, optsIn: boolean | { proc?: boolean; prCoast?: boolean } = {}): Promise<THREE.Group> {
  const opts = typeof optsIn === 'boolean' ? { prCoast: optsIn } : optsIn, prCoast = !!opts.prCoast;
  const grp = new THREE.Group(); grp.name = 'flora';
  const groups = new Map<string, FloraItem[]>(), tex = new Map<string, FloraItem[]>(), proc = new Map<string, FloraItem[]>();
  const NV = [3, 4, 5][detail] ?? 5; // shape variants (seeds) per kind
  const palms: PalmItem[] = [];
  for (const [idx, it] of items.entries()) {
    if (it.burnt && (it.k === 'tree' || it.k === 'oak' || it.k === 'tree_detailed')) it.k = 'dead';
    let f = TEXF[it.k];
    if (opts.proc && f && (f === 'palm' || PROCF[f])) {
      if (f === 'palm') { // t213: coconut palms, straight or leaning; the tall ones are royal palms where a stand of those grows (40 m cells)
        const royal = it.k === 'palm_tall' && hash2(Math.floor(it.x / 40), Math.floor(it.z / 40)) % 100 < 55;
        palms.push({ x: it.x, y: it.y, z: it.z, h: it.h * (royal ? 1.1 : 1), rot: it.rot, tilt: it.tilt, burnt: it.burnt, kind: royal ? 'royal' : it.k === 'palm_bend' ? 'palmb' : 'palm', pick: hash2(Math.round(it.x * 10), Math.round(it.z * 10)) }); continue;
      }
      const pk: ProcKind = PROCF[f]!, vr = hash2(Math.round(it.x * 10), Math.round(it.z * 10)) % NV;
      const key = pk + '#' + vr + (it.burnt ? '#b' : ''); (proc.get(key) ?? proc.set(key, []).get(key)!).push(it); continue;
    }
    if (prCoast && !it.burnt && PR_TEXF[it.k]) { f = (idx % 2 && PR_ALT[it.k]) || PR_TEXF[it.k]; if (PR_SCALE[f!]) it.h *= PR_SCALE[f!]; }
    if (f) { const fk = f + (it.burnt ? '#b' : ''); (tex.get(fk) ?? tex.set(fk, []).get(fk)!).push(it); continue; }
    const k = it.k + (it.burnt ? '#b' : ''); (groups.get(k) ?? groups.set(k, []).get(k)!).push(it);
  }
  const d = new THREE.Object3D(), c = new THREE.Color();
  // textured plants: two instanced meshes per model (near LOD0 / far LOD1), re-bucketed by updateLod()
  const lodSets: { file: string; near: THREE.InstancedMesh; far: THREE.InstancedMesh; away?: { from: number; mesh: THREE.InstancedMesh; n: number }[]; mats: THREE.Matrix4[]; cols: THREE.Color[]; pos: THREE.Vector3[] }[] = [];
  await Promise.all([...tex].map(async ([fk, list]) => {
    const [file, b] = fk.split('#'), burnt = !!b, tm = await loadTex(file), mat = inBreeze(matFor(tm, detail, burnt), !burnt && !file.startsWith('boulder') && file !== 'dead');
    const near = new THREE.InstancedMesh(tm.lod[0], mat, list.length), far = new THREE.InstancedMesh(tm.lod[1], mat, list.length);
    near.userData.texModel = far.userData.texModel = tm; near.userData.burnt = far.userData.burnt = burnt;
    const away = tm.away.filter(([, g]) => g !== tm.lod[1]).map(([from, g]) => ({ from, n: 0, mesh: new THREE.InstancedMesh(g, mat, list.length) }));
    const set = { file, near, far, away, mats: [] as THREE.Matrix4[], cols: [] as THREE.Color[], pos: [] as THREE.Vector3[] };
    list.forEach((it, i) => {
      d.position.set(it.x, it.y, it.z); d.rotation.set(it.tilt ?? 0, it.rot, (it.tilt ?? 0) * 0.6); d.scale.setScalar(it.h);
      if (file.startsWith('boulder')) { const r1 = (((i * 2246822519) >>> 0) % 1000) / 1000, r2 = (((i * 3266489917) >>> 0) % 1000) / 1000; d.rotation.set((r1 - 0.5) * 0.5, it.rot, (r2 - 0.5) * 0.4); d.scale.set(it.h * (1.1 + r1 * 0.7), it.h, it.h * (1.0 + r2 * 0.6)); }
      d.updateMatrix();
      const v = 0.88 + (((i * 2654435761) >>> 0) % 1000) / 1000 * 0.24;
      // burnt = charred tint over the real texture (warzone palms / fortress trees)
      set.mats.push(d.matrix.clone()); set.cols.push(new THREE.Color(v, v, v)); set.pos.push(new THREE.Vector3(it.x, it.y + it.h * 0.4, it.z));
    });
    for (const m of [near, far, ...away.map((q) => q.mesh)]) {
      if (m !== near) { m.userData.texModel = tm; m.userData.burnt = burnt; m.userData.lod = 1; }
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
      m.castShadow = shadows; m.receiveShadow = shadows; m.userData.flora = file; m.userData.tex = true; m.frustumCulled = false; grp.add(m);
    }
    for (const m of [far, ...away.map((q) => q.mesh)]) m.castShadow = false;
    lodSets.push(set);
  }));
  // t141: procedural trees, per seed variant one bark + one leaf instanced mesh for near and far
  let procN = 0;
  for (const [key, list] of proc) {
    const [pk, vs, b] = key.split('#') as [ProcKind, string, string | undefined], burnt = !!b, seed = 1000 + hash2(pk.length * 31 + pk.charCodeAt(0), +vs) % 100000;
    const near = procTree(pk, seed, 0, burnt), far = procTree(pk, seed, 1, burnt), file: string = pk;
    const ms: THREE.Matrix4[] = [], ps: THREE.Vector3[] = [], cb: THREE.Color[] = [], cl: THREE.Color[] = [];
    list.forEach((it) => {
      const h = hash2(Math.round(it.x * 7), Math.round(it.z * 7)), r1 = (h % 1000) / 1000, r2 = ((h >>> 10) % 1000) / 1000, r3 = ((h >>> 20) % 1000) / 1000, w = 0.86 + r1 * 0.28;
      d.position.set(it.x, it.y, it.z); d.rotation.set(it.tilt ?? 0, it.rot, (it.tilt ?? 0) * 0.6); d.scale.set(it.h * w, it.h, it.h * w * (0.92 + r2 * 0.16)); d.updateMatrix();
      ms.push(d.matrix.clone()); ps.push(new THREE.Vector3(it.x, it.y + it.h * 0.4, it.z));
      const v = 0.86 + r2 * 0.26; cb.push(new THREE.Color(v, v * 0.98, v * 0.95));
      // leaf tint: from sun-bleached yellow-green to deep blue-green
      cl.push(new THREE.Color(0.86 + r3 * 0.24, 0.9 + r1 * 0.14, 0.72 + (1 - r3) * 0.22).multiplyScalar(0.92 + r2 * 0.14));
    });
    procN += list.length;
    for (const part of ['bark', 'leaf'] as ProcPart[]) {
      const gn = near[part], gf = far[part]; if (!gn || !gf) continue;
      const mat = inBreeze(procMaterial(part, pk, detail, burnt), !burnt && pk !== 'dead'), mn = new THREE.InstancedMesh(gn, mat, list.length), mf = new THREE.InstancedMesh(gf, mat, list.length);
      for (const m of [mn, mf]) {
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
        m.castShadow = shadows; m.receiveShadow = shadows; m.userData.flora = 'proc_' + pk; m.userData.proc = { part, kind: pk, burnt }; m.userData.tex = true; m.frustumCulled = false; grp.add(m);
      }
      mf.castShadow = part === 'leaf' && shadows; mf.userData.lod = 1;
      lodSets.push({ file, near: mn, far: mf, mats: ms, cols: part === 'leaf' ? cl : cb, pos: ps });
    }
  }
  let palmSet = palmField(palms, shadows, detail); if (palmSet.meshes.length) grp.add(...palmSet.meshes);
  grp.userData.procTrees = procN + palms.length; grp.userData.procKinds = proc.size;
  let lastZoom = 0; const last = new THREE.Vector3(1e9, 0, 0), lastDir = new THREE.Vector3(), cp = new THREE.Vector3(), fw = new THREE.Vector3(), dv = new THREE.Vector3();
  const viewOf = (m: THREE.InstancedMesh) => (m.castShadow ? null : ((m.userData.viewSrc as ViewSource | undefined) ?? new ViewSource(m)));
  /** Put each textured plant in its near (full) or far (simplified) mesh and skip the ones well behind the
   *  camera (instanced meshes can't frustum-cull per instance). Cheap; call a few times a second. */
  grp.userData.updateLod = (cam: THREE.Camera, force = false) => {
    cam.getWorldPosition(cp); cam.getWorldDirection(fw); fw.y = 0; fw.normalize();
    const zoom = Math.min(4, Math.max(1, Math.tan(0.611) / Math.tan(((cam as THREE.PerspectiveCamera).fov ?? 70) * Math.PI / 360))); // t213: looking through a scope keeps the palms' near levels
    if (!force && last.distanceToSquared(cp) < 2.25 && lastDir.dot(fw) > 0.97 && Math.abs(zoom - lastZoom) < 0.05 * lastZoom) return; last.copy(cp); lastDir.copy(fw); lastZoom = zoom;
    let nFar = palmSet.update(cp, fw, zoom);
    for (const s of lodSets) {
      let a = 0, b = 0; const R = LOD_FAR[s.file] ?? 26, vn = viewOf(s.near), vf = viewOf(s.far); // t290: what throws no shadow is sorted out by the view itself (viewCull.ts)
      for (let i = 0; i < s.mats.length; i++) {
        dv.subVectors(s.pos[i], cp); dv.y = 0; const d = dv.length();
        if (d > 9 && dv.dot(fw) < -0.3 * d && !(d > R ? vf : vn)) continue; // behind the view cone (hfov ~100 deg + margin)
        if (s.file === 'grass' && d > GRASS_MAX) continue;
        if (s.away && d > s.away[0]?.from * zoom) { let q = s.away[0]; for (const w of s.away) if (d > w.from * zoom) q = w; const v = viewOf(q.mesh)!; s.mats[i].toArray(v.m, q.n * 16); s.cols[i].toArray(v.c!, q.n++ * 3); continue; }
        const isFar = d > R, m = isFar ? s.far : s.near, v = isFar ? vf : vn, j = isFar ? b++ : a++;
        if (v) { s.mats[i].toArray(v.m, j * 16); s.cols[i].toArray(v.c!, j * 3); } else { m.setMatrixAt(j, s.mats[i]); m.setColorAt(j, s.cols[i]); }
      }
      nFar += b; for (const q of s.away ?? []) { nFar += q.n; viewOf(q.mesh)!.commit(q.n); q.n = 0; }
      for (const [m, n, v] of [[s.near, a, vn], [s.far, b, vf]] as const) { if (v) { v.commit(n); continue; } m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }
    grp.userData.far = nFar;
  };
  grp.userData.texKinds = lodSets.length;
  /** Runtime quality drop (slow frames): cheaper plant materials, no shadows. */
  grp.userData.setDetail = (dl: number) => {
    if (palms.length) { palmSet.dispose(); palmSet = palmField(palms, shadows && dl > 0, dl); grp.add(...palmSet.meshes); last.setX(1e9); } // t213: the palms' own cheaper levels
    grp.traverse((o) => { const m = o as THREE.InstancedMesh;
    const pr = m.userData.proc as { part: ProcPart; kind: ProcKind; burnt: boolean } | undefined;
    if (pr) { m.material = inBreeze(procMaterial(pr.part, pr.kind, dl, pr.burnt), !pr.burnt && pr.kind !== 'dead'); if (dl === 0) m.castShadow = m.receiveShadow = false; return; }
    if (!m.userData.texModel) return; m.material = inBreeze(matFor(m.userData.texModel as TexModel, dl, !!m.userData.burnt), !m.userData.burnt && !String(m.userData.flora).startsWith('boulder') && m.userData.flora !== 'dead'); if (dl === 0) m.castShadow = m.receiveShadow = false; });
  };
  await Promise.all([...groups].map(async ([key, list]) => {
    const kind = key.split('#')[0] as FloraKind, burnt = key.endsWith('#b');
    for (const part of await load(kind, burnt)) {
      const im = new THREE.InstancedMesh(part.geo, material(part.mat, kind, burnt), list.length);
      list.forEach((it, i) => {
        d.position.set(it.x, it.y, it.z); d.rotation.set(it.tilt ?? 0, it.rot, (it.tilt ?? 0) * 0.6); d.scale.setScalar(it.h); d.updateMatrix();
        im.setMatrixAt(i, d.matrix);
        const v = 0.86 + (((i * 2654435761) >>> 0) % 1000) / 1000 * 0.28; im.setColorAt(i, c.setScalar(v));
      });
      im.castShadow = shadows; im.receiveShadow = shadows; im.userData.flora = kind; im.frustumCulled = false; grp.add(im);
    }
  }));
  return grp;
}

/** 2D decoration sprite key -> 3D model + height (m) from its painted size (px). null = not a plant/rock. */
export function decoTo3D(key: string, sizePx: number): { k: FloraKey; h: number; burnt?: boolean } | null {
  const m = sizePx * 0.05;
  // t80 El Morro: spots placed from the real aerial (art_src/tools/morro_fort3d.py); size = true height in decimetres
  if (key.startsWith('mr_')) {
    const h = sizePx / 10;
    // t99 Isla de Cabras (cabras_fort3d.py): coconut palms (straight / leaning by spot), shore riprap + breakwater rocks
    if (key === 'mr_palm') return { k: (sizePx * 7) % 5 < 2 ? 'palm_tall' : 'palm', h };
    if (key === 'mr_palmb') return { k: 'palm_bend', h };
    if (key === 'mr_rock') return { k: sizePx > 11 ? 'rock_big' : sizePx > 8 ? 'rock' : 'rock_small', h };
    return key === 'mr_tree' ? { k: 'tree', h } : key === 'mr_bush' ? { k: 'bush', h } : key === 'mr_fern' ? { k: 'fern', h } : key === 'mr_grass' ? { k: 'grass', h } : null;
  }
  switch (key) {
    case 'oak': return { k: 'oak', h: m * 1.15 };
    case 'pine': return { k: 'pine', h: m * 1.5 };
    case 'rtree': return { k: 'tree_detailed', h: m * 1.2 };
    case 'palm': return { k: 'palm', h: m * 1.2 };
    case 'palm2': return { k: 'palm_tall', h: m * 1.25 };
    case 'bpalm': return { k: 'palm', h: m * 1.2, burnt: true };
    case 'bpalm2': return { k: 'palm_bend', h: m * 1.1, burnt: true };
    case 'deadtree': case 'deadtree2': return { k: 'tree', h: m * 1.2, burnt: true };
    case 'hedge': case 'bamboo': return { k: 'bush_big', h: m * 0.32 };
    case 'monstera': case 'fern': case 'tbush': return { k: 'fern', h: m * 0.22 };
    case 'rose': case 'redflower': return { k: 'bush', h: m * 0.24 };
    case 'boulders': case 'vinerock': case 'searocks': case 'trock': return { k: (sizePx * 7) % 3 < 1.5 ? 'rock_big' : 'rock', h: m * 0.22 };
    case 'mossrock': return { k: 'rock', h: m * 0.24 };
    case 'rubble': return { k: 'rock_small', h: m * 0.16 };
    case 'stump': return { k: 'stump', h: m * 0.16 };
    case 'log': return { k: 'log', h: m * 0.12 };
    default: return null;
  }
}
