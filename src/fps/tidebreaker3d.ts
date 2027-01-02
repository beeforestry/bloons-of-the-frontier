// The Tidebreaker Destroyer in first person: ten looks, one per upgrade step (public/assets/glb/tidebreaker_0..9.glb), the same model and paint as its
// map pictures. Made by art_src/glb_tidebreaker (our own Blender scripts). The hull lies in the swell and comes about slowly, the gun turrets follow the
// target, the radar turns, and its missiles rise from 'muzzle' (the cells on the aft deck, or the nuke's silo).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assetUrl } from '../assetUrl';
import { solidScene } from './glbModels';
import type { BulwarkRig } from './bulwark3d';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), files = new Map<number, Promise<THREE.Group>>();
/** Drawn a little larger with every step, 14 to 16 m from bow to stern (15.6 m in the file). */
const SCALE = [0.9, 0.94, 0.98, 1.03];

/** The nuke standing in its silo, cut out of the hull (look 6 holds it in the same meshes): the loose pieces that lie wholly inside its tall narrow box. */
function looseNuke(file: THREE.Object3D) {
  const hull = file.getObjectByName('hull'); if (!hull || hull.getObjectByName('rocket')) return; hull.updateWorldMatrix(true, true);
  const inv = hull.matrixWorld.clone().invert(), rocket = new THREE.Group(), v = new THREE.Vector3(), parts: THREE.Mesh[] = []; rocket.name = 'rocket'; rocket.position.set(NUKE_AT.x, NUKE_AT.y, 0);
  hull.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || !m.geometry.index) return; for (let p: THREE.Object3D | null = m; p && p !== hull; p = p.parent) if (p.name === 'turret') return; parts.push(m); });
  for (const m of parts) {
    const P = m.geometry.attributes.position, I = m.geometry.index!, M = inv.clone().multiply(m.matrixWorld), ids = new Map<string, number>(), id = new Int32Array(P.count), up: number[] = [], top = (x: number) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const k = `${Math.round(v.x * 2e3)},${Math.round(v.y * 2e3)},${Math.round(v.z * 2e3)}`; let n = ids.get(k); if (n === undefined) { ids.set(k, (n = up.length)); up.push(n); } id[i] = n; }
    for (let i = 0; i < I.count; i += 3) { const a = top(id[I.getX(i)]); up[top(id[I.getX(i + 1)])] = a; up[top(id[I.getX(i + 2)])] = a; }
    const out = new Set<number>(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); if (v.x < -5.45 || v.x > -3.75 || v.y < 1.6 || Math.abs(v.z) > 0.68) out.add(top(id[i])); }
    const stay: number[] = [], go: number[] = []; for (let i = 0; i < I.count; i++) (out.has(top(id[I.getX(i)])) ? stay : go).push(I.getX(i));
    if (!go.length) continue; const cut = (ix: number[]) => { const g = new THREE.BufferGeometry(); for (const k in m.geometry.attributes) g.setAttribute(k, m.geometry.attributes[k]); g.setIndex(ix); return g; };
    const piece = new THREE.Mesh(cut(go), m.material); piece.name = 'rocket_part'; piece.castShadow = m.castShadow; piece.receiveShadow = m.receiveShadow; M.decompose(piece.position, piece.quaternion, piece.scale); piece.position.x -= NUKE_AT.x; piece.position.y -= NUKE_AT.y; rocket.add(piece); m.geometry = cut(stay);
  }
  hull.add(rocket);
}
/** Foot of the rocket in its silo, and how long the next one takes to come up. */
const NUKE_AT = { x: -4.55, y: 1.72 }, NUKE_UP = 7;

/** Look 0..9 (paths.ts artLook). Bow = +X, the waterline on y = 0. */
export async function tidebreaker(look: number): Promise<THREE.Group> {
  const load = () => solidScene('tidebreaker_' + look) ?? loader.loadAsync(assetUrl(`assets/glb/tidebreaker_${look}.glb`)).then((g): THREE.Group => {
    g.scene.traverse((o: THREE.Object3D) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const q = m.material as THREE.MeshStandardMaterial; q.envMapIntensity = 0.85; if (q.map) q.map.anisotropy = 4; });
    return g.scene;
  });
  const p: Promise<THREE.Group> = files.get(look) ?? load();
  if (!files.has(look)) { files.set(look, p); p.catch(() => files.delete(look)); } // a failed download is asked for again next time
  const file = await p; if (look === 6) looseNuke(file);
  const g = new THREE.Group(), src = file.clone(true); src.scale.setScalar(SCALE[look ? ((look - 1) % 3) + 1 : 0]); g.add(src);
  const at = (n: string) => src.getObjectByName(n) ?? null, gun = at('gun')!;
  g.userData.rig = { turret: at('turret')!, gun, mg: at('mg'), muzzle: at('muzzle')!, gunX: gun.position.x, yaw: null, x: 0, y: 0 } satisfies BulwarkRig;
  g.userData.rocket = src.getObjectByName('rocket') ?? null; g.userData.radar = look >= 7; g.userData.kind = 'destroyer'; g.userData.textured = true; return g;
}

/** One frame: the hull rolls and comes about when its guns look far over the rail, the turrets keep on the target, the barrels slide back on a shot. */
export function driveTidebreaker(root: THREE.Object3D, rig: BulwarkRig, radar: boolean, s: { aim: number; recoil: number }, dt: number, time: number) {
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); rig.yaw ??= s.aim;
  const off = wrap(s.aim - rig.yaw); if (Math.abs(off) > 1.7) rig.yaw += Math.sign(off) * Math.min(Math.abs(off), 0.45 * dt);
  root.rotation.set(Math.sin(time * 0.8) * 0.022, -rig.yaw, Math.sin(time * 0.55 + 1) * 0.012, 'YXZ');
  const turn = -wrap(s.aim - rig.yaw), k = Math.min(1, Math.max(0, s.recoil)); rig.turret.rotation.y = turn; rig.gun.position.x = rig.gunX - 0.3 * k * k;
  if (rig.mg) rig.mg.rotation.y = radar ? time * 1.3 : turn;
}

/** The nuke on deck: gone the moment it is launched; the next one rises out of the silo in the last seconds before the ability is ready again. */
export function deckNuke(rocket: THREE.Object3D, wait: number) {
  const k = Math.min(1, Math.max(0, 1 - wait / NUKE_UP)), e = k * k * (3 - 2 * k); rocket.visible = k > 0; rocket.position.y = NUKE_AT.y - 2.5 * (1 - e); rocket.scale.setScalar(0.7 + 0.3 * e);
}
